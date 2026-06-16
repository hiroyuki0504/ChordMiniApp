'use client';

import dynamic from 'next/dynamic';
import { chordMappingService } from '@/services/chord-analysis/chordMappingService';

const GuitarChordDiagram = dynamic(() => import('@/components/chord-playback/GuitarChordDiagram'), {
  ssr: false,
});

export function ChordDiagramPanel({
  capo,
  label,
  shape,
  title,
}: {
  capo: number;
  label: string;
  shape: string;
  title: string;
}) {
  const chordData = chordMappingService.getChordDataSync(shape);

  return (
    <div className="rounded-2xl border border-slate-700/70 bg-slate-950/80 p-4 shadow-2xl shadow-black/30">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-black uppercase tracking-[0.24em] text-cyan-300/80">{title}</p>
          <p className="mt-1 text-2xl font-black text-white">{label}</p>
        </div>
        <span className="rounded-full border border-cyan-300/25 bg-cyan-300/10 px-3 py-1 text-xs font-black text-cyan-100">
          shape {shape}
        </span>
      </div>
      <div className="flex min-h-[190px] items-center justify-center rounded-xl bg-white text-slate-950">
        {chordData ? (
          <GuitarChordDiagram
            chordData={chordData}
            size="large"
            showChordName={false}
            capoFret={capo}
            displayName={shape}
            soundingChordName={label}
          />
        ) : (
          <p className="px-4 text-center text-sm font-bold text-slate-500">
            ダイアグラム未対応
          </p>
        )}
      </div>
    </div>
  );
}
