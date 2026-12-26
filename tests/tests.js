// בדיקות: חוקי הלוח, הקרבות מפורסמות שחייבות להתגלות, ועמדות שאסור לסמן בהן בריליאנט.
const G = {
  opera: 'e4 e5 Nf3 d6 d4 Bg4 dxe5 Bxf3 Qxf3 dxe5 Bc4 Nf6 Qb3 Qe7 Nc3 c6 Bg5 b5 Nxb5 cxb5 Bxb5+ Nbd7 O-O-O Rd8 Rxd7 Rxd7 Rd1 Qe6 Bxd7+ Nxd7 Qb8+ Nxb8 Rd8#',
  fischer: 'Nf3 Nf6 c4 g6 Nc3 Bg7 d4 O-O Bf4 d5 Qb3 dxc4 Qxc4 c6 e4 Nbd7 Rd1 Nb6 Qc5 Bg4 Bg5 Na4 Qa3 Nxc3 bxc3 Nxe4 Bxe7 Qb6 Bc4 Nxc3 Bc5 Rfe8+ Kf1 Be6',
  kasparov: 'e4 d6 d4 Nf6 Nc3 g6 Be3 Bg7 Qd2 c6 f3 b5 Nge2 Nbd7 Bh6 Bxh6 Qxh6 Bb7 a3 e5 O-O-O Qe7 Kb1 a6 Nc1 O-O-O Nb3 exd4 Rxd4 c5 Rd1 Nb6 g3 Kb8 Na5 Ba8 Bh3 d5 Qf4+ Ka7 Rhe1 d4 Nd5 Nbxd5 exd5 Qd6 Rxd4 cxd4 Re7+',
  lasker: 'd4 e6 Nf3 f5 Nc3 Nf6 Bg5 Be7 Bxf6 Bxf6 e4 fxe4 Nxe4 b6 Ne5 O-O Bd3 Bb7 Qh5 Qe7 Qxh7+',
  reti: 'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Nf6 Qd3 e5 dxe5 Qa5+ Bd2 Qxe5 O-O-O Nxe4 Qd8+',
  greek: 'e4 e6 d4 d5 Nc3 Nf6 e5 Nfd7 Nf3 Bb4 Bd3 O-O Bxh7+',
  legal: 'e4 e5 Nf3 d6 Bc4 Bg4 Nc3 g6 Nxe5',
  evergreen: 'e4 e5 Nf3 Nc6 Bc4 Bc5 b4 Bxb4 c3 Ba5 d4 exd4 O-O d3 Qb3 Qf6 e5 Qg6 Re1 Nge7 Ba3 b5 Qxb5 Rb8 Qa4 Bb6 Nbd2 Bb7 Ne4 Qf5 Bxd3 Qh5 Nf6+ gxf6 exf6 Rg8 Rad1 Qxf3 Rxe7+ Nxe7 Qxd7+',
  marshall: 'd4 e6 e4 d5 Nc3 c5 Nf3 Nc6 exd5 exd5 Be2 Nf6 O-O Be7 Bg5 O-O dxc5 Be6 Nd4 Bxc5 Nxe6 fxe6 Bg4 Qd6 Bh3 Rae8 Qd2 Bb4 Bxf6 Rxf6 Rad1 Qc5 Qe2 Bxc3 bxc3 Qxc3 Rxd5 Nd4 Qh5 Ref8 Re5 Rh6 Qg5 Rxh3 Rc5 Qg3',
  spanish: 'e4 e5 Nf3 Nc6 Bb5 a6 Bxc6', noah: 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 d6 d4 b5 Bb3 Nxd4 Nxd4 exd4 Qxd4 c5 Qd5 Be6 Qc6+ Bd7 Qd5 c4 Bxc4',
  gambit: 'd4 d5 c4', scandi: 'e4 d5 exd5 Qxd5 Nc3', italian: 'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3', trade: 'd4 d5 Nf3 Nf6 Bf4 Bf5 e3 e6 Bd3 Bxd3',
};
// [שם, משחק, אינדקס חצי-מהלך (‎-1 = אחרון), ציפייה: מהלך / null = אסור לזהות / '?' = רק לדווח]
const CASES = [
  ['Legal trap', 'legal', -1, 'c3', 1], ['Opera 10.Nxb5', 'opera', 18, 'Nxb5'], ['Opera 13.Rxd7', 'opera', 24, '?'], ['Opera 16.Qb8+', 'opera', 30, '?'],
  ['Fischer 11..Na4', 'fischer', 21, 'Na4'], ['Fischer 17..Be6', 'fischer', -1, 'Be6'], ['Kasparov 25.Re7+', 'kasparov', -1, 'Re7+'],
  ['Lasker Qxh7+', 'lasker', -1, 'Qxh7+'], ['Reti Qd8+', 'reti', -1, 'Qd8+'], ['Greek gift', 'greek', -1, 'Bxh7+'],
  ['Evergreen Rxe7+', 'evergreen', -3, '?'], ['Evergreen Qxd7+', 'evergreen', -1, 'Qxd7+'], ['Marshall Qg3', 'marshall', -1, '?'],
  ['Smothered mate', '3q1r1k/6pp/7N/8/2Q5/8/5PPP/6K1 w - - 0 1', 0, 'Qg8+'],
  ['NO spanish', 'spanish', -1, null], ['NO noah (trapped)', 'noah', -1, null], ['NO gambit', 'gambit', -1, null], ['NO scandi', 'scandi', -1, null],
  ['NO italian', 'italian', -1, null], ['NO trade', 'trade', -1, null], ['NO already won', '6k1/5ppp/8/8/8/8/1Q3PPP/R3R1K1 w - - 0 1', 0, null],
];
CASES[0][3] = 'Nxe5';

function fenOf(src, idx) {
  if (src.includes('/')) return src;
  const s = G[src].split(' '), g = new Chess(), n = idx < 0 ? s.length + idx : idx;
  for (let i = 0; i < n; i++) if (!g.move(s[i])) throw new Error(src + ' bad move ' + s[i]);
  return g.fen();
}
const sanOf = (fen, u) => new Chess(fen).moves().find((m) => Brilliant.uci(m) === u).san;

// מריץ בדיוק את אותה פונקציה שהאפליקציה משתמשת בה
async function findBrilliants(eng, fen) {
  const r = await eng.go(fen, Analysis.FAST);
  const hit = await Analysis.hunt(eng, fen, { score: r.score, best: r.best }, -1, null);
  return hit ? { found: [{ san: sanOf(fen, hit.sac.uci), score: hit.v.score, alt: hit.v.alt }] } : { found: [] };
}
function perft(g, d) { if (!d) return 1; let n = 0; for (const m of g.legalFast()) { if (d === 1) { n++; continue; } const u = g._make(m); n += perft(g, d - 1); g._unmake(u); } return n; }

window.RUN = async (names) => {
  const t0 = performance.now(), log = []; const say = (s) => { log.push(s); out.textContent = log.join('\n'); };
  const kiwi = 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1';
  const p1 = perft(new Chess(), 3), p2 = perft(new Chess(kiwi), 2);
  say(`${p1 === 8902 && p2 === 2039 ? 'PASS' : 'FAIL'} perft ${p1} ${p2}`);
  const q = CASES.slice();
  await Promise.all([0, 1, 2, 3].map(async () => {
    const eng = new Engine();
    for (let c; (c = q.shift());) {
      const [name, src, idx, want] = c;
      const r = await findBrilliants(eng, fenOf(src, idx));
      const ok = want === '?' ? 'INFO' : want === null ? (r.found.length ? 'FAIL' : 'PASS') : (r.found.some((f) => f.san === want) ? 'PASS' : 'FAIL');
      say(`${ok} ${name} | ${JSON.stringify(r)}`);
    }
    eng.quit();
  }));
  say(`done ${Math.round(performance.now() - t0)}ms`);
  return log.join('\n');
};
RUN().then((r) => { window.RESULT = r; }, (e) => { window.RESULT = 'ERR ' + e.stack; out.textContent += '\n' + window.RESULT; });

// שיעור הבריליאנטים במשחקים אמיתיים: REAL('username', 12)
window.REAL = async (user, limit) => {
  const now = Date.now() / 1000, t0 = performance.now();
  const list = new Analysis.GameQueue();
  ChessCom.games(user, { classes: ['rapid', 'blitz', 'bullet'], from: now - 86400 * 400, to: now, limit }, (g) => list.push(g)).then(() => list.close());
  const res = { by: [], mistakes: [], brilliants: [], played: [], first: 0, times: [] };
  let done = 0;
  const p = Analysis.scanGames(list, user, {
    emit(x) {
      if (!res.first && x.type === 'puzzle') res.first = Math.round(performance.now() - t0);
      if (x.type === 'played') res.played.push(`${x.item.san} | ${x.item.fen}`);
      else if (x.puzzle.type === 'brilliant') res.brilliants.push(`${sanOf(x.puzzle.fen, x.puzzle.best)} ${x.puzzle.before} alt ${x.puzzle.alt} | ${x.puzzle.fen}`);
      else res.mistakes.push(`${x.puzzle.played.san} ${x.puzzle.before}->${x.puzzle.after} best ${sanOf(x.puzzle.fen, x.puzzle.best)} ${x.puzzle.kind}`);
    },
    gameDone(raw) { done++; res.done = done; res.ms = Math.round(performance.now() - t0); },
  });
  window.LIVE = res; await p; res.finished = true; return res;
};
