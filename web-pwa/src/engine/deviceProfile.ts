export interface AdaptiveDeviceCapabilities {
  tier: 'pro' | 'legacy';
  modelLabel: string;
  chipLabel: string;
  lenses: { label: string; zoom: number; mm: string }[];
  supportsProRAW48MP: boolean;
  supportsAppleLog: boolean;
  supportsCameraControl: boolean;
  aiEngineLabel: string;
}

export function detectDeviceCapabilities(
  override: 'auto' | 'legacy' | 'pro' = 'auto'
): AdaptiveDeviceCapabilities {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const isIPhone = /iPhone/i.test(ua);
  const screenH = typeof window !== 'undefined' ? Math.max(window.screen.width, window.screen.height) : 852;

  let tier: 'pro' | 'legacy' = 'pro';
  if (override === 'legacy') {
    tier = 'legacy';
  } else if (override === 'pro') {
    tier = 'pro';
  } else if (isIPhone && screenH <= 844) {
    // Typical iPhone 11 / 12 / 13 / 14 standard screen dimensions
    tier = 'legacy';
  }

  if (tier === 'legacy') {
    return {
      tier: 'legacy',
      modelLabel: isIPhone ? 'iPhone (Thích ứng A13–A15)' : 'Cấu hình iPhone 11 / 12 / 13',
      chipLabel: 'AI Nhẹ trên máy',
      lenses: [
        { label: '0.5', zoom: 0.5, mm: '13mm' },
        { label: '1x', zoom: 1.0, mm: '26mm' },
        { label: '2x', zoom: 2.0, mm: '52mm' }
      ],
      supportsProRAW48MP: false,
      supportsAppleLog: false,
      supportsCameraControl: false,
      aiEngineLabel: 'AI Thích ứng nhẹ (Tăng nét zoom + HDR tự nhiên)'
    };
  }

  return {
    tier: 'pro',
    modelLabel: isIPhone ? 'iPhone Pro / Pro Max' : 'Cấu hình iPhone 16 Pro Max',
    chipLabel: 'Nhân AI A18 Pro',
    lenses: [
      { label: '0.5', zoom: 0.5, mm: '13mm' },
      { label: '1x', zoom: 1.0, mm: '24mm' },
      { label: '2x', zoom: 2.0, mm: '48mm' },
      { label: '5x', zoom: 5.0, mm: '120mm' }
    ],
    supportsProRAW48MP: true,
    supportsAppleLog: true,
    supportsCameraControl: true,
    aiEngineLabel: 'AI Chuyên sâu trên máy (ProRAW 48MP + Video Log)'
  };
}
