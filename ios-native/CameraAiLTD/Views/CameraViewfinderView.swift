import SwiftUI
import Photos

/// Thumb-Zone First 3-tier Camera Viewfinder (OLED Black)
/// - Top Status Bar (Format pill -> Bottom Sheet, Electronic Level + AI Scene, Flash + Settings)
/// - Clean Interactive Viewfinder (60fps Metal live brand simulation + GPS/Date-Time HUD + AI Composition)
/// - One-Hand Control Deck (Fujifilm/Canon/Sony/Nikon live selector, Adaptive Lenses, Pro Manual Dial, Shutter, Modes)
struct CameraViewfinderView: View {
    @EnvironmentObject var app: AppCoordinator
    @StateObject private var camera = CameraEngine()
    @StateObject private var location = LocationWatermarkManager()
    @StateObject private var compAI = AICompositionEngine()

    @State private var selectedMode: CameraMode = .photo
    @State private var aspectRatio: AspectRatioOption = .fourThree
    @State private var selectedBrand: CameraBrand = .fujifilm
    @State private var showBrandDrawer = true
    @State private var showManualBar = false
    @State private var showFormatSheet = false
    @State private var isDraggingDial = false
    @State private var focusPoint: CGPoint?
    @State private var evDraft: Double = 0

    private let amber = Color(red: 0.96, green: 0.72, blue: 0.18)
    private let device = AdaptiveDeviceEngine.shared

    var brandProfiles: [FilmProfile] {
        FilmProfile.catalog.filter { $0.brand == selectedBrand }
    }

    var body: some View {
        VStack(spacing: 6) {
            // ── TIER 1: TOP STATUS BAR ──
            HStack {
                Button {
                    HapticsManager.shared.dialTick(enabled: app.hapticsEnabled)
                    showFormatSheet = true
                } label: {
                    HStack(spacing: 4) {
                        Text(selectedMode == .proRaw && device.supportsProRAW48MP ? "ProRAW 48MP" : selectedMode == .video ? "4K60" : "HEIF 12MP")
                            .foregroundColor(amber)
                        Text("• \(aspectRatio.rawValue)")
                            .foregroundColor(.white.opacity(0.8))
                    }
                    .font(.system(size: 11, weight: .bold))
                    .padding(.horizontal, 10)
                    .padding(.vertical, 6)
                    .background(.ultraThinMaterial, in: Capsule())
                }

                Spacer()

                // Electronic Level + Brand Title
                VStack(spacing: 2) {
                    HStack(spacing: 4) {
                        Image(systemName: compAI.sceneIcon)
                            .font(.system(size: 10))
                            .foregroundColor(amber)
                        Text("CameraAi.LTD")
                            .font(.system(size: 11, weight: .bold))
                    }
                    ZStack {
                        Rectangle().fill(Color.white.opacity(0.2)).frame(width: 44, height: 1)
                        Rectangle()
                            .fill(compAI.isLevel ? Color.green : amber)
                            .frame(width: 24, height: 1.5)
                            .rotationEffect(.degrees(compAI.tiltDegrees))
                    }
                }

                Spacer()

                HStack(spacing: 6) {
                    Button {
                        camera.tracker.isEnabled.toggle()
                        if !camera.tracker.isEnabled { camera.tracker.reset() }
                        HapticsManager.shared.lensSwitch(enabled: app.hapticsEnabled)
                    } label: {
                        HStack(spacing: 3) {
                            Image(systemName: "viewfinder")
                            Text("AI Track")
                        }
                        .font(.system(size: 10, weight: .bold))
                        .foregroundColor(camera.tracker.isEnabled ? .green : .white)
                        .padding(.horizontal, 8)
                        .frame(height: 30)
                        .background(.ultraThinMaterial, in: Capsule())
                    }

                    Button {
                        camera.flashEnabled.toggle()
                        HapticsManager.shared.dialTick(enabled: app.hapticsEnabled)
                    } label: {
                        Image(systemName: camera.flashEnabled ? "bolt.fill" : "bolt.slash")
                            .foregroundColor(camera.flashEnabled ? amber : .white)
                            .frame(width: 30, height: 30)
                            .background(.ultraThinMaterial, in: Circle())
                    }

                    Button {
                        app.showSettings = true
                    } label: {
                        Image(systemName: "gearshape.fill")
                            .foregroundColor(.white)
                            .frame(width: 30, height: 30)
                            .background(.ultraThinMaterial, in: Circle())
                    }
                }
            }
            .padding(.horizontal, 12)
            .opacity(isDraggingDial ? 0 : 1)
            .animation(.easeOut(duration: 0.16), value: isDraggingDial)

            // ── TIER 2: INTERACTIVE METAL VIEWFINDER ──
            GeometryReader { geo in
                ZStack {
                    MetalViewfinderRepresentable(renderer: camera.renderer)
                        .clipShape(RoundedRectangle(cornerRadius: 20))
                        .contentShape(Rectangle())
                        .onTapGesture { pt in
                            focusPoint = pt
                            let norm = CGPoint(x: pt.x / max(1, geo.size.width), y: pt.y / max(1, geo.size.height))
                            camera.lockFocusAndExposure(at: norm)
                            if camera.tracker.isEnabled {
                                camera.tracker.lockAt(normalizedTopLeft: norm)
                            }
                            HapticsManager.shared.dialTick(enabled: app.hapticsEnabled)
                        }
                        .gesture(
                            DragGesture(minimumDistance: 36)
                                .onEnded { g in
                                    if abs(g.translation.width) > abs(g.translation.height) {
                                        cycleProfile(next: g.translation.width < 0)
                                    }
                                }
                        )

                    // Top active simulation pill + AI Composition Guide
                    VStack {
                        HStack {
                            HStack(spacing: 6) {
                                Circle().fill(amber).frame(width: 7, height: 7)
                                Text("\(camera.selectedProfile.brand.rawValue) • \(camera.selectedProfile.name)")
                                    .font(.system(size: 11, weight: .bold))
                            }
                            .padding(.horizontal, 10)
                            .padding(.vertical, 5)
                            .background(.ultraThinMaterial, in: Capsule())
                            Spacer()
                        }

                        if app.aiCompositionEnabled && !isDraggingDial {
                            Text(compAI.suggestion)
                                .font(.system(size: 10, weight: .semibold))
                                .foregroundColor(compAI.isLevel ? .green : amber)
                                .padding(.horizontal, 10)
                                .padding(.vertical, 4)
                                .background(.ultraThinMaterial, in: Capsule())
                        }

                        Spacer()

                        // LIVE GPS COORDINATES + LOCATION + DATE/TIME HUD
                        if app.watermark.enabled && !isDraggingDial {
                            HStack {
                                VStack(alignment: .leading, spacing: 2) {
                                    if app.watermark.showDateTime {
                                        Text(location.formattedDateTime)
                                            .font(.system(size: 10, weight: .bold, design: .monospaced))
                                            .foregroundColor(amber)
                                    }
                                    if app.watermark.showLocationName {
                                        Text(location.locationName)
                                            .font(.system(size: 10, weight: .medium))
                                            .foregroundColor(.white)
                                    }
                                    if app.watermark.showCoordinates {
                                        Text("GPS \(location.formattedCoordinates)")
                                            .font(.system(size: 9.5, weight: .medium, design: .monospaced))
                                            .foregroundColor(.white.opacity(0.75))
                                    }
                                }
                                .padding(.horizontal, 10)
                                .padding(.vertical, 6)
                                .background(.ultraThinMaterial, in: RoundedRectangle(cornerRadius: 12))
                                Spacer()
                            }
                        }
                    }
                    .padding(10)

                    // Khung Tracking AI bám nét chủ thể
                    if camera.tracker.isEnabled, let rect = camera.tracker.trackedRect {
                        let w = rect.width * geo.size.width
                        let h = rect.height * geo.size.height
                        let cx = rect.midX * geo.size.width
                        let cy = rect.midY * geo.size.height
                        ZStack(alignment: .top) {
                            RoundedRectangle(cornerRadius: 8)
                                .stroke(Color.green, lineWidth: 2)
                                .frame(width: w, height: h)
                            Text("✦ \(camera.tracker.statusLabel) • \(camera.tracker.confidence)%")
                                .font(.system(size: 9.5, weight: .bold, design: .monospaced))
                                .foregroundColor(.green)
                                .padding(.horizontal, 6)
                                .padding(.vertical, 2)
                                .background(.ultraThinMaterial, in: Capsule())
                                .offset(y: -22)
                        }
                        .position(x: cx, y: cy)
                    }

                    // Focus Reticle
                    if let pt = focusPoint, !camera.tracker.isEnabled {
                        Circle()
                            .stroke(amber, lineWidth: 1.5)
                            .frame(width: 56, height: 56)
                            .position(pt)
                    }
                }
            }
            .padding(.horizontal, 6)

            // ── TIER 3: ONE-HAND CONTROL DECK (THUMB ZONE) ──
            VStack(spacing: 8) {
                // Brand Simulation Drawer (Fujifilm / Canon / Sony / Nikon / Film)
                if showBrandDrawer && !isDraggingDial {
                    VStack(spacing: 6) {
                        ScrollView(.horizontal, showsIndicators: false) {
                            HStack(spacing: 6) {
                                ForEach(CameraBrand.allCases) { brand in
                                    Button {
                                        selectedBrand = brand
                                        if let first = FilmProfile.catalog.first(where: { $0.brand == brand }) {
                                            applyProfile(first)
                                        }
                                    } label: {
                                        Text(brand.rawValue)
                                            .font(.system(size: 11, weight: .bold))
                                            .padding(.horizontal, 10)
                                            .padding(.vertical, 5)
                                            .background(selectedBrand == brand ? amber.opacity(0.22) : Color.white.opacity(0.06), in: Capsule())
                                            .foregroundColor(selectedBrand == brand ? amber : .white.opacity(0.75))
                                    }
                                }
                            }
                        }

                        ScrollView(.horizontal, showsIndicators: false) {
                            HStack(spacing: 6) {
                                ForEach(brandProfiles) { prof in
                                    Button {
                                        applyProfile(prof)
                                    } label: {
                                        Text(prof.shortName)
                                            .font(.system(size: 11, weight: camera.selectedProfile.id == prof.id ? .bold : .medium))
                                            .padding(.horizontal, 10)
                                            .padding(.vertical, 6)
                                            .background(camera.selectedProfile.id == prof.id ? amber.opacity(0.18) : Color.white.opacity(0.05), in: RoundedRectangle(cornerRadius: 10))
                                            .overlay(
                                                RoundedRectangle(cornerRadius: 10)
                                                    .stroke(camera.selectedProfile.id == prof.id ? amber : Color.white.opacity(0.1), lineWidth: 1)
                                            )
                                            .foregroundColor(.white)
                                    }
                                }
                            }
                        }
                    }
                    .padding(8)
                    .background(Color.white.opacity(0.05), in: RoundedRectangle(cornerRadius: 16))
                }

                // Lens Selector + Pro M Toggle
                HStack {
                    Button {
                        showBrandDrawer.toggle()
                        HapticsManager.shared.dialTick(enabled: app.hapticsEnabled)
                    } label: {
                        Text("Màu phim")
                            .font(.system(size: 10, weight: .bold))
                            .padding(.horizontal, 10)
                            .padding(.vertical, 6)
                            .background(showBrandDrawer ? amber.opacity(0.2) : Color.white.opacity(0.08), in: Capsule())
                            .foregroundColor(showBrandDrawer ? amber : .white)
                    }

                    Spacer()

                    HStack(spacing: 6) {
                        ForEach(device.availableLenses) { lens in
                            let active = abs(camera.currentZoom - lens.zoomFactor) < 0.15
                            Button {
                                HapticsManager.shared.lensSwitch(enabled: app.hapticsEnabled)
                                camera.setZoom(lens.zoomFactor)
                            } label: {
                                Text(lens.label)
                                    .font(.system(size: 11, weight: .bold, design: .monospaced))
                                    .frame(width: active ? 34 : 28, height: 26)
                                    .background(active ? amber.opacity(0.24) : Color.clear, in: Capsule())
                                    .foregroundColor(active ? amber : .white.opacity(0.75))
                            }
                        }
                    }
                    .padding(.horizontal, 6)
                    .padding(.vertical, 3)
                    .background(Color.white.opacity(0.08), in: Capsule())

                    Spacer()

                    Button {
                        showManualBar.toggle()
                        HapticsManager.shared.dialTick(enabled: app.hapticsEnabled)
                    } label: {
                        Text("Thủ công")
                            .font(.system(size: 10, weight: .heavy))
                            .padding(.horizontal, 10)
                            .padding(.vertical, 6)
                            .background(showManualBar ? amber.opacity(0.22) : Color.white.opacity(0.08), in: Capsule())
                            .foregroundColor(showManualBar ? amber : .white)
                    }
                }

                // Expanded Manual EV & Focus Peaking Bar
                if showManualBar {
                    VStack(spacing: 6) {
                        RulerDialView(
                            label: "Phơi sáng (EV)",
                            value: $evDraft,
                            range: -2.0...2.0,
                            step: 0.1,
                            hapticsEnabled: app.hapticsEnabled,
                            onDragStateChange: { isDraggingDial = $0 }
                        )
                        .onChange(of: evDraft) { val in
                            camera.setManualExposure(iso: camera.currentISO, evBias: Float(val), wbKelvin: camera.currentWBKelvin)
                        }

                        HStack {
                            Toggle("Báo nét tay", isOn: $camera.focusPeakingEnabled)
                                .font(.system(size: 11, weight: .semibold))
                                .tint(amber)
                                .onChange(of: camera.focusPeakingEnabled) { _ in camera.syncRendererUniforms() }

                            Toggle("Ảnh tự nhiên", isOn: $camera.naturalLookEnabled)
                                .font(.system(size: 11, weight: .semibold))
                                .tint(amber)
                                .onChange(of: camera.naturalLookEnabled) { _ in camera.syncRendererUniforms() }
                        }
                        .padding(.horizontal, 8)
                    }
                    .padding(.vertical, 6)
                    .background(Color.white.opacity(0.06), in: RoundedRectangle(cornerRadius: 14))
                }

                // Main Action Row (adapts to Left-Handed / Right-Handed)
                HStack {
                    if app.leftHanded {
                        flipButton
                        Spacer()
                        shutterButton
                        Spacer()
                        thumbnailButton
                    } else {
                        thumbnailButton
                        Spacer()
                        shutterButton
                        Spacer()
                        flipButton
                    }
                }
                .padding(.horizontal, 22)

                // Bottom Mode Strip
                HStack(spacing: 14) {
                    ForEach(CameraMode.allCases) { m in
                        Button {
                            selectedMode = m
                            HapticsManager.shared.dialTick(enabled: app.hapticsEnabled)
                        } label: {
                            Text(m.rawValue)
                                .font(.system(size: 10.5, weight: selectedMode == m ? .heavy : .semibold))
                                .foregroundColor(selectedMode == m ? amber : .white.opacity(0.5))
                        }
                    }
                }
                .padding(.bottom, 4)
            }
            .padding(.horizontal, 10)
        }
        .background(Color.black.ignoresSafeArea())
        .onAppear {
            camera.start()
            compAI.start()
        }
        .onDisappear {
            camera.stop()
            compAI.stop()
        }
        .sheet(isPresented: $showFormatSheet) {
            VStack(spacing: 16) {
                Text("Tỷ lệ khung hình & Chế độ Natural Look")
                    .font(.headline)
                Picker("Tỷ lệ", selection: $aspectRatio) {
                    ForEach(AspectRatioOption.allCases) { ar in
                        Text(ar.rawValue).tag(ar)
                    }
                }
                .pickerStyle(.segmented)
                Toggle("Natural Look (Tắt Smart HDR quá nét)", isOn: $camera.naturalLookEnabled)
                    .tint(amber)
                Spacer()
            }
            .padding(20)
            .presentationDetents([.fraction(0.32)])
        }
    }

    private var thumbnailButton: some View {
        Button {
            if let latest = app.capturedItems.first {
                app.activeEditingItem = latest
            } else {
                app.showSmartRoll = true
            }
        } label: {
            Group {
                if let latest = app.capturedItems.first {
                    Image(uiImage: latest.image)
                        .resizable()
                        .scaledToFill()
                } else {
                    Image(systemName: "photo.on.rectangle.angled")
                        .foregroundColor(.white.opacity(0.6))
                }
            }
            .frame(width: 48, height: 48)
            .background(Color.white.opacity(0.08))
            .clipShape(RoundedRectangle(cornerRadius: 12))
            .overlay(RoundedRectangle(cornerRadius: 12).stroke(Color.white.opacity(0.3), lineWidth: 1.5))
        }
    }

    private var shutterButton: some View {
        Button {
            HapticsManager.shared.shutterRelease(enabled: app.hapticsEnabled)
            camera.capturePhoto(proRaw: selectedMode == .proRaw) { rawImg in
                guard let rawImg else { return }
                let stamped = location.stamp(
                    image: rawImg,
                    profile: camera.selectedProfile,
                    lensLabel: "\(Int(24 * camera.currentZoom))mm",
                    iso: Int(camera.currentISO),
                    shutter: "1/125",
                    config: app.watermark
                )
                UIImageWriteToSavedPhotosAlbum(stamped, nil, nil, nil)
                let item = CapturedPhotoItem(
                    image: stamped,
                    originalImage: rawImg,
                    createdAt: Date(),
                    profile: camera.selectedProfile,
                    lensLabel: "\(Int(24 * camera.currentZoom))mm",
                    iso: Int(camera.currentISO),
                    shutterLabel: "1/125",
                    coordinate: location.coordinate,
                    locationName: location.locationName,
                    aiTags: [camera.selectedProfile.brand.rawValue, selectedMode.rawValue],
                    isBestShot: compAI.isLevel
                )
                app.capturedItems.insert(item, at: 0)
                if selectedMode == .aiStudio {
                    app.activeEditingItem = item
                }
            }
        } label: {
            ZStack {
                Circle()
                    .stroke(selectedMode == .video ? Color.red : amber, lineWidth: 2.5)
                    .frame(width: 72, height: 72)
                Circle()
                    .fill(selectedMode == .video ? Color.red : Color.white)
                    .frame(width: 58, height: 58)
            }
        }
    }

    private var flipButton: some View {
        Button {
            HapticsManager.shared.lensSwitch(enabled: app.hapticsEnabled)
            camera.flipCamera()
        } label: {
            Image(systemName: "arrow.triangle.2.circlepath.camera")
                .font(.system(size: 18))
                .foregroundColor(.white)
                .frame(width: 48, height: 48)
                .background(Color.white.opacity(0.09), in: Circle())
        }
    }

    private func applyProfile(_ profile: FilmProfile) {
        camera.selectedProfile = profile
        selectedBrand = profile.brand
        camera.syncRendererUniforms()
        HapticsManager.shared.dialTick(enabled: app.hapticsEnabled)
    }

    private func cycleProfile(next: Bool) {
        let all = FilmProfile.catalog
        guard let idx = all.firstIndex(where: { $0.id == camera.selectedProfile.id }) else { return }
        let nextIdx = next ? (idx + 1) % all.count : (idx - 1 + all.count) % all.count
        applyProfile(all[nextIdx])
    }
}
