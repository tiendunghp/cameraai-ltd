import Foundation
import AVFoundation
import UIKit

struct AdaptiveLensOption: Identifiable, Hashable {
    let id: String
    let label: String
    let zoomFactor: CGFloat
    let focalLengthMm: String
}

/// Adaptive Engine: automatically adapts lenses, ProRAW 48MP, Apple Log, and AI models
/// across all iPhone generations (iPhone 11/12/13 legacy through Pro/Pro Max with Camera Control).
final class AdaptiveDeviceEngine {
    static let shared = AdaptiveDeviceEngine()

    let supportsProRAW48MP: Bool
    let supportsAppleLog: Bool
    let supportsCameraControl: Bool
    let availableLenses: [AdaptiveLensOption]
    let tierDescription: String

    private init() {
        let discovery = AVCaptureDevice.DiscoverySession(
            deviceTypes: [.builtInUltraWideCamera, .builtInWideAngleCamera, .builtInTelephotoCamera, .builtInTripleCamera, .builtInDualWideCamera],
            mediaType: .video,
            position: .back
        )
        let types = Set(discovery.devices.map { $0.deviceType })
        let hasUltraWide = types.contains(.builtInUltraWideCamera)
        let hasTelephoto = types.contains(.builtInTelephotoCamera) || types.contains(.builtInTripleCamera)

        let wide = AVCaptureDevice.default(.builtInWideAngleCamera, for: .video, position: .back)
        let maxDims = wide?.formats.map { CMVideoFormatDescriptionGetDimensions($0.formatDescription).width }.max() ?? 4032
        self.supportsProRAW48MP = maxDims >= 8000

        if #available(iOS 17.0, *) {
            self.supportsAppleLog = wide?.formats.contains(where: { $0.supportedColorSpaces.contains(.appleLog) }) ?? false
        } else {
            self.supportsAppleLog = false
        }

        if #available(iOS 18.0, *) {
            self.supportsCameraControl = true
        } else {
            self.supportsCameraControl = false
        }

        var lenses: [AdaptiveLensOption] = []
        if hasUltraWide {
            lenses.append(AdaptiveLensOption(id: "0.5", label: "0.5", zoomFactor: 0.5, focalLengthMm: "13mm"))
        }
        lenses.append(AdaptiveLensOption(id: "1x", label: "1x", zoomFactor: 1.0, focalLengthMm: "24mm"))
        lenses.append(AdaptiveLensOption(id: "2x", label: "2x", zoomFactor: 2.0, focalLengthMm: "48mm"))
        if hasTelephoto {
            let teleFactor: CGFloat = supportsProRAW48MP ? 5.0 : 3.0
            let teleLabel = supportsProRAW48MP ? "5x" : "3x"
            let teleMm = supportsProRAW48MP ? "120mm" : "77mm"
            lenses.append(AdaptiveLensOption(id: teleLabel, label: teleLabel, zoomFactor: teleFactor, focalLengthMm: teleMm))
        }
        self.availableLenses = lenses

        if supportsProRAW48MP {
            self.tierDescription = "Pro Engine • 48MP ProRAW + On-Device Neural AI"
        } else {
            self.tierDescription = "Adaptive Lite Engine • Smart Zoom Detail + Natural HDR"
        }
    }
}
