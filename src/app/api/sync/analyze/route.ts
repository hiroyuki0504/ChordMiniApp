import { NextRequest, NextResponse } from 'next/server';
import { analyzeYouTubeUrl } from '@/lib/chord-sync/analyze';

export const runtime = 'nodejs';
export const maxDuration = 900;

export async function POST(request: NextRequest) {
  try {
    const body = await request.json() as { url?: unknown; force?: unknown };
    const url = typeof body.url === 'string' ? body.url : '';
    const force = body.force === true;

    const analysis = await analyzeYouTubeUrl(url, force);
    return NextResponse.json({ ok: true, analysis });
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        error: error instanceof Error ? error.message : '解析に失敗しました。',
      },
      { status: 400 },
    );
  }
}
