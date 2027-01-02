import { getPaletteById } from '../data/presets';
import { SAFE_ZONE, STORY_HEIGHT, STORY_WIDTH, StoryConfig } from '../types';
import { drawProceduralBackground, rgba, ThemeColors } from './backgrounds';

function easeOutCubic(x: number): number {
  const clamped = Math.max(0, Math.min(1, x));
  return 1 - Math.pow(1 - clamped, 3);
}

function getThemeColors(config: StoryConfig): ThemeColors {
  if (config.useCustomColors) {
    return {
      bg1: config.customBg1,
      bg2: config.customBg2,
      accent: config.customAccent,
      text: config.customText,
    };
  }
  const p = getPaletteById(config.paletteId);
  return {
    bg1: p.bg1,
    bg2: p.bg2,
    accent: p.accent,
    text: p.text,
  };
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawVideoCover(ctx: CanvasRenderingContext2D, video: HTMLVideoElement) {
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  if (!vw || !vh) return;
  const targetRatio = STORY_WIDTH / STORY_HEIGHT;
  const videoRatio = vw / vh;
  let sx = 0;
  let sy = 0;
  let sw = vw;
  let sh = vh;
  if (videoRatio > targetRatio) {
    sw = vh * targetRatio;
    sx = (vw - sw) / 2;
  } else {
    sh = vw / targetRatio;
    sy = (vh - sh) / 2;
  }
  ctx.drawImage(video, sx, sy, sw, sh, 0, 0, STORY_WIDTH, STORY_HEIGHT);
}

function drawVideoScaled(
  ctx: CanvasRenderingContext2D,
  video: HTMLVideoElement,
  scale: number,
  offsetX = 0,
  offsetY = 0,
  blurPx = 0,
  brightness = 1
) {
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  if (!vw || !vh) return;
  const safeScale = Math.max(0.2, Math.min(3, Number.isFinite(scale) ? scale : 1));
  const coverScale = Math.max(STORY_WIDTH / vw, STORY_HEIGHT / vh);
  const drawScale = coverScale * safeScale;
  const drawW = vw * drawScale;
  const drawH = vh * drawScale;
  const dx = (STORY_WIDTH - drawW) / 2 + offsetX * (STORY_WIDTH * 0.5);
  const dy = (STORY_HEIGHT - drawH) / 2 + offsetY * (STORY_HEIGHT * 0.5);

  const safeBlur = Math.max(0, Math.min(32, Number.isFinite(blurPx) ? blurPx : 0));
  const safeBright = Math.max(0.2, Math.min(2, Number.isFinite(brightness) ? brightness : 1));
  const hasFilter = safeBlur > 0.2 || Math.abs(safeBright - 1) > 0.02;
  const supportsFilter = typeof ctx.filter === 'string';

  ctx.save();
  if (hasFilter && supportsFilter) {
    const parts: string[] = [];
    if (safeBlur > 0.2) parts.push(`blur(${safeBlur}px)`);
    if (Math.abs(safeBright - 1) > 0.02) parts.push(`brightness(${safeBright})`);
    ctx.filter = parts.join(' ');
  }
  ctx.drawImage(video, dx, dy, drawW, drawH);
  ctx.restore();

  // Fallback darkening when browser ignores ctx.filter (e.g. older iOS Safari)
  if (!supportsFilter && safeBright < 0.98) {
    ctx.save();
    ctx.fillStyle = rgba('#000000', Math.min(0.7, 1 - safeBright));
    ctx.fillRect(dx, dy, drawW, drawH);
    ctx.restore();
  }
}

let blurFillCanvas: HTMLCanvasElement | null = null;

function drawVideoBlurFill(
  ctx: CanvasRenderingContext2D,
  video: HTMLVideoElement,
  brightness = 1
) {
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  if (!vw || !vh) return;

  // Downscale to a small offscreen canvas for fast, smooth soft blur on mobile & MP4 export
  const bw = 135;
  const bh = 240;
  if (!blurFillCanvas) {
    blurFillCanvas = document.createElement('canvas');
    blurFillCanvas.width = bw;
    blurFillCanvas.height = bh;
  }
  const bctx = blurFillCanvas.getContext('2d');
  if (bctx) {
    const coverScale = Math.max(bw / vw, bh / vh) * 1.1;
    const drawW = vw * coverScale;
    const drawH = vh * coverScale;
    const dx = (bw - drawW) / 2;
    const dy = (bh - drawH) / 2;
    bctx.clearRect(0, 0, bw, bh);
    bctx.drawImage(video, dx, dy, drawW, drawH);

    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    if ('filter' in ctx) {
      ctx.filter = 'blur(8px)';
    }
    ctx.drawImage(blurFillCanvas, 0, 0, STORY_WIDTH, STORY_HEIGHT);
    ctx.restore();
  }

  // Darken overlay (works even on older iOS Safari where ctx.filter is ignored)
  const dimAlpha = Math.max(0.18, Math.min(0.75, 1 - brightness * 0.65));
  ctx.save();
  ctx.fillStyle = rgba('#000000', dimAlpha);
  ctx.fillRect(0, 0, STORY_WIDTH, STORY_HEIGHT);
  ctx.restore();
}

function drawGiphySticker(
  ctx: CanvasRenderingContext2D,
  config: StoryConfig,
  videoEl: HTMLVideoElement,
  giphyRect: StickerRect,
  timeSeconds: number,
  alphaScale: number
) {
  ctx.save();
  const { x: gx, y: gy, w: drawW, h: drawH } = giphyRect;
  const cx = gx + drawW / 2;
  const cy = gy + drawH / 2;

  let dx = 0;
  let dy = 0;
  let rotRad = ((Number.isFinite(config.giphyStickerRotation) ? config.giphyStickerRotation : 0) * Math.PI) / 180;
  let scaleAnim = 1;
  const st = timeSeconds * Math.max(0.4, config.giphyPlaybackSpeed || 1);

  if (config.giphyStickerMotion === 'float') {
    dy = Math.sin(st * 2.2) * 14;
    rotRad += Math.sin(st * 1.5) * 0.08;
  } else if (config.giphyStickerMotion === 'bounce') {
    const bounce = Math.abs(Math.sin(st * 3.1));
    dy = -bounce * 26;
    scaleAnim = 1 + (1 - bounce) * 0.06;
  } else if (config.giphyStickerMotion === 'spin') {
    rotRad += Math.sin(st * 2.0) * 0.28;
    scaleAnim = 1 + Math.sin(st * 2.6) * 0.06;
  }

  const opacity = Math.max(0.05, Math.min(1, Number.isFinite(config.giphyStickerOpacity) ? config.giphyStickerOpacity : 1));
  const showBorder = config.giphyStickerBorder !== false;
  const radius = Math.max(0, Math.min(Math.min(drawW, drawH) / 2, Number.isFinite(config.giphyStickerRadius) ? config.giphyStickerRadius : 26));
  const flipX = config.giphyStickerFlipX ? -1 : 1;

  ctx.globalAlpha = Math.max(0.05, alphaScale) * opacity;
  ctx.translate(cx + dx, cy + dy);
  ctx.rotate(rotRad);
  ctx.scale(scaleAnim * flipX, scaleAnim);

  const rx = -drawW / 2;
  const ry = -drawH / 2;

  if (showBorder) {
    ctx.shadowColor = 'rgba(0,0,0,0.32)';
    ctx.shadowBlur = 14;
    ctx.shadowOffsetY = 6;
  }

  if (radius > 0) {
    drawRoundedRect(ctx, rx, ry, drawW, drawH, radius);
    ctx.save();
    ctx.clip();
    ctx.drawImage(videoEl, rx, ry, drawW, drawH);
    ctx.restore();
  } else {
    ctx.drawImage(videoEl, rx, ry, drawW, drawH);
  }

  if (showBorder) {
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = rgba('#ffffff', 0.25);
    ctx.lineWidth = 3;
    if (radius > 0) {
      drawRoundedRect(ctx, rx, ry, drawW, drawH, radius);
      ctx.stroke();
    } else {
      ctx.strokeRect(rx, ry, drawW, drawH);
    }
  }
  ctx.restore();
}

export interface StickerRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function getGiphyStickerRect(
  config: StoryConfig,
  videoEl?: HTMLVideoElement | null
): StickerRect | null {
  if (
    !config.giphyVideo ||
    config.giphyDisplayMode !== 'sticker' ||
    !videoEl ||
    videoEl.readyState < 2 ||
    videoEl.videoWidth <= 0 ||
    videoEl.videoHeight <= 0
  ) {
    return null;
  }
  const maxDim = config.giphyStickerSize || 280;
  const vw = videoEl.videoWidth;
  const vh = videoEl.videoHeight;
  const scaleRatio = Math.min(maxDim / vw, maxDim / vh);
  const w = vw * scaleRatio;
  const h = vh * scaleRatio;
  const cx = (Number.isFinite(config.giphyStickerX) ? config.giphyStickerX : 0.5) * STORY_WIDTH;
  const cy = (Number.isFinite(config.giphyStickerY) ? config.giphyStickerY : 0.25) * STORY_HEIGHT;
  return {
    x: cx - w / 2,
    y: cy - h / 2,
    w,
    h,
  };
}

// Wrap Traditional Chinese + English mixed text nicely by character/word width
function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const paragraphs = text.split('\n');
  const lines: string[] = [];

  for (const raw of paragraphs) {
    const p = raw.trim();
    if (!p) {
      lines.push('');
      continue;
    }
    let line = '';
    const chars = Array.from(p);
    for (let i = 0; i < chars.length; i++) {
      const ch = chars[i];
      const test = line + ch;
      if (ctx.measureText(test).width > maxWidth && line.length > 0) {
        // Avoid leaving opening punctuation dangling or closing punctuation alone at start
        const isClosingPunct = /^[，。、；：！？）」』》〉.,!?;:)]$/.test(ch);
        if (isClosingPunct) {
          line = test;
          lines.push(line);
          line = '';
          continue;
        }
        lines.push(line);
        line = ch;
      } else {
        line = test;
      }
    }
    if (line) lines.push(line);
  }
  return lines;
}

export interface RenderStoryOptions {
  videoEl?: HTMLVideoElement | null;
  includeSafeZone?: boolean;
}

export function renderStoryFrame(
  ctx: CanvasRenderingContext2D,
  config: StoryConfig,
  timeSeconds: number,
  options: RenderStoryOptions = {}
) {
  const colors = getThemeColors(config);
  const { videoEl, includeSafeZone = false } = options;

  ctx.clearRect(0, 0, STORY_WIDTH, STORY_HEIGHT);

  // 1. Background layer (Pexels or full-screen GIPHY if selected & ready, else procedural)
  const useFullScreenVideo =
    config.backgroundId === 'pexels' ||
    (config.backgroundId === 'giphy' && config.giphyDisplayMode === 'background');

  if (useFullScreenVideo) {
    if (videoEl && videoEl.readyState >= 2 && videoEl.videoWidth > 0) {
      if (config.backgroundId === 'giphy') {
        const bgScale = Number.isFinite(config.giphyBgScale) ? config.giphyBgScale : 1;
        const bgX = Number.isFinite(config.giphyBgX) ? config.giphyBgX : 0;
        const bgY = Number.isFinite(config.giphyBgY) ? config.giphyBgY : 0;
        const bgBlur = Number.isFinite(config.giphyBgBlur) ? config.giphyBgBlur : 0;
        const bgBrightness = Number.isFinite(config.giphyBgBrightness)
          ? config.giphyBgBrightness
          : 1;
        const fillMode = config.giphyBgFill ?? 'blur';
        const needsFill = bgScale < 0.999 || Math.abs(bgX) > 0.005 || Math.abs(bgY) > 0.005;

        if (needsFill) {
          if (fillMode === 'solid') {
            ctx.fillStyle = '#090b10';
            ctx.fillRect(0, 0, STORY_WIDTH, STORY_HEIGHT);
          } else if (fillMode === 'blur') {
            drawVideoBlurFill(ctx, videoEl, bgBrightness);
          } else {
            drawProceduralBackground(ctx, 'minimal', colors, timeSeconds * config.motionSpeed);
          }
        }
        drawVideoScaled(ctx, videoEl, bgScale, bgX, bgY, bgBlur, bgBrightness);
      } else {
        drawVideoCover(ctx, videoEl);
      }
    } else {
      drawProceduralBackground(ctx, 'aurora', colors, timeSeconds * config.motionSpeed);
    }
  } else {
    const fallbackBg =
      config.backgroundId === 'giphy' || config.backgroundId === 'pexels'
        ? 'bubbles'
        : config.backgroundId;
    drawProceduralBackground(ctx, fallbackBg, colors, timeSeconds * config.motionSpeed);
  }

  const giphyRect = getGiphyStickerRect(config, videoEl);
  const giphyLayer = config.giphyLayer ?? 'behind-card';

  // 1b. GIF sticker layer behind text & border/card (default)
  if (giphyRect && videoEl && giphyLayer === 'behind-card') {
    drawGiphySticker(ctx, config, videoEl, giphyRect, timeSeconds, 1);
  }

  // 2. Full-screen tint / bottom gradient backdrops
  if (config.backdropStyle === 'tint') {
    ctx.fillStyle = rgba(config.backdropColor, config.backdropOpacity);
    ctx.fillRect(0, 0, STORY_WIDTH, STORY_HEIGHT);
  } else if (config.backdropStyle === 'bottom') {
    const bg = ctx.createLinearGradient(0, STORY_HEIGHT * 0.18, 0, STORY_HEIGHT);
    bg.addColorStop(0, rgba(config.backdropColor, 0));
    bg.addColorStop(0.55, rgba(config.backdropColor, config.backdropOpacity * 0.72));
    bg.addColorStop(1, rgba(config.backdropColor, Math.min(0.92, config.backdropOpacity * 1.15)));
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, STORY_WIDTH, STORY_HEIGHT);
  }

  // 3. Animation progress
  let verseAlpha = 1;
  let verseOffsetY = 0;
  let refAlpha = 1;
  let refOffsetY = 0;
  let cardAlpha = 1;

  if (config.textAnimation === 'fade-up') {
    const pCard = easeOutCubic(timeSeconds / 0.85);
    const pVerse = easeOutCubic(timeSeconds / 1.2);
    const pRef = easeOutCubic((timeSeconds - 0.42) / 1.0);
    cardAlpha = pCard;
    verseAlpha = pVerse;
    verseOffsetY = (1 - pVerse) * 32;
    refAlpha = pRef;
    refOffsetY = (1 - pRef) * 20;
  } else if (config.textAnimation === 'fade') {
    cardAlpha = easeOutCubic(timeSeconds / 0.85);
    verseAlpha = easeOutCubic(timeSeconds / 1.15);
    refAlpha = easeOutCubic((timeSeconds - 0.35) / 1.0);
  }

  // 4. Typography measurement
  const fontFamily =
    config.fontStyle === 'serif'
      ? '"Noto Serif TC", "Songti TC", "PMingLiU", Georgia, serif'
      : '"Noto Sans TC", "PingFang TC", "Microsoft JhengHei", system-ui, sans-serif';

  const cardHorizontalMargin = 88;
  const cardPadX = config.backdropStyle === 'card' || config.backdropStyle === 'glass' ? 68 : 24;
  const cardPadY = config.backdropStyle === 'card' || config.backdropStyle === 'glass' ? 76 : 24;
  const maxTextWidth = STORY_WIDTH - (cardHorizontalMargin + cardPadX) * 2;

  const verseFontSize = config.fontSize;
  const verseLineHeightPx = verseFontSize * config.lineHeight;
  ctx.font = `500 ${verseFontSize}px ${fontFamily}`;
  const verseLines = wrapText(ctx, config.verseText || '請輸入今日經文…', maxTextWidth);

  const quoteHeight = config.showQuoteMark ? 58 : 0;
  const verseBlockHeight = verseLines.length * verseLineHeightPx;
  const dividerGap = 44;
  const refFontSize = Math.max(28, Math.round(verseFontSize * 0.56));
  const refHeight = config.reference.trim() ? dividerGap + refFontSize + 14 : 0;

  const contentTotalHeight = quoteHeight + verseBlockHeight + refHeight;
  const cardW = STORY_WIDTH - cardHorizontalMargin * 2;
  const cardH = contentTotalHeight + cardPadY * 2;
  const centerY = STORY_HEIGHT * config.verticalPos;
  const cardX = cardHorizontalMargin;
  const cardY = Math.max(
    SAFE_ZONE.top - 40,
    Math.min(STORY_HEIGHT - SAFE_ZONE.bottom + 40 - cardH, centerY - cardH / 2)
  );

  // 5. Card / Glass backdrop behind verse
  if (config.backdropStyle === 'glass' || config.backdropStyle === 'card') {
    ctx.save();
    ctx.globalAlpha = cardAlpha;
    drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 38);

    if (config.backdropStyle === 'glass') {
      ctx.fillStyle = rgba(config.backdropColor, config.backdropOpacity);
      ctx.fill();
      ctx.strokeStyle = rgba('#ffffff', 0.24);
      ctx.lineWidth = 2;
      ctx.stroke();

      // Subtle inner sheen
      const sheen = ctx.createLinearGradient(cardX, cardY, cardX + cardW, cardY + cardH);
      sheen.addColorStop(0, rgba('#ffffff', 0.12));
      sheen.addColorStop(0.5, rgba('#ffffff', 0.02));
      sheen.addColorStop(1, rgba('#ffffff', 0.08));
      ctx.fillStyle = sheen;
      ctx.fill();
    } else {
      ctx.fillStyle = rgba(config.backdropColor, config.backdropOpacity);
      ctx.fill();
    }
    ctx.restore();
  }

  // 6. Optional date stamp (inside top safe zone)
  if (config.showDate && config.dateText.trim()) {
    ctx.save();
    ctx.globalAlpha = Math.max(0.25, cardAlpha) * 0.85;
    ctx.font = `500 28px "Noto Sans TC", system-ui, sans-serif`;
    ctx.fillStyle = colors.text;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.letterSpacing = '6px';
    ctx.fillText(config.dateText.trim(), STORY_WIDTH / 2, SAFE_ZONE.top + 8);
    ctx.letterSpacing = '0px';
    ctx.restore();
  }

  // 7. Render quote mark + verse text
  const textX =
    config.textAlign === 'center' ? STORY_WIDTH / 2 : cardX + cardPadX;
  let cursorY = cardY + cardPadY;

  if (config.showQuoteMark) {
    ctx.save();
    ctx.globalAlpha = verseAlpha * 0.72;
    ctx.font = `700 84px Georgia, serif`;
    ctx.fillStyle = colors.accent;
    ctx.textAlign = config.textAlign;
    ctx.textBaseline = 'top';
    ctx.fillText('“', textX, cursorY - 22 + verseOffsetY);
    ctx.restore();
    cursorY += quoteHeight;
  }

  ctx.save();
  ctx.globalAlpha = verseAlpha;
  ctx.font = `500 ${verseFontSize}px ${fontFamily}`;
  ctx.fillStyle = colors.text;
  ctx.textAlign = config.textAlign;
  ctx.textBaseline = 'top';

  if (config.backdropStyle === 'none' || config.backdropStyle === 'bottom') {
    ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 4;
  }

  for (let i = 0; i < verseLines.length; i++) {
    ctx.fillText(verseLines[i], textX, cursorY + i * verseLineHeightPx + verseOffsetY);
  }
  ctx.restore();

  cursorY += verseBlockHeight;

  // 8. Reference + subtle accent rule
  if (config.reference.trim()) {
    ctx.save();
    ctx.globalAlpha = refAlpha;
    const ruleW = 72;
    const ruleX = config.textAlign === 'center' ? STORY_WIDTH / 2 - ruleW / 2 : cardX + cardPadX;
    const ruleY = cursorY + 22 + refOffsetY;
    ctx.fillStyle = colors.accent;
    drawRoundedRect(ctx, ruleX, ruleY, ruleW, 3, 2);
    ctx.fill();

    ctx.font = `600 ${refFontSize}px ${fontFamily}`;
    ctx.fillStyle = colors.accent;
    ctx.textAlign = config.textAlign;
    ctx.textBaseline = 'top';
    ctx.fillText(config.reference.trim(), textX, ruleY + 20);
    ctx.restore();
  }

  // 9. Animated GIPHY sticker (when placed in front) OR emoji sticker
  if (giphyRect && videoEl && giphyLayer === 'front') {
    drawGiphySticker(ctx, config, videoEl, giphyRect, timeSeconds, Math.max(0.2, verseAlpha));
  } else if (config.sticker && config.sticker.trim() && !giphyRect) {
    ctx.save();
    let sx = STORY_WIDTH / 2;
    let sy = Math.max(SAFE_ZONE.top + 88, cardY - 62);
    let rot = 0;
    let scale = 1;
    const st = timeSeconds * Math.max(0.5, config.motionSpeed);

    if (config.stickerMotion === 'float') {
      sy += Math.sin(st * 2.2) * 14;
      rot = Math.sin(st * 1.5) * 0.12;
    } else if (config.stickerMotion === 'bounce') {
      const bounce = Math.abs(Math.sin(st * 3.1));
      sy -= bounce * 26;
      scale = 1 + (1 - bounce) * 0.08;
    } else if (config.stickerMotion === 'spin') {
      rot = Math.sin(st * 2.0) * 0.35;
      scale = 1 + Math.sin(st * 2.8) * 0.08;
    }

    ctx.globalAlpha = Math.max(0.15, verseAlpha);
    ctx.translate(sx, sy);
    ctx.rotate(rot);
    ctx.scale(scale, scale);
    ctx.font = '86px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0,0,0,0.22)';
    ctx.shadowBlur = 16;
    ctx.shadowOffsetY = 6;
    ctx.fillText(config.sticker.trim(), 0, 0);
    ctx.restore();
  }

  // 10. Footer label (above bottom safe zone)
  if (config.footerLabel.trim()) {
    ctx.save();
    ctx.globalAlpha = Math.max(0.25, cardAlpha) * 0.65;
    ctx.font = `400 24px "Noto Sans TC", system-ui, sans-serif`;
    ctx.fillStyle = colors.text;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.letterSpacing = '4px';
    ctx.fillText(config.footerLabel.trim(), STORY_WIDTH / 2, STORY_HEIGHT - SAFE_ZONE.bottom - 10);
    ctx.letterSpacing = '0px';
    ctx.restore();
  }

  // 10. Optional IG Story Safe Zone guide (preview only)
  if (includeSafeZone) {
    ctx.save();
    ctx.fillStyle = 'rgba(239, 68, 68, 0.14)';
    ctx.fillRect(0, 0, STORY_WIDTH, SAFE_ZONE.top);
    ctx.fillRect(0, STORY_HEIGHT - SAFE_ZONE.bottom, STORY_WIDTH, SAFE_ZONE.bottom);
    ctx.fillRect(0, SAFE_ZONE.top, SAFE_ZONE.side, STORY_HEIGHT - SAFE_ZONE.top - SAFE_ZONE.bottom);
    ctx.fillRect(
      STORY_WIDTH - SAFE_ZONE.side,
      SAFE_ZONE.top,
      SAFE_ZONE.side,
      STORY_HEIGHT - SAFE_ZONE.top - SAFE_ZONE.bottom
    );

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
    ctx.lineWidth = 3;
    ctx.setLineDash([14, 12]);
    ctx.strokeRect(
      SAFE_ZONE.side,
      SAFE_ZONE.top,
      STORY_WIDTH - SAFE_ZONE.side * 2,
      STORY_HEIGHT - SAFE_ZONE.top - SAFE_ZONE.bottom
    );
    ctx.setLineDash([]);

    ctx.font = '600 26px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('IG 介面區域（頭像／進度條）', STORY_WIDTH / 2, SAFE_ZONE.top / 2);
    ctx.fillText('IG 介面區域（回覆列）', STORY_WIDTH / 2, STORY_HEIGHT - SAFE_ZONE.bottom / 2);
    ctx.restore();
  }
}
