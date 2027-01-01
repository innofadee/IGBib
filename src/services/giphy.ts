import { GiphySelection } from '../types';

const GIPHY_KEY_STORAGE = 'igbib_giphy_api_key';

export function getSavedGiphyApiKey(): string {
  try {
    return localStorage.getItem(GIPHY_KEY_STORAGE) ?? '';
  } catch {
    return '';
  }
}

export function saveGiphyApiKey(key: string): void {
  try {
    const trimmed = key.trim();
    if (trimmed) {
      localStorage.setItem(GIPHY_KEY_STORAGE, trimmed);
    } else {
      localStorage.removeItem(GIPHY_KEY_STORAGE);
    }
  } catch {
    // ignore storage errors
  }
}

interface GiphyRendition {
  url?: string;
  mp4?: string;
  width?: string;
  height?: string;
}

interface GiphyApiItem {
  id: string;
  title?: string;
  url?: string;
  images?: {
    original?: GiphyRendition;
    fixed_height?: GiphyRendition;
    fixed_width_small?: GiphyRendition;
    fixed_width_small_still?: GiphyRendition;
    fixed_height_still?: GiphyRendition;
    downsized_still?: GiphyRendition;
  };
}

export async function searchGiphyVideos(
  query: string,
  apiKey: string,
  endpoint: 'gifs' | 'stickers' = 'gifs'
): Promise<GiphySelection[]> {
  const cleanKey = apiKey.trim();
  if (!cleanKey) {
    throw new Error('請先輸入你的 GIPHY API Key');
  }
  const cleanQuery = query.trim();
  const baseUrl = cleanQuery
    ? `https://api.giphy.com/v1/${endpoint}/search?api_key=${encodeURIComponent(
        cleanKey
      )}&q=${encodeURIComponent(cleanQuery)}&limit=12&rating=g`
    : `https://api.giphy.com/v1/${endpoint}/trending?api_key=${encodeURIComponent(
        cleanKey
      )}&limit=12&rating=g`;

  const res = await fetch(baseUrl);
  if (res.status === 401 || res.status === 403) {
    throw new Error('GIPHY API Key 無效或未啟用，請確認是否複製完整');
  }
  if (res.status === 429) {
    throw new Error('已達 GIPHY API 查詢上限，請稍後再試');
  }
  if (!res.ok) {
    throw new Error(`GIPHY 搜尋失敗（HTTP ${res.status}）`);
  }

  const data = (await res.json()) as { data?: GiphyApiItem[] };
  const items = data.data ?? [];

  const results: GiphySelection[] = [];
  for (const item of items) {
    const mp4Url = item.images?.original?.mp4 || item.images?.fixed_height?.mp4;
    // Use animated preview in the picker grid so user can see GIF motion before selecting
    const thumbnail =
      item.images?.fixed_width_small?.url ||
      item.images?.fixed_height?.url ||
      item.images?.fixed_height_still?.url ||
      item.images?.downsized_still?.url ||
      '';
    if (!mp4Url || !thumbnail) continue;
    results.push({
      id: item.id,
      title: item.title || 'GIF',
      mp4Url,
      thumbnail,
      sourceUrl: item.url || 'https://giphy.com',
    });
  }
  return results;
}
