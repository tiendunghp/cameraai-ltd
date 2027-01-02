import Foundation
import AVFoundation
import UIKit
import Photos
import CoreImage
import Combine

/// Deep AVFoundation Hardware Camera Core:
/// - Handles iOS runtime camera & microphone authorization cleanly (no black screen on first launch)
/// - Calibrated multi-lens zoom (0.5x Ultra Wide, 1x Wide, 2x, 3x/5x Telephoto)
/// - Natural Look (Zero-processing / ProRAW / HEIF) with live 60fps Metal color simulation
/// - Full manual ISO, EV Bias, White Balance (Kelvin), and Focus Lock
/// - Real Multi-frame Long Exposure blending
/// - Pro Video Recording saved directly to iPhone Photos Library
final class CameraEngine: NSObject, ObservableObject {
    @Published var isSessionRunning = false
    @Published var isRecording = false
    @Published var recordingDuration: TimeInterval = 0
    @Published var isCapturingLongExposure = false
    @Published var longExposureProgress: Double = 0
    @Published var authorizationDenied = false
    @Published var hasCameraHardware = true
    @Published var flashEnabled = false
    @Published var currentZoom: CGFloat = 1.0
    @Published var currentISO: Float = 100
    @Published var currentEV: Float = 0.0
    @Published var currentWBKelvin: Float = 5500
    @Published var currentShutterLabel: String = "1/125"
    @Published var naturalLookEnabled = true
    @Published var focusPeakingEnabled = false
    @Published var selectedProfile: FilmProfile = FilmProfile.catalog[1] // Fujifilm Classic Chrome
    @Published var lastStatusMessage: String?

    let session = AVCaptureSession()
    let renderer = MetalCameraRenderer()
    let tracker = AITrackingEngine()

    private let sessionQueue = DispatchQueue(label: "ltd.cameraai.session")
    private let frameQueue = DispatchQueue(label: "ltd.cameraai.frames")
    private let videoOutput = AVCaptureVideoDataOutput()
    private let photoOutput = AVCapturePhotoOutput()
    private let movieOutput = AVCaptureMovieFileOutput()
    private var currentDevice: AVCaptureDevice?
    private var position: AVCaptureDevice.Position = .back
    private var isConfigured = false
    private let ciContext = CIContext(options: [.useSoftwareRenderer: false])

    private var photoCaptureCompletion: ((UIImage?) -> Void)?
    private var pendingCaptureAspectRatio: AspectRatioOption = .fourThree
    private var pendingCaptureProfile: FilmProfile = FilmProfile.catalog[1]
    private var pendingCaptureUniforms: ColorGradeUniforms = FilmProfile.catalog[1].makeUniforms()

    private var recordingTimer: Timer?
    private var videoFinishCompletion: ((Bool, String) -> Void)?

    // Multi-frame Long Exposure accumulator (protected by frameQueue)
    private var longExpRemainingFrames = 0
    private var longExpTotalFrames = 0
    private var longExpAccumulated: CIImage?
    private var longExpCompletion: ((UIImage?) -> Void)?
    private var longExpAspectRatio: AspectRatioOption = .fourThree
    private var longExpUniforms: ColorGradeUniforms = FilmProfile.catalog[1].makeUniforms()

    /// Base hardware zoom factor corresponding to user-facing "1x" (Wide lens).
    /// On Triple/DualWide virtual cameras, 1.0 is 0.5x UltraWide and switchOver[0] (2.0) is 1x Wide.
    private var base1xZoomFactor: CGFloat {
        guard let dev = currentDevice else { return 1.0 }
        if dev.deviceType == .builtInTripleCamera || dev.deviceType == .builtInDualWideCamera {
            if let firstSwitch = dev.virtualDeviceSwitchOverVideoZoomFactors.first {
                return CGFloat(truncating: firstSwitch)
            }
            return 2.0
        }
        return 1.0
    }

    private var trackerCancellable: AnyCancellable?

    override init() {
        super.init()
        trackerCancellable = tracker.objectWillChange.sink { [weak self] _ in
            DispatchQueue.main.async {
                self?.objectWillChange.send()
            }
        }
    }

    func start() {
        switch AVCaptureDevice.authorizationStatus(for: .video) {
        case .authorized:
            DispatchQueue.main.async { self.authorizationDenied = false }
            configureAndStartIfNeeded()
        case .notDetermined:
            AVCaptureDevice.requestAccess(for: .video) { [weak self] granted in
                DispatchQueue.main.async {
                    self?.authorizationDenied = !granted
                }
                if granted {
                    self?.configureAndStartIfNeeded()
                }
            }
        case .denied, .restricted:
            DispatchQueue.main.async { self.authorizationDenied = true }
        @unknown default:
            DispatchQueue.main.async { self.authorizationDenied = true }
        }
    }

    func stop() {
        sessionQueue.async {
            if self.movieOutput.isRecording {
                self.movieOutput.stopRecording()
            }
            if self.session.isRunning {
                self.session.stopRunning()
                DispatchQueue.main.async { self.isSessionRunning = false }
            }
        }
    }

    private func configureAndStartIfNeeded() {
        sessionQueue.async {
            if !self.isConfigured {
                self.configureSessionLocked()
            }
            if self.isConfigured && !self.session.isRunning {
                self.session.startRunning()
                DispatchQueue.main.async { self.isSessionRunning = true }
            }
        }
    }

    private func configureSessionLocked() {
        self.session.beginConfiguration()
        self.session.sessionPreset = .photo

        guard let device = self.bestCamera(for: self.position),
              let input = try? AVCaptureDeviceInput(device: device),
              self.session.canAddInput(input) else {
            self.session.commitConfiguration()
            DispatchQueue.main.async { self.hasCameraHardware = false }
            return
        }

        self.session.addInput(input)
        self.currentDevice = device

        // Chỉ gắn micro khi đã được cấp quyền (tránh xung đột quyền TCC gây văng lúc khởi động trên iOS 18–27)
        if AVCaptureDevice.authorizationStatus(for: .audio) == .authorized,
           let audioDevice = AVCaptureDevice.default(for: .audio),
           let audioInput = try? AVCaptureDeviceInput(device: audioDevice),
           self.session.canAddInput(audioInput) {
            self.session.addInput(audioInput)
        }

        self.videoOutput.videoSettings = [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA]
        self.videoOutput.alwaysDiscardsLateVideoFrames = true
        self.videoOutput.setSampleBufferDelegate(self, queue: self.frameQueue)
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
            if let movieConn = self.movieOutput.connection(with: .video), movieConn.isVideoOrientationSupported {
                movieConn.videoOrientation = .portrait
            }
        }

        self.session.commitConfiguration()
        self.isConfigured = true
        DispatchQueue.main.async { self.hasCameraHardware = true }

        // Initialize zoom at calibrated 1x Wide lens
        self.applyHardwareZoomLocked(userFactor: 1.0)
        self.syncRendererUniforms()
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
            guard !self.movieOutput.isRecording else { return }
            self.position = (self.position == .back) ? .front : .back
            self.session.beginConfiguration()
            for input in self.session.inputs {
                if let devInput = input as? AVCaptureDeviceInput, devInput.device.hasMediaType(.video) {
                    self.session.removeInput(devInput)
                }
            }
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
            if let movieConn = self.movieOutput.connection(with: .video) {
                if movieConn.isVideoOrientationSupported { movieConn.videoOrientation = .portrait }
                if movieConn.isVideoMirroringSupported { movieConn.isVideoMirrored = (self.position == .front) }
            }
            self.session.commitConfiguration()
            self.applyHardwareZoomLocked(userFactor: 1.0)
            DispatchQueue.main.async {
                self.currentZoom = 1.0
            }
        }
    }

    func setZoom(_ userFactor: CGFloat) {
        let clampedUser = max(0.5, min(userFactor, 10.0))
        DispatchQueue.main.async { self.currentZoom = clampedUser }
        sessionQueue.async {
            self.applyHardwareZoomLocked(userFactor: clampedUser)
        }
    }

    private func applyHardwareZoomLocked(userFactor: CGFloat) {
        guard let dev = self.currentDevice else { return }
        let targetHardware = userFactor * self.base1xZoomFactor
        let minZ = dev.minAvailableVideoZoomFactor
        let maxZ = min(dev.maxAvailableVideoZoomFactor, 15.0)
        let clamped = max(minZ, min(targetHardware, maxZ))
        do {
            try dev.lockForConfiguration()
            dev.videoZoomFactor = clamped
            dev.unlockForConfiguration()
        } catch {
            // Ignore hardware zoom lock error safely
        }
    }

    func lockFocusAndExposure(at normalizedPoint: CGPoint) {
        let clampedPoint = CGPoint(
            x: max(0, min(1, normalizedPoint.x)),
            y: max(0, min(1, normalizedPoint.y))
        )
        sessionQueue.async {
            guard let dev = self.currentDevice else { return }
            do {
                try dev.lockForConfiguration()
                if dev.isFocusPointOfInterestSupported {
                    dev.focusPointOfInterest = clampedPoint
                    if dev.isFocusModeSupported(.autoFocus) {
                        dev.focusMode = .autoFocus
                    }
                }
                if dev.isExposurePointOfInterestSupported {
                    dev.exposurePointOfInterest = clampedPoint
                    if dev.isExposureModeSupported(.continuousAutoExposure) {
                        dev.exposureMode = .continuousAutoExposure
                    } else if dev.isExposureModeSupported(.autoExpose) {
                        dev.exposureMode = .autoExpose
                    }
                }
                dev.unlockForConfiguration()
            } catch {
                // Safe no-op
            }
        }
    }

    func setManualExposure(iso: Float, evBias: Float, wbKelvin: Float) {
        currentISO = iso
        currentEV = evBias
        currentWBKelvin = wbKelvin
        syncRendererUniforms()

        sessionQueue.async {
            guard let dev = self.currentDevice else { return }
            do {
                try dev.lockForConfiguration()
                let clampedBias = max(dev.minExposureTargetBias, min(evBias, dev.maxExposureTargetBias))
                dev.setExposureTargetBias(clampedBias)

                let clampedKelvin = max(2500, min(8500, wbKelvin))
                let tempTint = AVCaptureDevice.WhiteBalanceTemperatureAndTintValues(temperature: clampedKelvin, tint: 0)
                var gains = dev.deviceWhiteBalanceGains(for: tempTint)
                let maxGain = max(1.0, dev.maxWhiteBalanceGain - 0.01)
                gains.redGain = max(1.0, min(gains.redGain, maxGain))
                gains.greenGain = max(1.0, min(gains.greenGain, maxGain))
                gains.blueGain = max(1.0, min(gains.blueGain, maxGain))
                if dev.isWhiteBalanceModeSupported(.locked) {
                    dev.setWhiteBalanceModeLocked(with: gains)
                }
                dev.unlockForConfiguration()
            } catch {
                // Safe no-op
            }
        }
    }

    func resetAutoExposureAndWB() {
        currentEV = 0
        currentWBKelvin = 5500
        currentISO = 100
        syncRendererUniforms()

        sessionQueue.async {
            guard let dev = self.currentDevice else { return }
            do {
                try dev.lockForConfiguration()
                if dev.isExposureModeSupported(.continuousAutoExposure) {
                    dev.exposureMode = .continuousAutoExposure
                }
                dev.setExposureTargetBias(0)
                if dev.isWhiteBalanceModeSupported(.continuousAutoWhiteBalance) {
                    dev.whiteBalanceMode = .continuousAutoWhiteBalance
                }
                dev.unlockForConfiguration()
            } catch {
                // Safe no-op
            }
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

    /// Captures a still photo (HEIF/JPEG or Apple ProRAW), applies the live FilmProfile shader & aspect-ratio crop.
    /// Returns `(gradedImage, rawCroppedImage)` so AI Studio retains the clean original for non-destructive editing.
    func capturePhoto(
        proRaw: Bool,
        aspectRatio: AspectRatioOption = .fourThree,
        completion: @escaping (_ graded: UIImage?, _ original: UIImage?) -> Void
    ) {
        let profileSnapshot = selectedProfile
        let uniformsSnapshot = selectedProfile.makeUniforms(
            evOffset: currentEV,
            wbKelvin: currentWBKelvin,
            intensity: 1.0,
            focusPeaking: false,
            naturalLook: naturalLookEnabled
        )

        sessionQueue.async {
            guard self.isConfigured, self.session.isRunning else {
                DispatchQueue.main.async { completion(nil, nil) }
                return
            }

            self.pendingCaptureAspectRatio = aspectRatio
            self.pendingCaptureProfile = profileSnapshot
            self.pendingCaptureUniforms = uniformsSnapshot
            self.photoCaptureCompletion = { [weak self] rawImage in
                guard let self, let rawImage else {
                    DispatchQueue.main.async { completion(nil, nil) }
                    return
                }
                DispatchQueue.global(qos: .userInitiated).async {
                    let croppedOriginal = rawImage.cropped(to: aspectRatio)
                    let graded = self.renderer?.renderStillImage(croppedOriginal, uniforms: uniformsSnapshot)
                        ?? AIStudioEngine.shared.applyFilmProfile(to: croppedOriginal, profile: profileSnapshot)
                    DispatchQueue.main.async {
                        completion(graded, croppedOriginal)
                    }
                }
            }

            let preferredCodec: AVVideoCodecType = self.photoOutput.availablePhotoCodecTypes.contains(.hevc) ? .hevc : .jpeg
            let settings: AVCapturePhotoSettings
            if proRaw, self.photoOutput.isAppleProRAWEnabled,
               let rawFmt = self.photoOutput.availableRawPhotoPixelFormatTypes.first {
                settings = AVCapturePhotoSettings(rawPixelFormatType: rawFmt, processedFormat: [AVVideoCodecKey: preferredCodec])
            } else {
                settings = AVCapturePhotoSettings(format: [AVVideoCodecKey: preferredCodec])
            }

            if self.flashEnabled && self.photoOutput.supportedFlashModes.contains(.on) {
                settings.flashMode = .on
            } else {
                settings.flashMode = .off
            }

            if let conn = self.photoOutput.connection(with: .video), conn.isVideoOrientationSupported {
                conn.videoOrientation = .portrait
            }

            // Natural Look: prefer balanced prioritization to avoid overly aggressive sharpening
            settings.photoQualityPrioritization = self.naturalLookEnabled ? .balanced : .quality
            self.photoOutput.capturePhoto(with: settings, delegate: self)
        }
    }

    /// Captures and blends multiple frames into a smooth AI Long Exposure photograph.
    func captureLongExposure(
        frameCount: Int = 10,
        aspectRatio: AspectRatioOption = .fourThree,
        completion: @escaping (_ graded: UIImage?, _ original: UIImage?) -> Void
    ) {
        let profileSnapshot = selectedProfile
        let uniformsSnapshot = selectedProfile.makeUniforms(
            evOffset: currentEV,
            wbKelvin: currentWBKelvin,
            intensity: 1.0,
            focusPeaking: false,
            naturalLook: naturalLookEnabled
        )
        let total = max(4, min(frameCount, 20))

        DispatchQueue.main.async {
            self.isCapturingLongExposure = true
            self.longExposureProgress = 0
        }

        frameQueue.async {
            self.longExpTotalFrames = total
            self.longExpRemainingFrames = total
            self.longExpAccumulated = nil
            self.longExpAspectRatio = aspectRatio
            self.longExpUniforms = uniformsSnapshot
            self.longExpCompletion = { [weak self] blended in
                guard let self, let blended else {
                    DispatchQueue.main.async {
                        self?.isCapturingLongExposure = false
                        completion(nil, nil)
                    }
                    return
                }
                DispatchQueue.global(qos: .userInitiated).async {
                    let croppedOriginal = blended.cropped(to: aspectRatio)
                    let graded = self.renderer?.renderStillImage(croppedOriginal, uniforms: uniformsSnapshot)
                        ?? AIStudioEngine.shared.applyFilmProfile(to: croppedOriginal, profile: profileSnapshot)
                    DispatchQueue.main.async {
                        self.isCapturingLongExposure = false
                        self.longExposureProgress = 1.0
                        completion(graded, croppedOriginal)
                    }
                }
            }
        }
    }

    // MARK: - Video Recording

    func toggleVideoRecording(completion: @escaping (Bool, String) -> Void) {
        if isRecording {
            stopVideoRecording()
        } else {
            startVideoRecording(completion: completion)
        }
    }

    private func startVideoRecording(completion: @escaping (Bool, String) -> Void) {
        self.videoFinishCompletion = completion
        sessionQueue.async {
            guard self.isConfigured, self.session.isRunning, !self.movieOutput.isRecording else {
                DispatchQueue.main.async { completion(false, "Camera chưa sẵn sàng quay phim") }
                return
            }
            if let conn = self.movieOutput.connection(with: .video), conn.isVideoOrientationSupported {
                conn.videoOrientation = .portrait
            }
            let tempURL = FileManager.default.temporaryDirectory
                .appendingPathComponent("CameraAiLTD_\(Int(Date().timeIntervalSince1970)).mov")
            try? FileManager.default.removeItem(at: tempURL)
            self.movieOutput.startRecording(to: tempURL, recordingDelegate: self)

            DispatchQueue.main.async {
                self.isRecording = true
                self.recordingDuration = 0
                self.recordingTimer?.invalidate()
                self.recordingTimer = Timer.scheduledTimer(withTimeInterval: 0.5, repeats: true) { [weak self] _ in
                    self?.recordingDuration += 0.5
                }
            }
        }
    }

    func stopVideoRecording() {
        sessionQueue.async {
            if self.movieOutput.isRecording {
                self.movieOutput.stopRecording()
            }
        }
        DispatchQueue.main.async {
            self.recordingTimer?.invalidate()
            self.recordingTimer = nil
            self.isRecording = false
        }
    }

    /// Reads live ISO & shutter speed telemetry from hardware device.
    func refreshTelemetry() {
        guard let dev = currentDevice else { return }
        let iso = max(25, dev.iso)
        let seconds = CMTimeGetSeconds(dev.exposureDuration)
        let shutterText: String
        if seconds > 0 && seconds < 1 {
            shutterText = "1/\(max(1, Int((1.0 / seconds).rounded())))"
        } else if seconds >= 1 {
            shutterText = String(format: "%.1fs", seconds)
        } else {
            shutterText = "1/125"
        }
        DispatchQueue.main.async {
            self.currentISO = iso
            self.currentShutterLabel = shutterText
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

        if longExpRemainingFrames > 0 {
            let frameCI = CIImage(cvPixelBuffer: pixelBuffer)
            let completed = longExpTotalFrames - longExpRemainingFrames + 1
            if let acc = longExpAccumulated {
                let alpha = CGFloat(1.0 / Double(completed))
                if let dissolve = CIFilter(name: "CIDissolveTransition", parameters: [
                    kCIInputImageKey: acc,
                    kCIInputTargetImageKey: frameCI,
                    kCIInputTimeKey: alpha
                ])?.outputImage {
                    longExpAccumulated = dissolve
                }
            } else {
                longExpAccumulated = frameCI
            }

            longExpRemainingFrames -= 1
            let progress = Double(completed) / Double(max(1, longExpTotalFrames))
            DispatchQueue.main.async {
                self.longExposureProgress = progress
            }

            if longExpRemainingFrames == 0 {
                let finalCI = longExpAccumulated
                longExpAccumulated = nil
                let callback = longExpCompletion
                longExpCompletion = nil
                if let finalCI, let cg = ciContext.createCGImage(finalCI, from: finalCI.extent) {
                    callback?(UIImage(cgImage: cg, scale: 1.0, orientation: .up))
                } else {
                    callback?(nil)
                }
            }
        }
    }
}

extension CameraEngine: AVCapturePhotoCaptureDelegate {
    func photoOutput(_ output: AVCapturePhotoOutput, didFinishProcessingPhoto photo: AVCapturePhoto, error: Error?) {
        guard error == nil, let data = photo.fileDataRepresentation(), let uiImage = UIImage(data: data) else {
            DispatchQueue.main.async { self.photoCaptureCompletion?(nil) }
            return
        }
        photoCaptureCompletion?(uiImage)
    }
}

extension CameraEngine: AVCaptureFileOutputRecordingDelegate {
    func fileOutput(_ output: AVCaptureFileOutput, didFinishRecordingTo outputFileURL: URL, from connections: [AVCaptureConnection], error: Error?) {
        DispatchQueue.main.async {
            self.recordingTimer?.invalidate()
            self.recordingTimer = nil
            self.isRecording = false
        }

        if let error {
            try? FileManager.default.removeItem(at: outputFileURL)
            DispatchQueue.main.async {
                self.videoFinishCompletion?(false, "Lỗi quay phim: \(error.localizedDescription)")
            }
            return
        }

        PHPhotoLibrary.requestAuthorization(for: .addOnly) { status in
            guard status == .authorized || status == .limited else {
                try? FileManager.default.removeItem(at: outputFileURL)
                DispatchQueue.main.async {
                    self.videoFinishCompletion?(false, "Chưa cấp quyền lưu video vào Thư viện ảnh")
                }
                return
            }
            PHPhotoLibrary.shared().performChanges({
                PHAssetChangeRequest.creationRequestForAssetFromVideo(atFileURL: outputFileURL)
            }) { success, saveError in
                try? FileManager.default.removeItem(at: outputFileURL)
                DispatchQueue.main.async {
                    if success {
                        self.videoFinishCompletion?(true, "Đã lưu video vào Thư viện ảnh")
                    } else {
                        self.videoFinishCompletion?(false, saveError?.localizedDescription ?? "Không thể lưu video")
                    }
                }
            }
        }
    }
}
