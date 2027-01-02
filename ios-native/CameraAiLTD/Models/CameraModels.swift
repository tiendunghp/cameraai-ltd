import Foundation
import UIKit
import CoreLocation

enum CameraMode: String, CaseIterable, Identifiable {
    case video = "Quay phim"
    case photo = "Chụp ảnh"
    case portrait = "Xóa phông"
    case seasons = "4 Mùa AI"
    case aiStudio = "Studio AI"

    var id: String { rawValue }
}

enum CaptureFormatOption: String, CaseIterable, Identifiable {
    case heif = "HEIF 12MP"
    case proRaw = "ProRAW 48MP"
    case rawMultiFrame = "RAW Đa khung AI"
    case longExp = "Phơi sáng dài AI"

    var id: String { rawValue }
}

struct FlagshipAIConfig: Codable, Equatable {
    var vivoBlueImage: Bool = true
    var vivoSports60fps: Bool = false
    var vivoCipaStabilizer: Bool = true
    var xiaomiHyperAI: Bool = true
    var xiaomiMechanicalRing: Bool = false
    var sonyAlphaAssistant: Bool = true
    var sonyRawMultiFrame: Bool = false
    var sonyAutoFraming: Bool = false
    var samsungNightography: Bool = false
    var samsungImageEnhancer: Bool = true
}

enum SeasonEffectOption: String, CaseIterable, Identifiable {
    case none = "Tắt"
    case spring = "🌸 Xuân"
    case summer = "☀️ Hè"
    case autumn = "🍁 Thu"
    case winter = "❄️ Đông"

    var id: String { rawValue }

    var subtitle: String {
        switch self {
        case .none: return "Màu thực tế"
        case .spring: return "Hoa anh đào bám chủ thể & mặt đường"
        case .summer: return "Nắng khối vàng & hoa phượng rơi"
        case .autumn: return "Lá phong 5 thùy bám vai & mặt đường"
        case .winter: return "Tuyết bám đầy chủ thể & phủ mặt đường"
        }
    }
}

enum BackgroundPresetOption: String, CaseIterable, Identifiable {
    case none = "Nền gốc"
    case beachSunset = "Biển hoàng hôn"
    case tokyoNight = "Phố đêm Tokyo"
    case parisEiffel = "Paris lãng mạn"
    case dalatPine = "Rừng thông Đà Lạt"
    case snowAlps = "Núi tuyết trắng"
    case warmCafe = "Quán cà phê ấm"
    case studioWhite = "Studio trắng"
    case studioBlue = "Nền xanh ảnh thẻ"

    var id: String { rawValue }

    static func match(command raw: String) -> BackgroundPresetOption? {
        let low = raw.lowercased()
        if low.contains("tắt nền") || low.contains("nền gốc") || low.contains("bỏ nền") || low.contains("khôi phục nền") || low.contains("reset") {
            return .none
        }
        if low.contains("biển") || low.contains("hoàng hôn") || low.contains("beach") || low.contains("sunset") {
            return .beachSunset
        }
        if low.contains("tokyo") || low.contains("phố đêm") || low.contains("neon") || low.contains("thành phố") || low.contains("nhật") {
            return .tokyoNight
        }
        if low.contains("paris") || low.contains("eiffel") || low.contains("pháp") || low.contains("châu âu") {
            return .parisEiffel
        }
        if low.contains("đà lạt") || low.contains("rừng") || low.contains("thông") || low.contains("cây") || low.contains("núi rừng") || low.contains("thiên nhiên") {
            return .dalatPine
        }
        if low.contains("núi tuyết") || low.contains("tuyết trắng") || low.contains("alps") || low.contains("băng giá") {
            return .snowAlps
        }
        if low.contains("cà phê") || low.contains("cafe") || low.contains("quán") || low.contains("trong nhà") {
            return .warmCafe
        }
        if low.contains("nền trắng") || low.contains("phông trắng") || low.contains("studio trắng") {
            return .studioWhite
        }
        if low.contains("nền xanh") || low.contains("phông xanh") || low.contains("ảnh thẻ") || low.contains("cccd") {
            return .studioBlue
        }
        if low.contains("đổi nền") || low.contains("thay nền") || low.contains("đổi phông") || low.contains("thay phông") || low.contains("background") {
            return .beachSunset
        }
        return nil
    }
}

enum BokehStyleOption: String, CaseIterable, Identifiable {
    case classic = "Cổ điển"
    case rainbow = "Bokeh đa sắc"
    case starburst = "Tia sao 6 cánh"
    case anamorphic = "Tia điện ảnh"

    var id: String { rawValue }
}

enum PoseGuideCategory: String, CaseIterable, Identifiable {
    case standing = "Dáng đứng"
    case sitting = "Dáng ngồi"
    case flowers = "Chụp với hoa"
    case stairs = "Cầu thang"
    case group = "Nhóm tập thể"

    var id: String { rawValue }

    var tip: String {
        switch self {
        case .standing: return "Đứng chéo góc 45°, chân trước duỗi nhẹ, giữ đường mắt ở 1/3 trên."
        case .sitting: return "Ngồi mép ghế thẳng lưng, chân bắt chéo hướng chéo về ống kính."
        case .flowers: return "Đưa hoa sát má hoặc ngang ngực, mặt nghiêng nhẹ đón sáng."
        case .stairs: return "Chân đặt lệch 1–2 bậc tạo độ dốc, tay chạm lan can, chụp góc thấp."
        case .group: return "Xếp hình tam giác cao–thấp xen kẽ, hai bên hơi xoay nhẹ vào giữa."
        }
    }
}

enum AspectRatioOption: String, CaseIterable, Identifiable, Codable {
    case fourThree = "3:4"
    case sixteenNine = "9:16"
    case square = "1:1"

    var id: String { rawValue }

    /// Portrait width / height ratio for viewfinder framing and still cropping
    var portraitRatio: CGFloat {
        switch self {
        case .fourThree: return 3.0 / 4.0
        case .sixteenNine: return 9.0 / 16.0
        case .square: return 1.0
        }
    }
}

enum WatermarkStyle: String, CaseIterable, Identifiable, Codable {
    case minimalHUD = "Khung kính mờ"
    case filmQuartz = "Dấu máy phim"
    case leicaBar = "Viền Studio"

    var id: String { rawValue }
}

enum AIProviderChoice: String, CaseIterable, Identifiable, Codable {
    case local = "AI Cục bộ"
    case gemini = "Google Gemini"
    case openai = "ChatGPT"

    var id: String { rawValue }
}

enum PromptCategory: String, CaseIterable, Identifiable {
    case idPhoto = "🪪 Ảnh chứng minh"
    case portrait = "👤 Ảnh chân dung"
    case landscape = "🏔️ Ảnh phong cảnh"
    case streetlife = "🏙️ Ảnh Streetlife"
    case food = "☕ Đồ ăn & Cà phê"
    case night = "🌙 Chụp đêm"

    var id: String { rawValue }
}

struct AIRetouchPromptPreset: Identifiable {
    let id: String
    let category: PromptCategory
    let title: String
    let subtitle: String
    let prompt: String
}

struct WatermarkConfig: Codable, Equatable {
    var enabled: Bool = true
    var showDeviceName: Bool = true
    var customDeviceName: String = "iPhone 20 Pro Max"
    var showCoordinates: Bool = true
    var showLocationName: Bool = true
    var showDateTime: Bool = true
    var showProfileBadge: Bool = true
    var style: WatermarkStyle = .minimalHUD
    var useCustomStamp: Bool = false
    var customLocationName: String = ""
    var customLatitude: String = ""
    var customLongitude: String = ""
    var customDate: Date = Date()
    var showProjectName: Bool = false
    var projectName: String = ""
    var showNote: Bool = false
    var customNote: String = ""

    init() {}

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        enabled = try c.decodeIfPresent(Bool.self, forKey: .enabled) ?? true
        showDeviceName = try c.decodeIfPresent(Bool.self, forKey: .showDeviceName) ?? true
        customDeviceName = try c.decodeIfPresent(String.self, forKey: .customDeviceName) ?? "iPhone 20 Pro Max"
        showCoordinates = try c.decodeIfPresent(Bool.self, forKey: .showCoordinates) ?? true
        showLocationName = try c.decodeIfPresent(Bool.self, forKey: .showLocationName) ?? true
        showDateTime = try c.decodeIfPresent(Bool.self, forKey: .showDateTime) ?? true
        showProfileBadge = try c.decodeIfPresent(Bool.self, forKey: .showProfileBadge) ?? true
        style = try c.decodeIfPresent(WatermarkStyle.self, forKey: .style) ?? .minimalHUD
        useCustomStamp = try c.decodeIfPresent(Bool.self, forKey: .useCustomStamp) ?? false
        customLocationName = try c.decodeIfPresent(String.self, forKey: .customLocationName) ?? ""
        customLatitude = try c.decodeIfPresent(String.self, forKey: .customLatitude) ?? ""
        customLongitude = try c.decodeIfPresent(String.self, forKey: .customLongitude) ?? ""
        customDate = try c.decodeIfPresent(Date.self, forKey: .customDate) ?? Date()
        showProjectName = try c.decodeIfPresent(Bool.self, forKey: .showProjectName) ?? false
        projectName = try c.decodeIfPresent(String.self, forKey: .projectName) ?? ""
        showNote = try c.decodeIfPresent(Bool.self, forKey: .showNote) ?? false
        customNote = try c.decodeIfPresent(String.self, forKey: .customNote) ?? ""
    }
}

struct CapturedPhotoItem: Identifiable {
    let id = UUID()
    /// Displayed/exported image (graded + optional watermark)
    var image: UIImage
    /// Clean un-watermarked original photo (upright orientation) for non-destructive re-editing & Before/After compare
    let originalImage: UIImage
    let createdAt: Date
    let profile: FilmProfile
    let lensLabel: String
    let iso: Int
    let shutterLabel: String
    let coordinate: CLLocationCoordinate2D?
    let locationName: String
    var aiTags: [String]
    var isBestShot: Bool
}

struct AIStudioEditState: Equatable {
    var exposure: Double = 0
    var contrast: Double = 0
    var highlights: Double = 0
    var shadows: Double = 0
    var warmth: Double = 0
    var saturation: Double = 0
    var sharpness: Double = 0
    var grain: Double = 0
    var skinSmooth: Double = 0
    var blemishClean: Double = 0
    var eyeBrighten: Double = 0
    var relightEnabled: Bool = false
    var relightX: Double = 0.35
    var relightY: Double = 0.3
    var relightIntensity: Double = 0.65
    var profile: FilmProfile = FilmProfile.catalog[1]
    var profileIntensity: Double = 1.0
}

@MainActor
final class AppCoordinator: ObservableObject {
    private enum StorageKey {
        static let leftHanded = "cameraai.leftHanded"
        static let hapticsEnabled = "cameraai.hapticsEnabled"
        static let aiCompositionEnabled = "cameraai.aiCompositionEnabled"
        static let showHistogram = "cameraai.showHistogram"
        static let audioFocusEnabled = "cameraai.audioFocusEnabled"
        static let watermark = "cameraai.watermark"
        static let aiProvider = "cameraai.aiProvider"
        static let geminiApiKey = "cameraai.geminiApiKey"
        static let openaiApiKey = "cameraai.openaiApiKey"
        static let enableDirectImageGen = "cameraai.enableDirectImageGen"
    }

    private let defaults: UserDefaults

    @Published var leftHanded: Bool {
        didSet { defaults.set(leftHanded, forKey: StorageKey.leftHanded) }
    }
    @Published var hapticsEnabled: Bool {
        didSet { defaults.set(hapticsEnabled, forKey: StorageKey.hapticsEnabled) }
    }
    @Published var aiCompositionEnabled: Bool {
        didSet { defaults.set(aiCompositionEnabled, forKey: StorageKey.aiCompositionEnabled) }
    }
    @Published var showHistogram: Bool {
        didSet { defaults.set(showHistogram, forKey: StorageKey.showHistogram) }
    }
    @Published var audioFocusEnabled: Bool {
        didSet { defaults.set(audioFocusEnabled, forKey: StorageKey.audioFocusEnabled) }
    }
    @Published var watermark: WatermarkConfig {
        didSet {
            if let data = try? JSONEncoder().encode(watermark) {
                defaults.set(data, forKey: StorageKey.watermark)
            }
        }
    }
    @Published var aiProvider: AIProviderChoice {
        didSet { defaults.set(aiProvider.rawValue, forKey: StorageKey.aiProvider) }
    }
    @Published var geminiApiKey: String {
        didSet { defaults.set(geminiApiKey, forKey: StorageKey.geminiApiKey) }
    }
    @Published var openaiApiKey: String {
        didSet { defaults.set(openaiApiKey, forKey: StorageKey.openaiApiKey) }
    }
    @Published var enableDirectImageGen: Bool {
        didSet { defaults.set(enableDirectImageGen, forKey: StorageKey.enableDirectImageGen) }
    }

    @Published var capturedItems: [CapturedPhotoItem] = []
    @Published var activeEditingItem: CapturedPhotoItem?
    @Published var showSmartRoll: Bool = false
    @Published var showSettings: Bool = false

    init(defaults: UserDefaults = .standard) {
        self.defaults = defaults
        self.leftHanded = defaults.object(forKey: StorageKey.leftHanded) as? Bool ?? false
        self.hapticsEnabled = defaults.object(forKey: StorageKey.hapticsEnabled) as? Bool ?? true
        self.aiCompositionEnabled = defaults.object(forKey: StorageKey.aiCompositionEnabled) as? Bool ?? true
        self.showHistogram = defaults.object(forKey: StorageKey.showHistogram) as? Bool ?? true
        self.audioFocusEnabled = defaults.object(forKey: StorageKey.audioFocusEnabled) as? Bool ?? true

        if let data = defaults.data(forKey: StorageKey.watermark),
           let decoded = try? JSONDecoder().decode(WatermarkConfig.self, from: data) {
            self.watermark = decoded
        } else {
            self.watermark = WatermarkConfig()
        }

        if let raw = defaults.string(forKey: StorageKey.aiProvider),
           let provider = AIProviderChoice(rawValue: raw) {
            self.aiProvider = provider
        } else {
            self.aiProvider = .local
        }

        self.geminiApiKey = defaults.string(forKey: StorageKey.geminiApiKey) ?? ""
        self.openaiApiKey = defaults.string(forKey: StorageKey.openaiApiKey) ?? ""
        self.enableDirectImageGen = defaults.object(forKey: StorageKey.enableDirectImageGen) as? Bool ?? false
    }
}

extension UIImage {
    /// Redraws the image into `.up` orientation so CoreImage, Metal, and CoreGraphics coordinates always match.
    func normalizedUp() -> UIImage {
        guard imageOrientation != .up else { return self }
        let format = UIGraphicsImageRendererFormat()
        format.scale = 1.0
        format.opaque = true
        let pixelSize = CGSize(width: size.width * scale, height: size.height * scale)
        let renderer = UIGraphicsImageRenderer(size: pixelSize, format: format)
        return renderer.image { _ in
            draw(in: CGRect(origin: .zero, size: pixelSize))
        }
    }

    /// Center-crops an upright image to match the requested portrait aspect ratio.
    func cropped(to aspectRatio: AspectRatioOption) -> UIImage {
        let up = normalizedUp()
        guard let cg = up.cgImage else { return up }
        let width = CGFloat(cg.width)
        let height = CGFloat(cg.height)
        guard width > 0, height > 0 else { return up }

        let targetRatio = aspectRatio.portraitRatio
        let currentRatio = width / height
        if abs(currentRatio - targetRatio) < 0.01 { return up }

        let cropRect: CGRect
        if currentRatio > targetRatio {
            let newW = floor(height * targetRatio)
            cropRect = CGRect(x: floor((width - newW) / 2.0), y: 0, width: newW, height: height)
        } else {
            let newH = floor(width / targetRatio)
            cropRect = CGRect(x: 0, y: floor((height - newH) / 2.0), width: width, height: newH)
        }

        guard let croppedCG = cg.cropping(to: cropRect) else { return up }
        return UIImage(cgImage: croppedCG, scale: 1.0, orientation: .up)
    }

    /// Downscales an image while preserving aspect ratio for smooth interactive AI Studio previewing.
    func resized(maxDimension: CGFloat) -> UIImage {
        let up = normalizedUp()
        let pixelW = up.size.width * up.scale
        let pixelH = up.size.height * up.scale
        let longest = max(pixelW, pixelH)
        guard longest > maxDimension, longest > 0 else { return up }

        let ratio = maxDimension / longest
        let targetSize = CGSize(width: floor(pixelW * ratio), height: floor(pixelH * ratio))
        let format = UIGraphicsImageRendererFormat()
        format.scale = 1.0
        format.opaque = true
        let renderer = UIGraphicsImageRenderer(size: targetSize, format: format)
        return renderer.image { _ in
            up.draw(in: CGRect(origin: .zero, size: targetSize))
        }
    }
}
