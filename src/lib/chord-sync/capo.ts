import { normalizeChordLabel, parseChordLabel, transposeChord } from './chords';
import type { CapoResult } from './types';

const OPEN_SHAPES = new Set([
  'C',
  'Cmaj7',
  'Cadd9',
  'A',
  'A7',
  'Am',
  'Am7',
  'G',
  'G7',
  'Gadd9',
  'E',
  'E7',
  'Em',
  'Em7',
  'D',
  'D7',
  'Dm',
  'Dsus2',
  'Dsus4',
]);

const BARRE_ROOTS = new Set(['F', 'F#', 'Gb', 'Bb', 'B', 'C#', 'Db']);
const BARRE_MINOR_ROOTS = new Set(['F', 'F#', 'Gb', 'Bb', 'B', 'C#', 'Db']);

export function optimizeCapo(chordLabels: string[]): CapoResult {
  const frequency = new Map<string, number>();
  for (const rawLabel of chordLabels) {
    const label = normalizeChordLabel(rawLabel);
    if (label === 'N.C.') continue;
    frequency.set(label, (frequency.get(label) ?? 0) + 1);
  }

  const uniqueChords = [...frequency.keys()];
  const scores = Array.from({ length: 8 }, (_, capo) => ({
    capo,
    score: scoreCapo(capo, uniqueChords, frequency),
  }));

  const best = scores.reduce((currentBest, candidate) => {
    if (candidate.score > currentBest.score) return candidate;
    if (candidate.score === currentBest.score && candidate.capo < currentBest.capo) return candidate;
    return currentBest;
  }, scores[0]);

  return {
    recommended_capo: best.capo,
    per_chord_shape: Object.fromEntries(
      uniqueChords.map((label) => [label, transposeChord(label, -best.capo)]),
    ),
    scores,
  };
}

function scoreCapo(capo: number, chordLabels: string[], frequency: Map<string, number>) {
  return chordLabels.reduce((sum, label) => {
    const shape = transposeChord(label, -capo);
    const weight = frequency.get(label) ?? 1;
    return sum + scoreShape(shape) * weight;
  }, 0);
}

function scoreShape(shape: string) {
  if (OPEN_SHAPES.has(shape)) return 2;
  const parsed = parseChordLabel(shape);
  if (!parsed) return 0;
  const isMinor = parsed.suffix.startsWith('m') && !parsed.suffix.startsWith('maj');
  const barreRoots = isMinor ? BARRE_MINOR_ROOTS : BARRE_ROOTS;
  if (barreRoots.has(parsed.root)) return -2;
  if (parsed.suffix.includes('dim') || parsed.suffix.includes('aug')) return -1;
  return 0;
}
