import React, { useState } from 'react';
import { X, Hand, MapPin, Cpu, Sparkles, Sliders, Volume2 } from 'lucide-react';
import { AppSettings, GeoStampData } from '../types';
import { detectDeviceCapabilities } from '../engine/deviceProfile';
import { toDateTimeLocalString } from '../engine/watermark';
import { testGeminiConnection, testOpenAIConnection } from '../engine/aiProcessor';

interface SettingsSheetProps {
  settings: AppSettings;
  geo: GeoStampData;
  onChange: (next: AppSettings) => void;
  onClose: () => void;
}

export const SettingsSheet: React.FC<SettingsSheetProps> = ({
  settings,
  geo,
  onChange,
  onClose
}) => {
  const device = detectDeviceCapabilities(settings.deviceTierOverride);
  const [testingProvider, setTestingProvider] = useState<'gemini' | 'openai' | null>(null);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);

  const handleTestKey = async (provider: 'gemini' | 'openai') => {
    setTestingProvider(provider);
    setTestResult(null);
    const res =
      provider === 'gemini'
        ? await testGeminiConnection(settings.geminiApiKey)
        : await testOpenAIConnection(settings.openaiApiKey);
    setTestResult(res);
    setTestingProvider(null);
  };

  const patch = (p: Partial<AppSettings>) => onChange({ ...settings, ...p });
  const patchWatermark = (p: Partial<AppSettings['watermark']>) =>
    onChange({ ...settings, watermark: { ...settings.watermark, ...p } });

  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        zIndex: 60,
        background: 'rgba(0,0,0,0.68)',
        backdropFilter: 'blur(8px)',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'flex-end'
      }}
      onClick={onClose}
    >
      <div
        className="glass-sheet no-scrollbar"
        style={{
          borderTopLeftRadius: 26,
          borderTopRightRadius: 26,
          maxHeight: '86%',
          overflowY: 'auto',
          padding: '16px 18px 28px'
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          style={{
            width: 38,
            height: 4,
            borderRadius: 99,
            background: 'rgba(255,255,255,0.22)',
            margin: '0 auto 12px'
          }}
        />
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: 16
          }}
        >
          <div>
            <div style={{ fontSize: 16, fontWeight: 700 }}>Cài đặt CameraAi.LTD</div>
            <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.55)' }}>
              {device.modelLabel} • {device.chipLabel}
            </div>
          </div>
          <button
            onClick={onClose}
            title="Đóng cài đặt"
            style={{
              width: 32,
              height: 32,
              borderRadius: '50%',
              background: 'rgba(255,255,255,0.1)',
              border: 'none',
              color: '#fff',
              display: 'grid',
              placeItems: 'center',
              cursor: 'pointer'
            }}
          >
            <X size={16} />
          </button>
        </div>

        {/* Mục 1: Dấu Vị trí, Ngày giờ */}
        <SectionHeader icon={<MapPin size={14} color="#f5b82e" />} title="Dấu Vị trí (GPS), Ngày giờ & Thông số ảnh" />
        <div style={cardStyle}>
          <ToggleRow
            label="Hiển thị & gắn lên ảnh khi chụp"
            sub="Tọa độ GPS, tên địa điểm, ngày giờ trực tiếp"
            checked={settings.watermark.enabled}
            onChange={(v) => patchWatermark({ enabled: v })}
          />
          {settings.watermark.enabled && (
            <>
              <ToggleRow
                label="Tên thiết bị chụp ảnh"
                checked={settings.watermark.showDeviceName}
                onChange={(v) => patchWatermark({ showDeviceName: v })}
              />
              {settings.watermark.showDeviceName && (
                <div style={{ marginBottom: 6 }}>
                  <input
                    type="text"
                    value={settings.watermark.customDeviceName}
                    onChange={(e) => patchWatermark({ customDeviceName: e.target.value })}
                    placeholder="VD: iPhone 20 Pro Max, Fujifilm X100VI..."
                    style={keyInputStyle}
                  />
                </div>
              )}
              <ToggleRow
                label="Tên dự án & Ghi chú trên ảnh/video"
                sub="Chèn tên dự án, ghi chú bản quyền hoặc tải Logo trong bảng chỉnh Watermark"
                checked={settings.watermark.showProjectName || settings.watermark.showNote}
                onChange={(v) => patchWatermark({ showProjectName: v, showNote: v })}
              />
              {(settings.watermark.showProjectName || settings.watermark.showNote) && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 6 }}>
                  <input
                    type="text"
                    value={settings.watermark.projectName}
                    onChange={(e) => patchWatermark({ projectName: e.target.value, showProjectName: true })}
                    placeholder="Tên dự án (VD: Lookbook Xuân 2027)"
                    style={keyInputStyle}
                  />
                  <input
                    type="text"
                    value={settings.watermark.customNote}
                    onChange={(e) => patchWatermark({ customNote: e.target.value, showNote: true })}
                    placeholder="Ghi chú trực tiếp (VD: © CameraAi.LTD)"
                    style={keyInputStyle}
                  />
                </div>
              )}
              <ToggleRow
                label="Tọa độ GPS (Vĩ độ / Kinh độ)"
                checked={settings.watermark.showCoordinates}
                onChange={(v) => patchWatermark({ showCoordinates: v })}
              />
              <ToggleRow
                label="Tên địa điểm thực tế"
                checked={settings.watermark.showLocationName}
                onChange={(v) => patchWatermark({ showLocationName: v })}
              />
              <ToggleRow
                label="Ngày & Giờ chụp"
                checked={settings.watermark.showDateTime}
                onChange={(v) => patchWatermark({ showDateTime: v })}
              />
              <ToggleRow
                label="Tên màu giả lập & Thông số EXIF"
                checked={settings.watermark.showProfileBadge}
                onChange={(v) => patchWatermark({ showProfileBadge: v, showExif: v })}
              />
              <ToggleRow
                label="Tùy chỉnh thủ công Vị trí, Tọa độ & Thời gian"
                sub="Tự nhập tên địa điểm, vĩ độ/kinh độ và ngày giờ theo ý muốn"
                checked={settings.watermark.useCustomStamp}
                onChange={(v) =>
                  patchWatermark({
                    useCustomStamp: v,
                    customLocationName: settings.watermark.customLocationName || geo.locationLabel,
                    customLatitude:
                      settings.watermark.customLatitude ||
                      (geo.latitude !== null ? geo.latitude.toFixed(5) : '21.02851'),
                    customLongitude:
                      settings.watermark.customLongitude ||
                      (geo.longitude !== null ? geo.longitude.toFixed(5) : '105.85417'),
                    customDateTime: settings.watermark.customDateTime || toDateTimeLocalString(new Date())
                  })
                }
              />
              {settings.watermark.useCustomStamp && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 7, marginTop: 4, marginBottom: 8 }}>
                  <input
                    type="text"
                    value={settings.watermark.customLocationName}
                    onChange={(e) => patchWatermark({ customLocationName: e.target.value })}
                    placeholder="Tên địa điểm (VD: Hồ Hoàn Kiếm, Hà Nội)"
                    style={keyInputStyle}
                  />
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={settings.watermark.customLatitude}
                      onChange={(e) => patchWatermark({ customLatitude: e.target.value })}
                      placeholder="Vĩ độ (21.02851)"
                      className="mono-num"
                      style={keyInputStyle}
                    />
                    <input
                      type="text"
                      inputMode="decimal"
                      value={settings.watermark.customLongitude}
                      onChange={(e) => patchWatermark({ customLongitude: e.target.value })}
                      placeholder="Kinh độ (105.85417)"
                      className="mono-num"
                      style={keyInputStyle}
                    />
                  </div>
                  <input
                    type="datetime-local"
                    value={settings.watermark.customDateTime}
                    onChange={(e) => patchWatermark({ customDateTime: e.target.value })}
                    style={{ ...keyInputStyle, colorScheme: 'dark' }}
                  />
                </div>
              )}
              <div style={{ marginTop: 8 }}>
                <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.6)', marginBottom: 6 }}>
                  Kiểu hiển thị dấu ảnh
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
                  {(
                    [
                      { id: 'minimal-hud', label: 'Khung kính mờ' },
                      { id: 'film-frame', label: 'Dấu máy phim' },
                      { id: 'leica-bar', label: 'Viền Studio' }
                    ] as const
                  ).map((st) => (
                    <button
                      key={st.id}
                      onClick={() => patchWatermark({ style: st.id })}
                      style={{
                        padding: '8px 6px',
                        borderRadius: 10,
                        border:
                          settings.watermark.style === st.id
                            ? '1px solid #f5b82e'
                            : '1px solid rgba(255,255,255,0.12)',
                        background:
                          settings.watermark.style === st.id
                            ? 'rgba(245,184,46,0.18)'
                            : 'rgba(255,255,255,0.04)',
                        color: settings.watermark.style === st.id ? '#f5b82e' : '#e2e8f0',
                        fontSize: 11,
                        fontWeight: 600,
                        cursor: 'pointer'
                      }}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>

        {/* Mục 2: Kết nối AI Gemini & ChatGPT */}
        <SectionHeader icon={<Sparkles size={14} color="#34d399" />} title="Kết nối AI Sửa Ảnh (Gemini & ChatGPT)" />
        <div style={cardStyle}>
          <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.66)', marginBottom: 8, lineHeight: 1.45 }}>
            Chọn bộ xử lý mặc định cho <strong>Làm đẹp AI (Retouch)</strong> &amp; <strong>Phép màu AI</strong>. Bạn có thể lưu sẵn cả 2 khóa Gemini và ChatGPT để chuyển đổi nhanh bằng 1 chạm:
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6, marginBottom: 10 }}>
            {(
              [
                { id: 'local', label: 'AI Cục bộ' },
                { id: 'gemini', label: 'Google Gemini' },
                { id: 'openai', label: 'ChatGPT' }
              ] as const
            ).map((p) => (
              <button
                key={p.id}
                onClick={() => patch({ aiCloudProvider: p.id })}
                style={{
                  padding: '8px 6px',
                  borderRadius: 9,
                  border:
                    settings.aiCloudProvider === p.id
                      ? '1px solid #34d399'
                      : '1px solid rgba(255,255,255,0.12)',
                  background:
                    settings.aiCloudProvider === p.id
                      ? 'rgba(52,211,153,0.18)'
                      : 'rgba(255,255,255,0.04)',
                  color: settings.aiCloudProvider === p.id ? '#6ee7b7' : '#e2e8f0',
                  fontSize: 11,
                  fontWeight: 700,
                  cursor: 'pointer'
                }}
              >
                {p.label}
              </button>
            ))}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 6 }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                <span style={{ fontSize: 11, color: '#38bdf8', fontWeight: 600 }}>Khóa API Google Gemini</span>
                <button
                  onClick={() => handleTestKey('gemini')}
                  disabled={testingProvider !== null}
                  style={testBtnStyle('#38bdf8')}
                >
                  {testingProvider === 'gemini' ? 'Đang kiểm tra...' : 'Kiểm tra Gemini'}
                </button>
              </div>
              <input
                type="password"
                value={settings.geminiApiKey}
                onChange={(e) => patch({ geminiApiKey: e.target.value })}
                placeholder="Dán khóa Gemini API (AIza...)"
                style={keyInputStyle}
              />
            </div>

            <div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                <span style={{ fontSize: 11, color: '#34d399', fontWeight: 600 }}>Khóa API ChatGPT (OpenAI)</span>
                <button
                  onClick={() => handleTestKey('openai')}
                  disabled={testingProvider !== null}
                  style={testBtnStyle('#34d399')}
                >
                  {testingProvider === 'openai' ? 'Đang kiểm tra...' : 'Kiểm tra ChatGPT'}
                </button>
              </div>
              <input
                type="password"
                value={settings.openaiApiKey}
                onChange={(e) => patch({ openaiApiKey: e.target.value })}
                placeholder="Dán khóa OpenAI API (sk-...)"
                style={keyInputStyle}
              />
            </div>

            {testResult && (
              <div
                style={{
                  padding: '8px 10px',
                  borderRadius: 10,
                  border: testResult.ok ? '1px solid rgba(52,211,153,0.48)' : '1px solid rgba(248,113,113,0.5)',
                  background: testResult.ok ? 'rgba(16,185,129,0.16)' : 'rgba(239,68,68,0.16)',
                  color: testResult.ok ? '#a7f3d0' : '#fecaca',
                  fontSize: 11,
                  lineHeight: 1.4
                }}
              >
                {testResult.ok ? '✓ ' : '⚠ '}
                {testResult.message}
              </div>
            )}
          </div>

          <ToggleRow
            label="Sửa pixel ảnh trực tiếp (GenAI)"
            sub="Cho phép Gemini / ChatGPT tự thay nền ảnh thẻ, xóa người hoặc chỉnh chi tiết trên pixel"
            checked={settings.enableDirectImageGen}
            onChange={(v) => patch({ enableDirectImageGen: v })}
          />
        </div>

        {/* Mục 3: Thao tác 1 tay */}
        <SectionHeader icon={<Hand size={14} color="#38bdf8" />} title="Thao tác 1 tay & Cảm giác mượt mà" />
        <div style={cardStyle}>
          <ToggleRow
            label="Chế độ thuận tay trái"
            sub="Đảo vị trí Kho ảnh & Đảo Camera để ngón cái trái bấm thoải mái hơn"
            checked={settings.leftHanded}
            onChange={(v) => patch({ leftHanded: v })}
          />
          <ToggleRow
            label="Phản hồi rung xúc giác phân cấp"
            sub="Rung tách tách khi xoay bánh xe, rung đầm như màn trập cơ"
            checked={settings.hapticsEnabled}
            onChange={(v) => patch({ hapticsEnabled: v })}
          />
          <ToggleRow
            label="Hướng dẫn bố cục AI"
            sub="Gợi ý tỷ lệ vàng & căn đường chân trời trực tiếp"
            checked={settings.aiCompositionEnabled}
            onChange={(v) => patch({ aiCompositionEnabled: v })}
          />
          <ToggleRow
            label="Lưới bố cục phần ba (3×3)"
            checked={settings.showGrid}
            onChange={(v) => patch({ showGrid: v })}
          />
          <ToggleRow
            label="Tập trung giọng nói (Quay phim)"
            sub="AI lọc tiếng gió & khuếch đại giọng nói chủ thể trước ống kính"
            checked={settings.audioFocusEnabled}
            onChange={(v) => patch({ audioFocusEnabled: v })}
          />
        </div>

        {/* Mục 4: Động cơ thích ứng theo đời iPhone */}
        <SectionHeader icon={<Cpu size={14} color="#a78bfa" />} title="Tối ưu thích ứng theo đời iPhone" />
        <div style={cardStyle}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6, marginBottom: 8 }}>
            {(
              [
                { id: 'auto', label: 'Tự động' },
                { id: 'legacy', label: 'iPhone 11–13' },
                { id: 'pro', label: 'Dòng Pro Max' }
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                onClick={() => patch({ deviceTierOverride: opt.id })}
                style={{
                  padding: '8px 6px',
                  borderRadius: 10,
                  border:
                    settings.deviceTierOverride === opt.id
                      ? '1px solid #a78bfa'
                      : '1px solid rgba(255,255,255,0.12)',
                  background:
                    settings.deviceTierOverride === opt.id
                      ? 'rgba(167,139,250,0.18)'
                      : 'rgba(255,255,255,0.04)',
                  color: settings.deviceTierOverride === opt.id ? '#ddd6fe' : '#e2e8f0',
                  fontSize: 11,
                  fontWeight: 600,
                  cursor: 'pointer'
                }}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.6)', lineHeight: 1.45 }}>
            Đang kích hoạt: <strong style={{ color: '#fff' }}>{device.aiEngineLabel}</strong>
            <br />
            Hệ thống ống kính: {device.lenses.map((l) => `${l.label} (${l.mm})`).join(' • ')}
          </div>
        </div>

        <div
          style={{
            marginTop: 14,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
            fontSize: 11,
            color: 'rgba(255,255,255,0.38)'
          }}
        >
          <Sliders size={12} />
          <span>CameraAi.LTD v1.5.0 • 4 Mùa Chân Thật • Voice AI • Gemini &amp; ChatGPT</span>
          <Volume2 size={12} />
        </div>
      </div>
    </div>
  );
};

const cardStyle: React.CSSProperties = {
  background: 'rgba(255,255,255,0.04)',
  border: '1px solid rgba(255,255,255,0.08)',
  borderRadius: 16,
  padding: '10px 12px',
  marginBottom: 14
};

const keyInputStyle: React.CSSProperties = {
  width: '100%',
  padding: '9px 11px',
  borderRadius: 10,
  border: '1px solid rgba(255,255,255,0.16)',
  background: 'rgba(0,0,0,0.55)',
  color: '#fff',
  fontSize: 12,
  outline: 'none'
};

const testBtnStyle = (color: string): React.CSSProperties => ({
  padding: '3px 9px',
  borderRadius: 99,
  border: `1px solid ${color}80`,
  background: `${color}1f`,
  color,
  fontSize: 10,
  fontWeight: 700,
  cursor: 'pointer'
});

const SectionHeader: React.FC<{ icon: React.ReactNode; title: string }> = ({ icon, title }) => (
  <div
    style={{
      display: 'flex',
      alignItems: 'center',
      gap: 6,
      fontSize: 12,
      fontWeight: 700,
      color: '#e2e8f0',
      marginBottom: 7,
      paddingLeft: 2
    }}
  >
    {icon}
    <span>{title}</span>
  </div>
);

const ToggleRow: React.FC<{
  label: string;
  sub?: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}> = ({ label, sub, checked, onChange }) => (
  <div
    onClick={() => onChange(!checked)}
    style={{
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      padding: '7px 0',
      cursor: 'pointer',
      gap: 10
    }}
  >
    <div>
      <div style={{ fontSize: 13, fontWeight: 500, color: '#f8fafc' }}>{label}</div>
      {sub && <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.5)', marginTop: 1 }}>{sub}</div>}
    </div>
    <div
      style={{
        width: 42,
        height: 24,
        borderRadius: 99,
        background: checked ? '#f5b82e' : 'rgba(255,255,255,0.16)',
        padding: 2,
        transition: 'background 150ms ease',
        flexShrink: 0
      }}
    >
      <div
        style={{
          width: 20,
          height: 20,
          borderRadius: '50%',
          background: '#fff',
          transform: checked ? 'translateX(18px)' : 'translateX(0)',
          transition: 'transform 150ms ease',
          boxShadow: '0 1px 4px rgba(0,0,0,0.4)'
        }}
      />
    </div>
  </div>
);
