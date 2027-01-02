export const STORY_WIDTH = 1080;
export const STORY_HEIGHT = 1920;

export const SAFE_ZONE = {
  top: 260,
  bottom: 320,
  side: 60,
} as const;

export type BackgroundId =
  | 'aurora'
  | 'bokeh'
  | 'bubbles'
  | 'particles'
  | 'sunrise'
  | 'waves'
  | 'starfield'
  | 'rain'
  | 'minimal'
  | 'pexels'
  | 'giphy';

export type BackdropStyle = 'none' | 'tint' | 'glass' | 'card' | 'bottom';

export type FontStyle = 'serif' | 'sans';

export type TextAlign = 'center' | 'left';

export type TextAnimation = 'fade-up' | 'fade' | 'none';

export type DurationSeconds = number;

export interface ColorPalette {
  id: string;
  name: string;
  bg1: string;
  bg2: string;
  accent: string;
  text: string;
  backdropColor: string;
}

export interface PexelsVideoSelection {
  id: number;
  url: string;
  thumbnail: string;
  author: string;
  authorUrl: string;
  width: number;
  height: number;
  duration: number;
}

export interface GiphySelection {
  id: string;
  title: string;
  mp4Url: string;
  thumbnail: string;
  sourceUrl: string;
}

export interface StoryConfig {
  verseText: string;
  reference: string;
  showQuoteMark: boolean;
  showDate: boolean;
  dateText: string;
  footerLabel: string;
  sticker: string; // optional playful emoji sticker
  stickerMotion: 'float' | 'bounce' | 'spin' | 'static';

  backgroundId: BackgroundId;
  paletteId: string;
  customBg1: string;
  customBg2: string;
  customAccent: string;
  customText: string;
  useCustomColors: boolean;
  motionSpeed: number; // 0.3 to 2.0

  backdropStyle: BackdropStyle;
  backdropColor: string;
  backdropOpacity: number; // 0 to 0.9

  fontStyle: FontStyle;
  textAlign: TextAlign;
  fontSize: number; // 40 to 92
  lineHeight: number; // 1.3 to 2.1
  verticalPos: number; // 0.25 to 0.78 (fraction of canvas height)

  duration: DurationSeconds;
  textAnimation: TextAnimation;
  showSafeZone: boolean;

  pexelsVideo: PexelsVideoSelection | null;
  giphyVideo: GiphySelection | null;
  giphyDisplayMode: 'background' | 'sticker';
  giphyStickerSize: number; // 180 to 460 px on 1080x1920 canvas
  giphyStickerX: number; // 0 to 1 (fraction of canvas width, center X)
  giphyStickerY: number; // 0 to 1 (fraction of canvas height, center Y)
  giphyBgScale: number; // 0.25 to 2.5 (relative to cover scale)
}

export interface SavedVerseEntry {
  id: string;
  verseText: string;
  reference: string;
  paletteId: string;
  backgroundId: BackgroundId;
  createdAt: string;
}
