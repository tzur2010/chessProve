// מפת חולשות: לאילו סוגי טקטיקה או עמדה שייכת כל טעות. טעות יכולה להיות מכמה סוגים, או מאף סוג.
// בודקים שתי שורות מהלכים שכבר נשמרו עם החידה, בלי מנוע: איך היריב העניש, ומה היה אפשר לשחק במקום.
// hang כלי לא מוגן | fork מזלג | pin ריתוק | skewer שיפוד | disc התקפה נגלית | back שורה אחורית | mate התקפת מט
// trap כלי לכוד | def הסרת המגן | promo הכתרה
// ורק כשאין אף אחת מאלה: calc חומר שהולך בכמה מהלכים | king מלך חשוף | pawn רגלי | open פתיחה | end סיום | pos משחק עמדתי
(function (global) {
  'use strict';
  const { Chess, Brilliant } = global;
  const V = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 }, WIN = 2, FELL = 1, MISSED = 2;
  const val = (c) => (c ? V[c.toLowerCase()] : 0), col = (c) => Chess.colorOf(c), sq = (n) => Chess.nameToSq(n);
  const mv = (u) => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
  const other = (c) => (c === 'w' ? 'b' : 'w'), row = (s) => s >> 3, file = (s) => s & 7;
  const material = (g, c) => g.board.reduce((n, x) => (x && x.toLowerCase() !== 'k' ? n + (col(x) === c ? 1 : -1) * val(x) : n), 0);
  const DIRS = { b: [[-1, -1], [-1, 1], [1, -1], [1, 1]], r: [[-1, 0], [1, 0], [0, -1], [0, 1]] }; DIRS.q = DIRS.b.concat(DIRS.r);

  // אותה עמדה כשהתור של c
  function as(g, c) { const f = g.fen().split(' '); f[1] = c; f[3] = '-'; return new Chess(f.join(' ')); }
  // הכלים שעומדים על הקרן שיוצאת מהמשבצת, לפי הסדר
  function ray(g, s, [dr, dc]) {
    const out = [];
    for (let r = row(s) + dr, c = file(s) + dc; r >= 0 && r < 8 && c >= 0 && c < 8; r += dr, c += dc) if (g.board[r * 8 + c]) out.push(r * 8 + c);
    return out;
  }
  const slides = (piece) => DIRS[piece.toLowerCase()] || [];
  // הכלי שמרתק את הכלי שעל s: { by, to }. to = המלך, או כלי יקר יותר שעומד מאחוריו
  function pinOn(g, s) {
    const x = g.board[s]; if (!x || x.toLowerCase() === 'k') return null;
    let soft = null;
    for (const d of DIRS.q) {
      const by = ray(g, s, d)[0], behind = ray(g, s, [-d[0], -d[1]])[0];
      if (by === undefined || behind === undefined) continue;
      const a = g.board[by], b = g.board[behind];
      if (col(a) === col(x) || col(b) !== col(x) || !slides(a).some((e) => e[0] === -d[0] && e[1] === -d[1])) continue;
      if (b.toLowerCase() === 'k') return { by, to: behind, hard: true };
      if (val(b) > val(x) && val(b) > val(a) && val(x) >= 3) soft = { by, to: behind, hard: false };
    }
    return soft;
  }
  // מה הכלי שעל s תוקף
  function hits(g, s) {
    const c = col(g.board[s]);
    return as(g, c).pseudoMoves().filter((m) => m.from === s && m.captured).map((m) => m.to);
  }
  // כמה חומר c מרוויח מלקיחות על המשבצת
  const gain = (g, s, c) => (g.board[s] && col(g.board[s]) !== c ? Brilliant.see(as(g, c), s) : 0);

  // מט בשורה האחורית: צריח או מלכה נותנים מט לאורך השורה, והכלים של המלך עצמו חוסמים אותו
  function backMate(g) {
    if (!g.inCheck() || g.legalFast().length) return false;
    const c = g.turn, k = g.kingSquare(c), home = c === 'w' ? 7 : 0, up = c === 'w' ? -1 : 1;
    if (row(k) !== home) return false;
    const checker = [[0, -1], [0, 1]].some((d) => { const f = ray(g, k, d)[0], x = f !== undefined && g.board[f]; return x && col(x) !== c && /[rq]/i.test(x); });
    const own = [-1, 0, 1].filter((i) => file(k) + i >= 0 && file(k) + i < 8).some((i) => { const x = g.board[(home + up) * 8 + file(k) + i]; return x && col(x) === c; });
    return checker && own;
  }
  // האם ל-c (שתורו) יש מט אחד כזה
  function hasBackMate(g) {
    return g.legalFast().some((m) => {
      if (!/[rq]/i.test(m.promotion || m.piece) || row(m.to) !== (g.turn === 'w' ? 0 : 7)) return false;
      const u = g._make(m), r = backMate(g); g._unmake(u); return r;
    });
  }

  // כלי שהותקף ואין לו לאן לברוח. g = תור הצד שמפסיד
  function trapped(g, s, win) {
    const x = g.board[s]; if (!x || val(x) < 3 || val(x) > 9 || col(x) === win || g.inCheck() || gain(g, s, win) < WIN) return false;
    if (pinOn(g, s)) return false;
    const go = g.legalFast().filter((m) => m.from === s);
    return go.every((m) => { const got = m.captured ? val(m.captured) : 0, u = g._make(m), lose = Brilliant.see(g, m.to); g._unmake(u); return lose - got >= WIN; });
  }

  // סוגי הטקטיקה בשורה שבה win מרוויח. base = חומר שהצד השני כבר הרוויח במהלך שלפני השורה
  function tactics(fen, line, win, base, mateIn) {
    const out = new Set(), g = new Chess(fen), start = material(g, win), P = [];
    for (const u of line) {
      const at = [g.fen()], was = g.board[sq(u.slice(2, 4))], m = g.move(mv(u)); if (!m) break;
      P.push({ from: sq(u.slice(0, 2)), to: sq(u.slice(2, 4)), took: was, promo: m.promotion, before: at[0], after: g.fen(), now: material(g, win) - start - base });
    }
    if (!P.length || g.turn === win && P.length === 1 && !P[0].took) return out;
    const mated = g.turn !== win && g.inCheck() && !g.legalFast().length;
    let end;
    if (mated) { end = P.length - 1; out.add(backMate(g) ? 'back' : 'mate'); } else if (mateIn) return out.add('mate');
    else {
      // הרווח הסופי, כולל המשך החילופים אם השורה נקטעה באמצע שלהם
      const i = P.length - 1, last = P[i], rest = last.took ? gain(new Chess(last.after), last.to, i % 2 ? win : other(win)) : 0;
      const net = last.now + (i % 2 ? rest : -rest); if (net < WIN) return out;
      // נגמר במהלך שממנו והלאה היתרון כבר לא הולך לאיבוד
      end = P.findIndex((x, j) => j % 2 === 0 && x.now >= net && P.slice(j).every((y) => y.now >= WIN)); if (end < 0) end = i;
    }
    const B = P.map((x) => new Chess(x.before)), A = P.map((x) => new Chess(x.after)), foe = other(win);

    const a = P[0];
    if (a.took && val(a.took) >= 3 && gain(B[0], a.to, win) >= WIN) out.add('hang');
    for (let i = 0; i <= end; i += 2) {
      const x = P[i], n = P[i + 2], piece = A[i].board[x.to]; if (!piece) break;
      if (x.promo) out.add('promo');
      const aims = hits(A[i], x.to), worth = aims.filter((s) => val(A[i].board[s]) > val(piece) || (val(A[i].board[s]) >= 3 && gain(A[i], s, win) >= WIN));
      const goes = n && i + 2 <= end, far = P[i + 4] && i + 4 <= end ? P[i + 4] : null;
      // אותו כלי לוקח את המטרה במהלך הבא, או אחד אחריו
      const takes = (from, to) => (goes && n.from === from && n.to === to && val(n.took) >= 3) || (far && far.from === from && far.to === to && val(far.took) >= 3);
      if (worth.length >= 2 && piece.toLowerCase() !== 'k' && worth.some((s) => takes(x.to, s))) out.add('fork');

      // שיפוד: הכלי היקר זז, והכלי שעמד מאחוריו נלקח
      if (goes && n.from === x.to && val(n.took) >= 3) for (const d of slides(piece)) {
        const [f, b] = ray(A[i], x.to, d);
        if (b === n.to && col(A[i].board[f]) === foe && P[i + 1].from === f && val(A[i].board[f]) >= val(A[i].board[b])) out.add('skewer');
      }

      // התקפה נגלית: הכלי שזז פתח קו לכלי שמאחוריו
      A[i].board.forEach((c, s) => {
        if (!c || s === x.to || col(c) !== win) return;
        for (const d of slides(c)) {
          const t = ray(A[i], s, d)[0]; if (t === undefined || col(A[i].board[t]) !== foe) continue;
          const was = ray(B[i], s, d)[0]; if (was !== x.from) continue;
          if (A[i].board[t].toLowerCase() === 'k' || takes(s, t)) out.add('disc');
        }
      });

      // ריתוק: לוקחים כלי מרותק, או עומדים במקום שרק כלי מרותק שומר עליו
      const held = x.took && val(x.took) >= 3 && !P.some((y, j) => j < i && j % 2 && y.to === x.to) && pinOn(B[i], x.to); // מי שרק חסם שח לא נחשב מרותק
      if (held && (held.hard || i > 0) && gain(B[i], x.to, win) >= WIN) out.add('pin');
      if (x.took || i === end || A[i].inCheck()) {
        // בשח, לקיחה עוזרת רק אם מי שנתן את השח הוא הכלי שזז
        const legal = A[i].legalFast().some((m) => m.to === x.to), solo = !A[i].inCheck() || aims.some((s) => A[i].board[s].toLowerCase() === 'k');
        if (!legal && solo) for (const m of A[i].pseudoMoves()) if (m.to === x.to && m.piece.toLowerCase() !== 'k' && !P.some((y, j) => j < i && j % 2 && y.to === m.from)) {
          const p = pinOn(A[i], m.from); if (p && p.hard && p.by !== x.to) out.add('pin');
        }
      }

      // שורה אחורית: אסור לקחת בחזרה כי יש מט, או שח שם שעולה בחומר
      if (x.took && !mated && A[i].legalFast().some((m) => { if (m.to !== x.to) return false; const u = A[i]._make(m), r = hasBackMate(A[i]); A[i]._unmake(u); return r; })) out.add('back');

      if (goes && n.took && val(n.took) >= 3) {
        if (n.to !== x.to && !(x.from === n.to)) {
          // הסרת המגן: המגן נלקח, או נאלץ לקחת במקום אחר, ואז מה שהוא שמר עליו נופל
          const D = x.took ? x.to : -1, r = P[i + 1], pulled = r.to === x.to ? r.from : -1;
          for (const s of [D, pulled]) if (s >= 0 && s !== n.to && B[i].board[n.to] && gain(B[i], n.to, win) < WIN && gain(B[i + 2], n.to, win) >= WIN) {
            const h = as(B[i], win); h.board[n.to] = win === 'w' ? 'N' : 'n'; const guards = as(h, foe).pseudoMoves().some((m) => m.from === s && m.to === n.to);
            if (guards) out.add('def');
          }
        }
        // כלי לכוד: בתור של הצד השני הוא כבר היה בלי בריחה
        if (P[i + 1].to !== n.to ? trapped(A[i], n.to, win) : trapped(A[i], P[i + 1].from, win)) out.add('trap');
      }
    }
    return out;
  }

  // כמה חומר win מרוויח בשורה, כולל המשך החילופים אם היא נקטעה
  function profit(fen, line, win) {
    const g = new Chess(fen), start = material(g, win); let last = null;
    for (const u of line) { const m = g.move(mv(u)); if (!m) break; last = m; }
    if (!last) return 0;
    const rest = last.captured ? gain(g, last.to, g.turn) : 0;
    return material(g, win) - start + (g.turn === win ? rest : -rest);
  }
  // המלך בלי רגלים לידו והיריב נותן שח: מלך חשוף
  function openKing(fen, line, me) {
    const g = new Chess(fen), k = g.kingSquare(me), up = me === 'w' ? -1 : 1; let shield = 0, checks = 0;
    for (const d of [-1, 0, 1]) for (const r of [up, 2 * up]) { const y = row(k) + r, x = file(k) + d; if (y >= 0 && y < 8 && x >= 0 && x < 8 && g.board[y * 8 + x] === (me === 'w' ? 'P' : 'p')) shield++; }
    if (shield > 1 || !g.board.includes(me === 'w' ? 'q' : 'Q')) return false;
    for (const u of line) { if (!g.move(mv(u))) break; if (g.turn === me && g.inCheck()) checks++; }
    return checks > 0;
  }
  // סוג העמדה, כשאין טקטיקה מוכרת
  function position(p, me, after, had) {
    const lose = after ? profit(after, p.refute || [], other(me)) - had : 0, win = profit(p.fen, p.lines && p.lines[0] ? p.lines[0].pv : [], me), phase = global.Training.phase(p.fen, p.ply);
    if (lose >= WIN || win >= WIN) return ['calc', (lose >= WIN ? FELL : 0) | (win >= WIN ? MISSED : 0)];
    if (after && openKing(after, p.refute || [], me)) return ['king', FELL];
    if (phase === 2) return ['end', FELL];
    if (phase === 0) return ['open', FELL];
    return [lose >= 1 ? 'pawn' : 'pos', FELL];
  }

  const memo = new Map();
  // מחזיר { סוג: FELL | MISSED | שניהם }
  function of(p) {
    if (memo.has(p.id)) return memo.get(p.id);
    const r = {}, add = (set, side) => set.forEach((k) => { r[k] = (r[k] || 0) | side; });
    try {
      const me = p.meta.color, foe = other(me), E = global.Engine, near = (n, max) => E.isMate(n) && E.mateIn(n) <= max;
      const g = new Chess(p.fen), had = material(g, me);
      let after = null, got = 0;
      if (g.move(mv(p.played.uci))) { after = g.fen(); got = material(g, me) - had; add(tactics(after, p.refute || [], foe, got, p.after < 0 && near(p.after, 4)), FELL); }
      add(tactics(p.fen, p.lines && p.lines[0] ? p.lines[0].pv : [], me, 0, p.before > 0 && near(p.before, 3)), MISSED);
      if (!Object.keys(r).length) { const [k, side] = position(p, me, after, got); r[k] = side; }
    } catch (e) { /* נתון פגום: בלי סוג */ }
    memo.set(p.id, r); return r;
  }
  // { n: כל הטעויות, none: בלי סוג, list: [{ k, n, fell, missed }] מהנפוץ לנדיר }
  function map(list) {
    const c = {}; let none = 0;
    for (const p of list) {
      const t = Object.entries(of(p)); if (!t.length) none++;
      for (const [k, s] of t) { const x = c[k] = c[k] || { k, n: 0, fell: 0, missed: 0 }; x.n++; if (s & FELL) x.fell++; if (s & MISSED) x.missed++; }
    }
    return { n: list.length, none, list: Object.values(c).sort((a, b) => b.n - a.n) };
  }
  // הנתון הראשי: הטקטיקה הנפוצה ביותר. סוג כללי נבחר רק כשאין טקטיקה שחזרה
  const BROAD = ['calc', 'pawn', 'open', 'end', 'pos'];
  const main = (m) => m.list.find((x) => x.n > 1 && !BROAD.includes(x.k)) || m.list[0];
  global.Themes = { of, map, main, tactics, BROAD };
})(window);
