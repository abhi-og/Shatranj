import { NextRequest, NextResponse } from 'next/server';
import { recordGameOutcome } from '@/lib/learning-db';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { botColor, outcome, reason, moves, pgn } = body ?? {};

    if (
      (botColor !== 'w' && botColor !== 'b') ||
      (outcome !== 'win' && outcome !== 'loss' && outcome !== 'draw') ||
      !Array.isArray(moves)
    ) {
      return NextResponse.json(
        { error: 'Invalid game record payload' },
        { status: 400 }
      );
    }

    const validMoves = moves.filter(
      (m): m is { fen: string; moveUci: string } =>
        typeof m?.fen === 'string' && typeof m?.moveUci === 'string'
    );

    const stats = await recordGameOutcome({
      botColor,
      outcome,
      reason: typeof reason === 'string' ? reason : 'completed',
      moves: validMoves,
      pgn: typeof pgn === 'string' ? pgn : undefined,
    });

    return NextResponse.json({ ok: true, stats });
  } catch (err) {
    console.error('Error in /api/learning/record:', err);
    return NextResponse.json(
      { error: 'Failed to record game outcome' },
      { status: 500 }
    );
  }
}
