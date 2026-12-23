export interface GiphyItem {
  id: string;
  title: string;
  previewUrl: string;
  url: string;
}

export function getEnvGiphyKey(): string {
  return (import.meta.env.VITE_GIPHY_KEY as string | undefined) ?? '';
}

/**
 * Optional GIPHY search. Never used inside the private 18+ section.
 * Only sends the search query + public client key when the user explicitly searches.
 */
export async function searchGiphy(apiKey: string, query: string): Promise<GiphyItem[]> {
  const key = apiKey.trim();
  if (!key) return [];
  const q = encodeURIComponent(query.trim() || 'love');
  const url = `https://api.giphy.com/v1/gifs/search?api_key=${encodeURIComponent(key)}&q=${q}&limit=12&rating=pg-13`;
  const res = await fetch(url);
  if (!res.ok) throw new Error('GIPHY request failed');
  const json = (await res.json()) as {
    data?: Array<{
      id: string;
      title?: string;
      images?: {
        fixed_height_small?: { url?: string };
        fixed_height?: { url?: string };
      };
    }>;
  };
  return (json.data ?? [])
    .map((d) => ({
      id: d.id,
      title: d.title || 'GIF',
      previewUrl: d.images?.fixed_height_small?.url || d.images?.fixed_height?.url || '',
      url: d.images?.fixed_height?.url || d.images?.fixed_height_small?.url || ''
    }))
    .filter((item) => item.url);
}
