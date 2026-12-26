// זיהוי מהלכי "בריליאנט" (!!).
//
// בריליאנט = הקרבה אמיתית של כלי שהיא גם המהלך הטוב ביותר (או כמעט). הבדיקה בשני שלבים:
//   א. חומרי (הקובץ הזה, בלי מנוע): האם המהלך באמת נותן ליריב לקחת כלי, מרצון, ובלי לקבל אותו מיד חזרה.
//   ב. מנוע (judge): האם ההקרבה נכונה, לא משאירה אותנו בעמדה רעה, ולא מיותרת בעמדה שמנצחת ממילא.
(function (global) {
  'use strict';
  const Chess = global.Chess;
  const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
  const MIN_SAC = 2; // כלי תמורת רגלי, או איכות (צריח תמורת כלי קל)

  const uci = (m) => Chess.sqName(m.from) + Chess.sqName(m.to) + (m.promotion || '');
  const val = (p) => VAL[p.toLowerCase()];

  function legalCaptures(g, onSq) {
    const me = g.turn, out = [];
    for (const m of g.pseudoMoves()) {
      if (!m.captured || (onSq !== undefined && m.to !== onSq)) continue;
      const u = g._make(m);
      if (!g.inCheck(me)) out.push(m);
      g._unmake(u);
    }
    return out;
  }

  // רווח החומר של מי שתורו מחילופים על משבצת אחת. משתמש רק בלקיחות חוקיות, ולכן מכבד ריתוקים.
  function see(g, sq) {
    let best = null;
    for (const m of legalCaptures(g, sq)) {
      const v = m.piece.toLowerCase() === 'k' ? 99 : val(m.piece);
      if (!best || v < best.v) best = { m, v };
    }
    if (!best) return 0;
    const u = g._make(best.m);
    const gain = val(best.m.captured) - see(g, sq);
    g._unmake(u);
    return Math.max(0, gain);
  }

  // הרווח הטוב ביותר מלקיחה כלשהי על הלוח
  function bestGain(g) {
    let best = 0;
    for (const m of legalCaptures(g)) {
      if (val(m.captured) <= best) continue;
      const u = g._make(m);
      best = Math.max(best, val(m.captured) - see(g, m.to));
      g._unmake(u);
    }
    return best;
  }

  // כמה חומר (נטו) היריב יכול לזכות בו אחרי המהלך m, כולל תשובת הלקיחה הטובה שלנו
  function exposure(g, m) {
    const taken = m.captured ? val(m.captured) : 0;
    const res = { loss: -taken, reply: null, sq: -1 };
    const u = g._make(m);
    for (const c of legalCaptures(g)) {
      // כלי שזה עתה הוכתר עלה לנו רק רגלי
      const v = m.promotion && c.to === m.to ? 1 : val(c.captured);
      if (v - taken <= res.loss) continue;
      const u2 = g._make(c);
      // רגלי בודד שחוזר אלינו לא מבטל הקרבה של כלי; כלי שחוזר – כן (זה חילוף)
      const back = bestGain(g), loss = v - taken - (back >= 2 ? back : 0);
      g._unmake(u2);
      if (loss > res.loss) { res.loss = loss; res.reply = uci(c); res.sq = c.to; res.piece = c.captured; }
    }
    g._unmake(u);
    return res;
  }

  // כל המהלכים בעמדה שהם הקרבה מרצון. prev = הקרבה שכבר עמדה באוויר מהמהלך הקודם שלנו.
  function sacrifices(fen, prevSq) {
    const g = new Chess(fen);
    const all = g.legalFast().map((m) => ({ m, e: exposure(g, m) }));
    if (all.length < 2) return [];
    // אם בכל מקרה מפסידים את הכלי – זו לא הקרבה
    const least = Math.min(...all.map((x) => Math.max(0, x.e.loss)));
    return all.filter(({ m, e }) =>
      e.loss >= MIN_SAC && e.loss - least >= MIN_SAC &&
      e.piece.toLowerCase() !== 'p' &&
      !(prevSq !== undefined && prevSq >= 0 && e.sq === prevSq && m.to !== prevSq))
      .map(({ m, e }) => ({ uci: uci(m), loss: e.loss, reply: e.reply, sq: e.sq, piece: e.piece.toLowerCase() }));
  }

  // הכלי שנשאר מוקרב אחרי מהלך ששוחק (כדי לא לספור את אותה הקרבה שוב במהלך הבא)
  function offeredSquare(fen, uciMove) {
    const g = new Chess(fen);
    const m = g.legalFast().find((x) => uci(x) === uciMove);
    if (!m) return -1;
    const e = exposure(g, m);
    return e.loss >= MIN_SAC ? e.sq : -1;
  }

  const clamp = (n) => Math.max(-1000, Math.min(1000, n));
  const LIMIT = { slack: 20, floor: -50, already: 500, edge: 40 };

  // שלב המנוע. score = ההקרבה, best = המהלך הטוב ביותר, alt = הטוב ביותר מלבד ההקרבה (מנקודת מבט השחקן)
  // forPuzzle: דורש גם שההקרבה תהיה עדיפה ממש על כל חלופה, כדי שתהיה תשובה אחת ברורה
  function judge({ score, best, alt, forPuzzle }) {
    if (clamp(best) - clamp(score) > LIMIT.slack) return false;
    if (score < LIMIT.floor) return false;
    if (alt !== null && alt >= LIMIT.already) return false;
    if (forPuzzle && alt !== null && clamp(score) - clamp(alt) < LIMIT.edge) return false;
    return true;
  }

  global.Brilliant = { sacrifices, offeredSquare, judge, bestGain, see, uci, VAL, LIMIT };
})(typeof window !== 'undefined' ? window : globalThis);
