import { NextRequest, NextResponse } from 'next/server';
import { getLearningStats } from '@/lib/learning-db';

export async function GET(_req: NextRequest) {
  try {
    // Accessing request url opts out of static prerendering under cacheComponents
    void _req.url;
    const stats = await getLearningStats();
    return NextResponse.json(stats, {
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (err) {
    console.error('Error in /api/learning/stats:', err);
    return NextResponse.json(
      { error: 'Failed to fetch learning stats' },
      { status: 500 }
    );
  }
}
