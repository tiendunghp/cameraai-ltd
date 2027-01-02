import SwiftUI

@main
struct CameraAiLTDApp: App {
    @StateObject private var appState = AppCoordinator()

    private var isRunningTests: Bool {
        ProcessInfo.processInfo.environment["XCTestConfigurationFilePath"] != nil
    }

    var body: some Scene {
        WindowGroup {
            if isRunningTests {
                Color.black.ignoresSafeArea()
            } else {
                ContentView()
                    .environmentObject(appState)
                    .preferredColorScheme(.dark)
            }
        }
    }
}
