import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';

export interface PositionMoveRow {
  fen_key: string;
  move_uci: string;
  visits: number;
  wins: number;
  draws: number;
  losses: number;
  q_value: number;
  last_updated: string;
}

export interface GameRecordRow {
  id: number;
  bot_color: 'w' | 'b';
  outcome: 'win' | 'loss' | 'draw';
  reason: string;
  plies: number;
  created_at: string;
}

export interface LearningStats {
  totalGames: number;
  wins: number;
  draws: number;
  losses: number;
  uniquePositions: number;
  uniqueMovePairs: number;
  totalVisits: number;
  experienceLevel: number; // 0 to 100
  effectiveDepth: number;
  randomnessCp: number;
  recentGames: GameRecordRow[];
  topMoves: Array<{
    fen_key: string;
    move_uci: string;
    visits: number;
    wins: number;
    losses: number;
    q_value: number;
  }>;
}

let sqliteInstance: DatabaseSync | null = null;
let supabaseInstance: SupabaseClient | null = null;

export function normalizeFenKey(fen: string): string {
  return fen.trim().split(/\s+/).slice(0, 4).join(' ');
}

export function getExperienceParams(totalGames: number): {
  experienceLevel: number;
  effectiveDepth: number;
  randomnessCp: number;
  explorationConstant: number;
} {
  const experienceLevel = Math.min(100, Math.round((totalGames / 50) * 100));
  const effectiveDepth = totalGames < 5 ? 1 : totalGames < 20 ? 2 : 3;
  const randomnessCp = Math.max(15, Math.round(180 * Math.exp(-totalGames / 18)));
  const explorationConstant = Math.max(0.25, 1.4 * Math.exp(-totalGames / 35));

  return {
    experienceLevel,
    effectiveDepth,
    randomnessCp,
    explorationConstant,
  };
}

function getSupabaseClient(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;

  if (!supabaseInstance) {
    supabaseInstance = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return supabaseInstance;
}

function getSqliteDb(): DatabaseSync {
  if (sqliteInstance) return sqliteInstance;

  const dataDir = path.join(process.cwd(), 'data');
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }

  const dbPath = path.join(dataDir, 'learning.db');
  const db = new DatabaseSync(dbPath);

  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA synchronous = NORMAL;

    CREATE TABLE IF NOT EXISTS position_moves (
      fen_key TEXT NOT NULL,
      move_uci TEXT NOT NULL,
      visits INTEGER NOT NULL DEFAULT 0,
      wins INTEGER NOT NULL DEFAULT 0,
      draws INTEGER NOT NULL DEFAULT 0,
      losses INTEGER NOT NULL DEFAULT 0,
      q_value REAL NOT NULL DEFAULT 0.0,
      last_updated TEXT NOT NULL,
      PRIMARY KEY (fen_key, move_uci)
    );

    CREATE INDEX IF NOT EXISTS idx_position_moves_fen
      ON position_moves (fen_key);

    CREATE TABLE IF NOT EXISTS games (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      bot_color TEXT NOT NULL,
      outcome TEXT NOT NULL,
      reason TEXT NOT NULL,
      plies INTEGER NOT NULL,
      pgn TEXT,
      created_at TEXT NOT NULL
    );
  `);

  sqliteInstance = db;
  return db;
}

export async function getMovesForFen(fen: string): Promise<PositionMoveRow[]> {
  const fenKey = normalizeFenKey(fen);
  const sb = getSupabaseClient();

  if (sb) {
    const { data, error } = await sb
      .from('position_moves')
      .select('fen_key, move_uci, visits, wins, draws, losses, q_value, last_updated')
      .eq('fen_key', fenKey);

    if (error) throw new Error(`Supabase getMovesForFen error: ${error.message}`);
    return (data ?? []) as PositionMoveRow[];
  }

  const db = getSqliteDb();
  const stmt = db.prepare(
    `SELECT fen_key, move_uci, visits, wins, draws, losses, q_value, last_updated
     FROM position_moves
     WHERE fen_key = ?`
  );
  return stmt.all(fenKey) as unknown as PositionMoveRow[];
}

export async function getLearningStats(): Promise<LearningStats> {
  const sb = getSupabaseClient();

  if (sb) {
    const [gamesRes, recentRes, movesRes, topMovesRes] = await Promise.all([
      sb.from('games').select('outcome'),
      sb
        .from('games')
        .select('id, bot_color, outcome, reason, plies, created_at')
        .order('id', { ascending: false })
        .limit(10),
      sb.from('position_moves').select('fen_key, visits'),
      sb
        .from('position_moves')
        .select('fen_key, move_uci, visits, wins, losses, q_value')
        .gte('visits', 1)
        .order('visits', { ascending: false })
        .limit(8),
    ]);

    if (gamesRes.error) throw new Error(gamesRes.error.message);
    if (recentRes.error) throw new Error(recentRes.error.message);
    if (movesRes.error) throw new Error(movesRes.error.message);
    if (topMovesRes.error) throw new Error(topMovesRes.error.message);

    const allGames = gamesRes.data ?? [];
    const totalGames = allGames.length;
    let wins = 0;
    let draws = 0;
    let losses = 0;
    for (const g of allGames) {
      if (g.outcome === 'win') wins++;
      else if (g.outcome === 'draw') draws++;
      else if (g.outcome === 'loss') losses++;
    }

    const allMoves = movesRes.data ?? [];
    const uniquePositions = new Set(allMoves.map((m) => m.fen_key)).size;
    const uniqueMovePairs = allMoves.length;
    const totalVisits = allMoves.reduce((sum, m) => sum + (m.visits ?? 0), 0);
    const params = getExperienceParams(totalGames);

    return {
      totalGames,
      wins,
      draws,
      losses,
      uniquePositions,
      uniqueMovePairs,
      totalVisits,
      experienceLevel: params.experienceLevel,
      effectiveDepth: params.effectiveDepth,
      randomnessCp: params.randomnessCp,
      recentGames: (recentRes.data ?? []) as GameRecordRow[],
      topMoves: (topMovesRes.data ?? []) as LearningStats['topMoves'],
    };
  }

  const db = getSqliteDb();

  const gameAgg = db
    .prepare(
      `SELECT
        COUNT(*) as totalGames,
        COALESCE(SUM(CASE WHEN outcome = 'win' THEN 1 ELSE 0 END), 0) as wins,
        COALESCE(SUM(CASE WHEN outcome = 'draw' THEN 1 ELSE 0 END), 0) as draws,
        COALESCE(SUM(CASE WHEN outcome = 'loss' THEN 1 ELSE 0 END), 0) as losses
       FROM games`
    )
    .get() as {
    totalGames: number;
    wins: number;
    draws: number;
    losses: number;
  };

  const posAgg = db
    .prepare(
      `SELECT
        COUNT(DISTINCT fen_key) as uniquePositions,
        COUNT(*) as uniqueMovePairs,
        COALESCE(SUM(visits), 0) as totalVisits
       FROM position_moves`
    )
    .get() as {
    uniquePositions: number;
    uniqueMovePairs: number;
    totalVisits: number;
  };

  const recentGames = db
    .prepare(
      `SELECT id, bot_color, outcome, reason, plies, created_at
       FROM games
       ORDER BY id DESC
       LIMIT 10`
    )
    .all() as unknown as GameRecordRow[];

  const topMoves = db
    .prepare(
      `SELECT fen_key, move_uci, visits, wins, losses, q_value
       FROM position_moves
       WHERE visits >= 1
       ORDER BY visits DESC, ABS(q_value) DESC
       LIMIT 8`
    )
    .all() as unknown as LearningStats['topMoves'];

  const params = getExperienceParams(gameAgg.totalGames);

  return {
    totalGames: gameAgg.totalGames,
    wins: gameAgg.wins,
    draws: gameAgg.draws,
    losses: gameAgg.losses,
    uniquePositions: posAgg.uniquePositions,
    uniqueMovePairs: posAgg.uniqueMovePairs,
    totalVisits: posAgg.totalVisits,
    experienceLevel: params.experienceLevel,
    effectiveDepth: params.effectiveDepth,
    randomnessCp: params.randomnessCp,
    recentGames,
    topMoves,
  };
}

export async function recordGameOutcome(params: {
  botColor: 'w' | 'b';
  outcome: 'win' | 'loss' | 'draw';
  reason: string;
  moves: Array<{ fen: string; moveUci: string }>;
  pgn?: string;
}): Promise<LearningStats> {
  const now = new Date().toISOString();
  const baseReward =
    params.outcome === 'win' ? 1.0 : params.outcome === 'loss' ? -1.0 : 0.05;

  const sb = getSupabaseClient();

  if (sb) {
    const { error: gameErr } = await sb.from('games').insert({
      bot_color: params.botColor,
      outcome: params.outcome,
      reason: params.reason,
      plies: params.moves.length,
      pgn: params.pgn ?? null,
      created_at: now,
    });
    if (gameErr) throw new Error(`Supabase insert game error: ${gameErr.message}`);

    const n = params.moves.length;
    if (n > 0) {
      const fenKeys = Array.from(
        new Set(params.moves.map((m) => normalizeFenKey(m.fen)))
      );

      const { data: existingRows, error: fetchErr } = await sb
        .from('position_moves')
        .select('fen_key, move_uci, visits, wins, draws, losses, q_value')
        .in('fen_key', fenKeys);

      if (fetchErr) throw new Error(`Supabase fetch moves error: ${fetchErr.message}`);

      const stateMap = new Map<
        string,
        {
          fen_key: string;
          move_uci: string;
          visits: number;
          wins: number;
          draws: number;
          losses: number;
          q_value: number;
        }
      >();

      for (const row of existingRows ?? []) {
        stateMap.set(`${row.fen_key}|${row.move_uci}`, row);
      }

      for (let i = 0; i < n; i++) {
        const fenKey = normalizeFenKey(params.moves[i].fen);
        const moveUci = params.moves[i].moveUci;
        const mapKey = `${fenKey}|${moveUci}`;

        const discount = Math.pow(0.97, n - 1 - i);
        const reward = baseReward * discount;

        const prev = stateMap.get(mapKey);
        const prevVisits = prev?.visits ?? 0;
        const newVisits = prevVisits + 1;
        const prevQ = prev?.q_value ?? 0;
        const alpha = Math.max(0.15, 1 / newVisits);
        const newQ = prevQ + alpha * (reward - prevQ);

        stateMap.set(mapKey, {
          fen_key: fenKey,
          move_uci: moveUci,
          visits: newVisits,
          wins: (prev?.wins ?? 0) + (params.outcome === 'win' ? 1 : 0),
          draws: (prev?.draws ?? 0) + (params.outcome === 'draw' ? 1 : 0),
          losses: (prev?.losses ?? 0) + (params.outcome === 'loss' ? 1 : 0),
          q_value: Number(newQ.toFixed(4)),
        });
      }

      const upserts = Array.from(stateMap.values()).map((r) => ({
        ...r,
        last_updated: now,
      }));

      const { error: upsertErr } = await sb
        .from('position_moves')
        .upsert(upserts, { onConflict: 'fen_key,move_uci' });

      if (upsertErr) {
        throw new Error(`Supabase upsert moves error: ${upsertErr.message}`);
      }
    }

    return getLearningStats();
  }

  const db = getSqliteDb();

  const insertGame = db.prepare(
    `INSERT INTO games (bot_color, outcome, reason, plies, pgn, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  );

  const selectMove = db.prepare(
    `SELECT visits, wins, draws, losses, q_value
     FROM position_moves
     WHERE fen_key = ? AND move_uci = ?`
  );

  const upsertMove = db.prepare(
    `INSERT INTO position_moves (fen_key, move_uci, visits, wins, draws, losses, q_value, last_updated)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(fen_key, move_uci) DO UPDATE SET
       visits = excluded.visits,
       wins = excluded.wins,
       draws = excluded.draws,
       losses = excluded.losses,
       q_value = excluded.q_value,
       last_updated = excluded.last_updated`
  );

  db.exec('BEGIN IMMEDIATE');
  try {
    insertGame.run(
      params.botColor,
      params.outcome,
      params.reason,
      params.moves.length,
      params.pgn ?? null,
      now
    );

    const n = params.moves.length;
    for (let i = 0; i < n; i++) {
      const { fen, moveUci } = params.moves[i];
      const fenKey = normalizeFenKey(fen);
      const discount = Math.pow(0.97, n - 1 - i);
      const reward = baseReward * discount;

      const existing = selectMove.get(fenKey, moveUci) as
        | {
            visits: number;
            wins: number;
            draws: number;
            losses: number;
            q_value: number;
          }
        | undefined;

      const prevVisits = existing?.visits ?? 0;
      const newVisits = prevVisits + 1;
      const prevQ = existing?.q_value ?? 0;
      const alpha = Math.max(0.15, 1 / newVisits);
      const newQ = prevQ + alpha * (reward - prevQ);

      const wins = (existing?.wins ?? 0) + (params.outcome === 'win' ? 1 : 0);
      const draws =
        (existing?.draws ?? 0) + (params.outcome === 'draw' ? 1 : 0);
      const losses =
        (existing?.losses ?? 0) + (params.outcome === 'loss' ? 1 : 0);

      upsertMove.run(
        fenKey,
        moveUci,
        newVisits,
        wins,
        draws,
        losses,
        Number(newQ.toFixed(4)),
        now
      );
    }

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  return getLearningStats();
}

export async function resetLearningDb(): Promise<LearningStats> {
  const sb = getSupabaseClient();

  if (sb) {
    const { error: e1 } = await sb
      .from('position_moves')
      .delete()
      .gte('visits', 0);
    if (e1) throw new Error(`Supabase reset position_moves error: ${e1.message}`);

    const { error: e2 } = await sb.from('games').delete().gte('id', 0);
    if (e2) throw new Error(`Supabase reset games error: ${e2.message}`);

    return getLearningStats();
  }

  const db = getSqliteDb();
  db.exec('DELETE FROM position_moves; DELETE FROM games;');
  return getLearningStats();
}
