import Foundation
import simd

enum CameraBrand: String, CaseIterable, Identifiable, Codable {
    case natural = "Tự nhiên"
    case fujifilm = "Fuji"
    case leica = "Leica"
    case street = "Street"
    case canon = "Canon"
    case sony = "Sony"
    case nikon = "Nikon"

    var id: String { rawValue }
}

/// GPU-aligned uniform struct matching Shaders.metal `ColorGradeUniforms` (144 bytes, zero implicit padding)
struct ColorGradeUniforms {
    var exposure: Float
    var contrast: Float
    var saturation: Float
    var vibrance: Float
    var temperature: Float
    var tint: Float
    var highlights: Float
    var shadows: Float
    var fade: Float
    var vignette: Float
    var grain: Float
    var sharpness: Float
    var monochrome: Float
    var intensity: Float
    var focusPeaking: Float
    var time: Float
    var shadowTint: SIMD4<Float>
    var highlightTint: SIMD4<Float>
    var channelGain: SIMD4<Float>
    /// x = enabled (0/1), y = intensity, z = warmth, w = reserved
    var relightParams: SIMD4<Float>
    var relightPos: SIMD2<Float>
    /// Aspect-fill UV crop scale computed per drawable size
    var uvScale: SIMD2<Float>
}

struct FilmProfile: Identifiable, Hashable {
    let id: String
    let name: String
    let shortName: String
    let brand: CameraBrand
    let subtitle: String
    let exposure: Float
    let contrast: Float
    let saturation: Float
    let vibrance: Float
    let temperature: Float
    let tint: Float
    let highlights: Float
    let shadows: Float
    let fade: Float
    let vignette: Float
    let grain: Float
    let sharpness: Float
    let monochrome: Bool
    let shadowTint: SIMD3<Float>
    let highlightTint: SIMD3<Float>
    let channelGain: SIMD3<Float>

    func makeUniforms(
        evOffset: Float = 0,
        wbKelvin: Float = 5500,
        intensity: Float = 1.0,
        focusPeaking: Bool = false,
        naturalLook: Bool = true,
        time: Float = 0,
        relightEnabled: Bool = false,
        relightPos: SIMD2<Float> = SIMD2<Float>(0.35, 0.3),
        relightIntensity: Float = 0.6,
        relightWarmth: Float = 0.3,
        uvScale: SIMD2<Float> = SIMD2<Float>(1.0, 1.0)
    ) -> ColorGradeUniforms {
        let wbOffset = (wbKelvin - 5500.0) / 2800.0
        return ColorGradeUniforms(
            exposure: exposure + evOffset * 0.45,
            contrast: contrast,
            saturation: saturation,
            vibrance: vibrance,
            temperature: temperature + wbOffset,
            tint: tint,
            highlights: highlights,
            shadows: shadows,
            fade: fade,
            vignette: vignette,
            grain: grain,
            sharpness: naturalLook ? min(sharpness, -0.05) : sharpness,
            monochrome: monochrome ? 1.0 : 0.0,
            intensity: intensity,
            focusPeaking: focusPeaking ? 1.0 : 0.0,
            time: time,
            shadowTint: SIMD4<Float>(shadowTint, 0),
            highlightTint: SIMD4<Float>(highlightTint, 0),
            channelGain: SIMD4<Float>(channelGain, 1),
            relightParams: SIMD4<Float>(relightEnabled ? 1.0 : 0.0, relightIntensity, relightWarmth, 0),
            relightPos: relightPos,
            uvScale: uvScale
        )
    }

    static let catalog: [FilmProfile] = [
        // NATURAL
        FilmProfile(id: "natural-zero", name: "Natural Look", shortName: "Natural", brand: .natural,
                    subtitle: "Zero-Processing • Tắt Smart HDR gắt",
                    exposure: 0, contrast: -0.04, saturation: -0.04, vibrance: 0.04,
                    temperature: 0.03, tint: 0, highlights: -0.12, shadows: 0.08,
                    fade: 0.02, vignette: 0.06, grain: 0.05, sharpness: -0.12, monochrome: false,
                    shadowTint: [0, 0, 0.01], highlightTint: [0.02, 0.01, 0], channelGain: [1, 1, 1]),
        // FUJIFILM
        FilmProfile(id: "fuji-classic-chrome", name: "Classic Chrome", shortName: "C.Chrome", brand: .fujifilm,
                    subtitle: "Tông phóng sự trầm, bầu trời xanh cyan",
                    exposure: -0.02, contrast: 0.16, saturation: -0.22, vibrance: 0.05,
                    temperature: 0.1, tint: -0.06, highlights: -0.18, shadows: -0.12,
                    fade: 0.06, vignette: 0.18, grain: 0.14, sharpness: 0.04, monochrome: false,
                    shadowTint: [-0.03, 0.04, 0.06], highlightTint: [0.07, 0.04, -0.02], channelGain: [1.01, 1.02, 0.96]),
        FilmProfile(id: "fuji-provia", name: "PROVIA / Std", shortName: "PROVIA", brand: .fujifilm,
                    subtitle: "Màu chuẩn Fujifilm trong trẻo",
                    exposure: 0.02, contrast: 0.08, saturation: 0.1, vibrance: 0.12,
                    temperature: 0.02, tint: -0.02, highlights: -0.06, shadows: 0.04,
                    fade: 0.01, vignette: 0.08, grain: 0.06, sharpness: 0.1, monochrome: false,
                    shadowTint: [0, 0.02, 0.03], highlightTint: [0.02, 0.02, 0], channelGain: [1.0, 1.03, 1.01]),
        FilmProfile(id: "fuji-velvia", name: "Velvia / Vivid", shortName: "Velvia", brand: .fujifilm,
                    subtitle: "Phong cảnh rực rỡ, xanh lục & tím sâu",
                    exposure: 0, contrast: 0.24, saturation: 0.36, vibrance: 0.26,
                    temperature: 0.04, tint: 0.08, highlights: 0.06, shadows: -0.14,
                    fade: 0, vignette: 0.16, grain: 0.08, sharpness: 0.18, monochrome: false,
                    shadowTint: [0.02, -0.01, 0.06], highlightTint: [0.05, 0.01, 0.03], channelGain: [1.04, 1.05, 1.04]),
        FilmProfile(id: "fuji-classic-neg", name: "Classic Neg", shortName: "C.Neg", brand: .fujifilm,
                    subtitle: "Tương phản cao Superia, shadow xanh ngọc",
                    exposure: 0.01, contrast: 0.28, saturation: -0.06, vibrance: 0.12,
                    temperature: 0.14, tint: -0.1, highlights: -0.1, shadows: -0.16,
                    fade: 0.08, vignette: 0.22, grain: 0.18, sharpness: 0.06, monochrome: false,
                    shadowTint: [-0.04, 0.07, 0.06], highlightTint: [0.1, 0.05, -0.04], channelGain: [1.05, 1.01, 0.92]),
        FilmProfile(id: "fuji-eterna", name: "ETERNA Cinema", shortName: "ETERNA", brand: .fujifilm,
                    subtitle: "Điện ảnh dịu mắt cho ảnh & video",
                    exposure: 0.03, contrast: -0.16, saturation: -0.26, vibrance: 0.04,
                    temperature: -0.04, tint: -0.06, highlights: -0.24, shadows: 0.2,
                    fade: 0.1, vignette: 0.14, grain: 0.1, sharpness: -0.08, monochrome: false,
                    shadowTint: [-0.02, 0.04, 0.06], highlightTint: [0.03, 0.03, 0.01], channelGain: [0.97, 1.02, 1.01]),
        FilmProfile(id: "fuji-acros", name: "ACROS +R", shortName: "ACROS", brand: .fujifilm,
                    subtitle: "Đen trắng mịn hạt huyền thoại",
                    exposure: 0.02, contrast: 0.3, saturation: -1, vibrance: 0,
                    temperature: 0, tint: 0, highlights: 0.08, shadows: -0.18,
                    fade: 0.04, vignette: 0.24, grain: 0.2, sharpness: 0.18, monochrome: true,
                    shadowTint: [0, 0, 0.01], highlightTint: [0.02, 0.02, 0.01], channelGain: [1.14, 0.96, 0.85]),
        FilmProfile(id: "fuji-nostalgic-neg", name: "Nostalgic Neg", shortName: "Nostalgic", brand: .fujifilm,
                    subtitle: "Hổ phách hoài niệm GFX, shadow sâu ấm",
                    exposure: 0.03, contrast: 0.16, saturation: -0.04, vibrance: 0.14,
                    temperature: 0.22, tint: 0.04, highlights: -0.14, shadows: -0.08,
                    fade: 0.07, vignette: 0.2, grain: 0.15, sharpness: 0.05, monochrome: false,
                    shadowTint: [0.04, 0.01, -0.03], highlightTint: [0.11, 0.06, -0.03], channelGain: [1.06, 1.01, 0.91]),
        FilmProfile(id: "fuji-reala-ace", name: "REALA ACE", shortName: "Reala Ace", brand: .fujifilm,
                    subtitle: "Tái tạo màu thật cực mịn, tương phản cân bằng",
                    exposure: 0.01, contrast: 0.12, saturation: 0.06, vibrance: 0.12,
                    temperature: 0.04, tint: -0.01, highlights: -0.1, shadows: 0.06,
                    fade: 0.02, vignette: 0.1, grain: 0.07, sharpness: 0.12, monochrome: false,
                    shadowTint: [-0.01, 0.02, 0.03], highlightTint: [0.04, 0.03, 0.01], channelGain: [1.01, 1.02, 1.0]),
        FilmProfile(id: "fuji-bleach-bypass", name: "ETERNA Bleach", shortName: "Bleach", brand: .fujifilm,
                    subtitle: "Điện ảnh tương phản gắt, màu trầm lạnh",
                    exposure: -0.04, contrast: 0.36, saturation: -0.45, vibrance: -0.05,
                    temperature: -0.06, tint: -0.04, highlights: 0.12, shadows: -0.22,
                    fade: 0.04, vignette: 0.28, grain: 0.18, sharpness: 0.16, monochrome: false,
                    shadowTint: [-0.02, 0.02, 0.06], highlightTint: [0.05, 0.04, 0.01], channelGain: [0.98, 1.0, 1.03]),
        // LEICA
        FilmProfile(id: "leica-classic", name: "Leica Classic", shortName: "L.Classic", brand: .leica,
                    subtitle: "Tương phản vi mô Leica M, bóng sâu trầm sang",
                    exposure: -0.02, contrast: 0.24, saturation: -0.1, vibrance: 0.1,
                    temperature: 0.08, tint: 0.02, highlights: -0.12, shadows: -0.16,
                    fade: 0.04, vignette: 0.26, grain: 0.1, sharpness: 0.2, monochrome: false,
                    shadowTint: [-0.01, 0.01, 0.04], highlightTint: [0.07, 0.04, 0], channelGain: [1.04, 1.0, 0.96]),
        FilmProfile(id: "leica-contemporary", name: "Leica Contemp", shortName: "L.Contemp", brand: .leica,
                    subtitle: "Hiện đại trong trẻo, shadow mở tinh tế Leica Q3",
                    exposure: 0.03, contrast: 0.12, saturation: 0.04, vibrance: 0.14,
                    temperature: 0.04, tint: -0.02, highlights: -0.16, shadows: 0.12,
                    fade: 0.03, vignette: 0.14, grain: 0.06, sharpness: 0.14, monochrome: false,
                    shadowTint: [-0.02, 0.02, 0.05], highlightTint: [0.05, 0.04, 0.02], channelGain: [1.01, 1.02, 1.0]),
        FilmProfile(id: "leica-eternal", name: "Leica Eternal", shortName: "L.Eternal", brand: .leica,
                    subtitle: "Màu cổ điển đậm điện ảnh, sắc đỏ & vàng nổi khối",
                    exposure: 0, contrast: 0.28, saturation: 0.12, vibrance: 0.16,
                    temperature: 0.12, tint: 0.03, highlights: -0.08, shadows: -0.18,
                    fade: 0.05, vignette: 0.28, grain: 0.12, sharpness: 0.18, monochrome: false,
                    shadowTint: [0.01, 0.02, 0.05], highlightTint: [0.08, 0.05, -0.01], channelGain: [1.06, 1.01, 0.94]),
        FilmProfile(id: "leica-monochrome-hc", name: "Leica Mono HC", shortName: "L.Mono HC", brand: .leica,
                    subtitle: "Đen trắng Leica Monochrom tương phản cực sắc",
                    exposure: 0.02, contrast: 0.42, saturation: -1, vibrance: 0,
                    temperature: 0, tint: 0, highlights: 0.14, shadows: -0.24,
                    fade: 0.02, vignette: 0.3, grain: 0.16, sharpness: 0.26, monochrome: true,
                    shadowTint: [0, 0, 0], highlightTint: [0.02, 0.02, 0.02], channelGain: [1.18, 0.96, 0.82]),
        FilmProfile(id: "leica-vivid", name: "Leica Vivid", shortName: "L.Vivid", brand: .leica,
                    subtitle: "Sắc màu sâu rực giàu chiều sâu ống kính Summilux",
                    exposure: 0.02, contrast: 0.22, saturation: 0.26, vibrance: 0.22,
                    temperature: 0.05, tint: 0.02, highlights: -0.06, shadows: -0.08,
                    fade: 0, vignette: 0.2, grain: 0.05, sharpness: 0.22, monochrome: false,
                    shadowTint: [0, 0.01, 0.04], highlightTint: [0.05, 0.03, 0], channelGain: [1.05, 1.03, 1.0]),
        // STREETLIFE & FILM LAB
        FilmProfile(id: "ricoh-gr-positive", name: "Ricoh GR Positive", shortName: "GR Positive", brand: .street,
                    subtitle: "Đường phố sắc nét, khối sâu",
                    exposure: -0.03, contrast: 0.32, saturation: 0.14, vibrance: 0.16,
                    temperature: 0.06, tint: -0.04, highlights: -0.06, shadows: -0.22,
                    fade: 0.03, vignette: 0.3, grain: 0.16, sharpness: 0.24, monochrome: false,
                    shadowTint: [-0.02, 0.03, 0.05], highlightTint: [0.06, 0.03, -0.01], channelGain: [1.04, 1.01, 0.96]),
        FilmProfile(id: "street-neon-night", name: "Street Neon Đêm", shortName: "Neon Đêm", brand: .street,
                    subtitle: "Đèn phố Cyberpunk xanh teal & đỏ magenta",
                    exposure: -0.04, contrast: 0.3, saturation: 0.24, vibrance: 0.26,
                    temperature: -0.18, tint: 0.14, highlights: 0.08, shadows: -0.16,
                    fade: 0.03, vignette: 0.32, grain: 0.18, sharpness: 0.16, monochrome: false,
                    shadowTint: [-0.06, 0.05, 0.14], highlightTint: [0.1, -0.02, 0.08], channelGain: [1.02, 0.99, 1.08]),
        FilmProfile(id: "street-cinestill-800t", name: "CineStill 800T", shortName: "800T", brand: .street,
                    subtitle: "Phim đêm Tungsten ánh đèn halation đỏ ấm",
                    exposure: 0, contrast: 0.22, saturation: 0.12, vibrance: 0.18,
                    temperature: -0.16, tint: 0.04, highlights: 0.1, shadows: -0.1,
                    fade: 0.06, vignette: 0.26, grain: 0.2, sharpness: 0.08, monochrome: false,
                    shadowTint: [-0.05, 0.04, 0.1], highlightTint: [0.12, 0.03, 0.01], channelGain: [1.05, 0.99, 1.06]),
        FilmProfile(id: "street-golden-alley", name: "Nắng Chiều Phố Cổ", shortName: "Phố Cổ", brand: .street,
                    subtitle: "Nắng vàng hổ phách đổ bóng dài trên tường cổ",
                    exposure: 0.04, contrast: 0.2, saturation: 0.12, vibrance: 0.18,
                    temperature: 0.28, tint: 0.04, highlights: -0.12, shadows: -0.1,
                    fade: 0.08, vignette: 0.24, grain: 0.14, sharpness: 0.1, monochrome: false,
                    shadowTint: [0.03, 0.02, -0.02], highlightTint: [0.14, 0.08, -0.04], channelGain: [1.08, 1.02, 0.9]),
        FilmProfile(id: "kodak-portra-400", name: "Kodak Portra 400", shortName: "Portra 400", brand: .street,
                    subtitle: "Huyền thoại chân dung film vàng kem",
                    exposure: 0.06, contrast: 0.02, saturation: 0.02, vibrance: 0.12,
                    temperature: 0.2, tint: 0.04, highlights: -0.16, shadows: 0.14,
                    fade: 0.08, vignette: 0.14, grain: 0.16, sharpness: -0.06, monochrome: false,
                    shadowTint: [0.01, 0.04, 0.02], highlightTint: [0.1, 0.07, 0], channelGain: [1.05, 1.02, 0.92]),
        // CANON
        FilmProfile(id: "canon-portrait", name: "Canon Portrait", shortName: "C.Portrait", brand: .canon,
                    subtitle: "Tông da hồng hào đặc trưng Canon EOS",
                    exposure: 0.05, contrast: 0.04, saturation: 0.08, vibrance: 0.12,
                    temperature: 0.14, tint: 0.12, highlights: -0.1, shadows: 0.12,
                    fade: 0.02, vignette: 0.1, grain: 0.04, sharpness: -0.04, monochrome: false,
                    shadowTint: [0.03, 0, 0.01], highlightTint: [0.08, 0.03, 0.02], channelGain: [1.06, 0.99, 0.97]),
        FilmProfile(id: "canon-landscape", name: "Canon Landscape", shortName: "C.Land", brand: .canon,
                    subtitle: "Xanh trời & lá sâu trong khối",
                    exposure: 0.01, contrast: 0.18, saturation: 0.24, vibrance: 0.2,
                    temperature: -0.04, tint: -0.04, highlights: -0.04, shadows: 0.04,
                    fade: 0, vignette: 0.12, grain: 0.03, sharpness: 0.2, monochrome: false,
                    shadowTint: [-0.01, 0.02, 0.05], highlightTint: [0.02, 0.03, 0.04], channelGain: [0.99, 1.04, 1.06]),
        FilmProfile(id: "canon-cinestyle", name: "Canon CineStyle", shortName: "CineStyle", brand: .canon,
                    subtitle: "Đường cong điện ảnh mượt ấm",
                    exposure: 0.04, contrast: -0.14, saturation: -0.16, vibrance: 0.06,
                    temperature: 0.16, tint: 0.05, highlights: -0.22, shadows: 0.18,
                    fade: 0.09, vignette: 0.18, grain: 0.11, sharpness: -0.1, monochrome: false,
                    shadowTint: [0.02, 0.01, 0.04], highlightTint: [0.09, 0.06, 0], channelGain: [1.04, 1.0, 0.94]),
        // SONY
        FilmProfile(id: "sony-fl", name: "Sony Look FL", shortName: "Sony FL", brand: .sony,
                    subtitle: "Creative Look FL: shadow xanh lạnh hiện đại",
                    exposure: -0.02, contrast: 0.24, saturation: -0.14, vibrance: 0.08,
                    temperature: -0.08, tint: -0.04, highlights: -0.12, shadows: -0.14,
                    fade: 0.05, vignette: 0.2, grain: 0.09, sharpness: 0.14, monochrome: false,
                    shadowTint: [-0.03, 0.03, 0.08], highlightTint: [0.04, 0.03, 0.01], channelGain: [0.98, 1.01, 1.05]),
        FilmProfile(id: "sony-scinetone", name: "Sony S-Cinetone", shortName: "S-Cinetone", brand: .sony,
                    subtitle: "Màu máy quay FX3/Alpha trung tính điện ảnh",
                    exposure: 0.02, contrast: 0.06, saturation: -0.08, vibrance: 0.1,
                    temperature: 0.08, tint: 0.03, highlights: -0.22, shadows: 0.12,
                    fade: 0.06, vignette: 0.14, grain: 0.07, sharpness: -0.02, monochrome: false,
                    shadowTint: [-0.01, 0.02, 0.04], highlightTint: [0.07, 0.04, 0.01], channelGain: [1.02, 1.0, 0.97]),
        FilmProfile(id: "sony-in", name: "Sony Look IN", shortName: "Sony IN", brand: .sony,
                    subtitle: "Phim lấy liền mờ dịu hoài niệm",
                    exposure: 0.04, contrast: -0.08, saturation: -0.22, vibrance: 0.04,
                    temperature: 0.08, tint: 0.04, highlights: -0.18, shadows: 0.16,
                    fade: 0.14, vignette: 0.16, grain: 0.14, sharpness: -0.08, monochrome: false,
                    shadowTint: [0.03, 0.02, 0.07], highlightTint: [0.06, 0.05, 0.02], channelGain: [1.01, 1.0, 0.99]),
        // NIKON
        FilmProfile(id: "nikon-rich-portrait", name: "Rich Tone Portrait", shortName: "N.Portrait", brand: .nikon,
                    subtitle: "Chân dung Nikon Z8/Z9: da mịn, giữ highlight",
                    exposure: 0.04, contrast: 0.02, saturation: 0.04, vibrance: 0.1,
                    temperature: 0.1, tint: 0.05, highlights: -0.18, shadows: 0.14,
                    fade: 0.03, vignette: 0.09, grain: 0.04, sharpness: 0.04, monochrome: false,
                    shadowTint: [0.02, 0.01, 0], highlightTint: [0.06, 0.05, 0.01], channelGain: [1.04, 1.01, 0.96]),
        FilmProfile(id: "nikon-vivid", name: "Nikon Vivid", shortName: "N.Vivid", brand: .nikon,
                    subtitle: "Tương phản vi mô sắc sảo, vàng & xanh sâu",
                    exposure: 0, contrast: 0.22, saturation: 0.28, vibrance: 0.18,
                    temperature: 0.06, tint: -0.02, highlights: 0.02, shadows: -0.08,
                    fade: 0, vignette: 0.14, grain: 0.04, sharpness: 0.24, monochrome: false,
                    shadowTint: [0, 0.01, 0.04], highlightTint: [0.05, 0.04, 0], channelGain: [1.04, 1.03, 1.0]),
        FilmProfile(id: "nikon-dream", name: "Nikon Dream", shortName: "N.Dream", brand: .nikon,
                    subtitle: "Creative Picture Control: pastel mộng mơ",
                    exposure: 0.08, contrast: -0.14, saturation: -0.1, vibrance: 0.08,
                    temperature: 0.16, tint: 0.14, highlights: -0.12, shadows: 0.2,
                    fade: 0.12, vignette: 0.12, grain: 0.08, sharpness: -0.14, monochrome: false,
                    shadowTint: [0.06, 0.02, 0.06], highlightTint: [0.09, 0.05, 0.04], channelGain: [1.05, 0.99, 1.0])
    ]
}
