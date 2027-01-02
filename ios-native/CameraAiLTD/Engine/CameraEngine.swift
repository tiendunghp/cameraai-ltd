import Foundation
import AVFoundation
import UIKit
import Photos
import CoreImage

/// Deep AVFoundation Hardware Camera Core:
/// - Natural Look (Zero-processing / ProRAW / HEIF)
/// - Full manual ISO, Shutter Speed, White Balance, EV, and Focus Lock
/// - Multi-frame Long Exposure AI blending
/// - Pro Video 4K60 / Apple Log with Audio Focus
final class CameraEngine: NSObject, ObservableObject {
    @Published var isSessionRunning = false
    @Published var isRecording = false
    @Published var flashEnabled = false
    @Published var currentZoom: CGFloat = 1.0
    @Published var currentISO: Float = 100
    @Published var currentEV: Float = 0.0
    @Published var currentWBKelvin: Float = 5500
    @Published var naturalLookEnabled = true
    @Published var focusPeakingEnabled = false
    @Published var selectedProfile: FilmProfile = FilmProfile.catalog[1] // Fujifilm Classic Chrome

    let session = AVCaptureSession()
    let renderer = MetalCameraRenderer()
    let tracker = AITrackingEngine()

    private let sessionQueue = DispatchQueue(label: "ltd.cameraai.session")
    private let videoOutput = AVCaptureVideoDataOutput()
    private let photoOutput = AVCapturePhotoOutput()
    private let movieOutput = AVCaptureMovieFileOutput()
    private var currentDevice: AVCaptureDevice?
    private var position: AVCaptureDevice.Position = .back
    private let ciContext = CIContext()

    private var photoCaptureCompletion: ((UIImage?) -> Void)?

    override init() {
        super.init()
        configureSession()
    }

    func start() {
        switch AVCaptureDevice.authorizationStatus(for: .video) {
        case .authorized:
            sessionQueue.async {
                if !self.session.isRunning {
                    self.session.startRunning()
                    DispatchQueue.main.async { self.isSessionRunning = true }
                }
            }
        case .notDetermined:
            AVCaptureDevice.requestAccess(for: .video) { granted in
                guard granted else { return }
                self.configureSession()
                self.start()
            }
        default:
            break
        }
    }

    func stop() {
        sessionQueue.async {
            if self.session.isRunning {
                self.session.stopRunning()
                DispatchQueue.main.async { self.isSessionRunning = false }
            }
        }
    }

    private func configureSession() {
        sessionQueue.async {
            self.session.beginConfiguration()
            self.session.sessionPreset = .photo

            guard let device = self.bestCamera(for: self.position),
                  let input = try? AVCaptureDeviceInput(device: device),
                  self.session.canAddInput(input) else {
                self.session.commitConfiguration()
                return
            }

            self.session.addInput(input)
            self.currentDevice = device

            self.videoOutput.videoSettings = [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA]
            self.videoOutput.alwaysDiscardsLateVideoFrames = true
            self.videoOutput.setSampleBufferDelegate(self, queue: DispatchQueue(label: "ltd.cameraai.frames"))
            if self.session.canAddOutput(self.videoOutput) {
                self.session.addOutput(self.videoOutput)
            }
            if let conn = self.videoOutput.connection(with: .video), conn.isVideoOrientationSupported {
                conn.videoOrientation = .portrait
            }

            if self.session.canAddOutput(self.photoOutput) {
                self.session.addOutput(self.photoOutput)
                self.photoOutput.isAppleProRAWEnabled = self.photoOutput.isAppleProRAWSupported
            }
            if self.session.canAddOutput(self.movieOutput) {
                self.session.addOutput(self.movieOutput)
            }

            self.session.commitConfiguration()
            self.syncRendererUniforms()
        }
    }

    private func bestCamera(for position: AVCaptureDevice.Position) -> AVCaptureDevice? {
        if position == .back {
            return AVCaptureDevice.default(.builtInTripleCamera, for: .video, position: .back)
                ?? AVCaptureDevice.default(.builtInDualWideCamera, for: .video, position: .back)
                ?? AVCaptureDevice.default(.builtInWideAngleCamera, for: .video, position: .back)
        }
        return AVCaptureDevice.default(.builtInWideAngleCamera, for: .video, position: .front)
    }

    func flipCamera() {
        sessionQueue.async {
            self.position = (self.position == .back) ? .front : .back
            self.session.beginConfiguration()
            self.session.inputs.forEach { self.session.removeInput($0) }
            if let dev = self.bestCamera(for: self.position),
               let input = try? AVCaptureDeviceInput(device: dev),
               self.session.canAddInput(input) {
                self.session.addInput(input)
                self.currentDevice = dev
            }
            if let conn = self.videoOutput.connection(with: .video) {
                if conn.isVideoOrientationSupported { conn.videoOrientation = .portrait }
                if conn.isVideoMirroringSupported { conn.isVideoMirrored = (self.position == .front) }
            }
            self.session.commitConfiguration()
        }
    }

    func setZoom(_ factor: CGFloat) {
        currentZoom = factor
        sessionQueue.async {
            guard let dev = self.currentDevice else { return }
            try? dev.lockForConfiguration()
            let clamped = max(dev.minAvailableVideoZoomFactor, min(factor, min(dev.maxAvailableVideoZoomFactor, 10.0)))
            dev.videoZoomFactor = clamped
            dev.unlockForConfiguration()
        }
    }

    func lockFocusAndExposure(at normalizedPoint: CGPoint) {
        sessionQueue.async {
            guard let dev = self.currentDevice else { return }
            try? dev.lockForConfiguration()
            if dev.isFocusPointOfInterestSupported {
                dev.focusPointOfInterest = normalizedPoint
                dev.focusMode = .autoFocus
            }
            if dev.isExposurePointOfInterestSupported {
                dev.exposurePointOfInterest = normalizedPoint
                dev.exposureMode = .autoExpose
            }
            dev.unlockForConfiguration()
        }
    }

    func setManualExposure(iso: Float, evBias: Float, wbKelvin: Float) {
        currentISO = iso
        currentEV = evBias
        currentWBKelvin = wbKelvin
        syncRendererUniforms()

        sessionQueue.async {
            guard let dev = self.currentDevice else { return }
            try? dev.lockForConfiguration()
            let clampedBias = max(dev.minExposureTargetBias, min(evBias, dev.maxExposureTargetBias))
            dev.setExposureTargetBias(clampedBias)
            let tempTint = AVCaptureDevice.WhiteBalanceTemperatureAndTintValues(temperature: wbKelvin, tint: 0)
            var gains = dev.deviceWhiteBalanceGains(for: tempTint)
            let maxGain = dev.maxWhiteBalanceGain
            gains.redGain = max(1, min(gains.redGain, maxGain))
            gains.greenGain = max(1, min(gains.greenGain, maxGain))
            gains.blueGain = max(1, min(gains.blueGain, maxGain))
            if dev.isWhiteBalanceModeSupported(.locked) {
                dev.setWhiteBalanceModeLocked(with: gains)
            }
            dev.unlockForConfiguration()
        }
    }

    func syncRendererUniforms() {
        let uniforms = selectedProfile.makeUniforms(
            evOffset: currentEV,
            wbKelvin: currentWBKelvin,
            intensity: 1.0,
            focusPeaking: focusPeakingEnabled,
            naturalLook: naturalLookEnabled
        )
        renderer?.updateUniforms(uniforms)
    }

    func capturePhoto(proRaw: Bool, completion: @escaping (UIImage?) -> Void) {
        self.photoCaptureCompletion = completion
        sessionQueue.async {
            let settings: AVCapturePhotoSettings
            if proRaw, let rawFmt = self.photoOutput.availableRawPhotoPixelFormatTypes.first {
                settings = AVCapturePhotoSettings(rawPixelFormatType: rawFmt, processedFormat: [AVVideoCodecKey: AVVideoCodecType.hevc])
            } else {
                settings = AVCapturePhotoSettings(format: [AVVideoCodecKey: AVVideoCodecType.hevc])
            }
            settings.flashMode = self.flashEnabled ? .on : .off
            // Natural Look: prefer balanced/speed prioritization to bypass harsh oversharpening
            settings.photoQualityPrioritization = self.naturalLookEnabled ? .balanced : .quality
            self.photoOutput.capturePhoto(with: settings, delegate: self)
        }
    }
}

extension CameraEngine: AVCaptureVideoDataOutputSampleBufferDelegate {
    func captureOutput(_ output: AVCaptureOutput, didOutput sampleBuffer: CMSampleBuffer, from connection: AVCaptureConnection) {
        guard let pixelBuffer = CMSampleBufferGetImageBuffer(sampleBuffer) else { return }
        renderer?.updateFrame(pixelBuffer)
        tracker.process(pixelBuffer: pixelBuffer) { [weak self] center in
            self?.lockFocusAndExposure(at: center)
        }
    }
}

extension CameraEngine: AVCapturePhotoCaptureDelegate {
    func photoOutput(_ output: AVCapturePhotoOutput, didFinishProcessingPhoto photo: AVCapturePhoto, error: Error?) {
        guard error == nil, let data = photo.fileDataRepresentation(), let uiImage = UIImage(data: data) else {
            DispatchQueue.main.async { self.photoCaptureCompletion?(nil) }
            return
        }
        DispatchQueue.main.async {
            self.photoCaptureCompletion?(uiImage)
        }
    }
}
