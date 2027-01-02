import Foundation
import UIKit
import CoreImage
import CoreImage.CIFilterBuiltins
import Speech
import AVFoundation

/// On-device Vietnamese/English speech recognizer for hands-free Voice Control across Camera & AI Studio.
/// - Tự động thực thi NGAY LẬP TỨC khi người dùng nói chữ "Hết" (hoặc "Xong rồi" / "Thực thi") ở cuối câu
/// - Hoặc tự động thực thi sau 1.6 giây ngừng nói, không cần bấm Enter hay chạm thêm nút nào!
@MainActor
final class VoiceToEditManager: ObservableObject {
    @Published var isListening = false
    @Published var transcript = ""
    @Published var errorMessage: String?

    private let audioEngine = AVAudioEngine()
    private var request: SFSpeechAudioBufferRecognitionRequest?
    private var task: SFSpeechRecognitionTask?
    private let recognizer = SFSpeechRecognizer(locale: Locale(identifier: "vi-VN")) ?? SFSpeechRecognizer()
    private var silenceTimer: Timer?
    private var hasCommittedCurrentSession = false

    static func stripEndTrigger(_ raw: String) -> (cleaned: String, triggered: Bool) {
        let trimmed = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        let low = trimmed.lowercased()
        let triggers = [" hết rồi", " xong rồi", " thực thi", " chạy ngay", " hết.", " hết!", " hết"]
        for suffix in triggers {
            if low.hasSuffix(suffix) {
                let cutIdx = trimmed.index(trimmed.endIndex, offsetBy: -suffix.count)
                let clean = String(trimmed[..<cutIdx]).trimmingCharacters(in: .whitespacesAndNewlines)
                return (clean, true)
            }
        }
        if low == "hết" || low == "hết." {
            return ("", true)
        }
        return (trimmed, false)
    }

    func toggleListening(onFinalText: @escaping (String) -> Void) {
        if isListening {
            let pending = Self.stripEndTrigger(transcript).cleaned
            stopListening()
            if !pending.isEmpty { onFinalText(pending) }
        } else {
            startListening(onFinalText: onFinalText)
        }
    }

    private func startListening(onFinalText: @escaping (String) -> Void) {
        SFSpeechRecognizer.requestAuthorization { [weak self] status in
            Task { @MainActor in
                guard let self else { return }
                guard status == .authorized else {
                    self.errorMessage = "Vui lòng bật quyền Nhận diện giọng nói trong Cài đặt iPhone."
                    return
                }
                AVAudioSession.sharedInstance().requestRecordPermission { granted in
                    Task { @MainActor in
                        guard granted else {
                            self.errorMessage = "Vui lòng bật quyền Micro trong Cài đặt iPhone."
                            return
                        }
                        self.beginSession(onFinalText: onFinalText)
                    }
                }
            }
        }
    }

    private func commitSession(_ rawText: String, onFinalText: @escaping (String) -> Void) {
        guard !hasCommittedCurrentSession else { return }
        let cleaned = Self.stripEndTrigger(rawText).cleaned
        guard !cleaned.isEmpty else { return }
        hasCommittedCurrentSession = true
        stopListening()
        onFinalText(cleaned)
    }

    private func beginSession(onFinalText: @escaping (String) -> Void) {
        stopListening()
        hasCommittedCurrentSession = false
        guard let recognizer, recognizer.isAvailable else {
            errorMessage = "Nhận diện giọng nói hiện chưa khả dụng."
            return
        }

        do {
            let audioSession = AVAudioSession.sharedInstance()
            try audioSession.setCategory(.playAndRecord, mode: .measurement, options: [.defaultToSpeaker, .allowBluetooth, .mixWithOthers])
            try audioSession.setActive(true, options: .notifyOthersOnDeactivation)

            let req = SFSpeechAudioBufferRecognitionRequest()
            req.shouldReportPartialResults = true
            self.request = req
            self.transcript = ""
            self.errorMessage = nil

            let inputNode = audioEngine.inputNode
            let format = inputNode.outputFormat(forBus: 0)
            inputNode.removeTap(onBus: 0)
            inputNode.installTap(onBus: 0, bufferSize: 1024, format: format) { buffer, _ in
                req.append(buffer)
            }

            audioEngine.prepare()
            try audioEngine.start()
            isListening = true

            task = recognizer.recognitionTask(with: req) { [weak self] result, error in
                Task { @MainActor in
                    guard let self else { return }
                    if let result {
                        let spoken = result.bestTranscription.formattedString
                        self.transcript = spoken

                        // 1. Nói chữ "Hết" -> THỰC THI NGAY LẬP TỨC không cần bấm thêm gì!
                        let check = Self.stripEndTrigger(spoken)
                        if check.triggered && !check.cleaned.isEmpty {
                            self.commitSession(spoken, onFinalText: onFinalText)
                            return
                        }

                        if result.isFinal {
                            self.commitSession(spoken, onFinalText: onFinalText)
                            return
                        }

                        // 2. Tự động thực thi sau 1.6 giây ngừng nói
                        self.silenceTimer?.invalidate()
                        self.silenceTimer = Timer.scheduledTimer(withTimeInterval: 1.6, repeats: false) { [weak self] _ in
                            Task { @MainActor in
                                guard let self, self.isListening else { return }
                                self.commitSession(self.transcript, onFinalText: onFinalText)
                            }
                        }
                    } else if error != nil {
                        if !self.transcript.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
                            self.commitSession(self.transcript, onFinalText: onFinalText)
                        } else {
                            self.stopListening()
                        }
                    }
                }
            }
        } catch {
            errorMessage = "Không thể khởi động Micro: \(error.localizedDescription)"
            stopListening()
        }
    }

    func stopListening() {
        silenceTimer?.invalidate()
        silenceTimer = nil
        if audioEngine.isRunning {
            audioEngine.stop()
            audioEngine.inputNode.removeTap(onBus: 0)
        }
        request?.endAudio()
        request = nil
        task?.cancel()
        task = nil
        isListening = false
    }
}

/// Động cơ AI Studio trên iOS:
/// - Chạy cục bộ 100% (CoreImage + Vision)
/// - Tích hợp kết nối trực tiếp Google Gemini Vision & ChatGPT (OpenAI GPT-4o Vision) để sửa ảnh và Retouch
final class AIStudioEngine {
    static let shared = AIStudioEngine()
    private let ciContext = CIContext(options: [.useSoftwareRenderer: false])

    static let promptPresets: [AIRetouchPromptPreset] = [
        // Ảnh chứng minh
        AIRetouchPromptPreset(id: "id-cccd", category: .idPhoto, title: "Ảnh CCCD / Hộ chiếu chuẩn sáng",
                              subtitle: "Cân sáng đều 2 bên mặt, xóa bóng gắt, nét rõ tự nhiên",
                              prompt: "Chỉnh ảnh chứng minh CCCD/hộ chiếu chuẩn sáng đều hai bên mặt, giảm bóng dưới mắt, da tự nhiên sắc nét."),
        AIRetouchPromptPreset(id: "id-white", category: .idPhoto, title: "Ảnh thẻ nền trắng tinh (Studio)",
                              subtitle: "Làm sáng sạch phông trắng, da hồng hào chuẩn hồ sơ",
                              prompt: "Chỉnh ảnh thẻ hồ sơ nền trắng sáng chuẩn studio, sáng đều khuôn mặt và xóa bóng đổ sau vai."),
        AIRetouchPromptPreset(id: "id-blue", category: .idPhoto, title: "Ảnh thẻ nền xanh dương 3x4",
                              subtitle: "Phông xanh tiêu chuẩn, giảm dầu bóng, rõ nét khuôn mặt",
                              prompt: "Chỉnh ảnh thẻ 3x4 nền xanh dương tiêu chuẩn, giữ viền tóc tự nhiên, làm đều màu da và tăng độ nét."),
        // Ảnh chân dung
        AIRetouchPromptPreset(id: "p-canon", category: .portrait, title: "Da mịn hồng hào tự nhiên (Canon)",
                              subtitle: "Xóa khuyết điểm nhẹ, giữ lỗ chân lông thật, sáng mắt",
                              prompt: "Retouch chân dung tự nhiên: làm mịn da giữ chi tiết thật, sáng mắt và áp tông da hồng hào Canon Portrait."),
        AIRetouchPromptPreset(id: "p-sunset", category: .portrait, title: "Chân dung nắng chiều hoàng hôn",
                              subtitle: "Ánh nắng vàng nghiêng ấm áp, màu phim Portra 400",
                              prompt: "Đánh sáng nắng chiều hoàng hôn ấm áp nghiêng từ bên phải, màu phim Kodak Portra 400 lãng mạn."),
        AIRetouchPromptPreset(id: "p-relight", category: .portrait, title: "Cứu ngược sáng bằng Đèn 3D",
                              subtitle: "Chiếu sáng đều khuôn mặt bị tối, giữ nền trời không cháy",
                              prompt: "Cứu ảnh chân dung ngược sáng bằng AI Relighting 3D chiếu sáng mặt, mở vùng tối và giữ nền trời."),
        // Ảnh phong cảnh
        AIRetouchPromptPreset(id: "l-velvia", category: .landscape, title: "Phong cảnh rực rỡ (Velvia)",
                              subtitle: "Trời xanh sâu, cây cối tươi mướt, sắc khối HDR",
                              prompt: "Chỉnh ảnh phong cảnh rực rỡ kiểu Fujifilm Velvia, tăng xanh trời và lá cây, cân bằng dải sáng HDR."),
        AIRetouchPromptPreset(id: "l-golden", category: .landscape, title: "Bình minh / Hoàng hôn rực vàng",
                              subtitle: "Tôn mây cam vàng rực rỡ, giữ độ sâu núi và mặt nước",
                              prompt: "Làm ấm rực rỡ ảnh phong cảnh bình minh hoàng hôn, tôn màu mây vàng cam và giữ sâu bóng núi."),
        // Ảnh Streetlife
        AIRetouchPromptPreset(id: "s-chrome", category: .streetlife, title: "Phóng sự đường phố (Classic Chrome)",
                              subtitle: "Tông trầm phóng sự Fujifilm, hạt phim nhẹ cổ điển",
                              prompt: "Chỉnh ảnh Streetlife đường phố phong cách Fujifilm Classic Chrome trầm cổ điển, hạt phim nhẹ."),
        AIRetouchPromptPreset(id: "s-gr", category: .streetlife, title: "Street đậm khối (Ricoh GR)",
                              subtitle: "Tương phản sâu sắc nét, tối góc điện ảnh tập trung chủ thể",
                              prompt: "Áp phong cách Streetlife Ricoh GR Positive tương phản sâu, tối góc nhẹ và sắc nét."),
        AIRetouchPromptPreset(id: "s-acros", category: .streetlife, title: "Đen trắng nghệ thuật (ACROS)",
                              subtitle: "Tương phản ánh sáng mạnh, hạt phim đen trắng sắc sảo",
                              prompt: "Chuyển ảnh Streetlife sang đen trắng nghệ thuật Fujifilm ACROS tương phản mạnh và hạt phim đẹp."),
        // Đồ ăn & Chụp đêm
        AIRetouchPromptPreset(id: "f-warm", category: .food, title: "Cà phê & Đồ ăn ấm áp ngon mắt",
                              subtitle: "Tăng sắc nâu ấm, nổi rõ kết cấu món ăn",
                              prompt: "Chỉnh ảnh đồ ăn và cà phê tông ấm ngon mắt, tăng độ sắc nét bề mặt và sáng vùng tối."),
        AIRetouchPromptPreset(id: "n-clean", category: .night, title: "Cứu ảnh đêm thiếu sáng & Khử nhiễu",
                              subtitle: "Mở vùng tối sạch hạt, chống cháy bóng đèn đường",
                              prompt: "Cứu ảnh chụp đêm thiếu sáng, khử nhiễu, kéo sáng vùng tối và giảm cháy sáng ở ánh đèn.")
    ]

    /// CoreImage fallback for applying a FilmProfile to a captured still image when Metal offscreen isn't available.
    func applyFilmProfile(to source: UIImage, profile: FilmProfile, intensity: Double = 1.0) -> UIImage {
        var state = AIStudioEditState()
        state.profile = profile
        state.profileIntensity = intensity
        return renderPreview(source: source, state: state)
    }

    /// Render hậu kỳ trên GPU bằng CoreImage (chuẩn hóa hướng ảnh trước để tọa độ Relight 3D luôn chính xác).
    func renderPreview(source: UIImage, state: AIStudioEditState) -> UIImage {
        let upright = source.normalizedUp()
        guard let baseCI = CIImage(image: upright) else { return upright }
        var ciImage = baseCI
        let extent = baseCI.extent
        let pInt = max(0.0, min(1.0, state.profileIntensity))

        let colorControls = CIFilter.colorControls()
        colorControls.inputImage = ciImage
        colorControls.brightness = Float((state.exposure / 100.0) * 0.28 + Double(state.profile.exposure) * 0.25 * pInt)
        colorControls.contrast = Float(max(0.25, 1.0 + (state.contrast / 100.0) * 0.45 + Double(state.profile.contrast) * 0.45 * pInt))
        if state.profile.monochrome && pInt > 0.5 {
            colorControls.saturation = Float(max(0.0, (1.0 - pInt) * 2.0))
        } else {
            colorControls.saturation = Float(max(0.0, 1.0 + (state.saturation / 100.0) * 0.65 + Double(state.profile.saturation) * 0.55 * pInt))
        }
        if let out = colorControls.outputImage { ciImage = out }

        let tempFilter = CIFilter.temperatureAndTint()
        tempFilter.inputImage = ciImage
        let kelvin = 6500.0 + state.warmth * 24.0 + Double(state.profile.temperature) * 1400.0 * pInt
        tempFilter.neutral = CIVector(x: CGFloat(kelvin), y: CGFloat(Double(state.profile.tint) * 30.0 * pInt))
        tempFilter.targetNeutral = CIVector(x: 6500, y: 0)
        if let out = tempFilter.outputImage { ciImage = out }

        let hs = CIFilter.highlightShadowAdjust()
        hs.inputImage = ciImage
        hs.highlightAmount = Float(max(0.0, min(1.0, 1.0 - (state.highlights / 100.0) * 0.45 + Double(state.profile.highlights) * 0.35 * pInt)))
        hs.shadowAmount = Float(max(-1.0, min(1.0, (state.shadows / 100.0) * 0.6 + Double(state.profile.shadows) * 0.5 * pInt)))
        if let out = hs.outputImage { ciImage = out }

        // Vignette from film profile
        let vig = Double(state.profile.vignette) * pInt
        if vig > 0.02 {
            let vignette = CIFilter.vignette()
            vignette.inputImage = ciImage
            vignette.intensity = Float(vig * 1.4)
            vignette.radius = Float(max(extent.width, extent.height) * 0.6)
            if let out = vignette.outputImage { ciImage = out }
        }

        // Interactive 3D AI Relighting
        if state.relightEnabled {
            let spot = CIFilter.radialGradient()
            spot.center = CGPoint(
                x: extent.origin.x + extent.width * state.relightX,
                y: extent.origin.y + extent.height * (1.0 - state.relightY)
            )
            spot.radius0 = Float(min(extent.width, extent.height) * 0.08)
            spot.radius1 = Float(max(extent.width, extent.height) * 0.72)
            spot.color0 = CIColor(red: 1.0, green: 0.94, blue: 0.84, alpha: CGFloat(state.relightIntensity * 0.46))
            spot.color1 = CIColor(red: 0, green: 0, blue: 0, alpha: 0)
            if let grad = spot.outputImage?.cropped(to: extent) {
                let blend = CIFilter.softLightBlendMode()
                blend.inputImage = grad
                blend.backgroundImage = ciImage
                if let out = blend.outputImage { ciImage = out }
            }
        }

        // Natural skin smoothing & blemish softening via subtle noise reduction
        let smoothStrength = (state.skinSmooth * 0.65 + state.blemishClean * 0.35) / 100.0
        if smoothStrength > 0.04 {
            let nr = CIFilter.noiseReduction()
            nr.inputImage = ciImage
            nr.noiseLevel = Float(smoothStrength * 0.05)
            nr.sharpness = Float(max(0.0, 0.4 - smoothStrength * 0.35))
            if let out = nr.outputImage { ciImage = out }
        }

        // Crisp detail sharpness & eye brightening
        let netSharp = state.sharpness + state.eyeBrighten * 0.25 - state.skinSmooth * 0.25
        if abs(netSharp) > 4 {
            let sharp = CIFilter.sharpenLuminance()
            sharp.inputImage = ciImage
            sharp.sharpness = Float(max(-0.5, min(1.5, netSharp / 100.0)))
            if let out = sharp.outputImage { ciImage = out }
        }

        // Organic Film Grain
        let totalGrain = max(0.0, (state.grain / 100.0) * 0.12 + Double(state.profile.grain) * 0.08 * pInt)
        if totalGrain > 0.012, let noise = CIFilter.randomGenerator().outputImage?.cropped(to: extent) {
            let monoNoise = CIFilter.colorMonochrome()
            monoNoise.inputImage = noise
            monoNoise.color = CIColor(red: 0.5, green: 0.5, blue: 0.5)
            monoNoise.intensity = 1.0
            if let gray = monoNoise.outputImage {
                let alphaAdjust = CIFilter.colorMatrix()
                alphaAdjust.inputImage = gray
                alphaAdjust.aVector = CIVector(x: 0, y: 0, z: 0, w: CGFloat(totalGrain))
                if let weighted = alphaAdjust.outputImage {
                    let blend = CIFilter.softLightBlendMode()
                    blend.inputImage = weighted
                    blend.backgroundImage = ciImage
                    if let out = blend.outputImage { ciImage = out }
                }
            }
        }

        let cropped = ciImage.cropped(to: extent)
        guard let cg = ciContext.createCGImage(cropped, from: extent) else { return upright }
        return UIImage(cgImage: cg, scale: 1.0, orientation: .up)
    }

    func autoEnhance(image: UIImage) -> UIImage {
        let upright = image.normalizedUp()
        guard var ciImage = CIImage(image: upright) else { return upright }
        let extent = ciImage.extent
        for filter in ciImage.autoAdjustmentFilters() {
            filter.setValue(ciImage, forKey: kCIInputImageKey)
            if let out = filter.outputImage { ciImage = out }
        }
        guard let cg = ciContext.createCGImage(ciImage.cropped(to: extent), from: extent) else { return upright }
        return UIImage(cgImage: cg, scale: 1.0, orientation: .up)
    }

    /// Mở rộng khung hình AI lấy các mảng điểm tương đồng từ viền ảnh gốc đắp nối liền mạch ra ngoài.
    func expandImageSimilarity(image: UIImage, expandRatio: CGFloat = 0.14) -> UIImage {
        let upright = image.normalizedUp()
        guard let cg = upright.cgImage else { return upright }
        let origW = CGFloat(cg.width)
        let origH = CGFloat(cg.height)
        let padX = floor(origW * expandRatio)
        let padY = floor(origH * expandRatio)
        let outW = origW + padX * 2
        let outH = origH + padY * 2

        let format = UIGraphicsImageRendererFormat()
        format.scale = 1.0
        format.opaque = true
        let renderer = UIGraphicsImageRenderer(size: CGSize(width: outW, height: outH), format: format)

        return renderer.image { ctx in
            let c = ctx.cgContext
            // Nền ảnh gốc phóng mềm phía sau
            upright.draw(in: CGRect(x: 0, y: 0, width: outW, height: outH))

            // Đắp mảng tương đồng viền trái/phải/trên/dưới bằng gương đối xứng mượt (exemplar strip mirroring)
            let stripW = min(padX, origW * 0.25)
            let stripH = min(padY, origH * 0.25)

            if let leftCrop = cg.cropping(to: CGRect(x: 0, y: 0, width: stripW, height: origH)) {
                c.saveGState()
                c.translateBy(x: padX, y: padY)
                c.scaleBy(x: -1, y: 1)
                UIImage(cgImage: leftCrop).draw(in: CGRect(x: 0, y: 0, width: padX, height: origH))
                c.restoreGState()
            }
            if let rightCrop = cg.cropping(to: CGRect(x: origW - stripW, y: 0, width: stripW, height: origH)) {
                c.saveGState()
                c.translateBy(x: padX + origW + padX, y: padY)
                c.scaleBy(x: -1, y: 1)
                UIImage(cgImage: rightCrop).draw(in: CGRect(x: 0, y: 0, width: padX, height: origH))
                c.restoreGState()
            }
            if let topCrop = cg.cropping(to: CGRect(x: 0, y: 0, width: origW, height: stripH)) {
                c.saveGState()
                c.translateBy(x: padX, y: padY)
                c.scaleBy(x: 1, y: -1)
                UIImage(cgImage: topCrop).draw(in: CGRect(x: 0, y: 0, width: origW, height: padY))
                c.restoreGState()
            }
            if let bottomCrop = cg.cropping(to: CGRect(x: 0, y: origH - stripH, width: origW, height: stripH)) {
                c.saveGState()
                c.translateBy(x: padX, y: padY + origH + padY)
                c.scaleBy(x: 1, y: -1)
                UIImage(cgImage: bottomCrop).draw(in: CGRect(x: 0, y: 0, width: origW, height: padY))
                c.restoreGState()
            }

            // Vẽ ảnh gốc sắc nét ở trung tâm
            upright.draw(in: CGRect(x: padX, y: padY, width: origW, height: origH))
        }
    }

    /// Thêm vật thể bằng câu lệnh hoặc giọng nói tiếng Việt trực tiếp lên ảnh.
    func addObjectToImage(image: UIImage, command: String) -> (UIImage, String) {
        let upright = image.normalizedUp()
        let size = CGSize(width: upright.size.width * upright.scale, height: upright.size.height * upright.scale)
        guard size.width > 0, size.height > 0 else { return (upright, "Không thể thêm vật thể") }

        let low = command.lowercased()
        let format = UIGraphicsImageRendererFormat()
        format.scale = 1.0
        format.opaque = true
        let renderer = UIGraphicsImageRenderer(size: size, format: format)

        var label = "Ánh sáng & hiệu ứng AI"
        let out = renderer.image { ctx in
            upright.draw(in: CGRect(origin: .zero, size: size))
            let cg = ctx.cgContext

            if low.contains("sinh nhật") || low.contains("birthday") || low.contains("party") || low.contains("tiệc") {
                label = "Photo Assist S26: Tiệc sinh nhật (bóng bay, cờ & ánh nến ấm)"
                // Dây cờ tam giác & bóng bay đa sắc
                let colors: [UIColor] = [.systemPink, .systemYellow, .systemCyan, .systemPurple, .systemGreen]
                for i in 0..<9 {
                    let fx = size.width * (CGFloat(i) + 0.5) / 9.0
                    let fy = size.height * 0.06
                    cg.setFillColor(colors[i % colors.count].withAlphaComponent(0.88).cgColor)
                    cg.beginPath()
                    cg.move(to: CGPoint(x: fx - size.width * 0.04, y: fy))
                    cg.addLine(to: CGPoint(x: fx + size.width * 0.04, y: fy))
                    cg.addLine(to: CGPoint(x: fx, y: fy + size.height * 0.055))
                    cg.closePath()
                    cg.fillPath()
                }
                let balloons: [(CGFloat, CGFloat, UIColor)] = [
                    (0.14, 0.24, .systemPink), (0.86, 0.23, .systemCyan), (0.22, 0.17, .systemYellow), (0.78, 0.18, .systemPurple)
                ]
                for (bx, by, col) in balloons {
                    let r = min(size.width, size.height) * 0.065
                    cg.setFillColor(col.withAlphaComponent(0.82).cgColor)
                    cg.fillEllipse(in: CGRect(x: size.width * bx - r * 0.85, y: size.height * by - r, width: r * 1.7, height: r * 2.0))
                }
                for i in 0..<45 {
                    let cx = CGFloat((i * 97 + 13) % 1000) / 1000.0 * size.width
                    let cy = CGFloat((i * 157 + 29) % 1000) / 1000.0 * size.height
                    let cw = max(4, size.width * 0.01)
                    cg.setFillColor(colors[i % colors.count].withAlphaComponent(0.75).cgColor)
                    cg.fill(CGRect(x: cx, y: cy, width: cw, height: cw * 0.6))
                }
            } else if low.contains("tuyết") || low.contains("snow") || low.contains("đông") || low.contains("giáng sinh") {
                label = "Tuyết rơi mùa đông"
                for i in 0..<85 {
                    let x = CGFloat((i * 73 + 19) % 1000) / 1000.0 * size.width
                    let y = CGFloat((i * 137 + 41) % 1000) / 1000.0 * size.height
                    let r = CGFloat(2 + (i % 7)) * (size.width / 800.0)
                    cg.setFillColor(UIColor.white.withAlphaComponent(CGFloat(0.45 + Double(i % 5) * 0.1)).cgColor)
                    cg.fillEllipse(in: CGRect(x: x - r, y: y - r, width: r * 2, height: r * 2))
                }
            } else if low.contains("trăng") || low.contains("moon") {
                label = "Trăng tròn sáng dịu"
                let cx = size.width * 0.76
                let cy = size.height * 0.2
                let r = min(size.width, size.height) * 0.075
                cg.setFillColor(UIColor(red: 1, green: 0.96, blue: 0.85, alpha: 0.22).cgColor)
                cg.fillEllipse(in: CGRect(x: cx - r * 2.2, y: cy - r * 2.2, width: r * 4.4, height: r * 4.4))
                cg.setFillColor(UIColor(red: 1, green: 0.98, blue: 0.9, alpha: 0.92).cgColor)
                cg.fillEllipse(in: CGRect(x: cx - r, y: cy - r, width: r * 2, height: r * 2))
            } else if low.contains("đèn lồng") || low.contains("lantern") {
                label = "Đèn lồng ấm áp"
                let spots: [(CGFloat, CGFloat)] = [(0.2, 0.24), (0.52, 0.18), (0.78, 0.26), (0.35, 0.32)]
                for (fx, fy) in spots {
                    let cx = size.width * fx
                    let cy = size.height * fy
                    let r = min(size.width, size.height) * 0.036
                    cg.setFillColor(UIColor(red: 1, green: 0.55, blue: 0.12, alpha: 0.32).cgColor)
                    cg.fillEllipse(in: CGRect(x: cx - r * 2, y: cy - r * 2, width: r * 4, height: r * 4))
                    cg.setFillColor(UIColor(red: 0.98, green: 0.36, blue: 0.15, alpha: 0.9).cgColor)
                    cg.fillEllipse(in: CGRect(x: cx - r * 0.75, y: cy - r, width: r * 1.5, height: r * 2))
                }
            } else if low.contains("nắng") || low.contains("mặt trời") || low.contains("flare") {
                label = "Tia nắng & lens flare"
                let cx = size.width * 0.82
                let cy = size.height * 0.18
                let maxR = min(size.width, size.height) * 0.42
                cg.setFillColor(UIColor(red: 1, green: 0.86, blue: 0.55, alpha: 0.28).cgColor)
                cg.fillEllipse(in: CGRect(x: cx - maxR, y: cy - maxR, width: maxR * 2, height: maxR * 2))
                cg.setFillColor(UIColor(red: 1, green: 0.95, blue: 0.8, alpha: 0.65).cgColor)
                cg.fillEllipse(in: CGRect(x: cx - maxR * 0.2, y: cy - maxR * 0.2, width: maxR * 0.4, height: maxR * 0.4))
            } else {
                // Mặc định: hoa anh đào / hoa rơi lãng mạn
                label = low.contains("lá") || low.contains("thu") ? "Lá phong thu rơi" : "Hoa anh đào bay"
                let isAutumn = low.contains("lá") || low.contains("thu")
                for i in 0..<48 {
                    let x = CGFloat((i * 89 + 23) % 1000) / 1000.0 * size.width
                    let y = CGFloat((i * 151 + 17) % 1000) / 1000.0 * size.height
                    let rx = CGFloat(6 + (i % 8)) * (size.width / 800.0)
                    let ry = rx * 0.58
                    let col = isAutumn
                        ? UIColor(red: 0.94, green: 0.36, blue: 0.14, alpha: 0.82)
                        : UIColor(red: 1.0, green: 0.72, blue: 0.82, alpha: 0.84)
                    cg.saveGState()
                    cg.translateBy(x: x, y: y)
                    cg.rotate(by: CGFloat(i) * 0.55)
                    cg.setFillColor(col.cgColor)
                    cg.fillEllipse(in: CGRect(x: -rx, y: -ry, width: rx * 2, height: ry * 2))
                    cg.restoreGState()
                }
            }
        }
        return (out, "Đã thêm: \(label)")
    }

    /// Áp hiệu ứng Đổi nền AI, Xóa phông Bokeh, 4 Mùa AI, Nightography F1.4 & BlueImage trực tiếp vào ảnh chụp.
    func applyLiveCameraEffects(
        image: UIImage,
        season: SeasonEffectOption,
        bokehStyle: BokehStyleOption?,
        aperture: Double,
        nightography: Bool = false,
        blueImage: Bool = false,
        backgroundPreset: BackgroundPresetOption = .none
    ) -> UIImage {
        var working = image.normalizedUp()
        if backgroundPreset != .none {
            working = applyBackgroundReplacement(image: working, preset: backgroundPreset)
        }
        if (nightography || blueImage), let ci = CIImage(image: working) {
            let cc = CIFilter.colorControls()
            cc.inputImage = ci
            cc.brightness = nightography ? 0.08 : 0.01
            cc.contrast = blueImage ? 1.07 : 1.04
            cc.saturation = blueImage ? 1.08 : 1.04
            if let out = cc.outputImage?.cropped(to: ci.extent),
               let cg = ciContext.createCGImage(out, from: ci.extent) {
                working = UIImage(cgImage: cg, scale: 1.0, orientation: .up)
            }
        }
        let size = CGSize(width: working.size.width * working.scale, height: working.size.height * working.scale)
        guard size.width > 0, size.height > 0 else { return working }

        if let bokeh = bokehStyle, let ci = CIImage(image: working) {
            let blurRadius = max(2.0, (5.0 - aperture) * 3.2)
            let blur = CIFilter.gaussianBlur()
            blur.inputImage = ci.clampedToExtent()
            blur.radius = Float(blurRadius)
            if let blurred = blur.outputImage?.cropped(to: ci.extent) {
                let mask = CIFilter.radialGradient()
                mask.center = CGPoint(x: ci.extent.midX, y: ci.extent.midY * 1.06)
                mask.radius0 = Float(min(ci.extent.width, ci.extent.height) * 0.28)
                mask.radius1 = Float(max(ci.extent.width, ci.extent.height) * 0.6)
                mask.color0 = CIColor(red: 1, green: 1, blue: 1, alpha: 1)
                mask.color1 = CIColor(red: 0, green: 0, blue: 0, alpha: 1)
                if let maskImg = mask.outputImage?.cropped(to: ci.extent) {
                    let blend = CIFilter.blendWithMask()
                    blend.inputImage = ci
                    blend.backgroundImage = blurred
                    blend.maskImage = maskImg
                    if let outCI = blend.outputImage?.cropped(to: ci.extent),
                       let cg = ciContext.createCGImage(outCI, from: ci.extent) {
                        working = UIImage(cgImage: cg, scale: 1.0, orientation: .up)
                    }
                }
            }

            // Vẽ đốm bokeh đa sắc hoặc tia ống kính cao cấp ở vùng hậu cảnh
            let format = UIGraphicsImageRendererFormat()
            format.scale = 1.0
            format.opaque = true
            let renderer = UIGraphicsImageRenderer(size: size, format: format)
            working = renderer.image { ctx in
                working.draw(in: CGRect(origin: .zero, size: size))
                let cg = ctx.cgContext
                let colors: [UIColor] = bokeh == .rainbow
                    ? [.systemPink, .systemYellow, .systemCyan, .systemPurple, .systemOrange]
                    : [UIColor(red: 1, green: 0.94, blue: 0.8, alpha: 1), UIColor(red: 0.8, green: 0.9, blue: 1, alpha: 1)]

                for i in 0..<24 {
                    let angle = CGFloat(i) * 0.92
                    let dist = 0.36 + CGFloat(i % 5) * 0.09
                    let cx = size.width * (0.5 + cos(angle) * dist)
                    let cy = size.height * (0.5 + sin(angle) * dist)
                    let r = min(size.width, size.height) * CGFloat(0.018 + Double(i % 4) * 0.01)
                    let col = colors[i % colors.count]

                    if bokeh == .anamorphic {
                        cg.setFillColor(UIColor.cyan.withAlphaComponent(0.28).cgColor)
                        cg.fill(CGRect(x: cx - r * 3.8, y: cy - r * 0.16, width: r * 7.6, height: r * 0.32))
                    } else if bokeh == .starburst {
                        cg.saveGState()
                        cg.translateBy(x: cx, y: cy)
                        cg.setStrokeColor(col.withAlphaComponent(0.45).cgColor)
                        cg.setLineWidth(max(1.5, r * 0.12))
                        for s in 0..<6 {
                            let sa = CGFloat(s) * (.pi / 3.0)
                            cg.move(to: CGPoint(x: -cos(sa) * r * 1.4, y: -sin(sa) * r * 1.4))
                            cg.addLine(to: CGPoint(x: cos(sa) * r * 1.4, y: sin(sa) * r * 1.4))
                        }
                        cg.strokePath()
                        cg.restoreGState()
                    } else {
                        cg.setFillColor(col.withAlphaComponent(0.22).cgColor)
                        cg.fillEllipse(in: CGRect(x: cx - r, y: cy - r, width: r * 2, height: r * 2))
                        cg.setStrokeColor(col.withAlphaComponent(0.35).cgColor)
                        cg.setLineWidth(1.5)
                        cg.strokeEllipse(in: CGRect(x: cx - r, y: cy - r, width: r * 2, height: r * 2))
                    }
                }
            }
        }

        if season != .none {
            working = renderRealisticSeasonOverlay(image: working, season: season)
        }
        return working
    }

    /// Đổi phông nền AI vào ảnh chụp (giữ rõ chủ thể vùng trung tâm bằng mặt nạ mềm và thay toàn bộ nền xung quanh)
    private func applyBackgroundReplacement(image: UIImage, preset: BackgroundPresetOption) -> UIImage {
        guard preset != .none else { return image }
        let upright = image.normalizedUp()
        let size = CGSize(width: upright.size.width * upright.scale, height: upright.size.height * upright.scale)
        guard size.width > 0, size.height > 0 else { return upright }

        let format = UIGraphicsImageRendererFormat()
        format.scale = 1.0
        format.opaque = true
        let bgImg = UIGraphicsImageRenderer(size: size, format: format).image { ctx in
            let cg = ctx.cgContext
            let cols: [UIColor]
            switch preset {
            case .beachSunset:
                cols = [UIColor(red: 0.16, green: 0.11, blue: 0.34, alpha: 1), UIColor(red: 0.96, green: 0.45, blue: 0.25, alpha: 1), UIColor(red: 0.1, green: 0.25, blue: 0.42, alpha: 1)]
            case .tokyoNight:
                cols = [UIColor(red: 0.04, green: 0.06, blue: 0.18, alpha: 1), UIColor(red: 0.28, green: 0.08, blue: 0.42, alpha: 1), UIColor(red: 0.04, green: 0.18, blue: 0.28, alpha: 1)]
            case .parisEiffel:
                cols = [UIColor(red: 0.24, green: 0.28, blue: 0.48, alpha: 1), UIColor(red: 0.88, green: 0.62, blue: 0.54, alpha: 1), UIColor(red: 0.26, green: 0.22, blue: 0.28, alpha: 1)]
            case .dalatPine:
                cols = [UIColor(red: 0.55, green: 0.72, blue: 0.84, alpha: 1), UIColor(red: 0.15, green: 0.34, blue: 0.24, alpha: 1), UIColor(red: 0.07, green: 0.18, blue: 0.12, alpha: 1)]
            case .snowAlps:
                cols = [UIColor(red: 0.26, green: 0.52, blue: 0.82, alpha: 1), UIColor(red: 0.78, green: 0.9, blue: 0.98, alpha: 1), UIColor(red: 0.92, green: 0.96, blue: 1.0, alpha: 1)]
            case .warmCafe:
                cols = [UIColor(red: 0.18, green: 0.09, blue: 0.05, alpha: 1), UIColor(red: 0.42, green: 0.21, blue: 0.1, alpha: 1), UIColor(red: 0.12, green: 0.07, blue: 0.04, alpha: 1)]
            case .studioWhite:
                cols = [UIColor(white: 0.98, alpha: 1), UIColor(white: 0.94, alpha: 1), UIColor(white: 0.9, alpha: 1)]
            case .studioBlue:
                cols = [UIColor(red: 0.14, green: 0.44, blue: 0.88, alpha: 1), UIColor(red: 0.11, green: 0.36, blue: 0.8, alpha: 1), UIColor(red: 0.09, green: 0.3, blue: 0.72, alpha: 1)]
            case .none:
                cols = [.black, .black, .black]
            }
            let cfCols = cols.map { $0.cgColor } as CFArray
            if let grad = CGGradient(colorsSpace: CGColorSpaceCreateDeviceRGB(), colors: cfCols, locations: [0, 0.55, 1]) {
                cg.drawLinearGradient(grad, start: .zero, end: CGPoint(x: 0, y: size.height), options: [])
            }
        }

        guard let fgCI = CIImage(image: upright), let bgCI = CIImage(image: bgImg) else { return upright }
        let mask = CIFilter.radialGradient()
        mask.center = CGPoint(x: fgCI.extent.midX, y: fgCI.extent.midY * 0.92)
        mask.radius0 = Float(min(fgCI.extent.width, fgCI.extent.height) * 0.22)
        mask.radius1 = Float(max(fgCI.extent.width, fgCI.extent.height) * 0.44)
        mask.color0 = CIColor(red: 1, green: 1, blue: 1, alpha: 1)
        mask.color1 = CIColor(red: 0, green: 0, blue: 0, alpha: 1)
        if let maskImg = mask.outputImage?.cropped(to: fgCI.extent) {
            let blend = CIFilter.blendWithMask()
            blend.inputImage = fgCI
            blend.backgroundImage = bgCI
            blend.maskImage = maskImg
            if let outCI = blend.outputImage?.cropped(to: fgCI.extent),
               let cg = ciContext.createCGImage(outCI, from: fgCI.extent) {
                return UIImage(cgImage: cg, scale: 1.0, orientation: .up)
            }
        }
        return upright
    }

    /// Kết xuất 4 Mùa AI chân thật trên iOS: sương khí hậu, lá/hoa/tuyết có bóng đổ tiếp xúc bám trên mặt đường & chủ thể.
    private func renderRealisticSeasonOverlay(image: UIImage, season: SeasonEffectOption) -> UIImage {
        let upright = image.normalizedUp()
        let size = CGSize(width: upright.size.width * upright.scale, height: upright.size.height * upright.scale)
        guard size.width > 0, size.height > 0 else { return upright }

        let format = UIGraphicsImageRendererFormat()
        format.scale = 1.0
        format.opaque = true
        let renderer = UIGraphicsImageRenderer(size: size, format: format)

        return renderer.image { ctx in
            upright.draw(in: CGRect(origin: .zero, size: size))
            let cg = ctx.cgContext

            switch season {
            case .winter:
                // Sương tuyết lạnh & phủ trắng mặt đường phía dưới
                let frostColors = [
                    UIColor(red: 0.92, green: 0.97, blue: 1.0, alpha: 0.0).cgColor,
                    UIColor(red: 0.94, green: 0.98, blue: 1.0, alpha: 0.42).cgColor,
                    UIColor(red: 1.0, green: 1.0, blue: 1.0, alpha: 0.62).cgColor
                ] as CFArray
                if let grad = CGGradient(colorsSpace: CGColorSpaceCreateDeviceRGB(), colors: frostColors, locations: [0, 0.55, 1]) {
                    cg.drawLinearGradient(grad, start: CGPoint(x: 0, y: size.height * 0.72), end: CGPoint(x: 0, y: size.height), options: [])
                }
                // Đụn tuyết bám nhẹ vùng vai/chủ thể trung tâm & mặt đường
                for i in 0..<24 {
                    let gx = CGFloat((i * 89 + 23) % 1000) / 1000.0 * size.width
                    let gy = size.height * (0.76 + CGFloat(i % 10) * 0.022)
                    let rw = size.width * CGFloat(0.03 + Double(i % 4) * 0.014)
                    cg.setFillColor(UIColor.white.withAlphaComponent(0.28).cgColor)
                    cg.fillEllipse(in: CGRect(x: gx - rw, y: gy - rw * 0.22, width: rw * 2, height: rw * 0.44))
                }
                // Tuyết rơi 3 tầng độ sâu (mịn xa + bông mềm trung + bokeh sát ống kính)
                for i in 0..<78 {
                    let x = CGFloat((i * 73 + 19) % 1000) / 1000.0 * size.width
                    let y = CGFloat((i * 137 + 41) % 1000) / 1000.0 * size.height
                    let isBokeh = i >= 62
                    let r = isBokeh ? size.width * CGFloat(0.016 + Double(i % 4) * 0.006) : size.width * CGFloat(0.002 + Double(i % 4) * 0.0014)
                    cg.setFillColor(UIColor.white.withAlphaComponent(isBokeh ? 0.26 : 0.78).cgColor)
                    cg.fillEllipse(in: CGRect(x: x - r, y: y - r, width: r * 2, height: r * 2))
                }
            case .autumn:
                // Sắc thu ấm + thảm lá phong thu nén phối cảnh bám trên mặt đường kèm bóng đổ tiếp xúc
                cg.setFillColor(UIColor(red: 0.9, green: 0.52, blue: 0.14, alpha: 0.14).cgColor)
                cg.fill(CGRect(origin: .zero, size: size))
                let autumnCols: [UIColor] = [
                    UIColor(red: 0.82, green: 0.22, blue: 0.12, alpha: 0.88),
                    UIColor(red: 0.92, green: 0.44, blue: 0.1, alpha: 0.86),
                    UIColor(red: 0.95, green: 0.7, blue: 0.14, alpha: 0.86)
                ]
                for i in 0..<42 {
                    let onGround = i < 24
                    let x = CGFloat((i * 83 + 29) % 1000) / 1000.0 * size.width
                    let y = onGround
                        ? size.height * (0.76 + CGFloat(i % 12) * 0.018)
                        : CGFloat((i * 149 + 17) % 1000) / 1000.0 * size.height * 0.78
                    let s = size.width * CGFloat(0.014 + Double(i % 4) * 0.005)
                    cg.saveGState()
                    cg.translateBy(x: x, y: y)
                    if onGround { cg.scaleBy(x: 1, y: 0.48) }
                    cg.setFillColor(UIColor.black.withAlphaComponent(0.24).cgColor)
                    cg.fillEllipse(in: CGRect(x: -s * 0.6, y: s * 0.15, width: s * 1.2, height: s * 0.5))
                    cg.rotate(by: CGFloat(i) * 0.7)
                    cg.setFillColor(autumnCols[i % autumnCols.count].cgColor)
                    cg.fillEllipse(in: CGRect(x: -s, y: -s * 0.65, width: s * 2, height: s * 1.3))
                    cg.restoreGState()
                }
            case .spring:
                // Cánh hoa anh đào rải mặt đường & rơi mềm mại
                cg.setFillColor(UIColor(red: 1.0, green: 0.86, blue: 0.92, alpha: 0.12).cgColor)
                cg.fill(CGRect(origin: .zero, size: size))
                for i in 0..<44 {
                    let onGround = i < 22
                    let x = CGFloat((i * 91 + 13) % 1000) / 1000.0 * size.width
                    let y = onGround
                        ? size.height * (0.77 + CGFloat(i % 11) * 0.019)
                        : CGFloat((i * 139 + 21) % 1000) / 1000.0 * size.height * 0.8
                    let s = size.width * CGFloat(0.009 + Double(i % 3) * 0.004)
                    cg.saveGState()
                    cg.translateBy(x: x, y: y)
                    if onGround { cg.scaleBy(x: 1, y: 0.5) }
                    cg.rotate(by: CGFloat(i) * 0.8)
                    cg.setFillColor(UIColor(red: 1.0, green: 0.78, blue: 0.86, alpha: 0.84).cgColor)
                    cg.fillEllipse(in: CGRect(x: -s, y: -s * 0.55, width: s * 2, height: s * 1.1))
                    cg.restoreGState()
                }
            case .summer:
                // Nắng khối vàng ấm góc trên phải & cánh hoa phượng rơi
                let cx = size.width * 0.86
                let cy = size.height * 0.1
                let maxR = max(size.width, size.height) * 0.58
                cg.setFillColor(UIColor(red: 1.0, green: 0.92, blue: 0.64, alpha: 0.22).cgColor)
                cg.fillEllipse(in: CGRect(x: cx - maxR, y: cy - maxR, width: maxR * 2, height: maxR * 2))
                for i in 0..<26 {
                    let x = CGFloat((i * 97 + 19) % 1000) / 1000.0 * size.width
                    let y = i < 14 ? size.height * (0.79 + CGFloat(i % 8) * 0.022) : CGFloat((i * 151) % 1000) / 1000.0 * size.height * 0.78
                    let s = size.width * CGFloat(0.01 + Double(i % 3) * 0.004)
                    cg.setFillColor(UIColor(red: 0.92, green: 0.22, blue: 0.14, alpha: 0.8).cgColor)
                    cg.fillEllipse(in: CGRect(x: x - s, y: y - s * 0.5, width: s * 2, height: s))
                }
            case .none:
                break
            }
        }
    }

    func sanitizeKey(_ raw: String) -> String {
        let banned = CharacterSet.whitespacesAndNewlines.union(CharacterSet(charactersIn: "\"'`"))
        return raw.components(separatedBy: banned).joined()
    }

    private func extractJSONDictionary(from rawText: String) -> [String: Any]? {
        var cleaned = rawText.trimmingCharacters(in: .whitespacesAndNewlines)
        if cleaned.hasPrefix("```") {
            cleaned = cleaned.replacingOccurrences(of: "```json", with: "")
                .replacingOccurrences(of: "```", with: "")
                .trimmingCharacters(in: .whitespacesAndNewlines)
        }
        if let start = cleaned.firstIndex(of: "{"), let end = cleaned.lastIndex(of: "}") {
            cleaned = String(cleaned[start...end])
        }
        guard let data = cleaned.data(using: .utf8),
              let dict = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else {
            return nil
        }
        if let nested = dict["patch"] as? [String: Any] {
            var merged = nested
            if let sum = dict["summary"] { merged["summary"] = sum }
            return merged
        }
        return dict
    }

    func testGeminiConnection(apiKey rawKey: String) async -> (Bool, String) {
        let key = sanitizeKey(rawKey)
        guard key.count >= 12 else {
            return (false, "Khóa API Gemini quá ngắn (bắt đầu bằng AIza...)")
        }
        let models = ["gemini-2.5-flash", "gemini-2.5-flash-lite", "gemini-2.0-flash"]
        var lastErr = "Không kết nối được máy chủ Google Gemini"
        for model in models {
            guard let enc = key.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed),
                  let url = URL(string: "https://generativelanguage.googleapis.com/v1beta/models/\(model):generateContent?key=\(enc)") else { continue }
            var req = URLRequest(url: url)
            req.httpMethod = "POST"
            req.timeoutInterval = 15
            req.setValue("application/json", forHTTPHeaderField: "Content-Type")
            req.httpBody = try? JSONSerialization.data(withJSONObject: ["contents": [["parts": [["text": "OK"]]]]])
            if let (_, resp) = try? await URLSession.shared.data(for: req),
               let http = resp as? HTTPURLResponse {
                if (200...299).contains(http.statusCode) {
                    return (true, "Kết nối Google Gemini thành công (\(model))")
                }
                if http.statusCode == 400 || http.statusCode == 401 {
                    return (false, "Khóa API Gemini không hợp lệ (HTTP \(http.statusCode))")
                }
                if http.statusCode == 429 {
                    return (false, "Gemini tạm hết hạn mức miễn phí (429) — chờ 1 phút rồi thử lại")
                }
                lastErr = "Gemini báo lỗi HTTP \(http.statusCode)"
            }
        }
        return (false, lastErr)
    }

    func testOpenAIConnection(apiKey rawKey: String) async -> (Bool, String) {
        let key = sanitizeKey(rawKey)
        guard key.count >= 15 else {
            return (false, "Khóa API ChatGPT quá ngắn (bắt đầu bằng sk-...)")
        }
        let models = ["gpt-4o-mini", "gpt-4.1-mini", "gpt-4o"]
        var lastErr = "Không kết nối được máy chủ OpenAI"
        guard let url = URL(string: "https://api.openai.com/v1/chat/completions") else { return (false, lastErr) }
        for model in models {
            var req = URLRequest(url: url)
            req.httpMethod = "POST"
            req.timeoutInterval = 15
            req.setValue("application/json", forHTTPHeaderField: "Content-Type")
            req.setValue("Bearer \(key)", forHTTPHeaderField: "Authorization")
            let body: [String: Any] = ["model": model, "max_tokens": 5, "messages": [["role": "user", "content": "OK"]]]
            req.httpBody = try? JSONSerialization.data(withJSONObject: body)
            if let (_, resp) = try? await URLSession.shared.data(for: req),
               let http = resp as? HTTPURLResponse {
                if (200...299).contains(http.statusCode) {
                    return (true, "Kết nối ChatGPT thành công (\(model))")
                }
                if http.statusCode == 401 {
                    return (false, "Khóa API ChatGPT (sk-...) không đúng (401)")
                }
                if http.statusCode == 429 {
                    return (false, "Tài khoản OpenAI API chưa nạp Credit (429)")
                }
                lastErr = "ChatGPT báo lỗi HTTP \(http.statusCode)"
            }
        }
        return (false, lastErr)
    }

    /// Gọi Google Gemini Vision / ChatGPT Vision (hoặc AI cục bộ) để Retouch ảnh theo prompt tiếng Việt
    func executeAIRetouch(
        prompt: String,
        image: UIImage,
        current: AIStudioEditState,
        provider: AIProviderChoice,
        geminiKey: String,
        openaiKey: String
    ) async -> (AIStudioEditState, String) {
        let smallForAPI = image.resized(maxDimension: 640)
        let b64 = smallForAPI.jpegData(compressionQuality: 0.72)?.base64EncodedString()

        if provider == .gemini {
            let trimmedKey = sanitizeKey(geminiKey)
            if trimmedKey.count > 10 {
                if let res = await callGeminiVision(prompt: prompt, base64Image: b64, apiKey: trimmedKey, current: current) {
                    return res
                }
                let fallback = parseLocalVietnameseCommand(prompt, current: current)
                return (fallback.0, "Gemini lỗi kết nối -> Dùng \(fallback.1)")
            } else {
                let fallback = parseLocalVietnameseCommand(prompt, current: current)
                return (fallback.0, "Chưa nhập khóa Gemini -> Dùng \(fallback.1)")
            }
        }

        if provider == .openai {
            let trimmedKey = sanitizeKey(openaiKey)
            if trimmedKey.count > 10 {
                if let res = await callOpenAIVision(prompt: prompt, base64Image: b64, apiKey: trimmedKey, current: current) {
                    return res
                }
                let fallback = parseLocalVietnameseCommand(prompt, current: current)
                return (fallback.0, "ChatGPT lỗi kết nối -> Dùng \(fallback.1)")
            } else {
                let fallback = parseLocalVietnameseCommand(prompt, current: current)
                return (fallback.0, "Chưa nhập khóa OpenAI -> Dùng \(fallback.1)")
            }
        }

        return parseLocalVietnameseCommand(prompt, current: current)
    }

    private func callGeminiVision(
        prompt: String,
        base64Image: String?,
        apiKey: String,
        current: AIStudioEditState
    ) async -> (AIStudioEditState, String)? {
        guard let encodedKey = apiKey.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) else { return nil }
        var parts: [[String: Any]] = [
            ["text": "Trả về DUY NHẤT JSON (các số trong khoảng -100..100): {\"summary\":\"tóm tắt tiếng Việt ngắn\",\"exposure\":0,\"contrast\":0,\"shadows\":0,\"highlights\":0,\"warmth\":0,\"saturation\":0,\"sharpness\":0,\"skinSmooth\":0,\"relightEnabled\":false}. Yêu cầu sửa ảnh: \(prompt)"]
        ]
        if let base64Image {
            parts.append(["inline_data": ["mime_type": "image/jpeg", "data": base64Image]])
        }
        let body: [String: Any] = [
            "contents": [["parts": parts]],
            "generationConfig": ["responseMimeType": "application/json"]
        ]

        for model in ["gemini-2.5-flash", "gemini-2.5-flash-lite", "gemini-2.0-flash"] {
            guard let url = URL(string: "https://generativelanguage.googleapis.com/v1beta/models/\(model):generateContent?key=\(encodedKey)") else { continue }
            var req = URLRequest(url: url)
            req.httpMethod = "POST"
            req.timeoutInterval = 25
            req.setValue("application/json", forHTTPHeaderField: "Content-Type")
            req.httpBody = try? JSONSerialization.data(withJSONObject: body)

            guard let (data, response) = try? await URLSession.shared.data(for: req),
                  let http = response as? HTTPURLResponse, (200...299).contains(http.statusCode),
                  let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
                  let candidates = json["candidates"] as? [[String: Any]],
                  let content = candidates.first?["content"] as? [String: Any],
                  let outParts = content["parts"] as? [[String: Any]],
                  let text = outParts.first?["text"] as? String,
                  let parsed = extractJSONDictionary(from: text) else {
                continue
            }
            return applyParsedJSON(parsed, prefix: "Gemini AI", current: current)
        }
        return nil
    }

    private func callOpenAIVision(
        prompt: String,
        base64Image: String?,
        apiKey: String,
        current: AIStudioEditState
    ) async -> (AIStudioEditState, String)? {
        guard let url = URL(string: "https://api.openai.com/v1/chat/completions") else { return nil }
        var userContent: [[String: Any]] = [["type": "text", "text": "Yêu cầu sửa ảnh: \(prompt)"]]
        if let base64Image {
            userContent.append(["type": "image_url", "image_url": ["url": "data:image/jpeg;base64,\(base64Image)", "detail": "low"]])
        }
        for model in ["gpt-4o-mini", "gpt-4.1-mini", "gpt-4o"] {
            let body: [String: Any] = [
                "model": model,
                "response_format": ["type": "json_object"],
                "messages": [
                    ["role": "system", "content": "Trả về DUY NHẤT JSON (các số trong khoảng -100..100): {\"summary\":\"tóm tắt tiếng Việt ngắn\",\"exposure\":0,\"contrast\":0,\"shadows\":0,\"highlights\":0,\"warmth\":0,\"saturation\":0,\"sharpness\":0,\"skinSmooth\":0,\"relightEnabled\":false}"],
                    ["role": "user", "content": userContent]
                ]
            ]
            var req = URLRequest(url: url)
            req.httpMethod = "POST"
            req.timeoutInterval = 25
            req.setValue("application/json", forHTTPHeaderField: "Content-Type")
            req.setValue("Bearer \(apiKey)", forHTTPHeaderField: "Authorization")
            req.httpBody = try? JSONSerialization.data(withJSONObject: body)

            guard let (data, response) = try? await URLSession.shared.data(for: req),
                  let http = response as? HTTPURLResponse, (200...299).contains(http.statusCode),
                  let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
                  let choices = json["choices"] as? [[String: Any]],
                  let msg = choices.first?["message"] as? [String: Any],
                  let text = msg["content"] as? String,
                  let parsed = extractJSONDictionary(from: text) else {
                continue
            }
            return applyParsedJSON(parsed, prefix: "ChatGPT", current: current)
        }
        return nil
    }

    private func clampEdit(_ value: Double, min minVal: Double = -100, max maxVal: Double = 100) -> Double {
        Swift.max(minVal, Swift.min(maxVal, value))
    }

    func applyParsedJSON(_ json: [String: Any], prefix: String, current: AIStudioEditState) -> (AIStudioEditState, String) {
        var next = current
        if let v = (json["exposure"] as? NSNumber)?.doubleValue { next.exposure = clampEdit(v) }
        if let v = (json["contrast"] as? NSNumber)?.doubleValue { next.contrast = clampEdit(v) }
        if let v = (json["shadows"] as? NSNumber)?.doubleValue { next.shadows = clampEdit(v) }
        if let v = (json["highlights"] as? NSNumber)?.doubleValue { next.highlights = clampEdit(v) }
        if let v = (json["warmth"] as? NSNumber)?.doubleValue { next.warmth = clampEdit(v) }
        if let v = (json["saturation"] as? NSNumber)?.doubleValue { next.saturation = clampEdit(v) }
        if let v = (json["sharpness"] as? NSNumber)?.doubleValue { next.sharpness = clampEdit(v) }
        if let v = (json["skinSmooth"] as? NSNumber)?.doubleValue { next.skinSmooth = clampEdit(v, min: 0, max: 100) }
        if let v = json["relightEnabled"] as? Bool { next.relightEnabled = v }
        let summary = (json["summary"] as? String) ?? "Đã tối ưu ảnh"
        return (next, "\(prefix): \(summary)")
    }

    func parseLocalVietnameseCommand(_ prompt: String, current: AIStudioEditState) -> (AIStudioEditState, String) {
        let low = prompt.lowercased()
        var next = current
        var notes: [String] = []

        if low.contains("chứng minh") || low.contains("ảnh thẻ") || low.contains("cccd") || low.contains("hộ chiếu") {
            next.exposure = 16; next.shadows = 32; next.highlights = -14
            next.skinSmooth = 28; next.sharpness = 22; next.relightEnabled = true
            notes.append("Chuẩn ánh sáng ảnh thẻ")
        }
        if low.contains("streetlife") || low.contains("đường phố") || low.contains("chrome") {
            if let p = FilmProfile.catalog.first(where: { $0.id == "fuji-classic-chrome" }) { next.profile = p }
            next.contrast = 20; next.grain = 22
            notes.append("Streetlife Classic Chrome")
        }
        if low.contains("ricoh") || low.contains("gr positive") {
            if let p = FilmProfile.catalog.first(where: { $0.id == "ricoh-gr-positive" }) { next.profile = p }
            next.contrast = 26; next.sharpness = 24
            notes.append("Ricoh GR Positive")
        }
        if low.contains("phong cảnh") || low.contains("velvia") {
            if let p = FilmProfile.catalog.first(where: { $0.id == "fuji-velvia" }) { next.profile = p }
            next.highlights = -24; next.shadows = 22; next.saturation = 20
            notes.append("Phong cảnh HDR rực rỡ")
        }
        if low.contains("ấm") || low.contains("hoàng hôn") || low.contains("bình minh") || low.contains("portra") {
            if low.contains("portra"), let p = FilmProfile.catalog.first(where: { $0.id == "kodak-portra-400" }) {
                next.profile = p
            }
            next.warmth = min(100, current.warmth + 36)
            next.relightEnabled = true
            notes.append("Tông ấm hoàng hôn")
        }
        if low.contains("chân dung") || low.contains("mịn da") || low.contains("canon") || low.contains("hồng hào") {
            if let p = FilmProfile.catalog.first(where: { $0.id == "canon-portrait" }) { next.profile = p }
            next.skinSmooth = 45; next.eyeBrighten = 30
            notes.append("Làm đẹp da chân dung")
        }
        if low.contains("đen trắng") || low.contains("acros") {
            if let p = FilmProfile.catalog.first(where: { $0.id == "fuji-acros" }) { next.profile = p }
            notes.append("Đen trắng ACROS")
        }
        if low.contains("đêm") || low.contains("thiếu sáng") || low.contains("ngược sáng") || low.contains("khử nhiễu") {
            next.shadows = min(100, max(next.shadows, 38))
            next.highlights = min(next.highlights, -26)
            next.exposure = min(100, next.exposure + 14)
            next.relightEnabled = true
            notes.append("Cứu sáng & cân bằng vùng tối")
        }
        if low.contains("đồ ăn") || low.contains("cà phê") || low.contains("món ăn") {
            next.warmth = min(100, next.warmth + 22)
            next.saturation = min(100, next.saturation + 18)
            next.sharpness = min(100, next.sharpness + 24)
            notes.append("Tăng sắc ấm & độ nét món ăn")
        }
        if notes.isEmpty {
            next.exposure = clampEdit(next.exposure + 12)
            next.contrast = clampEdit(next.contrast + 12)
            notes.append("AI Cục bộ đã tự động cân bằng")
        }
        return (next, "AI Cục bộ: \(notes.joined(separator: " • "))")
    }
}
