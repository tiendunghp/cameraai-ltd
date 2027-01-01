import Foundation
import UIKit
import CoreImage
import CoreImage.CIFilterBuiltins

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

    /// Render hậu kỳ trên GPU bằng CoreImage
    func renderPreview(source: UIImage, state: AIStudioEditState) -> UIImage {
        guard var ciImage = CIImage(image: source) else { return source }

        let colorControls = CIFilter.colorControls()
        colorControls.inputImage = ciImage
        colorControls.brightness = Float((state.exposure / 100.0) * 0.28 + Double(state.profile.exposure) * 0.25)
        colorControls.contrast = Float(1.0 + (state.contrast / 100.0) * 0.45 + Double(state.profile.contrast) * 0.45)
        colorControls.saturation = state.profile.monochrome
            ? 0
            : Float(max(0, 1.0 + (state.saturation / 100.0) * 0.65 + Double(state.profile.saturation) * 0.55))
        if let out = colorControls.outputImage { ciImage = out }

        let tempFilter = CIFilter.temperatureAndTint()
        tempFilter.inputImage = ciImage
        let kelvin = 6500.0 + state.warmth * 24.0 + Double(state.profile.temperature) * 1400.0
        tempFilter.neutral = CIVector(x: CGFloat(kelvin), y: CGFloat(state.profile.tint * 30))
        tempFilter.targetNeutral = CIVector(x: 6500, y: 0)
        if let out = tempFilter.outputImage { ciImage = out }

        let hs = CIFilter.highlightShadowAdjust()
        hs.inputImage = ciImage
        hs.highlightAmount = Float(max(0, min(1, 1.0 - (state.highlights / 100.0) * 0.45)))
        hs.shadowAmount = Float(max(-1, min(1, (state.shadows / 100.0) * 0.6 + Double(state.profile.shadows) * 0.5)))
        if let out = hs.outputImage { ciImage = out }

        if state.relightEnabled {
            let extent = ciImage.extent
            let spot = CIFilter.radialGradient()
            spot.center = CGPoint(x: extent.width * state.relightX, y: extent.height * (1.0 - state.relightY))
            spot.radius0 = Float(min(extent.width, extent.height) * 0.08)
            spot.radius1 = Float(max(extent.width, extent.height) * 0.72)
            spot.color0 = CIColor(red: 1.0, green: 0.94, blue: 0.84, alpha: CGFloat(state.relightIntensity * 0.42))
            spot.color1 = CIColor(red: 0, green: 0, blue: 0, alpha: 0)
            if let grad = spot.outputImage?.cropped(to: extent) {
                let blend = CIFilter.softLightBlendMode()
                blend.inputImage = grad
                blend.backgroundImage = ciImage
                if let out = blend.outputImage { ciImage = out }
            }
        }

        let netSharp = state.sharpness - state.skinSmooth * 0.45 - state.blemishClean * 0.2
        if abs(netSharp) > 4 {
            let sharp = CIFilter.sharpenLuminance()
            sharp.inputImage = ciImage
            sharp.sharpness = Float(netSharp / 100.0)
            if let out = sharp.outputImage { ciImage = out }
        }

        guard let cg = ciContext.createCGImage(ciImage, from: ciImage.extent) else { return source }
        return UIImage(cgImage: cg, scale: source.scale, orientation: source.imageOrientation)
    }

    func autoEnhance(image: UIImage) -> UIImage {
        guard var ciImage = CIImage(image: image) else { return image }
        for filter in ciImage.autoAdjustmentFilters() {
            filter.setValue(ciImage, forKey: kCIInputImageKey)
            if let out = filter.outputImage { ciImage = out }
        }
        guard let cg = ciContext.createCGImage(ciImage, from: ciImage.extent) else { return image }
        return UIImage(cgImage: cg, scale: image.scale, orientation: image.imageOrientation)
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
        let b64 = image.jpegData(compressionQuality: 0.65)?.base64EncodedString()

        if provider == .gemini, geminiKey.trimmingCharacters(in: .whitespaces).count > 10 {
            if let res = await callGeminiVision(prompt: prompt, base64Image: b64, apiKey: geminiKey, current: current) {
                return res
            }
        }

        if provider == .openai, openaiKey.trimmingCharacters(in: .whitespaces).count > 10 {
            if let res = await callOpenAIVision(prompt: prompt, base64Image: b64, apiKey: openaiKey, current: current) {
                return res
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
        guard let url = URL(string: "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=\(apiKey)") else {
            return nil
        }
        var parts: [[String: Any]] = [
            ["text": "Trả về DUY NHẤT JSON: {\"summary\":\"tóm tắt tiếng Việt\",\"exposure\":0,\"contrast\":0,\"shadows\":0,\"highlights\":0,\"warmth\":0,\"saturation\":0,\"skinSmooth\":0,\"relightEnabled\":false}. Yêu cầu sửa ảnh: \(prompt)"]
        ]
        if let base64Image {
            parts.append(["inline_data": ["mime_type": "image/jpeg", "data": base64Image]])
        }
        let body: [String: Any] = [
            "contents": [["parts": parts]],
            "generationConfig": ["responseMimeType": "application/json"]
        ]
        var req = URLRequest(url: url)
        req.httpMethod = "POST"
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.httpBody = try? JSONSerialization.data(withJSONObject: body)

        guard let (data, _) = try? await URLSession.shared.data(for: req),
              let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              let candidates = json["candidates"] as? [[String: Any]],
              let content = candidates.first?["content"] as? [String: Any],
              let outParts = content["parts"] as? [[String: Any]],
              let text = outParts.first?["text"] as? String,
              let parsedData = text.data(using: .utf8),
              let parsed = try? JSONSerialization.jsonObject(with: parsedData) as? [String: Any] else {
            return nil
        }
        return applyParsedJSON(parsed, prefix: "Gemini AI", current: current)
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
        let body: [String: Any] = [
            "model": "gpt-4o-mini",
            "response_format": ["type": "json_object"],
            "messages": [
                ["role": "system", "content": "Trả về DUY NHẤT JSON: {\"summary\":\"tóm tắt tiếng Việt\",\"exposure\":0,\"contrast\":0,\"shadows\":0,\"highlights\":0,\"warmth\":0,\"saturation\":0,\"skinSmooth\":0,\"relightEnabled\":false}"],
                ["role": "user", "content": userContent]
            ]
        ]
        var req = URLRequest(url: url)
        req.httpMethod = "POST"
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.setValue("Bearer \(apiKey)", forHTTPHeaderField: "Authorization")
        req.httpBody = try? JSONSerialization.data(withJSONObject: body)

        guard let (data, _) = try? await URLSession.shared.data(for: req),
              let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              let choices = json["choices"] as? [[String: Any]],
              let msg = choices.first?["message"] as? [String: Any],
              let text = msg["content"] as? String,
              let parsedData = text.data(using: .utf8),
              let parsed = try? JSONSerialization.jsonObject(with: parsedData) as? [String: Any] else {
            return nil
        }
        return applyParsedJSON(parsed, prefix: "ChatGPT", current: current)
    }

    private func applyParsedJSON(_ json: [String: Any], prefix: String, current: AIStudioEditState) -> (AIStudioEditState, String) {
        var next = current
        if let v = json["exposure"] as? Double { next.exposure = v }
        if let v = json["contrast"] as? Double { next.contrast = v }
        if let v = json["shadows"] as? Double { next.shadows = v }
        if let v = json["highlights"] as? Double { next.highlights = v }
        if let v = json["warmth"] as? Double { next.warmth = v }
        if let v = json["saturation"] as? Double { next.saturation = v }
        if let v = json["skinSmooth"] as? Double { next.skinSmooth = v }
        if let v = json["relightEnabled"] as? Bool { next.relightEnabled = v }
        let summary = (json["summary"] as? String) ?? "Đã tối ưu ảnh"
        return (next, "\(prefix): \(summary)")
    }

    func parseLocalVietnameseCommand(_ prompt: String, current: AIStudioEditState) -> (AIStudioEditState, String) {
        let low = prompt.lowercased()
        var next = current
        var notes: [String] = []

        if low.contains("chứng minh") || low.contains("ảnh thẻ") || low.contains("cccd") {
            next.exposure = 16; next.shadows = 32; next.highlights = -14
            next.skinSmooth = 28; next.sharpness = 22; next.relightEnabled = true
            notes.append("Chuẩn ánh sáng ảnh thẻ")
        }
        if low.contains("streetlife") || low.contains("đường phố") || low.contains("chrome") {
            if let p = FilmProfile.catalog.first(where: { $0.id == "fuji-classic-chrome" }) { next.profile = p }
            next.contrast = 20; next.grain = 22
            notes.append("Streetlife Classic Chrome")
        }
        if low.contains("phong cảnh") || low.contains("velvia") {
            if let p = FilmProfile.catalog.first(where: { $0.id == "fuji-velvia" }) { next.profile = p }
            next.highlights = -24; next.shadows = 22; next.saturation = 20
            notes.append("Phong cảnh HDR rực rỡ")
        }
        if low.contains("ấm") || low.contains("hoàng hôn") {
            next.warmth = min(100, current.warmth + 36)
            next.relightEnabled = true
            notes.append("Tông ấm hoàng hôn")
        }
        if low.contains("chân dung") || low.contains("mịn da") || low.contains("canon") {
            if let p = FilmProfile.catalog.first(where: { $0.id == "canon-portrait" }) { next.profile = p }
            next.skinSmooth = 45; next.eyeBrighten = 30
            notes.append("Làm đẹp da chân dung")
        }
        if low.contains("đen trắng") || low.contains("acros") {
            if let p = FilmProfile.catalog.first(where: { $0.id == "fuji-acros" }) { next.profile = p }
            notes.append("Đen trắng ACROS")
        }
        if notes.isEmpty {
            next.exposure += 12; next.contrast += 12
            notes.append("AI Cục bộ đã tự động cân bằng")
        }
        return (next, "AI Cục bộ: \(notes.joined(separator: " • "))")
    }
}
