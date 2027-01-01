import React, { useState } from 'react';
import { ChevronLeft, Sparkles, Download, MapPin, Clock, Star, Trash2, Film } from 'lucide-react';
import { CapturedItem } from '../types';
import { formatCoordCompact } from '../engine/watermark';

interface SmartRollGalleryProps {
  items: CapturedItem[];
  onClose: () => void;
  onEditItem: (item: CapturedItem) => void;
  onDeleteItem: (id: string) => void;
}

export const SmartRollGallery: React.FC<SmartRollGalleryProps> = ({
  items,
  onClose,
  onEditItem,
  onDeleteItem
}) => {
  const [selectedTag, setSelectedTag] = useState<string>('Tất cả');
  const [activeId, setActiveId] = useState<string | null>(items[0]?.id ?? null);

  const allTags = ['Tất cả', 'Ảnh đẹp nhất', ...Array.from(new Set(items.flatMap((i) => i.aiTags)))];
  const filtered = items.filter((item) => {
    if (selectedTag === 'Tất cả') return true;
    if (selectedTag === 'Ảnh đẹp nhất') return Boolean(item.isBestShot);
    return item.aiTags.includes(selectedTag);
  });

  const activeItem = filtered.find((i) => i.id === activeId) || filtered[0] || null;

  const handleDownload = (item: CapturedItem) => {
    const a = document.createElement('a');
    a.href = item.dataUrl;
    a.download = `CameraAiLTD_${item.profileName.replace(/\s+/g, '_')}_${item.id.slice(-6)}.${
      item.kind === 'video' ? 'webm' : 'jpg'
    }`;
    a.click();
  };

  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        zIndex: 50,
        background: '#000',
        display: 'flex',
        flexDirection: 'column',
        paddingTop: 'var(--safe-top)',
        paddingBottom: 'var(--safe-bottom)'
      }}
    >
      {/* Top Header */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '12px 14px 8px'
        }}
      >
        <button
          onClick={onClose}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 4,
            background: 'rgba(255,255,255,0.1)',
            border: 'none',
            color: '#fff',
            borderRadius: 99,
            padding: '6px 12px 6px 8px',
            fontSize: 13,
            fontWeight: 600,
            cursor: 'pointer'
          }}
        >
          <ChevronLeft size={16} />
          Máy ảnh
        </button>
        <div style={{ fontSize: 15, fontWeight: 700 }}>Thư viện thông minh</div>
        <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.55)', minWidth: 52, textAlign: 'right' }}>
          {items.length} mục
        </div>
      </div>

      {/* Auto AI Tag Filter Strip */}
      <div
        className="no-scrollbar"
        style={{
          display: 'flex',
          gap: 7,
          overflowX: 'auto',
          padding: '4px 14px 10px',
          flexShrink: 0
        }}
      >
        {allTags.map((tag) => {
          const active = selectedTag === tag;
          return (
            <button
              key={tag}
              onClick={() => setSelectedTag(tag)}
              style={{
                padding: '6px 12px',
                borderRadius: 99,
                border: active ? '1px solid #f5b82e' : '1px solid rgba(255,255,255,0.12)',
                background: active ? 'rgba(245,184,46,0.18)' : 'rgba(255,255,255,0.06)',
                color: active ? '#f5b82e' : '#e2e8f0',
                fontSize: 11,
                fontWeight: 600,
                whiteSpace: 'nowrap',
                cursor: 'pointer'
              }}
            >
              {tag === 'Ảnh đẹp nhất' ? '★ Ảnh đẹp nhất' : tag}
            </button>
          );
        })}
      </div>

      {filtered.length === 0 ? (
        <div
          style={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            color: 'rgba(255,255,255,0.5)',
            padding: 32,
            textAlign: 'center',
            gap: 10
          }}
        >
          <Film size={36} strokeWidth={1.5} />
          <div style={{ fontSize: 14, fontWeight: 600, color: '#fff' }}>Chưa có ảnh trong Thư viện thông minh</div>
          <div style={{ fontSize: 12 }}>
            Hãy bấm nút chụp để lưu ảnh kèm tọa độ GPS, ngày giờ & màu giả lập Fujifilm/Canon/Sony/Nikon.
          </div>
        </div>
      ) : (
        <>
          {/* Large preview of active item */}
          {activeItem && (
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0, padding: '0 14px' }}>
              <div
                style={{
                  position: 'relative',
                  flex: 1,
                  borderRadius: 18,
                  overflow: 'hidden',
                  background: '#0a0a0e',
                  border: '1px solid rgba(255,255,255,0.1)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  minHeight: 0
                }}
              >
                {activeItem.kind === 'video' ? (
                  <video
                    src={activeItem.dataUrl}
                    controls
                    playsInline
                    style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                  />
                ) : (
                  <img
                    src={activeItem.dataUrl}
                    alt={activeItem.profileName}
                    style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                  />
                )}

                {activeItem.isBestShot && (
                  <div
                    className="glass-pill"
                    style={{
                      position: 'absolute',
                      top: 10,
                      left: 10,
                      padding: '4px 9px',
                      borderRadius: 99,
                      display: 'flex',
                      alignItems: 'center',
                      gap: 4,
                      fontSize: 10,
                      fontWeight: 700,
                      color: '#f5b82e'
                    }}
                  >
                    <Star size={11} fill="#f5b82e" />
                    ẢNH ĐẸP NHẤT AI
                  </div>
                )}
              </div>

              {/* Metadata + GPS + Actions card */}
              <div
                style={{
                  marginTop: 10,
                  padding: '10px 12px',
                  borderRadius: 16,
                  background: 'rgba(255,255,255,0.05)',
                  border: '1px solid rgba(255,255,255,0.09)'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 700, color: '#f5b82e' }}>
                      {activeItem.brand} • {activeItem.profileName}
                    </div>
                    <div className="mono-num" style={{ fontSize: 11, color: 'rgba(255,255,255,0.65)' }}>
                      {activeItem.format} • {activeItem.lensLabel} • {activeItem.shutterSpeed} • ISO {activeItem.iso}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    {activeItem.kind === 'photo' && (
                      <button
                        onClick={() => onEditItem(activeItem)}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 5,
                          padding: '7px 11px',
                          borderRadius: 10,
                          border: 'none',
                          background: '#f5b82e',
                          color: '#000',
                          fontSize: 12,
                          fontWeight: 700,
                          cursor: 'pointer'
                        }}
                      >
                        <Sparkles size={13} />
                        Studio AI
                      </button>
                    )}
                    <button
                      onClick={() => handleDownload(activeItem)}
                      title="Lưu về máy"
                      style={iconBtnStyle}
                    >
                      <Download size={15} />
                    </button>
                    <button
                      onClick={() => onDeleteItem(activeItem.id)}
                      title="Xóa"
                      style={{ ...iconBtnStyle, color: '#f87171' }}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, fontSize: 11, color: 'rgba(255,255,255,0.62)' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <Clock size={11} color="#f5b82e" />
                    {activeItem.createdAt}
                  </span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <MapPin size={11} color="#38bdf8" />
                    {activeItem.gps.locationLabel} ({formatCoordCompact(activeItem.gps.lat, activeItem.gps.lng)})
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Thumb-zone filmstrip */}
          <div
            className="no-scrollbar"
            style={{
              display: 'flex',
              gap: 8,
              overflowX: 'auto',
              padding: '12px 14px 16px',
              flexShrink: 0
            }}
          >
            {filtered.map((item) => {
              const isSel = item.id === activeItem?.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveId(item.id)}
                  style={{
                    width: 60,
                    height: 60,
                    borderRadius: 12,
                    padding: 0,
                    overflow: 'hidden',
                    border: isSel ? '2px solid #f5b82e' : '1px solid rgba(255,255,255,0.16)',
                    background: '#111',
                    flexShrink: 0,
                    cursor: 'pointer',
                    position: 'relative'
                  }}
                >
                  {item.kind === 'video' ? (
                    <div
                      style={{
                        width: '100%',
                        height: '100%',
                        display: 'grid',
                        placeItems: 'center',
                        background: '#18181b',
                        color: '#f5b82e',
                        fontSize: 10,
                        fontWeight: 700
                      }}
                    >
                      VIDEO
                    </div>
                  ) : (
                    <img
                      src={item.dataUrl}
                      alt={item.profileName}
                      style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                    />
                  )}
                </button>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
};

const iconBtnStyle: React.CSSProperties = {
  width: 32,
  height: 32,
  borderRadius: 10,
  border: '1px solid rgba(255,255,255,0.14)',
  background: 'rgba(255,255,255,0.08)',
  color: '#fff',
  display: 'grid',
  placeItems: 'center',
  cursor: 'pointer'
};
