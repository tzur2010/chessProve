// סיווג מהלכים לפי הכללים שפרסמה Chess.com ("Classification V2"):
// https://support.chess.com/en/articles/8572705
//
// רשמי: הגבולות ב-BANDS, וההגדרות המילוליות של Great / Brilliant / Miss / Tricky.
// הערכה שלנו (לא פורסם): הנוסחה שממירה הערכה ודירוג לנקודות צפויות, והמספרים ב-RULES.
(function (global) {
  'use strict';
  const { Chess, Brilliant } = global;
  const MATE_ZONE = 9500;
  // כמה נקודות צפויות אובדות לעומת המהלך הטוב ביותר (גבול עליון)
  const BANDS = [['excellent', 0.02], ['good', 0.05], ['inaccuracy', 0.10], ['mistake', 0.20], ['blunder', Infinity]];
  const RULES = {
    bestCp: 5,          // הפרש שהוא רעש חישוב ולא הבדל אמיתי
    win: 0.70, lose: 0.30, // מתי עמדה "מנצחת" או "מפסידה"
    oppErr: 0.10,       // כמה היריב צריך לטעות כדי שיהיה מה לפספס
    missFloor: 0.24,    // מתחת לזה העמדה כבר אבודה, וזו טעות גסה ולא רק פספוס
    decided: 0.90,      // מעל זה מנצחים ממילא, ואין "מהלך נהדר"
    trickyMin: 0.35,    // מהלך טריקי לא משאיר אותנו בעמדה גרועה מזו
  };
  const clampN = (n, a, b) => Math.max(a, Math.min(b, n));

  // נקודות צפויות 0..1. אצל שחקן חזק אותו יתרון שווה יותר, ולכן העקומה תלולה יותר
  function expected(score, rating) {
    if (score > MATE_ZONE) return 1;
    if (score < -MATE_ZONE) return 0;
    const k = clampN(0.0035 + ((rating || 1500) - 1500) * 9e-7, 0.0026, 0.0046);
    return 1 / (1 + Math.exp(-k * score));
  }

  // סיווג לפי אובדן נקודות, כולל "פספוס". prev = ההערכה לפני מהלך היריב (מהצד של השחקן), או null
  function byLoss({ before, after, prev, rating }) {
    const b = expected(before, rating), a = expected(after, rating), loss = Math.max(0, b - a);
    let g = BANDS.find(([, max]) => loss < max)[0];
    // פספוס: היריב טעה, הייתה עמדה מנצחת, ואחרי המהלך היא כבר לא מנצחת אבל גם לא אבודה
    if ((g === 'mistake' || g === 'blunder') && b >= RULES.win && a < RULES.win && a > RULES.missFloor &&
      prev !== null && prev !== undefined && b - expected(prev, rating) >= RULES.oppErr) g = 'miss';
    return { grade: g, loss };
  }

  // מהלך נהדר: המהלך הטוב היחיד, או כזה שהופך את התוצאה הצפויה. alt = החלופה הטובה ביותר
  function isGreat({ score, alt, rating, recapture }) {
    if (alt === null || alt === undefined || recapture) return false;
    const s = expected(score, rating), a = expected(alt, rating);
    if (a >= RULES.decided || s < RULES.lose) return false;
    const need = clampN(0.10 + ((rating || 1500) - 1000) * 5e-5, 0.10, 0.18); // נדיב יותר לשחקנים חדשים
    return s - a >= need;
  }

  // אילו איומים טקטיים המהלך יוצר: mate, fork, discovered, sac
  function motifs(fen, u) {
    const g = new Chess(fen), out = new Set();
    const m = g.legalFast().find((x) => Brilliant.uci(x) === u);
    if (!m) return out;
    if (Brilliant.sacrifices(fen).some((s) => s.uci === u)) out.add('sac');
    const me = g.turn, key = (x) => x.from + '-' + x.to;
    const had = new Set(g.legalFast().filter((x) => x.captured).map(key));
    g._make(m);
    const check = g.inCheck();
    g.turn = me; g.ep = -1; // מה היינו עושים אילו התור נשאר שלנו
    let targets = 0;
    for (const c of g.pseudoMoves()) {
      const king = c.captured && c.captured.toLowerCase() === 'k';
      if (c.from === m.to && king) { targets++; continue; }
      if (king) { out.add('discovered'); continue; }
      const un = g._make(c), legal = !g.inCheck(me);
      if (legal && !check && g.inCheck() && !g.legalFast().length) out.add('mate');
      const gain = legal && c.captured && !c.promotion ? Brilliant.VAL[c.captured.toLowerCase()] - Brilliant.see(g, c.to) : 0;
      g._unmake(un);
      if (gain >= 2 && c.from === m.to) targets++;
      if (gain >= 3 && c.from !== m.to && c.from !== m.from && !had.has(key(c)) && c.to !== m.to) out.add('discovered');
    }
    if (targets >= 2) out.add('fork');
    return out;
  }

  // נסיגה או לקיחה חזרה פשוטה אינן "טריקיות"
  function plain(fen, u, prevUci) {
    const g = new Chess(fen), m = g.legalFast().find((x) => Brilliant.uci(x) === u);
    const back = g.turn === 'w' ? (m.to >> 3) > (m.from >> 3) : (m.to >> 3) < (m.from >> 3);
    return { retreat: back && !m.captured, recapture: !!m.captured && !!prevUci && prevUci.slice(2, 4) === u.slice(2, 4) };
  }

  // סוג האיום שהופך את המהלך למועמד לטריקי, או null. נבדק רק על "טוב" ו"אי-דיוק"
  function trickIdea(fen, u, bestUci, prevUci) {
    const mine = motifs(fen, u);
    const pl = plain(fen, u, prevUci);
    if (pl.recapture || (pl.retreat && !mine.has('sac'))) return null;
    const best = motifs(fen, bestUci);
    return ['sac', 'mate', 'fork', 'discovered'].find((k) => mine.has(k) && !best.has(k)) || null;
  }

  // האם ליריב באמת קשה: מעט תשובות מחזיקות, והתשובה הטבעית (לקחת את הכלי שהוצע) היא לא אחת מהן.
  // lines = התשובות הטובות של היריב, מהצד שלו. u = המהלך שלנו
  function hardToAnswer(fen, u, lines, replies, rating) {
    if (!lines.length) return false;
    const top = expected(lines[0].score, rating);
    if (1 - top < RULES.trickyMin) return false; // עמדה רעה מדי בשביל "מהלך סביר"
    const good = lines.filter((l) => top - expected(l.score, rating) < 0.05);
    const max = rating < 1000 ? 3 : rating < 1800 ? 2 : 1; // ככל שהיריבים חזקים יותר, צריך איום קשה יותר
    if (good.length > max || replies < good.length + 3) return false;
    const sac = Brilliant.sacrifices(fen).find((s) => s.uci === u);
    const bait = [u.slice(2, 4)]; if (sac) bait.push(Chess.sqName(sac.sq));
    return !good.some((l) => bait.includes(l.pv[0].slice(2, 4)));
  }

  global.Classify = { expected, byLoss, isGreat, motifs, plain, trickIdea, hardToAnswer, BANDS, RULES };
})(typeof window !== 'undefined' ? window : globalThis);
