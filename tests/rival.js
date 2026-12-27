// כיול היריב: כמה סיכויי ניצחון מפסידים במהלך שחקנים אמיתיים בכל דירוג, ואיזה HEAT נותן אותו ממוצע.
// שימוש במסוף של tests/index.html: await CALIBRATE(games) כאשר games = [{ pgn, w, b }] (דירוג הלבן והשחור)
window.CALIBRATE = async (games, o = {}) => {
  const R = window.Rival, HS = [0.005, 0.01, 0.015, 0.02, 0.03, 0.04, 0.05, 0.065, 0.08, 0.1, 0.13, 0.17, 0.22], B = {}, jobs = [];
  for (const g of games) {
    let p; try { p = ChessCom.parsePgn(g.pgn); } catch (e) { continue; }
    for (let i = 8; i < p.moves.length; i += o.step || 3) { const e = p.fens[i].split(' ')[1] === 'w' ? g.w : g.b; jobs.push([p.fens[i], p.moves[i].uci, Math.round(e / 400) * 400]); }
  }
  const run = async () => {
    const eng = new Engine();
    for (let j; (j = jobs.pop());) {
      const { lines } = await eng.go(j[0], R.SEARCH), top = R.win(lines[0].score);
      if (top < 0.1 || top > 0.9 || lines.length < 2) continue; // עמדות מוכרעות לא מלמדות
      const h = lines.find((l) => l.pv[0] === j[1]); if (!h) continue;
      const b = B[j[2]] = B[j[2]] || { n: 0, human: 0, best: 0, big: 0, bot: HS.map(() => 0), bb: HS.map(() => 0) };
      const loss = top - R.win(h.score); b.n++; b.human += loss; if (loss > 0.2) b.big++; if (h === lines[0]) b.best++;
      HS.forEach((x, i) => { R.odds(lines, x).forEach((q, k) => { const l = top - R.win(lines[k].score); b.bot[i] += q * l; if (l > 0.2) b.bb[i] += q; }); });
    }
    eng.quit();
  };
  await Promise.all(Array.from({ length: o.workers || Math.max(1, Math.min(6, (navigator.hardwareConcurrency || 4) - 2)) }, run));
  return Object.entries(B).map(([e, b]) => {
    const h = b.human / b.n, m = b.bot.map((x) => x / b.n); let k = m.findIndex((x) => x >= h); if (k < 0) k = m.length - 1;
    const heat = k ? HS[k - 1] + (HS[k] - HS[k - 1]) * (h - m[k - 1]) / (m[k] - m[k - 1]) : HS[0];
    return `${e}: n=${b.n} loss=${h.toFixed(4)} best=${(b.best / b.n).toFixed(2)} big=${(b.big / b.n).toFixed(3)} heat=${heat.toFixed(4)} botbig=${(b.bb[k] / b.n).toFixed(3)}`;
  }).join('\n');
};
// בדיקת היגיון מהירה: RIVAL()
window.RIVAL = () => {
  const R = window.Rival, L = [['a', 30], ['b', 10], ['c', -60], ['d', -900]].map(([u, score]) => ({ pv: [u], score })), out = [], T = (n, ok) => out.push((ok ? 'PASS ' : 'FAIL ') + n);
  T('odds sum to 1', Math.abs(R.odds(L, 0.1).reduce((a, b) => a + b, 0) - 1) < 1e-9);
  T('stronger picks best more', R.odds(L, R.heat(2000))[0] > R.odds(L, R.heat(800))[0]);
  T('1200 rarely gives a queen', R.odds(L, R.heat(1200))[3] < 0.005);
  const lost = [['a', -700], ['b', -1500]].map(([u, score]) => ({ pv: [u], score })); T('also when losing', R.odds(lost, R.heat(1200))[1] < 0.05);
  T('mate is always first', R.pick([{ pv: ['m'], score: 9999 }, { pv: ['x'], score: -200 }], 1500, () => 0.5) === 'm');
  T('heat falls with rating', [300, 700, 1100, 1500, 1900, 2300, 3000].every((e, i, a) => !i || R.heat(e) <= R.heat(a[i - 1])));
  return out.join('\n');
};
