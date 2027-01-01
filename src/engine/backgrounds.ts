import { BackgroundId, STORY_HEIGHT, STORY_WIDTH } from '../types';

export interface ThemeColors {
  bg1: string;
  bg2: string;
  accent: string;
  text: string;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  const normalized =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const num = parseInt(normalized, 16);
  if (Number.isNaN(num)) return [120, 120, 120];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

export function rgba(hex: string, alpha: number): string {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, alpha))})`;
}

// Deterministic pseudo-random helper so every frame renders identically
function seeded(i: number, salt = 1): number {
  const x = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

let cachedGrainCanvas: HTMLCanvasElement | null = null;
function getGrainCanvas(): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  if (cachedGrainCanvas) return cachedGrainCanvas;
  const c = document.createElement('canvas');
  c.width = 180;
  c.height = 180;
  const g = c.getContext('2d');
  if (!g) return null;
  const img = g.createImageData(c.width, c.height);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = Math.floor(seeded(i, 7) * 255);
    img.data[i] = v;
    img.data[i + 1] = v;
    img.data[i + 2] = v;
    img.data[i + 3] = 18;
  }
  g.putImageData(img, 0, 0);
  cachedGrainCanvas = c;
  return c;
}

function drawBaseGradient(
  ctx: CanvasRenderingContext2D,
  colors: ThemeColors,
  t: number
) {
  const angleOffset = Math.sin(t * 0.25) * 220;
  const grad = ctx.createLinearGradient(
    STORY_WIDTH * 0.1 + angleOffset,
    0,
    STORY_WIDTH * 0.9 - angleOffset,
    STORY_HEIGHT
  );
  grad.addColorStop(0, colors.bg1);
  grad.addColorStop(1, colors.bg2);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, STORY_WIDTH, STORY_HEIGHT);
}

function drawGrain(ctx: CanvasRenderingContext2D, alpha = 0.55) {
  const grain = getGrainCanvas();
  if (!grain) return;
  const pattern = ctx.createPattern(grain, 'repeat');
  if (!pattern) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = pattern;
  ctx.fillRect(0, 0, STORY_WIDTH, STORY_HEIGHT);
  ctx.restore();
}

export function drawProceduralBackground(
  ctx: CanvasRenderingContext2D,
  id: Exclude<BackgroundId, 'pexels' | 'giphy'>,
  colors: ThemeColors,
  timeSeconds: number
) {
  const t = timeSeconds;
  drawBaseGradient(ctx, colors, t);

  if (id === 'aurora') {
    const blobs = [
      { cx: 0.25, cy: 0.22, r: 680, color: colors.accent, a: 0.34, fx: 0.35, fy: 0.28, p: 0 },
      { cx: 0.82, cy: 0.42, r: 740, color: colors.bg2, a: 0.52, fx: 0.27, fy: 0.34, p: 1.8 },
      { cx: 0.35, cy: 0.78, r: 780, color: colors.accent, a: 0.28, fx: 0.22, fy: 0.25, p: 3.1 },
      { cx: 0.72, cy: 0.15, r: 540, color: '#ffffff', a: 0.12, fx: 0.4, fy: 0.31, p: 4.5 },
    ];
    ctx.save();
    for (const b of blobs) {
      const x = STORY_WIDTH * (b.cx + Math.sin(t * b.fx + b.p) * 0.18);
      const y = STORY_HEIGHT * (b.cy + Math.cos(t * b.fy + b.p) * 0.12);
      const g = ctx.createRadialGradient(x, y, 0, x, y, b.r);
      g.addColorStop(0, rgba(b.color, b.a));
      g.addColorStop(0.55, rgba(b.color, b.a * 0.35));
      g.addColorStop(1, rgba(b.color, 0));
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, STORY_WIDTH, STORY_HEIGHT);
    }
    ctx.restore();
    drawGrain(ctx, 0.35);
    return;
  }

  if (id === 'bokeh') {
    ctx.save();
    const count = 20;
    for (let i = 0; i < count; i++) {
      const baseX = seeded(i, 11) * STORY_WIDTH;
      const baseY = seeded(i, 13) * STORY_HEIGHT;
      const speed = 14 + seeded(i, 17) * 26;
      const driftX = Math.sin(t * (0.25 + seeded(i, 19) * 0.25) + i) * 48;
      const y = ((baseY - t * speed) % (STORY_HEIGHT + 320) + (STORY_HEIGHT + 320)) % (STORY_HEIGHT + 320) - 160;
      const r = 65 + seeded(i, 23) * 170;
      const alpha = 0.08 + seeded(i, 29) * 0.14 + Math.sin(t * 0.9 + i * 1.3) * 0.03;
      const col = i % 3 === 0 ? '#ffffff' : colors.accent;
      const g = ctx.createRadialGradient(baseX + driftX, y, r * 0.1, baseX + driftX, y, r);
      g.addColorStop(0, rgba(col, alpha));
      g.addColorStop(0.7, rgba(col, alpha * 0.5));
      g.addColorStop(1, rgba(col, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(baseX + driftX, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    drawGrain(ctx, 0.25);
    return;
  }

  if (id === 'bubbles') {
    ctx.save();
    const count = 26;
    for (let i = 0; i < count; i++) {
      const baseX = seeded(i, 91) * STORY_WIDTH;
      const baseY = seeded(i, 97) * STORY_HEIGHT;
      const speed = 42 + seeded(i, 101) * 76;
      const wobble = Math.sin(t * (0.8 + seeded(i, 103) * 0.7) + i * 1.7) * (24 + seeded(i, 107) * 32);
      const r = 24 + seeded(i, 109) * 68;
      const span = STORY_HEIGHT + r * 4;
      const y = ((baseY - t * speed) % span + span) % span - r * 2;
      const x = baseX + wobble;
      const alpha = 0.14 + seeded(i, 113) * 0.18;

      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = rgba(i % 3 === 0 ? colors.accent : '#ffffff', alpha * 0.55);
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = rgba('#ffffff', alpha * 1.3);
      ctx.stroke();

      // Cute bubble highlight
      ctx.beginPath();
      ctx.arc(x - r * 0.32, y - r * 0.32, r * 0.2, 0, Math.PI * 2);
      ctx.fillStyle = rgba('#ffffff', alpha * 1.8);
      ctx.fill();
    }
    ctx.restore();
    return;
  }

  if (id === 'particles') {
    // Soft upper light wash
    const topGlow = ctx.createRadialGradient(
      STORY_WIDTH * 0.5,
      STORY_HEIGHT * 0.25,
      40,
      STORY_WIDTH * 0.5,
      STORY_HEIGHT * 0.25,
      980
    );
    topGlow.addColorStop(0, rgba(colors.accent, 0.28));
    topGlow.addColorStop(1, rgba(colors.accent, 0));
    ctx.fillStyle = topGlow;
    ctx.fillRect(0, 0, STORY_WIDTH, STORY_HEIGHT);

    ctx.save();
    for (let i = 0; i < 64; i++) {
      const xBase = seeded(i, 3) * STORY_WIDTH;
      const yBase = seeded(i, 5) * STORY_HEIGHT;
      const speed = 26 + seeded(i, 8) * 58;
      const sway = Math.sin(t * (0.4 + seeded(i, 9) * 0.6) + i * 0.9) * (20 + seeded(i, 12) * 35);
      const y = ((yBase - t * speed) % (STORY_HEIGHT + 80) + (STORY_HEIGHT + 80)) % (STORY_HEIGHT + 80) - 40;
      const size = 2.5 + seeded(i, 14) * 7;
      const twinkle = 0.28 + 0.5 * (0.5 + 0.5 * Math.sin(t * 1.4 + i * 2.1));
      const g = ctx.createRadialGradient(xBase + sway, y, 0, xBase + sway, y, size * 3.2);
      g.addColorStop(0, rgba(colors.accent, twinkle));
      g.addColorStop(0.45, rgba('#ffffff', twinkle * 0.45));
      g.addColorStop(1, rgba(colors.accent, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(xBase + sway, y, size * 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    return;
  }

  if (id === 'sunrise') {
    const cx = STORY_WIDTH * 0.5;
    const cy = STORY_HEIGHT * (0.34 + Math.sin(t * 0.35) * 0.025);
    const pulse = 1 + Math.sin(t * 0.65) * 0.07;

    const halo = ctx.createRadialGradient(cx, cy, 20, cx, cy, 1100 * pulse);
    halo.addColorStop(0, rgba('#fff7e6', 0.55));
    halo.addColorStop(0.22, rgba(colors.accent, 0.42));
    halo.addColorStop(0.55, rgba(colors.bg2, 0.22));
    halo.addColorStop(1, rgba(colors.bg1, 0));
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, STORY_WIDTH, STORY_HEIGHT);

    // Subtle rotating rays
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(t * 0.06);
    const rayCount = 12;
    for (let i = 0; i < rayCount; i++) {
      const a = (i / rayCount) * Math.PI * 2;
      ctx.save();
      ctx.rotate(a);
      const rg = ctx.createLinearGradient(0, 0, 1150, 0);
      rg.addColorStop(0, rgba(colors.accent, 0.14));
      rg.addColorStop(1, rgba(colors.accent, 0));
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.moveTo(0, -18);
      ctx.lineTo(1150, -120);
      ctx.lineTo(1150, 120);
      ctx.lineTo(0, 18);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
    drawGrain(ctx, 0.3);
    return;
  }

  if (id === 'waves') {
    const layers = 5;
    for (let l = 0; l < layers; l++) {
      const baseY = STORY_HEIGHT * (0.48 + l * 0.115);
      const amp = 42 + l * 10;
      const freq = 0.0028 + l * 0.0005;
      const speed = (0.55 + l * 0.16) * (l % 2 === 0 ? 1 : -0.8);
      ctx.beginPath();
      ctx.moveTo(0, STORY_HEIGHT);
      for (let x = 0; x <= STORY_WIDTH; x += 24) {
        const y =
          baseY +
          Math.sin(x * freq + t * speed + l * 1.4) * amp +
          Math.cos(x * freq * 0.6 - t * speed * 0.6 + l) * (amp * 0.45);
        ctx.lineTo(x, y);
      }
      ctx.lineTo(STORY_WIDTH, STORY_HEIGHT);
      ctx.closePath();
      ctx.fillStyle =
        l % 2 === 0
          ? rgba(colors.accent, 0.1 + l * 0.03)
          : rgba('#ffffff', 0.05 + l * 0.02);
      ctx.fill();
    }
    // Gentle top glow
    const moon = ctx.createRadialGradient(
      STORY_WIDTH * 0.72,
      STORY_HEIGHT * 0.22,
      10,
      STORY_WIDTH * 0.72,
      STORY_HEIGHT * 0.22,
      460
    );
    moon.addColorStop(0, rgba(colors.accent, 0.34));
    moon.addColorStop(1, rgba(colors.accent, 0));
    ctx.fillStyle = moon;
    ctx.fillRect(0, 0, STORY_WIDTH, STORY_HEIGHT);
    return;
  }

  if (id === 'starfield') {
    // Deep horizon nebula
    const neb = ctx.createRadialGradient(
      STORY_WIDTH * 0.5,
      STORY_HEIGHT * 0.68,
      20,
      STORY_WIDTH * 0.5,
      STORY_HEIGHT * 0.68,
      900
    );
    neb.addColorStop(0, rgba(colors.accent, 0.2));
    neb.addColorStop(1, rgba(colors.bg1, 0));
    ctx.fillStyle = neb;
    ctx.fillRect(0, 0, STORY_WIDTH, STORY_HEIGHT);

    ctx.save();
    for (let i = 0; i < 110; i++) {
      const x = seeded(i, 41) * STORY_WIDTH;
      const y = seeded(i, 43) * STORY_HEIGHT;
      const r = 1.2 + seeded(i, 47) * 3.6;
      const twinkle = 0.22 + 0.78 * (0.5 + 0.5 * Math.sin(t * (0.9 + seeded(i, 53) * 1.8) + i * 3.7));
      ctx.fillStyle = rgba(i % 5 === 0 ? colors.accent : '#ffffff', twinkle);
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    // Occasional gentle shooting star
    const cycle = t % 6;
    if (cycle < 1.3) {
      const p = cycle / 1.3;
      const sx = STORY_WIDTH * (0.15 + p * 0.68);
      const sy = STORY_HEIGHT * (0.16 + p * 0.22);
      const sg = ctx.createLinearGradient(sx, sy, sx - 170, sy - 60);
      sg.addColorStop(0, rgba('#ffffff', Math.sin(p * Math.PI) * 0.8));
      sg.addColorStop(1, rgba('#ffffff', 0));
      ctx.strokeStyle = sg;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx - 170, sy - 60);
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  if (id === 'rain') {
    const ambient = ctx.createRadialGradient(
      STORY_WIDTH * 0.3,
      STORY_HEIGHT * 0.25,
      10,
      STORY_WIDTH * 0.3,
      STORY_HEIGHT * 0.25,
      820
    );
    ambient.addColorStop(0, rgba(colors.accent, 0.22));
    ambient.addColorStop(1, rgba(colors.accent, 0));
    ctx.fillStyle = ambient;
    ctx.fillRect(0, 0, STORY_WIDTH, STORY_HEIGHT);

    ctx.save();
    ctx.lineCap = 'round';
    for (let i = 0; i < 95; i++) {
      const speed = 380 + seeded(i, 61) * 520;
      const len = 55 + seeded(i, 67) * 95;
      const xStart = seeded(i, 71) * (STORY_WIDTH + 400) - 200;
      const yBase = seeded(i, 73) * (STORY_HEIGHT + 300);
      const y = ((yBase + t * speed) % (STORY_HEIGHT + 300)) - 150;
      const x = xStart - y * 0.14;
      const alpha = 0.08 + seeded(i, 79) * 0.2;
      ctx.strokeStyle = rgba(i % 4 === 0 ? colors.accent : '#ffffff', alpha);
      ctx.lineWidth = 1.5 + seeded(i, 83) * 1.8;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + len * 0.14, y - len);
      ctx.stroke();
    }
    ctx.restore();
    drawGrain(ctx, 0.22);
    return;
  }

  // minimal
  const glow = ctx.createRadialGradient(
    STORY_WIDTH * (0.5 + Math.sin(t * 0.2) * 0.08),
    STORY_HEIGHT * (0.45 + Math.cos(t * 0.18) * 0.06),
    40,
    STORY_WIDTH * 0.5,
    STORY_HEIGHT * 0.5,
    980
  );
  glow.addColorStop(0, rgba(colors.accent, 0.24));
  glow.addColorStop(1, rgba(colors.accent, 0));
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, STORY_WIDTH, STORY_HEIGHT);
  drawGrain(ctx, 0.65);
}
