'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess, Square } from 'chess.js';
import { Chessboard } from 'react-chessboard';
import {
  RotateCcw,
  ArrowLeftRight,
  Flag,
  Undo2,
  Copy,
  Check,
  Activity,
  Sparkles,
} from 'lucide-react';
import { BotMode, BotSelector, BOT_DEFINITIONS } from './BotSelector';
import { PersonalStyleDrawer } from './PersonalStyleDrawer';
import { LearningTelemetryPanel } from './LearningTelemetryPanel';
import { DEFAULT_STYLE_WEIGHTS, StyleWeights } from '@/lib/chess-eval';
import {
  buildOpeningBookFromPgn,
  DEFAULT_PERSONAL_PGN,
} from '@/lib/pgn-book';
import { StockfishClient } from '@/lib/stockfish-client';
import type { LearningStats } from '@/lib/learning-db';
import type { PersonalBotResponse } from '@/workers/personal-bot.worker';

interface EngineTelemetry {
  source: string;
  detail: string;
  evalText?: string;
}

interface PendingPromotion {
  from: Square;
  to: Square;
}

export function ChessArena() {
  const [selectedBot, setSelectedBot] = useState<BotMode>('personal');
  const [playerColor, setPlayerColor] = useState<'w' | 'b'>('w');
  const [boardOrientation, setBoardOrientation] = useState<'white' | 'black'>('white');

  // Chess game state
  const chessRef = useRef(new Chess());
  const gameSessionRef = useRef(0);
  const recordedSessionRef = useRef<number | null>(null);
  const botMoveLogRef = useRef<Array<{ fen: string; moveUci: string }>>([]);

  const [fen, setFen] = useState<string>(() => chessRef.current.fen());
  const [moveHistory, setMoveHistory] = useState<string[]>([]);
  const [lastMove, setLastMove] = useState<{ from: string; to: string } | null>(null);
  const [selectedSquare, setSelectedSquare] = useState<Square | null>(null);
  const [pendingPromotion, setPendingPromotion] = useState<PendingPromotion | null>(null);
  const [isThinking, setIsThinking] = useState(false);
  const [gameOverText, setGameOverText] = useState<string | null>(null);
  const [copiedPgn, setCopiedPgn] = useState(false);
  const [telemetry, setTelemetry] = useState<EngineTelemetry>({
    source: 'Ready',
    detail: 'Make a move to start the match.',
  });

  // Bot 1: Personal Style & PGN Book
  const [personalDepth, setPersonalDepth] = useState(3);
  const [personalRandomness, setPersonalRandomness] = useState(30);
  const [styleWeights, setStyleWeights] = useState<StyleWeights>(DEFAULT_STYLE_WEIGHTS);
  const [pgnText, setPgnText] = useState(DEFAULT_PERSONAL_PGN);
  const { book: openingBook, summary: bookSummary } = useMemo(
    () => buildOpeningBookFromPgn(pgnText, 22),
    [pgnText]
  );

  // Bot 2: Learning AI Stats
  const [learningStats, setLearningStats] = useState<LearningStats | null>(null);
  const [loadingStats, setLoadingStats] = useState(false);

  // Workers
  const personalWorkerRef = useRef<Worker | null>(null);
  const stockfishRef = useRef<StockfishClient | null>(null);

  const fetchLearningStats = useCallback(async () => {
    setLoadingStats(true);
    try {
      const res = await fetch('/api/learning/stats');
      if (res.ok) {
        const data = (await res.json()) as LearningStats;
        setLearningStats(data);
      }
    } catch (err) {
      console.error('Failed to load learning stats:', err);
    } finally {
      setLoadingStats(false);
    }
  }, []);

  useEffect(() => {
    fetchLearningStats();
  }, [fetchLearningStats]);

  // Initialize Personal Bot Web Worker
  useEffect(() => {
    const worker = new Worker(
      new URL('../workers/personal-bot.worker.ts', import.meta.url)
    );
    personalWorkerRef.current = worker;
    return () => {
      worker.terminate();
      personalWorkerRef.current = null;
    };
  }, []);

  // Initialize Stockfish Client lazily and clean up on unmount
  useEffect(() => {
    stockfishRef.current = new StockfishClient();
    return () => {
      stockfishRef.current?.terminate();
      stockfishRef.current = null;
    };
  }, []);

  const recordLearningGame = useCallback(
    async (
      outcome: 'win' | 'loss' | 'draw',
      reason: string,
      sessionAtEnd: number
    ) => {
      if (selectedBot !== 'learning') return;
      if (recordedSessionRef.current === sessionAtEnd) return;
      recordedSessionRef.current = sessionAtEnd;

      const botColor = playerColor === 'w' ? 'b' : 'w';
      try {
        const res = await fetch('/api/learning/record', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            botColor,
            outcome,
            reason,
            moves: botMoveLogRef.current,
            pgn: chessRef.current.pgn(),
          }),
        });
        if (res.ok) {
          const data = await res.json();
          if (data.stats) setLearningStats(data.stats);
        }
      } catch (err) {
        console.error('Failed to record game outcome:', err);
      }
    },
    [playerColor, selectedBot]
  );

  const evaluateGameState = useCallback(
    (sessionId: number): boolean => {
      const chess = chessRef.current;
      if (!chess.isGameOver()) return false;

      let status = 'Game Over';
      let botOutcome: 'win' | 'loss' | 'draw' = 'draw';
      let reason = 'draw';

      if (chess.isCheckmate()) {
        const winner = chess.turn() === 'w' ? 'b' : 'w';
        const playerWon = winner === playerColor;
        status = playerWon
          ? 'Checkmate — You win!'
          : 'Checkmate — Engine wins!';
        botOutcome = playerWon ? 'loss' : 'win';
        reason = 'checkmate';
      } else if (chess.isStalemate()) {
        status = 'Draw by stalemate';
        reason = 'stalemate';
      } else if (chess.isThreefoldRepetition()) {
        status = 'Draw by threefold repetition';
        reason = 'repetition';
      } else if (chess.isInsufficientMaterial()) {
        status = 'Draw by insufficient material';
        reason = 'insufficient';
      } else if (chess.isDraw()) {
        status = 'Draw by 50-move rule';
        reason = 'fifty_move';
      }

      setGameOverText(status);
      recordLearningGame(botOutcome, reason, sessionId);
      return true;
    },
    [playerColor, recordLearningGame]
  );

  const applyUciMove = useCallback(
    (uci: string, sessionId: number): boolean => {
      if (sessionId !== gameSessionRef.current) return false;
      const chess = chessRef.current;
      const from = uci.slice(0, 2);
      const to = uci.slice(2, 4);
      const promotion = uci.slice(4) || undefined;

      try {
        const fenBefore = chess.fen();
        const move = chess.move({ from, to, promotion });
        if (!move) return false;

        botMoveLogRef.current.push({ fen: fenBefore, moveUci: uci });
        setFen(chess.fen());
        setMoveHistory(chess.history());
        setLastMove({ from: move.from, to: move.to });
        setSelectedSquare(null);
        evaluateGameState(sessionId);
        return true;
      } catch {
        return false;
      }
    },
    [evaluateGameState]
  );

  const triggerBotMove = useCallback(async () => {
    const chess = chessRef.current;
    if (chess.isGameOver()) return;
    if (chess.turn() === playerColor) return;

    const sessionId = gameSessionRef.current;
    const currentFen = chess.fen();
    setIsThinking(true);

    try {
      if (selectedBot === 'personal') {
        const worker = personalWorkerRef.current;
        if (!worker) throw new Error('Personal bot worker not ready');

        const result = await new Promise<PersonalBotResponse>((resolve) => {
          const reqId = `${sessionId}-${Date.now()}`;
          const handler = (e: MessageEvent<PersonalBotResponse>) => {
            if (e.data.id === reqId) {
              worker.removeEventListener('message', handler);
              resolve(e.data);
            }
          };
          worker.addEventListener('message', handler);
          worker.postMessage({
            id: reqId,
            fen: currentFen,
            depth: personalDepth,
            randomnessCp: personalRandomness,
            weights: styleWeights,
            book: openingBook,
          });
        });

        if (sessionId !== gameSessionRef.current) return;
        if (result.moveUci) {
          applyUciMove(result.moveUci, sessionId);
          setTelemetry({
            source:
              result.source === 'opening_book'
                ? 'PGN Opening Book'
                : `Negamax Depth ${personalDepth}`,
            detail:
              result.source === 'opening_book' && result.bookInfo
                ? `Played ${result.san} (${result.bookInfo.weight}/${result.bookInfo.totalWeight} book weight)`
                : `Played ${result.san} • ${result.nodes} nodes • ±${personalRandomness} cp`,
            evalText:
              result.source === 'opening_book'
                ? 'Book'
                : `${(result.scoreCp / 100).toFixed(2)}`,
          });
        }
      } else if (selectedBot === 'learning') {
        setTelemetry({
          source: 'SQLite + UCB1',
          detail: 'Querying learned Q-values and running adaptive search...',
        });
        const res = await fetch('/api/learning/move', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ fen: currentFen }),
        });

        if (sessionId !== gameSessionRef.current) return;
        if (!res.ok) throw new Error('Learning API error');

        const data = await res.json();
        if (data.moveUci) {
          applyUciMove(data.moveUci, sessionId);
          const t = data.telemetry;
          setTelemetry({
            source: t.explorationMode ? 'UCB1 Exploration' : 'Q-Value Memory',
            detail: `Played ${data.san} • Depth ${t.effectiveDepth} • Q=${t.selectedQValue.toFixed(2)} (${t.selectedVisits} visits)`,
            evalText: `${t.experienceLevel}% XP`,
          });
        }
      } else if (selectedBot === 'impossible') {
        const client = stockfishRef.current;
        if (!client) throw new Error('Stockfish client not ready');

        const result = await client.findBestMove(currentFen, 1100, (info) => {
          if (sessionId !== gameSessionRef.current) return;
          const evalStr =
            info.mateIn !== undefined
              ? `M${Math.abs(info.mateIn)}`
              : info.scoreCp !== undefined
                ? `${(info.scoreCp / 100).toFixed(2)}`
                : '...';
          setTelemetry({
            source: `Stockfish 19 WASM`,
            detail: `Depth ${info.depth} • ${(info.nps ?? 0).toLocaleString()} nps`,
            evalText: evalStr,
          });
        });

        if (sessionId !== gameSessionRef.current) return;
        if (result.moveUci) {
          applyUciMove(result.moveUci, sessionId);
        }
      }
    } catch (err) {
      console.error('Bot move failed:', err);
      if (sessionId === gameSessionRef.current) {
        setTelemetry({
          source: 'Engine Error',
          detail: err instanceof Error ? err.message : 'Failed to compute move',
        });
      }
    } finally {
      if (sessionId === gameSessionRef.current) {
        setIsThinking(false);
      }
    }
  }, [
    applyUciMove,
    openingBook,
    personalDepth,
    personalRandomness,
    playerColor,
    selectedBot,
    styleWeights,
  ]);

  // Trigger bot move whenever it's the bot's turn
  useEffect(() => {
    const chess = chessRef.current;
    if (!chess.isGameOver() && chess.turn() !== playerColor && !isThinking) {
      const timer = setTimeout(() => {
        triggerBotMove();
      }, 150);
      return () => clearTimeout(timer);
    }
  }, [fen, playerColor, isThinking, triggerBotMove]);

  const startNewGame = useCallback(
    (newPlayerColor: 'w' | 'b' = playerColor, newBot: BotMode = selectedBot) => {
      gameSessionRef.current += 1;
      recordedSessionRef.current = null;
      botMoveLogRef.current = [];
      stockfishRef.current?.stop();

      chessRef.current = new Chess();
      setFen(chessRef.current.fen());
      setMoveHistory([]);
      setLastMove(null);
      setSelectedSquare(null);
      setPendingPromotion(null);
      setIsThinking(false);
      setGameOverText(null);
      setPlayerColor(newPlayerColor);
      setBoardOrientation(newPlayerColor === 'w' ? 'white' : 'black');

      const botDef = BOT_DEFINITIONS.find((b) => b.id === newBot);
      setTelemetry({
        source: botDef?.name ?? 'Ready',
        detail:
          newPlayerColor === 'w'
            ? 'Your move as White.'
            : 'Engine is thinking as White...',
      });
    },
    [playerColor, selectedBot]
  );

  const handleSelectBot = (mode: BotMode) => {
    if (mode === selectedBot) return;
    setSelectedBot(mode);
    startNewGame(playerColor, mode);
  };

  const tryPlayerMove = (
    from: Square,
    to: Square,
    promotion?: 'q' | 'r' | 'b' | 'n'
  ): boolean => {
    const chess = chessRef.current;
    if (isThinking || chess.isGameOver() || chess.turn() !== playerColor) {
      return false;
    }

    // Check if this move is a pawn promotion without a chosen piece yet
    const piece = chess.get(from);
    const isPromotionRank =
      piece?.type === 'p' &&
      ((piece.color === 'w' && to[1] === '8') ||
        (piece.color === 'b' && to[1] === '1'));

    if (isPromotionRank && !promotion) {
      const legalMoves = chess.moves({ square: from, verbose: true });
      if (legalMoves.some((m) => m.to === to)) {
        setPendingPromotion({ from, to });
        return false;
      }
    }

    try {
      const move = chess.move({ from, to, promotion: promotion ?? 'q' });
      if (!move) return false;

      setFen(chess.fen());
      setMoveHistory(chess.history());
      setLastMove({ from: move.from, to: move.to });
      setSelectedSquare(null);
      setPendingPromotion(null);
      evaluateGameState(gameSessionRef.current);
      return true;
    } catch {
      return false;
    }
  };

  const handleSquareClick = ({ square }: { square: string }) => {
    const sq = square as Square;
    const chess = chessRef.current;
    if (isThinking || chess.isGameOver() || chess.turn() !== playerColor) {
      return;
    }

    if (selectedSquare) {
      if (selectedSquare === sq) {
        setSelectedSquare(null);
        return;
      }
      const moved = tryPlayerMove(selectedSquare, sq);
      if (moved) return;
    }

    const piece = chess.get(sq);
    if (piece && piece.color === playerColor) {
      setSelectedSquare(sq);
    } else {
      setSelectedSquare(null);
    }
  };

  const handleUndo = () => {
    if (isThinking || selectedBot === 'impossible') return;
    const chess = chessRef.current;
    if (chess.history().length < 2 && chess.turn() === playerColor) return;

    // Undo bot move + player move
    chess.undo();
    if (chess.turn() !== playerColor) {
      chess.undo();
    }
    setFen(chess.fen());
    setMoveHistory(chess.history());
    setLastMove(null);
    setSelectedSquare(null);
    setGameOverText(null);
  };

  const handleResign = () => {
    if (gameOverText || chessRef.current.isGameOver()) return;
    setGameOverText('You resigned — Engine wins!');
    recordLearningGame('win', 'resign', gameSessionRef.current);
  };

  const handleResetLearningMemory = async () => {
    const res = await fetch('/api/learning/reset', { method: 'POST' });
    if (res.ok) {
      const data = await res.json();
      setLearningStats(data.stats);
    }
  };

  const handleCopyPgn = async () => {
    await navigator.clipboard.writeText(chessRef.current.pgn());
    setCopiedPgn(true);
    setTimeout(() => setCopiedPgn(false), 1500);
  };

  // Compute square highlights (selected square, legal moves, last move, check)
  const squareStyles = useMemo(() => {
    const styles: Record<string, React.CSSProperties> = {};
    const chess = new Chess(fen);

    if (lastMove) {
      styles[lastMove.from] = { backgroundColor: 'rgba(250, 204, 21, 0.22)' };
      styles[lastMove.to] = { backgroundColor: 'rgba(250, 204, 21, 0.30)' };
    }

    if (selectedSquare) {
      styles[selectedSquare] = { backgroundColor: 'rgba(56, 189, 248, 0.35)' };
      const moves = chess.moves({ square: selectedSquare, verbose: true });
      for (const m of moves) {
        styles[m.to] = m.captured
          ? {
              background:
                'radial-gradient(circle, transparent 58%, rgba(56, 189, 248, 0.6) 62%)',
            }
          : {
              background:
                'radial-gradient(circle, rgba(56, 189, 248, 0.55) 22%, transparent 25%)',
            };
      }
    }

    if (chess.inCheck()) {
      const board = chess.board();
      const turn = chess.turn();
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          const p = board[r][c];
          if (p?.type === 'k' && p.color === turn) {
            const sq = `${'abcdefgh'[c]}${8 - r}`;
            styles[sq] = {
              background:
                'radial-gradient(circle, rgba(244, 63, 94, 0.85) 0%, rgba(244, 63, 94, 0.35) 70%, transparent 100%)',
            };
          }
        }
      }
    }

    return styles;
  }, [fen, lastMove, selectedSquare]);

  // Format move history into numbered pairs
  const movePairs = useMemo(() => {
    const pairs: Array<{ num: number; white: string; black?: string }> = [];
    for (let i = 0; i < moveHistory.length; i += 2) {
      pairs.push({
        num: i / 2 + 1,
        white: moveHistory[i],
        black: moveHistory[i + 1],
      });
    }
    return pairs;
  }, [moveHistory]);

  const activeBotDef = BOT_DEFINITIONS.find((b) => b.id === selectedBot)!;

  return (
    <div className="max-w-7xl mx-auto w-full px-4 py-6 space-y-6">
      {/* Header */}
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-zinc-800/80 pb-4">
        <div>
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-emerald-400" />
            <h1 className="text-xl font-bold tracking-tight text-zinc-100">
              TriMind Chess Arena
            </h1>
          </div>
          <p className="text-xs text-zinc-400 mt-0.5">
            Three distinct AI architectures — Personal PGN Clone, Adaptive SQLite
            Learner, and Stockfish 19 WASM.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => startNewGame('w')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer transition-colors ${
              playerColor === 'w'
                ? 'bg-zinc-100 text-zinc-950 border-zinc-100'
                : 'bg-zinc-900 text-zinc-300 border-zinc-800 hover:border-zinc-700'
            }`}
          >
            Play White
          </button>
          <button
            type="button"
            onClick={() => startNewGame('b')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer transition-colors ${
              playerColor === 'b'
                ? 'bg-zinc-100 text-zinc-950 border-zinc-100'
                : 'bg-zinc-900 text-zinc-300 border-zinc-800 hover:border-zinc-700'
            }`}
          >
            Play Black
          </button>
        </div>
      </header>

      {/* 3-Bot Selector */}
      <BotSelector selectedBot={selectedBot} onSelectBot={handleSelectBot} />

      {/* Main Arena Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left / Center: Chessboard */}
        <div className="lg:col-span-7 flex flex-col items-center space-y-3">
          {/* Engine Telemetry Strip */}
          <div className="w-full max-w-[560px] flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-900/70 px-3.5 py-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <Activity
                className={`w-4 h-4 shrink-0 ${
                  isThinking ? 'animate-pulse text-amber-400' : activeBotDef.accentClass
                }`}
              />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-zinc-200 flex items-center gap-2">
                  <span>{telemetry.source}</span>
                  {isThinking && (
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30">
                      Thinking...
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-zinc-400 truncate">
                  {telemetry.detail}
                </div>
              </div>
            </div>

            {telemetry.evalText && (
              <div className="text-xs font-mono font-semibold px-2.5 py-1 rounded-lg bg-zinc-950 border border-zinc-800 text-zinc-200 shrink-0 ml-2">
                {telemetry.evalText}
              </div>
            )}
          </div>

          {/* Board Container */}
          <div className="relative w-full max-w-[560px] aspect-square rounded-xl overflow-hidden border border-zinc-800 shadow-2xl">
            <Chessboard
              options={{
                position: fen,
                boardOrientation,
                onPieceDrop: ({ sourceSquare, targetSquare }) => {
                  if (!targetSquare) return false;
                  return tryPlayerMove(
                    sourceSquare as Square,
                    targetSquare as Square
                  );
                },
                onSquareClick: handleSquareClick,
                squareStyles,
                darkSquareStyle: { backgroundColor: '#273549' },
                lightSquareStyle: { backgroundColor: '#cbd5e1' },
                animationDurationInMs: 180,
              }}
            />

            {/* Promotion Picker Overlay */}
            {pendingPromotion && (
              <div className="absolute inset-0 bg-zinc-950/75 backdrop-blur-xs flex items-center justify-center z-20">
                <div className="bg-zinc-900 border border-zinc-700 rounded-xl p-4 shadow-2xl space-y-3 text-center">
                  <div className="text-xs font-semibold text-zinc-200">
                    Choose Promotion Piece
                  </div>
                  <div className="flex gap-2">
                    {(['q', 'r', 'b', 'n'] as const).map((p) => (
                      <button
                        key={p}
                        type="button"
                        onClick={() =>
                          tryPlayerMove(
                            pendingPromotion.from,
                            pendingPromotion.to,
                            p
                          )
                        }
                        className="w-12 h-12 rounded-lg bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-lg font-bold uppercase text-zinc-100 cursor-pointer"
                      >
                        {p}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Game Over Banner Overlay */}
            {gameOverText && (
              <div className="absolute inset-x-4 bottom-4 bg-zinc-950/90 backdrop-blur-sm border border-zinc-700 rounded-xl p-3.5 flex items-center justify-between shadow-2xl z-10">
                <div>
                  <div className="text-sm font-bold text-zinc-100">
                    {gameOverText}
                  </div>
                  {selectedBot === 'learning' && (
                    <div className="text-[11px] text-emerald-400">
                      Outcome saved to SQLite — Q-values updated!
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => startNewGame(playerColor)}
                  className="px-3 py-1.5 rounded-lg bg-emerald-500 text-zinc-950 text-xs font-semibold hover:bg-emerald-400 cursor-pointer transition-colors"
                >
                  Play Again
                </button>
              </div>
            )}
          </div>

          {/* Board Action Bar */}
          <div className="w-full max-w-[560px] flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => startNewGame(playerColor)}
                className="px-3 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs font-medium text-zinc-200 flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                New Game
              </button>
              <button
                type="button"
                onClick={() =>
                  setBoardOrientation((o) => (o === 'white' ? 'black' : 'white'))
                }
                className="px-3 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs font-medium text-zinc-200 flex items-center gap-1.5 cursor-pointer"
              >
                <ArrowLeftRight className="w-3.5 h-3.5" />
                Flip
              </button>
              {selectedBot !== 'impossible' && (
                <button
                  type="button"
                  onClick={handleUndo}
                  disabled={isThinking || moveHistory.length < 2}
                  className="px-3 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs font-medium text-zinc-200 flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <Undo2 className="w-3.5 h-3.5" />
                  Undo
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopyPgn}
                className="px-3 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs font-medium text-zinc-200 flex items-center gap-1.5 cursor-pointer"
              >
                {copiedPgn ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    PGN
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={handleResign}
                disabled={Boolean(gameOverText) || moveHistory.length === 0}
                className="px-3 py-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-xs font-medium text-rose-300 flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <Flag className="w-3.5 h-3.5" />
                Resign
              </button>
            </div>
          </div>
        </div>

        {/* Right: Move History & Bot-Specific Controls */}
        <div className="lg:col-span-5 space-y-4">
          {/* Bot-Specific Panel */}
          {selectedBot === 'personal' && (
            <PersonalStyleDrawer
              depth={personalDepth}
              randomnessCp={personalRandomness}
              weights={styleWeights}
              pgnText={pgnText}
              bookSummary={bookSummary}
              onChangeDepth={setPersonalDepth}
              onChangeRandomness={setPersonalRandomness}
              onChangeWeights={setStyleWeights}
              onApplyPgn={setPgnText}
            />
          )}

          {selectedBot === 'learning' && (
            <LearningTelemetryPanel
              stats={learningStats}
              loading={loadingStats}
              onResetMemory={handleResetLearningMemory}
            />
          )}

          {selectedBot === 'impossible' && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/5 p-4 space-y-2">
              <h3 className="text-sm font-semibold text-rose-300">
                Stockfish 19 WASM — Full Strength
              </h3>
              <p className="text-xs text-zinc-400 leading-relaxed">
                Running locally in your browser via single-threaded WebAssembly
                with Skill Level 20, NNUE evaluation, Alpha-Beta pruning,
                Zobrist transposition tables, and Quiescence search.
              </p>
            </div>
          )}

          {/* Move History */}
          <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-zinc-100">
                Move History
              </h3>
              <span className="text-xs font-mono text-zinc-500">
                {moveHistory.length} plies
              </span>
            </div>

            {movePairs.length === 0 ? (
              <div className="text-xs text-zinc-500 py-6 text-center">
                No moves played yet.
              </div>
            ) : (
              <div className="max-h-64 overflow-y-auto pr-1 space-y-1">
                {movePairs.map((pair) => (
                  <div
                    key={pair.num}
                    className="grid grid-cols-12 text-xs font-mono py-1 px-2 rounded hover:bg-zinc-800/50"
                  >
                    <span className="col-span-2 text-zinc-500">{pair.num}.</span>
                    <span className="col-span-5 text-zinc-200">{pair.white}</span>
                    <span className="col-span-5 text-zinc-300">
                      {pair.black ?? ''}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
