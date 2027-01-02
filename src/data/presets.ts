import { BackdropStyle, BackgroundId, ColorPalette, StoryConfig } from '../types';

export const BACKGROUND_OPTIONS: Array<{
  id: Exclude<BackgroundId, 'pexels' | 'giphy'>;
  name: string;
  desc: string;
}> = [
  { id: 'aurora', name: '流動極光', desc: '柔和漸層緩慢流動' },
  { id: 'bubbles', name: '歡樂氣泡', desc: '輕快彩色泡泡飄升' },
  { id: 'bokeh', name: '柔焦光斑', desc: '溫暖失焦光暈漂浮' },
  { id: 'particles', name: '微塵光點', desc: '細膩光點輕盈上升' },
  { id: 'sunrise', name: '晨曦光暈', desc: '柔和放射光芒呼吸' },
  { id: 'waves', name: '溫柔波浪', desc: '層疊曲線緩緩起伏' },
  { id: 'starfield', name: '靜謐星空', desc: '微閃星光夜空氛圍' },
  { id: 'rain', name: '窗邊微雨', desc: '細長雨絲斜落' },
  { id: 'minimal', name: '極簡紙紋', desc: '微粒質感柔和漸層' },
];

export const BACKDROP_OPTIONS: Array<{
  id: BackdropStyle;
  name: string;
}> = [
  { id: 'glass', name: '毛玻璃卡' },
  { id: 'card', name: '半透色塊' },
  { id: 'tint', name: '全屏柔遮' },
  { id: 'bottom', name: '底部漸暗' },
  { id: 'none', name: '無遮罩' },
];

export const STICKER_OPTIONS = [
  '',
  '✨',
  '☀️',
  '🌈',
  '☕',
  '🙌',
  '😂',
  '🥹',
  '🫶',
  '💖',
  '🎉',
  '🔥',
  '🌿',
  '🕊️',
  '😊',
  '⭐',
  '🙏',
  '🎈',
];

export const COLOR_PALETTES: ColorPalette[] = [
  {
    id: 'peach-soda',
    name: '蜜桃汽水',
    bg1: '#ff9a8b',
    bg2: '#ff6a88',
    accent: '#fff1b8',
    text: '#ffffff',
    backdropColor: '#5c1f31',
  },
  {
    id: 'sunny-sky',
    name: '晴空藍天',
    bg1: '#2f80ed',
    bg2: '#56ccf2',
    accent: '#fff3a1',
    text: '#ffffff',
    backdropColor: '#0e365c',
  },
  {
    id: 'mint-soda',
    name: '薄荷蘇打',
    bg1: '#1d976c',
    bg2: '#7ad7b8',
    accent: '#fef9c3',
    text: '#ffffff',
    backdropColor: '#0d3b2e',
  },
  {
    id: 'dawn-cream',
    name: '晨曦米杏',
    bg1: '#3b322c',
    bg2: '#8a6b54',
    accent: '#f6d6ad',
    text: '#fffaf3',
    backdropColor: '#1f1814',
  },
  {
    id: 'butter-lemon',
    name: '奶油檸檬',
    bg1: '#d97706',
    bg2: '#fbbf24',
    accent: '#fffbeb',
    text: '#ffffff',
    backdropColor: '#4a2604',
  },
  {
    id: 'morandi-blue',
    name: '莫蘭迪藍',
    bg1: '#232c3d',
    bg2: '#5d6f89',
    accent: '#d8c3a5',
    text: '#f7f8fb',
    backdropColor: '#141a24',
  },
  {
    id: 'night-indigo',
    name: '深邃星夜',
    bg1: '#0f1226',
    bg2: '#2e3563',
    accent: '#f0d89d',
    text: '#f8f8ff',
    backdropColor: '#080a16',
  },
  {
    id: 'soft-rose',
    name: '溫柔藕粉',
    bg1: '#3a2b34',
    bg2: '#8c6978',
    accent: '#f4d9df',
    text: '#fff9fb',
    backdropColor: '#21171d',
  },
];

export const PEXELS_QUICK_QUERIES = [
  'sunrise',
  'clouds',
  'ocean',
  'forest',
  'sky',
  'golden light',
  'rain window',
  'stars night',
];

export const GIPHY_QUICK_QUERIES = [
  'good morning',
  'happy',
  'coffee',
  'cute',
  'bless',
  'funny',
  'dance',
  'sunshine',
];

export function formatTodayDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}.${m}.${d}`;
}

export function getPaletteById(id: string): ColorPalette {
  return COLOR_PALETTES.find((p) => p.id === id) ?? COLOR_PALETTES[0];
}

export const DEFAULT_STORY_CONFIG: StoryConfig = {
  verseText: '',
  reference: '',
  showQuoteMark: true,
  showDate: true,
  dateText: formatTodayDate(),
  footerLabel: '',
  sticker: '',
  stickerMotion: 'float',

  backgroundId: 'bubbles',
  paletteId: 'peach-soda',
  customBg1: '#ff9a8b',
  customBg2: '#ff6a88',
  customAccent: '#fff1b8',
  customText: '#ffffff',
  useCustomColors: false,
  motionSpeed: 1,

  backdropStyle: 'glass',
  backdropColor: '#5c1f31',
  backdropOpacity: 0.32,

  fontStyle: 'sans',
  textAlign: 'center',
  fontSize: 56,
  lineHeight: 1.72,
  verticalPos: 0.5,

  duration: 8,
  textAnimation: 'fade-up',
  showSafeZone: false,

  pexelsVideo: null,
  giphyVideo: null,
  giphyDisplayMode: 'sticker',
  giphyLayer: 'behind-card',
  giphyPlaybackSpeed: 1,
  giphyStickerSize: 280,
  giphyStickerX: 0.5,
  giphyStickerY: 0.25,
  giphyStickerRotation: 0,
  giphyStickerFlipX: false,
  giphyStickerOpacity: 1,
  giphyStickerBorder: true,
  giphyStickerRadius: 26,
  giphyStickerMotion: 'none',
  giphyBgScale: 1,
  giphyBgX: 0,
  giphyBgY: 0,
  giphyBgFill: 'blur',
  giphyBgBlur: 0,
  giphyBgBrightness: 1,
};
