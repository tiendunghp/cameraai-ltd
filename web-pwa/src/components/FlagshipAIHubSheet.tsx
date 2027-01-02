import React, { useState } from 'react';
import { Camera, Cpu, ShieldCheck, Sparkles, Wand2, X } from 'lucide-react';
import { CaptureFormat, FlagshipAISettings } from '../types';
import { Haptics } from '../engine/haptics';

type FlagshipTab = 'vivo' | 'xiaomi' | 'sony' | 'samsung';

interface FlagshipAIHubSheetProps {
  flagship: FlagshipAISettings;
  hapticsEnabled: boolean;
  onUpdate: (next: FlagshipAISettings) => void;
  onQuickZoom: (zoom: number, toast: string) => void;
  onSelectFormat: (fmt: CaptureFormat) => void;
  onClose: () => void;
}

export const FlagshipAIHubSheet: React.FC<FlagshipAIHubSheetProps> = ({
  flagship,
  hapticsEnabled,
  onUpdate,
  onQuickZoom,
  onSelectFormat,
  onClose
}) => {
  const [tab, setTab] = useState<FlagshipTab>('vivo');

  const toggle = (key: keyof FlagshipAISettings) => {
    Haptics.dialTick(hapticsEnabled);
    onUpdate({ ...flagship, [key]: !flagship[key] });
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 65,
        background: 'rgba(0,0,0,0.6)',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'flex-end'
      }}
      onClick={onClose}
    >
      <div
        className="glass-sheet no-scrollbar"
        style={{
          borderTopLeftRadius: 24,
          borderTopRightRadius: 24,
          padding: '12px 14px max(16px, env(safe-area-inset-bottom))',
          display: 'flex',
          flexDirection: 'column',
          gap: 11,
          maxHeight: '82vh',
          overflowY: 'auto'
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          style={{
            width: 36,
            height: 4,
            borderRadius: 99,
            background: 'rgba(255,255,255,0.22)',
            margin: '0 auto 2px'
          }}
        />

        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 14.5, fontWeight: 800 }}>
            <Cpu size={16} color="#f5b82e" />
            <span>Camera AI 4 Hãng Flagship</span>
          </div>
          <button
            onClick={onClose}
            style={{
              width: 30,
              height: 30,
              borderRadius: '50%',
              border: '1px solid rgba(255,255,255,0.14)',
              background: 'rgba(255,255,255,0.08)',
              color: '#fff',
              display: 'grid',
              placeItems: 'center',
              cursor: 'pointer',
              flexShrink: 0
            }}
          >
            <X size={15} />
          </button>
        </div>

        {/* 4 Brand Tabs (equal 4-column grid, zero text clipping) */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 5 }}>
          {(
            [
              { id: 'vivo', label: 'vivo X300', accent: '#38bdf8' },
              { id: 'xiaomi', label: 'Xiaomi 17', accent: '#f97316' },
              { id: 'sony', label: 'Sony 1 VIII', accent: '#a855f7' },
              { id: 'samsung', label: 'Galaxy S26', accent: '#34d399' }
            ] as const
          ).map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => {
                  Haptics.dialTick(hapticsEnabled);
                  setTab(item.id);
                }}
                style={{
                  padding: '8px 3px',
                  borderRadius: 11,
                  border: active ? `1px solid ${item.accent}` : '1px solid rgba(255,255,255,0.12)',
                  background: active ? `${item.accent}24` : 'rgba(255,255,255,0.04)',
                  color: active ? '#fff' : 'rgba(255,255,255,0.68)',
                  fontSize: 10.6,
                  fontWeight: 700,
                  whiteSpace: 'nowrap',
                  cursor: 'pointer'
                }}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        {/* TAB 1: vivo X300 Ultra */}
        {tab === 'vivo' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={heroBannerStyle('#38bdf8')}>
              <strong>vivo X300 Ultra — VS1+ &amp; BlueImage 200MP</strong>
              <span>Bắt nét chuyển động 60fps, màu đa phổ chuẩn xác &amp; chống rung gimbal CIPA 7.0.</span>
            </div>

            <FlagshipToggleRow
              title="Chip BlueImage & VS1+ (Màu đa phổ 200MP)"
              sub="Tăng dải tương phản HDR, độ chuẩn màu tự nhiên & vi tương phản sắc nét."
              active={flagship.vivoBlueImage}
              accent="#38bdf8"
              onToggle={() => toggle('vivoBlueImage')}
            />
            <FlagshipToggleRow
              title="Chụp thể thao siêu nét 60fps"
              sub="Tự động khóa màn trập tốc độ cao, chụp liên thanh & lọc khung hình nét nhất chống nhòe."
              active={flagship.vivoSports60fps}
              accent="#38bdf8"
              onToggle={() => toggle('vivoSports60fps')}
            />
            <FlagshipToggleRow
              title="Chống rung gimbal chuẩn CIPA 7.0 (3°)"
              sub="Ổn định khung hình cực chắc tay khi chụp hoặc quay tele xa 200mm–400mm."
              active={flagship.vivoCipaStabilizer}
              accent="#38bdf8"
              onToggle={() => toggle('vivoCipaStabilizer')}
            />

            <div style={focalStripBoxStyle}>
              <div style={{ fontSize: 11, fontWeight: 700, color: '#bae6fd', marginBottom: 6 }}>
                Tiêu cự nhanh ZEISS G2 (35mm • 85mm • 200mm • 400mm)
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6 }}>
                {[
                  { label: '35mm', zoom: 1.46, note: 'Chính 200MP' },
                  { label: '85mm', zoom: 3.54, note: 'Tele chân dung' },
                  { label: '200mm', zoom: 8.33, note: 'ZEISS Tele' },
                  { label: '400mm', zoom: 16.0, note: 'ZEISS G2 Siêu xa' }
                ].map((f) => (
                  <button
                    key={f.label}
                    onClick={() => {
                      onQuickZoom(f.zoom, `vivo ZEISS ${f.label} (${f.note})`);
                      onClose();
                    }}
                    style={focalChipBtn}
                  >
                    <span className="mono-num" style={{ fontWeight: 800, color: '#38bdf8' }}>{f.label}</span>
                    <span style={{ fontSize: 9.2, color: 'rgba(255,255,255,0.62)' }}>{f.note}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: Xiaomi 17 Ultra */}
        {tab === 'xiaomi' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={heroBannerStyle('#f97316')}>
              <strong>Xiaomi 17 Ultra — HyperAI &amp; Vòng xoay cơ học</strong>
              <span>Xử lý chỉnh sửa ảnh/video ngay trên máy bảo mật, kết hợp vòng xoay cơ học chỉnh nhanh.</span>
            </div>

            <FlagshipToggleRow
              title="HyperAI Cục bộ (HyperOS 3 On-Device)"
              sub="Chỉnh sửa ảnh & áp màu video ngay trên máy, không cần mạng, nhanh gọn & bảo mật."
              active={flagship.xiaomiHyperAI}
              accent="#f97316"
              onToggle={() => toggle('xiaomiHyperAI')}
            />
            <FlagshipToggleRow
              title="Vòng xoay cơ học quanh khung"
              sub="Hiện vòng xoay cơ học có rung haptic ngay vùng ngón cái để chỉnh nhanh Tiêu cự, EV & WB."
              active={flagship.xiaomiMechanicalRing}
              accent="#f97316"
              onToggle={() => toggle('xiaomiMechanicalRing')}
            />

            <div style={focalStripBoxStyle}>
              <div style={{ fontSize: 11, fontWeight: 700, color: '#fed7aa', marginBottom: 6 }}>
                Tele 200MP chuyên dụng (Zoom quang 3.2x – 4.3x)
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
                {[
                  { label: '3.2x (75mm)', zoom: 3.2 },
                  { label: '3.7x (90mm)', zoom: 3.7 },
                  { label: '4.3x (105mm)', zoom: 4.3 }
                ].map((f) => (
                  <button
                    key={f.label}
                    onClick={() => {
                      onQuickZoom(f.zoom, `Xiaomi Tele 200MP • ${f.label}`);
                      onClose();
                    }}
                    style={focalChipBtn}
                  >
                    <span className="mono-num" style={{ fontWeight: 800, color: '#fb923c' }}>{f.label}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: Sony Xperia 1 VIII */}
        {tab === 'sony' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={heroBannerStyle('#a855f7')}>
              <strong>Sony Xperia 1 VIII — Trợ lý sáng tạo Alpha</strong>
              <span>Nhận diện cảnh &amp; gợi ý Creative Look 1 chạm, RAW đa khung 16/24/70mm &amp; Auto Framing.</span>
            </div>

            <FlagshipToggleRow
              title="AI Camera Assistant (Xperia Intelligence)"
              sub="Tự phân tích ánh sáng & chủ thể để gợi ý sẵn Creative Look, tiêu cự & xóa phông — chạm áp dụng ngay."
              active={flagship.sonyAlphaAssistant}
              accent="#a855f7"
              onToggle={() => toggle('sonyAlphaAssistant')}
            />
            <FlagshipToggleRow
              title="Xử lý đa khung hình RAW (16 / 24 / 70mm)"
              sub="Gộp nhiều khung hình liên tiếp khử nhiễu đêm & mở rộng dải HDR không cháy sáng, không bệt tối."
              active={flagship.sonyRawMultiFrame}
              accent="#a855f7"
              onToggle={() => {
                const nextVal = !flagship.sonyRawMultiFrame;
                Haptics.dialTick(hapticsEnabled);
                onUpdate({ ...flagship, sonyRawMultiFrame: nextVal });
                if (nextVal) onSelectFormat('RAW Đa khung AI');
              }}
            />
            <FlagshipToggleRow
              title="Tự động căn khung hình (Auto Framing)"
              sub="AI tự bám chủ thể và dịch chuyển khung hình mượt mà giữ nhân vật ở vị trí đẹp nhất khi quay video."
              active={flagship.sonyAutoFraming}
              accent="#a855f7"
              onToggle={() => toggle('sonyAutoFraming')}
            />

            <div style={focalStripBoxStyle}>
              <div style={{ fontSize: 11, fontWeight: 700, color: '#e9d5ff', marginBottom: 6 }}>
                Bộ 3 tiêu cự chuẩn Alpha (RAW Đa khung)
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
                {[
                  { label: '16mm', zoom: 0.67, note: 'Góc siêu rộng' },
                  { label: '24mm', zoom: 1.0, note: 'Chuẩn Alpha' },
                  { label: '70mm', zoom: 2.92, note: 'Tele chân dung' }
                ].map((f) => (
                  <button
                    key={f.label}
                    onClick={() => {
                      onQuickZoom(f.zoom, `Sony Alpha ${f.label} • RAW Đa khung`);
                      onClose();
                    }}
                    style={focalChipBtn}
                  >
                    <span className="mono-num" style={{ fontWeight: 800, color: '#c084fc' }}>{f.label}</span>
                    <span style={{ fontSize: 9.2, color: 'rgba(255,255,255,0.62)' }}>{f.note}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: Samsung Galaxy S26 Ultra */}
        {tab === 'samsung' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={heroBannerStyle('#34d399')}>
              <strong>Samsung Galaxy S26 Ultra — Galaxy AI &amp; Nightography</strong>
              <span>Photo Assist biến đổi ảnh bằng ngôn ngữ tự nhiên, tăng cường AI &amp; quay đêm khẩu F1.4.</span>
            </div>

            <FlagshipToggleRow
              title="Nightography Video (Quay đêm F1.4 siêu sáng)"
              sub="Tăng sáng thời gian thực, khử nhiễu hạt vùng tối giúp quay & chụp đêm sắc nét rõ ràng."
              active={flagship.samsungNightography}
              accent="#34d399"
              onToggle={() => toggle('samsungNightography')}
            />
            <FlagshipToggleRow
              title="AI Image Enhancer (Tăng cường chi tiết 200MP)"
              sub="Tái tạo vi tương phản, làm trong ảnh & nâng độ nét trực tiếp trên từng khung hình."
              active={flagship.samsungImageEnhancer}
              accent="#34d399"
              onToggle={() => toggle('samsungImageEnhancer')}
            />

            <div
              style={{
                background: 'rgba(52,211,153,0.08)',
                border: '1px solid rgba(52,211,153,0.28)',
                borderRadius: 12,
                padding: '9px 11px',
                fontSize: 11.2,
                color: '#d1fae5',
                lineHeight: 1.45,
                display: 'flex',
                gap: 8,
                alignItems: 'flex-start'
              }}
            >
              <Wand2 size={15} color="#34d399" style={{ flexShrink: 0, marginTop: 2 }} />
              <div>
                <strong>Photo Assist Ngôn ngữ tự nhiên</strong> đã tích hợp sẵn trong <strong>Studio AI → Phép màu AI</strong>: thử nhập <em>"Biến thành tiệc sinh nhật"</em> hoặc <em>"Make this his birthday party"</em> để AI thêm bóng bay, pháo giấy &amp; hòa ánh sáng nến ấm!
              </div>
            </div>
          </div>
        )}

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingTop: 2 }}>
          <span style={{ fontSize: 10.5, color: 'rgba(255,255,255,0.55)', display: 'flex', alignItems: 'center', gap: 4 }}>
            <ShieldCheck size={12} color="#34d399" />
            Tối ưu xử lý trực tiếp trên máy (On-Device)
          </span>
          <button
            onClick={onClose}
            style={{
              padding: '8px 16px',
              borderRadius: 11,
              border: 'none',
              background: '#f5b82e',
              color: '#000',
              fontSize: 12,
              fontWeight: 800,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5
            }}
          >
            <Camera size={13} />
            Áp dụng &amp; Chụp ngay
          </button>
        </div>
      </div>
    </div>
  );
};

const FlagshipToggleRow: React.FC<{
  title: string;
  sub: string;
  active: boolean;
  accent: string;
  onToggle: () => void;
}> = ({ title, sub, active, accent, onToggle }) => (
  <button
    onClick={onToggle}
    style={{
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 10,
      padding: '9px 11px',
      borderRadius: 13,
      border: active ? `1px solid ${accent}` : '1px solid rgba(255,255,255,0.1)',
      background: active ? `${accent}1a` : 'rgba(255,255,255,0.04)',
      textAlign: 'left',
      cursor: 'pointer'
    }}
  >
    <div style={{ minWidth: 0 }}>
      <div style={{ fontSize: 12, fontWeight: 700, color: active ? '#fff' : '#e2e8f0', display: 'flex', alignItems: 'center', gap: 5 }}>
        <Sparkles size={11} color={active ? accent : 'rgba(255,255,255,0.45)'} />
        <span>{title}</span>
      </div>
      <div style={{ fontSize: 10.6, color: 'rgba(255,255,255,0.62)', marginTop: 2, lineHeight: 1.38 }}>{sub}</div>
    </div>
    <div
      style={{
        width: 38,
        height: 22,
        borderRadius: 99,
        background: active ? accent : 'rgba(255,255,255,0.16)',
        padding: 2,
        flexShrink: 0,
        transition: 'background 150ms ease'
      }}
    >
      <div
        style={{
          width: 18,
          height: 18,
          borderRadius: '50%',
          background: '#fff',
          transform: active ? 'translateX(16px)' : 'translateX(0)',
          transition: 'transform 150ms ease'
        }}
      />
    </div>
  </button>
);

const heroBannerStyle = (accent: string): React.CSSProperties => ({
  background: `linear-gradient(135deg, ${accent}22, rgba(16,16,22,0.85))`,
  border: `1px solid ${accent}48`,
  borderRadius: 13,
  padding: '9px 11px',
  display: 'flex',
  flexDirection: 'column',
  gap: 2,
  fontSize: 11.2,
  color: '#f8fafc',
  lineHeight: 1.4
});

const focalStripBoxStyle: React.CSSProperties = {
  background: 'rgba(255,255,255,0.04)',
  border: '1px solid rgba(255,255,255,0.08)',
  borderRadius: 13,
  padding: '9px 10px'
};

const focalChipBtn: React.CSSProperties = {
  padding: '7px 4px',
  borderRadius: 10,
  border: '1px solid rgba(255,255,255,0.12)',
  background: 'rgba(255,255,255,0.05)',
  color: '#fff',
  fontSize: 11,
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  gap: 2,
  cursor: 'pointer'
};
