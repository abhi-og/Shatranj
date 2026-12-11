import { Chess } from 'chess.js';
import {
  DEFAULT_STYLE_WEIGHTS,
  searchMoves,
  StyleWeights,
} from '../lib/chess-eval';
import { OpeningBook, pickBookMove } from '../lib/pgn-book';

export interface PersonalBotRequest {
  id: string;
  fen: string;
  depth: number;
  randomnessCp: number;
  weights: StyleWeights;
  book: OpeningBook;
}

export interface PersonalBotResponse {
  id: string;
  moveUci: string | null;
  san: string | null;
  source: 'opening_book' | 'search';
  scoreCp: number;
  nodes: number;
  bookInfo?: {
    weight: number;
    totalWeight: number;
    optionsCount: number;
  };
}

self.onmessage = (event: MessageEvent<PersonalBotRequest>) => {
  const { id, fen, depth, randomnessCp, weights, book } = event.data;

  // 1. Check personal PGN opening book first
  const bookPick = book ? pickBookMove(book, fen) : null;
  if (bookPick) {
    try {
      const chess = new Chess(fen);
      const from = bookPick.uci.slice(0, 2);
      const to = bookPick.uci.slice(2, 4);
      const promotion = bookPick.uci.slice(4) || undefined;
      const move = chess.move({ from, to, promotion });
      if (move) {
        const response: PersonalBotResponse = {
          id,
          moveUci: bookPick.uci,
          san: move.san,
          source: 'opening_book',
          scoreCp: 0,
          nodes: 1,
          bookInfo: {
            weight: bookPick.weight,
            totalWeight: bookPick.totalWeight,
            optionsCount: bookPick.optionsCount,
          },
        };
        self.postMessage(response);
        return;
      }
    } catch {
      // Fall through to search if book move is somehow illegal
    }
  }

  // 2. Run calibrated Negamax + Alpha-Beta search with personal style weights
  const result = searchMoves(
    fen,
    Math.max(1, Math.min(4, depth)),
    weights ?? DEFAULT_STYLE_WEIGHTS,
    randomnessCp ?? 30
  );

  const response: PersonalBotResponse = {
    id,
    moveUci: result.bestMove?.uci ?? null,
    san: result.bestMove?.san ?? null,
    source: 'search',
    scoreCp: result.bestMove?.scoreCp ?? 0,
    nodes: result.nodes,
  };
  self.postMessage(response);
};
