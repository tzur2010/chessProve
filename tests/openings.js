// בדיקות לאימון הפתיחה. שימוש במסוף של tests/index.html: OPENINGS() , וגם await OPENFIND() שמריץ את המנוע
(function () {
  const game = (moves, o) => ({ url: 'https://www.chess.com/game/live/' + Math.random(), rules: 'chess', time_class: 'rapid', time_control: '600', end_time: 1766000000,
    white: { username: o.w || 'me', rating: 1200, result: 'win' }, black: { username: o.b || 'you', rating: 1200, result: 'resigned' },
    pgn: `[Event "Live Chess"]\n${o.fen ? `[SetUp "1"]\n[FEN "${o.fen}"]\n` : ''}[ECOUrl "https://www.chess.com/openings/Italian-Game-Two-Knights-Defense-4.Ng5"]\n\n${moves} 1-0\n` });
  const A = '1. e4 {[%clk 0:09:59]} 1... e5 {[%clk 0:09:58]} 2. Qh5 {[%clk 0:09:57]} 2... Nc6 {[%clk 0:09:50]} 3. Qxf7+ {[%clk 0:09:40]} 3... Kxf7 {[%clk 0:09:30]}';
  window.OPENINGS = () => {
    const out = [], ok = (n, c) => out.push(`${c ? 'PASS' : 'FAIL'} ${n}`), T = Openings;
    const t = T.tree([game(A, {}), game(A, {}), game(A, {}), game('1. d4 d5', {}), game('1. e4 c5 2. Nf3', { w: 'you', b: 'Me' }), game(A, { fen: 'x' })], 'me');
    const start = [...t.nodes.values()].find((x) => !x.ply);
    ok('games counted, custom start skipped', t.games === 5);
    ok('start position', start.n === 4 && start.moves.e2e4.n === 3 && start.moves.d2d4.n === 1);
    ok('name without moves', start.moves.e2e4.names['Italian Game Two Knights Defense'] === 3);
    ok('black side', [...t.nodes.values()].some((x) => x.color === 'b' && x.ply === 1 && x.moves.c7c5.n === 1));
    ok('repeated sorted', T.repeated(t).length === 3 && T.repeated(t).every((r) => r.m.n === 3));
    ok('habits', JSON.stringify(T.habits(t)) === '[{"color":"w","vs":"","san":"e4","n":3,"of":4}]');
    const long = Array.from({ length: 14 }, (_, i) => `${i + 1}. ${i % 2 ? 'Ng1' : 'Nf3'} ${i % 2 ? 'Ng8' : 'Nf6'}`).join(' ');
    ok('first 10 moves only', Math.max(...[...T.tree([game(long, {})], 'me').nodes.values()].map((x) => x.ply)) < 20);
    ok('text', T.text(['e4', 'e5', 'Nf3']) === '1. e4 e5 2. Nf3' && T.text(['e4', 'e5', 'Nf3', 'Nc6'], 1) === '… 2... Nc6' && T.text([]) === '');
    return out.join('\n');
  };
  window.OPENFIND = async () => {
    const t = Openings.tree([game(A, {}), game(A, {}), game(A, {})], 'me'), r = await Openings.find(t, 1, { alive: () => true, progress() {} }), p = r[0];
    return (p && p.played.san === 'Qxf7+' && p.n === 3 && p.before > p.after + 500 && p.lines[0].pv.length > 3 ? 'PASS ' : 'FAIL ') + r.map((x) => `${x.played.san} ${x.grade}`);
  };
})();
