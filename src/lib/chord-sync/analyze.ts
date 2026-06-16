import { analyzeWithPythonBackend, buildFallbackBeats, buildFallbackChords } from './backend';
import { optimizeCapo } from './capo';
import { inferKey } from './chords';
import { getCacheKey, readCachedAnalysis, writeCachedAnalysis } from './cache';
import { fetchLrcLibLyrics } from './lyrics';
import type { AnalysisJson, SyncChord, SyncSection } from './types';
import { ensureAudioFile, extractVideoId, getYouTubeMetadata } from './youtube';

export async function analyzeYouTubeUrl(input: string, force = false): Promise<AnalysisJson> {
  const videoId = extractVideoId(input);
  if (!videoId) {
    throw new Error('YouTube URLまたは11文字のvideoIdを入力してください。');
  }

  const cacheKey = getCacheKey(videoId);
  if (!force) {
    const cached = readCachedAnalysis(cacheKey);
    if (cached) return cached;
  }

  const warnings: string[] = [];
  const metadata = await getYouTubeMetadata(videoId);
  let audioPath: string | null = null;
  let beatSource: AnalysisJson['sources']['beats'] = 'fallback';
  let chordSource: AnalysisJson['sources']['chords'] = 'fallback';

  try {
    audioPath = await ensureAudioFile(videoId);
  } catch (error) {
    warnings.push(`yt-dlp音源取得に失敗しました: ${error instanceof Error ? error.message : String(error)}`);
  }

  let beatsResult: Awaited<ReturnType<typeof analyzeWithPythonBackend>>['beats'] = null;
  let backendChords: SyncChord[] | null = null;

  if (audioPath) {
    try {
      const backend = await analyzeWithPythonBackend(audioPath);
      beatsResult = backend.beats;
      backendChords = backend.chords;
    } catch (error) {
      warnings.push(`Python backend解析に失敗しました: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  const fallbackBeats = buildFallbackBeats(metadata.duration);
  const beats = beatsResult?.beats?.length ? beatsResult.beats : fallbackBeats.beats;
  const bpm = beatsResult?.bpm && beatsResult.bpm > 0 ? beatsResult.bpm : fallbackBeats.bpm;
  if (beatsResult?.beats?.length) beatSource = 'madmom';
  else warnings.push('ビートはbackend未取得のため推定グリッドです。');

  let chords = backendChords?.length ? backendChords : buildFallbackChords(metadata.duration);
  if (backendChords?.length) chordSource = 'chord-cnn-lstm';
  else warnings.push('コードはbackend未取得のため推定デモ進行です。');

  const key = inferKey(chords.map((chord) => chord.label));
  const capo = optimizeCapo(chords.map((chord) => chord.label));
  chords = chords.map((chord) => ({
    ...chord,
    shape: capo.per_chord_shape[chord.label] ?? chord.label,
  }));

  const lyrics = await fetchLrcLibLyrics({
    title: metadata.title,
    artist: metadata.artist,
    duration: metadata.duration,
  }).catch((error) => {
    warnings.push(`LRClib歌詞取得に失敗しました: ${error instanceof Error ? error.message : String(error)}`);
    return [];
  });

  if (lyrics.length === 0) {
    warnings.push('同期歌詞は未取得です。LRClibに無い曲はWhisperフォールバック実装後に補完します。');
  }

  const sections = buildSections(metadata.duration || estimateDuration(chords, beats));
  const analysis: AnalysisJson = {
    videoId,
    title: metadata.title,
    artist: metadata.artist,
    duration: metadata.duration || estimateDuration(chords, beats),
    bpm,
    key,
    capo,
    beats,
    chords,
    lyrics,
    sections,
    warnings,
    sources: {
      audio: audioPath ? 'yt-dlp' : 'none',
      beats: beatSource,
      chords: chordSource,
      lyrics: lyrics.length > 0 ? 'lrclib' : 'none',
      llm: 'none',
    },
    cachedAt: new Date().toISOString(),
  };

  writeCachedAnalysis(cacheKey, analysis);
  return analysis;
}

function estimateDuration(chords: SyncChord[], beats: Array<{ time: number }>) {
  return Math.max(
    60,
    chords.at(-1)?.end ?? 0,
    beats.at(-1)?.time ?? 0,
  );
}

function buildSections(duration: number): SyncSection[] {
  const total = Math.max(duration, 60);
  const introEnd = Math.min(16, total);
  const verseEnd = Math.min(total, Math.max(introEnd + 32, total * 0.45));
  const chorusEnd = Math.min(total, Math.max(verseEnd + 32, total * 0.75));

  return [
    { start: 0, end: introEnd, name: 'intro' },
    { start: introEnd, end: verseEnd, name: 'verse' },
    { start: verseEnd, end: chorusEnd, name: 'chorus' },
    { start: chorusEnd, end: total, name: 'outro' },
  ].filter((section) => section.end > section.start);
}
