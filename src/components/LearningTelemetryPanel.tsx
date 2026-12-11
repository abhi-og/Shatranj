'use client';

import { Brain, Database, Trash2, TrendingUp } from 'lucide-react';
import type { LearningStats } from '@/lib/learning-db';

interface LearningTelemetryPanelProps {
  stats: LearningStats | null;
  loading: boolean;
  onResetMemory: () => void;
}

export function LearningTelemetryPanel({
  stats,
  loading,
  onResetMemory,
}: LearningTelemetryPanelProps) {
  if (!stats) {
    return (
      <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4 text-xs text-zinc-400">
        {loading ? 'Loading SQLite learning memory...' : 'No telemetry available.'}
      </div>
    );
  }

  const winRate =
    stats.totalGames > 0
      ? Math.round((stats.wins / stats.totalGames) * 100)
      : 0;

  return (
    <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4 space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Brain className="w-4 h-4 text-emerald-400" />
          <h3 className="text-sm font-semibold text-zinc-100">
            Shared SQLite Learning Memory
          </h3>
        </div>
        <button
          type="button"
          onClick={onResetMemory}
          title="Clear learned games & Q-values"
          className="text-xs text-zinc-500 hover:text-rose-400 flex items-center gap-1 cursor-pointer transition-colors"
        >
          <Trash2 className="w-3.5 h-3.5" />
          Reset
        </button>
      </div>

      {/* Experience Progress */}
      <div className="space-y-1.5">
        <div className="flex justify-between text-xs">
          <span className="text-zinc-400">Bot Experience Level</span>
          <span className="font-mono text-emerald-400">
            {stats.experienceLevel}% (Depth {stats.effectiveDepth}, ±{stats.randomnessCp} cp)
          </span>
        </div>
        <div className="h-2 rounded-full bg-zinc-950 border border-zinc-800 overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-emerald-600 to-emerald-400 transition-all duration-500"
            style={{ width: `${Math.max(4, stats.experienceLevel)}%` }}
          />
        </div>
      </div>

      {/* Key Metrics */}
      <div className="grid grid-cols-3 gap-2">
        <div className="rounded-lg bg-zinc-950/70 border border-zinc-800/80 p-2.5">
          <div className="text-[10px] uppercase tracking-wider text-zinc-500">
            Games
          </div>
          <div className="text-base font-mono font-semibold text-zinc-100">
            {stats.totalGames}
          </div>
          <div className="text-[11px] text-zinc-400">
            {stats.wins}W / {stats.draws}D / {stats.losses}L
          </div>
        </div>
        <div className="rounded-lg bg-zinc-950/70 border border-zinc-800/80 p-2.5">
          <div className="text-[10px] uppercase tracking-wider text-zinc-500">
            Bot Win Rate
          </div>
          <div className="text-base font-mono font-semibold text-emerald-400">
            {winRate}%
          </div>
          <div className="text-[11px] text-zinc-400">vs. players</div>
        </div>
        <div className="rounded-lg bg-zinc-950/70 border border-zinc-800/80 p-2.5">
          <div className="text-[10px] uppercase tracking-wider text-zinc-500">
            Positions
          </div>
          <div className="text-base font-mono font-semibold text-zinc-100">
            {stats.uniquePositions}
          </div>
          <div className="text-[11px] text-zinc-400">
            {stats.uniqueMovePairs} moves
          </div>
        </div>
      </div>

      {/* Top Learned Moves */}
      {stats.topMoves.length > 0 && (
        <div className="space-y-1.5 pt-1 border-t border-zinc-800">
          <div className="flex items-center gap-1.5 text-xs text-zinc-400">
            <TrendingUp className="w-3.5 h-3.5 text-emerald-400" />
            <span>Top Reinforced Moves (Q-Value)</span>
          </div>
          <div className="max-h-28 overflow-y-auto space-y-1 pr-1">
            {stats.topMoves.slice(0, 5).map((m, idx) => (
              <div
                key={`${m.fen_key}-${m.move_uci}-${idx}`}
                className="flex items-center justify-between text-[11px] font-mono bg-zinc-950/60 rounded px-2 py-1 border border-zinc-800/60"
              >
                <span className="text-zinc-200">{m.move_uci}</span>
                <span className="text-zinc-500">{m.visits} visits</span>
                <span
                  className={
                    m.q_value >= 0 ? 'text-emerald-400' : 'text-rose-400'
                  }
                >
                  Q={m.q_value >= 0 ? '+' : ''}
                  {m.q_value.toFixed(2)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {stats.totalGames === 0 && (
        <div className="flex items-center gap-2 text-xs text-zinc-400 bg-zinc-950/50 border border-zinc-800/70 rounded-lg p-2.5">
          <Database className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>
            Memory is fresh! Play a full game to teach the bot its first
            positions.
          </span>
        </div>
      )}
    </div>
  );
}
