import React from 'react';
import { PoseCategoryId } from '../types';

export interface PoseTemplate {
  id: string;
  category: PoseCategoryId;
  title: string;
  tip: string;
}

export const POSE_CATEGORIES: { id: PoseCategoryId; label: string; icon: string }[] = [
  { id: 'standing', label: 'Dáng đứng', icon: '🧍' },
  { id: 'sitting', label: 'Dáng ngồi', icon: '🪑' },
  { id: 'flowers', label: 'Chụp với hoa', icon: '💐' },
  { id: 'stairs', label: 'Cầu thang', icon: '🪜' },
  { id: 'group', label: 'Nhóm tập thể', icon: '👥' }
];

export const POSE_TEMPLATES: PoseTemplate[] = [
  // Dáng đứng
  {
    id: 'stand-s-curve',
    category: 'standing',
    title: 'Đứng nghiêng 45° chữ S',
    tip: 'Xoay vai 45°, bước nhẹ 1 chân về trước, tay thả lỏng tạo dáng thon gọn'
  },
  {
    id: 'stand-lookback',
    category: 'standing',
    title: 'Quay lưng ngoái nhìn',
    tip: 'Xoay người 3/4 về sau, quay đầu nhìn qua vai về phía ống kính'
  },
  // Dáng ngồi
  {
    id: 'sit-cross-leg',
    category: 'sitting',
    title: 'Ngồi vắt chéo chân kéo dài dáng',
    tip: 'Ngồi mép ghế, duỗi 1 chân về góc dưới khung hình để tạo cảm giác chân dài'
  },
  {
    id: 'sit-cafe-chin',
    category: 'sitting',
    title: 'Ngồi quán cà phê tựa cằm',
    tip: 'Nghiêng nhẹ người về bàn, đặt tay chạm nhẹ cằm, mắt nhìn thư giãn'
  },
  // Chụp với hoa
  {
    id: 'flower-hug',
    category: 'flowers',
    title: 'Ôm bó hoa ngang ngực',
    tip: 'Giữ bó hoa hơi thấp hơn cằm, nghiêng đầu nhẹ sang một bên và mỉm cười'
  },
  {
    id: 'flower-peek',
    category: 'flowers',
    title: 'Đưa cành hoa gần ống kính',
    tip: 'Đưa cành hoa gần tiền cảnh tạo chiều sâu, lấy nét vào mắt chủ thể'
  },
  // Cầu thang
  {
    id: 'stairs-sit',
    category: 'stairs',
    title: 'Ngồi bậc cầu thang sole chân',
    tip: 'Đặt 1 chân bậc cao 1 chân bậc thấp, chụp góc hơi thấp từ dưới lên'
  },
  {
    id: 'stairs-walk',
    category: 'stairs',
    title: 'Bước lên cầu thang tự nhiên',
    tip: 'Tay vịn nhẹ lan can, bước chân tự nhiên và quay nhẹ nhìn máy ảnh'
  },
  // Nhóm tập thể
  {
    id: 'group-triangle',
    category: 'group',
    title: 'Nhóm 3–5 người bố cục tam giác',
    tip: 'Người cao đứng giữa/sau, người thấp nghiêng nhẹ phía trước tạo hình tam giác cân đối'
  },
  {
    id: 'group-friends',
    category: 'group',
    title: 'Nhóm bạn khoác vai năng động',
    tip: 'Mọi người nghiêng vai sát nhau vào tâm khung hình, giữ khoảng trống đều 2 bên'
  }
];

interface PoseGuideOverlayProps {
  pose: PoseTemplate;
}

export const PoseGuideOverlay: React.FC<PoseGuideOverlayProps> = ({ pose }) => {
  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        pointerEvents: 'none',
        zIndex: 12,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center'
      }}
    >
      {/* Translucent Neon-White / Amber SVG Pose Skeleton & Silhouette Guide */}
      <svg
        viewBox="0 0 200 280"
        style={{
          width: '82%',
          height: '78%',
          opacity: 0.72,
          filter: 'drop-shadow(0 0 6px rgba(245, 184, 46, 0.55))'
        }}
      >
        {pose.category === 'standing' && (
          <g fill="none" stroke="#fef08a" strokeWidth="2.4" strokeDasharray="5 3" strokeLinecap="round">
            <circle cx="102" cy="54" r="18" />
            <path d="M84 82 Q102 76 120 84 L126 150 Q102 158 78 150 Z" />
            <path d="M84 84 Q64 114 74 146" />
            <path d="M120 86 Q138 118 124 148" />
            <path d="M88 152 L78 242 M114 152 L128 246" />
            <line x1="36" y1="248" x2="164" y2="248" stroke="#38bdf8" strokeWidth="1.4" />
          </g>
        )}

        {pose.category === 'sitting' && (
          <g fill="none" stroke="#fef08a" strokeWidth="2.4" strokeDasharray="5 3" strokeLinecap="round">
            <circle cx="108" cy="64" r="17" />
            <path d="M90 92 Q108 86 126 94 L124 158 L84 160 Z" />
            <path d="M90 96 L72 132 L92 142" />
            <path d="M124 96 L142 134 L122 144" />
            {/* Crossed extended legs */}
            <path d="M90 160 Q68 186 64 242 M116 160 Q102 192 82 246" />
            {/* Chair line */}
            <path d="M62 166 L146 166 M72 166 L72 232 M136 166 L136 232" stroke="#38bdf8" strokeWidth="1.6" />
          </g>
        )}

        {pose.category === 'flowers' && (
          <g fill="none" stroke="#fef08a" strokeWidth="2.4" strokeDasharray="5 3" strokeLinecap="round">
            <circle cx="100" cy="62" r="19" />
            <path d="M78 94 Q100 86 124 94 L132 184 L70 184 Z" />
            <path d="M80 98 Q74 134 94 146" />
            <path d="M122 98 Q128 134 108 146" />
            {/* Bouquet of flowers at chest */}
            <g stroke="#fda4af" strokeWidth="2.2">
              <circle cx="100" cy="130" r="12" />
              <circle cx="88" cy="122" r="9" />
              <circle cx="112" cy="122" r="9" />
              <circle cx="100" cy="114" r="9" />
              <path d="M88 138 L100 166 L112 138" />
            </g>
          </g>
        )}

        {pose.category === 'stairs' && (
          <g fill="none" stroke="#fef08a" strokeWidth="2.4" strokeDasharray="5 3" strokeLinecap="round">
            {/* Stair steps */}
            <path d="M22 236 L76 236 L76 208 L124 208 L124 180 L178 180" stroke="#38bdf8" strokeWidth="2" />
            <line x1="22" y1="126" x2="176" y2="70" stroke="#38bdf8" strokeWidth="1.5" />
            {/* Subject posed diagonally on stairs */}
            <circle cx="106" cy="72" r="16" />
            <path d="M90 98 Q108 92 124 100 L122 158 L86 160 Z" />
            <path d="M90 100 L70 132" />
            <path d="M92 160 L86 206 M116 158 L138 178 L132 232" />
          </g>
        )}

        {pose.category === 'group' && (
          <g fill="none" stroke="#fef08a" strokeWidth="2.2" strokeDasharray="5 3" strokeLinecap="round">
            {/* Center tallest person */}
            <circle cx="100" cy="64" r="15" />
            <path d="M82 88 Q100 82 118 88 L122 162 L78 162 Z" />
            {/* Left person */}
            <circle cx="54" cy="84" r="14" />
            <path d="M36 106 Q54 100 72 108 L74 176 L34 176 Z" />
            {/* Right person */}
            <circle cx="146" cy="84" r="14" />
            <path d="M128 108 Q146 100 164 106 L166 176 L126 176 Z" />
            {/* Golden Triangle Group Guide */}
            <path d="M100 38 L24 196 L176 196 Z" stroke="#34d399" strokeWidth="1.5" />
          </g>
        )}
      </svg>

      {/* Posing tip pill */}
      <div
        className="glass-pill"
        style={{
          position: 'absolute',
          bottom: 84,
          left: '50%',
          transform: 'translateX(-50%)',
          padding: '5px 12px',
          borderRadius: 12,
          fontSize: 10.5,
          fontWeight: 600,
          color: '#fef08a',
          maxWidth: '88%',
          textAlign: 'center',
          lineHeight: 1.35
        }}
      >
        ✦ {pose.title}: {pose.tip}
      </div>
    </div>
  );
};
