import React, { useRef } from 'react';
import { Haptics } from '../engine/haptics';

interface RulerDialProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  displayValue?: string;
  hapticsEnabled?: boolean;
  onChange: (value: number) => void;
  onDragStateChange?: (dragging: boolean) => void;
}

export const RulerDial: React.FC<RulerDialProps> = ({
  label,
  value,
  min,
  max,
  step = 1,
  unit = '',
  displayValue,
  hapticsEnabled = true,
  onChange,
  onDragStateChange
}) => {
  const dragRef = useRef<{ startX: number; startVal: number; lastTick: number } | null>(null);
  const ratio = (value - min) / Math.max(0.0001, max - min);
  const tickCount = 41;

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { startX: e.clientX, startVal: value, lastTick: value };
    onDragStateChange?.(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    const dx = e.clientX - dragRef.current.startX;
    const range = max - min;
    // Swipe left increases value like physical iOS camera dial
    const delta = (-dx / 210) * range;
    const raw = Math.max(min, Math.min(max, dragRef.current.startVal + delta));
    const snapped = Math.round(raw / step) * step;
    const rounded = Number(snapped.toFixed(3));
    if (rounded !== dragRef.current.lastTick) {
      dragRef.current.lastTick = rounded;
      Haptics.dialTick(hapticsEnabled);
      onChange(rounded);
    }
  };

  const handlePointerUp = () => {
    dragRef.current = null;
    onDragStateChange?.(false);
  };

  return (
    <div style={{ width: '100%', padding: '2px 12px 4px' }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: 4,
          fontSize: 11
        }}
      >
        <span style={{ color: 'rgba(255,255,255,0.62)', fontWeight: 600, letterSpacing: '0.04em' }}>
          {label.toUpperCase()}
        </span>
        <span
          className="mono-num"
          style={{
            color: value !== 0 ? '#f5b82e' : '#f8fafc',
            fontWeight: 700,
            fontSize: 12
          }}
        >
          {displayValue ?? `${value > 0 && min < 0 ? '+' : ''}${value}${unit}`}
        </span>
      </div>

      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        style={{
          position: 'relative',
          height: 34,
          borderRadius: 10,
          background: 'rgba(255,255,255,0.05)',
          border: '1px solid rgba(255,255,255,0.09)',
          overflow: 'hidden',
          cursor: 'ew-resize',
          touchAction: 'none'
        }}
      >
        {/* Moving tick scale */}
        <div
          style={{
            position: 'absolute',
            top: 0,
            bottom: 0,
            left: '50%',
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            transform: `translateX(${(0.5 - ratio) * 260 - 170}px)`,
            transition: dragRef.current ? 'none' : 'transform 100ms ease-out',
            pointerEvents: 'none'
          }}
        >
          {Array.from({ length: tickCount }).map((_, idx) => {
            const isMajor = idx % 5 === 0;
            const isCenter = idx === Math.floor(tickCount / 2);
            return (
              <div
                key={idx}
                style={{
                  width: isMajor ? 1.6 : 1,
                  height: isCenter ? 18 : isMajor ? 13 : 7,
                  borderRadius: 1,
                  background: isCenter
                    ? 'rgba(245, 184, 46, 0.9)'
                    : isMajor
                      ? 'rgba(255, 255, 255, 0.58)'
                      : 'rgba(255, 255, 255, 0.24)'
                }}
              />
            );
          })}
        </div>

        {/* Fixed center amber needle */}
        <div
          style={{
            position: 'absolute',
            left: '50%',
            top: 3,
            bottom: 3,
            width: 2,
            transform: 'translateX(-50%)',
            background: '#f5b82e',
            borderRadius: 2,
            boxShadow: '0 0 8px rgba(245,184,46,0.75)',
            pointerEvents: 'none'
          }}
        />
      </div>
    </div>
  );
};
