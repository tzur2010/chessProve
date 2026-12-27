// היריב ב"נקמה": בוחר מהלך ברמה אנושית לפי דירוג, במקום תמיד את הטוב ביותר.
// המנוע נותן ציון לכל המהלכים, והבחירה אקראית: ככל שמהלך מפסיד יותר סיכויי ניצחון, הסיכוי שישוחק קטן.
// HEAT כויל לפי הטעות הממוצעת של שחקנים אמיתיים בכל דירוג (tests/rival.js, 27.12.2026). מ-2000 ומעלה זו הערכה: שם המדידה כבר לא מבדילה בין הרמות
(function (global) {
  'use strict';
  const HEAT = [[400, 0.2], [800, 0.14], [1200, 0.092], [1600, 0.075], [2000, 0.06], [2400, 0.045]];
  const SEARCH = { nodes: 60000, movetime: 900, multipv: 60 };
  const win = (cp) => 1 / (1 + Math.exp(-0.00368208 * Math.max(-1500, Math.min(1500, cp))));
  function heat(elo) {
    const T = HEAT;
    if (elo <= T[0][0]) return T[0][1];
    for (let i = 1; i < T.length; i++) if (elo <= T[i][0]) { const [a, x] = T[i - 1], [b, y] = T[i]; return x + (y - x) * (elo - a) / (b - a); }
    return T[T.length - 1][1];
  }
  // מחיר מהלך: אובדן סיכויי ניצחון, ועוד תוספת לפי חומר, כדי שגם בעמדה רעה היריב לא ייתן כלים בחינם
  const cost = (a, b) => win(a) - win(b) + (Math.max(-1500, Math.min(1500, a)) - Math.max(-1500, Math.min(1500, b))) / 2500;
  function odds(lines, h) {
    const w = lines.map((l) => Math.exp(-cost(lines[0].score, l.score) / h)), s = w.reduce((a, b) => a + b, 0);
    return w.map((x) => x / s);
  }
  function pick(lines, elo, rnd) {
    // כשהניצחון ברור כל המהלכים נראים שווים; כאן הוא לרוב הולך על המהלך הטוב, כדי שיסיים את המשחק
    const f = rnd || Math.random;
    if (lines[0].score > 1000 && f() < 0.75) return lines[0].pv[0];
    const o = odds(lines, heat(elo)); let r = f();
    for (let i = 0; i < o.length; i++) if ((r -= o[i]) <= 0) return lines[i].pv[0];
    return lines[0].pv[0];
  }
  global.Rival = { SEARCH, win, heat, odds, pick };
})(typeof window !== 'undefined' ? window : globalThis);
