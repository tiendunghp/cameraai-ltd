import Foundation
import Vision
import CoreVideo
import CoreGraphics

/// Tracking AI thời gian thực dùng Apple Vision Framework (VNDetectFaceRectanglesRequest + VNTrackObjectRequest)
/// chạy trực tiếp trên Neural Engine, bám nét liên tục khuôn mặt & chủ thể chuyển động.
final class AITrackingEngine: ObservableObject {
    @Published var isEnabled: Bool = false
    @Published var trackedRect: CGRect? = nil // Tọa độ chuẩn hóa (0..1, gốc trên-trái cho SwiftUI)
    @Published var confidence: Int = 0
    @Published var statusLabel: String = "Tracking AI"

    private let sequenceHandler = VNSequenceRequestHandler()
    private var lastObservation: VNDetectedObjectObservation?
    private let processingQueue = DispatchQueue(label: "ltd.cameraai.tracking", qos: .userInteractive)
    private var frameCounter = 0

    func reset() {
        processingQueue.async {
            self.lastObservation = nil
            DispatchQueue.main.async {
                self.trackedRect = nil
                self.confidence = 0
            }
        }
    }

    /// Khóa bám nét vào đúng vị trí người dùng chạm trên khung ngắm (tọa độ chuẩn hóa 0..1 gốc trên-trái)
    func lockAt(normalizedTopLeft point: CGPoint) {
        let boxW: CGFloat = 0.24
        let boxH: CGFloat = 0.28
        // Vision dùng gốc dưới-trái
        let visionRect = CGRect(
            x: max(0, min(1 - boxW, point.x - boxW / 2)),
            y: max(0, min(1 - boxH, (1.0 - point.y) - boxH / 2)),
            width: boxW,
            height: boxH
        )
        processingQueue.async {
            self.lastObservation = VNDetectedObjectObservation(boundingBox: visionRect)
            DispatchQueue.main.async {
                self.isEnabled = true
                self.trackedRect = CGRect(x: visionRect.minX, y: 1.0 - visionRect.maxY, width: boxW, height: boxH)
                self.confidence = 98
                self.statusLabel = "Đã khóa chủ thể"
            }
        }
    }

    /// Xử lý từng khung hình camera từ AVCaptureVideoDataOutput
    func process(pixelBuffer: CVPixelBuffer, onFocusCenter: @escaping (CGPoint) -> Void) {
        guard isEnabled else { return }
        frameCounter += 1
        if frameCounter % 2 != 0 { return } // 30Hz tracking cực nhẹ pin & mượt trên iPhone 11 Pro Max

        processingQueue.async {
            if let obs = self.lastObservation {
                let request = VNTrackObjectRequest(detectedObjectObservation: obs)
                request.trackingLevel = .accurate
                do {
                    try self.sequenceHandler.perform([request], on: pixelBuffer)
                    if let result = request.results?.first as? VNDetectedObjectObservation, result.confidence > 0.35 {
                        self.lastObservation = result
                        let bb = result.boundingBox
                        let uiRect = CGRect(x: bb.minX, y: 1.0 - bb.maxY, width: bb.width, height: bb.height)
                        let center = CGPoint(x: uiRect.midX, y: uiRect.midY)
                        DispatchQueue.main.async {
                            self.trackedRect = uiRect
                            self.confidence = Int(result.confidence * 100)
                            self.statusLabel = "Đang bám nét"
                            onFocusCenter(center)
                        }
                        return
                    }
                } catch {
                    self.lastObservation = nil
                }
            }

            // Tự động dò khuôn mặt để khóa bám nét nếu chưa có mục tiêu
            let faceReq = VNDetectFaceRectanglesRequest()
            let handler = VNImageRequestHandler(cvPixelBuffer: pixelBuffer, orientation: .right)
            if (try? handler.perform([faceReq])) != nil,
               let face = faceReq.results?.first {
                let bb = face.boundingBox
                self.lastObservation = VNDetectedObjectObservation(boundingBox: bb)
                let uiRect = CGRect(x: bb.minX, y: 1.0 - bb.maxY, width: bb.width, height: bb.height)
                DispatchQueue.main.async {
                    self.trackedRect = uiRect
                    self.confidence = Int(face.confidence * 100)
                    self.statusLabel = "Khuôn mặt AI"
                }
            }
        }
    }
}
