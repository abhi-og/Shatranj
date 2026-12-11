-- Run this in your Supabase SQL Editor (Dashboard -> SQL Editor -> New query)

CREATE TABLE IF NOT EXISTS public.position_moves (
  fen_key TEXT NOT NULL,
  move_uci TEXT NOT NULL,
  visits INTEGER NOT NULL DEFAULT 0,
  wins INTEGER NOT NULL DEFAULT 0,
  draws INTEGER NOT NULL DEFAULT 0,
  losses INTEGER NOT NULL DEFAULT 0,
  q_value DOUBLE PRECISION NOT NULL DEFAULT 0.0,
  last_updated TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (fen_key, move_uci)
);

CREATE INDEX IF NOT EXISTS idx_position_moves_fen
  ON public.position_moves (fen_key);

CREATE TABLE IF NOT EXISTS public.games (
  id BIGSERIAL PRIMARY KEY,
  bot_color TEXT NOT NULL CHECK (bot_color IN ('w', 'b')),
  outcome TEXT NOT NULL CHECK (outcome IN ('win', 'loss', 'draw')),
  reason TEXT NOT NULL,
  plies INTEGER NOT NULL,
  pgn TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Enable Row Level Security (server uses SUPABASE_SERVICE_ROLE_KEY which bypasses RLS)
ALTER TABLE public.position_moves ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.games ENABLE ROW LEVEL SECURITY;
