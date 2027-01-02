import SwiftUI
import PhotosUI

struct SmartRollView: View {
    @EnvironmentObject var app: AppCoordinator
    @Environment(\.dismiss) private var dismiss
    @State private var selectedPhotoItem: PhotosPickerItem?

    var body: some View {
        NavigationStack {
            List {
                Section {
                    PhotosPicker(selection: $selectedPhotoItem, matching: .images) {
                        Label("Nhập ảnh từ Thư viện iPhone vào Studio AI", systemImage: "photo.badge.plus")
                            .font(.subheadline.bold())
                            .foregroundColor(.orange)
                    }
                }

                if app.capturedItems.isEmpty {
                    Text("Chưa có ảnh nào trong Thư viện thông minh. Hãy chụp ảnh đầu tiên hoặc nhập ảnh có sẵn từ iPhone để thử Studio AI!")
                        .foregroundColor(.secondary)
                } else {
                    Section("Ảnh đã chụp (\(app.capturedItems.count))") {
                        ForEach(app.capturedItems) { item in
                            HStack(spacing: 12) {
                                Image(uiImage: item.image)
                                    .resizable()
                                    .scaledToFill()
                                    .frame(width: 64, height: 64)
                                    .clipShape(RoundedRectangle(cornerRadius: 10))
                                VStack(alignment: .leading, spacing: 4) {
                                    Text("\(item.profile.brand.rawValue) • \(item.profile.name)")
                                        .font(.headline)
                                    Text(item.locationName)
                                        .font(.caption)
                                        .foregroundColor(.secondary)
                                    Text("\(item.lensLabel) • \(item.shutterLabel) • ISO \(item.iso)")
                                        .font(.caption2.monospaced())
                                        .foregroundColor(.orange)
                                }
                                Spacer()
                                Button("Studio AI") {
                                    dismiss()
                                    DispatchQueue.main.asyncAfter(deadline: .now() + 0.25) {
                                        app.activeEditingItem = item
                                    }
                                }
                                .buttonStyle(.borderedProminent)
                                .tint(.orange)
                            }
                        }
                        .onDelete { offsets in
                            app.capturedItems.remove(atOffsets: offsets)
                        }
                    }
                }
            }
            .navigationTitle("Thư viện thông minh")
            .toolbar {
                Button("Đóng") { dismiss() }
            }
            .onChange(of: selectedPhotoItem) { newItem in
                guard let newItem else { return }
                Task {
                    if let data = try? await newItem.loadTransferable(type: Data.self),
                       let rawUIImage = UIImage(data: data) {
                        let up = rawUIImage.normalizedUp()
                        let imported = CapturedPhotoItem(
                            image: up,
                            originalImage: up,
                            createdAt: Date(),
                            profile: FilmProfile.catalog[0],
                            lensLabel: "Thư viện",
                            iso: 100,
                            shutterLabel: "Auto",
                            coordinate: nil,
                            locationName: "Thư viện iPhone",
                            aiTags: ["Imported"],
                            isBestShot: true
                        )
                        await MainActor.run {
                            app.capturedItems.insert(imported, at: 0)
                            selectedPhotoItem = nil
                            dismiss()
                            DispatchQueue.main.asyncAfter(deadline: .now() + 0.25) {
                                app.activeEditingItem = imported
                            }
                        }
                    }
                }
            }
        }
    }
}

struct SettingsView: View {
    @EnvironmentObject var app: AppCoordinator
    @Environment(\.dismiss) private var dismiss
    @State private var apiTestStatus: String?
    @State private var apiTestOK: Bool = false
    @State private var isTestingAPI: Bool = false

    var body: some View {
        NavigationStack {
            Form {
                Section("Thiết bị, Vị trí (GPS) & Ngày giờ khi chụp") {
                    Toggle("Gắn thông tin lên ảnh khi chụp", isOn: $app.watermark.enabled)
                    if app.watermark.enabled {
                        Toggle("Hiển thị tên thiết bị chụp", isOn: $app.watermark.showDeviceName)
                        if app.watermark.showDeviceName {
                            TextField("Tên thiết bị (VD: iPhone 20 Pro Max)", text: $app.watermark.customDeviceName)
                        }
                        Toggle("Hiển thị tên dự án (Watermark)", isOn: $app.watermark.showProjectName)
                        if app.watermark.showProjectName {
                            TextField("Tên dự án (VD: Dự án Hà Nội 2026)", text: $app.watermark.projectName)
                        }
                        Toggle("Hiển thị ghi chú trực tiếp", isOn: $app.watermark.showNote)
                        if app.watermark.showNote {
                            TextField("Ghi chú lên ảnh/video...", text: $app.watermark.customNote)
                        }
                        Toggle("Tùy chỉnh thủ công vị trí, tọa độ & giờ", isOn: $app.watermark.useCustomStamp)
                        if app.watermark.useCustomStamp {
                            TextField("Tên địa điểm tùy chọn", text: $app.watermark.customLocationName)
                            TextField("Vĩ độ (Latitude)", text: $app.watermark.customLatitude)
                            TextField("Kinh độ (Longitude)", text: $app.watermark.customLongitude)
                            DatePicker("Ngày & Giờ tùy chọn", selection: $app.watermark.customDate)
                        }
                        Toggle("Tọa độ GPS (Vĩ độ / Kinh độ)", isOn: $app.watermark.showCoordinates)
                        Toggle("Tên địa điểm", isOn: $app.watermark.showLocationName)
                        Toggle("Ngày & Giờ chụp", isOn: $app.watermark.showDateTime)
                        Toggle("Tên màu giả lập & EXIF", isOn: $app.watermark.showProfileBadge)
                        Picker("Kiểu dấu ảnh", selection: $app.watermark.style) {
                            ForEach(WatermarkStyle.allCases) { st in
                                Text(st.rawValue).tag(st)
                            }
                        }
                    }
                }

                Section("Kết nối AI Sửa Ảnh (Gemini & ChatGPT)") {
                    Picker("Bộ xử lý mặc định", selection: $app.aiProvider) {
                        ForEach(AIProviderChoice.allCases) { p in
                            Text(p.rawValue).tag(p)
                        }
                    }
                    SecureField("Khóa API Google Gemini (AIza...)", text: $app.geminiApiKey)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                    SecureField("Khóa API ChatGPT OpenAI (sk-...)", text: $app.openaiApiKey)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                    Toggle("Sửa pixel trực tiếp bằng GenAI", isOn: $app.enableDirectImageGen)
                    HStack {
                        Button(isTestingAPI ? "Đang thử..." : "Kiểm tra Gemini") {
                            isTestingAPI = true
                            Task {
                                let (ok, msg) = await AIStudioEngine.shared.testGeminiConnection(apiKey: app.geminiApiKey)
                                await MainActor.run {
                                    apiTestOK = ok
                                    apiTestStatus = msg
                                    isTestingAPI = false
                                }
                            }
                        }
                        .disabled(isTestingAPI)
                        Spacer()
                        Button(isTestingAPI ? "Đang thử..." : "Kiểm tra ChatGPT") {
                            isTestingAPI = true
                            Task {
                                let (ok, msg) = await AIStudioEngine.shared.testOpenAIConnection(apiKey: app.openaiApiKey)
                                await MainActor.run {
                                    apiTestOK = ok
                                    apiTestStatus = msg
                                    isTestingAPI = false
                                }
                            }
                        }
                        .disabled(isTestingAPI)
                    }
                    .buttonStyle(.bordered)
                    if let status = apiTestStatus {
                        Text((apiTestOK ? "✓ " : "⚠ ") + status)
                            .font(.caption)
                            .foregroundColor(apiTestOK ? .green : .red)
                    }
                }

                Section("Thao tác 1 tay & Cảm giác mượt mà") {
                    Toggle("Chế độ thuận tay trái", isOn: $app.leftHanded)
                    Toggle("Phản hồi rung xúc giác phân cấp", isOn: $app.hapticsEnabled)
                    Toggle("Hướng dẫn bố cục AI", isOn: $app.aiCompositionEnabled)
                    Toggle("Tập trung giọng nói (Quay phim)", isOn: $app.audioFocusEnabled)
                }

                Section("Tối ưu thích ứng theo đời iPhone") {
                    Text(AdaptiveDeviceEngine.shared.tierDescription)
                        .font(.footnote)
                        .foregroundColor(.secondary)
                    Text("Phiên bản: CameraAi.LTD v1.5.0 (4 Mùa Thật • Voice AI • Gemini/ChatGPT)")
                        .font(.caption)
                        .foregroundColor(.secondary)
                }
            }
            .navigationTitle("Cài đặt CameraAi.LTD")
            .toolbar {
                Button("Xong") { dismiss() }
            }
        }
    }
}
