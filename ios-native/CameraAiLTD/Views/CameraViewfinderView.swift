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
    @State private var activeBackground: BackgroundPresetOption = .none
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

                        // LIVE VIEW ĐỔI NỀN AI TRỰC TIẾP NGAY TRÊN MÀN HÌNH CHỤP (trước khi bấm chụp!)
                        if activeBackground != .none {
                            let subjCenter = CGPoint(
                                x: camera.tracker.trackedRect?.midX ?? 0.5,
                                y: camera.tracker.trackedRect?.midY ?? 0.48
                            )
                            LiveBackgroundCanvasOverlay(preset: activeBackground, subjectCenter: subjCenter)
                                .clipShape(RoundedRectangle(cornerRadius: 20))
                                .allowsHitTesting(false)
                        }

                        // LIVE VIEW 4 MÙA AI 60FPS (lá phong, hoa anh đào, hoa phượng, tuyết bám chủ thể & phủ mặt đường ngay trên khung ngắm!)
                        if activeSeason != .none {
                            LiveSeasonsCanvasOverlay(season: activeSeason, trackedRect: camera.tracker.trackedRect)
                                .clipShape(RoundedRectangle(cornerRadius: 20))
                                .allowsHitTesting(false)
                        }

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
                                    Text(activeBackground == .none ? "Đổi nền AI" : "Nền: \(activeBackground.rawValue)")
                                        .font(.system(size: 10, weight: .bold))
                                        .lineLimit(1)
                                        .foregroundColor(activeBackground == .none ? .white : .black)
                                        .padding(.horizontal, 8)
                                        .padding(.vertical, 5)
                                        .background(activeBackground == .none ? Color.black.opacity(0.45) : Color.cyan, in: Capsule())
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

                            if bgVoice.isListening {
                                HStack(spacing: 6) {
                                    Circle().fill(Color.red).frame(width: 8, height: 8)
                                    Text(bgVoice.transcript.isEmpty ? "🎙️ Đang nghe... nói lệnh + \"Hết\"" : "🎙️ \(bgVoice.transcript)")
                                        .font(.system(size: 11, weight: .bold))
                                        .foregroundColor(.white)
                                        .lineLimit(2)
                                }
                                .padding(.horizontal, 12)
                                .padding(.vertical, 7)
                                .background(Color.black.opacity(0.82), in: Capsule())
                                .overlay(Capsule().stroke(Color.green, lineWidth: 1))
                                .padding(.bottom, 4)
                            } else if let toast = toastMessage {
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
                            if m == .seasons && activeSeason == .none {
                                activeSeason = .winter
                            }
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
            bgVoice.stopListening()
        }
        .onChange(of: bgVoice.errorMessage) { err in
            if let err { showToast(err) }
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
                    Text("Nói lệnh + \"Hết\" hoặc chạm chọn nền để đổi TRỰC TIẾP trên màn hình chụp")
                        .font(.subheadline)
                        .foregroundColor(.secondary)
                        .multilineTextAlignment(.center)
                    HStack(spacing: 8) {
                        Button {
                            bgVoice.toggleListening { spoken in
                                backgroundPromptText = spoken
                                if let matched = BackgroundPresetOption.match(command: spoken) {
                                    activeBackground = matched
                                    showToast("Đổi nền trực tiếp: \(matched.rawValue)")
                                } else {
                                    activeBackground = .beachSunset
                                    showToast("Đổi nền AI: \(spoken)")
                                }
                                showBackgroundSheet = false
                            }
                        } label: {
                            Image(systemName: bgVoice.isListening ? "mic.fill" : "mic")
                                .foregroundColor(bgVoice.isListening ? .white : amber)
                                .frame(width: 38, height: 38)
                                .background(bgVoice.isListening ? Color.red : Color.white.opacity(0.1), in: Circle())
                        }
                        TextField("VD: Biển hoàng hôn, Phố đêm Tokyo, Đà Lạt...", text: $backgroundPromptText)
                            .textFieldStyle(.roundedBorder)
                        Button("Áp dụng") {
                            let clean = backgroundPromptText.trimmingCharacters(in: .whitespaces)
                            if clean.isEmpty {
                                activeBackground = .none
                                showToast("Đã khôi phục nền gốc")
                            } else {
                                let matched = BackgroundPresetOption.match(command: clean) ?? .beachSunset
                                activeBackground = matched
                                showToast("Đổi nền trực tiếp: \(matched.rawValue)")
                            }
                            showBackgroundSheet = false
                        }
                        .buttonStyle(.borderedProminent)
                        .tint(amber)
                    }
                    LazyVGrid(columns: [GridItem(.flexible()), GridItem(.flexible()), GridItem(.flexible())], spacing: 8) {
                        ForEach(BackgroundPresetOption.allCases) { preset in
                            Button(preset.rawValue) {
                                activeBackground = preset
                                backgroundPromptText = preset == .none ? "" : preset.rawValue
                                showToast(preset == .none ? "Đã khôi phục nền gốc" : "Đổi nền trực tiếp: \(preset.rawValue)")
                                showBackgroundSheet = false
                            }
                            .font(.system(size: 11, weight: .semibold))
                            .frame(maxWidth: .infinity)
                            .padding(.vertical, 8)
                            .background(activeBackground == preset ? amber.opacity(0.28) : Color.white.opacity(0.1), in: RoundedRectangle(cornerRadius: 10))
                            .foregroundColor(activeBackground == preset ? amber : .primary)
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
            .presentationDetents([.fraction(0.48)])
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
            season: activeSeason,
            bokehStyle: selectedMode == .portrait ? bokehStyle : nil,
            aperture: bokehAperture,
            nightography: flagship.samsungNightography,
            blueImage: flagship.vivoBlueImage,
            backgroundPreset: activeBackground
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
        let cleaned = VoiceToEditManager.stripEndTrigger(raw).cleaned
        let low = cleaned.lowercased()
        guard !low.isEmpty else { return }

        var notes: [String] = []

        // 1. Đổi nền trực tiếp trên màn hình chụp
        if let matchedBg = BackgroundPresetOption.match(command: low) {
            activeBackground = matchedBg
            notes.append(matchedBg == .none ? "Khôi phục nền gốc" : "Đổi nền: \(matchedBg.rawValue)")
        }

        // 2. 4 Mùa AI Live View
        if low.contains("tắt mùa") || low.contains("bỏ mùa") {
            activeSeason = .none; notes.append("Tắt 4 Mùa AI")
        } else if low.contains("đông") || (low.contains("tuyết") && !low.contains("núi tuyết")) {
            selectedMode = .seasons; activeSeason = .winter; notes.append("Mùa Đông tuyết rơi Live")
        } else if low.contains("thu") || low.contains("lá phong") {
            selectedMode = .seasons; activeSeason = .autumn; notes.append("Mùa Thu lá phong Live")
        } else if low.contains("xuân") || low.contains("anh đào") {
            selectedMode = .seasons; activeSeason = .spring; notes.append("Mùa Xuân hoa anh đào Live")
        } else if low.contains("hè") || low.contains("hạ") || low.contains("phượng") {
            selectedMode = .seasons; activeSeason = .summer; notes.append("Mùa Hè hoa phượng Live")
        }

        // 3. Chế độ / Bám mắt / Tạo dáng / Màu giả lập / Flagship AI / Zoom
        if low.contains("xóa phông") || low.contains("xoá phông") || low.contains("chân dung") || low.contains("bokeh") {
            selectedMode = .portrait; notes.append("Xóa phông Bokeh")
        }
        if low.contains("bám mắt") || low.contains("tracking") {
            camera.tracker.isEnabled = !low.contains("tắt")
            notes.append(camera.tracker.isEnabled ? "Bật Bám mắt AI" : "Tắt Bám mắt AI")
        }
        if low.contains("vòng xoay") || low.contains("cơ học") || low.contains("xiaomi") {
            flagship.xiaomiMechanicalRing = !low.contains("tắt")
            notes.append("Vòng xoay cơ học")
        }
        if low.contains("quay đêm") || low.contains("nightography") {
            flagship.samsungNightography = !low.contains("tắt")
            notes.append("Nightography F1.4")
        }
        if low.contains("tạo dáng") {
            showPoseGuide = !low.contains("tắt")
            if low.contains("ngồi") { poseCategory = .sitting }
            else if low.contains("hoa") { poseCategory = .flowers }
            else if low.contains("cầu thang") { poseCategory = .stairs }
            else if low.contains("nhóm") { poseCategory = .group }
            else { poseCategory = .standing }
            notes.append(showPoseGuide ? "Tạo dáng: \(poseCategory.rawValue)" : "Tắt Tạo dáng")
        }
        if low.contains("leica"), let p = FilmProfile.catalog.first(where: { $0.id == "leica-classic" }) {
            applyProfile(p); notes.append("Màu Leica Classic")
        } else if low.contains("fuji") || low.contains("chrome"), let p = FilmProfile.catalog.first(where: { $0.id == "fuji-classic-chrome" }) {
            applyProfile(p); notes.append("Màu Fuji Classic Chrome")
        } else if low.contains("canon"), let p = FilmProfile.catalog.first(where: { $0.id == "canon-portrait" }) {
            applyProfile(p); notes.append("Màu Canon Portrait")
        } else if low.contains("sony"), let p = FilmProfile.catalog.first(where: { $0.id == "sony-fl" }) {
            applyProfile(p); notes.append("Màu Sony FL")
        } else if low.contains("nikon"), let p = FilmProfile.catalog.first(where: { $0.id == "nikon-rich-portrait" }) {
            applyProfile(p); notes.append("Màu Nikon")
        } else if low.contains("đen trắng") || low.contains("acros"), let p = FilmProfile.catalog.first(where: { $0.id == "fuji-acros" }) {
            applyProfile(p); notes.append("Đen trắng ACROS")
        }
        if low.contains("zoom 5") || low.contains("200mm") || low.contains("400mm") {
            camera.setZoom(5.0); notes.append("Zoom 5x Tele")
        } else if low.contains("zoom 2") || low.contains("85mm") {
            camera.setZoom(2.0); notes.append("Zoom 2x")
        } else if low.contains("0.5") || low.contains("góc rộng") {
            camera.setZoom(0.5); notes.append("Góc siêu rộng 0.5x")
        }
        if low.contains("đổi camera") || low.contains("đảo camera") || low.contains("camera trước") {
            camera.flipCamera(); notes.append("Đảo camera")
        }
        if low.contains("quay phim") || low.contains("quay video") {
            selectedMode = .video
            notes.append("Quay phim")
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.15) { handleShutterTap() }
        } else if low.contains("chụp") || low.contains("shoot") {
            notes.append("Chụp ảnh ngay")
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.15) { handleShutterTap() }
        }

        HapticsManager.shared.aiSuccess(enabled: app.hapticsEnabled)
        showToast(notes.isEmpty ? "🎙️ Đã nhận: \(cleaned)" : "🎙️ \(notes.joined(separator: " • "))")
    }
}

/// LIVE VIEW 1: Thay đổi Background trực tiếp trên khung ngắm camera (giữ rõ chủ thể ở giữa, đổi toàn bộ phông xung quanh)
private struct LiveBackgroundCanvasOverlay: View {
    let preset: BackgroundPresetOption
    let subjectCenter: CGPoint

    private var gradientColors: [Color] {
        switch preset {
        case .beachSunset:
            return [Color(red: 0.16, green: 0.11, blue: 0.34), Color(red: 0.96, green: 0.45, blue: 0.25), Color(red: 0.1, green: 0.25, blue: 0.42)]
        case .tokyoNight:
            return [Color(red: 0.04, green: 0.06, blue: 0.18), Color(red: 0.28, green: 0.08, blue: 0.42), Color(red: 0.04, green: 0.18, blue: 0.28)]
        case .parisEiffel:
            return [Color(red: 0.24, green: 0.28, blue: 0.48), Color(red: 0.88, green: 0.62, blue: 0.54), Color(red: 0.26, green: 0.22, blue: 0.28)]
        case .dalatPine:
            return [Color(red: 0.55, green: 0.72, blue: 0.84), Color(red: 0.15, green: 0.34, blue: 0.24), Color(red: 0.07, green: 0.18, blue: 0.12)]
        case .snowAlps:
            return [Color(red: 0.26, green: 0.52, blue: 0.82), Color(red: 0.78, green: 0.9, blue: 0.98), Color(red: 0.92, green: 0.96, blue: 1.0)]
        case .warmCafe:
            return [Color(red: 0.18, green: 0.09, blue: 0.05), Color(red: 0.42, green: 0.21, blue: 0.1), Color(red: 0.12, green: 0.07, blue: 0.04)]
        case .studioWhite:
            return [Color(white: 0.98), Color(white: 0.94), Color(white: 0.9)]
        case .studioBlue:
            return [Color(red: 0.14, green: 0.44, blue: 0.88), Color(red: 0.11, green: 0.36, blue: 0.8), Color(red: 0.09, green: 0.3, blue: 0.72)]
        case .none:
            return [.clear]
        }
    }

    var body: some View {
        GeometryReader { geo in
            let w = geo.size.width
            let h = geo.size.height
            let cx = w * subjectCenter.x
            let cy = h * max(0.45, min(0.7, subjectCenter.y + 0.06))
            LinearGradient(colors: gradientColors, startPoint: .top, endPoint: .bottom)
                .mask(
                    Canvas { ctx, size in
                        ctx.fill(Path(CGRect(origin: .zero, size: size)), with: .color(.white.opacity(0.92)))
                        ctx.blendMode = .destinationOut
                        let cutoutCenter = CGPoint(x: cx, y: cy)
                        let grad = Gradient(stops: [
                            .init(color: .white, location: 0.0),
                            .init(color: .white.opacity(0.95), location: 0.52),
                            .init(color: .clear, location: 1.0)
                        ])
                        let r = max(size.width, size.height) * 0.36
                        ctx.fill(
                            Path(ellipseIn: CGRect(x: cx - r * 0.78, y: cy - r * 1.15, width: r * 1.56, height: r * 2.3)),
                            with: .radialGradient(grad, center: cutoutCenter, startRadius: 4, endRadius: r)
                        )
                    }
                )
        }
    }
}

/// LIVE VIEW 2: 4 Mùa AI 60fps chân thật trực tiếp trên khung ngắm — tuyết/lá/hoa bám lên chủ thể (khi Tracking AI khóa khuôn mặt) & phủ đầy mặt đường!
private struct LiveSeasonsCanvasOverlay: View {
    let season: SeasonEffectOption
    let trackedRect: CGRect?

    var body: some View {
        TimelineView(.animation(minimumInterval: 1.0 / 30.0)) { timeline in
            let t = timeline.date.timeIntervalSinceReferenceDate
            Canvas { ctx, size in
                let w = size.width
                let h = size.height

                switch season {
                case .winter:
                    // 1. Sương lạnh & Tuyết phủ dày mặt đường phía dưới (32% dưới)
                    let roadRect = CGRect(x: 0, y: h * 0.68, width: w, height: h * 0.32)
                    let frostGrad = Gradient(stops: [
                        .init(color: .white.opacity(0.0), location: 0.0),
                        .init(color: Color(red: 0.92, green: 0.97, blue: 1.0).opacity(0.45), location: 0.42),
                        .init(color: .white.opacity(0.82), location: 1.0)
                    ])
                    ctx.fill(Path(roadRect), with: .linearGradient(frostGrad, startPoint: CGPoint(x: 0, y: h * 0.68), endPoint: CGPoint(x: 0, y: h)))

                    // Đụn tuyết nổi khối mềm trên mặt đường
                    for i in 0..<28 {
                        let depth = Double((i * 31) % 100) / 100.0
                        let gx = w * Double((i * 101 + 17) % 1000) / 1000.0
                        let gy = h * (0.72 + depth * 0.26)
                        let rx = 20.0 + depth * 38.0
                        let ry = 4.5 + depth * 10.0
                        ctx.fill(Path(ellipseIn: CGRect(x: gx - rx, y: gy - ry, width: rx * 2, height: ry * 2)),
                                 with: .color(.white.opacity(0.32 + depth * 0.3)))
                    }

                    // 2. Nếu Tracking AI đang thấy chủ thể -> phủ tuyết mềm liền mạch lên đỉnh tóc & vai chủ thể
                    if let tr = trackedRect {
                        let headW = tr.width * w * 0.95
                        let headCx = tr.midX * w
                        let headTopY = tr.minY * h
                        let snowCapGrad = Gradient(colors: [.white.opacity(0.7), .white.opacity(0.0)])
                        ctx.fill(
                            Path(ellipseIn: CGRect(x: headCx - headW * 0.55, y: headTopY - 6, width: headW * 1.1, height: 14)),
                            with: .radialGradient(snowCapGrad, center: CGPoint(x: headCx, y: headTopY), startRadius: 2, endRadius: headW * 0.55)
                        )
                    }

                    // 3. Mưa tuyết 3 tầng độ sâu (mịn xa + bông tuyết trung + bokeh lớn sát ống kính)
                    for i in 0..<90 {
                        let layer = i < 48 ? 0 : (i < 74 ? 1 : 2)
                        let speed = layer == 0 ? 32.0 : (layer == 1 ? 62.0 : 102.0)
                        let py = (Double(i * 41) + t * speed).truncatingRemainder(dividingBy: h + 50) - 25
                        let sway = sin(t * (1.1 + Double(layer) * 0.4) + Double(i)) * (10 + Double(layer) * 10)
                        let rawX = Double(i * 73) + t * (14 + Double(layer) * 12) + sway
                        let px = rawX.truncatingRemainder(dividingBy: w + 40)
                        let fx = px < 0 ? px + w + 40 : px
                        let r = layer == 0 ? 1.8 : (layer == 1 ? 3.8 : 11.5)
                        let op = layer == 0 ? 0.62 : (layer == 1 ? 0.88 : 0.28)
                        ctx.fill(Path(ellipseIn: CGRect(x: fx - r, y: py - r, width: r * 2, height: r * 2)),
                                 with: .color(.white.opacity(op)))
                    }

                case .autumn:
                    let cols: [Color] = [
                        Color(red: 0.84, green: 0.22, blue: 0.12),
                        Color(red: 0.92, green: 0.45, blue: 0.08),
                        Color(red: 0.95, green: 0.68, blue: 0.12)
                    ]
                    if let tr = trackedRect {
                        let headCx = tr.midX * w
                        let shoulderY = tr.maxY * h
                        for k in -2...2 {
                            let px = headCx + CGFloat(k) * tr.width * w * 0.36
                            ctx.fill(Path(ellipseIn: CGRect(x: px - 6, y: shoulderY - 3, width: 12, height: 6)), with: .color(cols[abs(k) % cols.count].opacity(0.85)))
                        }
                    }
                    for i in 0..<58 {
                        let depth = Double((i * 29) % 100) / 100.0
                        let gx = w * Double((i * 79 + 41) % 1000) / 1000.0
                        let gy = h * (0.71 + depth * 0.27)
                        let s = 6.0 + depth * 11.0
                        ctx.fill(Path(ellipseIn: CGRect(x: gx - s, y: gy - s * 0.3 + 2, width: s * 2, height: s * 0.6)), with: .color(.black.opacity(0.26)))
                        ctx.fill(Path(ellipseIn: CGRect(x: gx - s, y: gy - s * 0.42, width: s * 2, height: s * 0.84)), with: .color(cols[i % cols.count].opacity(0.65 + depth * 0.32)))
                    }
                    for i in 0..<30 {
                        let speed = 34.0 + Double(i % 4) * 14.0
                        let py = (Double(i * 53) + t * speed).truncatingRemainder(dividingBy: h + 50) - 25
                        let sway = sin(t * 1.5 + Double(i)) * 22.0
                        let rawX = Double(i * 91) + t * 18.0 + sway
                        let px = rawX.truncatingRemainder(dividingBy: w + 40)
                        let fx = px < 0 ? px + w + 40 : px
                        let s = 6.0 + Double(i % 4) * 2.5
                        let tumble = 0.4 + abs(cos(t * 2.0 + Double(i))) * 0.6
                        ctx.fill(Path(ellipseIn: CGRect(x: fx - s, y: py - s * tumble * 0.65, width: s * 2, height: s * tumble * 1.3)),
                                 with: .color(cols[i % cols.count].opacity(0.86)))
                    }

                case .spring:
                    let cols: [Color] = [
                        Color(red: 1.0, green: 0.82, blue: 0.88),
                        Color(red: 0.99, green: 0.68, blue: 0.78),
                        Color(red: 1.0, green: 0.93, blue: 0.96)
                    ]
                    if let tr = trackedRect {
                        let headCx = tr.midX * w
                        let headTopY = tr.minY * h
                        for k in -2...2 {
                            let px = headCx + CGFloat(k) * tr.width * w * 0.28
                            ctx.fill(Path(ellipseIn: CGRect(x: px - 4, y: headTopY - 2, width: 8, height: 5)), with: .color(cols[abs(k) % cols.count].opacity(0.86)))
                        }
                    }
                    for i in 0..<52 {
                        let depth = Double((i * 37) % 100) / 100.0
                        let gx = w * Double((i * 89 + 19) % 1000) / 1000.0
                        let gy = h * (0.72 + depth * 0.26)
                        let s = 4.5 + depth * 7.5
                        ctx.fill(Path(ellipseIn: CGRect(x: gx - s, y: gy - s * 0.4, width: s * 2, height: s * 0.8)), with: .color(cols[i % cols.count].opacity(0.62 + depth * 0.34)))
                    }
                    for i in 0..<36 {
                        let speed = 26.0 + Double(i % 4) * 12.0
                        let py = (Double(i * 59) + t * speed).truncatingRemainder(dividingBy: h + 40) - 20
                        let sway = sin(t * 1.3 + Double(i)) * 20.0
                        let rawX = Double(i * 107) + t * 20.0 + sway
                        let px = rawX.truncatingRemainder(dividingBy: w + 40)
                        let fx = px < 0 ? px + w + 40 : px
                        let s = 4.5 + Double(i % 3) * 2.5
                        ctx.fill(Path(ellipseIn: CGRect(x: fx - s, y: py - s * 0.55, width: s * 2, height: s * 1.1)),
                                 with: .color(cols[i % cols.count].opacity(0.84)))
                    }

                case .summer:
                    let sunCenter = CGPoint(x: w * 0.88, y: h * 0.08)
                    let sunGrad = Gradient(stops: [
                        .init(color: Color(red: 1, green: 0.96, blue: 0.78).opacity(0.48), location: 0),
                        .init(color: Color(red: 1, green: 0.82, blue: 0.36).opacity(0.16), location: 0.42),
                        .init(color: .clear, location: 1)
                    ])
                    ctx.fill(Path(CGRect(origin: .zero, size: size)),
                             with: .radialGradient(sunGrad, center: sunCenter, startRadius: 4, endRadius: max(w, h) * 0.75))
                    for i in 0..<42 {
                        let depth = Double((i * 43) % 100) / 100.0
                        let gx = w * Double((i * 113 + 31) % 1000) / 1000.0
                        let gy = h * (0.74 + depth * 0.24)
                        let s = 5.0 + depth * 8.0
                        ctx.fill(Path(ellipseIn: CGRect(x: gx - s, y: gy - s * 0.4, width: s * 2, height: s * 0.8)),
                                 with: .color(Color(red: 0.92, green: 0.2, blue: 0.14).opacity(0.64 + depth * 0.32)))
                    }
                    for i in 0..<24 {
                        let speed = 28.0 + Double(i % 4) * 10.0
                        let py = (Double(i * 67) + t * speed).truncatingRemainder(dividingBy: h + 40) - 20
                        let px = (Double(i * 93) + sin(t * 1.2 + Double(i)) * 22).truncatingRemainder(dividingBy: w)
                        let fx = px < 0 ? px + w : px
                        let s = 5.0 + Double(i % 3) * 2.2
                        ctx.fill(Path(ellipseIn: CGRect(x: fx - s, y: py - s * 0.5, width: s * 2, height: s)),
                                 with: .color(Color(red: 0.95, green: 0.24, blue: 0.16).opacity(0.84)))
                    }

                case .none:
                    break
                }
            }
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
