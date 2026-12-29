// מאמן פתיחות אישי: בונה עץ מהמהלכים הראשונים של השחקן, ומחפש מהלכים שהוא חוזר עליהם ושהמנוע חושב שהם טעות.
// tree() הוא חישוב בלבד. find() משתמש במנוע. התוצאה נשמרת ב-db.open שב-app.js
(function (global) {
  'use strict';
  const { Chess, Engine, Analysis, ChessCom, Classify } = global;
  const PLIES = 20;      // 10 מהלכים לכל צד, כמו "פתיחה" ב-training.js
  const LOSS = 0.04;     // בערך מ"אי-דיוק" ומעלה. קצת פחות, כי המהלך חוזר על עצמו
  const LOST = -300;     // עמדה שכבר אבודה היא לא בעיה של פתיחה
  const KEEP = 20, TRY = 250;
  const key = (fen) => fen.split(' ').slice(0, 4).join(' ');

  // רק תחילת המשחק: חותכים את ה-PGN לפני הפענוח, כי יש מאות משחקים
  function opening(raw) {
    const at = raw.pgn.search(/(^|\s)1\. /), body = at < 0 ? '' : raw.pgn.slice(at), cut = body.search(new RegExp(`\\s${PLIES / 2 + 1}\\. `));
    return ChessCom.parsePgn(cut < 0 ? body : body.slice(0, cut));
  }
  // שם הפתיחה לפי הקישור ש-Chess.com מצרף למשחק, בלי המהלכים שבסופו
  function nameOf(raw) {
    const m = /\[ECOUrl "[^"]*\/openings\/([^"]+)"\]/.exec(raw.pgn);
    return m ? m[1].replace(/[-.]*\d.*$/, '').replace(/-/g, ' ').trim() : '';
  }

  // מפה של עמדות שבהן תורו של השחקן: כמה פעמים הגיע אליהן ומה שיחק
  function tree(games, user) {
    const nodes = new Map(), out = { nodes, games: 0 };
    for (const raw of games) {
      if (/\[(FEN|SetUp) "/.test(raw.pgn)) continue; // משחק שהתחיל מעמדה מיוחדת
      const { fens, moves } = opening(raw), meta = ChessCom.describe(raw, user), name = nameOf(raw), seen = new Set();
      if (moves.length < 2) continue;
      out.games++;
      for (let i = meta.color === 'w' ? 0 : 1; i < moves.length && i < PLIES; i += 2) {
        const k = key(fens[i]); if (seen.has(k)) continue; seen.add(k);
        let x = nodes.get(k);
        if (!x) nodes.set(k, x = { fen: fens[i], ply: i, n: 0, color: meta.color, path: moves.slice(0, i).map((m) => m.san), prevFen: i ? fens[i - 1] : null, prevUci: i ? moves[i - 1].uci : null, moves: {} });
        x.n++;
        const m = x.moves[moves[i].uci] = x.moves[moves[i].uci] || { ...moves[i], n: 0, after: fens[i + 1], meta, names: {} };
        m.n++; if (name) m.names[name] = (m.names[name] || 0) + 1;
        if (meta.end > m.meta.end) m.meta = meta;
      }
    }
    return out;
  }
  const most = (o) => Object.keys(o).sort((a, b) => o[b] - o[a])[0] || '';

  // המהלך הראשון הקבוע: כלבן, וכשחור מול שני המהלכים הנפוצים של היריב
  function habits(t) {
    const top = (x) => { const m = Object.values(x.moves).sort((a, b) => b.n - a.n)[0]; return { color: x.color, vs: x.path[0] || '', san: m.san, n: m.n, of: x.n }; };
    const at = (ply) => [...t.nodes.values()].filter((x) => x.ply === ply).sort((a, b) => b.n - a.n);
    return at(0).slice(0, 1).concat(at(1).slice(0, 2)).filter((x) => x.n >= 3).map(top);
  }
  // מהלכים שחוזרים. מהלך שקרה רק פעמיים נחשב אם הוא טעות של ממש, או כשיש מעט משחקים (ראו need)
  function repeated(t) {
    const out = [];
    for (const x of t.nodes.values()) for (const m of Object.values(x.moves)) if (m.n >= 2) out.push({ x, m });
    return out.sort((a, b) => b.m.n - a.m.n || a.x.ply - b.x.ply).slice(0, TRY);
  }

  // cb: { alive, progress(0..1) }. מחזיר טעויות שחוזרות, מהיקרה לזולה (כמה פעמים × כמה היא עולה)
  async function find(t, workers, cb) {
    const list = repeated(t), out = [], engines = []; let done = 0, next = 0, failed = 0;
    const need = (m) => (m.n === 2 && t.games >= 40 ? 0.10 : LOSS);
    const loss = (before, after, m) => Classify.byLoss({ before, after, rating: m.meta.myRating });
    const check = async (eng, { x, m }) => {
      const a = await eng.go(x.fen, Analysis.FAST);
      if (a.best === m.uci || a.score < LOST) return;
      const b = await eng.go(m.after, Analysis.FAST);
      if (loss(a.score, -b.score, m).loss < need(m) - 0.02) return;
      const A = await eng.go(x.fen, { ...Analysis.DEEP, multipv: 2, fresh: true }), B = await eng.go(m.after, { ...Analysis.DEEP, fresh: true }), before = A.score, after = -B.score, r = loss(before, after, m);
      if (A.best === m.uci || before < LOST || r.loss < need(m)) return;
      out.push({ id: `o:${key(x.fen)}:${m.uci}`, type: 'mistake', open: true, kind: 'blunder', grade: ['excellent', 'good'].includes(r.grade) ? 'inaccuracy' : r.grade, cost: +(m.n * r.loss).toFixed(3), n: m.n, of: x.n, path: x.path, name: most(m.names),
        fen: x.fen, ply: x.ply, prevFen: x.prevFen, prevUci: x.prevUci, played: { san: m.san, uci: m.uci }, best: A.best, before, after,
        lines: A.lines.map((l) => ({ uci: l.pv[0], score: l.score, pv: l.pv.slice(0, 8) })), refute: B.lines[0] ? B.lines[0].pv.slice(0, 8) : [], meta: m.meta });
    };
    const run = async () => {
      let eng = new Engine(); engines.push(eng);
      while (next < list.length && cb.alive()) {
        try { await check(eng, list[next++]); } catch (e) { failed++; eng.quit(); if (failed > 3) return; eng = new Engine(); engines.push(eng); }
        cb.progress(++done / list.length);
      }
    };
    await Promise.all(Array.from({ length: workers }, run));
    engines.forEach((e) => e.quit());
    if (failed > 3) throw Object.assign(new Error('engine'), { code: 'engine' });
    return out.sort((a, b) => b.cost - a.cost).slice(0, KEEP);
  }

  // רישום מהלכים עם מספרים: ‎1. e4 e5 2. Nf3. last = רק כמה חצאי מהלכים אחרונים
  function text(path, last) {
    const from = last ? Math.max(0, path.length - last) : 0;
    return (from ? '… ' : '') + path.slice(from).map((s, i) => { const p = from + i; return p % 2 ? (i ? s : `${(p + 1) / 2}... ${s}`) : `${p / 2 + 1}. ${s}`; }).join(' ');
  }
  global.Openings = { tree, habits, repeated, find, text };
})(window);
