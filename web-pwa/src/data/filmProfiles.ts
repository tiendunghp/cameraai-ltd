import { CameraBrand, FilmProfile } from '../types';

export const CAMERA_BRANDS: { id: CameraBrand; label: string; tagline: string }[] = [
  { id: 'Natural', label: 'Tự nhiên', tagline: 'Ảnh gốc không gắt' },
  { id: 'Fujifilm', label: 'Fuji', tagline: 'Giả lập phim Fujifilm' },
  { id: 'Leica', label: 'Leica', tagline: 'Leica Looks huyền thoại' },
  { id: 'Street', label: 'Street', tagline: 'Hiệu ứng đường phố & Phim' },
  { id: 'Canon', label: 'Canon', tagline: 'Tông màu Canon EOS' },
  { id: 'Sony', label: 'Sony', tagline: 'Creative Look & Điện ảnh' },
  { id: 'Nikon', label: 'Nikon', tagline: 'Picture Control' }
];

export const FILM_PROFILES: FilmProfile[] = [
  // ───────── TỰ NHIÊN ─────────
  {
    id: 'natural-zero',
    name: 'Ảnh tự nhiên',
    shortName: 'Tự nhiên',
    brand: 'Natural',
    subtitle: 'Tắt Smart HDR gắt • Giữ hạt & màu hữu cơ',
    badgeColor: '#f5b82e',
    previewGradient: 'linear-gradient(135deg, #27272a 0%, #52525b 50%, #a1a1aa 100%)',
    params: {
      exposure: 0.0, contrast: -0.04, saturation: -0.04, vibrance: 0.04,
      temperature: 0.03, tint: 0.0, highlights: -0.12, shadows: 0.08,
      fade: 0.02, vignette: 0.06, grain: 0.05, sharpness: -0.12, monochrome: false,
      shadowTint: [0.0, 0.0, 0.01], highlightTint: [0.02, 0.01, 0.0], channelGain: [1.0, 1.0, 1.0]
    }
  },
  {
    id: 'natural-raw-flat',
    name: 'ProRAW Phẳng',
    shortName: 'RAW Phẳng',
    brand: 'Natural',
    subtitle: 'Dải dynamic rộng nhất để hậu kỳ Studio AI',
    badgeColor: '#94a3b8',
    previewGradient: 'linear-gradient(135deg, #334155 0%, #64748b 50%, #cbd5e1 100%)',
    params: {
      exposure: 0.02, contrast: -0.2, saturation: -0.18, vibrance: 0.0,
      temperature: 0.0, tint: 0.0, highlights: -0.28, shadows: 0.24,
      fade: 0.05, vignette: 0.0, grain: 0.02, sharpness: -0.2, monochrome: false,
      shadowTint: [0.0, 0.0, 0.0], highlightTint: [0.0, 0.0, 0.0], channelGain: [1.0, 1.0, 1.0]
    }
  },

  // ───────── FUJIFILM (11 PRESET KINH ĐIỂN) ─────────
  {
    id: 'fuji-classic-chrome',
    name: 'Classic Chrome',
    shortName: 'C.Chrome',
    brand: 'Fujifilm',
    subtitle: 'Tông phóng sự trầm, bầu trời xanh cyan cổ điển',
    badgeColor: '#10b981',
    previewGradient: 'linear-gradient(135deg, #164e63 0%, #57534e 55%, #d6b98c 100%)',
    params: {
      exposure: -0.02, contrast: 0.16, saturation: -0.22, vibrance: 0.05,
      temperature: 0.1, tint: -0.06, highlights: -0.18, shadows: -0.12,
      fade: 0.06, vignette: 0.18, grain: 0.14, sharpness: 0.04, monochrome: false,
      shadowTint: [-0.03, 0.04, 0.06], highlightTint: [0.07, 0.04, -0.02], channelGain: [1.01, 1.02, 0.96]
    }
  },
  {
    id: 'fuji-classic-neg',
    name: 'Classic Neg',
    shortName: 'C.Neg',
    brand: 'Fujifilm',
    subtitle: 'Tương phản cao kiểu Superia, vùng tối xanh ngọc',
    badgeColor: '#14b8a6',
    previewGradient: 'linear-gradient(135deg, #0f766e 0%, #b45309 58%, #fef08a 100%)',
    params: {
      exposure: 0.01, contrast: 0.28, saturation: -0.06, vibrance: 0.12,
      temperature: 0.14, tint: -0.1, highlights: -0.1, shadows: -0.16,
      fade: 0.08, vignette: 0.22, grain: 0.18, sharpness: 0.06, monochrome: false,
      shadowTint: [-0.04, 0.07, 0.06], highlightTint: [0.1, 0.05, -0.04], channelGain: [1.05, 1.01, 0.92]
    }
  },
  {
    id: 'fuji-nostalgic-neg',
    name: 'Nostalgic Neg',
    shortName: 'Nostalgic',
    brand: 'Fujifilm',
    subtitle: 'Màu hổ phách hoài niệm GFX, vùng sáng vàng ấm dịu',
    badgeColor: '#f59e0b',
    previewGradient: 'linear-gradient(135deg, #7c2d12 0%, #d97706 52%, #fde68a 100%)',
    params: {
      exposure: 0.03, contrast: 0.1, saturation: 0.04, vibrance: 0.12,
      temperature: 0.24, tint: 0.04, highlights: -0.14, shadows: 0.06,
      fade: 0.07, vignette: 0.16, grain: 0.14, sharpness: 0.0, monochrome: false,
      shadowTint: [0.03, 0.02, -0.02], highlightTint: [0.13, 0.08, -0.03], channelGain: [1.07, 1.01, 0.91]
    }
  },
  {
    id: 'fuji-reala-ace',
    name: 'REALA ACE',
    shortName: 'Reala Ace',
    brand: 'Fujifilm',
    subtitle: 'Màu chân thực thế hệ X100VI, da mịn & khối sắc nét',
    badgeColor: '#38bdf8',
    previewGradient: 'linear-gradient(135deg, #0369a1 0%, #475569 50%, #e2e8f0 100%)',
    params: {
      exposure: 0.02, contrast: 0.14, saturation: 0.04, vibrance: 0.1,
      temperature: 0.02, tint: 0.01, highlights: -0.12, shadows: 0.06,
      fade: 0.02, vignette: 0.1, grain: 0.07, sharpness: 0.12, monochrome: false,
      shadowTint: [0.0, 0.01, 0.03], highlightTint: [0.03, 0.02, 0.01], channelGain: [1.01, 1.02, 1.01]
    }
  },
  {
    id: 'fuji-provia',
    name: 'PROVIA / Std',
    shortName: 'PROVIA',
    brand: 'Fujifilm',
    subtitle: 'Màu tiêu chuẩn Fujifilm trong trẻo, cân bằng',
    badgeColor: '#22c55e',
    previewGradient: 'linear-gradient(135deg, #0ea5e9 0%, #22c55e 52%, #fde047 100%)',
    params: {
      exposure: 0.02, contrast: 0.08, saturation: 0.1, vibrance: 0.12,
      temperature: 0.02, tint: -0.02, highlights: -0.06, shadows: 0.04,
      fade: 0.01, vignette: 0.08, grain: 0.06, sharpness: 0.1, monochrome: false,
      shadowTint: [0.0, 0.02, 0.03], highlightTint: [0.02, 0.02, 0.0], channelGain: [1.0, 1.03, 1.01]
    }
  },
  {
    id: 'fuji-velvia',
    name: 'Velvia / Vivid',
    shortName: 'Velvia',
    brand: 'Fujifilm',
    subtitle: 'Phong cảnh rực rỡ, xanh lục & tím sâu đậm',
    badgeColor: '#ec4899',
    previewGradient: 'linear-gradient(135deg, #1d4ed8 0%, #16a34a 48%, #db2777 100%)',
    params: {
      exposure: 0.0, contrast: 0.24, saturation: 0.36, vibrance: 0.26,
      temperature: 0.04, tint: 0.08, highlights: 0.06, shadows: -0.14,
      fade: 0.0, vignette: 0.16, grain: 0.08, sharpness: 0.18, monochrome: false,
      shadowTint: [0.02, -0.01, 0.06], highlightTint: [0.05, 0.01, 0.03], channelGain: [1.04, 1.05, 1.04]
    }
  },
  {
    id: 'fuji-astia',
    name: 'ASTIA / Soft',
    shortName: 'ASTIA',
    brand: 'Fujifilm',
    subtitle: 'Chân dung mềm mại, tông da dịu & trời xanh mượt',
    badgeColor: '#f472b6',
    previewGradient: 'linear-gradient(135deg, #be185d 0%, #fb7185 52%, #fef3c7 100%)',
    params: {
      exposure: 0.05, contrast: -0.04, saturation: 0.08, vibrance: 0.14,
      temperature: 0.08, tint: 0.07, highlights: -0.14, shadows: 0.16,
      fade: 0.03, vignette: 0.08, grain: 0.05, sharpness: -0.06, monochrome: false,
      shadowTint: [0.02, 0.01, 0.03], highlightTint: [0.06, 0.03, 0.02], channelGain: [1.03, 1.0, 1.01]
    }
  },
  {
    id: 'fuji-eterna',
    name: 'ETERNA Cinema',
    shortName: 'ETERNA',
    brand: 'Fujifilm',
    subtitle: 'Điện ảnh dịu mắt, vùng tối mềm mại',
    badgeColor: '#06b6d4',
    previewGradient: 'linear-gradient(135deg, #0f172a 0%, #334155 48%, #99f6e4 100%)',
    params: {
      exposure: 0.03, contrast: -0.16, saturation: -0.26, vibrance: 0.04,
      temperature: -0.04, tint: -0.06, highlights: -0.24, shadows: 0.2,
      fade: 0.1, vignette: 0.14, grain: 0.1, sharpness: -0.08, monochrome: false,
      shadowTint: [-0.02, 0.04, 0.06], highlightTint: [0.03, 0.03, 0.01], channelGain: [0.97, 1.02, 1.01]
    }
  },
  {
    id: 'fuji-bleach-bypass',
    name: 'ETERNA Bleach',
    shortName: 'Bleach',
    brand: 'Fujifilm',
    subtitle: 'Khử bạc điện ảnh tương phản cực mạnh, lạnh sâu',
    badgeColor: '#64748b',
    previewGradient: 'linear-gradient(135deg, #09090b 0%, #475569 50%, #cbd5e1 100%)',
    params: {
      exposure: -0.04, contrast: 0.42, saturation: -0.52, vibrance: -0.1,
      temperature: -0.08, tint: -0.04, highlights: 0.12, shadows: -0.28,
      fade: 0.04, vignette: 0.3, grain: 0.18, sharpness: 0.22, monochrome: false,
      shadowTint: [-0.02, 0.02, 0.05], highlightTint: [0.03, 0.04, 0.04], channelGain: [0.97, 1.0, 1.04]
    }
  },
  {
    id: 'fuji-acros',
    name: 'ACROS +R',
    shortName: 'ACROS',
    brand: 'Fujifilm',
    subtitle: 'Đen trắng huyền thoại, chuyển xám mịn & hạt phim đẹp',
    badgeColor: '#e2e8f0',
    previewGradient: 'linear-gradient(135deg, #09090b 0%, #52525b 50%, #f4f4f5 100%)',
    params: {
      exposure: 0.02, contrast: 0.3, saturation: -1.0, vibrance: 0.0,
      temperature: 0.0, tint: 0.0, highlights: 0.08, shadows: -0.18,
      fade: 0.04, vignette: 0.24, grain: 0.2, sharpness: 0.18, monochrome: true,
      shadowTint: [0.0, 0.0, 0.01], highlightTint: [0.02, 0.02, 0.01], channelGain: [1.14, 0.96, 0.85]
    }
  },

  // ───────── LEICA LOOKS (6 PRESET CHUẨN LEICA Q3 / M11) ─────────
  {
    id: 'leica-classic',
    name: 'Leica Classic',
    shortName: 'L.Classic',
    brand: 'Leica',
    subtitle: 'Tương phản sâu Leica M, đỏ sẫm & shadow đen mực giàu khối',
    badgeColor: '#dc2626',
    previewGradient: 'linear-gradient(135deg, #18181b 0%, #7f1d1d 52%, #e7e5e4 100%)',
    params: {
      exposure: -0.03, contrast: 0.26, saturation: -0.06, vibrance: 0.1,
      temperature: 0.08, tint: 0.02, highlights: -0.14, shadows: -0.22,
      fade: 0.02, vignette: 0.28, grain: 0.1, sharpness: 0.18, monochrome: false,
      shadowTint: [0.01, 0.0, 0.02], highlightTint: [0.06, 0.04, 0.01], channelGain: [1.05, 0.99, 0.95]
    }
  },
  {
    id: 'leica-contemporary',
    name: 'Leica Contemporary',
    shortName: 'L.Contemp',
    brand: 'Leica',
    subtitle: 'Phong cách đường phố châu Âu hiện đại, xanh thép & da ấm',
    badgeColor: '#ef4444',
    previewGradient: 'linear-gradient(135deg, #1e293b 0%, #0f766e 50%, #f1f5f9 100%)',
    params: {
      exposure: 0.0, contrast: 0.2, saturation: -0.12, vibrance: 0.14,
      temperature: -0.05, tint: -0.03, highlights: -0.16, shadows: -0.12,
      fade: 0.04, vignette: 0.2, grain: 0.08, sharpness: 0.16, monochrome: false,
      shadowTint: [-0.02, 0.03, 0.06], highlightTint: [0.04, 0.03, 0.01], channelGain: [0.99, 1.01, 1.03]
    }
  },
  {
    id: 'leica-eternal',
    name: 'Leica Eternal',
    shortName: 'L.Eternal',
    brand: 'Leica',
    subtitle: 'Chất phim nhựa Đức sang trọng, ấm dịu và giữ chi tiết vùng sáng',
    badgeColor: '#b91c1c',
    previewGradient: 'linear-gradient(135deg, #451a03 0%, #b45309 50%, #fef3c7 100%)',
    params: {
      exposure: 0.03, contrast: 0.12, saturation: 0.06, vibrance: 0.12,
      temperature: 0.16, tint: 0.03, highlights: -0.2, shadows: 0.1,
      fade: 0.06, vignette: 0.22, grain: 0.13, sharpness: 0.06, monochrome: false,
      shadowTint: [0.03, 0.02, 0.0], highlightTint: [0.09, 0.06, 0.0], channelGain: [1.05, 1.01, 0.93]
    }
  },
  {
    id: 'leica-monochrome-hc',
    name: 'Leica Mono HC',
    shortName: 'L.Mono HC',
    brand: 'Leica',
    subtitle: 'Đen trắng Leica Monochrom tương phản sâu, chuyển sáng cực gắt',
    badgeColor: '#f8fafc',
    previewGradient: 'linear-gradient(135deg, #000000 0%, #3f3f46 50%, #ffffff 100%)',
    params: {
      exposure: -0.02, contrast: 0.44, saturation: -1.0, vibrance: 0.0,
      temperature: 0.0, tint: 0.0, highlights: 0.12, shadows: -0.28,
      fade: 0.0, vignette: 0.3, grain: 0.16, sharpness: 0.26, monochrome: true,
      shadowTint: [0.0, 0.0, 0.0], highlightTint: [0.0, 0.0, 0.0], channelGain: [1.18, 0.95, 0.82]
    }
  },
  {
    id: 'leica-selenium',
    name: 'Leica Selenium',
    shortName: 'L.Selenium',
    brand: 'Leica',
    subtitle: 'Đen trắng phòng tối ngả ánh tím bạc sang trọng',
    badgeColor: '#a78bfa',
    previewGradient: 'linear-gradient(135deg, #18181b 0%, #4c1d95 55%, #e4e4e7 100%)',
    params: {
      exposure: 0.0, contrast: 0.34, saturation: -1.0, vibrance: 0.0,
      temperature: -0.04, tint: 0.08, highlights: 0.06, shadows: -0.2,
      fade: 0.04, vignette: 0.26, grain: 0.18, sharpness: 0.16, monochrome: true,
      shadowTint: [0.03, 0.0, 0.06], highlightTint: [0.03, 0.02, 0.04], channelGain: [1.05, 0.98, 0.96]
    }
  },
  {
    id: 'leica-vivid',
    name: 'Leica Vivid',
    shortName: 'L.Vivid',
    brand: 'Leica',
    subtitle: 'Màu sắc đặc trưng ống kính Summilux: rực nhưng rất sâu khối',
    badgeColor: '#f97316',
    previewGradient: 'linear-gradient(135deg, #991b1b 0%, #ea580c 50%, #facc15 100%)',
    params: {
      exposure: 0.01, contrast: 0.24, saturation: 0.24, vibrance: 0.2,
      temperature: 0.08, tint: 0.02, highlights: -0.08, shadows: -0.1,
      fade: 0.01, vignette: 0.22, grain: 0.06, sharpness: 0.22, monochrome: false,
      shadowTint: [0.01, 0.0, 0.03], highlightTint: [0.05, 0.03, 0.0], channelGain: [1.06, 1.01, 0.98]
    }
  },

  // ───────── STREETLIFE & PHIM CỔ ĐIỂN (9 PRESET ĐƯỜNG PHỐ) ─────────
  {
    id: 'ricoh-gr-positive',
    name: 'Ricoh GR Positive',
    shortName: 'GR Street',
    brand: 'Street',
    subtitle: 'Vua đường phố: khối sâu, tương phản sắc bén, tối góc nhẹ',
    badgeColor: '#f43f5e',
    previewGradient: 'linear-gradient(135deg, #111827 0%, #991b1b 52%, #fb923c 100%)',
    params: {
      exposure: -0.03, contrast: 0.32, saturation: 0.14, vibrance: 0.16,
      temperature: 0.06, tint: -0.04, highlights: -0.06, shadows: -0.22,
      fade: 0.03, vignette: 0.3, grain: 0.16, sharpness: 0.24, monochrome: false,
      shadowTint: [-0.02, 0.03, 0.05], highlightTint: [0.06, 0.03, -0.01], channelGain: [1.04, 1.01, 0.96]
    }
  },
  {
    id: 'street-neon-tokyo',
    name: 'Street Neon Đêm',
    shortName: 'Neon Đêm',
    brand: 'Street',
    subtitle: 'Phố đêm bảng hiệu Cyberpunk: bóng tối xanh lục lam, đèn hồng tím',
    badgeColor: '#ec4899',
    previewGradient: 'linear-gradient(135deg, #0f172a 0%, #06b6d4 48%, #ec4899 100%)',
    params: {
      exposure: 0.02, contrast: 0.28, saturation: 0.22, vibrance: 0.24,
      temperature: -0.14, tint: 0.16, highlights: -0.12, shadows: -0.16,
      fade: 0.04, vignette: 0.28, grain: 0.12, sharpness: 0.18, monochrome: false,
      shadowTint: [-0.07, 0.05, 0.14], highlightTint: [0.12, -0.02, 0.1], channelGain: [1.03, 0.97, 1.08]
    }
  },
  {
    id: 'street-cinestill-800t',
    name: 'CineStill 800T',
    shortName: '800T Đêm',
    brand: 'Street',
    subtitle: 'Phim đêm ánh đèn tungsten: shadow xanh lạnh, ánh đèn vàng cam',
    badgeColor: '#06b6d4',
    previewGradient: 'linear-gradient(135deg, #083344 0%, #0284c7 48%, #fb923c 100%)',
    params: {
      exposure: 0.01, contrast: 0.22, saturation: 0.08, vibrance: 0.16,
      temperature: -0.18, tint: -0.04, highlights: -0.14, shadows: -0.08,
      fade: 0.06, vignette: 0.26, grain: 0.2, sharpness: 0.06, monochrome: false,
      shadowTint: [-0.08, 0.04, 0.14], highlightTint: [0.14, 0.05, -0.04], channelGain: [0.98, 1.01, 1.09]
    }
  },
  {
    id: 'street-rainy-moody',
    name: 'Phố Mưa Trầm',
    shortName: 'Phố Mưa',
    brand: 'Street',
    subtitle: 'Màu đường phố ngày mưa trầm tĩnh, phản chiếu mặt đường sắc nét',
    badgeColor: '#60a5fa',
    previewGradient: 'linear-gradient(135deg, #0f172a 0%, #334155 50%, #93c5fd 100%)',
    params: {
      exposure: -0.05, contrast: 0.26, saturation: -0.28, vibrance: 0.08,
      temperature: -0.14, tint: -0.05, highlights: -0.12, shadows: -0.18,
      fade: 0.05, vignette: 0.3, grain: 0.14, sharpness: 0.2, monochrome: false,
      shadowTint: [-0.04, 0.02, 0.08], highlightTint: [0.02, 0.04, 0.06], channelGain: [0.94, 1.0, 1.06]
    }
  },
  {
    id: 'street-golden-dust',
    name: 'Nắng Chiều Phố Cổ',
    shortName: 'Phố Cổ',
    brand: 'Street',
    subtitle: 'Ánh nắng xiên vàng ấm cổ điển, hợp phố cổ Hà Nội / Hội An',
    badgeColor: '#f59e0b',
    previewGradient: 'linear-gradient(135deg, #451a03 0%, #d97706 52%, #fef08a 100%)',
    params: {
      exposure: 0.04, contrast: 0.14, saturation: 0.06, vibrance: 0.14,
      temperature: 0.28, tint: 0.02, highlights: -0.18, shadows: 0.1,
      fade: 0.08, vignette: 0.22, grain: 0.18, sharpness: 0.04, monochrome: false,
      shadowTint: [0.04, 0.03, -0.02], highlightTint: [0.14, 0.09, -0.04], channelGain: [1.08, 1.02, 0.89]
    }
  },
  {
    id: 'kodak-portra-400',
    name: 'Kodak Portra 400',
    shortName: 'Portra 400',
    brand: 'Street',
    subtitle: 'Huyền thoại chân dung film: da mịn vàng kem, shadow ấm dịu',
    badgeColor: '#fbbf24',
    previewGradient: 'linear-gradient(135deg, #78350f 0%, #d97706 50%, #fef3c7 100%)',
    params: {
      exposure: 0.06, contrast: 0.02, saturation: 0.02, vibrance: 0.12,
      temperature: 0.2, tint: 0.04, highlights: -0.16, shadows: 0.14,
      fade: 0.08, vignette: 0.14, grain: 0.16, sharpness: -0.06, monochrome: false,
      shadowTint: [0.01, 0.04, 0.02], highlightTint: [0.1, 0.07, 0.0], channelGain: [1.05, 1.02, 0.92]
    }
  },
  {
    id: 'cine-teal-orange',
    name: 'Cine Teal & Orange',
    shortName: 'Cine Teal',
    brand: 'Street',
    subtitle: 'Tách màu điện ảnh Hollywood: vùng tối xanh teal, vùng sáng cam',
    badgeColor: '#14b8a6',
    previewGradient: 'linear-gradient(135deg, #0e7490 0%, #155e75 45%, #ea580c 100%)',
    params: {
      exposure: 0.0, contrast: 0.2, saturation: 0.1, vibrance: 0.18,
      temperature: 0.12, tint: -0.06, highlights: -0.1, shadows: -0.1,
      fade: 0.05, vignette: 0.24, grain: 0.12, sharpness: 0.1, monochrome: false,
      shadowTint: [-0.08, 0.06, 0.12], highlightTint: [0.13, 0.05, -0.06], channelGain: [1.04, 1.0, 0.98]
    }
  },
  {
    id: 'street-moriyama-bw',
    name: 'Street Đen Trắng Gắt',
    shortName: 'Moriyama',
    brand: 'Street',
    subtitle: 'Phong cách đường phố Nhật Bản: hạt phim dày, tương phản cực mạnh',
    badgeColor: '#d4d4d8',
    previewGradient: 'linear-gradient(135deg, #000000 0%, #27272a 48%, #f4f4f5 100%)',
    params: {
      exposure: -0.04, contrast: 0.52, saturation: -1.0, vibrance: 0.0,
      temperature: 0.0, tint: 0.0, highlights: 0.16, shadows: -0.32,
      fade: 0.02, vignette: 0.36, grain: 0.3, sharpness: 0.28, monochrome: true,
      shadowTint: [0.0, 0.0, 0.0], highlightTint: [0.0, 0.0, 0.0], channelGain: [1.12, 0.98, 0.88]
    }
  },

  // ───────── CANON ─────────
  {
    id: 'canon-portrait',
    name: 'Canon Portrait',
    shortName: 'C.Portrait',
    brand: 'Canon',
    subtitle: 'Tông da hồng hào đặc trưng Canon, highlight mượt mà',
    badgeColor: '#ef4444',
    previewGradient: 'linear-gradient(135deg, #9f1239 0%, #fb7185 52%, #fde68a 100%)',
    params: {
      exposure: 0.05, contrast: 0.04, saturation: 0.08, vibrance: 0.12,
      temperature: 0.14, tint: 0.12, highlights: -0.1, shadows: 0.12,
      fade: 0.02, vignette: 0.1, grain: 0.04, sharpness: -0.04, monochrome: false,
      shadowTint: [0.03, 0.0, 0.01], highlightTint: [0.08, 0.03, 0.02], channelGain: [1.06, 0.99, 0.97]
    }
  },
  {
    id: 'canon-landscape',
    name: 'Canon Landscape',
    shortName: 'C.Land',
    brand: 'Canon',
    subtitle: 'Xanh trời và lá cây trong sâu, độ nét rõ khối',
    badgeColor: '#3b82f6',
    previewGradient: 'linear-gradient(135deg, #1d4ed8 0%, #0ea5e9 50%, #22c55e 100%)',
    params: {
      exposure: 0.01, contrast: 0.18, saturation: 0.24, vibrance: 0.2,
      temperature: -0.04, tint: -0.04, highlights: -0.04, shadows: 0.04,
      fade: 0.0, vignette: 0.12, grain: 0.03, sharpness: 0.2, monochrome: false,
      shadowTint: [-0.01, 0.02, 0.05], highlightTint: [0.02, 0.03, 0.04], channelGain: [0.99, 1.04, 1.06]
    }
  },
  {
    id: 'canon-faithful',
    name: 'Canon Faithful',
    shortName: 'Faithful',
    brand: 'Canon',
    subtitle: 'Tái tạo màu chuẩn 5200K tự nhiên như EOS R5',
    badgeColor: '#f97316',
    previewGradient: 'linear-gradient(135deg, #44403c 0%, #a8a29e 50%, #fed7aa 100%)',
    params: {
      exposure: 0.02, contrast: 0.02, saturation: 0.02, vibrance: 0.06,
      temperature: 0.06, tint: 0.04, highlights: -0.08, shadows: 0.08,
      fade: 0.01, vignette: 0.05, grain: 0.03, sharpness: 0.02, monochrome: false,
      shadowTint: [0.01, 0.0, 0.0], highlightTint: [0.03, 0.02, 0.01], channelGain: [1.02, 1.0, 0.99]
    }
  },
  {
    id: 'canon-cinestyle',
    name: 'Canon CineStyle',
    shortName: 'CineStyle',
    brand: 'Canon',
    subtitle: 'Đường cong điện ảnh mượt, ám vàng ấm nhẹ',
    badgeColor: '#d97706',
    previewGradient: 'linear-gradient(135deg, #292524 0%, #78716c 52%, #f59e0b 100%)',
    params: {
      exposure: 0.04, contrast: -0.14, saturation: -0.16, vibrance: 0.06,
      temperature: 0.16, tint: 0.05, highlights: -0.22, shadows: 0.18,
      fade: 0.09, vignette: 0.18, grain: 0.11, sharpness: -0.1, monochrome: false,
      shadowTint: [0.02, 0.01, 0.04], highlightTint: [0.09, 0.06, 0.0], channelGain: [1.04, 1.0, 0.94]
    }
  },

  // ───────── SONY ─────────
  {
    id: 'sony-fl',
    name: 'Sony Look FL',
    shortName: 'Sony FL',
    brand: 'Sony',
    subtitle: 'Creative Look FL: tương phản sâu, shadow xanh lạnh hiện đại',
    badgeColor: '#6366f1',
    previewGradient: 'linear-gradient(135deg, #1e1b4b 0%, #0f766e 52%, #e2e8f0 100%)',
    params: {
      exposure: -0.02, contrast: 0.24, saturation: -0.14, vibrance: 0.08,
      temperature: -0.08, tint: -0.04, highlights: -0.12, shadows: -0.14,
      fade: 0.05, vignette: 0.2, grain: 0.09, sharpness: 0.14, monochrome: false,
      shadowTint: [-0.03, 0.03, 0.08], highlightTint: [0.04, 0.03, 0.01], channelGain: [0.98, 1.01, 1.05]
    }
  },
  {
    id: 'sony-in',
    name: 'Sony Look IN',
    shortName: 'Sony IN',
    brand: 'Sony',
    subtitle: 'Creative Look IN: chất ảnh phim lấy liền mờ dịu, hoài niệm',
    badgeColor: '#a855f7',
    previewGradient: 'linear-gradient(135deg, #4c1d95 0%, #94a3b8 50%, #fef3c7 100%)',
    params: {
      exposure: 0.04, contrast: -0.08, saturation: -0.22, vibrance: 0.04,
      temperature: 0.08, tint: 0.04, highlights: -0.18, shadows: 0.16,
      fade: 0.14, vignette: 0.16, grain: 0.14, sharpness: -0.08, monochrome: false,
      shadowTint: [0.03, 0.02, 0.07], highlightTint: [0.06, 0.05, 0.02], channelGain: [1.01, 1.0, 0.99]
    }
  },
  {
    id: 'sony-scinetone',
    name: 'Sony S-Cinetone',
    shortName: 'S-Cinetone',
    brand: 'Sony',
    subtitle: 'Màu máy quay FX3/Alpha: da mịn trung tính, highlight điện ảnh',
    badgeColor: '#f59e0b',
    previewGradient: 'linear-gradient(135deg, #18181b 0%, #92400e 52%, #fde68a 100%)',
    params: {
      exposure: 0.02, contrast: 0.06, saturation: -0.08, vibrance: 0.1,
      temperature: 0.08, tint: 0.03, highlights: -0.22, shadows: 0.12,
      fade: 0.06, vignette: 0.14, grain: 0.07, sharpness: -0.02, monochrome: false,
      shadowTint: [-0.01, 0.02, 0.04], highlightTint: [0.07, 0.04, 0.01], channelGain: [1.02, 1.0, 0.97]
    }
  },
  {
    id: 'sony-vv',
    name: 'Sony Look VV',
    shortName: 'Sony VV',
    brand: 'Sony',
    subtitle: 'Sắc nét, màu sống động và độ trong khối chuẩn Alpha',
    badgeColor: '#0ea5e9',
    previewGradient: 'linear-gradient(135deg, #0284c7 0%, #2563eb 50%, #f43f5e 100%)',
    params: {
      exposure: 0.02, contrast: 0.18, saturation: 0.26, vibrance: 0.22,
      temperature: -0.02, tint: 0.02, highlights: 0.04, shadows: 0.02,
      fade: 0.0, vignette: 0.08, grain: 0.02, sharpness: 0.22, monochrome: false,
      shadowTint: [0.0, 0.01, 0.04], highlightTint: [0.02, 0.02, 0.03], channelGain: [1.02, 1.02, 1.05]
    }
  },

  // ───────── NIKON ─────────
  {
    id: 'nikon-rich-portrait',
    name: 'Rich Tone Portrait',
    shortName: 'N.Portrait',
    brand: 'Nikon',
    subtitle: 'Chân dung dòng Z8/Z9: giữ chi tiết vùng sáng, da trong tự nhiên',
    badgeColor: '#eab308',
    previewGradient: 'linear-gradient(135deg, #713f12 0%, #ca8a04 52%, #fef08a 100%)',
    params: {
      exposure: 0.04, contrast: 0.02, saturation: 0.04, vibrance: 0.1,
      temperature: 0.1, tint: 0.05, highlights: -0.18, shadows: 0.14,
      fade: 0.03, vignette: 0.09, grain: 0.04, sharpness: 0.04, monochrome: false,
      shadowTint: [0.02, 0.01, 0.0], highlightTint: [0.06, 0.05, 0.01], channelGain: [1.04, 1.01, 0.96]
    }
  },
  {
    id: 'nikon-vivid',
    name: 'Nikon Vivid',
    shortName: 'N.Vivid',
    brand: 'Nikon',
    subtitle: 'Tương phản vi mô sắc sảo, vàng hổ phách & xanh cobalt sâu',
    badgeColor: '#facc15',
    previewGradient: 'linear-gradient(135deg, #1e3a8a 0%, #eab308 55%, #ef4444 100%)',
    params: {
      exposure: 0.0, contrast: 0.22, saturation: 0.28, vibrance: 0.18,
      temperature: 0.06, tint: -0.02, highlights: 0.02, shadows: -0.08,
      fade: 0.0, vignette: 0.14, grain: 0.04, sharpness: 0.24, monochrome: false,
      shadowTint: [0.0, 0.01, 0.04], highlightTint: [0.05, 0.04, 0.0], channelGain: [1.04, 1.03, 1.0]
    }
  },
  {
    id: 'nikon-dream',
    name: 'Nikon Dream',
    shortName: 'N.Dream',
    brand: 'Nikon',
    subtitle: 'Creative Picture Control: mộng mơ, pastel nhẹ ấm áp',
    badgeColor: '#f472b6',
    previewGradient: 'linear-gradient(135deg, #831843 0%, #f472b6 50%, #fef3c7 100%)',
    params: {
      exposure: 0.08, contrast: -0.14, saturation: -0.1, vibrance: 0.08,
      temperature: 0.16, tint: 0.14, highlights: -0.12, shadows: 0.2,
      fade: 0.12, vignette: 0.12, grain: 0.08, sharpness: -0.14, monochrome: false,
      shadowTint: [0.06, 0.02, 0.06], highlightTint: [0.09, 0.05, 0.04], channelGain: [1.05, 0.99, 1.0]
    }
  },
  {
    id: 'nikon-morning',
    name: 'Nikon Morning',
    shortName: 'N.Morning',
    brand: 'Nikon',
    subtitle: 'Ánh sáng ban mai mát trong, highlight xanh ngọc dịu',
    badgeColor: '#38bdf8',
    previewGradient: 'linear-gradient(135deg, #0369a1 0%, #7dd3fc 52%, #f0f9ff 100%)',
    params: {
      exposure: 0.07, contrast: -0.06, saturation: -0.06, vibrance: 0.1,
      temperature: -0.16, tint: -0.04, highlights: 0.06, shadows: 0.16,
      fade: 0.07, vignette: 0.06, grain: 0.04, sharpness: 0.02, monochrome: false,
      shadowTint: [-0.02, 0.03, 0.08], highlightTint: [0.02, 0.05, 0.07], channelGain: [0.95, 1.02, 1.07]
    }
  }
];

export function getProfileById(id: string): FilmProfile {
  return FILM_PROFILES.find((p) => p.id === id) || FILM_PROFILES[0];
}
