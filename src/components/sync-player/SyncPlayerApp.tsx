'use client';

import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import YouTube from 'react-youtube';
import type { AnalysisJson, SyncChord, SyncLyric } from '@/lib/chord-sync/types';
import { extractVideoId } from '@/lib/chord-sync/video-id';
import { ChordDiagramPanel } from './ChordDiagramPanel';

type ScoreRow = {
  start: number;
  end: number;
  text: string;
  source: SyncLyric['source'] | 'chords';
  uncertain: boolean;
  chords: SyncChord[];
};

type ApiResponse = {
  ok: boolean;
  analysis?: AnalysisJson;
  error?: string;
};

const SAMPLE_URL = 'https://www.youtube.com/watch?v=';

export default function SyncPlayerApp() {
  const [url, setUrl] = useState('');
  const [analysis, setAnalysis] = useState<AnalysisJson | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [currentTime, setCurrentTime] = useState(0);
  const [playerReady, setPlayerReady] = useState(false);
  const playerRef = useRef<any>(null);
  const rowRefs = useRef<Record<number, HTMLDivElement | null>>({});
  const lastScrollIndexRef = useRef(-1);

  const rows = useMemo(() => buildRows(analysis), [analysis]);
  const activeRowIndex = useMemo(
    () => findActiveIndex(rows, currentTime),
    [currentTime, rows],
  );
  const activeChordIndex = useMemo(
    () => findActiveIndex(analysis?.chords ?? [], currentTime),
    [analysis?.chords, currentTime],
  );
  const activeChord = analysis?.chords[activeChordIndex] ?? analysis?.chords[0] ?? null;
  const nextChord = analysis?.chords[Math.min((activeChordIndex < 0 ? 0 : activeChordIndex) + 1, (analysis?.chords.length ?? 1) - 1)] ?? activeChord;
  const videoId = analysis?.videoId ?? extractVideoId(url);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError('');
    try {
      const response = await fetch('/api/sync/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url }),
      });
      const payload = await response.json() as ApiResponse;
      if (!response.ok || !payload.ok || !payload.analysis) {
        throw new Error(payload.error ?? '解析に失敗しました。');
      }
      setAnalysis(payload.analysis);
      setCurrentTime(0);
      lastScrollIndexRef.current = -1;
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : '解析に失敗しました。');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!playerReady) return;
    let frameId = 0;
    let lastUpdate = 0;
    const tick = (timestamp: number) => {
      if (timestamp - lastUpdate > 95) {
        lastUpdate = timestamp;
        const time = Number(playerRef.current?.getCurrentTime?.() ?? 0);
        if (Number.isFinite(time)) setCurrentTime(time);
      }
      frameId = window.requestAnimationFrame(tick);
    };
    frameId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frameId);
  }, [playerReady]);

  useEffect(() => {
    if (activeRowIndex < 0 || activeRowIndex === lastScrollIndexRef.current) return;
    lastScrollIndexRef.current = activeRowIndex;
    const target = rowRefs.current[activeRowIndex];
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    target?.scrollIntoView({
      block: 'center',
      behavior: reduceMotion ? 'auto' : 'smooth',
    });
  }, [activeRowIndex]);

  return (
    <div className="min-h-screen bg-[#0b1020] text-slate-100">
      <section className="mx-auto flex w-full max-w-7xl flex-col gap-5 px-4 py-5 lg:px-6">
        <header className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_420px] lg:items-end">
          <div>
            <p className="font-mono text-xs font-black uppercase tracking-[0.28em] text-cyan-300">
              Personal Chord Sync
            </p>
            <h1 className="mt-2 text-3xl font-black tracking-tight text-white sm:text-5xl">
              YouTubeコード同期プレイヤー
            </h1>
            <p className="mt-3 max-w-3xl text-sm font-semibold leading-6 text-slate-300">
              YouTube再生位置に追従して、コード・歌詞・カポ前提の押さえ方を縦流れで表示します。
            </p>
          </div>
          <form onSubmit={submit} className="rounded-2xl border border-slate-700 bg-slate-900/80 p-3">
            <label className="text-xs font-black uppercase tracking-[0.18em] text-slate-400">
              YouTube URL
            </label>
            <div className="mt-2 flex flex-col gap-2 sm:flex-row">
              <input
                value={url}
                onChange={(event) => setUrl(event.target.value)}
                placeholder={`${SAMPLE_URL}VIDEO_ID`}
                className="h-11 min-w-0 flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3 text-sm font-bold text-white outline-none ring-cyan-300/0 transition focus:border-cyan-300 focus:ring-4 focus:ring-cyan-300/10"
              />
              <button
                type="submit"
                disabled={loading || !url.trim()}
                className="h-11 rounded-xl bg-cyan-300 px-4 text-sm font-black text-slate-950 transition hover:bg-cyan-200 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {loading ? '解析中' : '解析'}
              </button>
            </div>
            {error ? <p className="mt-2 text-sm font-bold text-rose-300">{error}</p> : null}
          </form>
        </header>

        {analysis ? (
          <section className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
            <main className="min-w-0 space-y-4">
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <Metric label="BPM" value={Math.round(analysis.bpm)} />
                <Metric label="Key" value={analysis.key} />
                <Metric label="Capo" value={analysis.capo.recommended_capo === 0 ? 'なし' : `${analysis.capo.recommended_capo}`} />
                <Metric label="Lyrics" value={analysis.sources.lyrics === 'lrclib' ? 'LRClib' : '未取得'} />
              </div>

              <div className="overflow-hidden rounded-3xl border border-slate-700 bg-slate-950 shadow-2xl shadow-black/40">
                <div className="grid gap-3 border-b border-slate-800 p-3 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-center">
                  <div className="min-w-0">
                    <h2 className="truncate text-xl font-black text-white">{analysis.title}</h2>
                    <p className="truncate text-sm font-semibold text-slate-400">
                      {analysis.artist ?? 'Unknown artist'} / {formatTime(currentTime)} / {formatTime(analysis.duration)}
                    </p>
                  </div>
                  {videoId ? (
                    <div className="overflow-hidden rounded-2xl border border-slate-800 bg-black">
                      <YouTube
                        videoId={videoId}
                        className="aspect-video w-full"
                        iframeClassName="h-full w-full"
                        opts={{
                          width: '100%',
                          height: '100%',
                          playerVars: { playsinline: 1, rel: 0 },
                        }}
                        onReady={(event) => {
                          playerRef.current = event.target;
                          setPlayerReady(true);
                        }}
                      />
                    </div>
                  ) : null}
                </div>

                <div className="relative h-[68dvh] overflow-y-auto scroll-smooth px-3 py-[28dvh] sm:px-6">
                  <div className="pointer-events-none sticky top-1/2 z-20 h-0 -translate-y-1/2 border-t border-cyan-300/70">
                    <span className="absolute -top-3 left-0 rounded-full bg-cyan-300 px-2 py-1 text-[10px] font-black uppercase tracking-[0.16em] text-slate-950">
                      今ここ
                    </span>
                  </div>
                  <div className="space-y-3">
                    {rows.map((row, index) => {
                      const active = index === activeRowIndex;
                      return (
                        <div
                          key={`${row.start}-${index}`}
                          ref={(element) => {
                            rowRefs.current[index] = element;
                          }}
                          className={[
                            'rounded-2xl border p-4 transition',
                            active
                              ? 'border-cyan-300 bg-cyan-300/10 shadow-lg shadow-cyan-950/50'
                              : 'border-slate-800 bg-slate-900/55 opacity-70',
                          ].join(' ')}
                        >
                          <div className="mb-2 flex flex-wrap items-center gap-2">
                            <span className="font-mono text-xs font-black text-slate-500">
                              {formatTime(row.start)}
                            </span>
                            {row.chords.map((chord) => (
                              <button
                                key={`${row.start}-${chord.start}-${chord.label}`}
                                type="button"
                                onClick={() => playerRef.current?.seekTo?.(chord.start, true)}
                                className="rounded-lg border border-cyan-300/30 bg-slate-950 px-2.5 py-1 font-mono text-sm font-black text-cyan-100 hover:bg-cyan-300 hover:text-slate-950"
                              >
                                {chord.label}
                                {chord.shape !== chord.label ? <span className="ml-1 text-xs opacity-70">({chord.shape})</span> : null}
                              </button>
                            ))}
                            {row.uncertain ? (
                              <span className="rounded-full border border-amber-300/30 bg-amber-300/10 px-2 py-1 text-[10px] font-black text-amber-100">
                                推定
                              </span>
                            ) : null}
                          </div>
                          <p className={active ? 'text-2xl font-black leading-10 text-white' : 'text-xl font-bold leading-9 text-slate-300'}>
                            {row.text}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </main>

            <aside className="space-y-4 xl:sticky xl:top-5 xl:self-start">
              {activeChord ? (
                <ChordDiagramPanel
                  title="Current"
                  label={activeChord.label}
                  shape={activeChord.shape}
                  capo={analysis.capo.recommended_capo}
                />
              ) : null}
              {nextChord ? (
                <ChordDiagramPanel
                  title="Next"
                  label={nextChord.label}
                  shape={nextChord.shape}
                  capo={analysis.capo.recommended_capo}
                />
              ) : null}
              {analysis.warnings.length ? (
                <div className="rounded-2xl border border-amber-300/20 bg-amber-300/10 p-4 text-sm font-semibold leading-6 text-amber-100">
                  {analysis.warnings.map((warning) => (
                    <p key={warning}>・{warning}</p>
                  ))}
                </div>
              ) : null}
            </aside>
          </section>
        ) : (
          <section className="grid gap-4 lg:grid-cols-3">
            {['コード+歌詞を縦流れ表示', 'カポ推奨と押さえ形を算出', 'YouTube再生位置へ追従'].map((item) => (
              <div key={item} className="rounded-3xl border border-slate-800 bg-slate-900/70 p-5">
                <p className="text-lg font-black text-white">{item}</p>
                <p className="mt-2 text-sm leading-6 text-slate-400">
                  ローカルcacheとSQLiteを使うため、同じ曲は2回目以降すぐに開けます。
                </p>
              </div>
            ))}
          </section>
        )}
      </section>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4">
      <p className="font-mono text-xs font-black uppercase tracking-[0.18em] text-slate-500">{label}</p>
      <p className="mt-1 text-2xl font-black text-white">{value}</p>
    </div>
  );
}

function buildRows(analysis: AnalysisJson | null): ScoreRow[] {
  if (!analysis) return [];
  if (analysis.lyrics.length > 0) {
    return analysis.lyrics.map((lyric) => ({
      start: lyric.start,
      end: lyric.end,
      text: lyric.text,
      source: lyric.source,
      uncertain: lyric.uncertain,
      chords: chordsForRange(analysis.chords, lyric.start, lyric.end),
    }));
  }

  return analysis.chords.map((chord) => ({
    start: chord.start,
    end: chord.end,
    text: '歌詞未取得',
    source: 'chords',
    uncertain: true,
    chords: [chord],
  }));
}

function chordsForRange(chords: SyncChord[], start: number, end: number) {
  const overlapping = chords.filter((chord) => chord.start >= start && chord.start < end);
  if (overlapping.length > 0) return overlapping;
  const current = chords[findActiveIndex(chords, start)];
  return current ? [current] : [];
}

function findActiveIndex<T extends { start: number; end: number }>(items: T[], time: number) {
  let low = 0;
  let high = items.length - 1;
  let best = -1;
  while (low <= high) {
    const mid = Math.floor((low + high) / 2);
    const item = items[mid];
    if (time < item.start) {
      high = mid - 1;
    } else {
      best = mid;
      if (time < item.end) return mid;
      low = mid + 1;
    }
  }
  return best;
}

function formatTime(value: number) {
  const safe = Math.max(0, Math.floor(value || 0));
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}
