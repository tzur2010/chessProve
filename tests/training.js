// בדיקות לאימון היומי. שימוש במסוף של tests/index.html: TRAIN()
window.TRAIN = () => {
  const out = [], T = (n, ok) => out.push((ok ? 'PASS ' : 'FAIL ') + n), t = window.Training;
  const P = (id, type) => ({ id, type }), make = (m, b) => { const db = { puzzles: {}, res: {}, done: {} }; for (let i = 0; i < m; i++) db.puzzles['m' + i] = P('m' + i, 'mistake'); for (let i = 0; i < b; i++) db.puzzles['b' + i] = P('b' + i, 'brilliant'); t.init(db, 100); return db; };
  const o = (db, m, b, fill) => ({ mistakes: Object.values(db.puzzles).filter((p) => p.type === 'mistake'), brilliants: Object.values(db.puzzles).filter((p) => p.type === 'brilliant'), m, b, fill });
  const ans = (db, id, ok, d) => { db.res[id] = db.res[id] || { solved: false, firstTry: ok }; if (ok) db.res[id].solved = true; return t.answer(db, id, ok, d); };
  let db = make(10, 3), day = t.plan(db, o(db, 4, 1, true), 100);
  T('five a day, one brilliant', day.ids.length === 5 && day.ids.filter((x) => x[0] === 'b').length === 1);
  T('plan is stable', t.plan(db, o(db, 4, 1, true), 100).ids.join() === day.ids.join());
  const r = day.ids.map((id, i) => ans(db, id, i !== 0, 100));
  T('finishes only on the last', r.join() === 'false,false,false,false,true'); T('streak 1', t.streak(db, 100) === 1);
  T('done stays done', t.plan(db, o(db, 4, 1, true), 100).ids.join() === day.ids.join());
  T('failed is due tomorrow', t.dueOn(db, 100) === 0 && t.dueOn(db, 101) === 1);
  { const x = make(8, 0); t.plan(x, o(x, 4, 1, true), 100); ans(x, 'm0', false, 100); ans(x, 'm0', true, 100); T('solved stays away while mistakes are open', !t.plan(x, o(x, 4, 1, true), 101).ids.includes('m0'));
    x.day = { d: 101, ids: ['m0', 'm1'], done: { m1: 1 } }; const w = t.plan(x, o(x, 2, 0, false), 101).ids; T('solved is swapped out of a running day', w.length === 2 && !w.includes('m0') && w.includes('m1'));
    for (let i = 1; i < 8; i++) ans(x, 'm' + i, true, 101); T('solved comes back when all are solved', t.plan(x, o(x, 4, 1, true), 102).ids.join() === 'm0'); }
  day = t.plan(db, o(db, 4, 1, true), 101); T('new day: new puzzles first', day.ids.join() === 'm4,m5,m6,m7,b1');
  { const x = make(3, 0); ans(x, 'm0', false, 100); ans(x, 'm1', true, 100); T('new, then unsolved, never solved', t.plan(x, o(x, 4, 1, true), 101).ids.join() === 'm2,m0');
    const y = make(1, 0); ans(y, 'm0', false, 100); t.plan(y, o(y, 1, 0, false), 101); y.puzzles.m9 = P('m9', 'mistake'); T('puzzle found later today replaces an old one', t.plan(y, o(y, 1, 0, false), 101).ids.join() === 'm9');
    const z = make(1, 1); ans(z, 'm0', false, 100); ans(z, 'm0', true, 100); T('solved waits for unsolved brilliants too', t.plan(z, o(z, 4, 1, true), 101).ids.join() === 'b0'); }
  day.ids.forEach((id) => ans(db, id, true, 101)); ans(db, 'm0', true, 101); T('streak 2', t.streak(db, 101) === 2 && t.streak(db, 102) === 2); T('streak lost after a missed day', t.streak(db, 103) === 0);
  T('next review in 3 days', db.srs.m0.due === 104); ans(db, 'm0', true, 102); T('early answer changes nothing', db.srs.m0.due === 104);
  ans(db, 'm0', true, 104); T('then 7', db.srs.m0.due === 111); ans(db, 'm0', true, 111); T('learned after three', !db.srs.m0 && db.learned === 1);
  db.puzzles.m20 = P('m20', 'mistake'); day = t.plan(db, o(db, 4, 1, true), 120); day.ids.forEach((id) => ans(db, id, true, 120)); T('streak restarts, best kept', t.streak(db, 120) === 1 && db.streak.best === 2);
  db = make(10, 3); day = t.plan(db, o(db, 2, 1, false), 100); T('free plan: 2 + 1', day.ids.join() === 'm0,m1,b0');
  db = make(10, 0); T('no brilliants: fill', t.plan(db, o(db, 4, 1, true), 100).ids.length === 5); T('nothing at all', t.plan(make(0, 0), o(make(0, 0), 4, 1, true), 100).ids.length === 0 && !t.complete({ ids: [], done: {} }));
  db = make(1, 0); t.plan(db, o(db, 4, 1, true), 100); db.puzzles.m9 = P('m9', 'mistake'); T('grows while scanning', t.plan(db, o(db, 4, 1, true), 100).ids.length === 2);
  db = make(1, 1); db.puzzles.m0.fen = db.puzzles.b0.fen = 'same'; T('same position only once', t.plan(db, o(db, 4, 1, true), 100).ids.join() === 'm0');
  { const x = make(3, 0); x.day = { d: 100, ids: ['m0'], done: {} }; T('position solved in another game is swapped out', t.plan(x, { ...o(x, 1, 0, false), solved: (p) => p.id === 'm0' }, 100).ids.join() === 'm1'); }
  db = make(1, 0); t.plan(db, o(db, 4, 1, true), 100); db.puzzles.m9 = P('m9', 'mistake');
  delete db.puzzles.m9; T('removed puzzle leaves the plan', t.plan(db, o(db, 4, 1, true), 100).ids.join() === 'm0');
  db = { puzzles: { a: P('a', 'mistake'), b: P('b', 'mistake') }, res: { a: { firstTry: false, solved: true }, b: { firstTry: true, solved: true }, gone: { firstTry: false } }, done: {} }; t.init(db, 100); T('old results seed reviews', Object.keys(db.srs).join() === 'a');
  T('phase of a move', t.phase('rnbqkbnr/8/8/8/8/8/8/RNBQKBNR w - - 0 1', 8) === 0 && t.phase('rnbqkbnr/8/8/8/8/8/8/RNBQKBNR w - - 0 1', 20) === 1 && t.phase('4k3/8/8/8/8/8/4R3/4K3 w - - 0 1', 90) === 2);
  T('accuracy', t.accuracy(50, 50) === 100 && t.accuracy(0, 40) === 100 && t.accuracy(0, -100) > 60 && t.accuracy(0, -100) < 80 && t.accuracy(300, -300) < 20 && t.accuracy(5000, 1200) === 100);
  { const a = t.average([1, ['blitz', 900, 10, 700, 10, 0, 0], ['rapid', 1000, 10, 900, 10, 160, 2]]); T('average by phase', a.games === 2 && a.ph[0].toFixed(1) === '89.3' && a.ph[1].toFixed(1) === '57.4' && a.ph[2] === null); }
  T('day changes at local midnight', t.today(new Date(2026, 11, 28, 0, 1)) - t.today(new Date(2026, 11, 27, 23, 59)) === 1 && t.today(new Date(2026, 2, 28, 12)) - t.today(new Date(2026, 2, 27, 12)) === 1);
  return out.join('\n');
};
