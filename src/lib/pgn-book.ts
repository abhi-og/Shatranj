import { Chess } from 'chess.js';

export type OpeningBook = Record<string, Record<string, number>>;

export interface OpeningBookSummary {
  gamesParsed: number;
  positionsIndexed: number;
  totalBookMoves: number;
}

export const DEFAULT_PERSONAL_PGN = `[Event "Personal Repertoire 1"]
[White "Me"]
[Black "Opponent"]
[Result "1-0"]

1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 a6 6. Be3 e5 7. Nb3 Be6 8. f3 Be7 9. Qd2 O-O 10. O-O-O Nbd7 11. g4 b5 12. g5 1-0

[Event "Personal Repertoire 2"]
[White "Me"]
[Black "Opponent"]
[Result "1-0"]

1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. c3 Nf6 5. d4 exd4 6. cxd4 Bb4+ 7. Bd2 Bxd2+ 8. Nbxd2 d5 9. exd5 Nxd5 10. Qb3 Nce7 11. O-O O-O 12. Rfe1 1-0

[Event "Personal Repertoire 3"]
[White "Me"]
[Black "Opponent"]
[Result "1-0"]

1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 5. O-O Be7 6. Re1 b5 7. Bb3 d6 8. c3 O-O 9. h3 Na5 10. Bc2 c5 11. d4 Qc7 1-0

[Event "Personal Repertoire 4"]
[White "Opponent"]
[Black "Me"]
[Result "0-1"]

1. d4 Nf6 2. c4 g6 3. Nc3 Bg7 4. e4 d6 5. Nf3 O-O 6. Be2 e5 7. O-O Nc6 8. d5 Ne7 9. Ne1 Nd7 10. Be3 f5 11. f3 f4 12. Bf2 0-1

[Event "Personal Repertoire 5"]
[White "Opponent"]
[Black "Me"]
[Result "0-1"]

1. e4 c5 2. Nf3 Nc6 3. d4 cxd4 4. Nxd4 g6 5. Nc3 Bg7 6. Be3 Nf6 7. Bc4 O-O 8. Bb3 d6 9. f3 Bd7 10. Qd2 Nxd4 11. Bxd4 b5 0-1

[Event "Personal Repertoire 6"]
[White "Me"]
[Black "Opponent"]
[Result "1-0"]

1. d4 d5 2. c4 e6 3. Nc3 Nf6 4. Bg5 Be7 5. e3 O-O 6. Nf3 h6 7. Bh4 b6 8. cxd5 Nxd5 9. Bxe7 Qxe7 10. Nxd5 exd5 11. Rc1 Be6 1-0

[Event "Personal Repertoire 7"]
[White "Opponent"]
[Black "Me"]
[Result "0-1"]

1. d4 d5 2. c4 c6 3. Nf3 Nf6 4. Nc3 e6 5. e3 Nbd7 6. Bd3 dxc4 7. Bxc4 b5 8. Bd3 a6 9. e4 c5 10. e5 cxd4 11. Nxb5 axb5 0-1

[Event "Personal Repertoire 8"]
[White "Me"]
[Black "Opponent"]
[Result "1-0"]

1. e4 e6 2. d4 d5 3. Nc3 Bb4 4. e5 c5 5. a3 Bxc3+ 6. bxc3 Ne7 7. Qg4 Qc7 8. Qxg7 Rg8 9. Qxh7 cxd4 10. Ne2 Nbc6 11. f4 dxc3 1-0
`;

export function normalizeFenKey(fen: string): string {
  return fen.trim().split(/\s+/).slice(0, 4).join(' ');
}

function splitPgnGames(pgnText: string): string[] {
  // Split on [Event ...] headers or blank-line separated games
  const trimmed = pgnText.trim();
  if (!trimmed) return [];

  const chunks = trimmed.split(/(?=\[Event\s+")/g).map((c) => c.trim()).filter(Boolean);
  if (chunks.length > 1) return chunks;

  // Fallback: if no [Event headers, treat as single or double-newline separated
  return [trimmed];
}

export function buildOpeningBookFromPgn(
  pgnText: string,
  maxPlies = 22
): { book: OpeningBook; summary: OpeningBookSummary } {
  const book: OpeningBook = {};
  const games = splitPgnGames(pgnText);
  let gamesParsed = 0;
  let totalBookMoves = 0;

  for (const rawGame of games) {
    const parser = new Chess();
    try {
      parser.loadPgn(rawGame);
    } catch {
      continue;
    }

    const history = parser.history({ verbose: true });
    if (history.length === 0) continue;

    gamesParsed++;
    const replay = new Chess();
    const limit = Math.min(maxPlies, history.length);

    for (let i = 0; i < limit; i++) {
      const m = history[i];
      const fenKey = normalizeFenKey(replay.fen());
      const uci = `${m.from}${m.to}${m.promotion ?? ''}`;

      if (!book[fenKey]) {
        book[fenKey] = {};
      }
      book[fenKey][uci] = (book[fenKey][uci] ?? 0) + 1;
      totalBookMoves++;

      replay.move(m);
    }
  }

  return {
    book,
    summary: {
      gamesParsed,
      positionsIndexed: Object.keys(book).length,
      totalBookMoves,
    },
  };
}

export function pickBookMove(
  book: OpeningBook,
  fen: string
): { uci: string; weight: number; totalWeight: number; optionsCount: number } | null {
  const fenKey = normalizeFenKey(fen);
  const entries = book[fenKey];
  if (!entries) return null;

  const pairs = Object.entries(entries);
  if (pairs.length === 0) return null;

  const totalWeight = pairs.reduce((sum, [, w]) => sum + w, 0);
  let r = Math.random() * totalWeight;

  for (const [uci, weight] of pairs) {
    r -= weight;
    if (r <= 0) {
      return { uci, weight, totalWeight, optionsCount: pairs.length };
    }
  }

  const [uci, weight] = pairs[0];
  return { uci, weight, totalWeight, optionsCount: pairs.length };
}
