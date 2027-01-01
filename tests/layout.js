// בדיקת פריסה: כל המסכים בכל גודל מכשיר, בשתי השפות. שימוש במסוף של tests/index.html: await LAYOUT()
// משתמש בחשבון מדומה ב-localStorage של localhost בלבד, ומחזיר את מה שהיה שם
window.SIZES = [[320, 568], [360, 640], [375, 667], [390, 844], [412, 915], [667, 375], [844, 390], [768, 1024], [1024, 768], [1366, 768], [1920, 1080]];
window.LAYOUT = async (only) => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms)), out = new Set(), saved = { ...localStorage };
  const meta = { color: 'w', myRating: 1512, oppRating: 1498, opp: 'averylongopponentname_2000', result: 'loss', tc: 'rapid', control: '900+10', url: 'https://www.chess.com/game/live/1', end: 1766000000 };
  const p = { id: 'x1', type: 'mistake', kind: 'blunder', grade: 'blunder', clock: '0:04:31', fen: 'rn1qkbnr/ppp2p1p/3p2p1/4p3/2B1P1b1/2N2N2/PPPP1PPP/R1BQK2R w KQkq - 0 5', ply: 8, prevFen: null, prevUci: null, prev: null, played: { san: 'h3', uci: 'h2h3' }, best: 'f3e5', before: 219, after: 60, alt: 60, refute: ['g4f3', 'd1f3'], lines: [{ uci: 'f3e5', score: 219, pv: ['f3e5'] }], accept: ['g4d1', 'c4f7', 'e8e7', 'c3d5'], meta };
  const db = { puzzles: { x1: p, x3: { ...p, id: 'x3', fen: p.fen.replace('0 5', '0 6') }, x2: { ...p, id: 'x2', type: 'brilliant', kind: 'brilliant', sac: { uci: 'f3e5', piece: 'q' } } }, done: { a: 1 }, res: { x1: { solved: true, firstTry: true }, ...Object.fromEntries(Array.from({ length: 230 }, (_, j) => ['s' + j, { solved: true }])) }, fav: { x1: 1 }, played: { a: { id: 'a', san: 'Nxe5', move: 23, meta } }, kpi: { sessions: [], first: [] } };
  for (let i = 4; i < 9; i++) db.puzzles['x' + i] = { ...p, id: 'x' + i, lines: [{ uci: 'f3e5', score: 219, pv: ['f3e5', 'g4d1', 'c4f7', 'e8e7', 'c3d5'] }] }; // למפת החולשות
  const om = { ...p, id: 'o:1', open: true, grade: 'mistake', n: 5, of: 12, name: 'Queens Pawn Opening Chigorin Variation', path: 'd4 d5 Nc3 Nf6 Bf4 Nc6 Nb5 e5 Bxe5 Bd6 Nxd6+ cxd6'.split(' '), refute: ['g4f3', 'd1f3', 'g8f6', 'd2d3', 'b8c6'], lines: [{ uci: 'f3e5', score: 219, pv: ['f3e5', 'g4d1', 'c4f7', 'e8e7', 'c3d5'] }] };
  db.open = { t: Date.now(), k: 'rapid,blitz,daily', games: 287, ok: { 'o:2': 1 }, items: [1, 2, 3, 4, 5, 6, 7].map((i) => ({ ...om, id: 'o:' + i })), habits: [{ color: 'w', vs: '', san: 'e4', n: 90, of: 100 }, { color: 'b', vs: 'e4', san: 'c5', n: 40, of: 60 }] };
  const check = (w, name) => {
    const d = w.document, W = w.innerWidth, H = w.innerHeight, say = (t) => out.add(`${W}x${H} ${w.I18N.lang} ${name}: ${t}`);
    const tag = (e) => `${e.tagName.toLowerCase()}${e.id ? '#' + e.id : ''}${e.dataset.a ? '[' + e.dataset.a + ']' : ''}.${String(e.className.baseVal ?? e.className).split(' ')[0]} "${(e.textContent || '').trim().slice(0, 18)}"`;
    if (d.documentElement.scrollWidth > W + 1) say(`page wider by ${d.documentElement.scrollWidth - W}`);
    // כפתורים בסרגל העליון שעולים זה על זה
    const nb = [...d.querySelectorAll('.nav button')].map((e) => [e, e.getBoundingClientRect()]).filter(([, r]) => r.width);
    nb.forEach(([a, x], i) => nb.slice(i + 1).forEach(([b, y]) => { if (Math.min(x.right, y.right) - Math.max(x.left, y.left) > 1 && Math.min(x.bottom, y.bottom) - Math.max(x.top, y.top) > 1) say(`nav overlap ${tag(a)} ${tag(b)}`); }));
    const play = d.querySelector('.play');
    for (const e of d.querySelectorAll('button,a,input:not([type=checkbox]),textarea,h1,h2,p,.boardwrap')) {
      const r = e.getBoundingClientRect(); if (!r.width || e.closest('details:not([open])') && e.tagName !== 'SUMMARY') continue;
      if (r.left < -1 || r.right > W + 1) say(`out of screen ${tag(e)} ${r.left | 0}..${r.right | 0}`);
      if (e.scrollWidth > e.clientWidth + 1 && e.clientWidth && !['P', 'A', 'H1', 'H2'].includes(e.tagName) && w.getComputedStyle(e).overflow !== 'visible' && !e.matches('.boardwrap')) say(`text cut ${tag(e)}`);
      if (e.matches('button') && (r.height < 32 || r.width < 32)) say(`small target ${tag(e)} ${r.width | 0}x${r.height | 0}`);
      if (e.matches('input,textarea') && parseFloat(w.getComputedStyle(e).fontSize) < 16) say(`iOS will zoom ${tag(e)}`);
      if (e.matches('input,textarea')) { const c = w.getComputedStyle(e).color.match(/\d+/g); if (+c[0] < 150) say(`dark text ${tag(e)}`); }
    }
    if (play) {
      const b = d.querySelector('.board').getBoundingClientRect(), a = [...d.querySelectorAll('.panel .btn')].map((x) => x.getBoundingClientRect().bottom), end = Math.max(...a), m = d.querySelector('.msg');
      if (b.width < Math.min(W, H) * .6 && b.width < 420) say(`small board ${b.width | 0}`);
      if (Math.abs(b.width - b.height) > 1) say(`board not square ${b.width | 0}x${b.height | 0}`);
      const ctx = d.querySelector('.ctx'), who = d.querySelector('.who'); if (ctx.scrollWidth > ctx.clientWidth + 1 || who && who.scrollWidth > who.clientWidth + 1) say('title cut'); if (who && d.querySelector('.opp').clientWidth < 70) say(`opponent name only ${d.querySelector('.opp').clientWidth}px`);
      if (end > H + 1) say(`${getComputedStyle(play).overflow === 'hidden' ? 'BUTTONS CUT' : 'needs scroll'} by ${(end - H) | 0}`);
      if (m.scrollHeight > m.clientHeight + 2) say(`text scrolls inside: ${m.clientHeight} of ${m.scrollHeight}`);
    }
  };
  const run = async ([W, H], lang, signedIn) => {
    const f = document.createElement('iframe'); f.style.cssText = `width:${W}px;height:${H}px;border:0;position:fixed;left:0;top:0;opacity:.01`;
    document.body.append(f);
    // בלי רשת: מחליפים את fetch מיד כשהעמוד מתחיל להיטען, לפני שהקוד שלו רץ
    const load = () => new Promise((r) => { f.onload = r; f.src = 'index.html?t=' + Math.random(); const t = setInterval(() => { const w = f.contentWindow; if (w && w.location.href !== 'about:blank' && !w.cut) { w.cut = 1; w.fetch = () => Promise.reject(new TypeError('offline')); clearInterval(t); } }, 1); });
    const w = () => f.contentWindow, q = (s) => w().document.querySelector(s), c = async (s, ms) => { const e = q(s); if (!e) { out.add(`${W}x${H} ${lang}: missing ${s}`); return; } e.click(); await wait(ms || 60); };
    await load(); await wait(150); check(w(), 'home');
    if (q('[data-mode=daily]')) { await c('[data-mode=daily]', 400); check(w(), 'daily'); await c('[data-a=reveal]', 300); await c('[data-a=next]', 400); await c('[data-a=reveal]', 300); check(w(), 'daily last'); await c('[data-a=next]', 200); check(w(), 'done'); if (!q('.fin')) out.add(W + ' no finish page'); await c('[data-a=home]'); check(w(), 'home after'); }
    await c('.nav [data-nav=account]'); check(w(), 'home/account'); await c('.nav [data-nav=settings]'); check(w(), 'settings');
    for (const h of ['privacy', 'terms', 'contact']) { w().location.hash = h; await wait(80); check(w(), h); }
    await c('.nav [data-nav=home]');
    if (q('[data-a=progress]')) { await c('[data-a=progress]'); check(w(), 'progress'); await c('[data-a=home]'); }
    if (signedIn) { await c('.nav [data-nav=weak]'); check(w(), 'weak'); if (!q('.themes')) out.add(W + ' no weakness map');
      await c('.nav [data-nav=opening]'); check(w(), 'opening'); if (!q('.om')) out.add(W + ' no opening list');
      else { await c('[data-mode=opening]', 400); check(w(), 'opening puzzle'); await c('[data-a=evalbar]'); await c('[data-a=reveal]', 500); await c('.line [data-step]', 200); check(w(), 'opening line'); await c('[data-a=evalbar]'); await c('.top [data-a=home]'); if (!q('.om')) out.add(W + ' back from opening'); }
      await c('.nav [data-nav=home]'); }
    if (q('[data-go=signin]')) { await c('[data-go=signin]'); await c('[data-go=signup]'); check(w(), 'signup'); await c('.nav [data-nav=home]'); await c('[data-mode=sample]', 400); } else await c('[data-mode=mistake]', 400);
    check(w(), 'puzzle');
    await c('[data-a=hint]'); check(w(), 'hint');
    await c('[data-a=reveal]', 300); check(w(), 'solution');
    await c('[data-a=proof]', 500); check(w(), 'proof');
    f.remove();
  };
  const trial = async ([W, H], lang) => {
    const f = document.createElement('iframe'); f.style.cssText = `width:${W}px;height:${H}px;border:0;position:fixed;left:0;top:0;opacity:.01`; document.body.append(f);
    await new Promise((r) => { f.onload = r; f.src = 'index.html?t=' + Math.random(); }); await wait(150);
    const w = f.contentWindow, d = w.document, c = async (s, ms) => { const e = d.querySelector(s); if (!e) { out.add(`${W} ${lang} trial: missing ${s}`); return; } e.click(); await wait(ms || 80); };
    check(w, 'trial home'); await c('[data-a=trial]', 400); check(w, 'trial puzzle');
    for (let i = 0; i < 2; i++) { await c('[data-a=reveal]', 300); await c('[data-a=next]', 300); } check(w, 'trial more'); if (!d.querySelector('.fin')) out.add(W + ' trial did not end');
    await c('[data-go=signup]'); if (d.querySelector('#u').value !== 'erik') out.add('username not filled'); f.remove();
  };
  try {
    for (const lang of ['he', 'en']) { localStorage.clear(); localStorage.setItem('chessprove:prefs', JSON.stringify({ guest: 'erik', lang, sound: false })); localStorage.setItem('chessprove:g:erik', JSON.stringify({ ...db, res: {}, trial: ['x1', 'x3'], trialEnd: 1 })); await Promise.all((only || SIZES).map((s) => trial(s, lang))); }
    for (const signed of [false, true]) for (const lang of ['he', 'en']) {
      localStorage.clear(); localStorage.setItem('chessprove:prefs', JSON.stringify({ user: signed ? 'erik' : '', lang, sound: false }));
      if (signed) { localStorage.setItem('chessprove:session', JSON.stringify({ uid: 'u', email: 'someone.with.long.name@example.com', chess: 'erik', until: 0, refresh: 'x', usage: null })); localStorage.setItem('chessprove:u:erik', JSON.stringify(db)); }
      const list = only || SIZES;
      for (let i = 0; i < list.length; i += 3) { if (signed) localStorage.setItem('chessprove:u:erik', JSON.stringify(db)); await Promise.all(list.slice(i, i + 3).map((s) => run(s, lang, signed))); }
    }
  } finally { localStorage.clear(); for (const k in saved) localStorage.setItem(k, saved[k]); }
  return out.size ? [...out].join('\n') : 'ALL OK';
};
// דרגות וסטים של כלים: RANKS()
window.RANKS = () => {
  const L = window.Looks, out = [], ok = (t, x) => out.push((x ? 'PASS ' : 'FAIL ') + t);
  ok('גבולות', [[0, 0], [4, 0], [5, 1], [19, 1], [20, 2], [49, 2], [50, 3], [100, 4], [999, 8], [1000, 9], [5000, 9]].every(([n, i]) => L.rankOf(n) === i));
  ok('כמה חסר', L.rank(12).next === 20 && L.rank(0).next === 5 && L.rank(1000).next === 0 && L.rank(1000).f === 1 && L.rank(5).f === 0);
  for (const l of ['en', 'he']) { window.I18N.set(l); const t = window.I18N.t; ok('שמות ' + l, t.ranks.length === L.RANKS.length && t.boards.length === L.BOARDS.length && t.pieceSets.length === L.PIECES.length && t.bgs.length === L.BGS.length); }
  ok('ערך לא מוכר', L.pick(L.BOARDS, 'x') === 'slate');
  return out.join('\n');
};
