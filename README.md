<div align="center">

<p><sub>SHATRANJ · ABHI-OG · 3-BOT CHESS AI ARENA</sub></p>

# ♟️ Shatranj

**Play against three distinct chess AI architectures — from a personal style clone to an adaptive Q-learning bot and Stockfish 19 WASM.**

<p>
  <a href="https://github.com/abhi-og/Shatranj">Repository</a> ·
  <a href="https://github.com/abhi-og">GitHub (@abhi-og)</a>
</p>

</div>

<p align="center"><sub>✦ ───────────────────────────── ✦</sub></p>

## Three Distinct Chess AIs

| Bot | Architecture | How It Plays |
| :--- | :--- | :--- |
| **Play With Me** | Client Web Worker (`PGN Opening Book • Tuned Eval • Negamax`) | Emulates your opening repertoire from `.pgn` history with calibrated search depth (`2–4`) and `±30 cp` human-like variance. |
| **The Learning AI** | Adaptive Experience Bot (`SQLite / Supabase • UCB1 • TD Updates`) | Starts weak and noisy, then improves after every game by updating Q-values and UCB1 scores in a shared database. |
| **Impossible to Beat** | Pure Math Engine (`Stockfish 19 WASM • Skill 20`) | 3500+ Elo grandmaster-strength engine powered by NNUE, Alpha-Beta pruning, Zobrist Hashing, and Quiescence Search. |

<p align="center"><sub>✦ ───────────────────────────── ✦</sub></p>

## Tech Stack

- **Framework:** Next.js 16 · React 19 · TypeScript
- **Styling & UI:** Tailwind CSS 4 · Lucide Icons · `react-chessboard`
- **Chess & Engines:** `chess.js` · `stockfish` (v19 WASM) · Custom Web Worker Negamax engine
- **Persistence:** Local SQLite (`data/learning.db`) in development · Supabase Postgres (`supabase/schema.sql`) in production

<p align="center"><sub>✦ ───────────────────────────── ✦</sub></p>

## Getting Started

### 1. Install dependencies

```bash
npm install
```

### 2. Configure environment (optional)

By default, **The Learning AI** uses local SQLite (`data/learning.db`) automatically in local development.

If you want to connect **Supabase Postgres** (e.g. for Vercel deployment), copy `.env.example` to `.env.local` and fill in your credentials:

```bash
cp .env.example .env.local
```

```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
```

Then run [`supabase/schema.sql`](./supabase/schema.sql) in your Supabase SQL Editor to create the `position_moves` and `games` tables.

### 3. Run the development server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser to start playing.

### Available Scripts

- `npm run dev` — Start the Next.js development server
- `npm run build` — Build the production bundle
- `npm run start` — Start the production server
- `npm run lint` — Run ESLint

<p align="center"><sub>✦ ───────────────────────────── ✦</sub></p>

<div align="center">

## Author

<a href="https://github.com/abhi-og">
  <img src="https://avatars.githubusercontent.com/u/274541581?u=bb9bd7c99d3c06284ba7ee76dfedbf591a01bc1e&v=4" width="72" height="72" alt="Abhay (@abhi-og)" />
</a>

### **Abhay** · [`@abhi-og`](https://github.com/abhi-og)

<sub>Frontend &amp; full-stack engineer — building useful things and sharing the work in public.</sub>

<p>
  <strong>Focus:</strong> <code>TypeScript</code> · <code>Next.js</code> · <code>CSS</code> · <code>HTML</code>
</p>

<p>
  More projects:
  <a href="https://github.com/abhi-og/abhay-soni-portfolio">abhay-soni-portfolio</a> ·
  <a href="https://github.com/abhi-og/CampusFLOW">CampusFLOW</a> ·
  <a href="https://github.com/abhi-og/jee-tracker">jee-tracker</a>
</p>

</div>
