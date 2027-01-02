import Foundation
import Vision
import CoreVideo
import CoreGraphics

/// Tracking AI Bám Mắt (Eye-AF) thời gian thực dùng Apple Vision Framework
/// (VNDetectFaceLandmarksRequest + VNTrackObjectRequest) chạy trực tiếp trên Neural Engine,
/// luôn ưu tiên bám theo mắt chủ thể ngay cả khi di chuyển liên tục.
final class AITrackingEngine: ObservableObject {
    @Published var isEnabled: Bool = false
    @Published var trackedRect: CGRect? = nil // Tọa độ chuẩn hóa (0..1, gốc trên-trái cho SwiftUI)
    @Published var eyePoint: CGPoint? = nil   // Điểm mắt chủ thể chuẩn hóa (0..1, gốc trên-trái)
    @Published var isEyeLocked: Bool = false
    @Published var confidence: Int = 0
    @Published var statusLabel: String = "Bám mắt AI"

    private let sequenceHandler = VNSequenceRequestHandler()
    private var lastObservation: VNDetectedObjectObservation?
    private var relativeEyeOffset = CGPoint(x: 0.5, y: 0.36)
    private let processingQueue = DispatchQueue(label: "ltd.cameraai.tracking", qos: .userInteractive)
    private var frameCounter = 0

    func reset() {
        processingQueue.async {
            self.lastObservation = nil
            self.relativeEyeOffset = CGPoint(x: 0.5, y: 0.36)
            DispatchQueue.main.async {
                self.trackedRect = nil
                self.eyePoint = nil
                self.isEyeLocked = false
                self.confidence = 0
            }
        }
    }

    /// Khóa bám mắt/chủ thể vào đúng vị trí người dùng chạm trên khung ngắm (tọa độ chuẩn hóa 0..1 gốc trên-trái)
    func lockAt(normalizedTopLeft point: CGPoint) {
        let boxW: CGFloat = 0.24
        let boxH: CGFloat = 0.28
        let visionRect = CGRect(
            x: max(0, min(1 - boxW, point.x - boxW / 2)),
            y: max(0, min(1 - boxH, (1.0 - point.y) - boxH / 2)),
            width: boxW,
            height: boxH
        )
        processingQueue.async {
            self.lastObservation = VNDetectedObjectObservation(boundingBox: visionRect)
            self.relativeEyeOffset = CGPoint(x: 0.5, y: 0.36)
            let uiRect = CGRect(x: visionRect.minX, y: 1.0 - visionRect.maxY, width: boxW, height: boxH)
            DispatchQueue.main.async {
                self.isEnabled = true
                self.trackedRect = uiRect
                self.eyePoint = point
                self.isEyeLocked = true
                self.confidence = 98
                self.statusLabel = "Eye-AF • Đã khóa"
            }
        }
    }

    /// Xử lý từng khung hình camera từ AVCaptureVideoDataOutput
    func process(pixelBuffer: CVPixelBuffer, onFocusCenter: @escaping (CGPoint) -> Void) {
        guard isEnabled else { return }
        frameCounter += 1
        if frameCounter % 2 != 0 { return } // 30Hz tracking cực nhẹ pin & mượt trên iPhone

        let runLandmarkRefresh = (frameCounter % 6 == 0) || (lastObservation == nil)

        processingQueue.async {
            // Định kỳ chạy VNDetectFaceLandmarksRequest để bám chính xác đồng tử mắt chủ thể khi di chuyển
            if runLandmarkRefresh {
                let landmarksReq = VNDetectFaceLandmarksRequest()
                let handler = VNImageRequestHandler(cvPixelBuffer: pixelBuffer, orientation: .right)
                if (try? handler.perform([landmarksReq])) != nil,
                   let face = landmarksReq.results?.first {
                    let bb = face.boundingBox
                    self.lastObservation = VNDetectedObjectObservation(boundingBox: bb)
                    let uiRect = CGRect(x: bb.minX, y: 1.0 - bb.maxY, width: bb.width, height: bb.height)

                    var computedEye = CGPoint(x: uiRect.minX + uiRect.width * 0.5, y: uiRect.minY + uiRect.height * 0.36)
                    var eyeFound = false

                    if let landmarks = face.landmarks {
                        let eyeRegion = landmarks.leftPupil ?? landmarks.rightPupil ?? landmarks.leftEye ?? landmarks.rightEye
                        if let region = eyeRegion, !region.normalizedPoints.isEmpty {
                            var sx: CGFloat = 0
                            var sy: CGFloat = 0
                            for pt in region.normalizedPoints {
                                sx += pt.x
                                sy += pt.y
                            }
                            let avgX = sx / CGFloat(region.normalizedPoints.count)
                            let avgY = sy / CGFloat(region.normalizedPoints.count)
                            // Chuyển từ tọa độ tương đối trong boundingBox Vision (gốc dưới-trái) sang tọa độ UI (gốc trên-trái)
                            let normX = bb.minX + avgX * bb.width
                            let normY = 1.0 - (bb.minY + avgY * bb.height)
                            computedEye = CGPoint(x: max(0, min(1, normX)), y: max(0, min(1, normY)))
                            self.relativeEyeOffset = CGPoint(x: avgX, y: 1.0 - avgY)
                            eyeFound = true
                        }
                    }

                    DispatchQueue.main.async {
                        self.trackedRect = uiRect
                        self.eyePoint = computedEye
                        self.isEyeLocked = eyeFound
                        self.confidence = max(85, Int(face.confidence * 100))
                        self.statusLabel = eyeFound ? "Eye-AF • Bám mắt" : "Bám mặt AI"
                        onFocusCenter(computedEye)
                    }
                    return
                }
            }

            // Xen kẽ dùng VNTrackObjectRequest mượt 30fps và duy trì điểm mắt liên tục
            if let obs = self.lastObservation {
                let request = VNTrackObjectRequest(detectedObjectObservation: obs)
                request.trackingLevel = .accurate
                do {
                    try self.sequenceHandler.perform([request], on: pixelBuffer)
                    if let result = request.results?.first as? VNDetectedObjectObservation, result.confidence > 0.35 {
                        self.lastObservation = result
                        let bb = result.boundingBox
                        let uiRect = CGRect(x: bb.minX, y: 1.0 - bb.maxY, width: bb.width, height: bb.height)
                        let eyePt = CGPoint(
                            x: uiRect.minX + uiRect.width * self.relativeEyeOffset.x,
                            y: uiRect.minY + uiRect.height * self.relativeEyeOffset.y
                        )
                        DispatchQueue.main.async {
                            self.trackedRect = uiRect
                            self.eyePoint = eyePt
                            self.isEyeLocked = true
                            self.confidence = Int(result.confidence * 100)
                            self.statusLabel = "Eye-AF • Bám mắt"
                            onFocusCenter(eyePt)
                        }
                        return
                    }
                } catch {
                    self.lastObservation = nil
                }
            }
        }
    }
}
