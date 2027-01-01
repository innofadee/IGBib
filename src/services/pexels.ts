import { PexelsVideoSelection } from '../types';

const API_KEY_STORAGE = 'igbib_pexels_api_key';

export function getSavedPexelsApiKey(): string {
  try {
    return localStorage.getItem(API_KEY_STORAGE) ?? '';
  } catch {
    return '';
  }
}

export function savePexelsApiKey(key: string): void {
  try {
    const trimmed = key.trim();
    if (trimmed) {
      localStorage.setItem(API_KEY_STORAGE, trimmed);
    } else {
      localStorage.removeItem(API_KEY_STORAGE);
    }
  } catch {
    // ignore storage errors
  }
}

interface PexelsApiVideoFile {
  id: number;
  quality: string;
  file_type: string;
  width: number;
  height: number;
  link: string;
}

interface PexelsApiVideo {
  id: number;
  width: number;
  height: number;
  duration: number;
  image: string;
  user: {
    name: string;
    url: string;
  };
  video_files: PexelsApiVideoFile[];
}

function pickBestMp4(files: PexelsApiVideoFile[]): PexelsApiVideoFile | null {
  const mp4s = files.filter((f) => f.file_type === 'video/mp4' && f.link);
  if (mp4s.length === 0) return null;
  // Prefer portrait videos near 1080x1920 or 720x1280 for fast loading & crisp Story quality
  const scored = [...mp4s].sort((a, b) => {
    const target = 1080;
    const scoreA = Math.abs(Math.min(a.width, a.height) - target) + (a.height > a.width ? 0 : 1200);
    const scoreB = Math.abs(Math.min(b.width, b.height) - target) + (b.height > b.width ? 0 : 1200);
    return scoreA - scoreB;
  });
  return scored[0];
}

export async function searchPexelsPortraitVideos(
  query: string,
  apiKey: string
): Promise<PexelsVideoSelection[]> {
  const cleanKey = apiKey.trim();
  if (!cleanKey) {
    throw new Error('請先輸入你的 Pexels API Key');
  }
  const cleanQuery = query.trim() || 'sunrise';
  const url = `https://api.pexels.com/videos/search?query=${encodeURIComponent(
    cleanQuery
  )}&orientation=portrait&size=medium&per_page=12`;

  const res = await fetch(url, {
    headers: {
      Authorization: cleanKey,
    },
  });

  if (res.status === 401) {
    throw new Error('API Key 無效，請確認是否複製完整');
  }
  if (res.status === 429) {
    throw new Error('已達 Pexels 每小時查詢上限，請稍後再試');
  }
  if (!res.ok) {
    throw new Error(`Pexels 搜尋失敗（HTTP ${res.status}）`);
  }

  const data = (await res.json()) as { videos?: PexelsApiVideo[] };
  const videos = data.videos ?? [];

  const results: PexelsVideoSelection[] = [];
  for (const v of videos) {
    const best = pickBestMp4(v.video_files);
    if (!best) continue;
    results.push({
      id: v.id,
      url: best.link,
      thumbnail: v.image,
      author: v.user?.name ?? 'Pexels Creator',
      authorUrl: v.user?.url ?? 'https://www.pexels.com',
      width: best.width,
      height: best.height,
      duration: v.duration,
    });
  }
  return results;
}
