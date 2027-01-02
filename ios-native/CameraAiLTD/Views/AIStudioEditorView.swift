import SwiftUI
import Photos

enum ManualAdjustControl: String, CaseIterable, Identifiable {
    case exposure = "Sáng"
    case contrast = "Tương phản"
    case highlights = "Vùng sáng"
    case shadows = "Vùng tối"
    case warmth = "Độ ấm"
    case saturation = "Bão hòa"
    case sharpness = "Độ nét"
    case grain = "Hạt phim"
    case skinSmooth = "Mịn da"

    var id: String { rawValue }
}

struct AIStudioEditorView: View {
    @EnvironmentObject var app: AppCoordinator
    @Environment(\.dismiss) private var dismiss

    let item: CapturedPhotoItem
    @StateObject private var voice = VoiceToEditManager()
    @State private var editState = AIStudioEditState()
    @State private var fullResWorking: UIImage
    @State private var previewWorking: UIImage
    @State private var renderedImage: UIImage
    @State private var activeTab: Int = 3 // Mặc định mở LÀM ĐẸP AI (Retouch) để dùng ngay Gemini/ChatGPT & kho Prompt
    @State private var selectedCategory: PromptCategory = .idPhoto
    @State private var selectedManualControl: ManualAdjustControl = .exposure
    @State private var promptText: String = ""
    @State private var statusBanner: String?
    @State private var isProcessingAI = false
    @State private var isSaving = false
    @State private var isComparing = false
    @State private var isDraggingDial = false
    @State private var showEditorSettings = false
    @State private var renderTask: Task<Void, Never>?

    private let amber = Color(red: 0.96, green: 0.72, blue: 0.18)

    init(item: CapturedPhotoItem) {
        self.item = item
        let cleanOrig = item.originalImage.normalizedUp()
        let previewBase = cleanOrig.resized(maxDimension: 1400)
        _fullResWorking = State(initialValue: cleanOrig)
        _previewWorking = State(initialValue: previewBase)
        _renderedImage = State(initialValue: previewBase)
        var st = AIStudioEditState()
        st.profile = item.profile
        st.profileIntensity = 1.0
        _editState = State(initialValue: st)
    }

    var body: some View {
        VStack(spacing: 0) {
            // ── THANH TIÊU ĐỀ TỐI GIẢN ──
            HStack(spacing: 10) {
                Button {
                    voice.stopListening()
                    dismiss()
                } label: {
                    Image(systemName: "chevron.left")
                        .foregroundColor(.white)
                        .frame(width: 34, height: 34)
                        .background(Color.white.opacity(0.1), in: Circle())
                }

                Spacer()

                Button {
                    resetEdits()
                } label: {
                    Image(systemName: "arrow.counterclockwise")
                        .foregroundColor(.white)
                        .frame(width: 34, height: 34)
                        .background(Color.white.opacity(0.1), in: Circle())
                }

                Button {
                    isComparing.toggle()
                    HapticsManager.shared.dialTick(enabled: app.hapticsEnabled)
                } label: {
                    Image(systemName: "rectangle.split.2x1")
                        .foregroundColor(isComparing ? amber : .white)
                        .frame(width: 34, height: 34)
                        .background(Color.white.opacity(0.1), in: Circle())
                }

                Button {
                    saveFullResolution()
                } label: {
                    Text(isSaving ? "Đang lưu..." : "Lưu")
                        .font(.system(size: 13, weight: .bold))
                        .foregroundColor(.black)
                        .padding(.horizontal, 14)
                        .padding(.vertical, 7)
                        .background(amber, in: Capsule())
                }
                .disabled(isSaving)
            }
            .padding(.horizontal, 14)
            .padding(.vertical, 10)
            .opacity(isDraggingDial ? 0 : 1)

            // ── VÙNG HIỂN THỊ ẢNH & ĐÈN 3D ──
            GeometryReader { geo in
                ZStack {
                    Image(uiImage: isComparing ? item.originalImage : renderedImage)
                        .resizable()
                        .scaledToFit()
                        .clipShape(RoundedRectangle(cornerRadius: 16))
                        .frame(maxWidth: .infinity, maxHeight: .infinity)
                        .onLongPressGesture(minimumDuration: 0.25, pressing: { pressing in
                            isComparing = pressing
                        }, perform: {})

                    if isComparing {
                        VStack {
                            Text("ẢNH GỐC (BEFORE)")
                                .font(.system(size: 10, weight: .heavy, design: .monospaced))
                                .foregroundColor(.black)
                                .padding(.horizontal, 10)
                                .padding(.vertical, 4)
                                .background(amber, in: Capsule())
                                .padding(.top, 10)
                            Spacer()
                        }
                    }

                    if editState.relightEnabled && !isComparing {
                        Circle()
                            .fill(RadialGradient(colors: [.white, amber, amber.opacity(0.2)], center: .center, startRadius: 2, endRadius: 24))
                            .frame(width: 46, height: 46)
                            .shadow(color: amber, radius: 14)
                            .position(x: geo.size.width * editState.relightX, y: geo.size.height * editState.relightY)
                            .gesture(
                                DragGesture().onChanged { g in
                                    editState.relightX = min(1, max(0, g.location.x / max(1, geo.size.width)))
                                    editState.relightY = min(1, max(0, g.location.y / max(1, geo.size.height)))
                                    scheduleRecompute()
                                }
                            )
                    }

                    if let msg = statusBanner {
                        VStack {
                            Spacer()
                            Text(msg)
                                .font(.system(size: 11, weight: .semibold))
                                .foregroundColor(amber)
                                .padding(.horizontal, 12)
                                .padding(.vertical, 6)
                                .background(.ultraThinMaterial, in: Capsule())
                                .padding(.bottom, 10)
                        }
                    }
                }
            }
            .padding(.horizontal, 10)

            // ── BẢNG ĐIỀU KHIỂN AI 1 TAY (2 LỚP) ──
            VStack(spacing: 9) {
                if activeTab == 0 {
                    // PHÉP MÀU AI
                    providerBar
                    promptInputBar
                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: 8) {
                            magicButton("Tự động tối ưu", icon: "wand.and.stars") {
                                runAutoEnhance()
                            }
                            magicButton("Mở rộng AI", icon: "arrow.up.left.and.arrow.down.right") {
                                runAIExpand()
                            }
                            magicButton("Thêm vật thể", icon: "plus.circle.fill") {
                                let cmd = promptText.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty ? "hoa anh đào bay" : promptText
                                runAddObject(command: cmd)
                            }
                            magicButton("Đánh sáng 3D", icon: "sun.max.fill", active: editState.relightEnabled) {
                                editState.relightEnabled.toggle()
                                scheduleRecompute()
                                statusBanner = editState.relightEnabled ? "Kéo quả cầu ánh sáng 3D trên ảnh" : nil
                            }
                            magicButton("Khử nhiễu & Nét", icon: "sparkles") {
                                editState.sharpness = min(100, editState.sharpness + 18)
                                editState.skinSmooth = min(100, max(editState.skinSmooth, 16))
                                scheduleRecompute()
                                statusBanner = "Đã khử nhiễu & tăng độ sắc nét"
                            }
                        }
                    }
                } else if activeTab == 1 {
                    // BỘ MÀU HÃNG MÁY ẢNH + CƯỜNG ĐỘ 0-100%
                    RulerDialView(
                        label: "Cường độ màu (%)",
                        value: Binding(
                            get: { (editState.profileIntensity * 100).rounded() },
                            set: { editState.profileIntensity = $0 / 100.0 }
                        ),
                        range: 0...100,
                        step: 5,
                        hapticsEnabled: app.hapticsEnabled
                    ) {
                        isDraggingDial = $0
                    }
                    .onChange(of: editState.profileIntensity) { _ in scheduleRecompute() }

                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: 8) {
                            ForEach(FilmProfile.catalog) { p in
                                Button {
                                    editState.profile = p
                                    scheduleRecompute()
                                    HapticsManager.shared.dialTick(enabled: app.hapticsEnabled)
                                } label: {
                                    VStack(spacing: 3) {
                                        Text(p.brand.rawValue).font(.system(size: 8.5, weight: .bold)).foregroundColor(amber)
                                        Text(p.shortName).font(.system(size: 11, weight: .semibold)).foregroundColor(.white)
                                    }
                                    .padding(.horizontal, 10)
                                    .padding(.vertical, 8)
                                    .background(editState.profile.id == p.id ? amber.opacity(0.2) : Color.white.opacity(0.06), in: RoundedRectangle(cornerRadius: 10))
                                    .overlay(
                                        RoundedRectangle(cornerRadius: 10)
                                            .stroke(editState.profile.id == p.id ? amber : Color.white.opacity(0.08), lineWidth: 1)
                                    )
                                }
                            }
                        }
                    }
                } else if activeTab == 2 {
                    // CHỈNH TAY ĐẦY ĐỦ 9 THÔNG SỐ
                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: 6) {
                            ForEach(ManualAdjustControl.allCases) { ctrl in
                                Button {
                                    selectedManualControl = ctrl
                                    HapticsManager.shared.dialTick(enabled: app.hapticsEnabled)
                                } label: {
                                    Text(ctrl.rawValue)
                                        .font(.system(size: 10.5, weight: .bold))
                                        .padding(.horizontal, 10)
                                        .padding(.vertical, 6)
                                        .background(selectedManualControl == ctrl ? amber.opacity(0.22) : Color.white.opacity(0.06), in: Capsule())
                                        .foregroundColor(selectedManualControl == ctrl ? amber : .white.opacity(0.78))
                                }
                            }
                        }
                    }

                    RulerDialView(
                        label: selectedManualControl.rawValue,
                        value: binding(for: selectedManualControl),
                        range: range(for: selectedManualControl),
                        step: 2,
                        hapticsEnabled: app.hapticsEnabled
                    ) {
                        isDraggingDial = $0
                    }
                    .onChange(of: editState) { _ in scheduleRecompute() }
                } else {
                    // LÀM ĐẸP AI (RETOUCH TÍCH HỢP GEMINI / CHATGPT & KHO PROMPT SẴN)
                    providerBar

                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: 6) {
                            ForEach(PromptCategory.allCases) { cat in
                                Button {
                                    selectedCategory = cat
                                    HapticsManager.shared.dialTick(enabled: app.hapticsEnabled)
                                } label: {
                                    Text(cat.rawValue)
                                        .font(.system(size: 10.5, weight: .bold))
                                        .padding(.horizontal, 10)
                                        .padding(.vertical, 6)
                                        .background(selectedCategory == cat ? amber.opacity(0.22) : Color.white.opacity(0.06), in: Capsule())
                                        .foregroundColor(selectedCategory == cat ? amber : .white.opacity(0.8))
                                }
                            }
                        }
                    }

                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: 8) {
                            ForEach(AIStudioEngine.promptPresets.filter { $0.category == selectedCategory }) { preset in
                                Button {
                                    runAI(prompt: preset.prompt)
                                } label: {
                                    VStack(alignment: .leading, spacing: 3) {
                                        Text("✦ \(preset.title)")
                                            .font(.system(size: 11, weight: .bold))
                                            .foregroundColor(amber)
                                        Text(preset.subtitle)
                                            .font(.system(size: 9.5))
                                            .foregroundColor(.white.opacity(0.65))
                                            .lineLimit(2)
                                    }
                                    .frame(width: 175, alignment: .leading)
                                    .padding(9)
                                    .background(Color.white.opacity(0.06), in: RoundedRectangle(cornerRadius: 12))
                                    .overlay(RoundedRectangle(cornerRadius: 12).stroke(amber.opacity(0.28), lineWidth: 1))
                                }
                            }
                        }
                    }

                    promptInputBar
                }

                // Thanh chuyển nhóm công cụ dưới cùng
                HStack(spacing: 4) {
                    tabButton("Phép màu AI", index: 0)
                    tabButton("Bộ màu", index: 1)
                    tabButton("Chỉnh tay", index: 2)
                    tabButton("Làm đẹp AI", index: 3)
                }
                .padding(.top, 4)
                .opacity(isDraggingDial ? 0 : 1)
            }
            .padding(12)
            .background(Color(white: 0.06))
        }
        .background(Color.black.ignoresSafeArea())
        .onAppear { scheduleRecompute(immediate: true) }
        .onDisappear {
            renderTask?.cancel()
            voice.stopListening()
        }
        .onChange(of: voice.transcript) { newVal in
            if !newVal.isEmpty {
                promptText = newVal
            }
        }
        .onChange(of: voice.errorMessage) { err in
            if let err { statusBanner = err }
        }
        .sheet(isPresented: $showEditorSettings) {
            SettingsView()
                .environmentObject(app)
        }
    }

    private var providerBar: some View {
        HStack(spacing: 6) {
            ForEach(AIProviderChoice.allCases) { p in
                Button {
                    app.aiProvider = p
                    HapticsManager.shared.dialTick(enabled: app.hapticsEnabled)
                } label: {
                    Text(p.rawValue)
                        .font(.system(size: 10, weight: .bold))
                        .padding(.horizontal, 9)
                        .padding(.vertical, 5)
                        .background(app.aiProvider == p ? amber.opacity(0.22) : Color.white.opacity(0.06), in: Capsule())
                        .foregroundColor(app.aiProvider == p ? amber : .white.opacity(0.75))
                }
            }
            Spacer()
            Button("Khóa API") {
                showEditorSettings = true
            }
            .font(.system(size: 10, weight: .bold))
            .foregroundColor(.cyan)
        }
    }

    private var promptInputBar: some View {
        HStack(spacing: 8) {
            Button {
                HapticsManager.shared.dialTick(enabled: app.hapticsEnabled)
                voice.toggleListening { spoken in
                    promptText = spoken
                    runAI(prompt: spoken)
                }
            } label: {
                Image(systemName: voice.isListening ? "mic.fill" : "mic")
                    .foregroundColor(voice.isListening ? .black : amber)
                    .frame(width: 34, height: 34)
                    .background(voice.isListening ? Color.red : Color.white.opacity(0.08), in: Circle())
            }

            TextField(voice.isListening ? "Đang nghe tiếng Việt..." : "Nói hoặc nhập yêu cầu sửa ảnh...", text: $promptText)
                .font(.system(size: 12))
                .padding(.horizontal, 12)
                .padding(.vertical, 8)
                .background(Color.white.opacity(0.08), in: Capsule())

            Button {
                runAI(prompt: promptText)
            } label: {
                Image(systemName: isProcessingAI ? "hourglass" : "sparkles")
                    .foregroundColor(.black)
                    .frame(width: 34, height: 34)
                    .background(amber, in: Circle())
            }
            .disabled(isProcessingAI || promptText.trimmingCharacters(in: .whitespaces).isEmpty)
        }
    }

    private func binding(for control: ManualAdjustControl) -> Binding<Double> {
        switch control {
        case .exposure: return $editState.exposure
        case .contrast: return $editState.contrast
        case .highlights: return $editState.highlights
        case .shadows: return $editState.shadows
        case .warmth: return $editState.warmth
        case .saturation: return $editState.saturation
        case .sharpness: return $editState.sharpness
        case .grain: return $editState.grain
        case .skinSmooth: return $editState.skinSmooth
        }
    }

    private func range(for control: ManualAdjustControl) -> ClosedRange<Double> {
        switch control {
        case .grain, .skinSmooth: return 0...100
        default: return -100...100
        }
    }

    private func runAutoEnhance() {
        let baseFull = fullResWorking
        let basePreview = previewWorking
        statusBanner = "Đang tự động tối ưu ánh sáng & màu..."
        Task.detached(priority: .userInitiated) {
            let enhancedFull = AIStudioEngine.shared.autoEnhance(image: baseFull)
            let enhancedPreview = AIStudioEngine.shared.autoEnhance(image: basePreview)
            await MainActor.run {
                self.fullResWorking = enhancedFull
                self.previewWorking = enhancedPreview
                self.scheduleRecompute(immediate: true)
                self.statusBanner = "Đã tự động tối ưu ánh sáng & màu"
                HapticsManager.shared.aiSuccess(enabled: self.app.hapticsEnabled)
            }
        }
    }

    private func runAIExpand() {
        let baseFull = fullResWorking
        let basePreview = previewWorking
        statusBanner = "AI đang tìm điểm tương đồng đắp mở rộng..."
        Task.detached(priority: .userInitiated) {
            let expFull = AIStudioEngine.shared.expandImageSimilarity(image: baseFull)
            let expPreview = AIStudioEngine.shared.expandImageSimilarity(image: basePreview)
            await MainActor.run {
                self.fullResWorking = expFull
                self.previewWorking = expPreview
                self.scheduleRecompute(immediate: true)
                self.statusBanner = "Đã mở rộng vùng ảnh bằng điểm tương đồng"
                HapticsManager.shared.aiSuccess(enabled: self.app.hapticsEnabled)
            }
        }
    }

    private func runAddObject(command: String) {
        let baseFull = fullResWorking
        let basePreview = previewWorking
        statusBanner = "AI đang thêm vật thể..."
        Task.detached(priority: .userInitiated) {
            let (fullOut, msg) = AIStudioEngine.shared.addObjectToImage(image: baseFull, command: command)
            let (prevOut, _) = AIStudioEngine.shared.addObjectToImage(image: basePreview, command: command)
            await MainActor.run {
                self.fullResWorking = fullOut
                self.previewWorking = prevOut
                self.promptText = ""
                self.scheduleRecompute(immediate: true)
                self.statusBanner = msg
                HapticsManager.shared.aiSuccess(enabled: self.app.hapticsEnabled)
            }
        }
    }

    private func resetEdits() {
        let cleanOrig = item.originalImage.normalizedUp()
        fullResWorking = cleanOrig
        previewWorking = cleanOrig.resized(maxDimension: 1400)
        var st = AIStudioEditState()
        st.profile = item.profile
        st.profileIntensity = 1.0
        editState = st
        statusBanner = "Đã khôi phục thông số gốc"
        scheduleRecompute(immediate: true)
        HapticsManager.shared.dialTick(enabled: app.hapticsEnabled)
    }

    private func saveFullResolution() {
        isSaving = true
        let baseFull = fullResWorking
        let snapshotState = editState
        Task.detached(priority: .userInitiated) {
            let finalFull = AIStudioEngine.shared.renderPreview(source: baseFull, state: snapshotState)
            PHPhotoLibrary.requestAuthorization(for: .addOnly) { status in
                if status == .authorized || status == .limited {
                    PHPhotoLibrary.shared().performChanges({
                        PHAssetChangeRequest.creationRequestForAsset(from: finalFull)
                    })
                }
            }
            await MainActor.run {
                if let idx = self.app.capturedItems.firstIndex(where: { $0.id == self.item.id }) {
                    self.app.capturedItems[idx].image = finalFull
                }
                self.isSaving = false
                HapticsManager.shared.aiSuccess(enabled: self.app.hapticsEnabled)
                self.dismiss()
            }
        }
    }

    private func runAI(prompt: String) {
        let clean = prompt.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !clean.isEmpty else { return }
        isProcessingAI = true
        statusBanner = "\(app.aiProvider.rawValue) đang xử lý ảnh..."
        let currentImg = renderedImage
        let currentState = editState
        let provider = app.aiProvider
        let gKey = app.geminiApiKey
        let oKey = app.openaiApiKey

        Task {
            let (next, msg) = await AIStudioEngine.shared.executeAIRetouch(
                prompt: clean,
                image: currentImg,
                current: currentState,
                provider: provider,
                geminiKey: gKey,
                openaiKey: oKey
            )
            await MainActor.run {
                editState = next
                scheduleRecompute(immediate: true)
                promptText = ""
                statusBanner = msg
                isProcessingAI = false
                HapticsManager.shared.aiSuccess(enabled: app.hapticsEnabled)
            }
        }
    }

    private func magicButton(_ title: String, icon: String, active: Bool = false, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            HStack(spacing: 5) {
                Image(systemName: icon)
                Text(title)
            }
            .font(.system(size: 11, weight: .semibold))
            .padding(.horizontal, 12)
            .padding(.vertical, 8)
            .background(active ? amber.opacity(0.22) : Color.white.opacity(0.08), in: RoundedRectangle(cornerRadius: 11))
            .foregroundColor(active ? amber : .white)
        }
    }

    private func tabButton(_ title: String, index: Int) -> some View {
        Button {
            activeTab = index
            HapticsManager.shared.dialTick(enabled: app.hapticsEnabled)
        } label: {
            Text(title)
                .font(.system(size: 10, weight: activeTab == index ? .heavy : .semibold))
                .foregroundColor(activeTab == index ? amber : .white.opacity(0.5))
                .frame(maxWidth: .infinity)
        }
    }

    private func scheduleRecompute(immediate: Bool = false) {
        renderTask?.cancel()
        let src = previewWorking
        let stateSnapshot = editState
        renderTask = Task.detached(priority: .userInitiated) {
            if !immediate {
                try? await Task.sleep(nanoseconds: 20_000_000) // 20ms coalescing
            }
            if Task.isCancelled { return }
            let out = AIStudioEngine.shared.renderPreview(source: src, state: stateSnapshot)
            if Task.isCancelled { return }
            await MainActor.run {
                self.renderedImage = out
            }
        }
    }
}
