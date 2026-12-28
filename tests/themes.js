// מפת חולשות: THEMES() במסוף של tests/index.html. העמדות מחידות פתוחות של Lichess (CC0)
window.THEMES = () => {
  const out = [], t = window.Themes;
  const T = (n, fen, line, want, not) => {
    const got = t.tactics(fen + ' - - 0 1', line.split(' '), fen.split(' ')[1], 0), ok = want.every((k) => got.has(k)) && !(not || []).some((k) => got.has(k)) && (want.length || !got.size);
    out.push(`${ok ? 'PASS' : 'FAIL'} ${n}${ok ? '' : ' got ' + [...got]}`);
  };
  T('fork after a trade', '3q3k/1p5p/p3p1p1/4Nr2/3P4/P4Q2/1P3NPP/2b2K2 w', 'f3f5 e6f5 e5f7 h8g8 f7d8', ['fork'], ['pin', 'skewer']);
  T('skewer', '8/2r5/5p1p/1pP5/1P1RKP1P/2k3P1/8/8 b', 'c7e7 e4d5 e7d7 d5e6 d7d4', ['skewer'], ['fork']);
  T('back rank', '5rk1/2Q2ppp/3R4/p4b2/2B1q3/4P1B1/Pr4PP/6K1 w', 'c7f7 f8f7 d6d8 e4e8 d8e8', ['back'], ['mate']);
  T('other mate', '8/4R2p/6pk/p3R3/P5P1/1p5P/2q5/7K w', 'g4g5 h6h5 e7h7', ['mate'], ['back']);
  T('trapped queen', 'r1b1r1k1/pp3ppp/2p2n2/3p4/8/3QPN2/PqP1BPPP/R3R1K1 w', 'e1b1 b2b6 b1b6', ['trap']);
  T('pinned pawn lets the queen in', '6r1/pp5k/4PBp1/2pb1PQp/3b4/3q3P/P5P1/4RR1K b', 'd3h3', ['pin', 'mate']);
  T('guard is pulled away', '1Q6/5ppk/4p1bp/R2pq3/8/7P/1R4P1/4Q1K1 b', 'e5e1 g1h2 e1a5', ['def', 'hang']);
  T('discovered check', '3rbrk1/pp4pp/2p5/3p1Bq1/3P4/1P2P2P/P1Q3PK/2R2R2 w', 'f5h7 g8h8 f1f8', ['disc', 'back']);
  T('even trade is nothing', '4k3/8/3p4/4n3/8/3N4/8/4K3 w', 'd3e5 d6e5 e1e2', []);
  T('a piece that only blocked a check is not pinned', '1rb3k1/4Rr1p/4p1pP/p7/1p6/5B2/1PP2bP1/1K1R4 w', 'd1d8 f7f8 e7g7 g8h8 d8f8', ['back'], ['pin']);
  const P = (id, o) => ({ id, type: 'mistake', ply: 30, fen: '3q3k/1p5p/p3p1p1/4Nr2/3P4/P4Q2/1P3NPP/2b2K2 w - - 0 1', played: { uci: 'h2h3' }, refute: [], lines: [{ pv: 'f3f5 e6f5 e5f7 h8g8 f7d8'.split(' ') }], before: 500, after: 0, meta: { color: 'w' }, ...o });
  const m = t.map([P('ta'), P('tb'), P('tc', { fen: 'rnbqkbnr/8/8/8/8/8/7P/RNBQKBNR w - - 0 1', lines: [] }), P('td', { fen: '4k3/8/8/8/8/8/P7/4K3 w - - 0 1', played: { uci: 'a2a3' }, lines: [] }), P('te', { meta: null })]);
  const f = m.list.find((x) => x.k === 'fork'); out.push(`${m.n === 5 && m.none === 1 && f.n === 2 && f.missed === 2 && !f.fell && m.list.some((x) => x.k === 'end') ? 'PASS' : 'FAIL'} map ${JSON.stringify(m)}`);
  return out.join('\n');
};
