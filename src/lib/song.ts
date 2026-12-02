/** Turns a YouTube / YouTube Music / Spotify link into something we can embed or open. */
export type SongLink = {
  kind: 'youtube' | 'spotify';
  /** URL for an <iframe> player (web). */
  embedUrl: string;
  /** URL to open in the app / browser. */
  openUrl: string;
  /** Player height for the embed at full width (YouTube is 16:9, so it's computed from width). */
  spotifyHeight?: number;
};

export function parseSongUrl(raw?: string): SongLink | null {
  if (!raw) return null;
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return null;
  }
  const host = url.hostname.replace(/^www\.|^m\./, '');

  // YouTube: youtu.be/ID, youtube.com/watch?v=ID, /shorts/ID, /embed/ID, music.youtube.com/watch?v=ID
  let yt: string | null = null;
  if (host === 'youtu.be') yt = url.pathname.slice(1).split('/')[0];
  else if (host === 'youtube.com' || host === 'music.youtube.com') {
    yt = url.searchParams.get('v') ?? url.pathname.match(/^\/(?:shorts|embed|live)\/([\w-]{6,})/)?.[1] ?? null;
  }
  if (yt && /^[\w-]{6,}$/.test(yt)) {
    const start = url.searchParams.get('t')?.replace(/s$/, '');
    const startParam = start && /^\d+$/.test(start) ? `?start=${start}` : '';
    return {
      kind: 'youtube',
      embedUrl: `https://www.youtube-nocookie.com/embed/${yt}${startParam}`,
      openUrl: `https://www.youtube.com/watch?v=${yt}`,
    };
  }

  // Spotify: open.spotify.com/(intl-xx/)track|album|playlist|episode/ID
  if (host === 'open.spotify.com') {
    const m = url.pathname.match(/^\/(?:intl-[a-z]+\/)?(track|album|playlist|episode)\/([A-Za-z0-9]+)/);
    if (m) {
      return {
        kind: 'spotify',
        embedUrl: `https://open.spotify.com/embed/${m[1]}/${m[2]}`,
        openUrl: `https://open.spotify.com/${m[1]}/${m[2]}`,
        spotifyHeight: m[1] === 'track' || m[1] === 'episode' ? 152 : 352,
      };
    }
  }
  return null;
}

export function youtubeSearchUrl(query: string) {
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`;
}
