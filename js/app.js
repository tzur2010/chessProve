// chessProve – מסכים, מצב ושמירה מקומית
(function () {
  'use strict';
  const { Chess, Board, Engine, Analysis, Brilliant, ChessCom, Sound } = window;
  const $app = document.getElementById('app');
  const $ = (s) => $app.querySelector(s);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const mv = Analysis.mv;

  const GRADES = {
    brilliant: ['!!', 'בריליאנט'], best: ['★', 'המהלך הטוב ביותר'], great: ['!', 'מצוין'], good: ['✓', 'טוב'],
    inaccuracy: ['?!', 'אי-דיוק'], mistake: ['?', 'טעות'], blunder: ['??', 'טעות גסה'],
  };
  const PASS = ['brilliant', 'best', 'great', 'good'];
  const TC = { rapid: 'ראפיד', blitz: 'בליץ', bullet: 'בולט', daily: 'יומי' };
  const RES = { win: 'ניצחון', loss: 'הפסד', draw: 'תיקו' };
  const PIECE = { p: ['רגלי', 'רגלים'], n: ['פרש', 'פרשים'], b: ['רץ', 'רצים'], r: ['צריח', 'צריחים'], q: ['מלכה', 'מלכות'] };

  // ---------- שמירה ----------
  const K = 'chessprove:';
  const read = (k, d) => { try { return JSON.parse(localStorage.getItem(K + k)) || d; } catch (e) { return d; } };
  const prefs = Object.assign({ user: '', classes: ['rapid', 'blitz', 'bullet'], range: '90', limit: 20, from: '', to: '', sound: true }, read('prefs', {}));
  const savePrefs = () => { try { localStorage.setItem(K + 'prefs', JSON.stringify(prefs)); } catch (e) { /* אין מקום */ } };
  window.Settings = { get: () => ({ sound: prefs.sound }) };
  let db;
  function loadDb() {
    db = Object.assign({ puzzles: {}, done: {}, res: {}, fav: {}, played: {}, kpi: { sessions: [], first: [] } }, prefs.user ? read('u:' + prefs.user.toLowerCase(), {}) : {});
  }
  function save() {
    if (!prefs.user) return;
    const key = K + 'u:' + prefs.user.toLowerCase();
    for (let i = 0; i < 6; i++) {
      try { localStorage.setItem(key, JSON.stringify(db)); return; } catch (e) {
        // האחסון מלא: מפנים חידות ישנות שכבר נפתרו ולא סומנו כמועדפות
        const old = Object.values(db.puzzles).filter((p) => db.res[p.id] && db.res[p.id].solved && !db.fav[p.id]).sort((a, b) => a.meta.end - b.meta.end);
        if (!old.length) return;
        old.slice(0, Math.ceil(old.length / 3)).forEach((p) => delete db.puzzles[p.id]);
      }
    }
  }
  loadDb();
  function markSession() {
    const s = db.kpi.sessions, now = Date.now();
    if (!s.length || now - s[s.length - 1].t > 36e5) s.push({ t: now, solved: 0 });
    return s[s.length - 1];
  }

  // ---------- עזר ----------
  let fg = null; // מנוע לתגובות מיידיות, נפרד ממנועי הסריקה
  const engine = () => (fg && !fg.dead ? fg : (fg = new Engine()));
  const fmt = (n) => (Engine.isMate(n) ? (n > 0 ? '+' : '-') + 'M' + Engine.mateIn(n) : (n >= 0 ? '+' : '-') + (Math.abs(n) / 100).toFixed(1));
  const ev = (n) => `<bdi class="num">${fmt(n)}</bdi>`;
  const san = (fen, u) => { const m = new Chess(fen).move(mv(u)); return m ? m.san : u; };
  const bdi = (s) => `<bdi><b>${esc(s)}</b></bdi>`;
  function control(m) {
    if (m.tc === 'daily') return TC.daily;
    const [b, i] = String(m.control).split('+');
    const base = +b >= 60 ? (+b / 60) + '' : b + 'ש׳';
    return `${TC[m.tc]} <bdi>${i ? base + '+' + i : base}</bdi>${i || +b < 60 ? '' : ' דק׳'}`;
  }
  const dateOf = (t) => new Date(t * 1000).toLocaleDateString('he-IL', { day: 'numeric', month: 'long', year: 'numeric' });
  // מונה עם שם עצם: "רגלי אחד", "2 צריחים"
  const list = (a) => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' ו' + a[a.length - 1];

  // ---------- סריקה ----------
  let scan = null; // { total, done, found, brill, err, status }
  function pool(mode) {
    const all = Object.values(db.puzzles).filter((p) => (mode === 'fav' ? db.fav[p.id] : p.type === mode));
    const rank = (p) => { const r = db.res[p.id]; return !r ? 0 : r.solved ? 2 : 1; };
    return all.sort((a, b) => rank(a) - rank(b) || b.meta.end - a.meta.end || a.ply - b.ply);
  }
  const open = (mode) => pool(mode).filter((p) => !(db.res[p.id] && db.res[p.id].solved)).length;

  async function startScan() {
    const now = Date.now() / 1000, user = prefs.user, t0 = performance.now();
    let from = now - prefs.range * 86400, to = now;
    if (prefs.range === 'custom') {
      from = prefs.from ? new Date(prefs.from + 'T00:00').getTime() / 1000 : 0;
      to = prefs.to ? new Date(prefs.to + 'T23:59:59').getTime() / 1000 : now;
    }
    const me = scan = { total: 0, done: 0, skipped: 0, found: 0, brill: 0, loading: true, auto: true };
    render();
    const q = new Analysis.GameQueue();
    const alive = () => scan === me;
    ChessCom.games(user, { classes: prefs.classes, from, to, limit: prefs.limit, alive }, (g) => {
      if (!alive()) return;
      if (db.done[g.url]) { me.skipped++; return; }
      me.total++; q.push(g);
    }).catch((e) => { if (me.total) me.partial = true; else me.err = e.message; }).then(() => { me.loading = false; q.close(); if (alive()) progress(); });
    const r = await Analysis.scanGames(q, user, {
      emit(x) {
        if (!alive()) return;
        if (x.type === 'played') { db.played[x.item.id] = x.item; } else {
          db.puzzles[x.puzzle.id] = x.puzzle; me.found++;
          if (x.puzzle.type === 'brilliant') me.brill++;
          if (me.auto && view === 'wait') { me.auto = false; db.kpi.first.push(Math.round(performance.now() - t0)); save(); openMode(x.puzzle.type, x.puzzle.id); return; }
        }
        progress();
      },
      gameDone(raw) { if (!alive()) return; me.done++; if (raw) db.done[raw.url] = 1; save(); progress(); },
    }).catch((e) => ({ finished: true, failed: 0, e }));
    if (!alive()) return;
    me.over = true; me.failed = r.failed;
    if (r.e) me.err = 'המנוע לא נטען בדפדפן הזה. כדאי לרענן את הדף ולנסות שוב.';
    if (view === 'wait') { view = 'home'; render(); } else progress();
  }
  function stopScan() { Analysis.stopScan(); scan = null; view = 'home'; render(); }

  function scanHtml() {
    const s = scan; if (!s) return '';
    if (s.err) return `<div class="scan" role="alert"><p class="err">${esc(s.err)}</p></div>`;
    if (s.over) {
      const t = !s.total ? (s.skipped ? 'כל המשחקים בטווח הזה כבר נותחו. אפשר להגדיל את הטווח או את מספר המשחקים.' : 'לא נמצאו משחקים בטווח ובקצב שנבחרו.')
        : `נותחו ${s.done} משחקים: ${s.found - s.brill} טעויות קריטיות, ${s.brill} הזדמנויות לבריליאנט.${s.failed ? ` ${s.failed} משחקים לא נותחו עקב תקלה.` : ''}${s.partial ? ' חלק מהמשחקים לא נטענו מ-Chess.com, אפשר לחפש שוב.' : ''}`;
      return `<div class="scan" role="status"><p>${t}</p></div>`;
    }
    const f = s.total ? s.done / s.total : 0;
    return `<div class="scan" role="status"><p><span>${s.total ? `מנתח משחקים: ${s.done} מתוך ${s.total}` : 'מביא משחקים מ-Chess.com'}</span><button class="btn" data-a="stop">עצירה</button></p><div class="track"><i style="transform:scaleX(${f})"></i></div></div>`;
  }
  function progress() {
    if (view === 'home') render();
    else if (view === 'wait') { const e = $('#scan'); if (e) e.innerHTML = scanHtml(); }
  }

  // ---------- מסך הבית ----------
  let view = 'home', editing = !prefs.user;
  function homeHtml() {
    const known = prefs.user && !editing;
    const res = Object.values(db.res), solved = res.filter((r) => r.solved).length, first = res.filter((r) => r.firstTry).length;
    const mode = (id, mark, cls, t, s) => { const n = open(id), all = pool(id).length; return `<button class="mode" data-mode="${id}" ${all ? '' : 'disabled'}><span class="mark ${cls}">${mark}</span><span><span class="t">${t}</span><span class="s">${all && !n ? 'הכול נפתר. אפשר לחזור שוב.' : s}</span></span><span class="n num">${n || ''}</span></button>`; };
    const played = Object.values(db.played).sort((a, b) => b.meta.end - a.meta.end);
    const form = `<form id="f" novalidate>
      <div><label for="u">שם משתמש ב-Chess.com</label><input class="field" id="u" dir="ltr" autocomplete="username" autocapitalize="off" spellcheck="false" value="${esc(prefs.user)}"><p class="err" id="ferr" role="alert"></p></div>
      <div><span class="lbl">סוג משחק</span><div class="chips">${Object.entries(TC).map(([k, v]) => `<button type="button" class="chip" data-tc="${k}" aria-pressed="${prefs.classes.includes(k)}">${v}</button>`).join('')}</div></div>
      <div class="row"><div><label for="r">תקופה</label><select class="field" id="r">${[['7', 'שבוע אחרון'], ['30', 'חודש אחרון'], ['90', 'שלושה חודשים'], ['365', 'שנה אחרונה'], ['custom', 'לפי תאריכים']].map(([v, t]) => `<option value="${v}" ${prefs.range === v ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
      <div><label for="l">כמה משחקים</label><select class="field" id="l">${[10, 20, 50, 100].map((n) => `<option ${prefs.limit === n ? 'selected' : ''}>${n}</option>`).join('')}</select></div></div>
      <div class="row" id="dates" ${prefs.range === 'custom' ? '' : 'hidden style="display:none"'}><div><label for="d1">מתאריך</label><input class="field" type="date" id="d1" value="${prefs.from}"></div><div><label for="d2">עד תאריך</label><input class="field" type="date" id="d2" value="${prefs.to}"></div></div>
      <button class="btn main">ניתוח המשחקים</button></form>`;
    return `<main class="home">
      <div class="brand"><span class="logo">chess<b>Prove</b></span><button class="icon" data-a="sound" aria-label="${prefs.sound ? 'השתקת צלילים' : 'הפעלת צלילים'}">${prefs.sound ? '🔊' : '🔇'}</button></div>
      ${known ? `<div><h1><bdi>${esc(prefs.user)}</bdi></h1><p class="lead">החידות כאן נלקחו מהמשחקים שלך.</p></div>${scanHtml()}
        <div class="modes">${mode('mistake', '??', 'blunder', 'תיקון טעויות', 'למצוא את המהלך שהיה נכון, ולראות למה זה ששוחק נכשל')}
        ${mode('brilliant', '!!', 'brilliant', 'מצא את הבריליאנט', 'עמדות שבהן הייתה לך הקרבה מבריקה ולא שיחקת אותה')}
        ${Object.keys(db.fav).length ? mode('fav', '★', 'great', 'מועדפות', 'חידות ששמרת') : ''}</div>
        ${res.length ? `<div class="stats num"><div><b>${solved}</b><span>חידות שנפתרו</span></div><div><b>${Math.round(first / res.length * 100)}%</b><span>בניסיון הראשון</span></div><div><b>${Object.keys(db.done).length}</b><span>משחקים שנותחו</span></div></div>` : ''}
        ${played.length ? `<section><h2>בריליאנטים ששיחקת באמת</h2><ul class="plist">${played.slice(0, 8).map((p) => `<li><a href="${esc(p.meta.url)}" target="_blank" rel="noopener"><bdi class="mv">${esc(p.san)}!!</bdi><span>מול <bdi>${esc(p.meta.opp)}</bdi></span><span class="d">מהלך ${p.move}, ${dateOf(p.meta.end)}</span></a></li>`).join('')}</ul></section>` : ''}
        <div class="acts"><button class="btn" data-a="rescan" ${scan && !scan.over && !scan.err ? 'disabled' : ''}>חיפוש משחקים חדשים</button><button class="btn" data-a="edit">שינוי משתמש או סינון</button></div>`
      : `<div><h1>הטעויות שלך הן החידות הבאות שלך</h1><p class="lead">האפליקציה עוברת על המשחקים שלך ב-Chess.com, מוצאת איפה טעית ואיפה פספסת בריליאנט, ונותנת לך הזדמנות שנייה. אין צורך בסיסמה.</p></div>${scan && scan.err ? scanHtml() : ''}${form}`}
      <p class="foot">הניתוח נעשה במכשיר שלך בעזרת <a href="https://github.com/nmrugg/stockfish.js" target="_blank" rel="noopener">Stockfish</a> (רישיון GPLv3). chessProve אינה קשורה ל-Chess.com.</p></main>`;
  }

  // ---------- מסך החידה ----------
  let S = null, board = null;
  function openMode(mode, id) {
    const q = pool(mode); if (!q.length) return;
    markSession();
    view = 'play';
    S = { mode, seen: {}, p: null };
    $app.innerHTML = `<main class="play"><header class="top"><button class="icon" data-a="home" aria-label="חזרה">→</button><div class="ctx" id="ctx"></div><button class="icon" id="fav" data-a="fav" aria-label="שמירה במועדפות">☆</button></header>
      <div class="stage"><div class="boardwrap"><div class="eval" id="eval" role="img"><i></i><span class="num"></span></div><div id="board"></div></div><section class="panel" id="panel" aria-live="polite"></section></div></main>`;
    board = new Board($('#board'), { onMove, canMove: (c) => S.p && c === S.p.meta.color });
    loadPuzzle(id && db.puzzles[id] ? db.puzzles[id] : q[0]);
  }
  function nextPuzzle() {
    const q = pool(S.mode);
    const n = q.find((p) => !S.seen[p.id] && !(db.res[p.id] && db.res[p.id].solved)) || q.find((p) => !S.seen[p.id]);
    if (n) loadPuzzle(n); else goHome();
  }
  function goHome() { clearTimers(); S = null; view = 'home'; render(); }
  function clearTimers() { if (S) { clearTimeout(S.timer); S.run = {}; } }

  function setEval(n) {
    const e = $('#eval'); if (!e) return;
    const f = Engine.isMate(n) ? (n > 0 ? 1 : 0) : 1 / (1 + Math.exp(-n / 260));
    e.className = `eval ${S.p.meta.color}${n < 0 ? ' neg' : ''}`;
    e.querySelector('i').style.transform = `scaleY(${f})`;
    e.querySelector('span').textContent = Engine.isMate(n) ? (Engine.mateIn(n) ? 'M' + Engine.mateIn(n) : '#') : (Math.abs(n) / 100).toFixed(1);
    e.setAttribute('aria-label', 'הערכת העמדה מהצד שלך: ' + fmt(n));
  }
  // board.set עם ניקוי סימונים. last = מהלך להדגשה כשאין היסטוריה
  function show(g, o) {
    o = o || {};
    board.marks = {}; board.badge = o.badge || null; board.arrows = [];
    board.set(g, S.p.meta.color, { animate: o.animate });
    if (o.arrows) board.setArrows(o.arrows);
  }
  function panel(h, acts, extra) { $('#panel').innerHTML = `<div class="msg">${h}</div>${extra || ''}<div class="acts">${acts}</div>`; }
  const b = (a, t, c) => `<button class="btn ${c || ''}" data-a="${a}">${t}</button>`;

  function loadPuzzle(p) {
    clearTimers();
    Object.assign(S, { p, seen: { ...S.seen, [p.id]: 1 }, hints: 0, tries: 0, last: null, pev: {}, solvedNow: false });
    const m = p.meta;
    $('#ctx').innerHTML = `<b>מול <bdi>${esc(m.opp)}</bdi> <bdi class="num">(${m.oppRating})</bdi>, <span class="res-${m.result}" style="display:inline;font-size:inherit">${RES[m.result]}</span></b><span>${control(m)} · ${dateOf(m.end)} · מהלך ${Math.floor(p.ply / 2) + 1}${p.clock ? ` · נשארו <bdi>${esc(p.clock)}</bdi> בשעון` : ''}</span>`;
    paintFav();
    solveState(true);
  }
  function paintFav() { const f = $('#fav'), on = !!db.fav[S.p.id]; f.textContent = on ? '★' : '☆'; f.classList.toggle('on', on); f.setAttribute('aria-pressed', on); }

  // העמדה שלפני המהלך; בטעינה ראשונה היריב משחק את מהלכו האחרון כדי להזכיר את ההקשר
  function posGame() {
    const p = S.p;
    if (!p.prevFen) return new Chess(p.fen);
    const g = new Chess(p.prevFen); g.move(mv(p.prevUci)); return g;
  }
  function solveState(intro) {
    clearTimers();
    const p = S.p; S.state = 'solve'; board.interactive = true;
    S.g = posGame();
    if (intro && p.prevFen) {
      const run = S.run = {};
      board.interactive = false; show(new Chess(p.prevFen));
      S.timer = setTimeout(() => { if (S && S.run === run) { board.interactive = true; show(S.g, { animate: true }); Sound.move(); } }, 550);
    } else show(S.g);
    setEval(p.before);
    const col = p.meta.color === 'w' ? 'לבן' : 'שחור';
    panel(p.type === 'brilliant'
      ? `<h2><span class="mark brilliant">!!</span>מצא את הבריליאנט</h2><p>במשחק הייתה לך כאן הקרבה מבריקה, אבל שיחקת מהלך אחר. התור שלך, ${col}.</p>`
      : `<h2>מה המהלך הנכון?</h2><p>${p.kind === 'miss' ? 'במשחק פספסת כאן הזדמנות גדולה.' : 'במשחק טעית כאן.'} התור שלך, ${col}.</p>`,
      b('hint', 'רמז') + b('reveal', 'הצגת הפתרון') + b('next', 'דילוג'));
  }

  function hint() {
    if (S.state !== 'solve') return;
    S.hints = Math.min(2, S.hints + 1);
    const m = mv(S.p.best), f = Chess.nameToSq(m.from), t = Chess.nameToSq(m.to);
    board.selected = -1;
    board.marks = { [f]: 'hint' }; if (S.hints === 2) board.marks[t] = 'hint';
    board.render();
    const btn = $('[data-a=hint]'); if (S.hints === 2) btn.disabled = true; else btn.textContent = 'רמז נוסף: לאן?';
  }

  function record(grade, ok) {
    const id = S.p.id, was = db.res[id];
    const r = db.res[id] = was || { grade, firstTry: ok && !S.hints, hints: S.hints, solved: false };
    if (ok && !r.solved) { r.solved = true; r.at = Date.now(); markSession().solved++; }
    save();
  }

  async function onMove(m) {
    if (S.state === 'free') return freeMove(m);
    if (S.state !== 'solve') return;
    const p = S.p, run = S.run = {};
    const u = Chess.sqName(m.from) + Chess.sqName(m.to) + (m.promotion || '');
    const g = S.g = posGame(), done = g.move(mv(u));
    if (!done) return;
    S.state = 'grading'; board.interactive = false; S.tries++;
    show(g, { animate: !m.dragged }); Sound.forMove(done, g);
    panel(`<h2>בודק את ${bdi(done.san)}</h2>`, '');
    let r;
    try { r = await Analysis.grade(engine(), p, u); } catch (e) {
      if (S && S.run === run) { console.warn(e); panel('<h2>הבדיקה נכשלה</h2><p>המנוע הפסיק להגיב. אפשר לנסות שוב.</p>', b('retry', 'ניסיון נוסף', 'main')); }
      return;
    }
    if (!S || S.run !== run) return;
    S.state = 'feedback';
    const [icon, name] = GRADES[r.grade];
    const strong = PASS.includes(r.grade), ok = p.type === 'brilliant' ? r.grade === 'brilliant' : strong;
    record(r.grade, ok); S.last = { u, san: done.san, r, ok }; S.solvedNow = S.solvedNow || ok;
    show(g, { badge: { sq: done.to, cls: r.grade, text: icon } });
    setEval(r.score); ok ? Sound.good() : strong ? 0 : Sound.bad();
    const same = u === p.played.uci;
    let t;
    if (p.type === 'brilliant') {
      t = ok ? `כן, ${bdi(done.san)}! ${sacText()} הערכה: ${ev(r.score)}.`
        : strong ? `${bdi(done.san)} הוא מהלך טוב, אבל יש כאן משהו יפה יותר, עם הקרבה.`
          : same ? `${bdi(done.san)} זה בדיוק מה ששיחקת במשחק. הבריליאנט עדיין מחכה.` : `אחרי ${bdi(done.san)} ההערכה היא ${ev(r.score)}, במקום ${ev(p.before)}.`;
      panel(`<h2><span class="mark ${r.grade}">${icon}</span>${name}</h2><p>${t}</p>`, ok ? b('proof', 'למה זה עובד', 'main auto') : b('retry', 'ניסיון נוסף', 'main') + (strong ? '' : b('why', 'למה זה לא טוב?')) + b('reveal', 'הצגת הפתרון'));
      if (ok) auto(3200);
      return;
    }
    t = r.diff <= 5 ? `${bdi(done.san)} ${r.grade === 'great' ? 'הוא המהלך היחיד ששומר על העמדה.' : 'הוא מהלך מדויק לפי המנוע.'}`
      : same ? `${bdi(done.san)} זה בדיוק המהלך ששיחקת במשחק.`
        : ok ? `${bdi(done.san)} שומר על העמדה: ${ev(r.score)}.` : `אחרי ${bdi(done.san)} ההערכה היא ${ev(r.score)}, במקום ${ev(p.before)}.`;
    panel(`<h2><span class="mark ${r.grade}">${icon}</span>${name}</h2><p>${t}</p>`, b('proof', 'מה קרה במשחק', 'main auto') + (canWhy() ? b('why', 'למה זה לא טוב?') : '') + (ok ? '' : b('retry', 'ניסיון נוסף')));
    auto(ok ? 3000 : canWhy() ? 7000 : 5000);
  }
  function auto(ms) {
    const run = S.run, x = $('.btn.auto'); if (x) x.style.setProperty('--t', ms + 'ms');
    S.timer = setTimeout(() => { if (S && S.run === run) proof(); }, ms);
  }
  const sacText = () => { const s = S.p.sac; return s ? `הקרבה של ${PIECE[s.piece][0]}.` : ''; };

  function reveal() {
    clearTimers();
    const p = S.p; record('blunder', false);
    S.state = 'feedback'; board.interactive = false;
    const g = posGame(), m = g.move(mv(p.best)), gr = p.type === 'brilliant' ? 'brilliant' : 'best';
    show(g, { animate: true, badge: { sq: m.to, cls: gr, text: GRADES[gr][0] } }); Sound.forMove(m, g); setEval(p.before);
    panel(`<h2><span class="mark ${gr}">${GRADES[gr][0]}</span>הפתרון: ${bdi(m.san)}</h2><p>${p.type === 'brilliant' ? sacText() + ' ' : ''}הערכה: ${ev(p.before)}.</p>`,
      b('proof', p.type === 'brilliant' ? 'למה זה עובד' : 'מה קרה במשחק', 'main') + b('next', 'לחידה הבאה'));
  }

  // ---------- הוכחה ----------
  const material = (g, c) => g.board.reduce((s, x) => s + (x ? (Chess.colorOf(x) === c ? 1 : -1) * Brilliant.VAL[x.toLowerCase()] : 0), 0);
  // בונה את רצף ההפרכה: המהלך המקורי ועוד 3–6 חצאי מהלכים, ועוצר היכן שהנזק נראה הכי ברור
  function buildLine(p) {
    const seq = p.type === 'brilliant' ? [p.best, ...p.accept] : [p.played.uci, ...p.refute];
    const g = posGame(), me = p.meta.color, steps = [], base = material(g, me);
    for (const u of seq.slice(0, 7)) {
      const m = g.move(mv(u)); if (!m) break;
      // הערכה זהירה: מקזזים לקיחה מיידית שמחכה לצד השני, כדי לא להגזים בנזק (או ברווח)
      const pend = p.type === 'brilliant' ? (g.turn === me ? 0 : -Brilliant.bestGain(g)) : (g.turn === me ? Brilliant.bestGain(g) : 0);
      steps.push({ u, san: m.san, to: m.to, m, mat: material(g, me) + pend - base, over: g.isGameOver() });
      if (g.isGameOver()) break;
    }
    let end = steps.length;
    if (!steps[end - 1].over && end > 4) {
      const sign = p.type === 'brilliant' ? 1 : -1;
      let best = 4;
      for (let n = 5; n <= end; n++) if (sign * steps[n - 1].mat > sign * steps[best - 1].mat) best = n;
      if (!Engine.isMate(p.type === 'brilliant' ? p.before : p.after)) end = best;
    }
    return steps.slice(0, end);
  }
  function lostText(steps) {
    const p = S.p, me = p.meta.color, cnt = {};
    for (const s of steps) if (s.m.captured) { const c = s.m.captured, k = c.toLowerCase(); cnt[k] = (cnt[k] || 0) + (Chess.colorOf(c) === me ? 1 : -1); }
    const out = [], gain = [];
    for (const k of 'qrbnp') { const n = cnt[k] || 0; const w = (x) => (x === 1 ? PIECE[k][0] : x + ' ' + PIECE[k][1]); if (n > 0) out.push(w(n)); if (n < 0) gain.push(w(-n)); }
    return { out, gain, net: steps[steps.length - 1].mat };
  }
  function proofText(steps) {
    const p = S.v, { out, gain, net } = lostText(steps), end = steps[steps.length - 1];
    if (p.type === 'brilliant') {
      if (Engine.isMate(p.before) && p.before > 0) return `אם היריב לוקח, זה מט כפוי${end.over ? '' : ` ב-${Engine.mateIn(p.before)} מהלכים לכל היותר`}.`;
      if (end.over && end.m.piece && end.san.endsWith('#')) return `אם היריב לוקח, הוא מקבל מט. גם אם הוא לא לוקח, ההערכה היא ${ev(p.before)}, לעומת ${ev(p.alt === null ? p.after : p.alt)} במהלך הבא בתור.`;
      if (p.alt !== null && p.alt < -100 && Math.abs(p.before) <= 60) return `ההקרבה מצילה את העמדה: שוויון בערך (${ev(p.before)}) במקום ${ev(p.alt)} במהלך הבא בתור.`;
      return `גם אחרי שהיריב לוקח, ${net > 0 ? `יוצאים מזה עם יתרון של ${net === 1 ? 'נקודת חומר אחת' : net + ' נקודות חומר'}` : 'היוזמה שווה יותר מהחומר'}. הערכה: ${ev(p.before)}, לעומת ${ev(p.alt === null ? p.after : p.alt)} במהלך הבא בתור.`;
    }
    const drop = `הערכה לפני: ${ev(p.before)}, אחרי: ${ev(p.after)}.`;
    if (end.over && !end.san.endsWith('#')) return `המשחק נגמר בתיקו. ${drop}`;
    if (Engine.isMate(p.after) && p.after < 0) return `המהלך מאפשר מט כפוי ב-${Engine.mateIn(p.after)}. ${drop}`;
    if (Engine.isMate(p.before) && p.before > 0) return `היה לך מט כפוי ב-${Engine.mateIn(p.before)}, והוא נעלם. ${drop}`;
    if (net < 0 && out.length) return `המחיר: ${list(out)}${gain.length ? `, תמורת ${list(gain)}` : ''}. ${drop}`;
    if (p.soft) return `אין כאן אובדן חומר מיידי, אבל העמדה נחלשת. ${drop}`;
    return p.kind === 'miss' ? `לא איבדת חומר, אבל היתרון הגדול נעלם. ${drop}` : `אין כאן אובדן חומר מיידי, אבל העמדה קורסת. ${drop}`;
  }

  // S.v = מה מדגימים עכשיו: החידה עצמה (המהלך מהמשחק), או אותה חידה עם המהלך שנוסה כרגע
  function demo(v) {
    clearTimers();
    S.state = 'proof'; board.interactive = false;
    S.v = v; S.pev = {}; S.steps = buildLine(v); S.at = 0;
    playFrom(0);
  }
  const proof = () => demo(S.p);
  // יש מה להסביר כשהמהלך שנוסה חלש, ובחידת טעות – רק אם הוא שונה מהמהלך מהמשחק (שמוסבר ממילא)
  const canWhy = () => !!S.last && !PASS.includes(S.last.r.grade) && (S.p.type === 'brilliant' || S.last.u !== S.p.played.uci);
  async function why() {
    if (!canWhy()) return;
    clearTimers();
    const p = S.p, { u, san: name, r } = S.last, run = S.run;
    let pv = r.pv.slice(1);
    const g = posGame(); g.move(mv(u));
    if (pv.length < 4 && !g.isGameOver()) { // המנוע החזיר המשך קצר מדי להדגמה
      board.interactive = false;
      panel(`<h2>מחפש את התשובה של היריב</h2>`, '');
      try { const x = await engine().go(g.fen(), Analysis.DEEP); if (x.lines[0] && x.lines[0].pv.length > pv.length) pv = x.lines[0].pv; } catch (e) { /* נשארים עם מה שיש */ }
      if (!S || S.run !== run) return;
    }
    demo({ ...p, type: 'mistake', mine: true, played: { uci: u, san: name }, after: r.score, refute: pv, grade: r.grade,
      soft: r.diff < 200, kind: p.before >= 200 && r.score > -100 ? 'miss' : 'blunder' });
  }
  async function evalAt(n) { // הערכה אחרי n צעדים, מהצד של המשתמש
    const p = S.v;
    if (n === 0) return p.before;
    if (S.pev[n] !== undefined) return S.pev[n];
    if (n === 1) return (S.pev[1] = p.type === 'brilliant' ? p.before : p.after);
    const pev = S.pev, g = gameAt(n);
    if (g.isCheckmate()) return (pev[n] = g.turn === p.meta.color ? -Engine.MATE : Engine.MATE);
    if (g.isDraw()) return (pev[n] = 0);
    const r = await engine().go(g.fen(), { nodes: 200000, movetime: 900 });
    return (pev[n] = g.turn === p.meta.color ? r.score : -r.score);
  }
  function gameAt(n) { const g = posGame(); for (let i = 0; i < n; i++) g.move(mv(S.steps[i].u)); return g; }
  async function playFrom(n) {
    clearTimers(); const run = S.run;
    S.playing = true;
    await stepTo(n, false, run);
    while (S && S.run === run && S.at < S.steps.length) {
      const wait = new Promise((r) => { S.timer = setTimeout(r, S.at === 0 ? 700 : S.at === 1 ? 1500 : 1150); });
      evalAt(S.at + 1).catch(() => {});
      await wait;
      if (!S || S.run !== run) return;
      await stepTo(S.at + 1, true, run);
    }
    if (S && S.run === run) { S.playing = false; proofPanel(); }
  }
  async function stepTo(n, animate, run) {
    const p = S.v, gr = p.type === 'brilliant' ? 'brilliant' : p.grade || 'blunder';
    S.at = n;
    const g = gameAt(n), s = S.steps[n - 1];
    show(g, { animate, badge: n === 1 ? { sq: s.to, cls: gr, text: GRADES[gr][0] } : null });
    if (s && animate) Sound.forMove(s.m, g);
    proofPanel();
    let v; try { v = await evalAt(n); } catch (e) { return; }
    if (S && S.run === run && S.at === n) setEval(v);
  }
  function manual(d) {
    clearTimers(); S.playing = false;
    stepTo(Math.max(0, Math.min(S.steps.length, S.at + d)), d > 0, S.run);
  }
  function proofPanel() {
    const p = S.v, br = p.type === 'brilliant', mark = br ? '!!' : GRADES[p.grade || 'blunder'][0], end = S.at >= S.steps.length;
    const line = `<div class="line">${S.steps.map((s, i) => `<button data-step="${i + 1}" class="${i + 1 === S.at ? 'cur' : ''} ${i === 0 ? (br ? 'wow' : 'bad') : ''}">${esc(s.san)}${i === 0 ? mark : ''}</button>`).join('')}</div>`;
    panel(`<h2>${br ? 'אם היריב לוקח' : p.mine ? `למה ${bdi(p.played.san)} לא טוב` : `מה ששיחקת במשחק: <bdi>${esc(p.played.san)} (??)</bdi>`}</h2>${end || !S.playing ? `<p>${proofText(S.steps)}</p>` : `<p>${br ? 'כך ההקרבה משתלמת.' : p.mine ? 'כך היריב עונה על המהלך הזה.' : 'כך היריב היה מעניש את המהלך.'}</p>`}${line}`,
      p.mine ? b('retry', 'ניסיון נוסף', 'main') + (S.p.type === 'mistake' ? b('proof', 'מה קרה במשחק') : '') + b('reveal', 'הצגת הפתרון') + b('next', 'לחידה הבאה')
        : b('next', 'לחידה הבאה', 'main') + (S.solvedNow ? '' : b('retry', 'ניסיון נוסף')) + (canWhy() ? b('why', `למה ${bdi(S.last.san)} לא טוב`) : '') + (S.solvedNow || S.tries ? b('best', 'המהלך הנכון') : '') + b('free', 'משחק מכאן מול המנוע'),
      `<div class="steps">${`<button class="btn" data-a="back" ${S.at ? '' : 'disabled'}>צעד אחורה</button><button class="btn" data-a="replay">נגן מחדש</button><button class="btn" data-a="fwd" ${end ? 'disabled' : ''}>צעד קדימה</button>`}</div>`);
  }
  function showBest() {
    clearTimers(); S.playing = false; S.at = 0;
    const p = S.p, m = mv(p.best);
    show(posGame(), { arrows: [[m.from, m.to, 'good']] }); setEval(p.before); proofPanel();
    $('.msg').innerHTML = `<h2>המהלך הנכון: ${bdi(san(p.fen, p.best))}</h2><p>הערכה: ${ev(p.before)}.</p>${$('.line').outerHTML}`;
  }

  // ---------- משחק חופשי מול המנוע ----------
  function free() {
    clearTimers(); S.state = 'free'; S.g = posGame(); S.base = S.g.history.length;
    board.interactive = true; show(S.g); setEval(S.p.before); freePanel('התור שלך.');
  }
  function freePanel(t) {
    panel(`<h2>משחק מול המנוע</h2><p>${t}</p>`, b('next', 'לחידה הבאה', 'main') + b('undo', 'ביטול מהלך') + b('free', 'מההתחלה'));
    $('[data-a=undo]').disabled = S.g.history.length <= S.base;
  }
  async function freeMove(m) {
    const run = S.run = {}, g = S.g, me = S.p.meta.color;
    const d = g.move({ from: m.from, to: m.to, promotion: m.promotion }); if (!d) return;
    show(g, { animate: !m.dragged }); Sound.forMove(d, g); board.interactive = false;
    if (g.isGameOver()) return freePanel(g.resultText());
    freePanel('המנוע חושב.');
    let r;
    try { [r] = await Promise.all([engine().go(g.fen(), { movetime: 600 }), new Promise((x) => setTimeout(x, 400))]); } catch (e) { if (S && S.run === run) { board.interactive = true; freePanel('המנוע הפסיק להגיב. אפשר לבטל מהלך ולנסות שוב.'); } return; }
    if (!S || S.run !== run) return;
    const e = g.move(mv(r.best)); show(g, { animate: true }); Sound.forMove(e, g);
    setEval(-r.score); board.interactive = !g.isGameOver();
    freePanel(g.isGameOver() ? g.resultText() : `המנוע שיחק ${bdi(e.san)}. התור שלך.`);
  }
  function undoFree() {
    S.run = {}; const g = S.g, me = S.p.meta.color;
    do { g.undo(); } while (g.history.length > S.base && g.turn !== me);
    board.interactive = true; show(g); freePanel('התור שלך.');
    const run = S.run; engine().go(g.fen(), { nodes: 150000 }).then((r) => { if (S && S.run === run) setEval(r.score); }, () => {});
  }

  // ---------- ציור ואירועים ----------
  function render() {
    if (view === 'home') {
      const focus = document.activeElement && document.activeElement.id;
      $app.innerHTML = homeHtml();
      if (focus && document.getElementById(focus)) document.getElementById(focus).focus();
    } else if (view === 'wait') $app.innerHTML = `<main class="wait"><span class="logo">chess<b>Prove</b></span><h2>מחפש את הטעות הראשונה שלך</h2><div id="scan">${scanHtml()}</div></main>`;
  }
  function submit() {
    const u = $('#u').value.trim().replace(/^@/, '').replace(/^.*chess\.com\/(member\/)?/i, '').replace(/\/.*$/, '');
    const fail = (t) => { $('#ferr').textContent = t; };
    if (!/^[\w-]{2,30}$/.test(u)) { $('#u').focus(); return fail('צריך להזין שם משתמש: אותיות באנגלית, ספרות, קו תחתון או מקף.'); }
    if (!prefs.classes.length) return fail('צריך לבחור לפחות סוג משחק אחד.');
    if (prefs.range === 'custom' && prefs.from && prefs.to && prefs.from > prefs.to) return fail('תאריך ההתחלה מאוחר מתאריך הסיום.');
    Analysis.stopScan(); scan = null;
    prefs.user = u; savePrefs(); loadDb(); editing = false; view = 'wait';
    startScan();
  }
  const ACT = {
    home: goHome, next: nextPuzzle, hint, reveal, proof, why, free, undo: undoFree, best: showBest, stop: stopScan,
    retry: () => solveState(false), replay: () => playFrom(0), back: () => manual(-1), fwd: () => manual(1),
    fav: () => { const id = S.p.id; if (db.fav[id]) delete db.fav[id]; else db.fav[id] = 1; save(); paintFav(); },
    sound: () => { prefs.sound = !prefs.sound; savePrefs(); render(); },
    edit: () => { editing = true; render(); $('#u').focus(); },
    rescan: () => { view = 'home'; startScan(); },
  };
  $app.addEventListener('click', (e) => {
    const t = e.target.closest('button'); if (!t || t.disabled) return;
    if (t.dataset.a) ACT[t.dataset.a]();
    else if (t.dataset.mode) openMode(t.dataset.mode);
    else if (t.dataset.step) { clearTimers(); S.playing = false; stepTo(+t.dataset.step, false, S.run); }
    else if (t.dataset.tc) {
      const k = t.dataset.tc, on = prefs.classes.includes(k);
      prefs.classes = on ? prefs.classes.filter((x) => x !== k) : prefs.classes.concat(k);
      t.setAttribute('aria-pressed', !on); savePrefs();
    }
  });
  $app.addEventListener('change', (e) => {
    const { id, value } = e.target;
    if (id === 'r') { prefs.range = value; const d = $('#dates'); d.hidden = value !== 'custom'; d.style.display = d.hidden ? 'none' : ''; }
    if (id === 'l') prefs.limit = +value;
    if (id === 'd1') prefs.from = value;
    if (id === 'd2') prefs.to = value;
    savePrefs();
  });
  $app.addEventListener('submit', (e) => { e.preventDefault(); submit(); });
  document.addEventListener('keydown', (e) => {
    if (!S || S.state !== 'proof') return;
    if (e.key === 'ArrowRight') manual(1); else if (e.key === 'ArrowLeft') manual(-1);
  });

  render();
  window.App = { get S() { return S; }, get db() { return db; }, get scan() { return scan; }, openMode, buildLine };
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');
})();
