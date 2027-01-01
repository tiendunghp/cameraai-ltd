import React from 'react';

interface LiveHistogramProps {
  data: { r: number[]; g: number[]; b: number[]; luma: number[] };
}

export const LiveHistogram: React.FC<LiveHistogramProps> = ({ data }) => {
  const bins = data.luma.length || 32;
  const w = 78;
  const h = 28;

  const makePath = (arr: number[]) => {
    if (!arr.length) return '';
    const step = w / (bins - 1);
    let d = `M 0 ${h}`;
    arr.forEach((v, i) => {
      const x = i * step;
      const y = h - Math.min(1, Math.max(0, v)) * (h - 2);
      d += ` L ${x.toFixed(1)} ${y.toFixed(1)}`;
    });
    d += ` L ${w} ${h} Z`;
    return d;
  };

  return (
    <div
      className="glass-pill"
      style={{
        width: w + 10,
        height: h + 8,
        borderRadius: 8,
        padding: '4px 5px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center'
      }}
      title="Live RGB Histogram"
    >
      <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`}>
        <path d={makePath(data.r)} fill="rgba(239, 68, 68, 0.35)" />
        <path d={makePath(data.g)} fill="rgba(34, 197, 94, 0.32)" />
        <path d={makePath(data.b)} fill="rgba(56, 189, 248, 0.35)" />
        <path
          d={makePath(data.luma)}
          fill="rgba(255, 255, 255, 0.25)"
          stroke="rgba(255, 255, 255, 0.72)"
          strokeWidth="0.9"
        />
      </svg>
    </div>
  );
};
