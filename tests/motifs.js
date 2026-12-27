// סוגי טעויות: MOTIFS() במסוף של tests/index.html
window.MOTIFS = () => {
  let i = 0; const out = [];
  const T = (n, want, fen, played, refute, best, o) => {
    const p = { id: 'm' + i++, fen, played: { uci: played }, refute: refute.split(' ').filter(Boolean), lines: best ? [{ pv: best.split(' ') }] : [], before: 0, after: -300, kind: 'blunder', meta: { color: fen.split(' ')[1] }, ...o };
    const got = window.Motifs.of(p); out.push(`${got === want ? 'PASS' : 'FAIL'} ${n}${got === want ? '' : ' got ' + got}`);
  };
  const M = window.Engine.MATE || 100000;
  T('moved into a pawn', 'into', '4k3/8/3p4/8/8/3N4/8/4K3 w - - 0 1', 'd3e5', 'd6e5 e1e2');
  T('left a piece', 'left', '4k3/8/8/8/3n4/8/P7/3QK3 b - - 0 1', 'e8e7', 'd1d4 e7e6');
  T('knight fork', 'fork', 'r3k3/p7/8/3N4/8/8/8/4K3 b - - 0 1', 'a7a6', 'd5c7 e8d7 c7a8 d7c8 e1e2 c8b8');
  T('even trade is not a loss', null, '4k3/8/3p4/4n3/8/3N4/8/4K3 w - - 0 1', 'd3e5', 'd6e5 e1e2');
  T('did not take a free piece', 'free', '4k3/8/8/8/3n4/8/P7/3QK3 w - - 0 1', 'a2a3', 'e8e7', 'd1d4 e8e7', { kind: 'miss', before: 600, after: 0 });
  T('missed a fork', 'chance', 'r3k3/p7/8/3N4/8/8/8/4K3 w - - 0 1', 'e1e2', 'a7a6', 'd5c7 e8d7 c7a8 d7c8', { kind: 'miss', before: 500, after: 0 });
  T('hung a rook while winning', 'into', 'r7/p2k1Npp/2p5/8/3b1B2/7P/P4PP1/4rBK1 b - - 0 1', 'a8b8', 'f4b8 h7h6', 'a8f8 f7e5 d4e5 f4e5 e1e5', { kind: 'miss', before: 742, after: 0 });
  T('only pawns lost', null, '8/1k3p2/2pq1n1p/Q1p1p1p1/4P3/P4N1P/1PP2PP1/6K1 w - - 0 1', 'g2g4', 'd6d1 g1g2 d1c2 a5d2 c2e4', '', { before: 300, after: 0 });
  T('mate in one', 'mate', '4k3/8/8/8/8/8/8/4K3 w - - 0 1', 'e1e2', '', '', { after: -(M - 1) });
  T('mate far away is not a habit', null, '4k3/8/8/8/8/8/8/4K3 w - - 0 1', 'e1e2', '', '', { after: -(M - 11) });
  T('missed mate', 'mymate', '4k3/8/8/8/8/8/8/4K3 w - - 0 1', 'e1e2', '', '', { before: M - 2, after: 100 });
  T('broken data', null, '4k3/8/8/8/8/8/8/4K3 w - - 0 1', 'a1a5', 'zz', 'a1a8');
  return out.join('\n');
};
