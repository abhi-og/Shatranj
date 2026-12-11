'use client';

import { Brain, Cpu, UserCheck } from 'lucide-react';

export type BotMode = 'personal' | 'learning' | 'impossible';

export interface BotDefinition {
  id: BotMode;
  name: string;
  subtitle: string;
  badge: string;
  description: string;
  techStack: string;
  accentClass: string;
  activeBorder: string;
  icon: React.ComponentType<{ className?: string }>;
}

export const BOT_DEFINITIONS: BotDefinition[] = [
  {
    id: 'personal',
    name: 'Play With Me',
    subtitle: 'Personal Style Clone',
    badge: 'Client Web Worker',
    description:
      'Emulates your opening repertoire from .pgn history with calibrated depth (2–4) and ±30 cp human-like variance.',
    techStack: 'PGN Opening Book • Tuned Eval • Negamax',
    accentClass: 'text-sky-400',
    activeBorder: 'border-sky-500/70 bg-sky-500/10 shadow-[0_0_25px_-5px_rgba(56,189,248,0.25)]',
    icon: UserCheck,
  },
  {
    id: 'learning',
    name: 'The Learning AI',
    subtitle: 'Adaptive Experience Bot',
    badge: 'SQLite + Q-Learning',
    description:
      'Starts weak and noisy, then improves after every game by updating Q-values & UCB1 scores in a shared database.',
    techStack: 'Node SQLite • UCB1 Exploration • TD Updates',
    accentClass: 'text-emerald-400',
    activeBorder: 'border-emerald-500/70 bg-emerald-500/10 shadow-[0_0_25px_-5px_rgba(16,185,129,0.25)]',
    icon: Brain,
  },
  {
    id: 'impossible',
    name: 'Impossible to Beat',
    subtitle: 'Pure Math Engine',
    badge: 'Stockfish 19 WASM',
    description:
      '3500+ Elo grandmaster-crushing engine powered by NNUE, Alpha-Beta, Zobrist Hashing, and Quiescence Search.',
    techStack: 'WebAssembly • Skill 20 • Deterministic Tree',
    accentClass: 'text-rose-400',
    activeBorder: 'border-rose-500/70 bg-rose-500/10 shadow-[0_0_25px_-5px_rgba(244,63,94,0.25)]',
    icon: Cpu,
  },
];

interface BotSelectorProps {
  selectedBot: BotMode;
  onSelectBot: (mode: BotMode) => void;
  disabled?: boolean;
}

export function BotSelector({
  selectedBot,
  onSelectBot,
  disabled = false,
}: BotSelectorProps) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
      {BOT_DEFINITIONS.map((bot) => {
        const Icon = bot.icon;
        const isActive = selectedBot === bot.id;

        return (
          <button
            key={bot.id}
            type="button"
            disabled={disabled}
            onClick={() => onSelectBot(bot.id)}
            className={`group text-left rounded-xl border p-4 transition-all duration-200 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
              isActive
                ? bot.activeBorder
                : 'border-zinc-800 bg-zinc-900/60 hover:border-zinc-700 hover:bg-zinc-900'
            }`}
          >
            <div className="flex items-start justify-between gap-2 mb-2">
              <div className="flex items-center gap-2.5">
                <div
                  className={`p-2 rounded-lg bg-zinc-950/80 border border-zinc-800 ${bot.accentClass}`}
                >
                  <Icon className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-semibold text-sm text-zinc-100 leading-tight">
                    {bot.name}
                  </h3>
                  <p className="text-xs text-zinc-400">{bot.subtitle}</p>
                </div>
              </div>
              <span
                className={`text-[10px] font-mono px-2 py-0.5 rounded-full border border-zinc-800 bg-zinc-950/80 ${bot.accentClass}`}
              >
                {bot.badge}
              </span>
            </div>
            <p className="text-xs text-zinc-400 leading-relaxed mb-2.5">
              {bot.description}
            </p>
            <div className="text-[11px] font-mono text-zinc-500">
              {bot.techStack}
            </div>
          </button>
        );
      })}
    </div>
  );
}
