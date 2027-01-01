import { EditAdjustments } from '../types';

export type PromptCategoryId =
  | 'id-photo'
  | 'portrait'
  | 'landscape'
  | 'streetlife'
  | 'food'
  | 'night'
  | 'architecture'
  | 'film';

export interface PromptCategory {
  id: PromptCategoryId;
  label: string;
  icon: string;
}

export interface AIPromptPreset {
  id: string;
  category: PromptCategoryId;
  title: string;
  subtitle: string;
  prompt: string;
  /** Thông số hậu kỳ cục bộ tức thì để dùng ngay cả khi chưa nhập API Key */
  localPatch: Partial<EditAdjustments>;
  /** Hành động bổ sung nếu có (VD: xóa nền / cân sáng / tăng nét) */
  extraAction?: 'auto-enhance' | 'denoise' | 'id-blue-bg' | 'id-white-bg';
}

export const PROMPT_CATEGORIES: PromptCategory[] = [
  { id: 'id-photo', label: 'Ảnh chứng minh', icon: '🪪' },
  { id: 'portrait', label: 'Ảnh chân dung', icon: '👤' },
  { id: 'landscape', label: 'Ảnh phong cảnh', icon: '🏔️' },
  { id: 'streetlife', label: 'Ảnh Streetlife', icon: '🏙️' },
  { id: 'food', label: 'Đồ ăn & Cà phê', icon: '☕' },
  { id: 'night', label: 'Chụp đêm', icon: '🌙' },
  { id: 'architecture', label: 'Kiến trúc', icon: '🏛️' },
  { id: 'film', label: 'Màu phim cổ điển', icon: '🎞️' }
];

export const AI_PROMPT_PRESETS: AIPromptPreset[] = [
  // ───────── 1. ẢNH CHỨNG MINH / ẢNH THẺ ─────────
  {
    id: 'id-cccd-standard',
    category: 'id-photo',
    title: 'Ảnh CCCD / Hộ chiếu chuẩn sáng',
    subtitle: 'Cân sáng đều 2 bên mặt, xóa bóng gắt, da tự nhiên sắc nét',
    prompt:
      'Chỉnh ảnh thẻ căn cước công dân / hộ chiếu chuyên nghiệp: cân bằng ánh sáng đều hai bên khuôn mặt, giảm bóng dưới mắt và cằm, làm mịn da rất nhẹ vẫn giữ nguyên đường nét nhận dạng tự nhiên, cân bằng trắng trung tính chuẩn 5500K, tăng độ rõ nét mắt và tóc.',
    localPatch: {
      exposure: 16,
      contrast: 8,
      shadows: 34,
      highlights: -18,
      temperature: 2,
      saturation: 4,
      sharpness: 22,
      skinSmooth: 24,
      blemishClean: 35,
      eyeBrighten: 22,
      relightEnabled: true,
      relightX: 0.5,
      relightY: 0.25,
      relightIntensity: 48,
      relightWarmth: 2,
      profileId: 'canon-faithful',
      profileIntensity: 65
    }
  },
  {
    id: 'id-white-studio',
    category: 'id-photo',
    title: 'Ảnh thẻ nền trắng tinh (Studio)',
    subtitle: 'Làm sáng sạch phông nền trắng, sáng mặt đều như chụp tiệm',
    prompt:
      'Chỉnh sửa ảnh thẻ hồ sơ nền trắng tinh chuẩn studio: làm sạch và sáng đồng đều phông nền phía sau thành trắng sáng, chiếu sáng mềm dịu trên gương mặt, xóa bóng đổ sau vai, tông da hồng hào tự nhiên.',
    localPatch: {
      exposure: 22,
      contrast: 10,
      highlights: 16,
      shadows: 36,
      temperature: 4,
      skinSmooth: 28,
      blemishClean: 40,
      portraitGlow: 20,
      sharpness: 18,
      relightEnabled: true,
      relightX: 0.5,
      relightY: 0.22,
      relightIntensity: 52,
      relightWarmth: 0
    },
    extraAction: 'id-white-bg'
  },
  {
    id: 'id-blue-visa',
    category: 'id-photo',
    title: 'Ảnh thẻ nền xanh dương 3x4 / 4x6',
    subtitle: 'Tông nền xanh thẻ hồ sơ, cân bằng sáng trang phục & khuôn mặt',
    prompt:
      'Chỉnh sửa ảnh thẻ 3x4 / 4x6 nền xanh dương tiêu chuẩn: đổi phông nền sau gọn gàng sang xanh dương chụp thẻ, giữ viền tóc tự nhiên, làm đều màu da, giảm dầu bóng trên trán và mũi, nét rõ khuôn mặt.',
    localPatch: {
      exposure: 14,
      contrast: 10,
      shadows: 28,
      highlights: -14,
      skinSmooth: 26,
      blemishClean: 38,
      eyeBrighten: 20,
      sharpness: 20,
      profileId: 'canon-portrait',
      profileIntensity: 55
    },
    extraAction: 'id-blue-bg'
  },
  {
    id: 'id-cv-linkedin',
    category: 'id-photo',
    title: 'Ảnh hồ sơ CV / Doanh nhân',
    subtitle: 'Sang trọng, tạo khối ánh sáng Studio nhẹ, tôn thần thái',
    prompt:
      'Retouch ảnh chân dung hồ sơ doanh nhân CV / LinkedIn: ánh sáng mềm hướng 45 độ chuyên nghiệp, da mịn tự nhiên giữ kết cấu thật, mắt sáng rõ thần thái, màu sắc trung tính cao cấp kiểu Canon EOS R5.',
    localPatch: {
      exposure: 10,
      contrast: 14,
      shadows: 20,
      highlights: -16,
      temperature: 8,
      skinSmooth: 34,
      blemishClean: 42,
      eyeBrighten: 32,
      portraitGlow: 26,
      vignette: 16,
      relightEnabled: true,
      relightX: 0.34,
      relightY: 0.24,
      relightIntensity: 56,
      relightWarmth: 10,
      profileId: 'nikon-rich-portrait',
      profileIntensity: 80
    }
  },

  // ───────── 2. ẢNH CHÂN DUNG ─────────
  {
    id: 'portrait-natural-beauty',
    category: 'portrait',
    title: 'Da mịn hồng hào tự nhiên (Canon)',
    subtitle: 'Xóa khuyết điểm nhẹ, giữ lỗ chân lông thật, tông da hồng sáng',
    prompt:
      'Retouch ảnh chân dung tự nhiên cao cấp: làm mịn da giữ chi tiết lỗ chân lông thật, giảm quầng thâm và khuyết điểm nhẹ, làm mắt sáng trong có chiều sâu, áp tông da hồng hào mượt mà phong cách Canon Portrait.',
    localPatch: {
      exposure: 12,
      contrast: 6,
      highlights: -14,
      shadows: 22,
      temperature: 12,
      saturation: 6,
      skinSmooth: 48,
      blemishClean: 55,
      eyeBrighten: 36,
      portraitGlow: 42,
      profileId: 'canon-portrait',
      profileIntensity: 90
    }
  },
  {
    id: 'portrait-golden-hour',
    category: 'portrait',
    title: 'Chân dung nắng chiều hoàng hôn',
    subtitle: 'Ánh nắng vàng nghiêng ấm áp, nổi khối tóc & gò má',
    prompt:
      'Biến ánh sáng ảnh chân dung thành nắng chiều hoàng hôn ấm áp: chiếu nguồn sáng vàng dịu từ góc trên bên phải, nâng vùng tối mềm mại, tông màu phim Kodak Portra 400 lãng mạn và da mịn tự nhiên.',
    localPatch: {
      exposure: 8,
      contrast: 8,
      highlights: -18,
      shadows: 20,
      temperature: 34,
      saturation: 8,
      skinSmooth: 38,
      portraitGlow: 48,
      relightEnabled: true,
      relightX: 0.78,
      relightY: 0.24,
      relightIntensity: 70,
      relightWarmth: 36,
      profileId: 'kodak-portra-400',
      profileIntensity: 90
    }
  },
  {
    id: 'portrait-studio-3d',
    category: 'portrait',
    title: 'Đánh sáng Studio 3D (Cứu ngược sáng)',
    subtitle: 'Cứu khuôn mặt tối khi chụp ngược sáng bằng đèn 3D ảo',
    prompt:
      'Cứu ảnh chân dung bị ngược sáng / tối mặt: bật AI Relighting 3D chiếu sáng đều vào khuôn mặt, kéo vùng tối shadows nhưng vẫn giữ nền trời không bị cháy sáng, da sáng tự nhiên và sắc nét.',
    localPatch: {
      exposure: 14,
      highlights: -36,
      shadows: 46,
      contrast: 10,
      skinSmooth: 32,
      eyeBrighten: 34,
      relightEnabled: true,
      relightX: 0.44,
      relightY: 0.3,
      relightIntensity: 76,
      relightWarmth: 12,
      profileId: 'nikon-rich-portrait',
      profileIntensity: 75
    }
  },
  {
    id: 'portrait-korean-pastel',
    category: 'portrait',
    title: 'Chân dung trong trẻo Hàn Quốc',
    subtitle: 'Ánh sáng dịu, màu pastel trong trẻo, da trắng hồng nhẹ',
    prompt:
      'Chỉnh ảnh chân dung phong cách Hàn Quốc trong trẻo: tăng sáng nhẹ, giảm tương phản gắt, tông màu dịu mát pha hồng đào nhẹ, làm mịn da tự nhiên và tạo hiệu ứng mềm mại kiểu Nikon Dream.',
    localPatch: {
      exposure: 18,
      contrast: -12,
      highlights: -10,
      shadows: 26,
      temperature: 6,
      saturation: -6,
      skinSmooth: 52,
      portraitGlow: 45,
      eyeBrighten: 30,
      profileId: 'nikon-dream',
      profileIntensity: 85
    }
  },

  // ───────── 3. ẢNH PHONG CẢNH ─────────
  {
    id: 'land-velvia-vivid',
    category: 'landscape',
    title: 'Phong cảnh rực rỡ (Fujifilm Velvia)',
    subtitle: 'Bầu trời xanh sâu, cây cối xanh mướt, chi tiết sắc khối',
    prompt:
      'Chỉnh sửa ảnh phong cảnh thiên nhiên hùng vĩ kiểu Fujifilm Velvia: tăng độ sâu mây trời xanh biếc, làm tươi sắc xanh rừng cây và mặt nước, kéo chi tiết vùng sáng và vùng tối cân bằng HDR tự nhiên, tăng độ sắc nét vi mô.',
    localPatch: {
      exposure: 4,
      contrast: 20,
      highlights: -26,
      shadows: 24,
      saturation: 22,
      sharpness: 32,
      vignette: 14,
      profileId: 'fuji-velvia',
      profileIntensity: 95
    }
  },
  {
    id: 'land-golden-sunrise',
    category: 'landscape',
    title: 'Bình minh / Hoàng hôn rực vàng',
    subtitle: 'Tôn ánh mây cam vàng rực rỡ, giữ sâu bóng núi & mặt nước',
    prompt:
      'Tăng vẻ kịch tính cho ảnh phong cảnh bình minh hoặc hoàng hôn: làm ấm rực rỡ vùng mây trời ánh cam vàng, giữ độ sâu bóng núi và phản chiếu mặt nước, cân bằng sáng dịu mắt không gắt.',
    localPatch: {
      exposure: 2,
      contrast: 18,
      highlights: -32,
      shadows: 22,
      temperature: 38,
      saturation: 24,
      sharpness: 24,
      relightEnabled: true,
      relightX: 0.65,
      relightY: 0.35,
      relightIntensity: 58,
      relightWarmth: 40,
      profileId: 'canon-landscape',
      profileIntensity: 80
    }
  },
  {
    id: 'land-dehaze-crisp',
    category: 'landscape',
    title: 'Khử mù sương & Làm trong ảnh',
    subtitle: 'Loại bỏ lớp mờ đục do thời tiết, tăng độ trong và khối mây',
    prompt:
      'Khử sương mù và lớp mờ đục cho ảnh phong cảnh chụp xa: tăng tương phản trung gian, làm sâu màu đen vùng tối, tăng độ trong trẻo và sắc nét rõ ràng các dãy núi, mây trời và đường chân trời.',
    localPatch: {
      exposure: -4,
      contrast: 32,
      highlights: -22,
      shadows: -12,
      temperature: -6,
      saturation: 18,
      sharpness: 38,
      profileId: 'nikon-vivid',
      profileIntensity: 80
    }
  },
  {
    id: 'land-nordic-moody',
    category: 'landscape',
    title: 'Thiên nhiên trầm lạnh Bắc Âu',
    subtitle: 'Xanh rêu trầm, bầu trời lạnh điện ảnh, chiều sâu tĩnh lặng',
    prompt:
      'Chỉnh màu phong cảnh phong cách Bắc Âu trầm lạnh điện ảnh: hạ độ bão hòa màu xanh lá sang xanh rêu trầm, tông lạnh mát ở vùng tối, tạo chiều sâu tĩnh lặng kiểu Sony Creative Look FL.',
    localPatch: {
      exposure: -8,
      contrast: 22,
      highlights: -20,
      shadows: -14,
      temperature: -22,
      saturation: -16,
      vignette: 26,
      profileId: 'sony-fl',
      profileIntensity: 95
    }
  },

  // ───────── 4. ẢNH STREETLIFE (ĐƯỜNG PHỐ) ─────────
  {
    id: 'street-classic-chrome',
    category: 'streetlife',
    title: 'Phóng sự đường phố (Classic Chrome)',
    subtitle: 'Màu trầm phóng sự Fujifilm, bầu trời xanh cyan cổ điển',
    prompt:
      'Chỉnh ảnh đường phố Streetlife phong cách phóng sự Fujifilm Classic Chrome: màu sắc trầm tĩnh tinh tế, giảm độ rực gắt, vùng tối sâu giàu cảm xúc, giữ hạt phim nhẹ tự nhiên.',
    localPatch: {
      exposure: -4,
      contrast: 18,
      highlights: -20,
      shadows: -12,
      temperature: 8,
      saturation: -14,
      grain: 22,
      vignette: 22,
      profileId: 'fuji-classic-chrome',
      profileIntensity: 100
    }
  },
  {
    id: 'street-ricoh-gr',
    category: 'streetlife',
    title: 'Street đậm khối (Ricoh GR Positive)',
    subtitle: 'Tương phản mạnh, màu đậm sâu, cực chất ảnh đời thường',
    prompt:
      'Áp phong cách ảnh đường phố Ricoh GR Positive Film: tương phản sâu sắc nét, tối góc điện ảnh nhẹ để tập trung chủ thể, màu đỏ và vàng nổi bật trên nền bóng đổ đậm.',
    localPatch: {
      exposure: -6,
      contrast: 30,
      highlights: -14,
      shadows: -24,
      saturation: 12,
      sharpness: 30,
      grain: 20,
      vignette: 34,
      profileId: 'ricoh-gr-positive',
      profileIntensity: 100
    }
  },
  {
    id: 'street-acros-bw',
    category: 'streetlife',
    title: 'Đen trắng nghệ thuật (ACROS +R)',
    subtitle: 'Tương phản ánh sáng & bóng đổ mạnh, hạt phim sắc sảo',
    prompt:
      'Chuyển ảnh Streetlife sang đen trắng nghệ thuật Fujifilm ACROS: tạo độ tương phản ánh sáng và bóng đổ giàu kịch tính, chuyển sắc xám mượt mà và thêm hạt phim cổ điển.',
    localPatch: {
      exposure: 2,
      contrast: 34,
      highlights: 10,
      shadows: -22,
      sharpness: 26,
      grain: 28,
      vignette: 28,
      profileId: 'fuji-acros',
      profileIntensity: 100
    }
  },
  {
    id: 'street-cyber-teal',
    category: 'streetlife',
    title: 'Phố đêm điện ảnh (Teal & Orange)',
    subtitle: 'Tách màu xanh ngọc & đèn cam ấm kiểu phim Wong Kar-wai',
    prompt:
      'Chỉnh ảnh đường phố ban đêm phong cách điện ảnh Hồng Kông / Teal & Orange: ánh đèn bảng hiệu cam vàng nổi bật, vùng tối chuyển xanh teal sâu hút mắt, độ tương phản điện ảnh.',
    localPatch: {
      exposure: 4,
      contrast: 22,
      highlights: -26,
      shadows: 12,
      temperature: 6,
      saturation: 16,
      vignette: 28,
      profileId: 'cine-teal-orange',
      profileIntensity: 100
    }
  },

  // ───────── 5. ĐỒ ĂN & CÀ PHÊ ─────────
  {
    id: 'food-warm-cafe',
    category: 'food',
    title: 'Cà phê & Đồ ăn ấm áp ngon mắt',
    subtitle: 'Tăng sắc nâu ấm, rõ kết cấu món ăn, sáng nổi khối',
    prompt:
      'Chỉnh ảnh đồ ăn và cà phê hấp dẫn: tông ấm nhẹ làm nổi màu vàng nâu món ăn, tăng độ sắc nét kết cấu bề mặt, làm sáng vùng tối dịu mắt và giữ màu tự nhiên không bị bệt.',
    localPatch: {
      exposure: 12,
      contrast: 14,
      highlights: -14,
      shadows: 24,
      temperature: 22,
      saturation: 18,
      sharpness: 28,
      vignette: 14,
      profileId: 'fuji-provia',
      profileIntensity: 80
    }
  },
  {
    id: 'food-minimal-bright',
    category: 'food',
    title: 'Góc bàn sáng trong tối giản',
    subtitle: 'Sáng sạch kiểu tạp chí ẩm thực, màu sắc trung thực',
    prompt:
      'Chỉnh ảnh ẩm thực phong cách tạp chí tối giản: ánh sáng trắng trong trẻo, tăng sáng nhẹ, màu sắc nguyên bản tinh tế và nổi bật độ tươi của nguyên liệu.',
    localPatch: {
      exposure: 20,
      contrast: 6,
      highlights: -10,
      shadows: 28,
      temperature: 4,
      saturation: 10,
      sharpness: 22,
      profileId: 'canon-faithful',
      profileIntensity: 75
    }
  },

  // ───────── 6. CHỤP ĐÊM ─────────
  {
    id: 'night-clean-rescue',
    category: 'night',
    title: 'Cứu ảnh đêm thiếu sáng & Khử nhiễu',
    subtitle: 'Mở sáng vùng tối sạch hạt, giữ đèn đường không bị cháy',
    prompt:
      'Cứu ảnh chụp đêm thiếu sáng: khử nhiễu hạt bằng AI, kéo sáng vùng tối rõ chi tiết nhưng giảm cháy sáng ở bóng đèn và bảng hiệu, cân bằng màu đêm chân thực.',
    localPatch: {
      exposure: 24,
      contrast: 12,
      highlights: -42,
      shadows: 48,
      temperature: -4,
      saturation: 8,
      sharpness: 18,
      denoiseStrength: 75,
      profileId: 'sony-scinetone',
      profileIntensity: 75
    },
    extraAction: 'denoise'
  },
  {
    id: 'night-neon-bokeh',
    category: 'night',
    title: 'Đêm phố Neon lung linh',
    subtitle: 'Màu đèn đêm rực sâu, nền trời đen tuyền OLED sạch nhiễu',
    prompt:
      'Tối ưu ảnh chụp phố đêm đèn neon: giữ nền trời đen sâu sạch nhiễu, làm rực rỡ ánh đèn neon và phản chiếu mặt đường ướt, sắc nét các chi tiết chính.',
    localPatch: {
      exposure: 6,
      contrast: 26,
      highlights: -28,
      shadows: -8,
      saturation: 26,
      sharpness: 24,
      profileId: 'sony-vv',
      profileIntensity: 85
    }
  },

  // ───────── 7. KIẾN TRÚC & NỘI THẤT ─────────
  {
    id: 'arch-clean-interior',
    category: 'architecture',
    title: 'Nội thất & Kiến trúc sáng chuẩn',
    subtitle: 'Cân bằng trắng chuẩn xác, sáng đều góc phòng, sắc nét đường thẳng',
    prompt:
      'Chỉnh sửa ảnh kiến trúc và nội thất chuyên nghiệp: cân bằng sáng đều giữa cửa sổ sáng và góc phòng tối, loại bỏ ám vàng đèn trong nhà, tăng độ sắc nét đường nét kiến trúc.',
    localPatch: {
      exposure: 14,
      contrast: 12,
      highlights: -34,
      shadows: 38,
      temperature: -10,
      saturation: 6,
      sharpness: 34,
      profileId: 'nikon-morning',
      profileIntensity: 60
    }
  },

  // ───────── 8. MÀU PHIM CỔ ĐIỂN ─────────
  {
    id: 'film-classic-neg-retro',
    category: 'film',
    title: 'Hoài niệm Nhật Bản (Classic Neg)',
    subtitle: 'Tông phim nhựa Superia xanh ngọc ấm, đậm chất retro',
    prompt:
      'Áp chất ảnh phim nhựa Nhật Bản Fujifilm Classic Neg: vùng tối ngả xanh ngọc cổ điển, vùng sáng ấm nhẹ, tương phản mộc mạc và thêm hạt phim 35mm chân thực.',
    localPatch: {
      exposure: 2,
      contrast: 16,
      highlights: -16,
      shadows: -8,
      temperature: 12,
      grain: 34,
      vignette: 20,
      profileId: 'fuji-classic-neg',
      profileIntensity: 100
    }
  },
  {
    id: 'film-eterna-cinema',
    category: 'film',
    title: 'Khung hình điện ảnh (ETERNA)',
    subtitle: 'Màu phim điện ảnh dịu nhẹ, shadow mềm mại đầy cảm xúc',
    prompt:
      'Biến bức ảnh thành khung hình cắt ra từ phim điện ảnh với màu Fujifilm ETERNA: hạ tương phản gắt, nâng nhẹ vùng tối mờ filmic, tông màu dịu sâu giàu cảm xúc.',
    localPatch: {
      exposure: 4,
      contrast: -8,
      highlights: -24,
      shadows: 20,
      grain: 24,
      vignette: 22,
      profileId: 'fuji-eterna',
      profileIntensity: 100
    }
  }
];
