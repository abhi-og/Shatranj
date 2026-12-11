'use client';

import { useState } from 'react';
import { BookOpen, Sliders, Upload, RotateCcw, Check } from 'lucide-react';
import { StyleWeights, DEFAULT_STYLE_WEIGHTS } from '@/lib/chess-eval';
import { DEFAULT_PERSONAL_PGN, OpeningBookSummary } from '@/lib/pgn-book';

interface PersonalStyleDrawerProps {
  depth: number;
  randomnessCp: number;
  weights: StyleWeights;
  pgnText: string;
  bookSummary: OpeningBookSummary;
  onChangeDepth: (d: number) => void;
  onChangeRandomness: (cp: number) => void;
  onChangeWeights: (w: StyleWeights) => void;
  onApplyPgn: (pgn: string) => void;
}

export function PersonalStyleDrawer({
  depth,
  randomnessCp,
  weights,
  pgnText,
  bookSummary,
  onChangeDepth,
  onChangeRandomness,
  onChangeWeights,
  onApplyPgn,
}: PersonalStyleDrawerProps) {
  const [draftPgn, setDraftPgn] = useState(pgnText);
  const [savedFlash, setSavedFlash] = useState(false);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setDraftPgn(text);
    onApplyPgn(text);
    setSavedFlash(true);
    setTimeout(() => setSavedFlash(false), 1800);
  };

  const handleSavePgn = () => {
    onApplyPgn(draftPgn);
    setSavedFlash(true);
    setTimeout(() => setSavedFlash(false), 1800);
  };

  const handleResetDefault = () => {
    setDraftPgn(DEFAULT_PERSONAL_PGN);
    onApplyPgn(DEFAULT_PERSONAL_PGN);
    onChangeWeights(DEFAULT_STYLE_WEIGHTS);
    onChangeDepth(3);
    onChangeRandomness(30);
  };

  return (
    <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4 space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Sliders className="w-4 h-4 text-sky-400" />
          <h3 className="text-sm font-semibold text-zinc-100">
            Personal Style &amp; Opening Book
          </h3>
        </div>
        <button
          type="button"
          onClick={handleResetDefault}
          className="text-xs text-zinc-400 hover:text-zinc-200 flex items-center gap-1 cursor-pointer"
        >
          <RotateCcw className="w-3 h-3" />
          Reset defaults
        </button>
      </div>

      {/* Search calibration */}
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1">
          <div className="flex justify-between text-xs">
            <span className="text-zinc-400">Search Depth</span>
            <span className="font-mono text-sky-400">Depth {depth}</span>
          </div>
          <input
            type="range"
            min={2}
            max={4}
            step={1}
            value={depth}
            onChange={(e) => onChangeDepth(Number(e.target.value))}
            className="w-full accent-sky-400 cursor-pointer"
          />
        </div>
        <div className="space-y-1">
          <div className="flex justify-between text-xs">
            <span className="text-zinc-400">Human Variance</span>
            <span className="font-mono text-sky-400">±{randomnessCp} cp</span>
          </div>
          <input
            type="range"
            min={0}
            max={60}
            step={5}
            value={randomnessCp}
            onChange={(e) => onChangeRandomness(Number(e.target.value))}
            className="w-full accent-sky-400 cursor-pointer"
          />
        </div>
      </div>

      {/* Playstyle Weights */}
      <div className="grid grid-cols-2 gap-3 pt-1">
        {(
          [
            ['aggression', 'Aggression'],
            ['kingSafety', 'King Safety'],
            ['mobility', 'Piece Mobility'],
            ['centerControl', 'Center Control'],
          ] as Array<[keyof StyleWeights, string]>
        ).map(([key, label]) => (
          <div key={key} className="space-y-1">
            <div className="flex justify-between text-xs">
              <span className="text-zinc-400">{label}</span>
              <span className="font-mono text-zinc-200">
                {weights[key].toFixed(2)}x
              </span>
            </div>
            <input
              type="range"
              min={0.5}
              max={2.0}
              step={0.05}
              value={weights[key]}
              onChange={(e) =>
                onChangeWeights({
                  ...weights,
                  [key]: Number(e.target.value),
                })
              }
              className="w-full accent-sky-400 cursor-pointer"
            />
          </div>
        ))}
      </div>

      {/* PGN Opening Book */}
      <div className="pt-2 border-t border-zinc-800 space-y-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-xs text-zinc-300">
            <BookOpen className="w-3.5 h-3.5 text-sky-400" />
            <span>
              Book: <strong>{bookSummary.gamesParsed}</strong> games •{' '}
              <strong>{bookSummary.positionsIndexed}</strong> positions
            </span>
          </div>
          <label className="text-xs text-sky-400 hover:text-sky-300 flex items-center gap-1 cursor-pointer">
            <Upload className="w-3 h-3" />
            Upload .pgn
            <input
              type="file"
              accept=".pgn,.txt"
              onChange={handleFileUpload}
              className="hidden"
            />
          </label>
        </div>

        <textarea
          value={draftPgn}
          onChange={(e) => setDraftPgn(e.target.value)}
          rows={4}
          placeholder="Paste your .pgn game history here..."
          className="w-full rounded-lg border border-zinc-800 bg-zinc-950 p-2.5 text-[11px] font-mono text-zinc-300 focus:outline-none focus:border-sky-500/60 resize-y"
        />

        <div className="flex justify-end">
          <button
            type="button"
            onClick={handleSavePgn}
            className="px-3 py-1.5 rounded-lg bg-sky-500/20 border border-sky-500/40 text-sky-300 hover:bg-sky-500/30 text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            {savedFlash ? (
              <>
                <Check className="w-3.5 h-3.5" />
                Book Updated
              </>
            ) : (
              'Rebuild Opening Book'
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
