// סריקת משחקים: איתור טעויות קריטיות והזדמנויות בריליאנט, ודירוג מהלכים.
(function (global) {
  'use strict';
  const { Engine, Brilliant, ChessCom } = global;
  // סריקה מהירה של כל העמדות, ואז אימות עמוק רק של החשודות. movetime הוא תקרה למכשירים חלשים.
  const FAST = { nodes: 20000, movetime: 300 };
  const SIFT = { nodes: 20000, movetime: 200 };
  const HUNT = { nodes: 100000, movetime: 700 };
  const MID = { nodes: 300000, movetime: 2500 };
  const DEEP = { nodes: 600000, movetime: 3500 };
  const CRIT = 200, LOST = -500, WON = 400;
  const clamp = (n) => Math.max(-1000, Math.min(1000, n));

  // ---- עובד לוגיקה ----
  let lw = null, seq = 0; const waits = new Map();
  function logic(fn, ...args) {
    if (!lw) {
      lw = new Worker('js/logic-worker.js');
      lw.onmessage = (e) => { const w = waits.get(e.data.id); waits.delete(e.data.id); e.data.err ? w.rej(new Error(e.data.err)) : w.res(e.data.out); };
    }
    return new Promise((res, rej) => { const id = ++seq; waits.set(id, { res, rej }); lw.postMessage({ id, fn, args }); });
  }

  // האם ירידה בהערכה היא טעות קריטית לפי האפיון (כולל סינון הרעש)
  function critical(before, after) {
    if (clamp(before) - clamp(after) < CRIT) return null;
    if (before <= LOST) return null;            // כבר היה אבוד
    if (after >= WON) return null;              // נשאר מנצח
    return before >= CRIT && after > -100 ? 'miss' : 'blunder';
  }

  // חיפוש עמוק בעמדה + בדיקה האם אחת ההקרבות בה היא בריליאנט
  async function verifyBrilliant(eng, fen, sac, forPuzzle) {
    const r = await eng.go(fen, { ...DEEP, multipv: 3 });
    let line = r.lines.find((l) => l.pv[0] === sac.uci);
    if (!line) {
      const s = await eng.go(fen, { ...DEEP, searchmoves: [sac.uci] });
      line = s.lines[0];
      if (!line) return null;
    }
    const alt = r.lines.find((l) => l.pv[0] !== sac.uci);
    const v = { score: line.score, best: Math.max(r.score, line.score), alt: alt ? alt.score : null, forPuzzle };
    return Brilliant.judge(v) ? { ...v, lines: r.lines, line } : null;
  }

  // מחפש בריליאנט בעמדה. fast = {score, best} מהסריקה המהירה. בודק במיוחד את כל ההקרבות החוקיות,
  // כי חיפוש רדוד נוטה לפסול הקרבות. מחזיר { sac, v } או null.
  async function hunt(eng, fen, fast, offered, playedUci) {
    if (fast.score < LOST - 100) return null;
    const sacs = await logic('sacrifices', fen, offered);
    if (!sacs.length) return null;
    const direct = sacs.find((s) => s.uci === fast.best);
    if (!direct && fast.score >= WON + 100) return null; // מנצחים בקלות גם בלי הקרבה
    const cand = direct ? [direct] : [], moves = sacs.map((s) => s.uci);
    // סינון קצר, ורק אם ההקרבה לא נראית חסרת סיכוי – חיפוש ארוך יותר
    const quick = await eng.go(fen, { ...SIFT, searchmoves: moves });
    if (clamp(quick.score) >= clamp(fast.score) - 500) {
      const h = await eng.go(fen, { ...HUNT, multipv: Math.min(2, sacs.length), searchmoves: moves });
      for (const l of h.lines) {
        const s = sacs.find((x) => x.uci === l.pv[0]);
        if (s && !cand.includes(s) && l.score >= Brilliant.LIMIT.floor - 100 && clamp(l.score) >= clamp(fast.score) - 100) cand.push(s);
      }
    }
    for (const sac of cand) {
      const v = await verifyBrilliant(eng, fen, sac, sac.uci !== playedUci);
      if (v) return { sac, v };
    }
    return null;
  }

  // מנתח משחק אחד. emit({type:'puzzle'|'played', ...}) נקרא מיד כשמשהו נמצא.
  // מחזיר את סיכום הדיוק לפי שלבים (ראו training.js). light = רק הדיוק, בלי לחפש חידות
  async function analyzeGame(eng, raw, user, emit, alive, light) {
    const meta = ChessCom.describe(raw, user);
    const { fens, moves, clocks } = ChessCom.parsePgn(raw.pgn);
    const mine = (i) => fens[i].split(' ')[1] === meta.color;
    const ev = [], bestFast = [], acc = [meta.tc, 0, 0, 0, 0, 0, 0];
    const base = (i) => ({
      id: meta.url.split('/').pop() + ':' + i, fen: fens[i], ply: i, meta,
      clock: meta.tc === 'daily' ? null : clocks[i] || null,
      prevFen: i ? fens[i - 1] : null, prevUci: i ? moves[i - 1].uci : null, played: moves[i], prev: i ? ev[i - 1] : null,
    });

    const checkMistake = async (i) => {
      const a = await eng.go(fens[i], { ...MID, multipv: 2 });
      const b = await eng.go(fens[i + 1], MID);
      const before = a.score, after = -b.score;
      const kind = critical(before, after);
      if (!kind || a.best === moves[i].uci) return;
      // חידה רק כשגם בשיטה של Chess.com זו לפחות "טעות"
      const cls = global.Classify.byLoss({ before, after, rating: meta.myRating });
      if (cls.loss < 0.10) return;
      emit({ type: 'puzzle', puzzle: { ...base(i), type: 'mistake', kind, before, after, best: a.best,
        lines: a.lines.map((l) => ({ uci: l.pv[0], score: l.score, pv: l.pv.slice(0, 8) })), refute: b.lines[0] ? b.lines[0].pv.slice(0, 8) : [] } });
    };
    for (let i = 0; i < fens.length; i++) {
      if (!alive()) return;
      const r = await eng.go(fens[i], FAST);
      ev[i] = mine(i) ? r.score : -r.score; bestFast[i] = r.best;
      if (i && mine(i - 1)) {
        const k = 1 + 2 * global.Training.phase(fens[i - 1], i - 1);
        acc[k] += moves[i - 1].uci === bestFast[i - 1] ? 100 : global.Training.accuracy(ev[i - 1], ev[i]); acc[k + 1]++;
      }
      if (!light && i && mine(i - 1) && moves[i - 1].uci !== bestFast[i - 1] && clamp(ev[i - 1]) - clamp(ev[i]) >= CRIT - 60 && ev[i - 1] > LOST - 100 && ev[i] < WON + 100) await checkMistake(i - 1);
    }

    for (const k of [1, 3, 5]) acc[k] = Math.round(acc[k]);
    if (light) return acc;

    // ---- ציד בריליאנטים: בודקים במיוחד את כל ההקרבות החוקיות, גם אם הסריקה המהירה פספסה אותן ----
    let prevSq = -1;
    for (let i = 0; i < moves.length; i++) {
      if (!alive()) return;
      if (!mine(i)) continue;
      const offered = prevSq;
      prevSq = await logic('offeredSquare', fens[i], moves[i].uci);
      const hit = await hunt(eng, fens[i], { score: ev[i], best: bestFast[i] }, offered, moves[i].uci);
      if (!hit) continue;
      const { sac, v } = hit, played = moves[i].uci === sac.uci;
      if (played) emit({ type: 'played', item: { id: base(i).id, fen: fens[i], san: moves[i].san, uci: sac.uci, move: Math.floor(i / 2) + 1, meta } });
      else {
        const g = new global.Chess(fens[i]); g.move(mv(sac.uci)); g.move(mv(sac.reply));
        const acc = g.isGameOver() ? null : await eng.go(g.fen(), DEEP);
        const c = await eng.go(fens[i + 1], DEEP);
        emit({ type: 'puzzle', puzzle: { ...base(i), id: base(i).id + 'b', type: 'brilliant', kind: 'brilliant', before: v.score, after: -c.score, best: sac.uci, alt: v.alt, sac,
          lines: v.lines.map((x) => ({ uci: x.pv[0], score: x.score, pv: x.pv.slice(0, 8) })), accept: [sac.reply].concat(acc && acc.lines[0] ? acc.lines[0].pv.slice(0, 6) : []) } });
      }
    }
    return acc;
  }

  const mv = (u) => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });

  function poolSize() { return Math.max(1, Math.min(4, Math.floor((navigator.hardwareConcurrency || 2) / 2))); }

  let scan = null;
  function stopScan() { if (scan) { scan.on = false; scan.engines.forEach((e) => e.quit()); scan = null; } }

  // תור משחקים שאפשר להוסיף אליו תוך כדי סריקה
  class GameQueue {
    constructor(list) { this.items = (list || []).slice(); this.closed = !!list; this.wait = []; }
    push(g) { this.items.push(g); this._wake(); }
    close() { this.closed = true; this._wake(); }
    _wake() { this.wait.splice(0).forEach((f) => f()); }
    async next() { while (!this.items.length) { if (this.closed) return null; await new Promise((r) => this.wait.push(r)); } return this.items.shift(); }
  }

  // cb: { emit(x), gameDone(raw|null, דיוק) }. list = מערך או GameQueue
  async function scanGames(list, user, cb, light) {
    stopScan();
    const me = scan = { on: true, engines: [] };
    const q = list instanceof GameQueue ? list : new GameQueue(list);
    let failed = 0;
    const run = async () => {
      let eng = new Engine(); me.engines.push(eng);
      for (let raw; me.on && (raw = await q.next());) {
        try {
          const acc = await analyzeGame(eng, raw, user, (x) => me.on && cb.emit(x), () => me.on, light);
          if (me.on) cb.gameDone(raw, acc);
        } catch (e) {
          if (!me.on) return;
          console.warn('game failed', raw.url, e); failed++;
          eng.quit(); eng = new Engine(); me.engines.push(eng);
          cb.gameDone(null);
        }
      }
      eng.quit();
    };
    await Promise.all(Array.from({ length: poolSize() }, run));
    if (scan === me) scan = null;
    return { finished: me.on, failed };
  }

  // ---- דירוג המהלך שנבחר בחידה, לפי שיטת הסיווג של Chess.com (classify.js) ----
  // ההערכה לפני מהלך היריב, מהצד של השחקן; דרושה כדי לדעת אם היריב טעה והיה מה לפספס
  async function prevEval(eng, p) {
    if (p.prev === undefined) p.prev = p.prevFen ? -(await eng.go(p.prevFen, HUNT)).score : null;
    return p.prev;
  }
  async function grade(eng, p, uciMove, depth = DEEP) {
    const C = global.Classify, rating = p.meta.myRating;
    const best = p.lines[0], isBest = uciMove === best.uci;
    let mine, top, pv;
    if (isBest) { mine = top = best.score; pv = best.pv; } else {
      // אותו חיפוש לשני המהלכים – השוואה הוגנת
      const r = await eng.go(p.fen, { ...depth, multipv: 2, fresh: true, searchmoves: [uciMove, best.uci] });
      let a = r.lines.find((l) => l.pv[0] === uciMove);
      const b = r.lines.find((l) => l.pv[0] === best.uci) || best;
      // כשיש מט מיידי המנוע עוצר לפעמים אחרי שורה אחת
      if (!a) a = (await eng.go(p.fen, { ...depth, searchmoves: [uciMove] })).lines[0];
      mine = a.score; top = Math.max(a.score, b.score); pv = a.pv;
    }
    const diff = clamp(top) - clamp(mine);
    const other = p.lines.find((l) => l.uci !== uciMove);
    const alt = isBest ? (other ? other.score : null) : top === mine ? best.score : top;
    let { grade: g, loss } = C.byLoss({ before: top, after: mine, prev: await prevEval(eng, p), rating });
    let idea = null;
    const equal = top - mine <= C.RULES.bestCp;
    if (p.type === 'brilliant' && uciMove === p.best) g = 'brilliant';
    else if (diff <= Brilliant.LIMIT.slack) {
      const sac = (await logic('sacrifices', p.fen)).find((s) => s.uci === uciMove);
      if (sac && Brilliant.judge({ score: mine, best: top, alt: other ? other.score : null })) g = 'brilliant';
    }
    if (g !== 'brilliant' && equal) {
      g = C.isGreat({ score: mine, alt, rating, recapture: C.plain(p.fen, uciMove, p.prevUci).recapture }) ? 'great' : 'best';
    }
    if ((g === 'good' || g === 'inaccuracy') && (idea = C.trickIdea(p.fen, uciMove, best.uci, p.prevUci))) {
      const after = new global.Chess(p.fen); after.move(mv(uciMove));
      const r = await eng.go(after.fen(), { ...MID, multipv: 4, fresh: true });
      if (C.hardToAnswer(p.fen, uciMove, r.lines, after.moves().length, rating)) g = 'tricky'; else idea = null;
    }
    return { grade: g, score: mine, diff, loss, pv, idea };
  }
  // הסיווג של המהלך ששוחק במשחק
  async function gradePlayed(eng, p) {
    return global.Classify.byLoss({ before: p.before, after: p.after, prev: await prevEval(eng, p), rating: p.meta.myRating }).grade;
  }

  global.Analysis = { GameQueue, scanGames, stopScan, analyzeGame, hunt, verifyBrilliant, grade, gradePlayed, prevEval, critical, logic, mv, clamp, DEEP, MID, HUNT, FAST };
})(window);
