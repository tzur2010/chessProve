// סוג הטעות: מה בעצם קרה בה. מחושב רק מהמהלכים שכבר נשמרו עם החידה (העונש והמהלך הנכון), בלי מנוע.
// mate נתת מט | mymate פספסת מט | into שמת כלי במקום שלוקחים אותו | left השארת כלי מותקף | fork מזלג
// tactic הפסד חומר בכמה מהלכים | free לא לקחת כלי | chance פספסת טקטיקה | null אי אפשר לומר בביטחון
(function (global) {
  'use strict';
  const V = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }, WIN = 2;
  const mv = (u) => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
  const val = (c) => (c ? V[c.toLowerCase()] : 0);
  const count = (g, color) => g.board.reduce((s, c) => (c ? s + (global.Chess.colorOf(c) === color ? 1 : -1) * val(c) : s), 0);

  // משחק שורת מהלכים. net = כמה חומר הצד color הרוויח עד הרגע האחרון שבו אין חילופים פתוחים
  function walk(g, line, color) {
    const start = count(g, color), plies = []; let net = 0;
    for (const u of line) {
      const at = global.Chess.nameToSq(u.slice(2, 4)), was = g.board[at], m = g.move(mv(u));
      if (!m) break;
      const now = count(g, color) - start, took = m.captured ? was || 'p' : null;
      plies.push({ from: u.slice(0, 2), to: u.slice(2, 4), took, now });
      if (!took) net = now;
    }
    const last = plies[plies.length - 1];
    if (last && last.took && !g.isAttacked(global.Chess.nameToSq(last.to), g.turn)) net = last.now;
    return { plies, net };
  }
  // רווח של מי שלקח ראשון, רק מהחילופים על אותה משבצת
  function onSquare(plies) {
    let i = 0; const sq = plies[0].to;
    while (plies[i + 1] && plies[i + 1].took && plies[i + 1].to === sq) i++;
    return plies[i].now;
  }
  // האם בשורה נלקח כלי ולא רק רגלים.
  const tookPiece = (plies) => plies.some((x, i) => i % 2 === 0 && val(x.took) >= 3);
  // כמה כלים (או מלך) הכלי שעל המשבצת תוקף
  function targets(g, sq) {
    const f = g.fen().split(' '), s = global.Chess.nameToSq(sq), piece = g.board[s]; if (!piece) return 0;
    f[1] = global.Chess.colorOf(piece); f[3] = '-';
    const h = new global.Chess(f.join(' ')), hit = new Set();
    for (const m of h.pseudoMoves()) if (m.from === s) { const c = h.board[m.to]; if (c && (val(c) >= 3 || c.toLowerCase() === 'k')) hit.add(m.to); }
    return hit.size;
  }

  function lost(p, me, foe) {
    const g = new global.Chess(p.fen), before = count(g, me); if (!g.move(mv(p.played.uci))) return null;
    const gained = count(g, me) - before, mid = g.fen(), { plies, net } = walk(g, p.refute || [], foe);
    if (!plies.length || net - gained < WIN) return null;
    const a = plies[0], c = plies[2];
    if (a.took && val(a.took) >= 3 && onSquare(plies) - gained >= WIN) return a.to === p.played.uci.slice(2, 4) ? 'into' : 'left';
    if (c && c.took && c.from === a.to && val(c.took) >= 3) {
      const h = new global.Chess(mid); h.move(mv(p.refute[0]));
      if (targets(h, a.to) >= 2) return 'fork';
    }
    return tookPiece(plies) ? 'tactic' : null;
  }
  function missed(p, me) {
    const line = p.lines && p.lines[0] ? p.lines[0].pv : []; if (!line.length) return null;
    const { plies, net } = walk(new global.Chess(p.fen), line, me);
    if (!plies.length || net < WIN) return null;
    return plies[0].took && val(plies[0].took) >= 3 && onSquare(plies) >= WIN ? 'free' : tookPiece(plies) ? 'chance' : null;
  }

  const memo = new Map();
  function of(p) {
    if (memo.has(p.id)) return memo.get(p.id);
    let r = null;
    try {
      const me = p.meta.color, foe = me === 'w' ? 'b' : 'w', E = global.Engine, near = (n, max) => E.isMate(n) && E.mateIn(n) <= max;
      // מט רחוק הוא לא מה שהשחקן פספס בלוח, ולכן רק מט קרוב נחשב
      if (p.after < 0 && near(p.after, 4)) r = 'mate';
      else if (p.before > 0 && near(p.before, 3)) r = 'mymate';
      else {
        // קודם מה שהכי ברור לעין: כלי שהלך או כלי שלא נלקח, ורק אחר כך תרגילים
        const l = lost(p, me, foe), m = missed(p, me), clear = l && l !== 'tactic';
        r = p.kind === 'miss' ? (m === 'free' ? m : clear ? l : m || l) : (clear ? l : m === 'free' ? m : l || m);
      }
    } catch (e) { r = null; }
    memo.set(p.id, r); return r;
  }
  // הסוגים מהבולט לפחות: [{ k, n }]. שני הסוגים הכלליים מקבלים משקל נמוך, כי הרגל ברור עוזר יותר
  const weight = (x) => x.n * (x.k === 'tactic' || x.k === 'chance' ? 0.6 : 1);
  function top(list) {
    const c = {}; for (const p of list) { const k = of(p); if (k) c[k] = (c[k] || 0) + 1; }
    return Object.entries(c).map(([k, n]) => ({ k, n })).sort((a, b) => weight(b) - weight(a));
  }
  global.Motifs = { of, top };
})(window);
