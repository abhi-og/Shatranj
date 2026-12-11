import { NextRequest, NextResponse } from 'next/server';
import {
  getExperienceParams,
  getLearningStats,
  getMovesForFen,
} from '@/lib/learning-db';
import { DEFAULT_STYLE_WEIGHTS, searchMoves } from '@/lib/chess-eval';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const fen = body?.fen;

    if (!fen || typeof fen !== 'string') {
      return NextResponse.json({ error: 'Missing valid FEN' }, { status: 400 });
    }

    const stats = await getLearningStats();
    const { effectiveDepth, randomnessCp, explorationConstant, experienceLevel } =
      getExperienceParams(stats.totalGames);

    // Run tactical search at current experience depth with decaying randomness
    const searchResult = searchMoves(
      fen,
      effectiveDepth,
      DEFAULT_STYLE_WEIGHTS,
      randomnessCp
    );

    if (searchResult.candidates.length === 0) {
      return NextResponse.json(
        { error: 'No legal moves available' },
        { status: 400 }
      );
    }

    // Fetch learned Q-values & visit counts for this exact position
    const learnedRows = await getMovesForFen(fen);
    const learnedMap = new Map(learnedRows.map((r) => [r.move_uci, r]));
    const totalPosVisits = learnedRows.reduce((acc, r) => acc + r.visits, 0);

    // Weight of learned experience grows as the bot plays more games
    const qWeightCp = 160 + Math.min(360, stats.totalGames * 8);
    const ucbScaleCp = 90 * explorationConstant;

    let bestCandidate = searchResult.candidates[0];
    let bestCombinedScore = -Infinity;
    let bestMeta = {
      qValue: 0,
      visits: 0,
      ucbBonus: 0,
      explorationMode: true,
    };

    for (const candidate of searchResult.candidates) {
      const learned = learnedMap.get(candidate.uci);
      const visits = learned?.visits ?? 0;
      const qValue = learned?.q_value ?? 0;

      // UCB1 exploration term: high when visits === 0 and position has been visited
      const ucbBonus =
        totalPosVisits > 0
          ? ucbScaleCp * Math.sqrt(Math.log(totalPosVisits + 1) / (visits + 1))
          : 0;

      // Combined score in centipawn-equivalent units
      const combinedScore =
        candidate.scoreCp + qValue * qWeightCp + ucbBonus;

      if (combinedScore > bestCombinedScore) {
        bestCombinedScore = combinedScore;
        bestCandidate = candidate;
        bestMeta = {
          qValue,
          visits,
          ucbBonus: Math.round(ucbBonus),
          explorationMode: visits === 0,
        };
      }
    }

    return NextResponse.json({
      moveUci: bestCandidate.uci,
      san: bestCandidate.san,
      telemetry: {
        totalGames: stats.totalGames,
        experienceLevel,
        effectiveDepth,
        randomnessCp,
        knownMovesForPosition: learnedRows.length,
        selectedQValue: bestMeta.qValue,
        selectedVisits: bestMeta.visits,
        ucbBonusCp: bestMeta.ucbBonus,
        explorationMode: bestMeta.explorationMode,
        nodesEvaluated: searchResult.nodes,
      },
    });
  } catch (err) {
    console.error('Error in /api/learning/move:', err);
    return NextResponse.json(
      { error: 'Failed to compute learning bot move' },
      { status: 500 }
    );
  }
}
