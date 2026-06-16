export type LyricSource = 'lrclib' | 'whisper';

export type SyncBeat = {
  time: number;
  downbeat: boolean;
};

export type SyncChord = {
  start: number;
  end: number;
  label: string;
  shape: string;
};

export type SyncLyric = {
  start: number;
  end: number;
  text: string;
  source: LyricSource;
  uncertain: boolean;
};

export type SyncSection = {
  start: number;
  end: number;
  name: string;
};

export type CapoResult = {
  recommended_capo: number;
  per_chord_shape: Record<string, string>;
  scores: Array<{ capo: number; score: number }>;
};

export type AnalysisJson = {
  videoId: string;
  title: string;
  artist: string | null;
  duration: number;
  bpm: number;
  key: string;
  capo: CapoResult;
  beats: SyncBeat[];
  chords: SyncChord[];
  lyrics: SyncLyric[];
  sections: SyncSection[];
  warnings: string[];
  sources: {
    audio: 'yt-dlp' | 'none';
    beats: 'madmom' | 'fallback';
    chords: 'chord-cnn-lstm' | 'fallback';
    lyrics: 'lrclib' | 'none';
    llm: 'ollama' | 'none';
  };
  cachedAt: string;
};
