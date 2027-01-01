import UIKit

/// Tiered Haptics providing distinct physical feel across lens switches,
/// continuous ruler dial ticks, mechanical shutter clicks, and AI completions.
@MainActor
final class HapticsManager {
    static let shared = HapticsManager()

    private let selection = UISelectionFeedbackGenerator()
    private let lightImpact = UIImpactFeedbackGenerator(style: .light)
    private let heavyImpact = UIImpactFeedbackGenerator(style: .heavy)
    private let notification = UINotificationFeedbackGenerator()

    private init() {
        selection.prepare()
        lightImpact.prepare()
        heavyImpact.prepare()
    }

    func dialTick(enabled: Bool = true) {
        guard enabled else { return }
        selection.selectionChanged()
        selection.prepare()
    }

    func lensSwitch(enabled: Bool = true) {
        guard enabled else { return }
        lightImpact.impactOccurred(intensity: 0.72)
        lightImpact.prepare()
    }

    func shutterRelease(enabled: Bool = true) {
        guard enabled else { return }
        heavyImpact.impactOccurred(intensity: 1.0)
        heavyImpact.prepare()
    }

    func aiSuccess(enabled: Bool = true) {
        guard enabled else { return }
        notification.notificationOccurred(.success)
    }
}
