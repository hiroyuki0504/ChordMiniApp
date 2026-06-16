import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { extractVideoId, videoUrl } from './video-id';

const execFileAsync = promisify(execFile);
const TEMP_DIR = path.join(process.cwd(), 'temp');

export type YouTubeMetadata = {
  videoId: string;
  title: string;
  artist: string | null;
  duration: number;
  webpageUrl: string;
};

export { extractVideoId, videoUrl };

export async function getYouTubeMetadata(videoId: string): Promise<YouTubeMetadata> {
  const url = videoUrl(videoId);
  try {
    const { stdout } = await execFileAsync('yt-dlp', ['--dump-json', '--skip-download', '--no-playlist', url], {
      maxBuffer: 1024 * 1024 * 8,
      timeout: 45_000,
    });
    const info = JSON.parse(stdout) as Record<string, unknown>;
    const title = stringOr(info.title, `YouTube ${videoId}`) ?? `YouTube ${videoId}`;
    const artist = stringOr(info.artist, null) ?? stringOr(info.uploader, null);
    const duration = numberOr(info.duration, 0);

    return {
      videoId,
      title,
      artist,
      duration,
      webpageUrl: stringOr(info.webpage_url, url) ?? url,
    };
  } catch {
    return getOEmbedMetadata(videoId);
  }
}

export async function ensureAudioFile(videoId: string) {
  fs.mkdirSync(TEMP_DIR, { recursive: true });
  const existing = findExistingAudio(videoId);
  if (existing) return existing;

  const outputTemplate = path.join(TEMP_DIR, `audio_${videoId}.%(ext)s`);
  await execFileAsync(
    'yt-dlp',
    [
      '--no-playlist',
      '-f',
      'bestaudio/best',
      '-x',
      '--audio-format',
      'mp3',
      '--audio-quality',
      '0',
      '-o',
      outputTemplate,
      videoUrl(videoId),
    ],
    { maxBuffer: 1024 * 1024 * 16, timeout: 8 * 60_000 },
  );

  const created = findExistingAudio(videoId);
  if (!created) {
    throw new Error('yt-dlp completed but no cached audio file was found.');
  }
  return created;
}

function findExistingAudio(videoId: string) {
  if (!fs.existsSync(TEMP_DIR)) return null;
  const candidates = fs
    .readdirSync(TEMP_DIR)
    .filter((name) => name.startsWith(`audio_${videoId}.`))
    .map((name) => path.join(TEMP_DIR, name));
  return candidates[0] ?? null;
}

async function getOEmbedMetadata(videoId: string): Promise<YouTubeMetadata> {
  const url = videoUrl(videoId);
  try {
    const response = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(url)}`, {
      cache: 'no-store',
    });
    if (!response.ok) throw new Error(`oEmbed failed: ${response.status}`);
    const data = await response.json() as Record<string, unknown>;
    return {
      videoId,
      title: stringOr(data.title, `YouTube ${videoId}`) ?? `YouTube ${videoId}`,
      artist: stringOr(data.author_name, null),
      duration: 0,
      webpageUrl: url,
    };
  } catch {
    return {
      videoId,
      title: `YouTube ${videoId}`,
      artist: null,
      duration: 0,
      webpageUrl: url,
    };
  }
}

function stringOr(value: unknown, fallback: string | null) {
  return typeof value === 'string' && value.trim() ? value.trim() : fallback;
}

function numberOr(value: unknown, fallback: number) {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}
