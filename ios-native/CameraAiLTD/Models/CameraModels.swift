import Foundation
import UIKit
import CoreLocation

enum CameraMode: String, CaseIterable, Identifiable {
    case video = "QUAY PHIM"
    case photo = "CHỤP ẢNH"
    case proRaw = "ẢNH RAW"
    case longExp = "PHƠI SÁNG"
    case aiStudio = "STUDIO AI"

    var id: String { rawValue }
}

enum AspectRatioOption: String, CaseIterable, Identifiable {
    case fourThree = "3:4"
    case sixteenNine = "16:9"
    case square = "1:1"

    var id: String { rawValue }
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

struct WatermarkConfig: Codable {
    var enabled: Bool = true
    var showCoordinates: Bool = true
    var showLocationName: Bool = true
    var showDateTime: Bool = true
    var showProfileBadge: Bool = true
    var style: WatermarkStyle = .minimalHUD
}

struct CapturedPhotoItem: Identifiable {
    let id = UUID()
    var image: UIImage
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

struct AIStudioEditState {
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
    @Published var leftHanded: Bool = false
    @Published var hapticsEnabled: Bool = true
    @Published var aiCompositionEnabled: Bool = true
    @Published var showHistogram: Bool = true
    @Published var audioFocusEnabled: Bool = true
    @Published var watermark: WatermarkConfig = WatermarkConfig()
    @Published var aiProvider: AIProviderChoice = .local
    @Published var geminiApiKey: String = ""
    @Published var openaiApiKey: String = ""
    @Published var enableDirectImageGen: Bool = false
    @Published var capturedItems: [CapturedPhotoItem] = []
    @Published var activeEditingItem: CapturedPhotoItem?
    @Published var showSmartRoll: Bool = false
    @Published var showSettings: Bool = false
}
