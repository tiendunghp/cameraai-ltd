import SwiftUI

struct SmartRollView: View {
    @EnvironmentObject var app: AppCoordinator
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            List {
                if app.capturedItems.isEmpty {
                    Text("Chưa có ảnh nào trong Thư viện thông minh. Hãy chụp ảnh đầu tiên với màu giả lập trực tiếp!")
                        .foregroundColor(.secondary)
                } else {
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
                                app.activeEditingItem = item
                            }
                            .buttonStyle(.borderedProminent)
                            .tint(.orange)
                        }
                    }
                }
            }
            .navigationTitle("Thư viện thông minh")
            .toolbar {
                Button("Đóng") { dismiss() }
            }
        }
    }
}

struct SettingsView: View {
    @EnvironmentObject var app: AppCoordinator
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            Form {
                Section("Dấu Vị trí (GPS) & Ngày giờ khi chụp") {
                    Toggle("Gắn vị trí & ngày giờ lên ảnh", isOn: $app.watermark.enabled)
                    if app.watermark.enabled {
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
                    SecureField("Khóa API ChatGPT OpenAI (sk-...)", text: $app.openaiApiKey)
                    Toggle("Sửa pixel trực tiếp bằng GenAI", isOn: $app.enableDirectImageGen)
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
                }
            }
            .navigationTitle("Cài đặt CameraAi.LTD")
            .toolbar {
                Button("Xong") { dismiss() }
            }
        }
    }
}
