import SwiftUI
import AppIntents

@main
struct CameraAiLTDApp: App {
    @StateObject private var appState = AppCoordinator()

    var body: some Scene {
        WindowGroup {
            ContentView()
                .environmentObject(appState)
                .preferredColorScheme(.dark)
        }
    }
}

/// Enables instant launch (<1s) from iPhone Action Button, Lock Screen Widget & Control Center
struct OpenCameraAiIntent: AppIntent {
    static var title: LocalizedStringResource = "Mở nhanh CameraAi.LTD"
    static var description = IntentDescription("Mở ngay khung ngắm CameraAi.LTD với màu giả lập trực tiếp.")
    static var openAppWhenRun: Bool = true

    func perform() async throws -> some IntentResult {
        return .result()
    }
}

struct CameraAiShortcuts: AppShortcutsProvider {
    static var appShortcuts: [AppShortcut] {
        AppShortcut(
            intent: OpenCameraAiIntent(),
            phrases: [
                "Mở \(.applicationName)",
                "Chụp ảnh bằng \(.applicationName)"
            ],
            shortTitle: "CameraAi.LTD",
            systemImageName: "camera.aperture"
        )
    }
}
