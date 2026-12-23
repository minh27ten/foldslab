import { preloadProjectImages, renderSinglePanelCanvas } from './panelRenderer';
import { PAPER_FORMATS } from './presets';
import type { FoldType, PamphletProject, PanelId, PaperFormatId } from './types';

export type Mockup3DBackground = 'transparent' | 'white' | 'butter' | 'yellow';

export interface Point3D {
  x: number;
  y: number;
  z: number;
}

export interface Point2D {
  x: number;
  y: number;
  z: number;
}

export interface ProjectedLeafFace {
  key: string;
  panelId: PanelId | null;
  isBackPlate: boolean;
  corners: [Point2D, Point2D, Point2D, Point2D]; // TL, TR, BR, BL
  avgZ: number;
  isFrontFacing: boolean;
}

interface LeafDef {
  key: string;
  panelId: PanelId | null;
  isBackPlate: boolean;
  localCorners: [Point3D, Point3D, Point3D, Point3D];
  hingeX: number;
  rotateYDeg: number;
  faceZOffset: number;
  hingeZLift: number;
}

function rotatePointY(p: Point3D, deg: number): Point3D {
  const rad = (deg * Math.PI) / 180;
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  return {
    x: p.x * c + p.z * s,
    y: p.y,
    z: -p.x * s + p.z * c,
  };
}

function rotatePointX(p: Point3D, deg: number): Point3D {
  const rad = (deg * Math.PI) / 180;
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  return {
    x: p.x,
    y: p.y * c - p.z * s,
    z: p.y * s + p.z * c,
  };
}

function transformLeafPoint(
  local: Point3D,
  hingeX: number,
  leafRotateY: number,
  faceZOffset: number,
  hingeZLift: number,
  globalRotX: number,
  globalRotY: number,
): Point3D {
  let p: Point3D = { x: local.x, y: local.y, z: local.z + faceZOffset };
  p = rotatePointY(p, leafRotateY);
  p.x += hingeX;
  p.z += hingeZLift;
  p = rotatePointY(p, globalRotY);
  p = rotatePointX(p, globalRotX);
  return p;
}

function projectPoint(
  p: Point3D,
  centerX: number,
  centerY: number,
  perspective: number,
): Point2D {
  const denom = Math.max(220, perspective - p.z);
  const scale = perspective / denom;
  return {
    x: centerX + p.x * scale,
    y: centerY + p.y * scale,
    z: p.z,
  };
}

function createLeafFaces(
  def: LeafDef,
  rotX: number,
  rotY: number,
  centerX: number,
  centerY: number,
  perspective: number,
): ProjectedLeafFace {
  const transformed = def.localCorners.map((c) =>
    transformLeafPoint(
      c,
      def.hingeX,
      def.rotateYDeg,
      def.faceZOffset,
      def.hingeZLift,
      rotX,
      rotY,
    ),
  ) as [Point3D, Point3D, Point3D, Point3D];

  const projected = transformed.map((p) =>
    projectPoint(p, centerX, centerY, perspective),
  ) as [Point2D, Point2D, Point2D, Point2D];

  // Screen-space 2D cross product (TL->TR x TL->BL); positive when front-facing in Y-down coords
  const ax = projected[1].x - projected[0].x;
  const ay = projected[1].y - projected[0].y;
  const bx = projected[3].x - projected[0].x;
  const by = projected[3].y - projected[0].y;
  const cross = ax * by - ay * bx;
  const avgZ = (transformed[0].z + transformed[1].z + transformed[2].z + transformed[3].z) / 4;

  return {
    key: def.key,
    panelId: def.panelId,
    isBackPlate: def.isBackPlate,
    corners: projected,
    avgZ,
    isFrontFacing: cross > 0,
  };
}

/**
 * Pure geometry solver for 3D folded sheet faces across all 4 FoldSlab layout kinds.
 * Returns back-to-front sorted visible faces.
 */
export function computeFold3DLeaves(opts: {
  format: PaperFormatId;
  foldType: FoldType;
  foldPercent: number;
  rotX: number;
  rotY: number;
  leafW: number;
  leafH: number;
  centerX?: number;
  centerY?: number;
  perspective?: number;
}): ProjectedLeafFace[] {
  const {
    format,
    foldType,
    foldPercent,
    rotX,
    rotY,
    leafW,
    leafH,
    centerX = 800,
    centerY = 600,
    perspective = 2400,
  } = opts;
  const spec = PAPER_FORMATS[format];
  const t = Math.max(0, Math.min(100, foldPercent)) / 100;
  const hw = leafW / 2;
  const hh = leafH / 2;

  const makeFrontRect = (x0: number, x1: number): [Point3D, Point3D, Point3D, Point3D] => [
    { x: x0, y: -hh, z: 0 },
    { x: x1, y: -hh, z: 0 },
    { x: x1, y: hh, z: 0 },
    { x: x0, y: hh, z: 0 },
  ];

  const makeBackRect = (x0: number, x1: number): [Point3D, Point3D, Point3D, Point3D] => [
    { x: x1, y: -hh, z: 0 },
    { x: x0, y: -hh, z: 0 },
    { x: x0, y: hh, z: 0 },
    { x: x1, y: hh, z: 0 },
  ];

  const defs: LeafDef[] = [];

  if (spec.layoutKind === 'bifold') {
    const leftAngle = t * 88;
    const rightAngle = -t * 88;
    // Left leaf hinged at x=0 extending to -leafW (Front P2, Back P1 Cover)
    defs.push(
      {
        key: 'bifold-left-front',
        panelId: 'P2',
        isBackPlate: false,
        localCorners: makeFrontRect(-leafW, 0),
        hingeX: 0,
        rotateYDeg: leftAngle,
        faceZOffset: 1,
        hingeZLift: 0,
      },
      {
        key: 'bifold-left-back',
        panelId: 'P1',
        isBackPlate: false,
        localCorners: makeBackRect(-leafW, 0),
        hingeX: 0,
        rotateYDeg: leftAngle,
        faceZOffset: -1,
        hingeZLift: 0,
      },
      {
        key: 'bifold-right-front',
        panelId: 'P3',
        isBackPlate: false,
        localCorners: makeFrontRect(0, leafW),
        hingeX: 0,
        rotateYDeg: rightAngle,
        faceZOffset: 1,
        hingeZLift: 0,
      },
      {
        key: 'bifold-right-back',
        panelId: 'P4',
        isBackPlate: false,
        localCorners: makeBackRect(0, leafW),
        hingeX: 0,
        rotateYDeg: rightAngle,
        faceZOffset: -1,
        hingeZLift: 0,
      },
    );
  } else if (spec.layoutKind === 'onepage-portrait') {
    defs.push(
      {
        key: 'portrait-left-front',
        panelId: 'P1',
        isBackPlate: false,
        localCorners: makeFrontRect(-leafW, 0),
        hingeX: 0,
        rotateYDeg: 0,
        faceZOffset: 1,
        hingeZLift: 0,
      },
      {
        key: 'portrait-left-back',
        panelId: null,
        isBackPlate: true,
        localCorners: makeBackRect(-leafW, 0),
        hingeX: 0,
        rotateYDeg: 0,
        faceZOffset: -1,
        hingeZLift: 0,
      },
      {
        key: 'portrait-right-front',
        panelId: 'P2',
        isBackPlate: false,
        localCorners: makeFrontRect(0, leafW),
        hingeX: 0,
        rotateYDeg: 0,
        faceZOffset: 1,
        hingeZLift: 0,
      },
      {
        key: 'portrait-right-back',
        panelId: null,
        isBackPlate: true,
        localCorners: makeBackRect(0, leafW),
        hingeX: 0,
        rotateYDeg: 0,
        faceZOffset: -1,
        hingeZLift: 0,
      },
    );
  } else {
    // 3-panel Trifold or One-Page Landscape
    const leftAngle = t * 176.5;
    const rightAngle = foldType === 'c-fold' ? -t * 178.5 : t * 177;
    const leftZLift = foldType === 'c-fold' ? t * 12 : t * 3;
    const isTrifold = spec.isTrifold;

    // Center Leaf
    defs.push(
      {
        key: 'center-front',
        panelId: isTrifold ? 'P4' : 'P2',
        isBackPlate: false,
        localCorners: makeFrontRect(-hw, hw),
        hingeX: 0,
        rotateYDeg: 0,
        faceZOffset: 1.5,
        hingeZLift: 0,
      },
      {
        key: 'center-back',
        panelId: isTrifold ? 'P6' : null,
        isBackPlate: !isTrifold,
        localCorners: makeBackRect(-hw, hw),
        hingeX: 0,
        rotateYDeg: 0,
        faceZOffset: -1.5,
        hingeZLift: 0,
      },
    );

    // Left Leaf hinged at x = -hw extending [-leafW..0]
    defs.push(
      {
        key: 'left-front',
        panelId: isTrifold ? 'P3' : 'P1',
        isBackPlate: false,
        localCorners: makeFrontRect(-leafW, 0),
        hingeX: -hw,
        rotateYDeg: leftAngle,
        faceZOffset: 1.5,
        hingeZLift: leftZLift,
      },
      {
        key: 'left-back',
        panelId: isTrifold ? 'P1' : null,
        isBackPlate: !isTrifold,
        localCorners: makeBackRect(-leafW, 0),
        hingeX: -hw,
        rotateYDeg: leftAngle,
        faceZOffset: -1.5,
        hingeZLift: leftZLift,
      },
    );

    // Right Leaf hinged at x = +hw extending [0..leafW]
    defs.push(
      {
        key: 'right-front',
        panelId: isTrifold ? 'P5' : 'P3',
        isBackPlate: false,
        localCorners: makeFrontRect(0, leafW),
        hingeX: hw,
        rotateYDeg: rightAngle,
        faceZOffset: 1.5,
        hingeZLift: 0,
      },
      {
        key: 'right-back',
        panelId: isTrifold ? 'P2' : null,
        isBackPlate: !isTrifold,
        localCorners: makeBackRect(0, leafW),
        hingeX: hw,
        rotateYDeg: rightAngle,
        faceZOffset: -1.5,
        hingeZLift: 0,
      },
    );
  }

  return defs
    .map((d) => createLeafFaces(d, rotX, rotY, centerX, centerY, perspective))
    .filter((face) => face.isFrontFacing)
    .sort((a, b) => a.avgZ - b.avgZ);
}

function drawTexturedTriangle(
  ctx: CanvasRenderingContext2D,
  img: HTMLCanvasElement,
  sx0: number,
  sy0: number,
  sx1: number,
  sy1: number,
  sx2: number,
  sy2: number,
  dx0: number,
  dy0: number,
  dx1: number,
  dy1: number,
  dx2: number,
  dy2: number,
): void {
  const denom = (sx1 - sx0) * (sy2 - sy0) - (sx2 - sx0) * (sy1 - sy0);
  if (Math.abs(denom) < 1e-6) return;

  const a = ((dx1 - dx0) * (sy2 - sy0) - (dx2 - dx0) * (sy1 - sy0)) / denom;
  const b = ((dy1 - dy0) * (sy2 - sy0) - (dy2 - dy0) * (sy1 - sy0)) / denom;
  const c = ((dx2 - dx0) * (sx1 - sx0) - (dx1 - dx0) * (sx2 - sx0)) / denom;
  const d = ((dy2 - dy0) * (sx1 - sx0) - (dy1 - dy0) * (sx2 - sx0)) / denom;
  const e = dx0 - a * sx0 - c * sy0;
  const f = dy0 - b * sx0 - d * sy0;

  // Slightly expand clip triangle around centroid to avoid subpixel hairline seams
  const cx = (dx0 + dx1 + dx2) / 3;
  const cy = (dy0 + dy1 + dy2) / 3;
  const expand = (px: number, py: number): [number, number] => {
    const vx = px - cx;
    const vy = py - cy;
    const len = Math.hypot(vx, vy) || 1;
    return [px + (vx / len) * 0.45, py + (vy / len) * 0.45];
  };
  const [ex0, ey0] = expand(dx0, dy0);
  const [ex1, ey1] = expand(dx1, dy1);
  const [ex2, ey2] = expand(dx2, dy2);

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(ex0, ey0);
  ctx.lineTo(ex1, ey1);
  ctx.lineTo(ex2, ey2);
  ctx.closePath();
  ctx.clip();
  ctx.transform(a, b, c, d, e, f);
  ctx.drawImage(img, 0, 0);
  ctx.restore();
}

function drawPerspectiveQuad(
  ctx: CanvasRenderingContext2D,
  tex: HTMLCanvasElement,
  corners: [Point2D, Point2D, Point2D, Point2D],
  subdivisions = 8,
): void {
  const [tl, tr, br, bl] = corners;
  const sw = tex.width;
  const sh = tex.height;

  const lerp2 = (u: number, v: number): [number, number] => {
    const topX = tl.x + (tr.x - tl.x) * u;
    const topY = tl.y + (tr.y - tl.y) * u;
    const botX = bl.x + (br.x - bl.x) * u;
    const botY = bl.y + (br.y - bl.y) * u;
    return [topX + (botX - topX) * v, topY + (botY - topY) * v];
  };

  for (let iy = 0; iy < subdivisions; iy++) {
    const v0 = iy / subdivisions;
    const v1 = (iy + 1) / subdivisions;
    const sy0 = v0 * sh;
    const sy1 = v1 * sh;
    for (let ix = 0; ix < subdivisions; ix++) {
      const u0 = ix / subdivisions;
      const u1 = (ix + 1) / subdivisions;
      const sx0 = u0 * sw;
      const sx1 = u1 * sw;

      const [d00x, d00y] = lerp2(u0, v0);
      const [d10x, d10y] = lerp2(u1, v0);
      const [d11x, d11y] = lerp2(u1, v1);
      const [d01x, d01y] = lerp2(u0, v1);

      drawTexturedTriangle(ctx, tex, sx0, sy0, sx1, sy0, sx1, sy1, d00x, d00y, d10x, d10y, d11x, d11y);
      drawTexturedTriangle(ctx, tex, sx0, sy0, sx1, sy1, sx0, sy1, d00x, d00y, d11x, d11y, d01x, d01y);
    }
  }

  // Crisp Neo-Brutalist paper border around leaf
  ctx.save();
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(tl.x, tl.y);
  ctx.lineTo(tr.x, tr.y);
  ctx.lineTo(br.x, br.y);
  ctx.lineTo(bl.x, bl.y);
  ctx.closePath();
  ctx.stroke();
  ctx.restore();
}

function renderBlankBackPlateCanvas(
  project: PamphletProject,
  width: number,
  height: number,
  lowInk: boolean,
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  ctx.fillStyle = lowInk ? '#FFFFFF' : project.style.paperColor;
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = lowInk ? '#000000' : project.style.inkColor;
  ctx.lineWidth = 6;
  ctx.strokeRect(20, 20, width - 40, height - 40);
  ctx.fillStyle = lowInk ? '#000000' : project.style.inkColor;
  ctx.font = `700 24px 'Space Mono', Consolas, monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('ONE-PAGE BLANK BACK', width / 2, height / 2 - 18);
  ctx.font = `400 18px 'Space Mono', Consolas, monospace`;
  ctx.fillText(project.title.toUpperCase(), width / 2, height / 2 + 18, width - 64);
  return canvas;
}

export interface RenderFoldMockup3DOptions {
  project: PamphletProject;
  foldPercent: number;
  rotX: number;
  rotY: number;
  lowInk: boolean;
  background: Mockup3DBackground;
  width?: number;
  height?: number;
  customIcons?: Record<string, string>;
  customFontFamily?: string;
}

/**
 * Renders a high-resolution 3D Fold Mockup PNG canvas with selectable Neo-Brutalist or transparent backdrop.
 */
export function renderFoldMockup3DCanvas(opts: RenderFoldMockup3DOptions): HTMLCanvasElement {
  const {
    project,
    foldPercent,
    rotX,
    rotY,
    lowInk,
    background,
    width = 1600,
    height = 1200,
    customIcons,
    customFontFamily,
  } = opts;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  if (background !== 'transparent') {
    ctx.fillStyle =
      background === 'yellow' ? '#FFE600' : background === 'butter' ? '#FFF6B3' : '#FFFFFF';
    ctx.fillRect(0, 0, width, height);
    if (background === 'butter') {
      ctx.strokeStyle = 'rgba(0,0,0,0.08)';
      ctx.lineWidth = 1;
      for (let gx = 0; gx < width; gx += 40) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, height);
        ctx.stroke();
      }
      for (let gy = 0; gy < height; gy += 40) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(width, gy);
        ctx.stroke();
      }
    }
  }

  const spec = PAPER_FORMATS[project.format];
  const panelAspect = spec.panelHeightMm / spec.panelWidthMm;
  const leafW = Math.min(Math.floor((width * 0.78) / spec.sheetCols), Math.floor((height * 0.78) / panelAspect));
  const leafH = Math.round(leafW * panelAspect);

  const faces = computeFold3DLeaves({
    format: project.format,
    foldType: project.foldType,
    foldPercent,
    rotX,
    rotY,
    leafW,
    leafH,
    centerX: width / 2,
    centerY: height / 2,
    perspective: 2500,
  });

  const texW = Math.max(420, Math.round(leafW * 1.5));
  const texH = Math.round(texW * panelAspect);

  for (const face of faces) {
    const tex = face.panelId
      ? renderSinglePanelCanvas(
          project,
          face.panelId,
          texW,
          texH,
          lowInk,
          customIcons,
          customFontFamily,
        )
      : renderBlankBackPlateCanvas(project, texW, texH, lowInk);
    drawPerspectiveQuad(ctx, tex, face.corners, 8);
  }

  return canvas;
}

export async function exportFoldMockup3DPngBlobAsync(
  opts: RenderFoldMockup3DOptions,
): Promise<Blob> {
  await preloadProjectImages(opts.project, opts.customIcons);
  const canvas = renderFoldMockup3DCanvas(opts);
  if (typeof canvas.toBlob === 'function') {
    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob((b) => resolve(b), 'image/png');
    });
    if (blob) return blob;
  }
  throw new Error('Could not encode 3D mockup PNG.');
}
