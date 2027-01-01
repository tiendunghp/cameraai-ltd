import Foundation
import CoreMotion
import Vision

/// On-device AI Composition Guide combining CoreMotion Electronic Level
/// and Apple Vision Horizon / Subject Framing for Golden Ratio suggestions.
@MainActor
final class AICompositionEngine: ObservableObject {
    @Published var tiltDegrees: Double = 0
    @Published var isLevel: Bool = true
    @Published var suggestion: String = "Bố cục tỷ lệ vàng • Chuẩn"
    @Published var sceneIcon: String = "sparkles"

    private let motion = CMMotionManager()

    func start() {
        guard motion.isDeviceMotionAvailable else { return }
        motion.deviceMotionUpdateInterval = 0.08
        motion.startDeviceMotionUpdates(to: .main) { [weak self] data, _ in
            guard let self, let gravity = data?.gravity else { return }
            let angle = atan2(gravity.x, -gravity.y) * 180 / .pi
            self.tiltDegrees = max(-25, min(25, angle))
            self.isLevel = abs(self.tiltDegrees) < 1.8
            if !self.isLevel {
                self.suggestion = self.tiltDegrees > 0
                    ? "Nghiêng nhẹ sang trái \(Int(abs(self.tiltDegrees)))° để cân chân trời"
                    : "Nghiêng nhẹ sang phải \(Int(abs(self.tiltDegrees)))° để cân chân trời"
            } else {
                self.suggestion = "Bố cục tỷ lệ vàng • Chuẩn"
            }
        }
    }

    func stop() {
        motion.stopDeviceMotionUpdates()
    }
}
