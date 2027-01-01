// פותח את האתר בתוך מסגרת, עם שחקן מדומה ו-n חידות פתורות, בלי רשת. שימוש במסוף של tests/index.html: await MOCK(19, { bg: 'light' }, 375)
// tap('f3') לוחץ על משבצת. בסוף: await UNMOCK()
window.MOCK = async (n, prefs, width) => {
  if (!window.mockSaved) window.mockSaved = { ...localStorage };
  const res = {}; for (let i = 0; i < n; i++) res['s' + i] = { solved: true, firstTry: true };
  const meta = { color: 'w', myRating: 1512, oppRating: 1498, opp: 'opponent', result: 'loss', tc: 'rapid', control: '900+10', url: 'https://www.chess.com/game/live/1', end: 1766000000 };
  const p = { id: 'x1', type: 'mistake', kind: 'blunder', grade: 'blunder', fen: 'rn1qkbnr/ppp2p1p/3p2p1/4p3/2B1P1b1/2N2N2/PPPP1PPP/R1BQK2R w KQkq - 0 5', ply: 8, prevFen: null, prevUci: null, prev: null, played: { san: 'h3', uci: 'h2h3' }, best: 'f3e5', before: 219, after: 60, alt: 60, refute: ['g4f3', 'd1f3'], lines: [{ uci: 'f3e5', score: 219, pv: ['f3e5'] }], accept: ['g4d1', 'c4f7', 'e8e7', 'c3d5'], meta };
  localStorage.clear(); localStorage.setItem('chessprove:prefs', JSON.stringify({ lang: 'he', sound: false, ...prefs }));
  localStorage.setItem('chessprove:session', JSON.stringify({ uid: 'u', email: 'someone@example.com', chess: 'erik', until: 0, refresh: 'x', usage: null }));
  localStorage.setItem('chessprove:u:erik', JSON.stringify({ puzzles: { x1: p }, done: { a: 1 }, res, fav: {}, played: {}, lastScan: Date.now(), kpi: { sessions: [], first: [] } }));
  document.body.style.cssText = 'margin:0;padding:0'; document.body.innerHTML = `<iframe id="f" style="border:0;width:${width ? width + 'px' : '100vw'};height:${width ? '780px' : '100vh'};display:block"></iframe>`;
  const f = document.getElementById('f');
  await new Promise((r) => { f.onload = r; f.src = 'index.html?t=' + Math.random(); const t = setInterval(() => { const w = f.contentWindow; if (w && w.location.href !== 'about:blank' && !w.cut) { w.cut = 1; w.fetch = () => Promise.reject(new TypeError('offline')); clearInterval(t); } }, 1); });
  await new Promise((r) => setTimeout(r, 300));
  window.d$ = (s) => f.contentDocument.querySelector(s);
  window.tap = (sq) => { const b = d$('.board'), r = b.getBoundingClientRect(), w = r.width / 8, x = r.left + (sq.charCodeAt(0) - 96.5) * w, y = r.top + (8.5 - sq[1]) * w; for (const t of ['pointerdown', 'pointerup']) b.dispatchEvent(new f.contentWindow.PointerEvent(t, { clientX: x, clientY: y, bubbles: true, pointerId: 1, button: 0, isPrimary: true })); };
};
window.UNMOCK = () => { document.body.innerHTML = ''; localStorage.clear(); for (const k in window.mockSaved) localStorage.setItem(k, window.mockSaved[k]); };
