import type { SyncLyric } from './types';

type LrcLibItem = {
  id: number;
  trackName: string;
  artistName: string;
  albumName?: string;
  duration?: number;
  syncedLyrics?: string | null;
  plainLyrics?: string | null;
};

export async function fetchLrcLibLyrics({
  artist,
  duration,
  title,
}: {
  artist: string | null;
  duration: number;
  title: string;
}): Promise<SyncLyric[]> {
  const query = new URLSearchParams();
  query.set('track_name', cleanTrackTitle(title));
  if (artist) query.set('artist_name', cleanArtist(artist));
  if (duration > 0) query.set('duration', String(Math.round(duration)));

  const response = await fetch(`https://lrclib.net/api/search?${query.toString()}`, {
    headers: { 'User-Agent': 'chord-sync-player/1.0 (personal local use)' },
    cache: 'no-store',
  });

  if (!response.ok) return [];
  const items = (await response.json()) as LrcLibItem[];
  const best = pickBestLrcLibItem(items, title, artist, duration);
  if (!best?.syncedLyrics) return [];
  return parseSyncedLyrics(best.syncedLyrics);
}

function pickBestLrcLibItem(
  items: LrcLibItem[],
  title: string,
  artist: string | null,
  duration: number,
) {
  const normalizedTitle = normalizeText(cleanTrackTitle(title));
  const normalizedArtist = normalizeText(artist ?? '');

  return items
    .filter((item) => item.syncedLyrics)
    .map((item) => {
      const titleScore = normalizeText(item.trackName).includes(normalizedTitle)
        || normalizedTitle.includes(normalizeText(item.trackName))
        ? 4
        : 0;
      const artistScore = normalizedArtist
        && (normalizeText(item.artistName).includes(normalizedArtist)
          || normalizedArtist.includes(normalizeText(item.artistName)))
        ? 3
        : 0;
      const durationScore = duration > 0 && item.duration
        ? Math.max(0, 3 - Math.abs(duration - item.duration) / 10)
        : 0;
      return { item, score: titleScore + artistScore + durationScore };
    })
    .sort((a, b) => b.score - a.score)[0]?.item;
}

function parseSyncedLyrics(lrc: string): SyncLyric[] {
  const rows = lrc
    .split(/\r?\n/)
    .map((line) => {
      const match = line.match(/^\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?]\s*(.*)$/);
      if (!match) return null;
      const minutes = Number(match[1]);
      const seconds = Number(match[2]);
      const millis = Number((match[3] ?? '0').padEnd(3, '0'));
      const text = match[4].trim();
      return {
        start: minutes * 60 + seconds + millis / 1000,
        text,
      };
    })
    .filter((row): row is { start: number; text: string } => Boolean(row && row.text));

  return rows.map((row, index) => ({
    start: row.start,
    end: rows[index + 1]?.start ?? row.start + 4,
    text: row.text,
    source: 'lrclib',
    uncertain: false,
  }));
}

function cleanTrackTitle(title: string) {
  return title
    .replace(/\s*\[[^\]]*]/g, '')
    .replace(/\s*\([^)]*(official|mv|music video|lyrics?|audio|live)[^)]*\)/gi, '')
    .replace(/\s*-\s*(official|mv|music video|lyrics?|audio|live).*$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function cleanArtist(artist: string) {
  return artist
    .replace(/\s*-\s*topic$/i, '')
    .replace(/\s+official$/i, '')
    .trim();
}

function normalizeText(value: string) {
  return value.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
}
