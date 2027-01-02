import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  ChevronDown,
  Download,
  ExternalLink,
  Eye,
  Film,
  History,
  Image as ImageIcon,
  Layers,
  Pause,
  Play,
  RotateCcw,
  Save,
  Search,
  Share2,
  Shuffle,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  BACKGROUND_OPTIONS,
  BACKDROP_OPTIONS,
  COLOR_PALETTES,
  DEFAULT_STORY_CONFIG,
  GIPHY_QUICK_QUERIES,
  PEXELS_QUICK_QUERIES,
  STICKER_OPTIONS,
  formatTodayDate,
  getPaletteById,
} from './data/presets';
import {
  exportStoryPng,
  exportStoryVideo,
  shareBlobFile,
  triggerDownload,
} from './engine/exportStory';
import { getGiphyStickerRect, renderStoryFrame } from './engine/renderStory';
import {
  getSavedGiphyApiKey,
  saveGiphyApiKey,
  searchGiphyVideos,
} from './services/giphy';
import {
  getSavedPexelsApiKey,
  savePexelsApiKey,
  searchPexelsPortraitVideos,
} from './services/pexels';
import {
  DurationSeconds,
  GiphySelection,
  PexelsVideoSelection,
  STORY_HEIGHT,
  STORY_WIDTH,
  SavedVerseEntry,
  StoryConfig,
  TextAnimation,
} from './types';
import { cleanVerseText, parsePastedVerse } from './utils/parseVerse';

type TabId = 'verse' | 'bg' | 'gif' | 'style' | 'motion';

const CONFIG_STORAGE_KEY = 'igbib_story_config_v3';
const HISTORY_STORAGE_KEY = 'igbib_verse_history_v1';

function CollapsibleSection({
  title,
  summary,
  defaultOpen = false,
  children,
}: {
  title: string;
  summary?: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className={`section-card ${open ? 'open' : ''}`}>
      <button
        type="button"
        className="section-header"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
      >
        <span>{title}</span>
        <span className="section-header-meta">
          {summary && <span>{summary}</span>}
          <ChevronDown size={15} className="section-chevron" />
        </span>
      </button>
      {open && <div className="section-body">{children}</div>}
    </div>
  );
}

function loadInitialConfig(): StoryConfig {
  try {
    const raw = localStorage.getItem(CONFIG_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_STORY_CONFIG, dateText: formatTodayDate() };
    const parsed = JSON.parse(raw) as Partial<StoryConfig>;
    // Always follow today's date when opening the app
    return { ...DEFAULT_STORY_CONFIG, ...parsed, dateText: formatTodayDate() };
  } catch {
    return { ...DEFAULT_STORY_CONFIG, dateText: formatTodayDate() };
  }
}

function loadHistory(): SavedVerseEntry[] {
  try {
    const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export default function App() {
  const [config, setConfig] = useState<StoryConfig>(loadInitialConfig);
  const [activeTab, setActiveTab] = useState<TabId>('verse');
  const [isPlaying, setIsPlaying] = useState(true);
  const [currentTime, setCurrentTime] = useState(0);
  const [history, setHistory] = useState<SavedVerseEntry[]>(loadHistory);

  // Pexels state
  const [pexelsKey, setPexelsKey] = useState<string>(getSavedPexelsApiKey);
  const [pexelsQuery, setPexelsQuery] = useState('sunrise');
  const [pexelsResults, setPexelsResults] = useState<PexelsVideoSelection[]>([]);
  const [pexelsLoading, setPexelsLoading] = useState(false);
  const [pexelsError, setPexelsError] = useState<string | null>(null);

  // GIPHY state
  const [giphyKey, setGiphyKey] = useState<string>(getSavedGiphyApiKey);
  const [giphyQuery, setGiphyQuery] = useState('good morning');
  const [giphyMode, setGiphyMode] = useState<'gifs' | 'stickers'>('gifs');
  const [giphyResults, setGiphyResults] = useState<GiphySelection[]>([]);
  const [giphyLoading, setGiphyLoading] = useState(false);
  const [giphyError, setGiphyError] = useState<string | null>(null);

  // Track loaded background/sticker video duration so export can match full GIF/video length
  const [mediaDuration, setMediaDuration] = useState<number | null>(null);

  // Export state
  const [isExporting, setIsExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [exportStatus, setExportStatus] = useState('');
  const [lastExport, setLastExport] = useState<{
    blob: Blob;
    filename: string;
    ext: string;
  } | null>(null);
  const [notice, setNotice] = useState<{ text: string; isError?: boolean } | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const configRef = useRef(config);
  const isPlayingRef = useRef(isPlaying);
  const timeRef = useRef(0);
  const draggingRef = useRef<{
    active: boolean;
    mode: 'verse' | 'sticker' | 'gif-bg';
    startX: number;
    startY: number;
    startPos: number;
    startStickerX: number;
    startStickerY: number;
    startBgX: number;
    startBgY: number;
  }>({
    active: false,
    mode: 'verse',
    startX: 0,
    startY: 0,
    startPos: 0.5,
    startStickerX: 0.5,
    startStickerY: 0.25,
    startBgX: 0,
    startBgY: 0,
  });

  useEffect(() => {
    configRef.current = config;
    try {
      localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(config));
    } catch {
      // ignore storage errors
    }
  }, [config]);

  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);

  // Keep date stamp synced to today when returning to the app/tab (e.g. next day on Android)
  useEffect(() => {
    const syncDate = () => {
      const today = formatTodayDate();
      setConfig((prev) => (prev.dateText === today ? prev : { ...prev, dateText: today }));
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') syncDate();
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(history));
    } catch {
      // ignore storage errors
    }
  }, [history]);

  // Keep hidden video element synced when a Pexels video or GIPHY bg/sticker is active
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const activeUrl =
      config.backgroundId === 'pexels'
        ? config.pexelsVideo?.url
        : config.giphyVideo?.mp4Url &&
          (config.backgroundId === 'giphy' || config.giphyDisplayMode === 'sticker')
        ? config.giphyVideo.mp4Url
        : null;

    if (activeUrl) {
      if (video.src !== activeUrl) {
        video.src = activeUrl;
        video.load();
      }
      const isGiphyActive =
        config.backgroundId === 'giphy' ||
        (Boolean(config.giphyVideo) && config.giphyDisplayMode === 'sticker');
      video.playbackRate = isGiphyActive
        ? Math.max(0.4, Math.min(2.5, config.giphyPlaybackSpeed || 1))
        : 1;
      if (isPlaying) {
        video.play().catch(() => {});
      } else {
        video.pause();
      }
    } else {
      video.pause();
      video.removeAttribute('src');
      setMediaDuration(null);
    }
  }, [
    config.backgroundId,
    config.pexelsVideo,
    config.giphyVideo,
    config.giphyDisplayMode,
    config.giphyPlaybackSpeed,
    isPlaying,
  ]);

  // Live preview render loop
  useEffect(() => {
    let rafId = 0;
    let lastTs = performance.now();
    let lastUiSync = 0;

    const loop = (ts: number) => {
      const dt = Math.min(0.08, (ts - lastTs) / 1000);
      lastTs = ts;
      const cfg = configRef.current;

      if (isPlayingRef.current) {
        timeRef.current = (timeRef.current + dt) % cfg.duration;
      }

      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (ctx) {
        renderStoryFrame(ctx, cfg, timeRef.current, {
          videoEl: videoRef.current,
          includeSafeZone: cfg.showSafeZone,
        });
      }

      if (ts - lastUiSync > 120) {
        setCurrentTime(timeRef.current);
        lastUiSync = ts;
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const updateConfig = useCallback(<K extends keyof StoryConfig>(key: K, value: StoryConfig[K]) => {
    setConfig((prev) => ({ ...prev, [key]: value }));
  }, []);

  const applyAutoParse = (raw: string, showFeedback = true) => {
    const parsed = parsePastedVerse(raw);
    if (parsed.reference) {
      setConfig((prev) => ({
        ...prev,
        verseText: parsed.verseText,
        reference: parsed.reference!,
      }));
      if (showFeedback) {
        setNotice({ text: `已自動偵測出處：${parsed.reference}` });
      }
      return true;
    }
    return false;
  };

  const handleVerseChange = (val: string, target?: HTMLTextAreaElement) => {
    const isLikelyPaste = val.length - config.verseText.length > 10;
    const hasClosingRef = /[）)\]】]\s*$/.test(val) && /\d+\s*[:：]\s*\d+/.test(val);
    if (isLikelyPaste || hasClosingRef) {
      const parsed = parsePastedVerse(val);
      if (parsed.reference) {
        setConfig((prev) => ({
          ...prev,
          verseText: parsed.verseText,
          reference: parsed.reference!,
        }));
        setNotice({ text: `已自動拆分經文與出處：${parsed.reference}` });
        return;
      }
    }
    const cleaned = cleanVerseText(val);
    if (target && cleaned !== val && typeof target.selectionStart === 'number') {
      const beforeCursor = val.slice(0, target.selectionStart);
      const nextCursor = cleanVerseText(beforeCursor).length;
      requestAnimationFrame(() => {
        try {
          target.setSelectionRange(nextCursor, nextCursor);
        } catch {
          // ignore selection errors
        }
      });
    }
    updateConfig('verseText', cleaned);
  };

  const handleVersePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const pasted = e.clipboardData?.getData('text') ?? '';
    if (!pasted) return;
    const parsed = parsePastedVerse(pasted);
    if (parsed.reference) {
      e.preventDefault();
      setConfig((prev) => ({
        ...prev,
        verseText: parsed.verseText,
        reference: parsed.reference!,
      }));
      setNotice({ text: `已自動拆分經文與出處：${parsed.reference}` });
    }
  };

  const selectPalette = (paletteId: string) => {
    const p = getPaletteById(paletteId);
    setConfig((prev) => ({
      ...prev,
      paletteId,
      useCustomColors: false,
      customBg1: p.bg1,
      customBg2: p.bg2,
      customAccent: p.accent,
      customText: p.text,
      backdropColor: p.backdropColor,
    }));
  };

  const handleRandomize = () => {
    const bg = BACKGROUND_OPTIONS[Math.floor(Math.random() * BACKGROUND_OPTIONS.length)];
    const pal = COLOR_PALETTES[Math.floor(Math.random() * COLOR_PALETTES.length)];
    const bd = BACKDROP_OPTIONS[Math.floor(Math.random() * BACKDROP_OPTIONS.length)];
    const st = STICKER_OPTIONS[Math.floor(Math.random() * STICKER_OPTIONS.length)];
    setConfig((prev) => ({
      ...prev,
      backgroundId: bg.id,
      paletteId: pal.id,
      useCustomColors: false,
      customBg1: pal.bg1,
      customBg2: pal.bg2,
      customAccent: pal.accent,
      customText: pal.text,
      backdropStyle: bd.id,
      backdropColor: pal.backdropColor,
      backdropOpacity: bd.id === 'none' ? 0 : bd.id === 'glass' ? 0.32 : 0.4,
      sticker: st,
    }));
    timeRef.current = 0;
    setCurrentTime(0);
    setNotice({ text: `已套用：${pal.name} · ${bg.name}${st ? ` ${st}` : ''}` });
  };

  const handleReplay = () => {
    timeRef.current = 0;
    setCurrentTime(0);
    const hasActiveVideo =
      config.backgroundId === 'pexels' ||
      config.backgroundId === 'giphy' ||
      (Boolean(config.giphyVideo) && config.giphyDisplayMode === 'sticker');
    if (videoRef.current && hasActiveVideo) {
      videoRef.current.currentTime = 0;
      videoRef.current.play().catch(() => {});
    }
    setIsPlaying(true);
  };

  const handleSaveToHistory = () => {
    if (!config.verseText.trim()) return;
    const entry: SavedVerseEntry = {
      id: String(Date.now()),
      verseText: config.verseText.trim(),
      reference: config.reference.trim() || '未填寫出處',
      paletteId: config.paletteId,
      backgroundId: config.backgroundId,
      createdAt: new Date().toLocaleDateString('zh-Hant'),
    };
    setHistory((prev) => [entry, ...prev].slice(0, 20));
    setNotice({ text: '已儲存到本機經文紀錄' });
  };

  const handleDeleteHistory = (id: string) => {
    setHistory((prev) => prev.filter((item) => item.id !== id));
  };

  const handleLoadHistory = (item: SavedVerseEntry) => {
    const pal = getPaletteById(item.paletteId);
    setConfig((prev) => ({
      ...prev,
      verseText: item.verseText,
      reference: item.reference,
      paletteId: pal.id,
      backdropColor: pal.backdropColor,
      backgroundId:
        (item.backgroundId === 'pexels' && !prev.pexelsVideo) ||
        (item.backgroundId === 'giphy' && !prev.giphyVideo)
          ? 'bubbles'
          : item.backgroundId,
    }));
    setNotice({ text: `已載入：${item.reference}` });
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const canvasX = ((e.clientX - rect.left) / rect.width) * STORY_WIDTH;
    const canvasY = ((e.clientY - rect.top) / rect.height) * STORY_HEIGHT;
    const stickerRect = getGiphyStickerRect(config, videoRef.current);
    const pad = 18;
    let hitSticker = false;
    if (stickerRect !== null) {
      const cx = stickerRect.x + stickerRect.w / 2;
      const cy = stickerRect.y + stickerRect.h / 2;
      const rotRad = -(((Number.isFinite(config.giphyStickerRotation) ? config.giphyStickerRotation : 0) * Math.PI) / 180);
      const dx = canvasX - cx;
      const dy = canvasY - cy;
      const localX = dx * Math.cos(rotRad) - dy * Math.sin(rotRad);
      const localY = dx * Math.sin(rotRad) + dy * Math.cos(rotRad);
      hitSticker =
        Math.abs(localX) <= stickerRect.w / 2 + pad &&
        Math.abs(localY) <= stickerRect.h / 2 + pad;
    }

    const dragGifBg =
      activeTab === 'gif' &&
      config.backgroundId === 'giphy' &&
      config.giphyDisplayMode === 'background' &&
      Boolean(config.giphyVideo);

    draggingRef.current = {
      active: true,
      mode: hitSticker ? 'sticker' : dragGifBg ? 'gif-bg' : 'verse',
      startX: e.clientX,
      startY: e.clientY,
      startPos: config.verticalPos,
      startStickerX: Number.isFinite(config.giphyStickerX) ? config.giphyStickerX : 0.5,
      startStickerY: Number.isFinite(config.giphyStickerY) ? config.giphyStickerY : 0.25,
      startBgX: Number.isFinite(config.giphyBgX) ? config.giphyBgX : 0,
      startBgY: Number.isFinite(config.giphyBgY) ? config.giphyBgY : 0,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current.active) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (draggingRef.current.mode === 'sticker') {
      const dxRatio = (e.clientX - draggingRef.current.startX) / rect.width;
      const dyRatio = (e.clientY - draggingRef.current.startY) / rect.height;
      const nextX = Math.max(0.0, Math.min(1.0, draggingRef.current.startStickerX + dxRatio));
      const nextY = Math.max(0.0, Math.min(1.0, draggingRef.current.startStickerY + dyRatio));
      setConfig((prev) => ({
        ...prev,
        giphyStickerX: Number(nextX.toFixed(3)),
        giphyStickerY: Number(nextY.toFixed(3)),
      }));
      return;
    }
    if (draggingRef.current.mode === 'gif-bg') {
      const dxRatio = ((e.clientX - draggingRef.current.startX) / rect.width) * 2;
      const dyRatio = ((e.clientY - draggingRef.current.startY) / rect.height) * 2;
      const nextX = Math.max(-1, Math.min(1, draggingRef.current.startBgX + dxRatio));
      const nextY = Math.max(-1, Math.min(1, draggingRef.current.startBgY + dyRatio));
      setConfig((prev) => ({
        ...prev,
        giphyBgX: Number(nextX.toFixed(3)),
        giphyBgY: Number(nextY.toFixed(3)),
      }));
      return;
    }
    const deltaRatio = (e.clientY - draggingRef.current.startY) / rect.height;
    const nextPos = Math.max(0.28, Math.min(0.75, draggingRef.current.startPos + deltaRatio));
    updateConfig('verticalPos', Number(nextPos.toFixed(3)));
  };

  const handlePointerUp = () => {
    draggingRef.current.active = false;
  };

  const isAutoFooter = (val: string) =>
    val.startsWith('Video by ') || val.startsWith('GIF · ');

  const handleSelectProceduralBackground = (bgId: StoryConfig['backgroundId']) => {
    setConfig((prev) => {
      const hasGiphySticker = Boolean(prev.giphyVideo) && prev.giphyDisplayMode === 'sticker';
      return {
        ...prev,
        backgroundId: bgId,
        // Clear auto-filled attribution only when no GIPHY sticker is still active
        footerLabel: hasGiphySticker
          ? prev.footerLabel
          : isAutoFooter(prev.footerLabel)
          ? ''
          : prev.footerLabel,
      };
    });
  };

  const handleSelectPexelsVideo = (v: PexelsVideoSelection) => {
    setConfig((prev) => ({
      ...prev,
      backgroundId: 'pexels',
      pexelsVideo: v,
      footerLabel: `Video by ${v.author} · Pexels`,
    }));
    setNotice({ text: `已套用 Pexels 影片，並自動署名：${v.author}` });
  };

  const handleSelectGiphyVideo = (g: GiphySelection) => {
    setConfig((prev) => ({
      ...prev,
      backgroundId:
        prev.giphyDisplayMode === 'background'
          ? 'giphy'
          : prev.backgroundId === 'giphy'
          ? 'bubbles'
          : prev.backgroundId,
      giphyVideo: g,
      footerLabel: isAutoFooter(prev.footerLabel) || !prev.footerLabel.trim()
        ? 'GIF · GIPHY'
        : prev.footerLabel,
    }));
    setNotice({
      text:
        config.giphyDisplayMode === 'sticker'
          ? `已套用 GIF 貼紙（已自動標註 GIPHY）：${g.title}`
          : `已套用滿版 GIF 背景（已自動標註 GIPHY）：${g.title}`,
    });
  };

  const handlePexelsKeyChange = (val: string) => {
    setPexelsKey(val);
    savePexelsApiKey(val);
  };

  const handleGiphyKeyChange = (val: string) => {
    setGiphyKey(val);
    saveGiphyApiKey(val);
  };

  const handleGiphySearch = async (queryOverride?: string, modeOverride?: 'gifs' | 'stickers') => {
    const q = queryOverride ?? giphyQuery;
    const mode = modeOverride ?? giphyMode;
    if (queryOverride !== undefined) setGiphyQuery(queryOverride);
    if (modeOverride !== undefined) setGiphyMode(modeOverride);
    setGiphyError(null);
    setGiphyLoading(true);
    try {
      const results = await searchGiphyVideos(q, giphyKey, mode);
      setGiphyResults(results);
      if (results.length === 0) {
        setGiphyError('找不到符合的 GIF，試試其他關鍵字（例如 happy / coffee）');
      }
    } catch (err) {
      setGiphyError(err instanceof Error ? err.message : '搜尋失敗');
    } finally {
      setGiphyLoading(false);
    }
  };

  const handlePexelsSearch = async (queryOverride?: string) => {
    const q = queryOverride ?? pexelsQuery;
    if (queryOverride) setPexelsQuery(queryOverride);
    setPexelsError(null);
    setPexelsLoading(true);
    try {
      const results = await searchPexelsPortraitVideos(q, pexelsKey);
      setPexelsResults(results);
      if (results.length === 0) {
        setPexelsError('找不到符合的直式影片，試試別的英文關鍵字（如 clouds / ocean）');
      }
    } catch (err) {
      setPexelsError(err instanceof Error ? err.message : '搜尋失敗');
    } finally {
      setPexelsLoading(false);
    }
  };

  const handleExportPng = async (share = false) => {
    setNotice(null);
    setLastExport(null);
    setIsExporting(true);
    setExportProgress(0.4);
    setExportStatus(share ? '正在準備分享圖片…' : '正在產生高解析度 PNG…');
    try {
      const result = await exportStoryPng(config, videoRef.current, { share });
      setExportProgress(1);
      setLastExport({ blob: result.blob, filename: result.filename, ext: 'PNG' });
      if (result.outcome === 'shared') {
        setNotice({ text: `已開啟分享：${result.filename}` });
      }
    } catch (err) {
      setNotice({
        text: err instanceof Error ? err.message : 'PNG 匯出失敗',
        isError: true,
      });
    } finally {
      setIsExporting(false);
      setExportStatus('');
      setExportProgress(0);
    }
  };

  const handleExportVideo = async (share = false) => {
    setNotice(null);
    setLastExport(null);
    setIsExporting(true);
    setExportProgress(0.02);
    setExportStatus(share ? '正在產生要分享的 MP4…' : '準備匯出影片…');
    try {
      const result = await exportStoryVideo(
        config,
        videoRef.current,
        (ratio, status) => {
          setExportProgress(ratio);
          setExportStatus(status);
        },
        // Always let user tap the post-export Share button on mobile so Android keeps fresh user activation
        { share: false }
      );
      setLastExport({
        blob: result.blob,
        filename: result.filename,
        ext: result.ext.toUpperCase(),
      });
      if (share) {
        const outcome = await shareBlobFile(
          result.blob,
          result.filename,
          config.reference || 'IGBib Story'
        );
        if (outcome === 'shared') {
          setNotice({ text: `已開啟分享：${result.filename}` });
        }
      }
    } catch (err) {
      setNotice({
        text: err instanceof Error ? err.message : '影片匯出失敗',
        isError: true,
      });
    } finally {
      setIsExporting(false);
      setExportStatus('');
      setExportProgress(0);
    }
  };

  const handleShareLastExport = async () => {
    if (!lastExport) return;
    const outcome = await shareBlobFile(
      lastExport.blob,
      lastExport.filename,
      config.reference || 'IGBib Story'
    );
    if (outcome === 'downloaded') {
      setNotice({ text: `此瀏覽器不支援直接分享檔案，已改為下載：${lastExport.filename}` });
    }
  };

  return (
    <div className="app-shell">
      {/* Hidden (not display:none so browsers keep decoding frames) CORS-enabled video element */}
      <video
        ref={videoRef}
        crossOrigin="anonymous"
        muted
        loop
        playsInline
        autoPlay
        onCanPlay={(e) => {
          if (isPlayingRef.current) {
            e.currentTarget.play().catch(() => {});
          }
        }}
        onLoadedData={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) {
            setMediaDuration(d);
          }
          if (isPlayingRef.current) {
            e.currentTarget.play().catch(() => {});
          }
        }}
        style={{
          position: 'fixed',
          left: -20,
          top: -20,
          width: 2,
          height: 2,
          opacity: 0.001,
          pointerEvents: 'none',
        }}
      />

      <header className="topbar">
        <div className="brand">
          <div className="brand-mark">
            <Sparkles size={15} />
          </div>
          <div>
            <div className="brand-title">微光經文</div>
            <div className="brand-sub">IG Story 9:16</div>
          </div>
        </div>
        <div className="topbar-actions">
          <button
            type="button"
            className={`icon-btn ${config.showSafeZone ? 'active' : ''}`}
            onClick={() => updateConfig('showSafeZone', !config.showSafeZone)}
            title="切換 IG 安全區參考線"
          >
            <Eye size={14} />
            <span className="hide-xs">安全區</span>
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={handleRandomize}
            title="隨機切換背景與配色"
          >
            <Shuffle size={14} />
            <span className="hide-xs">換個靈感</span>
          </button>
          <button
            type="button"
            className="icon-btn mobile-export-btn"
            onClick={() => handleExportVideo(true)}
            disabled={isExporting}
            title="分享 MP4 到 IG Story"
          >
            <Share2 size={14} />
            <span>分享</span>
          </button>
        </div>
      </header>

      <main className="workspace">
        {/* Preview Pane (always visible on mobile & desktop!) */}
        <section className="preview-pane">
          <div className="preview-stage">
            <div
              className="story-frame"
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
            >
              <canvas
                ref={canvasRef}
                width={STORY_WIDTH}
                height={STORY_HEIGHT}
                className="story-canvas"
              />
            </div>

            <div className="mobile-side-tools">
              <button
                type="button"
                className="icon-btn round"
                onClick={() => setIsPlaying((p) => !p)}
                title={isPlaying ? '暫停' : '播放'}
              >
                {isPlaying ? <Pause size={15} /> : <Play size={15} />}
              </button>
              <button
                type="button"
                className="icon-btn round"
                onClick={handleReplay}
                title="重播"
              >
                <RotateCcw size={15} />
              </button>
              <button
                type="button"
                className="icon-btn round"
                onClick={() => handleExportPng(false)}
                disabled={isExporting}
                title="匯出 PNG"
              >
                <ImageIcon size={15} />
              </button>
              <button
                type="button"
                className="icon-btn round"
                onClick={() => handleExportVideo(false)}
                disabled={isExporting}
                title="下載 MP4"
              >
                <Download size={15} />
              </button>
              <span className="time-pill vertical">{currentTime.toFixed(1)}s</span>
            </div>
          </div>

          <div className="preview-controls desktop-only">
            <div className="playback-group">
              <button
                type="button"
                className="icon-btn"
                onClick={() => setIsPlaying((p) => !p)}
              >
                {isPlaying ? <Pause size={14} /> : <Play size={14} />}
                <span>{isPlaying ? '暫停' : '播放'}</span>
              </button>
              <button
                type="button"
                className="icon-btn"
                onClick={handleReplay}
                title="重播動畫"
              >
                <RotateCcw size={14} />
              </button>
              <span className="time-pill">
                {currentTime.toFixed(1)}s / {config.duration}s
              </span>
            </div>
            <span className="drag-hint">
              {config.giphyVideo && config.giphyDisplayMode === 'sticker'
                ? '可自由拖曳 GIF 貼紙，或上下拖曳經文'
                : '可上下拖曳調整經文位置'}
            </span>
          </div>

          <div className="export-bar desktop-only">
            <button
              type="button"
              className="btn"
              onClick={() => handleExportPng(false)}
              disabled={isExporting}
            >
              <ImageIcon size={16} />
              <span>匯出 PNG</span>
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => handleExportVideo(false)}
              disabled={isExporting}
            >
              <Download size={16} />
              <span>匯出 MP4 ({config.duration}s)</span>
            </button>
          </div>

          {isExporting && (
            <div className="progress-card">
              <div className="progress-text">
                <span>{exportStatus}</span>
                <span>{Math.round(exportProgress * 100)}%</span>
              </div>
              <div className="progress-track">
                <div
                  className="progress-fill"
                  style={{ width: `${Math.round(exportProgress * 100)}%` }}
                />
              </div>
            </div>
          )}

          {!isExporting && lastExport && (
            <div className="export-done-card">
              <div className="export-done-header">
                <span>已匯出 {lastExport.ext}，可直接分享到 IG</span>
                <button
                  type="button"
                  className="mini-link-btn"
                  style={{ color: 'var(--muted)' }}
                  onClick={() => setLastExport(null)}
                  aria-label="關閉"
                >
                  <X size={15} />
                </button>
              </div>
              <div className="export-done-file">{lastExport.filename}</div>
              <div className="export-done-actions">
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={handleShareLastExport}
                >
                  <Share2 size={15} />
                  <span>分享到 IG</span>
                </button>
                <button
                  type="button"
                  className="btn"
                  onClick={() => triggerDownload(lastExport.blob, lastExport.filename)}
                >
                  <Download size={15} />
                  <span>下載</span>
                </button>
              </div>
            </div>
          )}

          {notice && !lastExport && (
            <div
              className={`notice-box ${notice.isError ? 'error' : ''}`}
              onClick={() => setNotice(null)}
            >
              {notice.text}
            </div>
          )}
        </section>

        {/* Editor Pane (bottom sheet with sticky bottom tabs on mobile!) */}
        <aside className="editor-pane">
          <div className="panel-scroll">
            {/* Tab 1: Verse */}
            {activeTab === 'verse' && (
              <>
                <div className="field">
                  <div className="field-row">
                    <label className="label" htmlFor="verse-input">
                      貼上經文（自動偵測出處）
                    </label>
                    <a
                      className="rcuv-link"
                      href="https://rcuv.hkbs.org.hk/"
                      target="_blank"
                      rel="noreferrer"
                    >
                      <span>RCUV</span>
                      <ExternalLink size={12} />
                    </a>
                  </div>
                  <textarea
                    id="verse-input"
                    value={config.verseText}
                    onChange={(e) => handleVerseChange(e.target.value, e.target)}
                    onPaste={handleVersePaste}
                    placeholder="直接貼上整段（含括號出處會自動拆開）…"
                  />
                  <div className="field-row">
                    <span className="small-hint">
                      支援自動辨識例如：( 耶利米哀歌 3:23-24 和合本2010 )
                    </span>
                    <button
                      type="button"
                      className="mini-link-btn"
                      onClick={() => {
                        if (!applyAutoParse(config.verseText)) {
                          setNotice({ text: '沒有偵測到括號或末行出處' });
                        }
                      }}
                    >
                      手動拆分
                    </button>
                  </div>
                </div>

                <div className="field">
                  <label className="label" htmlFor="ref-input">
                    經文出處
                  </label>
                  <input
                    id="ref-input"
                    type="text"
                    value={config.reference}
                    onChange={(e) => updateConfig('reference', e.target.value)}
                    placeholder="例如：耶利米哀歌 3:23-24"
                  />
                </div>

                <div className="field">
                  <div className="field-row">
                    <span className="label">文字大小</span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <button
                        type="button"
                        className="icon-btn"
                        style={{ height: 26, width: 28, padding: 0 }}
                        onClick={() => updateConfig('fontSize', Math.max(28, config.fontSize - 2))}
                        aria-label="縮小文字"
                      >
                        −
                      </button>
                      <span className="value-badge" style={{ minWidth: 42, textAlign: 'center' }}>
                        {config.fontSize} px
                      </span>
                      <button
                        type="button"
                        className="icon-btn"
                        style={{ height: 26, width: 28, padding: 0 }}
                        onClick={() => updateConfig('fontSize', Math.min(96, config.fontSize + 2))}
                        aria-label="放大文字"
                      >
                        +
                      </button>
                    </div>
                  </div>
                  <input
                    type="range"
                    min="28"
                    max="96"
                    step="2"
                    value={config.fontSize}
                    onChange={(e) => updateConfig('fontSize', Number(e.target.value))}
                  />
                </div>

                <CollapsibleSection
                  title="動態貼紙（Emoji）"
                  summary={config.sticker || '無'}
                  defaultOpen={false}
                >
                  <div className="sticker-grid">
                    {STICKER_OPTIONS.map((em) => (
                      <button
                        key={em || 'none'}
                        type="button"
                        className={`sticker-btn ${config.sticker === em ? 'active' : ''}`}
                        onClick={() => updateConfig('sticker', em)}
                      >
                        {em || '無'}
                      </button>
                    ))}
                  </div>
                  {config.sticker && (
                    <div className="chip-grid cols-4" style={{ marginTop: 4 }}>
                      {(
                        [
                          { id: 'float', name: '漂浮' },
                          { id: 'bounce', name: '彈跳' },
                          { id: 'spin', name: '搖擺' },
                          { id: 'static', name: '靜止' },
                        ] as const
                      ).map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          className={`chip center compact ${
                            config.stickerMotion === m.id ? 'active' : ''
                          }`}
                          onClick={() => updateConfig('stickerMotion', m.id)}
                        >
                          {m.name}
                        </button>
                      ))}
                    </div>
                  )}
                </CollapsibleSection>

                <CollapsibleSection
                  title="日期與顯示選項"
                  summary={config.dateText}
                  defaultOpen={false}
                >
                  <div className="two-col">
                    <div className="field">
                      <label className="label" htmlFor="date-input">
                        日期標記（自動跟隨今日）
                      </label>
                      <input
                        id="date-input"
                        type="text"
                        value={config.dateText}
                        onChange={(e) => updateConfig('dateText', e.target.value)}
                        placeholder={formatTodayDate()}
                      />
                    </div>
                    <div className="field">
                      <label className="label" htmlFor="footer-input">
                        底部小字（選填）
                      </label>
                      <input
                        id="footer-input"
                        type="text"
                        value={config.footerLabel}
                        onChange={(e) => updateConfig('footerLabel', e.target.value)}
                        placeholder="留空不顯示"
                      />
                    </div>
                  </div>

                  <div className="toggle-list">
                    <label className="toggle-row">
                      <span>顯示引號裝飾（“）</span>
                      <input
                        type="checkbox"
                        checked={config.showQuoteMark}
                        onChange={(e) => updateConfig('showQuoteMark', e.target.checked)}
                      />
                    </label>
                    <label className="toggle-row">
                      <span>顯示頂部日期</span>
                      <input
                        type="checkbox"
                        checked={config.showDate}
                        onChange={(e) => updateConfig('showDate', e.target.checked)}
                      />
                    </label>
                  </div>
                </CollapsibleSection>

                <button type="button" className="btn" onClick={handleSaveToHistory}>
                  <Save size={15} />
                  <span>儲存此經文到本機紀錄</span>
                </button>
              </>
            )}

            {/* Tab 2: Background */}
            {activeTab === 'bg' && (
              <>
                <CollapsibleSection
                  title="內建動態背景"
                  summary={
                    BACKGROUND_OPTIONS.find((b) => b.id === config.backgroundId)?.name ??
                    (config.backgroundId === 'pexels' ? 'Pexels' : 'GIPHY')
                  }
                  defaultOpen={true}
                >
                  <div className="chip-grid cols-3">
                    {BACKGROUND_OPTIONS.map((bg) => (
                      <button
                        key={bg.id}
                        type="button"
                        className={`chip center ${config.backgroundId === bg.id ? 'active' : ''}`}
                        onClick={() => handleSelectProceduralBackground(bg.id)}
                      >
                        <div className="chip-title">{bg.name}</div>
                      </button>
                    ))}
                  </div>
                  <div className="field">
                    <div className="field-row">
                      <span className="label">動態速度</span>
                      <span className="value-badge">{config.motionSpeed.toFixed(1)}x</span>
                    </div>
                    <input
                      type="range"
                      min="0.3"
                      max="2.0"
                      step="0.1"
                      value={config.motionSpeed}
                      onChange={(e) => updateConfig('motionSpeed', Number(e.target.value))}
                    />
                  </div>
                </CollapsibleSection>

                <CollapsibleSection
                  title="配色主題與自訂顏色"
                  summary={
                    config.useCustomColors
                      ? '自訂'
                      : getPaletteById(config.paletteId).name
                  }
                  defaultOpen={false}
                >
                  <div className="palette-grid">
                    {COLOR_PALETTES.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        className={`palette-card ${
                          !config.useCustomColors && config.paletteId === p.id ? 'active' : ''
                        }`}
                        onClick={() => selectPalette(p.id)}
                      >
                        <span
                          className="palette-swatch"
                          style={{
                            background: `linear-gradient(135deg, ${p.bg1}, ${p.bg2} 70%, ${p.accent})`,
                          }}
                        />
                        <span>{p.name}</span>
                      </button>
                    ))}
                  </div>
                  <div className="field">
                    <div className="field-row">
                      <span className="label">自訂顏色</span>
                      <label
                        style={{
                          fontSize: 12,
                          color: 'var(--muted)',
                          display: 'flex',
                          gap: 6,
                          alignItems: 'center',
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={config.useCustomColors}
                          onChange={(e) => updateConfig('useCustomColors', e.target.checked)}
                        />
                        啟用自訂
                      </label>
                    </div>
                    <div className="color-row">
                      <label className="color-item">
                        <input
                          type="color"
                          value={config.customBg1}
                          onChange={(e) => {
                            updateConfig('useCustomColors', true);
                            updateConfig('customBg1', e.target.value);
                          }}
                        />
                        <span>主底色</span>
                      </label>
                      <label className="color-item">
                        <input
                          type="color"
                          value={config.customBg2}
                          onChange={(e) => {
                            updateConfig('useCustomColors', true);
                            updateConfig('customBg2', e.target.value);
                          }}
                        />
                        <span>副底色</span>
                      </label>
                      <label className="color-item">
                        <input
                          type="color"
                          value={config.customAccent}
                          onChange={(e) => {
                            updateConfig('useCustomColors', true);
                            updateConfig('customAccent', e.target.value);
                          }}
                        />
                        <span>點綴光</span>
                      </label>
                      <label className="color-item">
                        <input
                          type="color"
                          value={config.customText}
                          onChange={(e) => {
                            updateConfig('useCustomColors', true);
                            updateConfig('customText', e.target.value);
                          }}
                        />
                        <span>文字</span>
                      </label>
                    </div>
                  </div>
                </CollapsibleSection>

                {/* Optional Pexels Video Search */}
                <CollapsibleSection
                  title="Pexels 免費直式影片（選填）"
                  summary={config.backgroundId === 'pexels' ? '已套用' : undefined}
                  defaultOpen={false}
                >
                  <div className="field-row">
                    <span className="small-hint">真實風景／光影直式短片</span>
                    <a
                      className="rcuv-link"
                      href="https://www.pexels.com/api/"
                      target="_blank"
                      rel="noreferrer"
                    >
                      <span>申請 API Key</span>
                      <ExternalLink size={11} />
                    </a>
                  </div>
                  <input
                    type="password"
                    value={pexelsKey}
                    onChange={(e) => handlePexelsKeyChange(e.target.value)}
                    placeholder="貼上你的 Pexels API Key（僅存於本機）"
                  />
                  <div className="pexels-search-row">
                    <input
                      type="text"
                      value={pexelsQuery}
                      onChange={(e) => setPexelsQuery(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handlePexelsSearch();
                      }}
                      placeholder="英文關鍵字，如 sunrise / ocean"
                    />
                    <button
                      type="button"
                      className="btn"
                      style={{ height: 42, whiteSpace: 'nowrap' }}
                      onClick={() => handlePexelsSearch()}
                      disabled={pexelsLoading}
                    >
                      <Search size={14} />
                      <span>{pexelsLoading ? '搜尋中' : '搜尋'}</span>
                    </button>
                  </div>
                  <div className="quick-tags">
                    {PEXELS_QUICK_QUERIES.map((q) => (
                      <button
                        key={q}
                        type="button"
                        className="quick-tag"
                        onClick={() => handlePexelsSearch(q)}
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                  {pexelsError && (
                    <p className="small-hint" style={{ color: '#fca5a5' }}>
                      {pexelsError}
                    </p>
                  )}
                  {pexelsResults.length > 0 && (
                    <div className="video-grid">
                      {pexelsResults.map((v) => (
                        <button
                          key={v.id}
                          type="button"
                          className={`video-thumb ${
                            config.backgroundId === 'pexels' && config.pexelsVideo?.id === v.id
                              ? 'active'
                              : ''
                          }`}
                          onClick={() => handleSelectPexelsVideo(v)}
                          title={`作者：${v.author}`}
                        >
                          <img src={v.thumbnail} alt={v.author} loading="lazy" />
                          <span className="video-duration">{Math.round(v.duration)}s</span>
                        </button>
                      ))}
                    </div>
                  )}
                </CollapsibleSection>
              </>
            )}

            {/* Tab 3: Dedicated GIF Tab */}
            {activeTab === 'gif' && (
              <>
                {/* Search at the top */}
                <div className="field">
                  <div className="chip-grid">
                    <button
                      type="button"
                      className={`chip center compact ${giphyMode === 'gifs' ? 'active' : ''}`}
                      onClick={() => setGiphyMode('gifs')}
                    >
                      搜 GIFs
                    </button>
                    <button
                      type="button"
                      className={`chip center compact ${giphyMode === 'stickers' ? 'active' : ''}`}
                      onClick={() => setGiphyMode('stickers')}
                    >
                      搜 Stickers
                    </button>
                  </div>
                  <div className="pexels-search-row">
                    <input
                      type="text"
                      value={giphyQuery}
                      onChange={(e) => setGiphyQuery(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleGiphySearch();
                      }}
                      placeholder="關鍵字，留空可看熱門 Trending"
                    />
                    <button
                      type="button"
                      className="btn"
                      style={{ height: 42, whiteSpace: 'nowrap' }}
                      onClick={() => handleGiphySearch()}
                      disabled={giphyLoading}
                    >
                      <Search size={14} />
                      <span>{giphyLoading ? '搜尋中' : '搜尋'}</span>
                    </button>
                  </div>
                  <div className="quick-tags">
                    {GIPHY_QUICK_QUERIES.map((q) => (
                      <button
                        key={q}
                        type="button"
                        className="quick-tag"
                        onClick={() => handleGiphySearch(q)}
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                  {giphyError && (
                    <p className="small-hint" style={{ color: '#fca5a5' }}>
                      {giphyError}
                    </p>
                  )}
                  {!giphyKey.trim() && (
                    <p className="small-hint" style={{ color: 'var(--accent)' }}>
                      請先展開最下方的「GIPHY API Key 設定」填入 Key 即可搜尋。
                    </p>
                  )}
                  {giphyResults.length > 0 && (
                    <div className="video-grid">
                      {giphyResults.map((g) => (
                        <button
                          key={g.id}
                          type="button"
                          className={`video-thumb ${
                            config.giphyVideo?.id === g.id ? 'active' : ''
                          }`}
                          onClick={() => handleSelectGiphyVideo(g)}
                          title={g.title}
                        >
                          <img src={g.thumbnail} alt={g.title} loading="lazy" />
                        </button>
                      ))}
                    </div>
                  )}
                  <p className="small-hint">
                    GIF 圖層預設位於文字／邊框之下、背景之上。Powered by GIPHY（以 MP4
                    載入以利合成匯出；MP4 不支援透明背景，若 Stickers 出現黑底可搭配背景或混合使用）。
                  </p>
                </div>

                {/* Mode & Controls */}
                <CollapsibleSection
                  title="GIF 圖層控制"
                  summary={
                    config.giphyVideo
                      ? config.giphyDisplayMode === 'sticker'
                        ? '貼紙'
                        : '背景'
                      : '未選取'
                  }
                  defaultOpen={true}
                >
                  <div className="chip-grid">
                    <button
                      type="button"
                      className={`chip center compact ${
                        config.giphyDisplayMode === 'sticker' ? 'active' : ''
                      }`}
                      onClick={() => {
                        setConfig((prev) => ({
                          ...prev,
                          giphyDisplayMode: 'sticker',
                          backgroundId: prev.backgroundId === 'giphy' ? 'bubbles' : prev.backgroundId,
                        }));
                      }}
                    >
                      貼紙圖層
                    </button>
                    <button
                      type="button"
                      className={`chip center compact ${
                        config.giphyDisplayMode === 'background' ? 'active' : ''
                      }`}
                      onClick={() => {
                        setConfig((prev) => ({
                          ...prev,
                          giphyDisplayMode: 'background',
                          backgroundId: prev.giphyVideo ? 'giphy' : prev.backgroundId,
                        }));
                      }}
                    >
                      滿版背景
                    </button>
                  </div>

                  {config.giphyVideo && (
                    <div className="field">
                      <div className="field-row">
                        <span className="small-hint">播放速度</span>
                        <span className="value-badge">
                          {(config.giphyPlaybackSpeed ?? 1).toFixed(1)}x
                        </span>
                      </div>
                      <input
                        type="range"
                        min="0.5"
                        max="2.0"
                        step="0.1"
                        value={config.giphyPlaybackSpeed ?? 1}
                        onChange={(e) =>
                          updateConfig('giphyPlaybackSpeed', Number(e.target.value))
                        }
                      />
                    </div>
                  )}

                  {config.giphyVideo && config.giphyDisplayMode === 'sticker' && (
                    <>
                      <div className="field">
                        <span className="small-hint">圖層順序</span>
                        <div className="chip-grid">
                          <button
                            type="button"
                            className={`chip center compact ${
                              (config.giphyLayer ?? 'behind-card') === 'behind-card'
                                ? 'active'
                                : ''
                            }`}
                            onClick={() => updateConfig('giphyLayer', 'behind-card')}
                          >
                            文字與框之下
                          </button>
                          <button
                            type="button"
                            className={`chip center compact ${
                              config.giphyLayer === 'front' ? 'active' : ''
                            }`}
                            onClick={() => updateConfig('giphyLayer', 'front')}
                          >
                            最上層
                          </button>
                        </div>
                      </div>

                      <div className="field">
                        <div className="field-row">
                          <span className="small-hint">貼紙大小</span>
                          <span className="value-badge">{config.giphyStickerSize} px</span>
                        </div>
                        <input
                          type="range"
                          min="160"
                          max="600"
                          step="10"
                          value={config.giphyStickerSize}
                          onChange={(e) =>
                            updateConfig('giphyStickerSize', Number(e.target.value))
                          }
                        />
                      </div>

                      <div className="two-col">
                        <div className="field">
                          <div className="field-row">
                            <span className="small-hint">水平 X</span>
                            <span className="value-badge">
                              {Math.round(config.giphyStickerX * 100)}%
                            </span>
                          </div>
                          <input
                            type="range"
                            min="0"
                            max="1"
                            step="0.01"
                            value={config.giphyStickerX}
                            onChange={(e) =>
                              updateConfig('giphyStickerX', Number(e.target.value))
                            }
                          />
                        </div>
                        <div className="field">
                          <div className="field-row">
                            <span className="small-hint">垂直 Y</span>
                            <span className="value-badge">
                              {Math.round(config.giphyStickerY * 100)}%
                            </span>
                          </div>
                          <input
                            type="range"
                            min="0"
                            max="1"
                            step="0.01"
                            value={config.giphyStickerY}
                            onChange={(e) =>
                              updateConfig('giphyStickerY', Number(e.target.value))
                            }
                          />
                        </div>
                      </div>

                      <div className="two-col">
                        <div className="field">
                          <div className="field-row">
                            <span className="small-hint">旋轉角度</span>
                            <span className="value-badge">
                              {config.giphyStickerRotation ?? 0}°
                            </span>
                          </div>
                          <input
                            type="range"
                            min="-180"
                            max="180"
                            step="1"
                            value={config.giphyStickerRotation ?? 0}
                            onChange={(e) =>
                              updateConfig('giphyStickerRotation', Number(e.target.value))
                            }
                          />
                        </div>
                        <div className="field">
                          <div className="field-row">
                            <span className="small-hint">透明度</span>
                            <span className="value-badge">
                              {Math.round((config.giphyStickerOpacity ?? 1) * 100)}%
                            </span>
                          </div>
                          <input
                            type="range"
                            min="0.1"
                            max="1"
                            step="0.05"
                            value={config.giphyStickerOpacity ?? 1}
                            onChange={(e) =>
                              updateConfig('giphyStickerOpacity', Number(e.target.value))
                            }
                          />
                        </div>
                      </div>

                      <div className="field">
                        <div className="field-row">
                          <span className="small-hint">圓角大小</span>
                          <span className="value-badge">{config.giphyStickerRadius ?? 26} px</span>
                        </div>
                        <input
                          type="range"
                          min="0"
                          max="60"
                          step="2"
                          value={config.giphyStickerRadius ?? 26}
                          onChange={(e) =>
                            updateConfig('giphyStickerRadius', Number(e.target.value))
                          }
                        />
                      </div>

                      <div className="toggle-list">
                        <label className="toggle-row">
                          <span>顯示邊框與陰影</span>
                          <input
                            type="checkbox"
                            checked={config.giphyStickerBorder !== false}
                            onChange={(e) =>
                              updateConfig('giphyStickerBorder', e.target.checked)
                            }
                          />
                        </label>
                        <label className="toggle-row">
                          <span>水平翻轉（鏡像）</span>
                          <input
                            type="checkbox"
                            checked={Boolean(config.giphyStickerFlipX)}
                            onChange={(e) =>
                              updateConfig('giphyStickerFlipX', e.target.checked)
                            }
                          />
                        </label>
                      </div>

                      <div className="field">
                        <span className="small-hint">動態效果</span>
                        <div className="chip-grid cols-4">
                          {(
                            [
                              { id: 'none', name: '靜止' },
                              { id: 'float', name: '漂浮' },
                              { id: 'bounce', name: '彈跳' },
                              { id: 'spin', name: '搖擺' },
                            ] as const
                          ).map((m) => (
                            <button
                              key={m.id}
                              type="button"
                              className={`chip center compact ${
                                (config.giphyStickerMotion ?? 'none') === m.id ? 'active' : ''
                              }`}
                              onClick={() => updateConfig('giphyStickerMotion', m.id)}
                            >
                              {m.name}
                            </button>
                          ))}
                        </div>
                      </div>

                      <button
                        type="button"
                        className="mini-link-btn"
                        style={{ alignSelf: 'flex-start' }}
                        onClick={() => {
                          setConfig((prev) => ({
                            ...prev,
                            giphyStickerX: 0.5,
                            giphyStickerY: 0.25,
                            giphyStickerRotation: 0,
                            giphyStickerFlipX: false,
                          }));
                        }}
                      >
                        重設貼紙位置與角度
                      </button>
                    </>
                  )}

                  {config.giphyVideo && config.giphyDisplayMode === 'background' && (
                    <>
                      <div className="field">
                        <div className="field-row">
                          <span className="small-hint">背景縮放比例</span>
                          <span className="value-badge">
                            {(config.giphyBgScale ?? 1).toFixed(2)}x
                          </span>
                        </div>
                        <input
                          type="range"
                          min="0.25"
                          max="2.5"
                          step="0.05"
                          value={config.giphyBgScale ?? 1}
                          onChange={(e) => updateConfig('giphyBgScale', Number(e.target.value))}
                        />
                        <div className="chip-grid" style={{ marginTop: 4 }}>
                          <button
                            type="button"
                            className="chip center compact"
                            onClick={() => {
                              const v = videoRef.current;
                              if (v && v.videoWidth > 0 && v.videoHeight > 0) {
                                const coverScale = Math.max(
                                  STORY_WIDTH / v.videoWidth,
                                  STORY_HEIGHT / v.videoHeight
                                );
                                const containScale = Math.min(
                                  STORY_WIDTH / v.videoWidth,
                                  STORY_HEIGHT / v.videoHeight
                                );
                                updateConfig(
                                  'giphyBgScale',
                                  Number((containScale / coverScale).toFixed(2))
                                );
                              } else {
                                updateConfig('giphyBgScale', 0.5);
                              }
                            }}
                          >
                            完整顯示
                          </button>
                          <button
                            type="button"
                            className={`chip center compact ${
                              Math.abs((config.giphyBgScale ?? 1) - 1) < 0.01 ? 'active' : ''
                            }`}
                            onClick={() => updateConfig('giphyBgScale', 1)}
                          >
                            填滿畫面 (1.0x)
                          </button>
                        </div>
                      </div>

                      <div className="two-col">
                        <div className="field">
                          <div className="field-row">
                            <span className="small-hint">取景 X（可拖曳）</span>
                            <span className="value-badge">
                              {Math.round((config.giphyBgX ?? 0) * 100)}%
                            </span>
                          </div>
                          <input
                            type="range"
                            min="-1"
                            max="1"
                            step="0.02"
                            value={config.giphyBgX ?? 0}
                            onChange={(e) => updateConfig('giphyBgX', Number(e.target.value))}
                          />
                        </div>
                        <div className="field">
                          <div className="field-row">
                            <span className="small-hint">取景 Y（可拖曳）</span>
                            <span className="value-badge">
                              {Math.round((config.giphyBgY ?? 0) * 100)}%
                            </span>
                          </div>
                          <input
                            type="range"
                            min="-1"
                            max="1"
                            step="0.02"
                            value={config.giphyBgY ?? 0}
                            onChange={(e) => updateConfig('giphyBgY', Number(e.target.value))}
                          />
                        </div>
                      </div>

                      <div className="field">
                        <span className="small-hint">縮小時的背景填底</span>
                        <div className="chip-grid cols-3">
                          {(
                            [
                              { id: 'blur', name: '模糊填底' },
                              { id: 'gradient', name: '漸層底色' },
                              { id: 'solid', name: '純黑底' },
                            ] as const
                          ).map((f) => (
                            <button
                              key={f.id}
                              type="button"
                              className={`chip center compact ${
                                (config.giphyBgFill ?? 'blur') === f.id ? 'active' : ''
                              }`}
                              onClick={() => updateConfig('giphyBgFill', f.id)}
                            >
                              {f.name}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="two-col">
                        <div className="field">
                          <div className="field-row">
                            <span className="small-hint">背景模糊</span>
                            <span className="value-badge">{config.giphyBgBlur ?? 0} px</span>
                          </div>
                          <input
                            type="range"
                            min="0"
                            max="24"
                            step="1"
                            value={config.giphyBgBlur ?? 0}
                            onChange={(e) => updateConfig('giphyBgBlur', Number(e.target.value))}
                          />
                        </div>
                        <div className="field">
                          <div className="field-row">
                            <span className="small-hint">背景亮度</span>
                            <span className="value-badge">
                              {Math.round((config.giphyBgBrightness ?? 1) * 100)}%
                            </span>
                          </div>
                          <input
                            type="range"
                            min="0.3"
                            max="1.5"
                            step="0.05"
                            value={config.giphyBgBrightness ?? 1}
                            onChange={(e) =>
                              updateConfig('giphyBgBrightness', Number(e.target.value))
                            }
                          />
                        </div>
                      </div>

                      <button
                        type="button"
                        className="mini-link-btn"
                        style={{ alignSelf: 'flex-start' }}
                        onClick={() => {
                          setConfig((prev) => ({
                            ...prev,
                            giphyBgScale: 1,
                            giphyBgX: 0,
                            giphyBgY: 0,
                            giphyBgBlur: 0,
                            giphyBgBrightness: 1,
                          }));
                        }}
                      >
                        重設背景取景與濾鏡
                      </button>
                    </>
                  )}

                  {config.giphyVideo && (
                    <button
                      type="button"
                      className="mini-link-btn"
                      style={{ alignSelf: 'flex-start', color: '#fca5a5' }}
                      onClick={() => {
                        setConfig((prev) => ({
                          ...prev,
                          giphyVideo: null,
                          backgroundId:
                            prev.backgroundId === 'giphy' ? 'bubbles' : prev.backgroundId,
                          footerLabel: prev.footerLabel === 'GIF · GIPHY' ? '' : prev.footerLabel,
                        }));
                      }}
                    >
                      移除目前選用的 GIF
                    </button>
                  )}
                </CollapsibleSection>

                {/* Credentials default collapsed at the bottom */}
                <CollapsibleSection
                  title="GIPHY API Key 設定"
                  summary={giphyKey.trim() ? '已設定' : '未設定'}
                  defaultOpen={false}
                >
                  <div className="field-row">
                    <span className="small-hint">僅儲存於本機瀏覽器</span>
                    <a
                      className="rcuv-link"
                      href="https://developers.giphy.com/"
                      target="_blank"
                      rel="noreferrer"
                    >
                      <span>申請 API Key</span>
                      <ExternalLink size={11} />
                    </a>
                  </div>
                  <input
                    type="password"
                    value={giphyKey}
                    onChange={(e) => handleGiphyKeyChange(e.target.value)}
                    placeholder="貼上你的 GIPHY API Key"
                  />
                </CollapsibleSection>
              </>
            )}

            {/* Tab 4: Backdrop & Typography */}
            {activeTab === 'style' && (
              <>
                <div className="field">
                  <span className="label">遮罩樣式（Backdrop）</span>
                  <div className="chip-grid cols-3">
                    {BACKDROP_OPTIONS.map((bd) => (
                      <button
                        key={bd.id}
                        type="button"
                        className={`chip center ${config.backdropStyle === bd.id ? 'active' : ''}`}
                        onClick={() => updateConfig('backdropStyle', bd.id)}
                      >
                        {bd.name}
                      </button>
                    ))}
                  </div>
                </div>

                {config.backdropStyle !== 'none' && (
                  <>
                    <div className="field">
                      <div className="field-row">
                        <span className="label">遮罩不透明度</span>
                        <span className="value-badge">
                          {Math.round(config.backdropOpacity * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min="0"
                        max="0.85"
                        step="0.02"
                        value={config.backdropOpacity}
                        onChange={(e) => updateConfig('backdropOpacity', Number(e.target.value))}
                      />
                    </div>
                    <div className="field">
                      <div className="field-row">
                        <span className="label">遮罩顏色</span>
                        <input
                          type="color"
                          value={config.backdropColor}
                          onChange={(e) => updateConfig('backdropColor', e.target.value)}
                          style={{ width: 64, height: 32 }}
                        />
                      </div>
                    </div>
                  </>
                )}

                <div className="field">
                  <span className="label">字體風格</span>
                  <div className="chip-grid">
                    <button
                      type="button"
                      className={`chip center ${config.fontStyle === 'sans' ? 'active' : ''}`}
                      onClick={() => updateConfig('fontStyle', 'sans')}
                    >
                      思源黑體（預設）
                    </button>
                    <button
                      type="button"
                      className={`chip center ${config.fontStyle === 'serif' ? 'active' : ''}`}
                      onClick={() => updateConfig('fontStyle', 'serif')}
                      style={{ fontFamily: '"Noto Serif TC", Georgia, serif' }}
                    >
                      思源宋體
                    </button>
                  </div>
                </div>

                <div className="field">
                  <span className="label">對齊方式</span>
                  <div className="chip-grid">
                    <button
                      type="button"
                      className={`chip center ${config.textAlign === 'center' ? 'active' : ''}`}
                      onClick={() => updateConfig('textAlign', 'center')}
                    >
                      置中對齊
                    </button>
                    <button
                      type="button"
                      className={`chip center ${config.textAlign === 'left' ? 'active' : ''}`}
                      onClick={() => updateConfig('textAlign', 'left')}
                    >
                      靠左對齊
                    </button>
                  </div>
                </div>

                <div className="field">
                  <div className="field-row">
                    <span className="label">經文字級</span>
                    <span className="value-badge">{config.fontSize} px</span>
                  </div>
                  <input
                    type="range"
                    min="28"
                    max="96"
                    step="2"
                    value={config.fontSize}
                    onChange={(e) => updateConfig('fontSize', Number(e.target.value))}
                  />
                </div>

                <div className="field">
                  <div className="field-row">
                    <span className="label">行距</span>
                    <span className="value-badge">{config.lineHeight.toFixed(2)}</span>
                  </div>
                  <input
                    type="range"
                    min="1.35"
                    max="2.1"
                    step="0.05"
                    value={config.lineHeight}
                    onChange={(e) => updateConfig('lineHeight', Number(e.target.value))}
                  />
                </div>

                <div className="field">
                  <div className="field-row">
                    <span className="label">垂直位置（可直接在預覽拖曳）</span>
                    <span className="value-badge">{Math.round(config.verticalPos * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min="0.28"
                    max="0.75"
                    step="0.01"
                    value={config.verticalPos}
                    onChange={(e) => updateConfig('verticalPos', Number(e.target.value))}
                  />
                </div>
              </>
            )}

            {/* Tab 4: Animation & History */}
            {activeTab === 'motion' && (
              <>
                <div className="field">
                  <div className="field-row">
                    <span className="label">影片長度（IG Story 上限 60 秒）</span>
                    <span className="value-badge">{config.duration} 秒</span>
                  </div>
                  <div className="chip-grid cols-4">
                    {([6, 8, 10, 15] as DurationSeconds[]).map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        className={`chip center ${config.duration === sec ? 'active' : ''}`}
                        onClick={() => {
                          updateConfig('duration', sec);
                          timeRef.current = 0;
                          setCurrentTime(0);
                        }}
                      >
                        {sec} 秒
                      </button>
                    ))}
                  </div>
                  <input
                    type="range"
                    min="2"
                    max="30"
                    step="0.5"
                    value={Math.min(30, config.duration)}
                    onChange={(e) => {
                      updateConfig('duration', Number(e.target.value));
                      timeRef.current = 0;
                      setCurrentTime(0);
                    }}
                  />
                  {mediaDuration !== null && (
                    <button
                      type="button"
                      className="btn"
                      style={{ height: 36, fontSize: 12 }}
                      onClick={() => {
                        const matched = Math.max(
                          2,
                          Math.min(60, Math.round(mediaDuration * 2) / 2)
                        );
                        updateConfig('duration', matched);
                        timeRef.current = 0;
                        setCurrentTime(0);
                        setNotice({ text: `已將輸出長度配合影片設為 ${matched} 秒` });
                      }}
                    >
                      配合目前 GIF／影片長度（{mediaDuration.toFixed(1)} 秒）
                    </button>
                  )}
                </div>

                <div className="field">
                  <span className="label">文字進場動畫</span>
                  <div className="chip-grid cols-3">
                    {(
                      [
                        { id: 'fade-up', name: '淡入上浮' },
                        { id: 'fade', name: '柔和淡入' },
                        { id: 'none', name: '靜態顯示' },
                      ] as Array<{ id: TextAnimation; name: string }>
                    ).map((a) => (
                      <button
                        key={a.id}
                        type="button"
                        className={`chip center ${config.textAnimation === a.id ? 'active' : ''}`}
                        onClick={() => {
                          updateConfig('textAnimation', a.id);
                          handleReplay();
                        }}
                      >
                        {a.name}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="field">
                  <div className="field-row">
                    <span className="label">匯出檔案</span>
                  </div>
                  <div className="export-bar" style={{ width: '100%' }}>
                    <button
                      type="button"
                      className="btn"
                      onClick={() => handleExportPng(false)}
                      disabled={isExporting}
                    >
                      <ImageIcon size={16} />
                      <span>匯出 PNG</span>
                    </button>
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => handleExportVideo(false)}
                      disabled={isExporting}
                    >
                      <Download size={16} />
                      <span>匯出 MP4</span>
                    </button>
                  </div>
                  <div className="export-bar" style={{ width: '100%', marginTop: 8 }}>
                    <button
                      type="button"
                      className="btn"
                      onClick={() => handleExportPng(true)}
                      disabled={isExporting}
                    >
                      <Share2 size={15} />
                      <span>分享 PNG</span>
                    </button>
                    <button
                      type="button"
                      className="btn"
                      onClick={() => handleExportVideo(true)}
                      disabled={isExporting}
                    >
                      <Share2 size={15} />
                      <span>分享 MP4</span>
                    </button>
                  </div>
                </div>

                <div className="field">
                  <div className="field-row">
                    <span className="label">本機經文紀錄（最多 20 筆）</span>
                    <button
                      type="button"
                      className="icon-btn"
                      style={{ height: 28, fontSize: 11 }}
                      onClick={handleSaveToHistory}
                    >
                      <Save size={12} />
                      <span>儲存目前</span>
                    </button>
                  </div>
                  {history.length === 0 ? (
                    <p className="small-hint">
                      尚未有紀錄。每天做好經文後可以按「儲存」，方便日後回顧。
                    </p>
                  ) : (
                    <div className="history-list">
                      {history.map((item) => (
                        <div key={item.id} className="history-item">
                          <div className="history-text" onClick={() => handleLoadHistory(item)}>
                            <div className="history-ref">{item.reference}</div>
                            <div className="history-snippet">{item.verseText}</div>
                            <div className="history-date">{item.createdAt}</div>
                          </div>
                          <button
                            type="button"
                            className="icon-btn"
                            style={{ height: 30, padding: '0 8px' }}
                            onClick={() => handleDeleteHistory(item.id)}
                            title="刪除此紀錄"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>

          <nav className="tabs">
            <button
              type="button"
              className={`tab-btn ${activeTab === 'verse' ? 'active' : ''}`}
              onClick={() => setActiveTab('verse')}
            >
              <BookOpen size={17} />
              <span>經文</span>
            </button>
            <button
              type="button"
              className={`tab-btn ${activeTab === 'bg' ? 'active' : ''}`}
              onClick={() => setActiveTab('bg')}
            >
              <Film size={17} />
              <span>背景</span>
            </button>
            <button
              type="button"
              className={`tab-btn ${activeTab === 'gif' ? 'active' : ''}`}
              onClick={() => setActiveTab('gif')}
            >
              <Sparkles size={17} />
              <span>GIF</span>
            </button>
            <button
              type="button"
              className={`tab-btn ${activeTab === 'style' ? 'active' : ''}`}
              onClick={() => setActiveTab('style')}
            >
              <Layers size={17} />
              <span>遮罩</span>
            </button>
            <button
              type="button"
              className={`tab-btn ${activeTab === 'motion' ? 'active' : ''}`}
              onClick={() => setActiveTab('motion')}
            >
              <History size={17} />
              <span>動畫</span>
            </button>
          </nav>
        </aside>
      </main>
    </div>
  );
}
