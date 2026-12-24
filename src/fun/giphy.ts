export interface GiphyItem {
  id: string;
  title: string;
  previewUrl: string;
  url: string;
}

export type GiphyKind = 'gifs' | 'stickers';

export function getEnvGiphyKey(): string {
  return (import.meta.env.VITE_GIPHY_KEY as string | undefined) ?? '';
}

function mapGiphyResponse(json: {
  data?: Array<{
    id: string;
    title?: string;
    images?: {
      fixed_height_small?: { url?: string };
      fixed_height?: { url?: string };
    };
  }>;
}): GiphyItem[] {
  return (json.data ?? [])
    .map((d) => ({
      id: d.id,
      title: d.title || 'GIF',
      previewUrl: d.images?.fixed_height_small?.url || d.images?.fixed_height?.url || '',
      url: d.images?.fixed_height?.url || d.images?.fixed_height_small?.url || ''
    }))
    .filter((item) => item.url);
}

/**
 * Optional GIPHY search (GIFs or Stickers). Never used inside the private 18+ section.
 * Per GIPHY terms: no caching/storing media assets; display "Powered by GIPHY" attribution.
 */
export async function searchGiphy(
  apiKey: string,
  query: string,
  kind: GiphyKind = 'gifs'
): Promise<GiphyItem[]> {
  const key = apiKey.trim();
  if (!key) return [];
  const q = encodeURIComponent(query.trim() || 'love');
  const url = `https://api.giphy.com/v1/${kind}/search?api_key=${encodeURIComponent(key)}&q=${q}&limit=18&rating=pg-13`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(res.status === 429 ? 'GIPHY hourly limit reached (100/hr).' : 'GIPHY request failed');
  return mapGiphyResponse(await res.json());
}

export async function trendingGiphy(
  apiKey: string,
  kind: GiphyKind = 'gifs'
): Promise<GiphyItem[]> {
  const key = apiKey.trim();
  if (!key) return [];
  const url = `https://api.giphy.com/v1/${kind}/trending?api_key=${encodeURIComponent(key)}&limit=18&rating=pg-13`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(res.status === 429 ? 'GIPHY hourly limit reached (100/hr).' : 'GIPHY request failed');
  return mapGiphyResponse(await res.json());
}
