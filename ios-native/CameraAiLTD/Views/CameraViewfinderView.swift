import SwiftUI
import Photos
import UIKit

/// Thumb-Zone First 3-tier Camera Viewfinder (OLED Black)
/// - Top Status Bar (Format pill -> Bottom Sheet, Electronic Level + AI Scene, Flash + Settings)
/// - Clean Interactive Viewfinder (60fps Metal live brand simulation + GPS/Date-Time HUD + AI Composition + Pinch Zoom)
/// - One-Hand Control Deck (Fujifilm/Canon/Sony/Nikon live selector, Adaptive Lenses, Pro Manual Dial, Shutter, Modes)
struct CameraViewfinderView: View {
    @EnvironmentObject var app: AppCoordinator
    @StateObject private var camera = CameraEngine()
    @StateObject private var location = LocationWatermarkManager(startServices: false)
    @StateObject private var compAI = AICompositionEngine()

    @State private var selectedMode: CameraMode = .photo
    @State private var captureFormat: CaptureFormatOption = .heif
    @State private var aspectRatio: AspectRatioOption = .fourThree
    @State private var selectedBrand: CameraBrand = .fujifilm
    @State private var activeSeason: SeasonEffectOption = .none
    @State private var bokehStyle: BokehStyleOption = .rainbow
    @State private var bokehAperture: Double = 1.8
    @State private var showPoseGuide = false
    @State private var poseCategory: PoseGuideCategory = .standing
    @State private var activeBackgroundLabel: String = ""
    @State private var showBackgroundSheet = false
    @State private var backgroundPromptText: String = ""
    @StateObject private var bgVoice = VoiceToEditManager()
    @State private var flagship = FlagshipAIConfig()
    @State private var showFlagshipSheet = false
    @State private var ringMode: Int = 0 // 0: Tiêu cự, 1: EV, 2: WB
    @State private var showBrandDrawer = true
    @State private var showManualBar = false
    @State private var showFormatSheet = false
    @State private var showStampSheet = false
    @State private var isDraggingDial = false
    @State private var focusPoint: CGPoint?
    @State private var evDraft: Double = 0
    @State private var wbDraft: Double = 5500
    @State private var basePinchZoom: CGFloat = 1.0
    @State private var showShutterFlash = false
    @State private var toastMessage: String?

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
                        Text(selectedMode == .video ? "4K60" : captureFormat.rawValue)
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

                // Electronic Level + Brand Title / Recording Timer
                VStack(spacing: 2) {
                    if camera.isRecording {
                        HStack(spacing: 5) {
                            Circle().fill(Color.red).frame(width: 8, height: 8)
                            Text(formattedDuration(camera.recordingDuration))
                                .font(.system(size: 12, weight: .bold, design: .monospaced))
                                .foregroundColor(.red)
                        }
                    } else {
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
                }

                Spacer()

                HStack(spacing: 6) {
                    Button {
                        camera.tracker.isEnabled.toggle()
                        if !camera.tracker.isEnabled { camera.tracker.reset() }
                        HapticsManager.shared.lensSwitch(enabled: app.hapticsEnabled)
                        showToast(camera.tracker.isEnabled ? "Bám mắt Eye-AF: BẬT (tự bám mắt khi di chuyển)" : "Bám mắt Eye-AF: TẮT")
                    } label: {
                        HStack(spacing: 3) {
                            Image(systemName: "eye.fill")
                            Text("Bám mắt")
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
                let frameSize = fittedViewfinderSize(in: geo.size)
                ZStack {
                    ZStack {
                        MetalViewfinderRepresentable(renderer: camera.renderer)
                            .clipShape(RoundedRectangle(cornerRadius: 20))
                            .contentShape(Rectangle())
                            .onTapGesture { pt in
                                focusPoint = pt
                                let norm = CGPoint(
                                    x: pt.x / max(1, frameSize.width),
                                    y: pt.y / max(1, frameSize.height)
                                )
                                camera.lockFocusAndExposure(at: norm)
                                if camera.tracker.isEnabled {
                                    camera.tracker.lockAt(normalizedTopLeft: norm)
                                    showToast("Tracking AI • Đã khóa chủ thể")
                                }
                                HapticsManager.shared.dialTick(enabled: app.hapticsEnabled)
                                DispatchQueue.main.asyncAfter(deadline: .now() + 1.4) {
                                    if focusPoint == pt { focusPoint = nil }
                                }
                            }
                            .gesture(
                                DragGesture(minimumDistance: 36)
                                    .onEnded { g in
                                        if abs(g.translation.width) > abs(g.translation.height) {
                                            cycleProfile(next: g.translation.width < 0)
                                        }
                                    }
                            )
                            .simultaneousGesture(
                                MagnificationGesture()
                                    .onChanged { scale in
                                        let target = max(0.5, min(10.0, basePinchZoom * scale))
                                        camera.setZoom(target)
                                    }
                                    .onEnded { _ in
                                        basePinchZoom = camera.currentZoom
                                    }
                            )

                        // Shutter flash feedback
                        if showShutterFlash {
                            RoundedRectangle(cornerRadius: 20)
                                .fill(Color.white.opacity(0.65))
                                .allowsHitTesting(false)
                        }

                        // Permission Denied or No Hardware Fallback Overlay
                        if camera.authorizationDenied {
                            VStack(spacing: 12) {
                                Image(systemName: "camera.fill.badge.ellipsis")
                                    .font(.system(size: 36))
                                    .foregroundColor(amber)
                                Text("CameraAi.LTD cần quyền Camera")
                                    .font(.headline)
                                    .foregroundColor(.white)
                                Text("Hãy bật quyền truy cập Camera trong Cài đặt iPhone để chụp ảnh & quay video.")
                                    .font(.caption)
                                    .multilineTextAlignment(.center)
                                    .foregroundColor(.white.opacity(0.75))
                                    .padding(.horizontal, 24)
                                Button("Mở Cài đặt iPhone") {
                                    if let url = URL(string: UIApplication.openSettingsURLString) {
                                        UIApplication.shared.open(url)
                                    }
                                }
                                .font(.system(size: 13, weight: .bold))
                                .foregroundColor(.black)
                                .padding(.horizontal, 16)
                                .padding(.vertical, 9)
                                .background(amber, in: Capsule())
                            }
                            .frame(maxWidth: .infinity, maxHeight: .infinity)
                            .background(Color.black.opacity(0.85), in: RoundedRectangle(cornerRadius: 20))
                        } else if !camera.hasCameraHardware {
                            VStack(spacing: 10) {
                                Image(systemName: "iphone.slash")
                                    .font(.system(size: 32))
                                    .foregroundColor(amber)
                                Text("Chưa phát hiện phần cứng Camera")
                                    .font(.subheadline.bold())
                                    .foregroundColor(.white)
                                Button("Mở Thư viện & Studio AI") {
                                    app.showSmartRoll = true
                                }
                                .font(.system(size: 12, weight: .bold))
                                .foregroundColor(.black)
                                .padding(.horizontal, 14)
                                .padding(.vertical, 8)
                                .background(amber, in: Capsule())
                            }
                            .frame(maxWidth: .infinity, maxHeight: .infinity)
                            .background(Color(white: 0.08), in: RoundedRectangle(cornerRadius: 20))
                        }

                        // Top active simulation pill + AI Composition Guide + Long Exposure Progress
                        VStack {
                            HStack(spacing: 6) {
                                HStack(spacing: 5) {
                                    Circle().fill(amber).frame(width: 7, height: 7)
                                    Text("\(camera.selectedProfile.brand.rawValue) • \(camera.selectedProfile.shortName)")
                                        .font(.system(size: 10.5, weight: .bold))
                                        .lineLimit(1)
                                }
                                .padding(.horizontal, 9)
                                .padding(.vertical, 5)
                                .background(.ultraThinMaterial, in: Capsule())

                                Spacer()

                                Button {
                                    showPoseGuide.toggle()
                                    HapticsManager.shared.dialTick(enabled: app.hapticsEnabled)
                                } label: {
                                    Text("Tạo dáng")
                                        .font(.system(size: 10, weight: .bold))
                                        .foregroundColor(showPoseGuide ? .black : .white)
                                        .padding(.horizontal, 8)
                                        .padding(.vertical, 5)
                                        .background(showPoseGuide ? amber : Color.black.opacity(0.45), in: Capsule())
                                }

                                Button {
                                    showBackgroundSheet = true
                                    HapticsManager.shared.dialTick(enabled: app.hapticsEnabled)
                                } label: {
                                    Text(activeBackgroundLabel.isEmpty ? "Đổi nền AI" : "Nền: \(activeBackgroundLabel)")
                                        .font(.system(size: 10, weight: .bold))
                                        .lineLimit(1)
                                        .foregroundColor(activeBackgroundLabel.isEmpty ? .white : .black)
                                        .padding(.horizontal, 8)
                                        .padding(.vertical, 5)
                                        .background(activeBackgroundLabel.isEmpty ? Color.black.opacity(0.45) : Color.cyan, in: Capsule())
                                }

                                Button {
                                    showFlagshipSheet = true
                                    HapticsManager.shared.dialTick(enabled: app.hapticsEnabled)
                                } label: {
                                    Text("4 Hãng AI")
                                        .font(.system(size: 10, weight: .bold))
                                        .foregroundColor(.black)
                                        .padding(.horizontal, 8)
                                        .padding(.vertical, 5)
                                        .background(amber, in: Capsule())
                                }
                            }

                            // Sony Xperia 1 VIII — AI Camera Assistant gợi ý nhanh 1 chạm
                            if flagship.sonyAlphaAssistant && !isDraggingDial && !showPoseGuide {
                                Button {
                                    if let sonyProf = FilmProfile.catalog.first(where: { $0.id == "sony-fl" }) {
                                        applyProfile(sonyProf)
                                    }
                                    camera.setZoom(1.5)
                                    showToast("Alpha AI: Đã áp Sony FL • 35mm")
                                } label: {
                                    HStack(spacing: 4) {
                                        Image(systemName: "sparkles")
                                            .font(.system(size: 9))
                                            .foregroundColor(.purple)
                                        Text("Alpha AI: Gợi ý Sony FL • 35mm (chạm áp dụng)")
                                            .font(.system(size: 9.5, weight: .bold))
                                            .foregroundColor(.white)
                                    }
                                    .padding(.horizontal, 10)
                                    .padding(.vertical, 4)
                                    .background(Color.black.opacity(0.62), in: Capsule())
                                }
                            }

                            if showPoseGuide {
                                VStack(spacing: 5) {
                                    ScrollView(.horizontal, showsIndicators: false) {
                                        HStack(spacing: 5) {
                                            ForEach(PoseGuideCategory.allCases) { cat in
                                                Button {
                                                    poseCategory = cat
                                                    HapticsManager.shared.dialTick(enabled: app.hapticsEnabled)
                                                } label: {
                                                    Text(cat.rawValue)
                                                        .font(.system(size: 9.5, weight: .bold))
                                                        .padding(.horizontal, 8)
                                                        .padding(.vertical, 4)
                                                        .background(poseCategory == cat ? amber : Color.black.opacity(0.55), in: Capsule())
                                                        .foregroundColor(poseCategory == cat ? .black : .white)
                                                }
                                            }
                                        }
                                    }
                                    Text(poseCategory.tip)
                                        .font(.system(size: 10, weight: .medium))
                                        .foregroundColor(.white)
                                        .multilineTextAlignment(.center)
                                        .padding(.horizontal, 10)
                                        .padding(.vertical, 4)
                                        .background(Color.black.opacity(0.55), in: Capsule())
                                }
                            }

                            if app.aiCompositionEnabled && !isDraggingDial && !showPoseGuide {
                                Text(compAI.suggestion)
                                    .font(.system(size: 10, weight: .semibold))
                                    .foregroundColor(compAI.isLevel ? .green : amber)
                                    .padding(.horizontal, 10)
                                    .padding(.vertical, 4)
                                    .background(.ultraThinMaterial, in: Capsule())
                            }

                            if camera.isCapturingLongExposure {
                                VStack(spacing: 4) {
                                    Text("Đang gộp khung hình phơi sáng AI...")
                                        .font(.system(size: 11, weight: .bold))
                                        .foregroundColor(amber)
                                    ProgressView(value: camera.longExposureProgress)
                                        .tint(amber)
                                        .frame(width: 160)
                                }
                                .padding(10)
                                .background(.ultraThinMaterial, in: RoundedRectangle(cornerRadius: 12))
                            }

                            Spacer()

                            if let toast = toastMessage {
                                Text(toast)
                                    .font(.system(size: 11, weight: .semibold))
                                    .foregroundColor(.white)
                                    .padding(.horizontal, 12)
                                    .padding(.vertical, 6)
                                    .background(Color.black.opacity(0.75), in: Capsule())
                                    .padding(.bottom, 4)
                            }

                            // LIVE DEVICE + GPS COORDINATES + LOCATION + DATE/TIME HUD (chạm để tùy chỉnh)
                            if app.watermark.enabled && !isDraggingDial {
                                HStack {
                                    Button {
                                        showStampSheet = true
                                    } label: {
                                        VStack(alignment: .leading, spacing: 2) {
                                            if app.watermark.showProjectName && !app.watermark.projectName.trimmingCharacters(in: .whitespaces).isEmpty {
                                                Text("✦ \(app.watermark.projectName)")
                                                    .font(.system(size: 10, weight: .heavy))
                                                    .foregroundColor(amber)
                                            }
                                            if app.watermark.showDeviceName {
                                                HStack(spacing: 4) {
                                                    Image(systemName: "camera.fill")
                                                        .font(.system(size: 9))
                                                        .foregroundColor(amber)
                                                    Text(app.watermark.customDeviceName.isEmpty ? "iPhone 20 Pro Max" : app.watermark.customDeviceName)
                                                        .font(.system(size: 10.5, weight: .bold))
                                                        .foregroundColor(.white)
                                                    Image(systemName: "pencil")
                                                        .font(.system(size: 8.5))
                                                        .foregroundColor(.white.opacity(0.6))
                                                }
                                            }
                                            if app.watermark.showNote && !app.watermark.customNote.trimmingCharacters(in: .whitespaces).isEmpty {
                                                Text("📝 \(app.watermark.customNote)")
                                                    .font(.system(size: 9.5, weight: .medium))
                                                    .foregroundColor(.white.opacity(0.88))
                                            }
                                            if app.watermark.showDateTime {
                                                Text(location.effectiveDateTime(config: app.watermark))
                                                    .font(.system(size: 10, weight: .bold, design: .monospaced))
                                                    .foregroundColor(amber)
                                            }
                                            if app.watermark.showLocationName {
                                                Text(location.effectiveLocationName(config: app.watermark))
                                                    .font(.system(size: 10, weight: .medium))
                                                    .foregroundColor(.white)
                                            }
                                            if app.watermark.showCoordinates {
                                                Text("GPS \(location.effectiveCoordinates(config: app.watermark))")
                                                    .font(.system(size: 9.5, weight: .medium, design: .monospaced))
                                                    .foregroundColor(.white.opacity(0.75))
                                            }
                                        }
                                        .padding(.horizontal, 10)
                                        .padding(.vertical, 6)
                                        .background(.ultraThinMaterial, in: RoundedRectangle(cornerRadius: 12))
                                    }
                                    Spacer()
                                    // Nút Ra lệnh Giọng nói toàn diện ngay vùng ngón cái
                                    Button {
                                        HapticsManager.shared.dialTick(enabled: app.hapticsEnabled)
                                        bgVoice.toggleListening { spoken in
                                            executeNativeVoiceCommand(spoken)
                                        }
                                    } label: {
                                        HStack(spacing: 4) {
                                            Image(systemName: bgVoice.isListening ? "mic.fill" : "mic")
                                                .font(.system(size: 11, weight: .bold))
                                            Text(bgVoice.isListening ? "Đang nghe..." : "Giọng nói")
                                                .font(.system(size: 10.5, weight: .bold))
                                        }
                                        .foregroundColor(bgVoice.isListening ? .white : Color.green)
                                        .padding(.horizontal, 10)
                                        .padding(.vertical, 6)
                                        .background(bgVoice.isListening ? Color.red.opacity(0.85) : Color.black.opacity(0.65), in: Capsule())
                                    }
                                }
                            }
                        }
                        .padding(10)

                        // Khung Tracking AI Bám Mắt (Eye-AF) thời gian thực (Apple Vision)
                        if camera.tracker.isEnabled, let rect = camera.tracker.trackedRect {
                            let w = max(44, rect.width * frameSize.width)
                            let h = max(44, rect.height * frameSize.height)
                            let cx = rect.midX * frameSize.width
                            let cy = rect.midY * frameSize.height
                            ZStack(alignment: .top) {
                                RoundedRectangle(cornerRadius: 10)
                                    .stroke(Color.green.opacity(0.75), lineWidth: 1.8)
                                    .frame(width: w, height: h)
                                Text("✦ \(camera.tracker.statusLabel) • \(camera.tracker.confidence)%")
                                    .font(.system(size: 9.5, weight: .bold, design: .monospaced))
                                    .foregroundColor(.green)
                                    .padding(.horizontal, 7)
                                    .padding(.vertical, 2)
                                    .background(.ultraThinMaterial, in: Capsule())
                                    .offset(y: -22)
                            }
                            .position(x: cx, y: cy)
                            .allowsHitTesting(false)
                            .animation(.linear(duration: 0.08), value: rect)
                        }

                        if camera.tracker.isEnabled, let eye = camera.tracker.eyePoint {
                            let ex = eye.x * frameSize.width
                            let ey = eye.y * frameSize.height
                            ZStack {
                                RoundedRectangle(cornerRadius: 4)
                                    .stroke(amber, lineWidth: 2)
                                    .frame(width: 24, height: 24)
                                Circle()
                                    .fill(Color.green)
                                    .frame(width: 4, height: 4)
                            }
                            .position(x: ex, y: ey)
                            .allowsHitTesting(false)
                            .animation(.linear(duration: 0.06), value: eye)
                        }

                        // Lớp khung hướng dẫn tạo dáng trực quan trên khung ngắm
                        if showPoseGuide {
                            PoseSilhouetteGuideView(category: poseCategory, accent: amber)
                                .allowsHitTesting(false)
                        }

                        // Focus Reticle
                        if let pt = focusPoint, !camera.tracker.isEnabled {
                            Circle()
                                .stroke(amber, lineWidth: 1.5)
                                .frame(width: 56, height: 56)
                                .position(pt)
                                .allowsHitTesting(false)
                        }
                    }
                    .frame(width: frameSize.width, height: frameSize.height)
                }
                .frame(maxWidth: .infinity, maxHeight: .infinity)
            }
            .padding(.horizontal, 6)

            // ── TIER 3: ONE-HAND CONTROL DECK (THUMB ZONE) ──
            VStack(spacing: 8) {
                // Thanh điều khiển Xóa phông Bokeh đa sắc / Tia ống kính
                if selectedMode == .portrait && !isDraggingDial {
                    VStack(spacing: 6) {
                        HStack(spacing: 6) {
                            Text(String(format: "f/%.1f", bokehAperture))
                                .font(.system(size: 11, weight: .bold, design: .monospaced))
                                .foregroundColor(amber)
                            Slider(value: $bokehAperture, in: 1.2...8.0, step: 0.2)
                                .tint(amber)
                        }
                        ScrollView(.horizontal, showsIndicators: false) {
                            HStack(spacing: 6) {
                                ForEach(BokehStyleOption.allCases) { st in
                                    Button {
                                        bokehStyle = st
                                        HapticsManager.shared.dialTick(enabled: app.hapticsEnabled)
                                    } label: {
                                        Text(st.rawValue)
                                            .font(.system(size: 10.5, weight: .bold))
                                            .padding(.horizontal, 10)
                                            .padding(.vertical, 5)
                                            .background(bokehStyle == st ? amber.opacity(0.24) : Color.white.opacity(0.06), in: Capsule())
                                            .foregroundColor(bokehStyle == st ? amber : .white.opacity(0.8))
                                    }
                                }
                            }
                        }
                    }
                    .padding(8)
                    .background(Color.white.opacity(0.06), in: RoundedRectangle(cornerRadius: 14))
                }

                // Thanh chọn 4 Mùa AI (Xuân / Hè / Thu / Đông kiểu Vivo AI)
                if selectedMode == .seasons && !isDraggingDial {
                    VStack(spacing: 5) {
                        HStack(spacing: 6) {
                            ForEach(SeasonEffectOption.allCases) { s in
                                Button {
                                    activeSeason = s
                                    HapticsManager.shared.dialTick(enabled: app.hapticsEnabled)
                                } label: {
                                    Text(s.rawValue)
                                        .font(.system(size: 10.5, weight: .bold))
                                        .frame(maxWidth: .infinity)
                                        .padding(.vertical, 6)
                                        .background(activeSeason == s ? amber.opacity(0.24) : Color.white.opacity(0.06), in: Capsule())
                                        .foregroundColor(activeSeason == s ? amber : .white.opacity(0.8))
                                }
                            }
                        }
                        Text(activeSeason.subtitle)
                            .font(.system(size: 10))
                            .foregroundColor(.white.opacity(0.7))
                    }
                    .padding(8)
                    .background(Color.white.opacity(0.06), in: RoundedRectangle(cornerRadius: 14))
                }

                // Brand Simulation Drawer (Tự nhiên / Fuji / Leica / Street / Canon / Sony / Nikon)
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

                // Xiaomi 17 Ultra — Vòng xoay cơ học nhanh (Tiêu cự / EV / WB)
                if flagship.xiaomiMechanicalRing {
                    VStack(spacing: 5) {
                        HStack {
                            Text("Vòng xoay cơ học")
                                .font(.system(size: 10, weight: .bold))
                                .foregroundColor(amber)
                            Spacer()
                            Picker("Chức năng", selection: $ringMode) {
                                Text("Tiêu cự").tag(0)
                                Text("EV").tag(1)
                                Text("WB").tag(2)
                            }
                            .pickerStyle(.segmented)
                            .frame(width: 185)
                        }
                        if ringMode == 0 {
                            RulerDialView(
                                label: "Tiêu cự (x)",
                                value: Binding(
                                    get: { Double(camera.currentZoom) },
                                    set: { camera.setZoom(CGFloat($0)) }
                                ),
                                range: 0.5...10.0,
                                step: 0.2,
                                hapticsEnabled: app.hapticsEnabled,
                                onDragStateChange: { isDraggingDial = $0 }
                            )
                        } else if ringMode == 1 {
                            RulerDialView(
                                label: "Bù sáng EV",
                                value: $evDraft,
                                range: -2.0...2.0,
                                step: 0.1,
                                hapticsEnabled: app.hapticsEnabled,
                                onDragStateChange: { isDraggingDial = $0 }
                            )
                            .onChange(of: evDraft) { val in
                                camera.setManualExposure(iso: camera.currentISO, evBias: Float(val), wbKelvin: Float(wbDraft))
                            }
                        } else {
                            RulerDialView(
                                label: "Cân bằng trắng K",
                                value: $wbDraft,
                                range: 2800...8000,
                                step: 100,
                                hapticsEnabled: app.hapticsEnabled,
                                onDragStateChange: { isDraggingDial = $0 }
                            )
                            .onChange(of: wbDraft) { val in
                                camera.setManualExposure(iso: camera.currentISO, evBias: Float(evDraft), wbKelvin: Float(val))
                            }
                        }
                    }
                    .padding(8)
                    .background(Color.white.opacity(0.06), in: RoundedRectangle(cornerRadius: 14))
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
                                basePinchZoom = lens.zoomFactor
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

                // Expanded Manual EV, WB Kelvin & Focus Peaking Bar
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
                            camera.setManualExposure(iso: camera.currentISO, evBias: Float(val), wbKelvin: Float(wbDraft))
                        }

                        RulerDialView(
                            label: "Cân bằng trắng (K)",
                            value: $wbDraft,
                            range: 2800...8000,
                            step: 100,
                            hapticsEnabled: app.hapticsEnabled,
                            onDragStateChange: { isDraggingDial = $0 }
                        )
                        .onChange(of: wbDraft) { val in
                            camera.setManualExposure(iso: camera.currentISO, evBias: Float(evDraft), wbKelvin: Float(val))
                        }

                        HStack(spacing: 10) {
                            Toggle("Báo nét", isOn: $camera.focusPeakingEnabled)
                                .font(.system(size: 11, weight: .semibold))
                                .tint(amber)
                                .onChange(of: camera.focusPeakingEnabled) { _ in camera.syncRendererUniforms() }

                            Toggle("Tự nhiên", isOn: $camera.naturalLookEnabled)
                                .font(.system(size: 11, weight: .semibold))
                                .tint(amber)
                                .onChange(of: camera.naturalLookEnabled) { _ in camera.syncRendererUniforms() }

                            Button("AUTO") {
                                evDraft = 0
                                wbDraft = 5500
                                camera.resetAutoExposureAndWB()
                                HapticsManager.shared.dialTick(enabled: app.hapticsEnabled)
                            }
                            .font(.system(size: 10, weight: .heavy, design: .monospaced))
                            .foregroundColor(.black)
                            .padding(.horizontal, 8)
                            .padding(.vertical, 5)
                            .background(amber, in: Capsule())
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

                // Bottom Mode Strip (5 cột cân đối, không cắt chữ tiếng Việt)
                HStack(spacing: 4) {
                    ForEach(CameraMode.allCases) { m in
                        Button {
                            guard !camera.isRecording else { return }
                            selectedMode = m
                            HapticsManager.shared.dialTick(enabled: app.hapticsEnabled)
                        } label: {
                            Text(m.rawValue)
                                .font(.system(size: 11, weight: selectedMode == m ? .bold : .medium))
                                .lineLimit(1)
                                .minimumScaleFactor(0.82)
                                .foregroundColor(selectedMode == m ? amber : .white.opacity(0.6))
                                .frame(maxWidth: .infinity)
                        }
                    }
                }
                .padding(.bottom, 4)
            }
            .padding(.horizontal, 10)
        }
        .background(Color.black.ignoresSafeArea())
        .onAppear {
            // Trì hoãn nhẹ để khung hình SwiftUI lên mượt trước khi khởi động phần cứng Camera/GPS/Motion (chống văng iOS 27)
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.15) {
                camera.start()
                compAI.start()
            }
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.85) {
                location.startIfNeeded()
            }
        }
        .onDisappear {
            camera.stop()
            compAI.stop()
        }
        .sheet(isPresented: $showStampSheet) {
            NavigationStack {
                Form {
                    Section("Thiết bị chụp ảnh hiển thị") {
                        Toggle("Hiển thị tên thiết bị", isOn: $app.watermark.showDeviceName)
                        TextField("VD: iPhone 20 Pro Max, Leica Q3...", text: $app.watermark.customDeviceName)
                    }
                    Section("Watermark Tên Dự Án & Ghi Chú") {
                        Toggle("Hiển thị tên dự án", isOn: $app.watermark.showProjectName)
                        TextField("VD: Dự án Phố Cổ 2026", text: $app.watermark.projectName)
                        Toggle("Hiển thị ghi chú trực tiếp", isOn: $app.watermark.showNote)
                        TextField("Ghi chú chèn lên ảnh/video...", text: $app.watermark.customNote)
                    }
                    Section("Vị trí, Tọa độ & Thời gian") {
                        Toggle("Tùy chỉnh thủ công theo ý muốn", isOn: $app.watermark.useCustomStamp)
                        if app.watermark.useCustomStamp {
                            TextField("Tên địa điểm (VD: Hồ Hoàn Kiếm, Hà Nội)", text: $app.watermark.customLocationName)
                            TextField("Vĩ độ (VD: 21.02851)", text: $app.watermark.customLatitude)
                                .keyboardType(.decimalPad)
                            TextField("Kinh độ (VD: 105.85417)", text: $app.watermark.customLongitude)
                                .keyboardType(.decimalPad)
                            DatePicker("Ngày & Giờ chụp", selection: $app.watermark.customDate)
                        }
                    }
                }
                .navigationTitle("Watermark & Vị trí")
                .toolbar {
                    Button("Xong") { showStampSheet = false }
                }
            }
            .presentationDetents([.medium, .large])
        }
        .sheet(isPresented: $showBackgroundSheet) {
            NavigationStack {
                VStack(spacing: 14) {
                    Text("Đổi Background trực tiếp bằng dòng lệnh hoặc giọng nói")
                        .font(.subheadline)
                        .foregroundColor(.secondary)
                    HStack(spacing: 8) {
                        Button {
                            bgVoice.toggleListening { spoken in
                                backgroundPromptText = spoken
                                activeBackgroundLabel = spoken
                                showToast("Đổi nền AI: \(spoken)")
                            }
                        } label: {
                            Image(systemName: bgVoice.isListening ? "mic.fill" : "mic")
                                .foregroundColor(bgVoice.isListening ? .white : amber)
                                .frame(width: 38, height: 38)
                                .background(bgVoice.isListening ? Color.red : Color.white.opacity(0.1), in: Circle())
                        }
                        TextField("VD: Biển hoàng hôn, Tuyết rơi Tokyo, Studio...", text: $backgroundPromptText)
                            .textFieldStyle(.roundedBorder)
                        Button("Áp dụng") {
                            activeBackgroundLabel = backgroundPromptText.trimmingCharacters(in: .whitespaces)
                            showToast(activeBackgroundLabel.isEmpty ? "Đã khôi phục nền gốc" : "Đổi nền AI: \(activeBackgroundLabel)")
                            showBackgroundSheet = false
                        }
                        .buttonStyle(.borderedProminent)
                        .tint(amber)
                    }
                    HStack(spacing: 8) {
                        ForEach(["Biển hoàng hôn", "Phố đêm Tokyo", "Rừng hoa xuân", "Studio xám"], id: \.self) { preset in
                            Button(preset) {
                                activeBackgroundLabel = preset
                                backgroundPromptText = preset
                                showToast("Đổi nền AI: \(preset)")
                                showBackgroundSheet = false
                            }
                            .font(.system(size: 11, weight: .semibold))
                            .padding(.horizontal, 10)
                            .padding(.vertical, 6)
                            .background(Color.white.opacity(0.1), in: Capsule())
                        }
                    }
                    if !activeBackgroundLabel.isEmpty {
                        Button("Khôi phục nền thực tế", role: .destructive) {
                            activeBackgroundLabel = ""
                            backgroundPromptText = ""
                            showBackgroundSheet = false
                        }
                    }
                    Spacer()
                }
                .padding(18)
                .navigationTitle("Đổi nền AI trực tiếp")
                .toolbar {
                    Button("Đóng") {
                        bgVoice.stopListening()
                        showBackgroundSheet = false
                    }
                }
            }
            .presentationDetents([.fraction(0.42)])
        }
        .sheet(isPresented: $showFlagshipSheet) {
            NavigationStack {
                Form {
                    Section("1. vivo X300 Ultra — VS1+ & BlueImage 200MP") {
                        Toggle("BlueImage 200MP (Màu đa phổ chuẩn xác)", isOn: $flagship.vivoBlueImage)
                        Toggle("Chụp thể thao siêu nét 60fps", isOn: $flagship.vivoSports60fps)
                        Toggle("Chống rung gimbal chuẩn CIPA 7.0 (3°)", isOn: $flagship.vivoCipaStabilizer)
                        HStack {
                            Button("35mm") { camera.setZoom(1.46); showFlagshipSheet = false }
                            Spacer()
                            Button("85mm") { camera.setZoom(3.54); showFlagshipSheet = false }
                            Spacer()
                            Button("200mm") { camera.setZoom(8.33); showFlagshipSheet = false }
                            Spacer()
                            Button("400mm") { camera.setZoom(10.0); showFlagshipSheet = false }
                        }
                        .buttonStyle(.bordered)
                    }
                    Section("2. Xiaomi 17 Ultra — HyperAI & Vòng xoay cơ học") {
                        Toggle("HyperAI Cục bộ (HyperOS 3 On-Device)", isOn: $flagship.xiaomiHyperAI)
                        Toggle("Vòng xoay cơ học (Tiêu cự / EV / WB)", isOn: $flagship.xiaomiMechanicalRing)
                        HStack {
                            Button("Tele 3.2x") { camera.setZoom(3.2); showFlagshipSheet = false }
                            Spacer()
                            Button("Tele 4.3x") { camera.setZoom(4.3); showFlagshipSheet = false }
                        }
                        .buttonStyle(.bordered)
                    }
                    Section("3. Sony Xperia 1 VIII — Trợ lý sáng tạo Alpha") {
                        Toggle("AI Camera Assistant (Gợi ý Creative Look)", isOn: $flagship.sonyAlphaAssistant)
                        Toggle("RAW Đa khung hình (16/24/70mm HDR)", isOn: $flagship.sonyRawMultiFrame)
                        Toggle("Auto Framing (Tự căn khung khi quay)", isOn: $flagship.sonyAutoFraming)
                    }
                    Section("4. Samsung Galaxy S26 Ultra — Galaxy AI & Đêm") {
                        Toggle("Nightography Video (Quay đêm F1.4)", isOn: $flagship.samsungNightography)
                        Toggle("AI Image Enhancer (Tăng cường 200MP)", isOn: $flagship.samsungImageEnhancer)
                        Text("Photo Assist ngôn ngữ tự nhiên (VD: \"Biến thành tiệc sinh nhật\") có sẵn trong Studio AI → Phép màu AI.")
                            .font(.caption)
                            .foregroundColor(.secondary)
                    }
                }
                .navigationTitle("Camera AI 4 Hãng")
                .toolbar {
                    Button("Xong") { showFlagshipSheet = false }
                }
            }
            .presentationDetents([.large])
        }
        .sheet(isPresented: $showFormatSheet) {
            VStack(spacing: 16) {
                Text("Định dạng ảnh (RAW / HEIF / Phơi sáng) & Tỷ lệ")
                    .font(.headline)
                Picker("Định dạng chụp", selection: $captureFormat) {
                    ForEach(CaptureFormatOption.allCases) { fmt in
                        Text(fmt.rawValue).tag(fmt)
                    }
                }
                .pickerStyle(.segmented)
                Picker("Tỷ lệ", selection: $aspectRatio) {
                    ForEach(AspectRatioOption.allCases) { ar in
                        Text(ar.rawValue).tag(ar)
                    }
                }
                .pickerStyle(.segmented)
                Toggle("Natural Look (Tắt Smart HDR quá nét)", isOn: $camera.naturalLookEnabled)
                    .tint(amber)
                    .onChange(of: camera.naturalLookEnabled) { _ in camera.syncRendererUniforms() }
                Spacer()
            }
            .padding(20)
            .presentationDetents([.fraction(0.42)])
        }
    }

    private func fittedViewfinderSize(in available: CGSize) -> CGSize {
        guard available.width > 10, available.height > 10 else { return available }
        let ratio = aspectRatio.portraitRatio
        let availRatio = available.width / available.height
        if availRatio > ratio {
            return CGSize(width: available.height * ratio, height: available.height)
        } else {
            return CGSize(width: available.width, height: available.width / ratio)
        }
    }

    private var thumbnailButton: some View {
        Button {
            app.showSmartRoll = true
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
            handleShutterTap()
        } label: {
            ZStack {
                Circle()
                    .stroke(selectedMode == .video ? Color.red : amber, lineWidth: 2.5)
                    .frame(width: 72, height: 72)

                if selectedMode == .video && camera.isRecording {
                    RoundedRectangle(cornerRadius: 8)
                        .fill(Color.red)
                        .frame(width: 28, height: 28)
                } else {
                    Circle()
                        .fill(selectedMode == .video ? Color.red : Color.white)
                        .frame(width: 58, height: 58)
                }
            }
        }
        .disabled(camera.isCapturingLongExposure)
    }

    private var flipButton: some View {
        Button {
            HapticsManager.shared.lensSwitch(enabled: app.hapticsEnabled)
            camera.flipCamera()
            basePinchZoom = 1.0
        } label: {
            Image(systemName: "arrow.triangle.2.circlepath.camera")
                .font(.system(size: 18))
                .foregroundColor(.white)
                .frame(width: 48, height: 48)
                .background(Color.white.opacity(0.09), in: Circle())
        }
        .disabled(camera.isRecording)
    }

    private func handleShutterTap() {
        HapticsManager.shared.shutterRelease(enabled: app.hapticsEnabled)

        if selectedMode == .video {
            camera.toggleVideoRecording { success, msg in
                showToast(msg)
                if success {
                    HapticsManager.shared.aiSuccess(enabled: app.hapticsEnabled)
                }
            }
            return
        }

        camera.refreshTelemetry()
        triggerShutterFlash()

        if captureFormat == .longExp || captureFormat == .rawMultiFrame || flagship.sonyRawMultiFrame {
            let frames = captureFormat == .longExp ? 10 : 6
            camera.captureLongExposure(frameCount: frames, aspectRatio: aspectRatio) { graded, original in
                finalizeCapturedPhoto(graded: graded, original: original)
            }
            return
        }

        camera.capturePhoto(proRaw: captureFormat == .proRaw, aspectRatio: aspectRatio) { graded, original in
            finalizeCapturedPhoto(graded: graded, original: original)
        }
    }

    private func finalizeCapturedPhoto(graded: UIImage?, original: UIImage?) {
        guard let graded, let original else {
            showToast("Không thể chụp ảnh, vui lòng thử lại")
            return
        }
        let lensText = "\(Int((24.0 * camera.currentZoom).rounded()))mm"
        let isoVal = Int(camera.currentISO)
        let shutterText = camera.currentShutterLabel

        let withEffects = AIStudioEngine.shared.applyLiveCameraEffects(
            image: graded,
            season: selectedMode == .seasons ? activeSeason : .none,
            bokehStyle: selectedMode == .portrait ? bokehStyle : nil,
            aperture: bokehAperture,
            nightography: flagship.samsungNightography,
            blueImage: flagship.vivoBlueImage
        )

        let stamped = location.stamp(
            image: withEffects,
            profile: camera.selectedProfile,
            lensLabel: lensText,
            iso: isoVal,
            shutter: shutterText,
            config: app.watermark
        )

        saveImageToPhotoLibrary(stamped)

        let item = CapturedPhotoItem(
            image: stamped,
            originalImage: original,
            createdAt: Date(),
            profile: camera.selectedProfile,
            lensLabel: lensText,
            iso: isoVal,
            shutterLabel: shutterText,
            coordinate: location.coordinate,
            locationName: location.locationName,
            aiTags: [camera.selectedProfile.brand.rawValue, selectedMode.rawValue],
            isBestShot: compAI.isLevel
        )
        app.capturedItems.insert(item, at: 0)
        showToast("Đã lưu ảnh \(camera.selectedProfile.shortName)")

        if selectedMode == .aiStudio {
            app.activeEditingItem = item
        }
    }

    private func saveImageToPhotoLibrary(_ image: UIImage) {
        PHPhotoLibrary.requestAuthorization(for: .addOnly) { status in
            guard status == .authorized || status == .limited else { return }
            PHPhotoLibrary.shared().performChanges({
                PHAssetChangeRequest.creationRequestForAsset(from: image)
            })
        }
    }

    private func triggerShutterFlash() {
        showShutterFlash = true
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.1) {
            showShutterFlash = false
        }
    }

    private func showToast(_ message: String) {
        toastMessage = message
        DispatchQueue.main.asyncAfter(deadline: .now() + 2.2) {
            if toastMessage == message {
                toastMessage = nil
            }
        }
    }

    private func formattedDuration(_ seconds: TimeInterval) -> String {
        let total = Int(seconds)
        return String(format: "%02d:%02d", total / 60, total % 60)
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

    private func executeNativeVoiceCommand(_ raw: String) {
        let low = raw.lowercased()
        if low.contains("chụp") || low.contains("shoot") {
            showToast("🎙️ Chụp ảnh ngay")
            handleShutterTap()
            return
        }
        if low.contains("quay phim") || low.contains("quay video") {
            selectedMode = .video
            showToast("🎙️ Bắt đầu quay phim")
            handleShutterTap()
            return
        }
        if low.contains("đổi camera") || low.contains("đảo camera") || low.contains("camera trước") {
            camera.flipCamera()
            showToast("🎙️ Đã đảo camera")
            return
        }
        if low.contains("đông") || low.contains("tuyết") {
            selectedMode = .seasons; activeSeason = .winter; showToast("🎙️ Mùa Đông tuyết rơi")
        } else if low.contains("thu") || low.contains("lá phong") {
            selectedMode = .seasons; activeSeason = .autumn; showToast("🎙️ Mùa Thu lá phong")
        } else if low.contains("xuân") || low.contains("anh đào") {
            selectedMode = .seasons; activeSeason = .spring; showToast("🎙️ Mùa Xuân hoa anh đào")
        } else if low.contains("hè") || low.contains("hạ") {
            selectedMode = .seasons; activeSeason = .summer; showToast("🎙️ Mùa Hè nắng vàng")
        } else if low.contains("xóa phông") || low.contains("chân dung") {
            selectedMode = .portrait; showToast("🎙️ Chế độ Xóa phông")
        } else if low.contains("bám mắt") {
            camera.tracker.isEnabled = !low.contains("tắt")
            showToast(camera.tracker.isEnabled ? "🎙️ Đã bật Bám mắt AI" : "🎙️ Đã tắt Bám mắt AI")
        } else if low.contains("vòng xoay") || low.contains("cơ học") {
            flagship.xiaomiMechanicalRing = !low.contains("tắt")
            showToast("🎙️ Vòng xoay cơ học Xiaomi")
        } else if low.contains("tạo dáng") {
            showPoseGuide = !low.contains("tắt")
            if low.contains("ngồi") { poseCategory = .sitting }
            else if low.contains("hoa") { poseCategory = .flowers }
            else if low.contains("cầu thang") { poseCategory = .stairs }
            else if low.contains("nhóm") { poseCategory = .group }
            else { poseCategory = .standing }
            showToast("🎙️ Tạo dáng: \(poseCategory.rawValue)")
        } else if low.contains("leica"), let p = FilmProfile.catalog.first(where: { $0.id == "leica-classic" }) {
            applyProfile(p); showToast("🎙️ Màu Leica Classic")
        } else if low.contains("fuji"), let p = FilmProfile.catalog.first(where: { $0.id == "fuji-classic-chrome" }) {
            applyProfile(p); showToast("🎙️ Màu Fuji Classic Chrome")
        } else if low.contains("zoom 5") || low.contains("200mm") {
            camera.setZoom(5.0); showToast("🎙️ Zoom 5x Tele")
        } else if low.contains("zoom 2") || low.contains("85mm") {
            camera.setZoom(2.0); showToast("🎙️ Zoom 2x Chân dung")
        } else {
            showToast("🎙️ Đã nhận: \(raw)")
        }
    }
}

/// Khung hướng dẫn tạo dáng trực quan trên khung ngắm cho 5 chủ đề chụp ảnh
private struct PoseSilhouetteGuideView: View {
    let category: PoseGuideCategory
    let accent: Color

    var body: some View {
        GeometryReader { geo in
            let w = geo.size.width
            let h = geo.size.height
            ZStack {
                switch category {
                case .standing:
                    Path { p in
                        p.addEllipse(in: CGRect(x: w * 0.43, y: h * 0.16, width: w * 0.14, height: w * 0.14))
                        p.move(to: CGPoint(x: w * 0.5, y: h * 0.27))
                        p.addLine(to: CGPoint(x: w * 0.46, y: h * 0.54))
                        p.addLine(to: CGPoint(x: w * 0.38, y: h * 0.85))
                        p.move(to: CGPoint(x: w * 0.46, y: h * 0.54))
                        p.addLine(to: CGPoint(x: w * 0.58, y: h * 0.84))
                        p.move(to: CGPoint(x: w * 0.37, y: h * 0.34))
                        p.addLine(to: CGPoint(x: w * 0.62, y: h * 0.37))
                    }
                    .stroke(accent.opacity(0.72), style: StrokeStyle(lineWidth: 2, dash: [6, 5]))
                case .sitting:
                    Path { p in
                        p.addEllipse(in: CGRect(x: w * 0.42, y: h * 0.24, width: w * 0.14, height: w * 0.14))
                        p.move(to: CGPoint(x: w * 0.49, y: h * 0.35))
                        p.addLine(to: CGPoint(x: w * 0.47, y: h * 0.58))
                        p.addLine(to: CGPoint(x: w * 0.64, y: h * 0.64))
                        p.addLine(to: CGPoint(x: w * 0.56, y: h * 0.85))
                        p.move(to: CGPoint(x: w * 0.32, y: h * 0.6))
                        p.addLine(to: CGPoint(x: w * 0.68, y: h * 0.6))
                    }
                    .stroke(accent.opacity(0.72), style: StrokeStyle(lineWidth: 2, dash: [6, 5]))
                case .flowers:
                    Path { p in
                        p.addEllipse(in: CGRect(x: w * 0.43, y: h * 0.22, width: w * 0.16, height: w * 0.16))
                        p.addEllipse(in: CGRect(x: w * 0.28, y: h * 0.36, width: w * 0.16, height: w * 0.16))
                        p.move(to: CGPoint(x: w * 0.36, y: h * 0.52))
                        p.addLine(to: CGPoint(x: w * 0.48, y: h * 0.72))
                    }
                    .stroke(Color.pink.opacity(0.8), style: StrokeStyle(lineWidth: 2, dash: [6, 5]))
                case .stairs:
                    Path { p in
                        for step in 0..<4 {
                            let sy = h * (0.45 + CGFloat(step) * 0.12)
                            let sx = w * (0.18 + CGFloat(step) * 0.12)
                            p.move(to: CGPoint(x: sx, y: sy))
                            p.addLine(to: CGPoint(x: w * 0.85, y: sy))
                        }
                        p.addEllipse(in: CGRect(x: w * 0.44, y: h * 0.18, width: w * 0.12, height: w * 0.12))
                    }
                    .stroke(accent.opacity(0.75), style: StrokeStyle(lineWidth: 2, dash: [6, 5]))
                case .group:
                    Path { p in
                        let centers: [(CGFloat, CGFloat)] = [(0.5, 0.26), (0.31, 0.34), (0.69, 0.34)]
                        for (cx, cy) in centers {
                            p.addEllipse(in: CGRect(x: w * (cx - 0.06), y: h * cy, width: w * 0.12, height: w * 0.12))
                        }
                        p.move(to: CGPoint(x: w * 0.22, y: h * 0.78))
                        p.addLine(to: CGPoint(x: w * 0.5, y: h * 0.22))
                        p.addLine(to: CGPoint(x: w * 0.78, y: h * 0.78))
                    }
                    .stroke(Color.cyan.opacity(0.78), style: StrokeStyle(lineWidth: 2, dash: [6, 5]))
                }
            }
        }
    }
}
