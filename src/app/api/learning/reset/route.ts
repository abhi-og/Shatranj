import { NextResponse } from 'next/server';
import { resetLearningDb } from '@/lib/learning-db';

export async function POST() {
  try {
    const stats = await resetLearningDb();
    return NextResponse.json({ ok: true, stats });
  } catch (err) {
    console.error('Error in /api/learning/reset:', err);
    return NextResponse.json(
      { error: 'Failed to reset learning database' },
      { status: 500 }
    );
  }
}
