import SwiftUI

struct AIStudioEditorView: View {
    @EnvironmentObject var app: AppCoordinator
    @Environment(\.dismiss) private var dismiss

    let item: CapturedPhotoItem
    @State private var editState = AIStudioEditState()
    @State private var workingImage: UIImage
    @State private var renderedImage: UIImage
    @State private var activeTab: Int = 3 // Mặc định mở LÀM ĐẸP AI (Retouch) để dùng ngay Gemini/ChatGPT & kho Prompt
    @State private var selectedCategory: PromptCategory = .idPhoto
    @State private var promptText: String = ""
    @State private var statusBanner: String?
    @State private var isProcessingAI = false
    @State private var isComparing = false
    @State private var isDraggingDial = false

    private let amber = Color(red: 0.96, green: 0.72, blue: 0.18)

    init(item: CapturedPhotoItem) {
        self.item = item
        _workingImage = State(initialValue: item.image)
        _renderedImage = State(initialValue: item.image)
        var st = AIStudioEditState()
        st.profile = item.profile
        _editState = State(initialValue: st)
    }

    var body: some View {
        VStack(spacing: 0) {
            // ── THANH TIÊU ĐỀ TỐI GIẢN ──
            HStack {
                Button { dismiss() } label: {
                    Image(systemName: "chevron.left")
                        .frame(width: 34, height: 34)
                        .background(Color.white.opacity(0.1), in: Circle())
                }
                Spacer()
                Button {
                    isComparing.toggle()
                } label: {
                    Image(systemName: "rectangle.split.2x1")
                        .foregroundColor(isComparing ? amber : .white)
                        .frame(width: 34, height: 34)
                        .background(Color.white.opacity(0.1), in: Circle())
                }
                Button("Lưu") {
                    UIImageWriteToSavedPhotosAlbum(renderedImage, nil, nil, nil)
                    if let idx = app.capturedItems.firstIndex(where: { $0.id == item.id }) {
                        app.capturedItems[idx].image = renderedImage
                    }
                    HapticsManager.shared.aiSuccess(enabled: app.hapticsEnabled)
                    dismiss()
                }
                .font(.system(size: 13, weight: .bold))
                .foregroundColor(.black)
                .padding(.horizontal, 14)
                .padding(.vertical, 7)
                .background(amber, in: Capsule())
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
                                    recompute()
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
                                workingImage = AIStudioEngine.shared.autoEnhance(image: workingImage)
                                recompute()
                                statusBanner = "Đã tự động tối ưu ánh sáng & màu"
                            }
                            magicButton("Đánh sáng 3D", icon: "sun.max.fill", active: editState.relightEnabled) {
                                editState.relightEnabled.toggle()
                                recompute()
                                statusBanner = editState.relightEnabled ? "Kéo quả cầu ánh sáng 3D trên ảnh" : nil
                            }
                            magicButton("Khử nhiễu & Nét", icon: "sparkles") {
                                editState.sharpness = min(100, editState.sharpness + 18)
                                recompute()
                                statusBanner = "Đã khử nhiễu & tăng độ sắc nét"
                            }
                        }
                    }
                } else if activeTab == 1 {
                    // BỘ MÀU HÃNG MÁY ẢNH
                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: 8) {
                            ForEach(FilmProfile.catalog) { p in
                                Button {
                                    editState.profile = p
                                    recompute()
                                    HapticsManager.shared.dialTick(enabled: app.hapticsEnabled)
                                } label: {
                                    VStack(spacing: 3) {
                                        Text(p.brand.rawValue).font(.system(size: 8.5, weight: .bold)).foregroundColor(amber)
                                        Text(p.shortName).font(.system(size: 11, weight: .semibold)).foregroundColor(.white)
                                    }
                                    .padding(.horizontal, 10)
                                    .padding(.vertical, 8)
                                    .background(editState.profile.id == p.id ? amber.opacity(0.2) : Color.white.opacity(0.06), in: RoundedRectangle(cornerRadius: 10))
                                }
                            }
                        }
                    }
                } else if activeTab == 2 {
                    // CHỈNH TAY
                    VStack(spacing: 6) {
                        RulerDialView(label: "Ánh sáng", value: $editState.exposure, range: -100...100, step: 2, hapticsEnabled: app.hapticsEnabled) {
                            isDraggingDial = $0
                        }
                        .onChange(of: editState.exposure) { _ in recompute() }

                        RulerDialView(label: "Độ ấm", value: $editState.warmth, range: -100...100, step: 2, hapticsEnabled: app.hapticsEnabled) {
                            isDraggingDial = $0
                        }
                        .onChange(of: editState.warmth) { _ in recompute() }
                    }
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
                HStack {
                    tabButton("PHÉP MÀU AI", index: 0)
                    tabButton("BỘ MÀU", index: 1)
                    tabButton("CHỈNH TAY", index: 2)
                    tabButton("LÀM ĐẸP AI", index: 3)
                }
                .padding(.top, 4)
                .opacity(isDraggingDial ? 0 : 1)
            }
            .padding(12)
            .background(Color(white: 0.06))
        }
        .background(Color.black.ignoresSafeArea())
        .onAppear { recompute() }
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
                app.showSettings = true
            }
            .font(.system(size: 10, weight: .bold))
            .foregroundColor(.cyan)
        }
    }

    private var promptInputBar: some View {
        HStack(spacing: 8) {
            TextField("Nhập yêu cầu sửa ảnh bằng tiếng Việt...", text: $promptText)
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

    private func runAI(prompt: String) {
        let clean = prompt.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !clean.isEmpty else { return }
        isProcessingAI = true
        statusBanner = "\(app.aiProvider.rawValue) đang xử lý ảnh..."
        Task {
            let (next, msg) = await AIStudioEngine.shared.executeAIRetouch(
                prompt: clean,
                image: renderedImage,
                current: editState,
                provider: app.aiProvider,
                geminiKey: app.geminiApiKey,
                openaiKey: app.openaiApiKey
            )
            await MainActor.run {
                editState = next
                recompute()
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

    private func recompute() {
        renderedImage = AIStudioEngine.shared.renderPreview(source: workingImage, state: editState)
    }
}
