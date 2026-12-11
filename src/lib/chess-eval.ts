import { Chess, type Move, type PieceSymbol, type Color } from 'chess.js';

export interface StyleWeights {
  aggression: number;     // 0.5 - 2.0
  kingSafety: number;     // 0.5 - 2.0
  mobility: number;       // 0.5 - 2.0
  centerControl: number;  // 0.5 - 2.0
}

export const DEFAULT_STYLE_WEIGHTS: StyleWeights = {
  aggression: 1.25,
  kingSafety: 1.0,
  mobility: 1.1,
  centerControl: 1.15,
};

const PIECE_VALUES: Record<PieceSymbol, number> = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 20000,
};

// Piece-square tables from White's perspective (rank 8 at index 0, rank 1 at index 7)
const PAWN_PST = [
  [0, 0, 0, 0, 0, 0, 0, 0],
  [50, 50, 50, 50, 50, 50, 50, 50],
  [10, 10, 20, 30, 30, 20, 10, 10],
  [5, 5, 10, 27, 27, 10, 5, 5],
  [0, 0, 0, 24, 24, 0, 0, 0],
  [5, -5, -10, 0, 0, -10, -5, 5],
  [5, 10, 10, -22, -22, 10, 10, 5],
  [0, 0, 0, 0, 0, 0, 0, 0],
];

const KNIGHT_PST = [
  [-50, -40, -30, -30, -30, -30, -40, -50],
  [-40, -20, 0, 0, 0, 0, -20, -40],
  [-30, 0, 12, 16, 16, 12, 0, -30],
  [-30, 5, 16, 22, 22, 16, 5, -30],
  [-30, 0, 16, 22, 22, 16, 0, -30],
  [-30, 5, 12, 16, 16, 12, 5, -30],
  [-40, -20, 0, 5, 5, 0, -20, -40],
  [-50, -40, -30, -30, -30, -30, -40, -50],
];

const BISHOP_PST = [
  [-20, -10, -10, -10, -10, -10, -10, -20],
  [-10, 0, 0, 0, 0, 0, 0, -10],
  [-10, 0, 8, 12, 12, 8, 0, -10],
  [-10, 6, 6, 14, 14, 6, 6, -10],
  [-10, 0, 12, 14, 14, 12, 0, -10],
  [-10, 10, 10, 10, 10, 10, 10, -10],
  [-10, 6, 0, 0, 0, 0, 6, -10],
  [-20, -10, -10, -10, -10, -10, -10, -20],
];

const ROOK_PST = [
  [0, 0, 0, 0, 0, 0, 0, 0],
  [6, 12, 12, 12, 12, 12, 12, 6],
  [-5, 0, 0, 0, 0, 0, 0, -5],
  [-5, 0, 0, 0, 0, 0, 0, -5],
  [-5, 0, 0, 0, 0, 0, 0, -5],
  [-5, 0, 0, 0, 0, 0, 0, -5],
  [-5, 0, 0, 0, 0, 0, 0, -5],
  [0, 0, 0, 6, 6, 0, 0, 0],
];

const QUEEN_PST = [
  [-20, -10, -10, -5, -5, -10, -10, -20],
  [-10, 0, 0, 0, 0, 0, 0, -10],
  [-10, 0, 5, 5, 5, 5, 0, -10],
  [-5, 0, 5, 5, 5, 5, 0, -5],
  [0, 0, 5, 5, 5, 5, 0, -5],
  [-10, 5, 5, 5, 5, 5, 0, -10],
  [-10, 0, 5, 0, 0, 0, 0, -10],
  [-20, -10, -10, -5, -5, -10, -10, -20],
];

const KING_MID_PST = [
  [-30, -40, -40, -50, -50, -40, -40, -30],
  [-30, -40, -40, -50, -50, -40, -40, -30],
  [-30, -40, -40, -50, -50, -40, -40, -30],
  [-30, -40, -40, -50, -50, -40, -40, -30],
  [-20, -30, -30, -40, -40, -30, -30, -20],
  [-10, -20, -20, -20, -20, -20, -20, -10],
  [20, 20, 0, 0, 0, 0, 20, 20],
  [20, 30, 10, 0, 0, 10, 30, 20],
];

function getPstValue(type: PieceSymbol, row: number, col: number, color: Color): number {
  const r = color === 'w' ? row : 7 - row;
  switch (type) {
    case 'p':
      return PAWN_PST[r][col];
    case 'n':
      return KNIGHT_PST[r][col];
    case 'b':
      return BISHOP_PST[r][col];
    case 'r':
      return ROOK_PST[r][col];
    case 'q':
      return QUEEN_PST[r][col];
    case 'k':
      return KING_MID_PST[r][col];
  }
}

export function evaluatePosition(
  chess: Chess,
  weights: StyleWeights = DEFAULT_STYLE_WEIGHTS
): number {
  if (chess.isCheckmate()) {
    return -99999;
  }
  if (chess.isDraw() || chess.isStalemate() || chess.isThreefoldRepetition()) {
    return 0;
  }

  const turn = chess.turn();
  const board = chess.board();
  let score = 0;

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const sq = board[r][c];
      if (!sq) continue;

      const base = PIECE_VALUES[sq.type];
      let pst = getPstValue(sq.type, r, c, sq.color);

      // Center control emphasis (d4, d5, e4, e5 and extended center)
      if ((r === 3 || r === 4) && (c === 3 || c === 4)) {
        pst *= weights.centerControl;
      }

      // King safety weighting
      if (sq.type === 'k') {
        pst *= weights.kingSafety;
      }

      // Aggression: reward advanced pieces on opponent's half
      let aggBonus = 0;
      if (sq.type !== 'k') {
        const advancement = sq.color === 'w' ? 7 - r : r;
        if (advancement >= 4) {
          aggBonus = (advancement - 3) * 6 * (weights.aggression - 1);
        }
      }

      const total = base + pst + aggBonus;
      score += sq.color === turn ? total : -total;
    }
  }

  // Mobility & check bonus
  const legalMoves = chess.moves().length;
  score += legalMoves * 2.5 * weights.mobility;

  if (chess.inCheck()) {
    score -= 28 * weights.aggression;
  }

  return Math.round(score);
}

function scoreMoveForOrdering(move: Move, weights: StyleWeights): number {
  let s = 0;
  if (move.captured) {
    // MVV-LVA
    s += 10 * PIECE_VALUES[move.captured] - PIECE_VALUES[move.piece];
    s *= weights.aggression;
  }
  if (move.promotion) {
    s += PIECE_VALUES[move.promotion];
  }
  if (move.san.includes('+')) {
    s += 45 * weights.aggression;
  }
  return s;
}

function orderMoves(moves: Move[], weights: StyleWeights): Move[] {
  return moves.sort((a, b) => scoreMoveForOrdering(b, weights) - scoreMoveForOrdering(a, weights));
}

function quiescence(
  chess: Chess,
  alpha: number,
  beta: number,
  weights: StyleWeights,
  qDepth: number
): number {
  const standPat = evaluatePosition(chess, weights);
  if (qDepth <= 0) return standPat;
  if (standPat >= beta) return beta;
  if (alpha < standPat) alpha = standPat;

  const captures = orderMoves(
    chess.moves({ verbose: true }).filter((m) => m.captured || m.promotion),
    weights
  );

  for (const move of captures) {
    chess.move(move);
    const score = -quiescence(chess, -beta, -alpha, weights, qDepth - 1);
    chess.undo();

    if (score >= beta) return beta;
    if (score > alpha) alpha = score;
  }
  return alpha;
}

function negamax(
  chess: Chess,
  depth: number,
  alpha: number,
  beta: number,
  weights: StyleWeights,
  nodes: { count: number }
): number {
  nodes.count++;

  if (chess.isCheckmate()) {
    return -99000 - depth * 10;
  }
  if (chess.isDraw() || chess.isStalemate() || chess.isThreefoldRepetition()) {
    return 0;
  }
  if (depth <= 0) {
    return quiescence(chess, alpha, beta, weights, 2);
  }

  const moves = orderMoves(chess.moves({ verbose: true }), weights);
  let best = -Infinity;

  for (const move of moves) {
    chess.move(move);
    const score = -negamax(chess, depth - 1, -beta, -alpha, weights, nodes);
    chess.undo();

    if (score > best) best = score;
    if (score > alpha) alpha = score;
    if (alpha >= beta) break;
  }

  return best;
}

export interface ScoredMove {
  move: Move;
  uci: string;
  san: string;
  scoreCp: number;
}

export function searchMoves(
  fen: string,
  depth: number,
  weights: StyleWeights = DEFAULT_STYLE_WEIGHTS,
  randomnessCp = 0
): {
  bestMove: ScoredMove | null;
  candidates: ScoredMove[];
  nodes: number;
} {
  const chess = new Chess(fen);
  const legalMoves = orderMoves(chess.moves({ verbose: true }), weights);
  const nodes = { count: 0 };

  if (legalMoves.length === 0) {
    return { bestMove: null, candidates: [], nodes: 0 };
  }

  const candidates: ScoredMove[] = [];
  for (const move of legalMoves) {
    chess.move(move);
    const rawScore = -negamax(chess, Math.max(0, depth - 1), -100000, 100000, weights, nodes);
    chess.undo();

    const noise = randomnessCp > 0 ? (Math.random() * 2 - 1) * randomnessCp : 0;
    const uci = `${move.from}${move.to}${move.promotion ?? ''}`;
    candidates.push({
      move,
      uci,
      san: move.san,
      scoreCp: Math.round(rawScore + noise),
    });
  }

  candidates.sort((a, b) => b.scoreCp - a.scoreCp);
  return {
    bestMove: candidates[0] ?? null,
    candidates,
    nodes: nodes.count,
  };
}
