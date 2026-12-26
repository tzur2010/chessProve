// עטיפה ל-Stockfish (WASM, חוט אחד). כל מופע הוא Worker נפרד; חיפושים באותו מופע רצים בתור.
(function (global) {
  'use strict';
  const URL_ = 'engine/stockfish-19-lite-single.js';
  const MATE = 10000;

  // ניקוד אחיד במאיות פיון, מנקודת המבט של מי שתורו. מט = 10000 פחות המרחק למט.
  function scoreNum(kind, v) {
    if (kind === 'cp') return v;
    return v > 0 ? MATE - v : -MATE - v;
  }
  const isMate = (n) => Math.abs(n) > MATE - 500;
  const mateIn = (n) => (isMate(n) ? MATE - Math.abs(n) : 0);

  class Engine {
    constructor() {
      this.w = new Worker(URL_);
      this.queue = Promise.resolve();
      this.job = null;
      this.dead = false;
      this.ready = new Promise((res, rej) => {
        this.w.onerror = (e) => { this.dead = true; rej(new Error('engine')); if (this.job) this.job.reject(new Error('engine')); };
        this.w.onmessage = (e) => {
          const l = String(e.data);
          if (l === 'uciok') { this.w.postMessage('setoption name Hash value 16'); this.w.postMessage('isready'); }
          else if (l === 'readyok') res();
          else this._line(l);
        };
      });
      this.ready.catch(() => {});
      this.w.postMessage('uci');
    }

    _line(l) {
      const j = this.job;
      if (!j) return;
      if (l.startsWith('info ')) {
        const s = / score (cp|mate) (-?\d+)/.exec(l);
        if (!s || / (lower|upper)bound/.test(l)) return;
        const pv = / pv (.+)$/.exec(l), mpv = / multipv (\d+)/.exec(l), d = / depth (\d+)/.exec(l);
        const line = { score: scoreNum(s[1], +s[2]), pv: pv ? pv[1].trim().split(/\s+/) : [], depth: d ? +d[1] : 0 };
        j.lines[mpv ? +mpv[1] - 1 : 0] = line;
        const n = / nodes (\d+)/.exec(l); if (n) j.nodes = +n[1];
      } else if (l.startsWith('bestmove')) {
        this.job = null;
        const lines = j.lines.filter(Boolean).sort((a, b) => b.score - a.score);
        const best = l.split(' ')[1];
        j.resolve({ lines, score: lines.length ? lines[0].score : 0, best: lines[0] && lines[0].pv[0] || (best === '(none)' ? null : best), nodes: j.nodes || 0 });
      }
    }

    // o: { nodes, movetime, depth, multipv, searchmoves }
    go(fen, o) {
      const run = async () => {
        await this.ready;
        if (this.dead) throw new Error('engine');
        return new Promise((resolve, reject) => {
          this.job = { lines: [], resolve, reject };
          if (o.fresh) this.w.postMessage('ucinewgame'); // מנקה זיכרון חיפוש, לתוצאה עקבית
          this.w.postMessage('setoption name MultiPV value ' + (o.multipv || 1));
          this.w.postMessage('position fen ' + fen);
          let c = 'go';
          for (const k of ['depth', 'nodes', 'movetime']) if (o[k]) c += ` ${k} ${o[k]}`;
          if (o.searchmoves) c += ' searchmoves ' + o.searchmoves.join(' ');
          this.w.postMessage(c);
        });
      };
      const p = this.queue.then(run, run);
      this.queue = p.catch(() => {});
      return p;
    }

    stop() { if (this.job) this.w.postMessage('stop'); }
    quit() { this.dead = true; this.w.terminate(); if (this.job) this.job.reject(new Error('stopped')); this.job = null; }
  }

  Object.assign(Engine, { MATE, isMate, mateIn });
  global.Engine = Engine;
})(typeof window !== 'undefined' ? window : globalThis);
