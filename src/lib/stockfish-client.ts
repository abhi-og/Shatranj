export interface StockfishSearchInfo {
  depth: number;
  scoreCp?: number;
  mateIn?: number;
  nodes?: number;
  nps?: number;
  pv?: string;
}

export interface StockfishMoveResult {
  moveUci: string;
  info: StockfishSearchInfo;
}

export class StockfishClient {
  private worker: Worker | null = null;
  private readyPromise: Promise<void> | null = null;
  private currentResolve: ((res: StockfishMoveResult) => void) | null = null;
  private currentReject: ((err: Error) => void) | null = null;
  private lastInfo: StockfishSearchInfo = { depth: 0 };
  private onInfoCallback?: (info: StockfishSearchInfo) => void;

  private ensureWorker(): Promise<void> {
    if (this.readyPromise) return this.readyPromise;

    this.readyPromise = new Promise((resolve, reject) => {
      try {
        const worker = new Worker('/stockfish/stockfish-19-lite-single.js');
        this.worker = worker;

        let uciOk = false;

        worker.onmessage = (e: MessageEvent<string>) => {
          const line = typeof e.data === 'string' ? e.data : String(e.data);

          if (line === 'uciok' && !uciOk) {
            uciOk = true;
            worker.postMessage('setoption name Skill Level value 20');
            worker.postMessage('isready');
            return;
          }

          if (line === 'readyok') {
            resolve();
            return;
          }

          if (line.startsWith('info ')) {
            const parsed = this.parseInfoLine(line);
            if (parsed) {
              this.lastInfo = parsed;
              this.onInfoCallback?.(parsed);
            }
            return;
          }

          if (line.startsWith('bestmove ')) {
            const parts = line.split(/\s+/);
            const moveUci = parts[1];
            if (this.currentResolve) {
              const res = this.currentResolve;
              this.currentResolve = null;
              this.currentReject = null;
              res({
                moveUci,
                info: this.lastInfo,
              });
            }
          }
        };

        worker.onerror = (err) => {
          const error = new Error(err.message || 'Stockfish WASM worker error');
          if (this.currentReject) {
            this.currentReject(error);
            this.currentResolve = null;
            this.currentReject = null;
          }
          reject(error);
        };

        worker.postMessage('uci');
      } catch (err) {
        reject(err instanceof Error ? err : new Error(String(err)));
      }
    });

    return this.readyPromise;
  }

  private parseInfoLine(line: string): StockfishSearchInfo | null {
    const depthMatch = line.match(/\bdepth\s+(\d+)/);
    if (!depthMatch) return null;

    const info: StockfishSearchInfo = {
      depth: parseInt(depthMatch[1], 10),
    };

    const cpMatch = line.match(/\bscore\s+cp\s+(-?\d+)/);
    if (cpMatch) {
      info.scoreCp = parseInt(cpMatch[1], 10);
    }

    const mateMatch = line.match(/\bscore\s+mate\s+(-?\d+)/);
    if (mateMatch) {
      info.mateIn = parseInt(mateMatch[1], 10);
    }

    const nodesMatch = line.match(/\bnodes\s+(\d+)/);
    if (nodesMatch) {
      info.nodes = parseInt(nodesMatch[1], 10);
    }

    const npsMatch = line.match(/\bnps\s+(\d+)/);
    if (npsMatch) {
      info.nps = parseInt(npsMatch[1], 10);
    }

    const pvMatch = line.match(/\bpv\s+(.+)$/);
    if (pvMatch) {
      info.pv = pvMatch[1];
    }

    return info;
  }

  public async findBestMove(
    fen: string,
    movetimeMs = 1000,
    onInfo?: (info: StockfishSearchInfo) => void
  ): Promise<StockfishMoveResult> {
    await this.ensureWorker();
    if (!this.worker) throw new Error('Stockfish worker not initialized');

    this.onInfoCallback = onInfo;
    this.lastInfo = { depth: 0 };

    return new Promise<StockfishMoveResult>((resolve, reject) => {
      this.currentResolve = resolve;
      this.currentReject = reject;
      this.worker!.postMessage(`position fen ${fen}`);
      this.worker!.postMessage(`go movetime ${movetimeMs}`);
    });
  }

  public stop(): void {
    if (this.worker) {
      this.worker.postMessage('stop');
    }
  }

  public terminate(): void {
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
      this.readyPromise = null;
    }
  }
}
