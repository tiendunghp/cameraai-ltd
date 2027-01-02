import { BackgroundPresetId, CameraMode, PoseCategoryId, SeasonEffect } from '../types';
import { parseBackgroundCommand, parseSeasonCommand } from './liveEffects';

export interface CameraVoiceAction {
  summary: string;
  capturePhoto?: boolean;
  startVideo?: boolean;
  stopVideo?: boolean;
  flipCamera?: boolean;
  toggleFlash?: boolean;
  setMode?: CameraMode;
  setSeason?: SeasonEffect;
  setBackground?: BackgroundPresetId;
  setProfileId?: string;
  setZoom?: number;
  setTracking?: boolean;
  setPoseCategory?: PoseCategoryId | 'off';
  setMechanicalRing?: boolean;
  setSports60fps?: boolean;
  setNightography?: boolean;
  setCipa?: boolean;
  setAutoFraming?: boolean;
  setRawMultiFrame?: boolean;
  openSettings?: boolean;
  openGallery?: boolean;
  openFlagshipHub?: boolean;
}

/**
 * Bộ hiểu câu lệnh giọng nói TOÀN DIỆN (Tiếng Việt & Tiếng Anh) cho toàn bộ CameraAi.LTD:
 * Chụp ảnh, quay phim, đổi camera, đổi 4 mùa, đổi nền AI, đổi màu 7 hãng, tạo dáng,
 * bật bám mắt AI, zoom tiêu cự, bật 4 Hãng Flagship (vòng xoay, 60fps, Nightography, RAW đa khung).
 */
/** Tách từ khóa kết thúc lệnh "Hết" / "Xong rồi" / "Thực thi" ở cuối câu nói */
export function stripVoiceEndTrigger(rawText: string): { text: string; triggered: boolean } {
  const trimmed = rawText.trim();
  const endRe = /(?:^|\s)(hết|hết rồi|xong rồi|thực thi|ok chạy|chạy ngay)\s*[.!?…]*$/i;
  if (endRe.test(trimmed)) {
    return {
      text: trimmed.replace(endRe, '').trim(),
      triggered: true
    };
  }
  return { text: trimmed, triggered: false };
}

export function parseGlobalCameraVoiceCommand(rawText: string): CameraVoiceAction {
  const text = stripVoiceEndTrigger(rawText).text;
  const low = text.toLowerCase();
  const action: CameraVoiceAction = { summary: '' };
  const notes: string[] = [];

  // 1. Chụp ảnh / Quay phim / Đảo camera / Flash
  if (/(dừng quay|ngừng quay|tắt quay|stop record|stop video)/.test(low)) {
    action.stopVideo = true;
    notes.push('Dừng quay phim');
  } else if (/(quay phim|quay video|bắt đầu quay|record video|start record)/.test(low)) {
    action.setMode = 'VIDEO';
    action.startVideo = true;
    notes.push('Bắt đầu quay phim');
  } else if (/(chụp ảnh|chụp ngay|bấm chụp|chụp đi|take photo|shoot|capture|cheese)/.test(low)) {
    action.capturePhoto = true;
    notes.push('Chụp ảnh ngay');
  }

  if (/(đổi camera|đảo camera|camera trước|camera sau|selfie|lật camera|flip camera)/.test(low)) {
    action.flipCamera = true;
    notes.push('Đảo camera trước/sau');
  }
  if (/(đèn flash|bật flash|tắt flash|flash)/.test(low)) {
    action.toggleFlash = true;
    notes.push('Chuyển trạng thái đèn Flash');
  }

  // 2. Chế độ 4 Mùa AI
  const parsedSeason = parseSeasonCommand(low);
  if (parsedSeason) {
    action.setSeason = parsedSeason;
    if (parsedSeason !== 'none') action.setMode = 'SEASONS';
    const labelMap: Record<SeasonEffect, string> = {
      none: 'Tắt hiệu ứng 4 mùa',
      spring: 'Mùa Xuân (hoa anh đào)',
      summer: 'Mùa Hè (nắng & hoa phượng)',
      autumn: 'Mùa Thu (lá phong bám bề mặt)',
      winter: 'Mùa Đông (tuyết rơi bám chủ thể)'
    };
    notes.push(labelMap[parsedSeason]);
  }

  // 3. Chế độ Xóa phông / Studio AI / Chụp ảnh
  if (/(xóa phông|xoá phông|chân dung|bokeh|portrait)/.test(low)) {
    action.setMode = 'PORTRAIT';
    notes.push('Chế độ Xóa phông Bokeh');
  } else if (/(mở studio|chỉnh ảnh|sửa ảnh|studio ai)/.test(low)) {
    action.setMode = 'AI STUDIO';
    notes.push('Chế độ Studio AI');
  } else if (/(thư viện|kho ảnh|xem ảnh|gallery)/.test(low)) {
    action.openGallery = true;
    notes.push('Mở Thư viện ảnh');
  } else if (/(cài đặt|settings|khóa api|api key)/.test(low)) {
    action.openSettings = true;
    notes.push('Mở Cài đặt');
  }

  // 4. Đổi nền trực tiếp trên màn hình chụp (hiểu cả câu "đổi nền...", "thay phông...", "đổi cảnh..." HOẶC nói trực tiếp tên bối cảnh!)
  const wantsBackground =
    /(nền|background|phông|bối cảnh|đổi cảnh|thay cảnh|biển hoàng hôn|phố đêm|tokyo|paris|đà lạt|rừng thông|núi tuyết|quán cà phê|studio trắng|ảnh thẻ)/.test(
      low
    );
  if (wantsBackground) {
    const bg = parseBackgroundCommand(low);
    if (bg) {
      action.setBackground = bg.id;
      notes.push(`Đổi nền trực tiếp: ${bg.label}`);
    }
  }

  // 5. Tracking AI Bám mắt (Eye-AF)
  if (/(tắt bám mắt|tắt tracking|tắt theo dõi)/.test(low)) {
    action.setTracking = false;
    notes.push('Tắt Bám mắt AI');
  } else if (/(bám mắt|tracking|theo dõi mắt|eye af)/.test(low)) {
    action.setTracking = true;
    notes.push('Bật Bám mắt AI (Eye-AF)');
  }

  // 6. Hướng dẫn tạo dáng 5 chủ đề
  if (/(tắt tạo dáng|bỏ tạo dáng|ẩn tạo dáng)/.test(low)) {
    action.setPoseCategory = 'off';
    notes.push('Tắt khung Tạo dáng');
  } else if (/(tạo dáng|dáng đứng|dáng ngồi|chụp với hoa|cầu thang|nhóm tập thể|pose)/.test(low)) {
    if (/(ngồi|sitting)/.test(low)) {
      action.setPoseCategory = 'sitting';
      notes.push('Tạo dáng ngồi');
    } else if (/(hoa|flower)/.test(low)) {
      action.setPoseCategory = 'flowers';
      notes.push('Tạo dáng chụp với hoa');
    } else if (/(cầu thang|stairs)/.test(low)) {
      action.setPoseCategory = 'stairs';
      notes.push('Tạo dáng cầu thang');
    } else if (/(nhóm|tập thể|group)/.test(low)) {
      action.setPoseCategory = 'group';
      notes.push('Tạo dáng nhóm tập thể');
    } else {
      action.setPoseCategory = 'standing';
      notes.push('Tạo dáng đứng');
    }
  }

  // 7. Màu giả lập 7 hãng (Fujifilm, Leica, Street, Canon, Sony, Nikon, Tự nhiên)
  if (/(leica|lai ca)/.test(low)) {
    action.setProfileId = /(đen trắng|mono)/.test(low) ? 'leica-monochrome-hc' : 'leica-classic';
    notes.push('Màu máy ảnh Leica');
  } else if (/(fuji|fujifilm|classic chrome|chrome)/.test(low)) {
    action.setProfileId = /(velvia|rực)/.test(low)
      ? 'fuji-velvia'
      : /(acros|đen trắng)/.test(low)
        ? 'fuji-acros'
        : /(neg|cổ)/.test(low)
          ? 'fuji-classic-neg'
          : 'fuji-classic-chrome';
    notes.push('Màu Fujifilm');
  } else if (/(street|đường phố|ricoh|neon|800t|portra)/.test(low)) {
    action.setProfileId = /(neon)/.test(low)
      ? 'street-neon-night'
      : /(portra)/.test(low)
        ? 'kodak-portra-400'
        : 'ricoh-gr-positive';
    notes.push('Màu Streetlife');
  } else if (/(canon)/.test(low)) {
    action.setProfileId = 'canon-portrait';
    notes.push('Màu Canon chân dung');
  } else if (/(sony|alpha|cinetone)/.test(low)) {
    action.setProfileId = /(cinetone|điện ảnh)/.test(low) ? 'sony-scinetone' : 'sony-fl';
    notes.push('Màu Sony Alpha');
  } else if (/(nikon)/.test(low)) {
    action.setProfileId = 'nikon-rich-portrait';
    notes.push('Màu Nikon');
  } else if (/(đen trắng|trắng đen|monochrome)/.test(low)) {
    action.setProfileId = 'fuji-acros';
    notes.push('Màu đen trắng ACROS');
  } else if (/(tự nhiên|natural|màu gốc)/.test(low)) {
    action.setProfileId = 'natural-zero';
    notes.push('Màu Tự nhiên');
  }

  // 8. Zoom & Tiêu cự (0.5x, 1x, 2x, 3x, 5x, 35mm, 85mm, 200mm, 400mm)
  if (/(400\s*mm)/.test(low)) {
    action.setZoom = 16.0;
    notes.push('Tele ZEISS 400mm');
  } else if (/(200\s*mm)/.test(low)) {
    action.setZoom = 8.33;
    notes.push('Tele ZEISS 200mm');
  } else if (/(85\s*mm)/.test(low)) {
    action.setZoom = 3.54;
    notes.push('Tiêu cự chân dung 85mm');
  } else if (/(35\s*mm)/.test(low)) {
    action.setZoom = 1.46;
    notes.push('Tiêu cự 35mm');
  } else if (/(0\.5x|góc rộng|siêu rộng|16\s*mm)/.test(low)) {
    action.setZoom = 0.5;
    notes.push('Ống kính góc siêu rộng 0.5x');
  } else if (/(5x|zoom 5)/.test(low)) {
    action.setZoom = 5.0;
    notes.push('Zoom 5x');
  } else if (/(3x|zoom 3)/.test(low)) {
    action.setZoom = 3.0;
    notes.push('Zoom 3x');
  } else if (/(2x|zoom 2)/.test(low)) {
    action.setZoom = 2.0;
    notes.push('Zoom 2x');
  } else if (/(1x|zoom 1)/.test(low)) {
    action.setZoom = 1.0;
    notes.push('Ống kính chuẩn 1x');
  }

  // 9. Camera AI 4 Hãng Flagship (vivo, Xiaomi, Sony, Samsung)
  if (/(vòng xoay|cơ học|xiaomi)/.test(low)) {
    action.setMechanicalRing = !/(tắt|ẩn)/.test(low);
    notes.push(action.setMechanicalRing ? 'Bật Vòng xoay cơ học Xiaomi' : 'Tắt Vòng xoay cơ học');
  }
  if (/(thể thao|60\s*fps|vivo)/.test(low)) {
    action.setSports60fps = !/(tắt)/.test(low);
    notes.push(action.setSports60fps ? 'Bật Chụp thể thao 60fps vivo' : 'Tắt Thể thao 60fps');
  }
  if (/(quay đêm|nightography|chụp đêm|samsung)/.test(low)) {
    action.setNightography = !/(tắt)/.test(low);
    notes.push(action.setNightography ? 'Bật Nightography F1.4 Samsung' : 'Tắt Nightography');
  }
  if (/(chống rung|cipa|gimbal)/.test(low)) {
    action.setCipa = !/(tắt)/.test(low);
    notes.push(action.setCipa ? 'Bật Chống rung CIPA 7.0' : 'Tắt Chống rung CIPA');
  }
  if (/(auto framing|tự căn khung|căn khung)/.test(low)) {
    action.setAutoFraming = !/(tắt)/.test(low);
    notes.push(action.setAutoFraming ? 'Bật Auto Framing Sony' : 'Tắt Auto Framing');
  }
  if (/(raw đa khung|đa khung)/.test(low)) {
    action.setRawMultiFrame = !/(tắt)/.test(low);
    notes.push(action.setRawMultiFrame ? 'Bật RAW Đa khung Sony' : 'Tắt RAW Đa khung');
  }
  if (/(4 hãng|flagship)/.test(low)) {
    action.openFlagshipHub = true;
    notes.push('Mở Trung tâm 4 Hãng AI');
  }

  action.summary =
    notes.length > 0
      ? notes.join(' • ')
      : `Chưa khớp lệnh "${text}" — thử nói: Chụp ảnh, Mùa đông, Màu Leica, Xóa phông, Zoom 85mm...`;

  return action;
}

export interface SpeechSessionHandle {
  stop: () => void;
}

export function isWebSpeechSupported(): boolean {
  const w = window as unknown as {
    SpeechRecognition?: unknown;
    webkitSpeechRecognition?: unknown;
  };
  return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
}

interface WebSpeechRecognitionResultEvent {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: {
      isFinal: boolean;
      [index: number]: { transcript: string };
    };
  };
}

interface WebSpeechRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((e: WebSpeechRecognitionResultEvent) => void) | null;
  onerror: ((e: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

/**
 * Khởi chạy nhận diện giọng nói tiếng Việt (`vi-VN`) chuẩn trên Safari iOS & Chrome/Edge.
 * - Nói chữ "Hết" ở cuối câu -> THỰC THI NGAY LẬP TỨC không cần bấm Enter!
 * - Hoặc ngừng nói 1.5 giây -> tự động thực thi lệnh ngay!
 */
export function startVietnameseVoiceRecognition(callbacks: {
  onInterim?: (text: string) => void;
  onFinal: (text: string) => void;
  onError: (msg: string) => void;
  onEnd?: () => void;
}): SpeechSessionHandle | null {
  const w = window as unknown as {
    SpeechRecognition?: new () => WebSpeechRecognition;
    webkitSpeechRecognition?: new () => WebSpeechRecognition;
  };
  const SpeechRec = w.SpeechRecognition || w.webkitSpeechRecognition;
  if (!SpeechRec) {
    callbacks.onError('Trình duyệt không hỗ trợ Web Speech — bạn có thể gõ nhanh lệnh bên dưới');
    return null;
  }

  try {
    const rec = new SpeechRec();
    rec.lang = 'vi-VN';
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 1;

    let accumulated = '';
    let executed = false;
    let silenceTimer: number | null = null;

    const clearSilence = () => {
      if (silenceTimer !== null) {
        window.clearTimeout(silenceTimer);
        silenceTimer = null;
      }
    };

    const commitNow = (raw: string) => {
      if (executed) return;
      const cleaned = stripVoiceEndTrigger(raw).text;
      if (!cleaned) return;
      executed = true;
      clearSilence();
      try {
        rec.stop();
      } catch {
        // ignore
      }
      callbacks.onFinal(cleaned);
    };

    rec.onresult = (e: WebSpeechRecognitionResultEvent) => {
      if (executed) return;
      let fullText = '';
      for (let i = 0; i < e.results.length; i++) {
        const res = e.results[i];
        const seg = res[0]?.transcript || '';
        fullText += (fullText ? ' ' : '') + seg;
      }
      accumulated = fullText.trim();
      if (!accumulated) return;

      callbacks.onInterim?.(accumulated);

      // 1. Phát hiện từ khóa kết thúc "Hết" -> thực thi ngay lập tức không cần Enter!
      const triggerCheck = stripVoiceEndTrigger(accumulated);
      if (triggerCheck.triggered && triggerCheck.text.length > 0) {
        commitNow(accumulated);
        return;
      }

      // 2. Hoặc tự động thực thi sau 1.5 giây im lặng kể từ từ cuối cùng
      clearSilence();
      silenceTimer = window.setTimeout(() => {
        commitNow(accumulated);
      }, 1500);
    };

    rec.onerror = (e: { error?: string }) => {
      clearSilence();
      if (executed) return;
      const code = e?.error || '';
      if (code === 'not-allowed' || code === 'service-not-allowed') {
        callbacks.onError('Chưa bật quyền Micro trên trình duyệt — hãy cấp quyền Micro hoặc gõ lệnh');
      } else if (code === 'no-speech') {
        callbacks.onError('Chưa nghe thấy giọng nói — hãy bấm Micro và nói lệnh + "Hết"');
      } else {
        callbacks.onError('Không thu được giọng nói — bạn có thể chạm chọn lệnh nhanh hoặc gõ chữ');
      }
    };

    rec.onend = () => {
      clearSilence();
      if (!executed && accumulated.trim()) {
        commitNow(accumulated);
      }
      callbacks.onEnd?.();
    };

    rec.start();
    return {
      stop: () => {
        clearSilence();
        if (!executed && accumulated.trim()) {
          commitNow(accumulated);
        } else {
          try {
            rec.stop();
          } catch {
            // ignore
          }
        }
      }
    };
  } catch {
    callbacks.onError('Không thể khởi động Micro lúc này');
    return null;
  }
}
