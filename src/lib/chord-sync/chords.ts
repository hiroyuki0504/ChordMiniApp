const ROOTS_SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

const ROOT_TO_INDEX: Record<string, number> = {
  C: 0,
  'B#': 0,
  'C#': 1,
  Db: 1,
  D: 2,
  'D#': 3,
  Eb: 3,
  E: 4,
  Fb: 4,
  'E#': 5,
  F: 5,
  'F#': 6,
  Gb: 6,
  G: 7,
  'G#': 8,
  Ab: 8,
  A: 9,
  'A#': 10,
  Bb: 10,
  B: 11,
  Cb: 11,
};

const FLAT_OUTPUT_ROOTS = new Set(['Bb', 'Eb', 'Ab', 'Db', 'Gb']);

export type ParsedChord = {
  root: string;
  suffix: string;
  bass?: string;
};

export function parseChordLabel(label: string): ParsedChord | null {
  const normalized = normalizeChordLabel(label);
  if (!normalized || normalized === 'N.C.') return null;
  const match = normalized.match(/^([A-G](?:#|b)?)([^/]*)?(?:\/([A-G](?:#|b)?))?$/);
  if (!match) return null;
  return {
    root: match[1],
    suffix: normalizeSuffix(match[2] ?? ''),
    bass: match[3],
  };
}

export function normalizeChordLabel(label: string): string {
  const trimmed = label.trim();
  if (!trimmed || /^(N|N\/C|NC|N\.C\.)$/i.test(trimmed)) return 'N.C.';
  return trimmed
    .replace(/♯/g, '#')
    .replace(/♭/g, 'b')
    .replace(/:maj\b/g, '')
    .replace(/:min\b/g, 'm')
    .replace(/:dim\b/g, 'dim')
    .replace(/:aug\b/g, 'aug')
    .replace(/:sus/g, 'sus')
    .replace(/:7\b/g, '7')
    .replace(/:maj7\b/g, 'maj7')
    .replace(/:min7\b/g, 'm7')
    .replace(/\s+/g, '');
}

export function normalizeSuffix(suffix: string): string {
  if (!suffix || suffix === 'maj' || suffix === 'major') return '';
  if (suffix === 'min' || suffix === 'minor') return 'm';
  return suffix;
}

export function transposeChord(label: string, semitones: number): string {
  const parsed = parseChordLabel(label);
  if (!parsed) return 'N.C.';
  const root = transposeRoot(parsed.root, semitones);
  const bass = parsed.bass ? `/${transposeRoot(parsed.bass, semitones)}` : '';
  return `${root}${parsed.suffix}${bass}`;
}

export function transposeRoot(root: string, semitones: number): string {
  const index = ROOT_TO_INDEX[root];
  if (typeof index !== 'number') return root;
  const nextIndex = (index + semitones + 1200) % 12;
  const sharp = ROOTS_SHARP[nextIndex];
  if (!FLAT_OUTPUT_ROOTS.has(root)) return sharp;
  const flatRoots = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
  return flatRoots[nextIndex];
}

export function chordRootIndex(label: string): number | null {
  const parsed = parseChordLabel(label);
  if (!parsed) return null;
  return ROOT_TO_INDEX[parsed.root] ?? null;
}

export function inferKey(chordLabels: string[]): string {
  const counts = new Map<number, number>();
  for (const label of chordLabels) {
    const index = chordRootIndex(label);
    if (index === null) continue;
    counts.set(index, (counts.get(index) ?? 0) + 1);
  }

  let bestIndex = 0;
  let bestCount = -1;
  for (const [index, count] of counts) {
    if (count > bestCount) {
      bestIndex = index;
      bestCount = count;
    }
  }

  return ROOTS_SHARP[bestIndex] ?? 'C';
}
