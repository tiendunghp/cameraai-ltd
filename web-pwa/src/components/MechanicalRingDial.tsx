import React, { useRef, useState } from 'react';
import { Haptics } from '../engine/haptics';

export type MechanicalRingTarget = 'ZOOM' | 'EV' | 'WB';

interface MechanicalRingDialProps {
  target: MechanicalRingTarget;
  onSelectTarget: (t: MechanicalRingTarget) => void;
  zoom: number;
  ev: number;
  wb: number;
  hapticsEnabled: boolean;
  onChangeZoom: (z: number) => void;
  onChangeEv: (ev: number) => void;
  onChangeWb: (wb: number) => void;
  onDragStateChange?: (dragging: boolean) => void;
}

/**
 * XIAOMI 17 ULTRA — Vòng xoay cơ học quanh khung kết hợp AI
 * Cho phép xoay nhanh bằng 1 ngón cái để chỉnh Tiêu cự (16mm -> 400mm), EV hoặc WB kèm phản hồi rung cơ học.
 */
export const MechanicalRingDial: React.FC<MechanicalRingDialProps> = ({
  target,
  onSelectTarget,
  zoom,
  ev,
  wb,
  hapticsEnabled,
  onChangeZoom,
  onChangeEv,
  onChangeWb,
  onDragStateChange
}) => {
  const dragRef = useRef<{ startX: number; startVal: number; lastTick: number } | null>(null);
  const [rotationDeg, setRotationDeg] = useState(0);

  const currentDisplay =
    target === 'ZOOM'
      ? `${Math.round(24 * zoom)}mm (${zoom.toFixed(1)}x)`
      : target === 'EV'
        ? `${ev >= 0 ? '+' : ''}${ev.toFixed(1)} EV`
        : `${wb}K`;

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const startVal = target === 'ZOOM' ? zoom : target === 'EV' ? ev : wb;
    dragRef.current = { startX: e.clientX, startVal, lastTick: 0 };
    onDragStateChange?.(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    const dx = e.clientX - dragRef.current.startX;
    setRotationDeg(dx * 0.8);

    const tick = Math.round(dx / 12);
    if (tick !== dragRef.current.lastTick) {
      dragRef.current.lastTick = tick;
      Haptics.dialTick(hapticsEnabled);
    }

    if (target === 'ZOOM') {
      const next = Math.max(0.65, Math.min(16.6, Number((dragRef.current.startVal + dx * 0.025).toFixed(2))));
      onChangeZoom(next);
    } else if (target === 'EV') {
      const next = Math.max(-2.0, Math.min(2.0, Number((dragRef.current.startVal + dx * 0.015).toFixed(1))));
      onChangeEv(next);
    } else {
      const next = Math.max(2800, Math.min(8500, Math.round((dragRef.current.startVal + dx * 18) / 100) * 100));
      onChangeWb(next);
    }
  };

  const handlePointerUp = () => {
    dragRef.current = null;
    onDragStateChange?.(false);
  };

  return (
    <div
      style={{
        background: 'linear-gradient(180deg, rgba(22,22,28,0.92), rgba(10,10,14,0.96))',
        border: '1px solid rgba(245,184,46,0.34)',
        borderRadius: 15,
        padding: '6px 9px',
        display: 'flex',
        flexDirection: 'column',
        gap: 5
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          <span
            style={{
              width: 6,
              height: 6,
              borderRadius: '50%',
              background: '#f5b82e',
              boxShadow: '0 0 8px #f5b82e'
            }}
          />
          <span style={{ fontSize: 10, fontWeight: 700, color: '#fde68a', whiteSpace: 'nowrap' }}>
            Vòng xoay cơ học
          </span>
        </div>

        <div style={{ display: 'flex', gap: 4 }}>
          {(
            [
              { id: 'ZOOM', label: 'Tiêu cự' },
              { id: 'EV', label: 'EV' },
              { id: 'WB', label: 'WB' }
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              onClick={() => {
                Haptics.dialTick(hapticsEnabled);
                onSelectTarget(item.id);
              }}
              style={{
                padding: '3px 7px',
                borderRadius: 99,
                border: target === item.id ? '1px solid #f5b82e' : '1px solid rgba(255,255,255,0.12)',
                background: target === item.id ? 'rgba(245,184,46,0.22)' : 'rgba(255,255,255,0.05)',
                color: target === item.id ? '#f5b82e' : 'rgba(255,255,255,0.75)',
                fontSize: 9.8,
                fontWeight: 700,
                whiteSpace: 'nowrap',
                cursor: 'pointer'
              }}
            >
              {item.label}
            </button>
          ))}
        </div>

        <span className="mono-num" style={{ fontSize: 10.5, fontWeight: 800, color: '#f5b82e', whiteSpace: 'nowrap' }}>
          {currentDisplay}
        </span>
      </div>

      {/* Knurled tactile rotary ring bar */}
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        style={{
          position: 'relative',
          height: 26,
          borderRadius: 10,
          background:
            'repeating-linear-gradient(90deg, rgba(255,255,255,0.18) 0px, rgba(255,255,255,0.18) 2px, transparent 2px, transparent 9px)',
          backgroundPositionX: `${rotationDeg}px`,
          border: '1px solid rgba(255,255,255,0.14)',
          cursor: 'ew-resize',
          touchAction: 'none',
          overflow: 'hidden',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center'
        }}
      >
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background:
              'linear-gradient(90deg, rgba(10,10,14,0.92), transparent 24%, transparent 76%, rgba(10,10,14,0.92))',
            pointerEvents: 'none'
          }}
        />
        <div
          style={{
            width: 2.5,
            height: 22,
            borderRadius: 2,
            background: '#f5b82e',
            boxShadow: '0 0 8px rgba(245,184,46,0.9)',
            pointerEvents: 'none'
          }}
        />
      </div>
    </div>
  );
};
