import SwiftUI

struct ContentView: View {
    @EnvironmentObject var app: AppCoordinator

    var body: some View {
        ZStack {
            Color.black.ignoresSafeArea()
            CameraViewfinderView()
        }
        .fullScreenCover(item: $app.activeEditingItem) { item in
            AIStudioEditorView(item: item)
                .environmentObject(app)
        }
        .sheet(isPresented: $app.showSmartRoll) {
            SmartRollView()
                .environmentObject(app)
        }
        .sheet(isPresented: $app.showSettings) {
            SettingsView()
                .environmentObject(app)
        }
    }
}
