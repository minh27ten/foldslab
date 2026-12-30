import type { ProceduralArtPreset } from './types';

export type RpgTokenType =
  | 'D6'
  | 'D8'
  | 'D20'
  | 'HP'
  | 'AC'
  | 'ATK'
  | 'GOLD'
  | 'SKULL'
  | 'STAR';

export const RPG_TOKENS: readonly RpgTokenType[] = [
  'D6',
  'D8',
  'D20',
  'HP',
  'AC',
  'ATK',
  'GOLD',
  'SKULL',
  'STAR',
] as const;

export interface ArtPalette {
  paper: string;
  ink: string;
  accent: string;
  surface: string;
  onAccent?: string;
  lowInk?: boolean;
}

function contrastInkOnHex(hex: string): string {
  const clean = hex.replace('#', '');
  if (clean.length < 6) return '#000000';
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return lum > 0.42 ? '#000000' : '#FFFFFF';
}

/**
 * Draws crisp inline vector RPG tokens at (x, y) baseline box of size `size`.
 */
export function drawRpgToken(
  ctx: CanvasRenderingContext2D,
  token: RpgTokenType,
  x: number,
  y: number,
  size: number,
  inkColor: string,
  accentColor: string,
  paperColor: string,
): void {
  ctx.save();
  const cx = x + size / 2;
  const cy = y + size / 2;
  const r = size * 0.44;
  const onAccent = contrastInkOnHex(accentColor);
  ctx.lineWidth = Math.max(1.2, size * 0.1);
  ctx.lineJoin = 'miter';
  ctx.lineCap = 'square';

  switch (token) {
    case 'D6': {
      ctx.fillStyle = accentColor;
      ctx.strokeStyle = inkColor;
      ctx.fillRect(x + 1, y + 1, size - 2, size - 2);
      ctx.strokeRect(x + 1, y + 1, size - 2, size - 2);
      // 5-pip die pattern
      ctx.fillStyle = onAccent;
      const dotR = Math.max(1, size * 0.09);
      const off = size * 0.24;
      const pts = [
        [cx - off, cy - off],
        [cx + off, cy - off],
        [cx, cy],
        [cx - off, cy + off],
        [cx + off, cy + off],
      ];
      for (const [px, py] of pts) {
        ctx.beginPath();
        ctx.arc(px, py, dotR, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'D8': {
      ctx.beginPath();
      ctx.moveTo(cx, cy - r * 0.95);
      ctx.lineTo(cx + r * 0.84, cy);
      ctx.lineTo(cx, cy + r * 0.95);
      ctx.lineTo(cx - r * 0.84, cy);
      ctx.closePath();
      ctx.fillStyle = accentColor;
      ctx.fill();
      ctx.strokeStyle = inkColor;
      ctx.stroke();
      ctx.strokeStyle = onAccent;
      ctx.beginPath();
      ctx.moveTo(cx - r * 0.84, cy);
      ctx.lineTo(cx + r * 0.84, cy);
      ctx.moveTo(cx, cy - r * 0.95);
      ctx.lineTo(cx, cy + r * 0.95);
      ctx.stroke();
      break;
    }
    case 'D20': {
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const angle = (Math.PI / 3) * i - Math.PI / 2;
        const px = cx + Math.cos(angle) * r;
        const py = cy + Math.sin(angle) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = accentColor;
      ctx.fill();
      ctx.strokeStyle = inkColor;
      ctx.stroke();
      // Inner triangle
      ctx.strokeStyle = onAccent;
      ctx.beginPath();
      ctx.moveTo(cx, cy - r * 0.65);
      ctx.lineTo(cx + r * 0.56, cy + r * 0.42);
      ctx.lineTo(cx - r * 0.56, cy + r * 0.42);
      ctx.closePath();
      ctx.stroke();
      break;
    }
    case 'HP': {
      ctx.beginPath();
      ctx.moveTo(cx, cy + r * 0.85);
      ctx.lineTo(cx - r * 0.9, cy - r * 0.05);
      ctx.lineTo(cx - r * 0.48, cy - r * 0.72);
      ctx.lineTo(cx, cy - r * 0.25);
      ctx.lineTo(cx + r * 0.48, cy - r * 0.72);
      ctx.lineTo(cx + r * 0.9, cy - r * 0.05);
      ctx.closePath();
      ctx.fillStyle = accentColor;
      ctx.fill();
      ctx.strokeStyle = inkColor;
      ctx.stroke();
      break;
    }
    case 'AC': {
      ctx.beginPath();
      ctx.moveTo(cx - r * 0.8, cy - r * 0.8);
      ctx.lineTo(cx + r * 0.8, cy - r * 0.8);
      ctx.lineTo(cx + r * 0.8, cy + r * 0.05);
      ctx.lineTo(cx, cy + r * 0.92);
      ctx.lineTo(cx - r * 0.8, cy + r * 0.05);
      ctx.closePath();
      ctx.fillStyle = paperColor;
      ctx.fill();
      ctx.strokeStyle = inkColor;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx, cy - r * 0.8);
      ctx.lineTo(cx, cy + r * 0.9);
      ctx.stroke();
      break;
    }
    case 'ATK': {
      ctx.strokeStyle = inkColor;
      ctx.fillStyle = accentColor;
      // Diagonal blade
      ctx.beginPath();
      ctx.moveTo(cx - r * 0.75, cy + r * 0.75);
      ctx.lineTo(cx + r * 0.75, cy - r * 0.75);
      ctx.lineWidth = Math.max(1.8, size * 0.16);
      ctx.stroke();
      // Crossguard
      ctx.beginPath();
      ctx.moveTo(cx - r * 0.55, cy + r * 0.05);
      ctx.lineTo(cx - r * 0.05, cy + r * 0.55);
      ctx.lineWidth = Math.max(1.5, size * 0.13);
      ctx.stroke();
      break;
    }
    case 'GOLD': {
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.88, 0, Math.PI * 2);
      ctx.fillStyle = accentColor;
      ctx.fill();
      ctx.strokeStyle = inkColor;
      ctx.stroke();
      ctx.beginPath();
      ctx.rect(cx - r * 0.25, cy - r * 0.25, r * 0.5, r * 0.5);
      ctx.fillStyle = paperColor;
      ctx.fill();
      ctx.stroke();
      break;
    }
    case 'SKULL': {
      ctx.fillStyle = inkColor;
      ctx.strokeStyle = inkColor;
      // Cranium
      ctx.beginPath();
      ctx.arc(cx, cy - r * 0.12, r * 0.76, Math.PI, 0);
      ctx.lineTo(cx + r * 0.52, cy + r * 0.42);
      ctx.lineTo(cx + r * 0.42, cy + r * 0.85);
      ctx.lineTo(cx - r * 0.42, cy + r * 0.85);
      ctx.lineTo(cx - r * 0.52, cy + r * 0.42);
      ctx.closePath();
      ctx.fill();
      // Eye sockets
      ctx.fillStyle = paperColor;
      ctx.fillRect(cx - r * 0.42, cy - r * 0.2, r * 0.28, r * 0.28);
      ctx.fillRect(cx + r * 0.14, cy - r * 0.2, r * 0.28, r * 0.28);
      // Teeth notch
      ctx.fillRect(cx - r * 0.08, cy + r * 0.45, r * 0.16, r * 0.35);
      break;
    }
    case 'STAR': {
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const angle = (Math.PI / 5) * i - Math.PI / 2;
        const rad = i % 2 === 0 ? r * 0.95 : r * 0.42;
        const px = cx + Math.cos(angle) * rad;
        const py = cy + Math.sin(angle) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = accentColor;
      ctx.fill();
      ctx.strokeStyle = inkColor;
      ctx.stroke();
      break;
    }
  }
  ctx.restore();
}

/**
 * Renders deterministic, crisp procedural TTRPG vector maps and architectural diagrams.
 */
export function drawProceduralArt(
  ctx: CanvasRenderingContext2D,
  preset: ProceduralArtPreset,
  w: number,
  h: number,
  palette: ArtPalette,
): void {
  ctx.save();
  ctx.fillStyle = palette.surface;
  ctx.fillRect(0, 0, w, h);

  switch (preset) {
    case 'dungeon-map':
      drawDungeonMap(ctx, w, h, palette);
      break;
    case 'hex-grid':
      drawHexWilderness(ctx, w, h, palette);
      break;
    case 'scifi-blueprint':
      drawSciFiBlueprint(ctx, w, h, palette);
      break;
    case 'iso-tower':
      drawIsoTower(ctx, w, h, palette);
      break;
  }

  ctx.restore();
}

function drawDungeonMap(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  p: ArtPalette,
): void {
  const step = Math.max(12, Math.round(w / 22));
  // Background grid + hatching
  ctx.strokeStyle = p.ink;
  ctx.globalAlpha = 0.15;
  ctx.lineWidth = 1;
  for (let x = 0; x <= w; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let y = 0; y <= h; y += step) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }
  // Diagonal rock crosshatch outside rooms
  ctx.globalAlpha = 0.12;
  for (let d = -h; d < w + h; d += step * 0.75) {
    ctx.beginPath();
    ctx.moveTo(d, 0);
    ctx.lineTo(d + h, h);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // Define rooms in normalized 0..1 coordinates
  const rooms = [
    { id: '01', name: 'ENTRY', x: 0.06, y: 0.56, rw: 0.2, rh: 0.3 },
    { id: '02', name: 'OSSUARY', x: 0.08, y: 0.12, rw: 0.24, rh: 0.28 },
    { id: '03', name: 'NAVE', x: 0.37, y: 0.32, rw: 0.26, rh: 0.38 },
    { id: '04', name: 'BELL', x: 0.42, y: 0.07, rw: 0.17, rh: 0.17 },
    { id: '05', name: 'CRYPT', x: 0.72, y: 0.14, rw: 0.22, rh: 0.32 },
    { id: '06', name: 'VAULT', x: 0.7, y: 0.62, rw: 0.23, rh: 0.26 },
  ];

  // Corridors
  const corridors: [number, number, number, number][] = [
    [0.16, 0.4, 0.04, 0.16], // 02 -> 01
    [0.26, 0.68, 0.11, 0.06], // 01 -> 03
    [0.32, 0.24, 0.12, 0.05], // 02 -> 04
    [0.48, 0.24, 0.05, 0.08], // 04 -> 03
    [0.63, 0.42, 0.09, 0.06], // 03 -> 05
    [0.63, 0.66, 0.07, 0.06], // 03 -> 06
    [0.81, 0.46, 0.04, 0.16], // 05 -> 06 secret
  ];

  // Draw corridor fills & thick outer walls
  const wallW = Math.max(2, w * 0.008);
  for (const [cx, cy, cw, ch] of corridors) {
    ctx.fillStyle = p.paper;
    ctx.fillRect(cx * w, cy * h, cw * w, ch * h);
    ctx.strokeStyle = p.ink;
    ctx.lineWidth = wallW;
    ctx.strokeRect(cx * w, cy * h, cw * w, ch * h);
  }

  // Draw rooms with hard shadow
  for (const rm of rooms) {
    const rx = rm.x * w;
    const ry = rm.y * h;
    const rw = rm.rw * w;
    const rh = rm.rh * h;

    ctx.fillStyle = p.ink;
    ctx.fillRect(rx + wallW * 1.3, ry + wallW * 1.3, rw, rh);

    ctx.fillStyle = p.paper;
    ctx.fillRect(rx, ry, rw, rh);
    ctx.strokeStyle = p.ink;
    ctx.lineWidth = wallW;
    ctx.strokeRect(rx, ry, rw, rh);

    // Room floor grid
    ctx.save();
    ctx.beginPath();
    ctx.rect(rx, ry, rw, rh);
    ctx.clip();
    ctx.strokeStyle = p.ink;
    ctx.globalAlpha = 0.14;
    ctx.lineWidth = 1;
    for (let gx = rx; gx < rx + rw; gx += step * 0.7) {
      ctx.beginPath();
      ctx.moveTo(gx, ry);
      ctx.lineTo(gx, ry + rh);
      ctx.stroke();
    }
    for (let gy = ry; gy < ry + rh; gy += step * 0.7) {
      ctx.beginPath();
      ctx.moveTo(rx, gy);
      ctx.lineTo(rx + rw, gy);
      ctx.stroke();
    }
    ctx.restore();

    // Room ID badge
    const accentInk = p.onAccent ?? contrastInkOnHex(p.accent);
    const badgeSize = Math.max(12, Math.round(w * 0.055));
    ctx.fillStyle = rm.id === '06' ? p.accent : p.ink;
    ctx.fillRect(rx, ry, badgeSize * 1.25, badgeSize * 0.85);
    ctx.fillStyle = rm.id === '06' ? accentInk : p.paper;
    ctx.font = `700 ${Math.max(10, Math.round(badgeSize * 0.56))}px 'Space Mono', Consolas, monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(rm.id, rx + badgeSize * 0.62, ry + badgeSize * 0.44);

    // Label
    ctx.fillStyle = p.ink;
    ctx.font = `700 ${Math.max(10, Math.round(w * 0.028))}px 'Space Mono', Consolas, monospace`;
    ctx.fillText(rm.name, rx + rw / 2, ry + rh * 0.64);
  }

  // Pillars in Nave (03)
  const nav = rooms[2];
  ctx.fillStyle = p.ink;
  const pSize = Math.max(4, w * 0.016);
  for (const px of [0.22, 0.78]) {
    for (const py of [0.28, 0.72]) {
      ctx.fillRect(
        (nav.x + nav.rw * px) * w - pSize / 2,
        (nav.y + nav.rh * py) * h - pSize / 2,
        pSize,
        pSize,
      );
    }
  }

  // Stairs in Entry (01)
  const ent = rooms[0];
  ctx.strokeStyle = p.ink;
  ctx.lineWidth = Math.max(1.2, w * 0.004);
  for (let i = 0; i < 4; i++) {
    const sy = (ent.y + ent.rh * 0.72) * h + i * (h * 0.032);
    ctx.beginPath();
    ctx.moveTo((ent.x + ent.rw * 0.25) * w, sy);
    ctx.lineTo((ent.x + ent.rw * 0.75) * w, sy);
    ctx.stroke();
  }

  // Secret door marker between 05 & 06
  const sx = 0.83 * w;
  const sy = 0.54 * h;
  const sr = Math.max(7, w * 0.025);
  ctx.fillStyle = p.accent;
  ctx.fillRect(sx - sr, sy - sr, sr * 2, sr * 2);
  ctx.strokeStyle = p.ink;
  ctx.lineWidth = Math.max(1.5, w * 0.005);
  ctx.strokeRect(sx - sr, sy - sr, sr * 2, sr * 2);
  ctx.fillStyle = p.onAccent ?? contrastInkOnHex(p.accent);
  ctx.font = `700 ${Math.max(10, Math.round(sr * 1.3))}px 'Space Mono', Consolas, monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('S', sx, sy + 0.5);

  // Compass rose top-right margin
  const crr = Math.max(7, Math.min(w * 0.03, h * 0.065));
  const labelFont = Math.max(10, Math.round(crr * 0.85));
  const crx = w * 0.93;
  const cry = Math.max(crr + labelFont + 8, h * 0.16);
  ctx.strokeStyle = p.ink;
  ctx.lineWidth = Math.max(1.4, w * 0.005);
  ctx.beginPath();
  ctx.moveTo(crx, cry - crr);
  ctx.lineTo(crx, cry + crr);
  ctx.moveTo(crx - crr * 0.7, cry);
  ctx.lineTo(crx + crr * 0.7, cry);
  ctx.stroke();
  ctx.fillStyle = p.ink;
  ctx.font = `700 ${labelFont}px 'Space Mono', Consolas, monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('N', crx, cry - crr - Math.max(5, labelFont * 0.65));
}

function drawHexWilderness(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  p: ArtPalette,
): void {
  const radius = Math.max(18, Math.min(w / 9.2, h / 5.2));
  const hexH = Math.sqrt(3) * radius;
  const dx = radius * 1.5;
  const cols = Math.ceil(w / dx) + 1;
  const rows = Math.ceil(h / hexH) + 1;

  const drawHex = (cx: number, cy: number, r: number) => {
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI / 3) * i;
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  };

  for (let c = 0; c < cols; c++) {
    for (let r = 0; r < rows; r++) {
      const cx = c * dx + radius * 0.85;
      const cy = r * hexH + (c % 2 === 1 ? hexH / 2 : 0) + radius * 0.7;
      if (cx - radius > w || cy - radius > h) continue;

      const hash = (c * 31 + r * 17) % 11;
      drawHex(cx, cy, radius);
      ctx.fillStyle = hash === 4 ? p.accent : p.paper;
      ctx.fill();
      ctx.strokeStyle = p.ink;
      ctx.lineWidth = Math.max(1.5, w * 0.005);
      ctx.stroke();

      // Terrain glyphs
      const accentInk = p.onAccent ?? contrastInkOnHex(p.accent);
      ctx.strokeStyle = hash === 4 ? accentInk : p.ink;
      ctx.fillStyle = hash === 4 ? accentInk : p.ink;
      ctx.lineWidth = Math.max(1.4, radius * 0.07);

      if (hash === 0 || hash === 5) {
        // Mountain peaks
        ctx.beginPath();
        ctx.moveTo(cx - radius * 0.45, cy + radius * 0.2);
        ctx.lineTo(cx - radius * 0.1, cy - radius * 0.32);
        ctx.lineTo(cx + radius * 0.2, cy + radius * 0.2);
        ctx.moveTo(cx, cy + radius * 0.2);
        ctx.lineTo(cx + radius * 0.26, cy - radius * 0.2);
        ctx.lineTo(cx + radius * 0.5, cy + radius * 0.2);
        ctx.stroke();
      } else if (hash === 1 || hash === 6 || hash === 9) {
        // Pine trees
        for (const tx of [-radius * 0.26, radius * 0.18]) {
          ctx.beginPath();
          ctx.moveTo(cx + tx, cy - radius * 0.28);
          ctx.lineTo(cx + tx - radius * 0.18, cy + radius * 0.16);
          ctx.lineTo(cx + tx + radius * 0.18, cy + radius * 0.16);
          ctx.closePath();
          ctx.stroke();
        }
      } else if (hash === 4) {
        // Ruined keep / POI
        const kw = radius * 0.56;
        const kh = radius * 0.44;
        ctx.fillRect(cx - kw / 2, cy - kh / 2, kw, kh);
        ctx.fillStyle = p.accent;
        ctx.fillRect(cx - kw * 0.15, cy, kw * 0.3, kh * 0.5);
      } else if (hash === 2 || hash === 7) {
        // Marsh waves
        for (const wy of [-radius * 0.12, radius * 0.12]) {
          ctx.beginPath();
          ctx.moveTo(cx - radius * 0.35, cy + wy);
          ctx.lineTo(cx + radius * 0.35, cy + wy);
          ctx.stroke();
        }
      }

      // Coordinate label
      ctx.fillStyle = hash === 4 ? (p.onAccent ?? contrastInkOnHex(p.accent)) : p.ink;
      ctx.font = `700 ${Math.max(10, Math.round(radius * 0.3))}px 'Space Mono', Consolas, monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${String(c + 1).padStart(2, '0')}.${String(r + 1).padStart(2, '0')}`, cx, cy + radius * 0.55);
    }
  }
}

function drawSciFiBlueprint(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  p: ArtPalette,
): void {
  const isLowInk = Boolean(p.lowInk);
  const bg = isLowInk ? p.paper : p.ink;
  const linePrimary = isLowInk ? p.ink : p.paper;
  const lineAccent = isLowInk ? p.ink : p.accent;

  // Blueprint contrast frame (printer-friendly light paper when Low-Ink is active)
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle technical grid
  const step = Math.max(12, Math.round(w / 24));
  ctx.strokeStyle = lineAccent;
  ctx.globalAlpha = isLowInk ? 0.15 : 0.22;
  ctx.lineWidth = 1;
  for (let x = 0; x <= w; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let y = 0; y <= h; y += step) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // Ship hull silhouette (angular industrial salvage hull)
  const lw = Math.max(2, w * 0.007);
  ctx.strokeStyle = linePrimary;
  ctx.lineWidth = lw;
  ctx.beginPath();
  ctx.moveTo(w * 0.08, h * 0.38);
  ctx.lineTo(w * 0.24, h * 0.16);
  ctx.lineTo(w * 0.72, h * 0.16);
  ctx.lineTo(w * 0.92, h * 0.34);
  ctx.lineTo(w * 0.92, h * 0.66);
  ctx.lineTo(w * 0.72, h * 0.84);
  ctx.lineTo(w * 0.24, h * 0.84);
  ctx.lineTo(w * 0.08, h * 0.62);
  ctx.closePath();
  ctx.fillStyle = p.surface;
  ctx.globalAlpha = isLowInk ? 0.5 : 0.18;
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.stroke();

  // Internal deck modules
  const decks = [
    { code: 'A1', label: 'BRIDGE', x: 0.74, y: 0.34, rw: 0.14, rh: 0.32, hot: false },
    { code: 'B2', label: 'CRYO', x: 0.5, y: 0.22, rw: 0.2, rh: 0.24, hot: false },
    { code: 'B3', label: 'MEDBAY', x: 0.5, y: 0.54, rw: 0.2, rh: 0.24, hot: false },
    { code: 'C4', label: 'CORE', x: 0.26, y: 0.24, rw: 0.19, rh: 0.52, hot: true },
    { code: 'D0', label: 'AIRLOCK', x: 0.11, y: 0.4, rw: 0.11, rh: 0.2, hot: false },
  ];

  // Central spine corridor
  ctx.strokeStyle = lineAccent;
  ctx.lineWidth = Math.max(1.5, w * 0.005);
  ctx.strokeRect(w * 0.22, h * 0.46, w * 0.52, h * 0.08);

  for (const d of decks) {
    const rx = d.x * w;
    const ry = d.y * h;
    const rw = d.rw * w;
    const rh = d.rh * h;

    ctx.strokeStyle = d.hot ? lineAccent : linePrimary;
    ctx.lineWidth = Math.max(1.8, w * (d.hot && isLowInk ? 0.009 : 0.006));
    ctx.strokeRect(rx, ry, rw, rh);

    if (d.hot) {
      // Reactor core rings
      ctx.beginPath();
      ctx.arc(rx + rw / 2, ry + rh / 2, Math.min(rw, rh) * 0.28, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(rx + rw / 2, ry + rh / 2, Math.min(rw, rh) * 0.12, 0, Math.PI * 2);
      if (isLowInk) {
        ctx.stroke();
      } else {
        ctx.fillStyle = p.accent;
        ctx.fill();
      }
    }

    ctx.fillStyle = d.hot ? lineAccent : linePrimary;
    ctx.font = `700 ${Math.max(10, Math.round(w * 0.03))}px 'Space Mono', Consolas, monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(d.code, rx + rw / 2, ry + rh * 0.34);
    ctx.font = `700 ${Math.max(10, Math.round(w * 0.023))}px 'Space Mono', Consolas, monospace`;
    ctx.fillText(d.label, rx + rw / 2, ry + rh * 0.72);
  }

  // Telemetry frame header
  ctx.fillStyle = lineAccent;
  ctx.font = `700 ${Math.max(10, Math.round(w * 0.026))}px 'Space Mono', Consolas, monospace`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText('DECKPLAN // SALVAGE-07', w * 0.03, h * 0.04);
  ctx.textAlign = 'right';
  ctx.fillText('O2: 41%  HULL: BREACH', w * 0.97, h * 0.04);
}

function drawIsoTower(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  p: ArtPalette,
): void {
  // Technical elevation lines
  ctx.strokeStyle = p.ink;
  ctx.globalAlpha = 0.16;
  ctx.lineWidth = 1;
  for (let i = 1; i <= 4; i++) {
    const y = (h / 5) * i;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  const drawIsoBox = (
    cx: number,
    baseY: number,
    halfW: number,
    depth: number,
    height: number,
    accentTop: boolean,
  ) => {
    const topY = baseY - height;
    const lw = Math.max(1.8, w * 0.006);

    // Top face
    ctx.beginPath();
    ctx.moveTo(cx, topY - depth);
    ctx.lineTo(cx + halfW, topY);
    ctx.lineTo(cx, topY + depth);
    ctx.lineTo(cx - halfW, topY);
    ctx.closePath();
    ctx.fillStyle = accentTop ? p.accent : p.paper;
    ctx.fill();
    ctx.strokeStyle = p.ink;
    ctx.lineWidth = lw;
    ctx.stroke();

    // Left face
    ctx.beginPath();
    ctx.moveTo(cx - halfW, topY);
    ctx.lineTo(cx, topY + depth);
    ctx.lineTo(cx, baseY + depth);
    ctx.lineTo(cx - halfW, baseY);
    ctx.closePath();
    ctx.fillStyle = p.paper;
    ctx.fill();
    ctx.stroke();

    // Right face (shaded with hatching)
    ctx.beginPath();
    ctx.moveTo(cx, topY + depth);
    ctx.lineTo(cx + halfW, topY);
    ctx.lineTo(cx + halfW, baseY);
    ctx.lineTo(cx, baseY + depth);
    ctx.closePath();
    ctx.fillStyle = p.surface;
    ctx.fill();
    ctx.stroke();

    // Vertical hatch lines on right face
    ctx.save();
    ctx.clip();
    ctx.strokeStyle = p.ink;
    ctx.globalAlpha = 0.25;
    ctx.lineWidth = 1;
    for (let hx = cx; hx < cx + halfW; hx += Math.max(5, halfW / 6)) {
      ctx.beginPath();
      ctx.moveTo(hx, topY);
      ctx.lineTo(hx, baseY + depth);
      ctx.stroke();
    }
    ctx.restore();
  };

  const cx = w * 0.5;
  // 4 stacked isometric tiers from base up
  drawIsoBox(cx, h * 0.84, w * 0.28, h * 0.11, h * 0.2, false);
  drawIsoBox(cx, h * 0.64, w * 0.22, h * 0.09, h * 0.19, false);
  drawIsoBox(cx, h * 0.45, w * 0.16, h * 0.07, h * 0.17, false);
  drawIsoBox(cx, h * 0.28, w * 0.11, h * 0.055, h * 0.12, true);

  // Vault entrance archway on base left face
  ctx.fillStyle = p.ink;
  ctx.fillRect(cx - w * 0.17, h * 0.72, w * 0.06, h * 0.13);

  // Elevation callout labels
  const levels = [
    { tag: 'L4 SPIRE', y: h * 0.2 },
    { tag: 'L3 VAULT', y: h * 0.39 },
    { tag: 'L2 MARKET', y: h * 0.58 },
    { tag: 'L1 GATE', y: h * 0.79 },
  ];
  ctx.font = `700 ${Math.max(8, Math.round(w * 0.028))}px 'Space Mono', Consolas, monospace`;
  ctx.textBaseline = 'middle';
  for (const lv of levels) {
    ctx.strokeStyle = p.ink;
    ctx.lineWidth = Math.max(1.2, w * 0.004);
    ctx.beginPath();
    ctx.moveTo(w * 0.05, lv.y);
    ctx.lineTo(w * 0.21, lv.y);
    ctx.stroke();
    ctx.fillStyle = p.ink;
    ctx.textAlign = 'left';
    ctx.fillText(lv.tag, w * 0.04, lv.y - Math.max(8, h * 0.045));
  }
}
