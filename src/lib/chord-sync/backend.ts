import type { SyncBeat, SyncChord } from './types';
import { normalizeChordLabel } from './chords';

type BeatBackendResponse = {
  success?: boolean;
  beats?: number[];
  downbeats?: number[];
  bpm?: number;
  duration?: number;
  error?: string;
};

type ChordBackendResponse = {
  success?: boolean;
  chords?: Array<{
    start?: number;
    end?: number;
    start_time?: number;
    end_time?: number;
    chord?: string;
    label?: string;
  }>;
  error?: string;
};

export async function analyzeWithPythonBackend(audioPath: string) {
  const backendUrl = process.env.PYTHON_API_URL ?? 'http://127.0.0.1:5001';
  const [beatResult, chordResult] = await Promise.allSettled([
    detectBeats(backendUrl, audioPath),
    recognizeChords(backendUrl, audioPath),
  ]);

  return {
    beats: beatResult.status === 'fulfilled' ? beatResult.value : null,
    chords: chordResult.status === 'fulfilled' ? chordResult.value : null,
  };
}

async function detectBeats(backendUrl: string, audioPath: string) {
  const form = new FormData();
  form.set('audio_path', audioPath);
  form.set('detector', 'madmom');
  form.set('force', 'true');

  const response = await fetch(`${backendUrl}/api/detect-beats`, {
    method: 'POST',
    body: form,
    signal: AbortSignal.timeout(8 * 60_000),
  });
  if (!response.ok) throw new Error(`Beat backend failed: ${response.status}`);
  const payload = await response.json() as BeatBackendResponse;
  if (!payload.success) throw new Error(payload.error ?? 'Beat backend failed');

  const downbeats = new Set((payload.downbeats ?? []).map((value) => roundTime(value)));
  const beats: SyncBeat[] = (payload.beats ?? []).map((time) => ({
    time: Number(time),
    downbeat: downbeats.has(roundTime(time)),
  }));

  return {
    beats,
    bpm: Number(payload.bpm ?? 0),
    duration: Number(payload.duration ?? 0),
  };
}

async function recognizeChords(backendUrl: string, audioPath: string) {
  const form = new FormData();
  form.set('audio_path', audioPath);
  form.set('detector', 'chord-cnn-lstm');
  form.set('chord_dict', 'full');
  form.set('use_spleeter', 'false');
  form.set('force', 'true');

  const response = await fetch(`${backendUrl}/api/recognize-chords`, {
    method: 'POST',
    body: form,
    signal: AbortSignal.timeout(12 * 60_000),
  });
  if (!response.ok) throw new Error(`Chord backend failed: ${response.status}`);
  const payload = await response.json() as ChordBackendResponse;
  if (!payload.success) throw new Error(payload.error ?? 'Chord backend failed');

  return (payload.chords ?? [])
    .map((chord) => ({
      start: Number(chord.start ?? chord.start_time ?? 0),
      end: Number(chord.end ?? chord.end_time ?? 0),
      label: normalizeChordLabel(String(chord.chord ?? chord.label ?? 'N.C.')),
      shape: '',
    }))
    .filter((chord) => chord.end > chord.start);
}

function roundTime(value: number) {
  return Math.round(Number(value) * 1000) / 1000;
}

export function buildFallbackBeats(duration: number): { beats: SyncBeat[]; bpm: number } {
  const bpm = 96;
  const interval = 60 / bpm;
  const totalDuration = Math.max(duration || 150, 60);
  const beats: SyncBeat[] = [];
  for (let time = 0, index = 0; time <= totalDuration; time += interval, index += 1) {
    beats.push({
      time: Number(time.toFixed(3)),
      downbeat: index % 4 === 0,
    });
  }
  return { beats, bpm };
}

export function buildFallbackChords(duration: number): SyncChord[] {
  const totalDuration = Math.max(duration || 150, 60);
  const progression = ['C', 'G', 'Am', 'F'];
  const barLength = 4;
  const chords: SyncChord[] = [];
  for (let start = 0, index = 0; start < totalDuration; start += barLength, index += 1) {
    chords.push({
      start,
      end: Math.min(totalDuration, start + barLength),
      label: progression[index % progression.length],
      shape: progression[index % progression.length],
    });
  }
  return chords;
}
