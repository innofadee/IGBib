import { ArrayBufferTarget, Muxer } from 'mp4-muxer';
import { STORY_HEIGHT, STORY_WIDTH, StoryConfig } from '../types';
import { renderStoryFrame } from './renderStory';

function buildFileName(config: StoryConfig, ext: string): string {
  const ref = config.reference.trim().replace(/[^\w\u4e00-\u9fa5:-]+/g, '_') || 'story';
  const date = (config.dateText || '').replace(/[^0-9]/g, '') || 'daily';
  return `IGBib_${date}_${ref}.${ext}`;
}

export function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function canShareFiles(file: File): boolean {
  return (
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    typeof navigator.canShare === 'function' &&
    navigator.canShare({ files: [file] })
  );
}

export async function shareBlobFile(
  blob: Blob,
  filename: string,
  title: string
): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const file = new File([blob], filename, { type: blob.type || 'application/octet-stream' });
  if (canShareFiles(file)) {
    try {
      await navigator.share({
        files: [file],
        title,
      });
      return 'shared';
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return 'cancelled';
      }
      // Fall back to download if native share fails for any other reason
    }
  }
  triggerDownload(blob, filename);
  return 'downloaded';
}

export async function exportStoryPng(
  config: StoryConfig,
  videoEl?: HTMLVideoElement | null,
  options?: { share?: boolean }
): Promise<{ filename: string; blob: Blob; outcome: 'shared' | 'downloaded' | 'cancelled' }> {
  const canvas = document.createElement('canvas');
  canvas.width = STORY_WIDTH;
  canvas.height = STORY_HEIGHT;
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) throw new Error('無法建立 Canvas 繪圖環境');

  if (typeof document.fonts?.ready !== 'undefined') {
    await document.fonts.ready;
  }

  // Render settled frame (t >= 2s so text animation is fully visible)
  renderStoryFrame(ctx, config, Math.max(2, config.duration * 0.4), {
    videoEl,
    includeSafeZone: false,
  });

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('PNG 產生失敗'))),
      'image/png',
      1
    );
  });

  const filename = buildFileName(config, 'png');
  if (options?.share) {
    const outcome = await shareBlobFile(blob, filename, config.reference || 'IGBib Story');
    return { filename, blob, outcome };
  }
  triggerDownload(blob, filename);
  return { filename, blob, outcome: 'downloaded' };
}

async function supportsWebCodecsH264(): Promise<string | null> {
  if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined') {
    return null;
  }
  const candidates = [
    'avc1.640028', // High Profile Level 4.0 (1080p)
    'avc1.4d0028', // Main Profile Level 4.0
    'avc1.420028', // Baseline Level 4.0
    'avc1.42E01F',
  ];
  for (const codec of candidates) {
    try {
      const support = await VideoEncoder.isConfigSupported({
        codec,
        width: STORY_WIDTH,
        height: STORY_HEIGHT,
        bitrate: 5_000_000,
        framerate: 30,
      });
      if (support.supported) return codec;
    } catch {
      // try next codec
    }
  }
  return null;
}

function waitForNextVideoFrame(video: HTMLVideoElement): Promise<void> {
  const rvfc = (
    video as HTMLVideoElement & {
      requestVideoFrameCallback?: (cb: () => void) => number;
      cancelVideoFrameCallback?: (id: number) => void;
    }
  ).requestVideoFrameCallback;
  if (typeof rvfc !== 'function') {
    return Promise.resolve();
  }
  return new Promise<void>((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      resolve();
    };
    const timer = window.setTimeout(finish, 120);
    rvfc.call(video, () => {
      window.clearTimeout(timer);
      finish();
    });
  });
}

async function seekVideoTo(video: HTMLVideoElement, timeSec: number): Promise<void> {
  const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 10;
  // Use epsilon slightly inside duration so modulo doesn't jump past the last decodable frame
  const safeDuration = Math.max(0.1, duration - 0.02);
  const target = timeSec % safeDuration;
  if (Math.abs(video.currentTime - target) < 0.008 && !video.seeking) return;
  await new Promise<void>((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      video.removeEventListener('seeked', finish);
      resolve();
    };
    video.addEventListener('seeked', finish, { once: true });
    // Give Android decoders enough time to decode the target keyframe/frame
    window.setTimeout(finish, 800);
    video.currentTime = target;
  });
  await waitForNextVideoFrame(video);
}

export interface ExportVideoResult {
  filename: string;
  blob: Blob;
  ext: 'mp4' | 'webm';
  method: 'webcodecs' | 'mediarecorder';
  outcome: 'shared' | 'downloaded' | 'cancelled';
}

export async function exportStoryVideo(
  config: StoryConfig,
  videoEl: HTMLVideoElement | null,
  onProgress: (ratio: number, status: string) => void,
  options?: { share?: boolean }
): Promise<ExportVideoResult> {
  if (typeof document.fonts?.ready !== 'undefined') {
    await document.fonts.ready;
  }

  const fps = 30;
  const totalFrames = Math.round(config.duration * fps);
  const useVideo =
    (config.backgroundId === 'pexels' ||
      config.backgroundId === 'giphy' ||
      (Boolean(config.giphyVideo) && config.giphyDisplayMode === 'sticker')) &&
    videoEl &&
    videoEl.readyState >= 2;

  const canvas = document.createElement('canvas');
  canvas.width = STORY_WIDTH;
  canvas.height = STORY_HEIGHT;
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) throw new Error('無法建立 Canvas 繪圖環境');

  // Preferred path: WebCodecs + mp4-muxer => true H.264 MP4
  const h264Codec = await supportsWebCodecsH264();
  if (h264Codec) {
    onProgress(0.02, '正在初始化 MP4 編碼器…');
    const target = new ArrayBufferTarget();
    const muxer = new Muxer({
      target,
      video: {
        codec: 'avc',
        width: STORY_WIDTH,
        height: STORY_HEIGHT,
      },
      fastStart: 'in-memory',
    });

    let encodeError: Error | null = null;
    const encoder = new VideoEncoder({
      output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
      error: (err) => {
        encodeError = err instanceof Error ? err : new Error(String(err));
      },
    });

    encoder.configure({
      codec: h264Codec,
      width: STORY_WIDTH,
      height: STORY_HEIGHT,
      bitrate: 6_000_000,
      bitrateMode: 'variable',
      framerate: fps,
      latencyMode: 'quality',
    });

    const wasPlaying = useVideo && !videoEl.paused;
    if (useVideo) videoEl.pause();

    const videoPlaybackRate =
      config.backgroundId === 'giphy' ||
      (Boolean(config.giphyVideo) && config.giphyDisplayMode === 'sticker')
        ? Math.max(0.4, Math.min(2.5, config.giphyPlaybackSpeed || 1))
        : 1;

    try {
      for (let i = 0; i < totalFrames; i++) {
        if (encodeError) throw encodeError;
        // Backpressure so the encoder queue does not overflow or drop frames on mobile
        while (encoder.encodeQueueSize > 6) {
          await new Promise((r) => window.setTimeout(r, 8));
          if (encodeError) throw encodeError;
        }
        const t = i / fps;
        if (useVideo) {
          await seekVideoTo(videoEl, t * videoPlaybackRate);
        }
        renderStoryFrame(ctx, config, t, {
          videoEl: useVideo ? videoEl : null,
          includeSafeZone: false,
        });

        const timestamp = Math.round((i * 1_000_000) / fps);
        const nextTimestamp = Math.round(((i + 1) * 1_000_000) / fps);
        const frame = new VideoFrame(canvas, {
          timestamp,
          duration: nextTimestamp - timestamp,
        });
        encoder.encode(frame, { keyFrame: i % fps === 0 });
        frame.close();

        if (i % 6 === 0 || i === totalFrames - 1) {
          onProgress((i + 1) / totalFrames, `正在合成 MP4（${i + 1} / ${totalFrames} 幀）`);
          await new Promise((r) => window.setTimeout(r, 0));
        }
      }

      onProgress(0.98, '正在封裝 MP4 檔案…');
      await encoder.flush();
      if (encodeError) throw encodeError;
      muxer.finalize();
      encoder.close();

      const blob = new Blob([target.buffer], { type: 'video/mp4' });
      const filename = buildFileName(config, 'mp4');
      if (options?.share) {
        const outcome = await shareBlobFile(blob, filename, config.reference || 'IGBib Story');
        return { filename, blob, ext: 'mp4', method: 'webcodecs', outcome };
      }
      triggerDownload(blob, filename);
      return { filename, blob, ext: 'mp4', method: 'webcodecs', outcome: 'downloaded' };
    } finally {
      if (useVideo && wasPlaying) {
        videoEl.play().catch(() => {});
      }
    }
  }

  // Fallback path: MediaRecorder (real-time capture)
  if (typeof MediaRecorder === 'undefined' || typeof canvas.captureStream !== 'function') {
    throw new Error('此瀏覽器不支援影片匯出，請改用最新版的 Chrome 或 Edge');
  }

  const mimeCandidates = [
    'video/mp4;codecs=avc1',
    'video/mp4',
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm',
  ];
  const selectedMime = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) ?? '';
  const isMp4 = selectedMime.includes('mp4');
  const ext: 'mp4' | 'webm' = isMp4 ? 'mp4' : 'webm';

  const stream = canvas.captureStream(fps);
  const recorder = new MediaRecorder(stream, {
    ...(selectedMime ? { mimeType: selectedMime } : {}),
    videoBitsPerSecond: 4_500_000,
  });

  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };

  if (useVideo) {
    videoEl.currentTime = 0;
    await videoEl.play().catch(() => {});
  }

  const stopped = new Promise<Blob>((resolve) => {
    recorder.onstop = () => {
      resolve(new Blob(chunks, { type: selectedMime || (isMp4 ? 'video/mp4' : 'video/webm') }));
    };
  });

  recorder.start(250);
  const start = performance.now();
  const durationMs = config.duration * 1000;

  await new Promise<void>((resolve) => {
    const tick = () => {
      const elapsed = performance.now() - start;
      const t = Math.min(config.duration, elapsed / 1000);
      renderStoryFrame(ctx, config, t, {
        videoEl: useVideo ? videoEl : null,
        includeSafeZone: false,
      });
      onProgress(
        Math.min(0.99, elapsed / durationMs),
        `正在錄製 ${ext.toUpperCase()}（${t.toFixed(1)}s / ${config.duration}s）`
      );
      if (elapsed >= durationMs) {
        resolve();
        return;
      }
      requestAnimationFrame(tick);
    };
    tick();
  });

  recorder.stop();
  const blob = await stopped;
  stream.getTracks().forEach((track) => track.stop());

  const filename = buildFileName(config, ext);
  if (options?.share) {
    const outcome = await shareBlobFile(blob, filename, config.reference || 'IGBib Story');
    return { filename, blob, ext, method: 'mediarecorder', outcome };
  }
  triggerDownload(blob, filename);
  return { filename, blob, ext, method: 'mediarecorder', outcome: 'downloaded' };
}
