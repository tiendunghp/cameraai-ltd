import { FilmProfile, GeoStampData, WatermarkSettings } from '../types';

export function formatCoordDMS(value: number, isLat: boolean): string {
  const abs = Math.abs(value);
  const deg = Math.floor(abs);
  const minFloat = (abs - deg) * 60;
  const min = Math.floor(minFloat);
  const sec = ((minFloat - min) * 60).toFixed(1);
  const dir = isLat ? (value >= 0 ? 'N' : 'S') : value >= 0 ? 'E' : 'W';
  return `${deg}°${String(min).padStart(2, '0')}'${sec}"${dir}`;
}

export function formatCoordCompact(lat: number | null, lng: number | null): string {
  if (lat === null || lng === null) return 'GPS đang định vị...';
  const latDir = lat >= 0 ? 'N' : 'S';
  const lngDir = lng >= 0 ? 'E' : 'W';
  return `${Math.abs(lat).toFixed(5)}°${latDir}, ${Math.abs(lng).toFixed(5)}°${lngDir}`;
}

export function formatDateTimeVN(date: Date): { dateStr: string; timeStr: string; full: string } {
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = date.getFullYear();
  const hh = String(date.getHours()).padStart(2, '0');
  const min = String(date.getMinutes()).padStart(2, '0');
  const ss = String(date.getSeconds()).padStart(2, '0');
  return {
    dateStr: `${dd}/${mm}/${yyyy}`,
    timeStr: `${hh}:${min}:${ss}`,
    full: `${dd}/${mm}/${yyyy} • ${hh}:${min}:${ss}`
  };
}

export interface StampPayload {
  geo: GeoStampData;
  profile: FilmProfile;
  lensLabel: string;
  iso: number;
  shutterSpeed: string;
  settings: WatermarkSettings;
}

export function resolveEffectiveGeoStamp(
  geo: GeoStampData,
  settings: WatermarkSettings
): GeoStampData {
  if (!settings.useCustomStamp) return geo;

  const parsedLat = settings.customLatitude.trim() !== '' ? Number(settings.customLatitude) : NaN;
  const parsedLng = settings.customLongitude.trim() !== '' ? Number(settings.customLongitude) : NaN;
  const parsedDate = settings.customDateTime.trim() !== '' ? new Date(settings.customDateTime) : null;

  return {
    ...geo,
    latitude: !Number.isNaN(parsedLat) && Math.abs(parsedLat) <= 90 ? parsedLat : geo.latitude,
    longitude: !Number.isNaN(parsedLng) && Math.abs(parsedLng) <= 180 ? parsedLng : geo.longitude,
    locationLabel: settings.customLocationName.trim() || geo.locationLabel,
    timestamp: parsedDate && !Number.isNaN(parsedDate.getTime()) ? parsedDate : geo.timestamp
  };
}

export function toDateTimeLocalString(date: Date): string {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  const hh = String(date.getHours()).padStart(2, '0');
  const min = String(date.getMinutes()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}T${hh}:${min}`;
}

/**
 * Stamps GPS coordinates, location label, date/time, and camera simulation profile
 * onto the final captured photo canvas.
 */
export function applyPhotoWatermark(
  sourceCanvas: HTMLCanvasElement,
  payload: StampPayload
): HTMLCanvasElement {
  const { profile, lensLabel, iso, shutterSpeed, settings } = payload;
  if (!settings.enabled) return sourceCanvas;
  const geo = resolveEffectiveGeoStamp(payload.geo, settings);

  const w = sourceCanvas.width;
  const h = sourceCanvas.height;
  const dt = formatDateTimeVN(geo.timestamp);
  const coords = formatCoordCompact(geo.latitude, geo.longitude);

  // Leica-style studio bar adds a crisp bottom frame
  if (settings.style === 'leica-bar') {
    const barH = Math.max(76, Math.round(h * 0.11));
    const out = document.createElement('canvas');
    out.width = w;
    out.height = h + barH;
    const ctx = out.getContext('2d');
    if (!ctx) return sourceCanvas;

    ctx.drawImage(sourceCanvas, 0, 0);
    ctx.fillStyle = '#09090b';
    ctx.fillRect(0, h, w, barH);
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(0, h, w, 1);

    const padX = Math.round(w * 0.045);
    const midY = h + barH * 0.5;
    const titleSize = Math.max(15, Math.round(barH * 0.25));
    const subSize = Math.max(11, Math.round(barH * 0.175));

    // Left: Device Name / Brand + Film Simulation
    ctx.fillStyle = '#f8fafc';
    ctx.font = `700 ${titleSize}px "Be Vietnam Pro", -apple-system, BlinkMacSystemFont, sans-serif`;
    ctx.textBaseline = 'bottom';
    const deviceTitle =
      settings.showDeviceName && settings.customDeviceName.trim()
        ? `${settings.customDeviceName.trim()}  •  CameraAi.LTD`
        : 'CameraAi.LTD';
    ctx.fillText(deviceTitle, padX, midY - 2);

    if (settings.showProfileBadge) {
      ctx.fillStyle = '#f5b82e';
      ctx.font = `600 ${subSize}px -apple-system, BlinkMacSystemFont, sans-serif`;
      ctx.textBaseline = 'top';
      ctx.fillText(`${profile.brand.toUpperCase()} • ${profile.name}`, padX, midY + 4);
    }

    // Right: Coordinates + Date/Time + EXIF
    ctx.textAlign = 'right';
    if (settings.showDateTime || settings.showExif) {
      ctx.fillStyle = '#f8fafc';
      ctx.font = `600 ${subSize}px ui-monospace, SFMono-Regular, monospace`;
      ctx.textBaseline = 'bottom';
      const topRight = [
        settings.showExif ? `${lensLabel}  ${shutterSpeed}  ISO ${iso}` : '',
        settings.showDateTime ? dt.full : ''
      ]
        .filter(Boolean)
        .join('  |  ');
      ctx.fillText(topRight, w - padX, midY - 2);
    }

    if (settings.showCoordinates || settings.showLocationName) {
      ctx.fillStyle = 'rgba(248,250,252,0.72)';
      ctx.font = `500 ${Math.round(subSize * 0.92)}px ui-monospace, SFMono-Regular, monospace`;
      ctx.textBaseline = 'top';
      const locLine = [
        settings.showLocationName ? geo.locationLabel : '',
        settings.showCoordinates ? coords : ''
      ]
        .filter(Boolean)
        .join(' • ');
      ctx.fillText(locLine, w - padX, midY + 4);
    }

    return out;
  }

  // Overlay styles: 'minimal-hud' or 'film-frame'
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const ctx = out.getContext('2d');
  if (!ctx) return sourceCanvas;
  ctx.drawImage(sourceCanvas, 0, 0);

  const pad = Math.round(w * 0.036);
  const fontSize = Math.max(12, Math.round(w * 0.025));

  if (settings.style === 'film-frame') {
    // Classic analog amber-orange quartz date & GPS stamp in bottom-right
    ctx.save();
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    ctx.shadowColor = 'rgba(255, 115, 0, 0.72)';
    ctx.shadowBlur = 10;
    ctx.fillStyle = '#ff9838';
    ctx.font = `700 ${Math.round(fontSize * 1.12)}px ui-monospace, SFMono-Regular, monospace`;

    let y = h - pad;
    if (settings.showCoordinates) {
      ctx.fillText(coords, w - pad, y);
      y -= Math.round(fontSize * 1.35);
    }
    if (settings.showDateTime) {
      ctx.fillText(`${dt.dateStr}  ${dt.timeStr}`, w - pad, y);
      y -= Math.round(fontSize * 1.35);
    }
    if (settings.showLocationName) {
      ctx.font = `600 ${Math.round(fontSize * 0.92)}px -apple-system, sans-serif`;
      ctx.fillText(geo.locationLabel, w - pad, y);
    }
    if (settings.showProfileBadge || settings.showDeviceName) {
      ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(255, 178, 92, 0.92)';
      ctx.font = `700 ${Math.round(fontSize * 0.95)}px "JetBrains Mono", ui-monospace, monospace`;
      const devLabel =
        settings.showDeviceName && settings.customDeviceName.trim()
          ? `${settings.customDeviceName.trim()} // `
          : 'CameraAi.LTD // ';
      ctx.fillText(`${devLabel}${profile.brand} ${profile.shortName}`, pad, h - pad);
    }
    ctx.restore();
    return out;
  }

  // Default: minimal-hud translucent dark glass pill at bottom-left
  const lines: string[] = [];
  if (settings.showDeviceName && settings.customDeviceName.trim()) {
    lines.push(`📷 ${settings.customDeviceName.trim()}`);
  }
  if (settings.showDateTime) lines.push(dt.full);
  if (settings.showLocationName) lines.push(geo.locationLabel);
  if (settings.showCoordinates) lines.push(`GPS ${coords}`);
  if (settings.showProfileBadge || settings.showExif) {
    const meta = [
      settings.showProfileBadge ? `${profile.brand} ${profile.name}` : '',
      settings.showExif ? `${lensLabel} • ${shutterSpeed} • ISO ${iso}` : ''
    ]
      .filter(Boolean)
      .join('  |  ');
    lines.push(meta);
  }
  if (lines.length === 0) return out;

  const lineH = Math.round(fontSize * 1.42);
  ctx.font = `600 ${fontSize}px "Be Vietnam Pro", -apple-system, sans-serif`;
  let maxTextW = 0;
  for (const l of lines) {
    maxTextW = Math.max(maxTextW, ctx.measureText(l).width);
  }

  const boxPadX = Math.round(fontSize * 0.9);
  const boxPadY = Math.round(fontSize * 0.65);
  const boxW = Math.min(w - pad * 2, maxTextW + boxPadX * 2);
  const boxH = lines.length * lineH + boxPadY * 2;
  const boxX = pad;
  const boxY = h - pad - boxH;

  ctx.save();
  ctx.fillStyle = 'rgba(6, 6, 10, 0.62)';
  roundRect(ctx, boxX, boxY, boxW, boxH, Math.round(fontSize * 0.65));
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  lines.forEach((line, idx) => {
    ctx.fillStyle = idx === 0 ? '#f5b82e' : idx === lines.length - 1 ? 'rgba(255,255,255,0.75)' : '#f8fafc';
    ctx.fillText(line, boxX + boxPadX, boxY + boxPadY + idx * lineH);
  });
  ctx.restore();

  return out;
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}
