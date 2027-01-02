import XCTest
import UIKit
import CoreLocation
@testable import CameraAiLTD

final class CameraAiLTDTests: XCTestCase {

    private func makeTestImage(width: Int = 320, height: Int = 240, color: UIColor = .systemTeal) -> UIImage {
        let format = UIGraphicsImageRendererFormat()
        format.scale = 1.0
        format.opaque = true
        let renderer = UIGraphicsImageRenderer(size: CGSize(width: width, height: height), format: format)
        return renderer.image { ctx in
            color.setFill()
            ctx.fill(CGRect(x: 0, y: 0, width: width, height: height))
            UIColor.systemOrange.setFill()
            ctx.fill(CGRect(x: width / 4, y: height / 4, width: width / 2, height: height / 2))
        }
    }

    func testFilmProfileCatalogCoversAllBrandsAndUniformStride() {
        XCTAssertGreaterThanOrEqual(FilmProfile.catalog.count, 18)
        for brand in CameraBrand.allCases {
            let matching = FilmProfile.catalog.filter { $0.brand == brand }
            XCTAssertFalse(matching.isEmpty, "Missing profiles for brand \(brand.rawValue)")
        }

        // Exact 144-byte GPU uniform stride shared with Shaders.metal ColorGradeUniforms
        XCTAssertEqual(MemoryLayout<ColorGradeUniforms>.stride, 144)

        let uniforms = FilmProfile.catalog[1].makeUniforms(
            evOffset: 0.5,
            wbKelvin: 6200,
            intensity: 0.85,
            focusPeaking: true,
            naturalLook: true,
            uvScale: SIMD2<Float>(0.75, 1.0)
        )
        XCTAssertEqual(uniforms.intensity, 0.85, accuracy: 0.001)
        XCTAssertEqual(uniforms.focusPeaking, 1.0, accuracy: 0.001)
        XCTAssertEqual(uniforms.uvScale.x, 0.75, accuracy: 0.001)
    }

    func testImageCropAndResizeHelpers() {
        let wide = makeTestImage(width: 400, height: 400)
        let cropped34 = wide.cropped(to: .fourThree)
        XCTAssertEqual(Int(cropped34.size.width), 300)
        XCTAssertEqual(Int(cropped34.size.height), 400)

        let cropped916 = wide.cropped(to: .sixteenNine)
        XCTAssertEqual(Int(cropped916.size.width), 225)
        XCTAssertEqual(Int(cropped916.size.height), 400)

        let cropped11 = wide.cropped(to: .square)
        XCTAssertEqual(Int(cropped11.size.width), 400)
        XCTAssertEqual(Int(cropped11.size.height), 400)

        let resized = wide.resized(maxDimension: 200)
        XCTAssertEqual(Int(resized.size.width), 200)
        XCTAssertEqual(Int(resized.size.height), 200)
    }

    func testLocalVietnameseAIRetouchCommands() {
        let engine = AIStudioEngine.shared
        let base = AIStudioEditState()

        let (cccdState, cccdMsg) = engine.parseLocalVietnameseCommand("Chỉnh ảnh chứng minh CCCD sáng đều", current: base)
        XCTAssertTrue(cccdState.relightEnabled)
        XCTAssertGreaterThan(cccdState.exposure, 0)
        XCTAssertTrue(cccdMsg.contains("ảnh thẻ"))

        let (streetState, _) = engine.parseLocalVietnameseCommand("Ảnh Streetlife Classic Chrome", current: base)
        XCTAssertEqual(streetState.profile.id, "fuji-classic-chrome")

        let (acrosState, _) = engine.parseLocalVietnameseCommand("Chuyển sang đen trắng ACROS", current: base)
        XCTAssertEqual(acrosState.profile.id, "fuji-acros")
        XCTAssertTrue(acrosState.profile.monochrome)

        let (portraitState, _) = engine.parseLocalVietnameseCommand("Làm mịn da chân dung hồng hào Canon", current: base)
        XCTAssertEqual(portraitState.profile.id, "canon-portrait")
        XCTAssertGreaterThan(portraitState.skinSmooth, 0)

        let (sunsetState, _) = engine.parseLocalVietnameseCommand("Nắng chiều hoàng hôn Portra 400", current: base)
        XCTAssertEqual(sunsetState.profile.id, "kodak-portra-400")
        XCTAssertGreaterThan(sunsetState.warmth, 0)
    }

    func testApplyParsedJSONHandlesIntDoubleAndClamping() {
        let engine = AIStudioEngine.shared
        let json: [String: Any] = [
            "summary": "Cân sáng đẹp",
            "exposure": 250,       // Int exceeding max -> should clamp to 100
            "contrast": -150.5,    // Double below min -> should clamp to -100
            "skinSmooth": -20,     // Should clamp to 0
            "relightEnabled": true
        ]
        let (state, msg) = engine.applyParsedJSON(json, prefix: "Gemini AI", current: AIStudioEditState())
        XCTAssertEqual(state.exposure, 100, accuracy: 0.001)
        XCTAssertEqual(state.contrast, -100, accuracy: 0.001)
        XCTAssertEqual(state.skinSmooth, 0, accuracy: 0.001)
        XCTAssertTrue(state.relightEnabled)
        XCTAssertEqual(msg, "Gemini AI: Cân sáng đẹp")
    }

    func testAIStudioCoreImageRenderAndAutoEnhance() {
        let engine = AIStudioEngine.shared
        let src = makeTestImage(width: 240, height: 320)

        var state = AIStudioEditState()
        state.profile = FilmProfile.catalog.first(where: { $0.id == "fuji-acros" }) ?? FilmProfile.catalog[0]
        state.exposure = 15
        state.contrast = 20
        state.warmth = 10
        state.grain = 30
        state.skinSmooth = 25
        state.relightEnabled = true
        state.relightX = 0.4
        state.relightY = 0.35

        let rendered = engine.renderPreview(source: src, state: state)
        XCTAssertEqual(Int(rendered.size.width), 240)
        XCTAssertEqual(Int(rendered.size.height), 320)

        let enhanced = engine.autoEnhance(image: src)
        XCTAssertEqual(Int(enhanced.size.width), 240)
        XCTAssertEqual(Int(enhanced.size.height), 320)
    }

    @MainActor
    func testLocationWatermarkStyles() {
        let mgr = LocationWatermarkManager(startServices: false)
        mgr.coordinate = CLLocationCoordinate2D(latitude: 21.02851, longitude: 105.85417)
        mgr.locationName = "Hoàn Kiếm, Hà Nội"
        XCTAssertTrue(mgr.formattedCoordinates.contains("21.02851°N"))

        let src = makeTestImage(width: 600, height: 800)
        let profile = FilmProfile.catalog[1]

        // Disabled -> exact same dimensions
        var disabledCfg = WatermarkConfig()
        disabledCfg.enabled = false
        let unstamped = mgr.stamp(image: src, profile: profile, lensLabel: "24mm", iso: 100, shutter: "1/125", config: disabledCfg)
        XCTAssertEqual(Int(unstamped.size.height), 800)

        // Minimal HUD & Film Quartz -> same dimensions
        for style in [WatermarkStyle.minimalHUD, WatermarkStyle.filmQuartz] {
            var cfg = WatermarkConfig()
            cfg.style = style
            let out = mgr.stamp(image: src, profile: profile, lensLabel: "24mm", iso: 100, shutter: "1/125", config: cfg)
            XCTAssertEqual(Int(out.size.width), 600)
            XCTAssertEqual(Int(out.size.height), 800)
        }

        // Studio Bar -> extends bottom bar height
        var barCfg = WatermarkConfig()
        barCfg.style = .leicaBar
        let barOut = mgr.stamp(image: src, profile: profile, lensLabel: "24mm", iso: 100, shutter: "1/125", config: barCfg)
        XCTAssertEqual(Int(barOut.size.width), 600)
        XCTAssertGreaterThan(Int(barOut.size.height), 800)
    }

    @MainActor
    func testAppCoordinatorPersistence() {
        let suiteName = "ltd.cameraai.tests.\(UUID().uuidString)"
        let defaults = UserDefaults(suiteName: suiteName)!
        defer { defaults.removePersistentDomain(forName: suiteName) }

        let coord1 = AppCoordinator(defaults: defaults)
        coord1.leftHanded = true
        coord1.aiProvider = .gemini
        coord1.geminiApiKey = "AIzaTestKey12345"
        coord1.watermark.style = .leicaBar

        let coord2 = AppCoordinator(defaults: defaults)
        XCTAssertTrue(coord2.leftHanded)
        XCTAssertEqual(coord2.aiProvider, .gemini)
        XCTAssertEqual(coord2.geminiApiKey, "AIzaTestKey12345")
        XCTAssertEqual(coord2.watermark.style, .leicaBar)
        XCTAssertEqual(WatermarkConfig().customDeviceName, "iPhone 20 Pro Max")
    }

    func testV130AIExpandAddObjectAndLiveEffects() {
        let engine = AIStudioEngine.shared
        let src = makeTestImage(width: 240, height: 320)

        let expanded = engine.expandImageSimilarity(image: src, expandRatio: 0.15)
        XCTAssertGreaterThan(Int(expanded.size.width), 240)
        XCTAssertGreaterThan(Int(expanded.size.height), 320)

        let (withSnow, msg) = engine.addObjectToImage(image: src, command: "thêm tuyết rơi mùa đông")
        XCTAssertEqual(Int(withSnow.size.width), 240)
        XCTAssertTrue(msg.contains("Tuyết"))

        let withEffects = engine.applyLiveCameraEffects(
            image: src,
            season: .winter,
            bokehStyle: .rainbow,
            aperture: 1.4,
            nightography: true,
            blueImage: true
        )
        XCTAssertEqual(Int(withEffects.size.width), 240)
        XCTAssertEqual(Int(withEffects.size.height), 320)

        let (birthdayImg, birthdayMsg) = engine.addObjectToImage(image: src, command: "Make this his birthday party")
        XCTAssertEqual(Int(birthdayImg.size.width), 240)
        XCTAssertTrue(birthdayMsg.contains("Tiệc sinh nhật"))
        XCTAssertTrue(FlagshipAIConfig().vivoBlueImage)

        // Kiểm tra từ khóa kết thúc giọng nói "Hết" & nhận diện lệnh Đổi nền AI
        XCTAssertEqual(BackgroundPresetOption.match(command: "Đổi nền biển hoàng hôn"), .beachSunset)
        XCTAssertEqual(BackgroundPresetOption.match(command: "thay nền phố đêm tokyo"), .tokyoNight)
        XCTAssertEqual(BackgroundPresetOption.match(command: "khôi phục nền gốc"), .none)
    }

    @MainActor
    func testVoiceEndTriggerHetStripping() {
        let res = VoiceToEditManager.stripEndTrigger("Đổi nền biển hoàng hôn hết")
        XCTAssertTrue(res.triggered)
        XCTAssertEqual(res.cleaned, "Đổi nền biển hoàng hôn")
    }
}
