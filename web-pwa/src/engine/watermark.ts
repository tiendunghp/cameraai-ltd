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

// Cache loaded logo HTMLImageElement for instant 60fps video & photo stamping
let cachedLogoUrl = '';
let cachedLogoImg: HTMLImageElement | null = null;

function getCachedLogoImage(url: string): HTMLImageElement | null {
  if (!url) return null;
  if (url === cachedLogoUrl && cachedLogoImg && cachedLogoImg.complete && cachedLogoImg.naturalWidth > 0) {
    return cachedLogoImg;
  }
  if (url !== cachedLogoUrl) {
    cachedLogoUrl = url;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.src = url;
    cachedLogoImg = img;
  }
  return cachedLogoImg && cachedLogoImg.complete && cachedLogoImg.naturalWidth > 0 ? cachedLogoImg : null;
}

/**
 * Draws custom Logo, Project Name & Note watermark directly onto a Canvas2D context
 * (used for BOTH live video recording frames and captured high-res photos).
 */
export function drawBrandingWatermark(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  settings: WatermarkSettings
) {
  if (!settings.enabled) return;
  const hasLogo = settings.showLogo && Boolean(settings.logoDataUrl);
  const hasProject = settings.showProjectName && settings.projectName.trim().length > 0;
  const hasNote = settings.showNote && settings.customNote.trim().length > 0;
  if (!hasLogo && !hasProject && !hasNote) return;

  const padX = Math.max(28, Math.round(w * 0.072));
  const padY = Math.round(w * 0.032);
  const fontSize = Math.max(11, Math.round(w * 0.02));
  const logoImg = hasLogo ? getCachedLogoImage(settings.logoDataUrl) : null;
  const logoSize = logoImg ? Math.max(24, Math.round(w * 0.062)) : 0;

  ctx.save();
  ctx.font = `700 ${fontSize}px "Be Vietnam Pro", -apple-system, sans-serif`;
  const projW = hasProject ? ctx.measureText(settings.projectName.trim()).width : 0;
  ctx.font = `500 ${Math.round(fontSize * 0.88)}px "Be Vietnam Pro", -apple-system, sans-serif`;
  const noteW = hasNote ? ctx.measureText(settings.customNote.trim()).width : 0;
  const textW = Math.max(projW, noteW);

  const boxPadX = 9;
  const boxPadY = 6;
  const textLines = (hasProject ? 1 : 0) + (hasNote ? 1 : 0);
  const textH = textLines * Math.round(fontSize * 1.36);
  const innerH = Math.max(logoSize, textH);
  const gap = logoImg && textLines > 0 ? 7 : 0;
  const boxW = Math.min(w - padX * 2, logoSize + gap + textW + boxPadX * 2);
  const boxH = innerH + boxPadY * 2;
  const boxX = w - padX - boxW;
  const boxY = padY;

  ctx.fillStyle = 'rgba(8, 8, 12, 0.56)';
  roundRect(ctx, boxX, boxY, boxW, boxH, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 1;
  ctx.stroke();

  let curX = boxX + boxPadX;
  if (logoImg) {
    const ly = boxY + (boxH - logoSize) * 0.5;
    ctx.drawImage(logoImg, curX, ly, logoSize, logoSize);
    curX += logoSize + gap;
  }

  let curY = boxY + (boxH - textH) * 0.5;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  if (hasProject) {
    ctx.fillStyle = '#f5b82e';
    ctx.font = `700 ${fontSize}px "Be Vietnam Pro", -apple-system, sans-serif`;
    ctx.fillText(settings.projectName.trim(), curX, curY);
    curY += Math.round(fontSize * 1.38);
  }
  if (hasNote) {
    ctx.fillStyle = 'rgba(248, 250, 252, 0.9)';
    ctx.font = `500 ${Math.round(fontSize * 0.88)}px "Be Vietnam Pro", -apple-system, sans-serif`;
    ctx.fillText(settings.customNote.trim(), curX, curY);
  }
  ctx.restore();
}

/**
 * Stamps Device Name, GPS coordinates, location label, date/time, Logo, Project Name, Note,
 * and camera simulation profile onto the final captured photo canvas.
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

  if (settings.style === 'leica-bar') {
    const barH = Math.max(82, Math.round(h * 0.115));
    const out = document.createElement('canvas');
    out.width = w;
    out.height = h + barH;
    const ctx = out.getContext('2d');
    if (!ctx) return sourceCanvas;

    ctx.drawImage(sourceCanvas, 0, 0);
    drawBrandingWatermark(ctx, w, h, settings);

    ctx.fillStyle = '#09090b';
    ctx.fillRect(0, h, w, barH);
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(0, h, w, 1);

    const padX = Math.round(w * 0.045);
    const midY = h + barH * 0.5;
    const titleSize = Math.max(14, Math.round(barH * 0.24));
    const subSize = Math.max(10.5, Math.round(barH * 0.17));

    ctx.fillStyle = '#f8fafc';
    ctx.font = `700 ${titleSize}px "Be Vietnam Pro", -apple-system, sans-serif`;
    ctx.textBaseline = 'bottom';
    const deviceTitle =
      settings.showDeviceName && settings.customDeviceName.trim()
        ? `${settings.customDeviceName.trim()}  •  CameraAi.LTD`
        : 'CameraAi.LTD';
    ctx.fillText(deviceTitle, padX, midY - 2);

    if (settings.showProfileBadge) {
      ctx.fillStyle = '#f5b82e';
      ctx.font = `600 ${subSize}px "Be Vietnam Pro", -apple-system, sans-serif`;
      ctx.textBaseline = 'top';
      ctx.fillText(`${profile.brand.toUpperCase()} • ${profile.name}`, padX, midY + 4);
    }

    ctx.textAlign = 'right';
    if (settings.showDateTime || settings.showExif) {
      ctx.fillStyle = '#f8fafc';
      ctx.font = `600 ${subSize}px "JetBrains Mono", ui-monospace, monospace`;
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
      ctx.fillStyle = 'rgba(248,250,252,0.75)';
      ctx.font = `500 ${Math.round(subSize * 0.92)}px "Be Vietnam Pro", -apple-system, sans-serif`;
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

  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const ctx = out.getContext('2d');
  if (!ctx) return sourceCanvas;
  ctx.drawImage(sourceCanvas, 0, 0);

  // Chèn Logo, Tên dự án & Ghi chú ở góc trên phải
  drawBrandingWatermark(ctx, w, h, settings);

  const pad = Math.round(w * 0.036);
  const fontSize = Math.max(12, Math.round(w * 0.025));

  if (settings.style === 'film-frame') {
    ctx.save();
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    ctx.shadowColor = 'rgba(255, 115, 0, 0.72)';
    ctx.shadowBlur = 10;
    ctx.fillStyle = '#ff9838';
    ctx.font = `700 ${Math.round(fontSize * 1.1)}px "JetBrains Mono", ui-monospace, monospace`;

    let y = h - pad;
    if (settings.showCoordinates) {
      ctx.fillText(coords, w - pad, y);
      y -= Math.round(fontSize * 1.38);
    }
    if (settings.showDateTime) {
      ctx.fillText(`${dt.dateStr}  ${dt.timeStr}`, w - pad, y);
      y -= Math.round(fontSize * 1.38);
    }
    if (settings.showLocationName) {
      ctx.font = `600 ${Math.round(fontSize * 0.92)}px "Be Vietnam Pro", -apple-system, sans-serif`;
      ctx.fillText(geo.locationLabel, w - pad, y);
    }
    if (settings.showProfileBadge || settings.showDeviceName) {
      ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(255, 178, 92, 0.92)';
      ctx.font = `700 ${Math.round(fontSize * 0.94)}px "JetBrains Mono", ui-monospace, monospace`;
      const devLabel =
        settings.showDeviceName && settings.customDeviceName.trim()
          ? `${settings.customDeviceName.trim()} // `
          : 'CameraAi.LTD // ';
      ctx.fillText(`${devLabel}${profile.brand} ${profile.shortName}`, pad, h - pad);
    }
    ctx.restore();
    return out;
  }

  // Khung kính mờ mặc định ở góc dưới trái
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
    ctx.fillStyle = idx === 0 ? '#f5b82e' : idx === lines.length - 1 ? 'rgba(255,255,255,0.78)' : '#f8fafc';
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
