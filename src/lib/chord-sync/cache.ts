import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import type { AnalysisJson } from './types';

const CACHE_DIR = path.join(process.cwd(), 'cache');
const DB_PATH = path.join(CACHE_DIR, 'chord-sync.sqlite');

let initialized = false;

export function readCachedAnalysis(cacheKey: string): AnalysisJson | null {
  initializeCache();
  const stdout = execFileSync(
    'sqlite3',
    [
      '-json',
      DB_PATH,
      `SELECT payload_json FROM analyses WHERE cache_key = ${sqlString(cacheKey)} LIMIT 1;`,
    ],
    { encoding: 'utf8' },
  );

  if (!stdout.trim()) return null;
  try {
    const rows = JSON.parse(stdout) as Array<{ payload_json?: string }>;
    const payload = rows[0]?.payload_json;
    return payload ? JSON.parse(payload) as AnalysisJson : null;
  } catch {
    return null;
  }
}

export function writeCachedAnalysis(cacheKey: string, analysis: AnalysisJson) {
  initializeCache();
  const now = new Date().toISOString();
  const sql = `
    INSERT INTO analyses (cache_key, video_id, payload_json, created_at, updated_at)
    VALUES (
      ${sqlString(cacheKey)},
      ${sqlString(analysis.videoId)},
      ${sqlString(JSON.stringify(analysis))},
      ${sqlString(now)},
      ${sqlString(now)}
    )
    ON CONFLICT(cache_key) DO UPDATE SET
      payload_json = excluded.payload_json,
      updated_at = excluded.updated_at;
  `;
  const result = spawnSync('sqlite3', [DB_PATH], {
    input: sql,
    encoding: 'utf8',
  });
  if (result.status !== 0) {
    throw new Error(result.stderr || 'sqlite cache write failed');
  }
}

export function getCacheKey(videoId: string, beatModel = 'madmom', chordModel = 'chord-cnn-lstm') {
  return `${videoId}_${beatModel}_${chordModel}`;
}

function initializeCache() {
  if (initialized) return;
  fs.mkdirSync(CACHE_DIR, { recursive: true });
  const result = spawnSync('sqlite3', [DB_PATH], {
    input: `
      CREATE TABLE IF NOT EXISTS analyses (
        cache_key TEXT PRIMARY KEY,
        video_id TEXT NOT NULL,
        payload_json TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
    `,
    encoding: 'utf8',
  });
  if (result.status !== 0) {
    throw new Error(result.stderr || 'sqlite cache initialization failed');
  }
  initialized = true;
}

function sqlString(value: string) {
  return `'${value.replace(/'/g, "''")}'`;
}
