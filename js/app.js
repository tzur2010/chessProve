// chessProve – מסכים, מצב ושמירה מקומית
(function () {
  'use strict';
  const { Chess, Board, Engine, Analysis, Brilliant, ChessCom, Sound } = window;
  const $app = document.getElementById('app');
  const $ = (s) => $app.querySelector(s);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const mv = Analysis.mv;

  // סימני הסיווג של Chess.com; השמות וההסברים ב-i18n.js
  const THUMB = '<svg viewBox="0 0 24 24" width="62%" fill="currentColor" aria-hidden="true"><path d="M2 10h4v11H2zM8 21h9.2c.9 0 1.7-.6 1.9-1.5l1.8-7A2 2 0 0 0 19 10h-5l.8-4.2C15 4.2 14.1 2.5 12.6 2.5L8 10z"/></svg>';
  const ICON = { brilliant: '!!', great: '!', best: '★', excellent: THUMB, good: '✓', tricky: '!?', inaccuracy: '?!', mistake: '?', miss: '✕', blunder: '??' };
  const mark = (g) => `<span class="mark ${g}">${ICON[g]}</span>`;
  // מספיק טוב כדי לפתור את החידה: עד "טוב" בסולם של Chess.com
  const strongR = (r) => ['brilliant', 'great', 'best', 'excellent', 'good'].includes(r.grade) || (r.grade === 'tricky' && r.loss < 0.05);

  // ---------- שמירה ----------
  const K = 'chessprove:';
  const read = (k, d) => { try { return JSON.parse(localStorage.getItem(K + k)) || d; } catch (e) { return d; } };
  const prefs = Object.assign({ user: '', classes: ['rapid', 'blitz', 'bullet'], range: '90', limit: 20, from: '', to: '', sound: true, lang: '' }, read('prefs', {}));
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

  // ---------- שפה ----------
  let T;
  function setLang(l) { I18N.set(l); T = I18N.t; }
  setLang(prefs.lang || I18N.detect());

  // ---------- עזר ----------
  let fg = null; // מנוע לתגובות מיידיות, נפרד ממנועי הסריקה
  const engine = () => (fg && !fg.dead ? fg : (fg = new Engine()));
  const fmt = (n) => (Engine.isMate(n) ? (n > 0 ? '+' : '-') + 'M' + Engine.mateIn(n) : (n >= 0 ? '+' : '-') + (Math.abs(n) / 100).toFixed(1));
  const ev = (n) => `<bdi class="num">${fmt(n)}</bdi>`;
  const san = (fen, u) => { const m = new Chess(fen).move(mv(u)); return m ? m.san : u; };
  const bdi = (s) => `<bdi><b>${esc(s)}</b></bdi>`;
  function control(m) {
    if (m.tc === 'daily') return T.tc.daily;
    const [b, i] = String(m.control).split('+');
    const short = +b < 60;
    return `${T.tc[m.tc]} <bdi>${short ? b : +b / 60}${i ? '+' + i : ''}</bdi>${short ? T.sec : i ? '' : T.min}`;
  }
  const dateOf = (t) => new Date(t * 1000).toLocaleDateString(T.locale, { day: 'numeric', month: 'short', year: 'numeric' });
  const list = (a) => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + T.and + a[a.length - 1];
  function overText(g) {
    const o = T.over;
    return g.isCheckmate() ? (g.turn === 'w' ? o.mateb : o.matew) : g.isStalemate() ? o.stale : g.isInsufficient() ? o.mat : g.isThreefold() ? o.rep : o.fifty;
  }

  // ---------- סרגל ניווט ----------
  function paintNav() {
    const cur = view === 'play' ? S.mode : view === 'home' ? 'home' : '';
    const link = (id, t, c) => `<button class="nl ${c || ''}" data-nav="${id}" ${cur === id ? 'aria-current="page"' : ''}>${t}</button>`;
    const [long, short, code] = T.other;
    const n = document.getElementById('nav'); n.setAttribute('aria-label', T.nav);
    n.innerHTML = `<button class="logo" data-nav="home" aria-label="chessProve, ${T.home}">chess<b>Prove</b></button>
      <div class="links">${link('home', T.home, 'wide')}${link('mistake', T.mistakes)}${link('brilliant', T.brilliants)}${link('fav', T.favs, 'wide')}</div>
      <button class="nl lang" data-a="lang" lang="${code}" aria-label="${long}"><span class="long">${long}</span><span class="short">${short}</span></button>
      <button class="icon" data-a="sound" aria-label="${prefs.sound ? T.soundOff : T.soundOn}">${prefs.sound ? '🔊' : '🔇'}</button>`;
  }
  function navTo(id) {
    if (id !== 'home' && pool(id).length) return openMode(id);
    goHome();
    if (id !== 'home' && $('#u')) $('#u').focus();
  }
  function switchLang() {
    prefs.lang = I18N.lang === 'he' ? 'en' : 'he'; savePrefs(); setLang(prefs.lang);
    if (view !== 'play') return render();
    paintNav(); paintCtx(); repaint();
  }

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
    }).catch((e) => { if (me.total) me.partial = true; else me.err = e.code || 'offline'; }).then(() => { me.loading = false; q.close(); if (alive()) progress(); });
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
    if (r.e) me.err = 'engine';
    if (view === 'wait') { view = 'home'; render(); } else progress();
  }
  function stopScan() { Analysis.stopScan(); scan = null; view = 'home'; render(); }

  function scanHtml() {
    const s = scan; if (!s) return '';
    if (s.err) return `<div class="scan" role="alert"><p class="err">${T.err[s.err]}</p></div>`;
    if (s.over) return `<div class="scan" role="status"><p>${s.total ? T.scanDone(s.done, s.found - s.brill, s.brill, s.failed, s.partial) : s.skipped ? T.scanNoneNew : T.scanNone}</p></div>`;
    const f = s.total ? s.done / s.total : 0;
    return `<div class="scan" role="status"><p><span>${s.total ? T.scanning(s.done, s.total) : T.fetching}</span><button class="btn" data-a="stop">${T.stop}</button></p><div class="track"><i style="transform:scaleX(${f})"></i></div></div>`;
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
    const mode = (id, icon, cls, [t, s]) => { const n = open(id), all = pool(id).length; return `<button class="mode" data-mode="${id}" ${all ? '' : 'disabled'}><span class="mark ${cls}">${icon}</span><span><span class="t">${t}</span><span class="s">${all && !n ? T.allDone : s}</span></span><span class="n num">${n || ''}</span></button>`; };
    const played = Object.values(db.played).sort((a, b) => b.meta.end - a.meta.end);
    const form = `<form id="f" novalidate>
      <div><label for="u">${T.user}</label><input class="field" id="u" dir="ltr" autocomplete="username" autocapitalize="off" spellcheck="false" value="${esc(prefs.user)}"><p class="err" id="ferr" role="alert"></p></div>
      <div><span class="lbl">${T.tcLabel}</span><div class="chips">${Object.entries(T.tc).map(([k, v]) => `<button type="button" class="chip" data-tc="${k}" aria-pressed="${prefs.classes.includes(k)}">${v}</button>`).join('')}</div></div>
      <div class="row"><div><label for="r">${T.period}</label><select class="field" id="r">${['7', '30', '90', '365', 'custom'].map((v) => `<option value="${v}" ${prefs.range === v ? 'selected' : ''}>${T.ranges[v]}</option>`).join('')}</select></div>
      <div><label for="l">${T.count}</label><select class="field" id="l">${[10, 20, 50, 100].map((n) => `<option ${prefs.limit === n ? 'selected' : ''}>${n}</option>`).join('')}</select></div></div>
      <div class="row" id="dates" ${prefs.range === 'custom' ? '' : 'hidden style="display:none"'}><div><label for="d1">${T.from}</label><input class="field" type="date" id="d1" value="${prefs.from}"></div><div><label for="d2">${T.to}</label><input class="field" type="date" id="d2" value="${prefs.to}"></div></div>
      <button class="btn main">${T.submit}</button></form>`;
    return `<main class="home">
      ${known ? `<div><h1><bdi>${esc(prefs.user)}</bdi></h1><p class="lead">${T.leadUser}</p></div>${scanHtml()}
        <div class="modes">${mode('mistake', '??', 'blunder', T.modeMistake)}
        ${mode('brilliant', '!!', 'brilliant', T.modeBrilliant)}
        ${Object.keys(db.fav).length ? mode('fav', '★', 'great', T.modeFav) : ''}</div>
        ${res.length ? `<div class="stats num"><div><b>${solved}</b><span>${T.statSolved}</span></div><div><b>${Math.round(first / res.length * 100)}%</b><span>${T.statFirst}</span></div><div><b>${Object.keys(db.done).length}</b><span>${T.statGames}</span></div></div>` : ''}
        ${played.length ? `<section><h2>${T.playedBr}</h2><ul class="plist">${played.slice(0, 8).map((p) => `<li><a href="${esc(p.meta.url)}" target="_blank" rel="noopener"><bdi class="mv">${esc(p.san)}!!</bdi><span>${T.vs} <bdi>${esc(p.meta.opp)}</bdi></span><span class="d">${T.moveNo(p.move)}, ${dateOf(p.meta.end)}</span></a></li>`).join('')}</ul></section>` : ''}
        <div class="acts"><button class="btn" data-a="rescan" ${scan && !scan.over && !scan.err ? 'disabled' : ''}>${T.rescan}</button><button class="btn" data-a="edit">${T.edit}</button></div>`
      : `<div><h1>${T.h1}</h1><p class="lead">${T.lead}</p></div>${scan && scan.err ? scanHtml() : ''}${form}`}
      <details class="legend"><summary>${T.legend}</summary><ul>${Object.entries(T.grades).map(([k, [n, d]]) => `<li>${mark(k)}<span><b>${n}</b> ${d}</span></li>`).join('')}</ul></details>
      <p class="foot">${T.foot('<a href="https://github.com/nmrugg/stockfish.js" target="_blank" rel="noopener">Stockfish</a>')}</p></main>`;
  }

  // ---------- מסך החידה ----------
  let S = null, board = null;
  function openMode(mode, id) {
    const q = pool(mode); if (!q.length) return;
    clearTimers(); markSession();
    view = 'play';
    S = { mode, seen: {}, p: null };
    paintNav();
    $app.innerHTML = `<main class="play"><header class="top"><button class="icon back" data-a="home">←</button><div class="ctx" id="ctx"></div><button class="icon" id="fav" data-a="fav">☆</button></header>
      <div class="stage"><div class="boardwrap"><div class="eval" id="eval" role="img"><i></i><span class="num"></span></div><div id="board"></div></div><section class="panel" id="panel" aria-live="polite"></section></div></main>`;
    // בהסבר ובניתוח מותר להזיז את שני הצדדים; בחידה רק את הצד שלך
    board = new Board($('#board'), { onMove, canMove: (c) => S.p && (S.state === 'proof' || S.state === 'explore' || c === S.p.meta.color) });
    // נגיעה בלוח באמצע ההדגמה עוצרת אותה
    $('#board').addEventListener('pointerdown', () => { if (S && S.state === 'proof' && S.playing) { clearTimers(); S.playing = false; proofPanel(); lines(S.an, gameAt(S.at).fen()).catch(() => {}); } }, true);
    loadPuzzle(id && db.puzzles[id] ? db.puzzles[id] : q[0]);
  }
  function nextPuzzle() {
    const q = pool(S.mode);
    const n = q.find((p) => !S.seen[p.id] && !(db.res[p.id] && db.res[p.id].solved)) || q.find((p) => !S.seen[p.id]);
    if (n) loadPuzzle(n); else goHome();
  }
  function goHome() { clearTimers(); S = null; view = 'home'; editing = !prefs.user; render(); }
  function clearTimers() { if (S) { clearTimeout(S.timer); S.run = {}; } }

  function setEval(n) {
    const e = $('#eval'); if (!e) return;
    S.ev = n;
    const f = Engine.isMate(n) ? (n > 0 ? 1 : 0) : 1 / (1 + Math.exp(-n / 260));
    e.className = `eval ${S.p.meta.color}${n < 0 ? ' neg' : ''}`;
    e.querySelector('i').style.transform = `scaleY(${f})`;
    e.querySelector('span').textContent = Engine.isMate(n) ? (Engine.mateIn(n) ? 'M' + Engine.mateIn(n) : '#') : (Math.abs(n) / 100).toFixed(1);
    e.setAttribute('aria-label', T.evalAria(fmt(n)));
  }
  // board.set עם ניקוי סימונים. last = מהלך להדגשה כשאין היסטוריה
  function show(g, o) {
    o = o || {};
    board.marks = {}; board.badge = o.badge || null; board.arrows = [];
    board.set(g, S.p.meta.color, { animate: o.animate });
    if (o.arrows) board.setArrows(o.arrows);
  }
  const badge = (sq, g) => ({ sq, cls: g, text: ICON[g] });
  // f מחזירה [תוכן, כפתורים, תוספת]. נשמרת כדי לצייר שוב בהחלפת שפה
  function panel(f) { S.panel = f; const [h, acts, extra] = f(); $('#panel').innerHTML = `<div class="msg">${h}</div>${extra || ''}<div class="acts">${acts}</div>`; }
  function repaint() {
    panel(S.panel); setEval(S.ev);
    const x = $('.btn.auto'); if (x) x.classList.remove('auto');
  }
  const b = (a, t, c) => `<button class="btn ${c || ''}" data-a="${a}">${t}</button>`;

  function loadPuzzle(p) {
    clearTimers();
    Object.assign(S, { p, seen: { ...S.seen, [p.id]: 1 }, hints: 0, tries: 0, last: null, pev: {}, an: {}, x: null, solvedNow: false, playing: false });
    paintCtx();
    solveState(true);
  }
  function paintCtx() {
    const p = S.p, m = p.meta, k = $('.back');
    k.textContent = T.dir === 'rtl' ? '→' : '←'; k.setAttribute('aria-label', T.back);
    $('#fav').setAttribute('aria-label', T.fav);
    $('#ctx').innerHTML = `<b>${T.vs} <bdi>${esc(m.opp)}</bdi> <bdi class="num">(${m.oppRating})</bdi>, <span class="res-${m.result}" style="display:inline;font-size:inherit">${T.res[m.result]}</span></b><span>${control(m)} · ${dateOf(m.end)} · ${T.moveNo(Math.floor(p.ply / 2) + 1)}${p.clock ? ` · ${T.left(`<bdi>${esc(p.clock.replace(/^0:/, ''))}</bdi>`)}` : ''}</span>`;
    paintFav();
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
    const p = S.p; S.state = 'solve'; S.hintShown = 0; board.interactive = true;
    S.g = posGame();
    if (intro && p.prevFen) {
      const run = S.run = {};
      board.interactive = false; show(new Chess(p.prevFen));
      S.timer = setTimeout(() => { if (S && S.run === run) { board.interactive = true; show(S.g, { animate: true }); Sound.move(); } }, 550);
    } else show(S.g);
    setEval(p.before);
    panel(() => {
      const col = T.color[p.meta.color];
      return [p.type === 'brilliant' ? `<h2>${mark('brilliant')}${T.askBrT}</h2><p>${T.askBr(col)}</p>` : `<h2>${T.askT}</h2><p>${T.ask(p.kind === 'miss', col)}</p>`,
        `<button class="btn" data-a="hint" ${S.hintShown === 2 ? 'disabled' : ''}>${S.hintShown ? T.hint2 : T.hint}</button>` + b('reveal', T.reveal) + b('next', T.skip)];
    });
  }

  function hint() {
    if (S.state !== 'solve') return;
    S.hintShown = Math.min(2, S.hintShown + 1); S.hints = Math.max(S.hints, S.hintShown);
    const m = mv(S.p.best), f = Chess.nameToSq(m.from), t = Chess.nameToSq(m.to);
    board.selected = -1;
    board.marks = { [f]: 'hint' }; if (S.hintShown === 2) board.marks[t] = 'hint';
    board.render(); repaint();
  }

  function record(grade, ok) {
    const id = S.p.id, was = db.res[id];
    const r = db.res[id] = was || { grade, firstTry: ok && !S.hints, hints: S.hints, solved: false };
    if (ok && !r.solved) { r.solved = true; r.at = Date.now(); markSession().solved++; }
    save();
  }

  async function onMove(m) {
    if (S.state === 'free') return freeMove(m);
    if (S.state === 'proof') enterExplore();
    if (S.state === 'explore') return xMove(Chess.sqName(m.from) + Chess.sqName(m.to) + (m.promotion || ''), !m.dragged);
    if (S.state !== 'solve') return;
    const p = S.p, run = S.run = {};
    const u = Chess.sqName(m.from) + Chess.sqName(m.to) + (m.promotion || '');
    const g = S.g = posGame(), done = g.move(mv(u));
    if (!done) return;
    S.state = 'grading'; board.interactive = false; S.tries++;
    show(g, { animate: !m.dragged }); Sound.forMove(done, g);
    const name = bdi(done.san);
    panel(() => [`<h2>${T.checking(name)}</h2>`, '']);
    let r;
    try { r = await Analysis.grade(engine(), p, u); } catch (e) {
      if (S && S.run === run) { console.warn(e); panel(() => [`<h2>${T.checkFail}</h2><p>${T.checkFailP}</p>`, b('retry', T.retry, 'main')]); }
      return;
    }
    if (!S || S.run !== run) return;
    S.state = 'feedback';
    const strong = strongR(r), ok = p.type === 'brilliant' ? r.grade === 'brilliant' : strong;
    record(r.grade, ok); S.last = { u, san: done.san, r, ok }; S.solvedNow = S.solvedNow || ok;
    show(g, { badge: badge(done.to, r.grade) });
    setEval(r.score); ok ? Sound.good() : strong ? 0 : Sound.bad();
    const same = u === p.played.uci, head = () => `<h2>${mark(r.grade)}${T.grades[r.grade][0]}</h2>`;
    if (p.type === 'brilliant') {
      panel(() => [`${head()}<p>${ok ? T.brOk(name, sacText(), ev(r.score)) : strong ? T.brStrong(name) : same ? T.brSame(name) : T.insteadOf(name, ev(r.score), ev(p.before))}</p>`,
        ok ? b('proof', T.proofBr, 'main auto') : b('retry', T.retry, 'main') + (strong ? '' : b('why', T.whyBtn)) + b('reveal', T.reveal)]);
      if (ok) auto(3200);
      return;
    }
    panel(() => [`${head()}<p>${r.grade === 'tricky' ? T.trickyP(name, T.idea[r.idea], ok, ev(r.score))
      : r.grade === 'great' ? T.greatP(name) : r.grade === 'best' ? T.bestP(name) : r.grade === 'brilliant' ? T.brP(name, ev(r.score))
      : same ? T.sameP(name) : ok ? T.holdP(name, ev(r.score)) : T.insteadOf(name, ev(r.score), ev(p.before))}</p>`,
    b('proof', T.proofGame, 'main auto') + (canWhy() ? b('why', T.whyBtn) : '') + (ok ? '' : b('retry', T.retry))]);
    auto(ok ? 3000 : canWhy() ? 7000 : 5000);
  }
  function auto(ms) {
    const run = S.run, x = $('.btn.auto'); if (x) x.style.setProperty('--t', ms + 'ms');
    S.timer = setTimeout(() => { if (S && S.run === run) proof(); }, ms);
  }
  const sacText = () => { const s = S.p.sac; return s ? T.sacOf(T.piece[s.piece][0]) : ''; };

  function reveal() {
    clearTimers();
    const p = S.p; record('blunder', false);
    S.state = 'feedback'; board.interactive = false;
    const g = posGame(), m = g.move(mv(p.best)), gr = p.type === 'brilliant' ? 'brilliant' : 'best';
    show(g, { animate: true, badge: badge(m.to, gr) }); Sound.forMove(m, g); setEval(p.before);
    panel(() => [`<h2>${mark(gr)}${T.solution(bdi(m.san))}</h2><p>${p.type === 'brilliant' ? sacText() + ' ' : ''}${T.evalIs(ev(p.before))}</p>`,
      b('proof', p.type === 'brilliant' ? T.proofBr : T.proofGame, 'main') + b('next', T.next)]);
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
    for (const k of 'qrbnp') { const n = cnt[k] || 0; const w = (x) => (x === 1 ? T.piece[k][0] : x + ' ' + T.piece[k][1]); if (n > 0) out.push(w(n)); if (n < 0) gain.push(w(-n)); }
    return { out, gain, net: steps[steps.length - 1].mat };
  }
  function proofText(steps) {
    const p = S.v, { out, gain, net } = lostText(steps), end = steps[steps.length - 1], mated = end.san.endsWith('#');
    if (p.type === 'brilliant') {
      const a = ev(p.before), alt = ev(p.alt === null ? p.after : p.alt);
      if (Engine.isMate(p.before) && p.before > 0) return T.pBrMate(end.over ? 0 : Engine.mateIn(p.before));
      if (end.over && mated) return T.pBrMateLine(a, alt);
      if (p.alt !== null && p.alt < -100 && Math.abs(p.before) <= 60) return T.pBrSave(a, alt);
      return T.pBr(net, a, alt);
    }
    const t = end.over && !mated ? T.pDraw
      : Engine.isMate(p.after) && p.after < 0 ? T.pMated(Engine.mateIn(p.after))
      : Engine.isMate(p.before) && p.before > 0 ? T.pMateGone(Engine.mateIn(p.before))
      : net < 0 && out.length ? T.pLost(list(out), list(gain))
      : p.soft ? T.pSoft : p.kind === 'miss' ? T.pMiss : T.pCollapse;
    return `${t} ${T.drop(ev(p.before), ev(p.after))}`;
  }

  // S.v = מה מדגימים עכשיו: החידה עצמה (המהלך מהמשחק), או אותה חידה עם המהלך שנוסה כרגע
  async function demo(v) {
    clearTimers();
    S.state = 'loading'; S.playing = false; board.interactive = false;
    if (v.type === 'mistake' && !v.mine && !v.grade) {
      const run = S.run, had = v.prev !== undefined;
      try { v = { ...v, grade: await Analysis.gradePlayed(engine(), v) }; } catch (e) { /* נשאר ?? */ }
      if (!S || S.run !== run) return;
      if (!had && v.prev !== undefined) S.p.prev = v.prev;
    }
    S.v = v; S.pev = {}; S.steps = buildLine(v); S.at = 0; S.best = false;
    S.state = 'proof'; board.interactive = true;
    playFrom(0);
  }
  const proof = () => demo(S.p);
  // יש מה להסביר כשהמהלך שנוסה חלש, ובחידת טעות – רק אם הוא שונה מהמהלך מהמשחק (שמוסבר ממילא)
  const canWhy = () => !!S.last && !strongR(S.last.r) && (S.p.type === 'brilliant' || S.last.u !== S.p.played.uci);
  async function why() {
    if (!canWhy()) return;
    clearTimers();
    const p = S.p, { u, san: name, r } = S.last, run = S.run;
    let pv = r.pv.slice(1);
    const g = posGame(); g.move(mv(u));
    if (pv.length < 4 && !g.isGameOver()) { // המנוע החזיר המשך קצר מדי להדגמה
      board.interactive = false; S.state = 'loading';
      panel(() => [`<h2>${T.searching}</h2>`, '']);
      try { const x = await engine().go(g.fen(), Analysis.DEEP); if (x.lines[0] && x.lines[0].pv.length > pv.length) pv = x.lines[0].pv; } catch (e) { /* נשארים עם מה שיש */ }
      if (!S || S.run !== run) return;
    }
    demo({ ...p, type: 'mistake', mine: true, played: { uci: u, san: name }, after: r.score, refute: pv, grade: r.grade,
      soft: r.loss < 0.20, kind: p.before >= 200 && r.score > -100 ? 'miss' : 'blunder' });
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
    if (S && S.run === run) { S.playing = false; proofPanel(); if (S.at) lines(S.an, gameAt(S.at).fen()).catch(() => {}); }
  }
  async function stepTo(n, animate, run) {
    const p = S.v, gr = p.type === 'brilliant' ? 'brilliant' : p.grade || 'blunder';
    S.at = n; S.best = false;
    const g = gameAt(n), s = S.steps[n - 1];
    show(g, { animate, badge: n === 1 ? badge(s.to, gr) : null });
    if (s && animate) Sound.forMove(s.m, g);
    proofPanel();
    let v; try { v = await evalAt(n); } catch (e) { return; }
    if (S && S.run === run && S.at === n) setEval(v);
  }
  function manual(d) {
    if (S.state === 'explore') return xShow(Math.max(0, Math.min(S.x.moves.length, S.x.at + d)), d > 0);
    clearTimers(); S.playing = false;
    stepTo(Math.max(0, Math.min(S.steps.length, S.at + d)), d > 0, S.run);
  }
  const stepRow = (at, end, mid) => `<div class="steps"><button class="btn" data-a="back" ${at ? '' : 'disabled'}>${T.stepBack}</button>${mid}<button class="btn" data-a="fwd" ${end ? 'disabled' : ''}>${T.stepFwd}</button></div>`;
  function proofPanel() {
    panel(() => {
      const p = S.v, br = p.type === 'brilliant', gr = br ? 'brilliant' : p.grade || 'blunder', end = S.at >= S.steps.length, done = end || !S.playing;
      const line = `<div class="line">${S.steps.map((s, i) => `<button data-step="${i + 1}" class="${i + 1 === S.at ? 'cur' : ''} ${i === 0 ? (br ? 'wow' : 'bad') : ''}">${esc(s.san)}${i === 0 && ICON[gr] !== THUMB ? ICON[gr] : ''}</button>`).join('')}</div>`;
      const h = S.best ? `<h2>${T.rightMove(bdi(san(S.p.fen, S.p.best)))}</h2><p>${T.evalIs(ev(S.p.before))}</p>`
        : `<h2>${br ? T.ifTakes : p.mine ? T.whyT(bdi(p.played.san)) : `${mark(gr)}<span>${T.playedT(bdi(p.played.san))}</span>`}</h2><p>${done ? proofText(S.steps) : br ? T.runBr : p.mine ? T.runMine : T.runGame}</p>`;
      const acts = p.mine ? b('retry', T.retry, 'main') + b('explore', T.analyze) + (S.p.type === 'mistake' ? b('proof', T.proofGame) : '') + b('reveal', T.reveal) + b('next', T.next)
        : b('next', T.next, 'main') + b('explore', T.analyze) + (S.solvedNow ? '' : b('retry', T.retry)) + (canWhy() ? b('why', T.whyT(bdi(S.last.san))) : '') + (S.solvedNow || S.tries ? b('best', T.bestBtn) : '');
      return [`${h}${line}${done ? `<p class="tip">${T.tryIdeas}</p>` : ''}`, acts, stepRow(S.at, end, b('replay', T.replay))];
    });
  }
  function showBest() {
    clearTimers(); S.playing = false; S.at = 0; S.best = true;
    const p = S.p, m = mv(p.best);
    show(posGame(), { arrows: [[m.from, m.to, 'good']] }); setEval(p.before); proofPanel();
  }

  // ---------- ניתוח חופשי: מזיזים את שני הצדדים, וכל מהלך מקבל סיווג ----------
  // S.x = { moves: [{ u, san, to, m, r }], at }. r = { grade, score (מהצד של המשתמש), better }
  function enterExplore() {
    clearTimers();
    const v = S.v, br = v.type === 'brilliant';
    S.x = { at: S.at, moves: S.steps.slice(0, S.at).map((s, i) => ({ u: s.u, san: s.san, to: s.to, m: s.m,
      r: i ? null : { grade: br ? 'brilliant' : v.grade || 'blunder', score: br ? v.before : v.after, better: br ? null : san(S.p.fen, S.p.best) } })) };
    S.state = 'explore'; S.playing = false;
  }
  function explore() { enterExplore(); xShow(S.x.at, false); }
  function xGame(n, x) { const g = posGame(); for (let i = 0; i < n; i++) g.move(mv((x || S.x).moves[i].u)); return g; }
  // ניתוח עמדה, נשמר כדי שהמהלך הבא ידורג מהר
  function lines(an, fen) {
    if (!an[fen]) {
      an[fen] = engine().go(fen, { ...Analysis.MID, multipv: 3 }).then((r) => r.lines.map((l) => ({ uci: l.pv[0], score: l.score, pv: l.pv.slice(0, 8) })));
      an[fen].catch(() => { delete an[fen]; });
    }
    return an[fen];
  }
  async function xGrade(n) {
    const p = S.p, an = S.an, ms = S.x.moves, u = ms[n - 1].u, g = xGame(n - 1), fen = g.fen(), mine = g.turn === p.meta.color;
    const prevFen = n > 1 ? xGame(n - 2).fen() : p.prevFen || null, prevUci = n > 1 ? ms[n - 2].u : p.prevUci || null;
    const before = await lines(an, fen);
    // כשהעמדה הקודמת עוד לא נותחה, Analysis.grade משלים אותה בחיפוש קצר
    const prev = n === 1 ? p.prev : an[prevFen] ? -(await an[prevFen])[0].score : undefined;
    const r = await Analysis.grade(engine(), { type: 'mistake', fen, prevFen, prevUci, prev, lines: before, meta: { myRating: mine ? p.meta.myRating : p.meta.oppRating } }, u, Analysis.MID);
    return { grade: r.grade, score: mine ? r.score : -r.score, better: ['brilliant', 'great', 'best'].includes(r.grade) || before[0].uci === u ? null : san(fen, before[0].uci) };
  }
  function xMove(u, animate) {
    const x = S.x, next = x.moves[x.at];
    if (!next || next.u !== u) {
      const m = xGame(x.at).move(mv(u)); if (!m) return;
      x.moves = x.moves.slice(0, x.at).concat({ u, san: m.san, to: m.to, m, r: null });
    }
    xShow(x.at + 1, animate, true);
  }
  async function xShow(n, animate, sound) {
    clearTimers();
    const run = S.run, x = S.x, g = xGame(n), s = x.moves[n - 1], an = S.an, now = () => S && S.run === run;
    x.at = n; x.err = false;
    board.interactive = !g.isGameOver();
    show(g, { animate, badge: s && s.r ? badge(s.to, s.r.grade) : null });
    if (s && (animate || sound)) Sound.forMove(s.m, g);
    xPanel();
    if (!s) setEval(S.p.before);
    else if (s.r) setEval(s.r.score);
    else {
      try { s.r = await (s.wait = s.wait || xGrade(n)); } catch (e) { s.wait = null; if (now()) { x.err = true; xPanel(); } return; }
      if (!now()) return;
      // מוסיפים את הסימן בלי לצייר את הלוח מחדש, כדי לא לקטוע גרירה
      board.badge = badge(s.to, s.r.grade);
      board.el.children[S.p.meta.color === 'w' ? s.to : 63 - s.to].insertAdjacentHTML('beforeend', `<span class="sq-badge ${s.r.grade}">${ICON[s.r.grade]}</span>`);
      setEval(s.r.score); xPanel();
    }
    if (!g.isGameOver()) lines(an, g.fen()).catch(() => {});
  }
  function xPanel() {
    panel(() => {
      const x = S.x, s = x.moves[x.at - 1], g = xGame(x.at), over = g.isGameOver();
      const line = `<div class="line">${x.moves.map((m, i) => `<button data-step="${i + 1}" class="${i + 1 === x.at ? 'cur' : ''}">${esc(m.san)}${m.r ? `<span class="mini ${m.r.grade}">${ICON[m.r.grade]}</span>` : ''}</button>`).join('')}</div>`;
      const h = !s ? `<h2>${T.xT}</h2><p>${T.xP}</p>` : s.r ? `<h2>${mark(s.r.grade)}<span>${bdi(s.san)}: ${T.grades[s.r.grade][0]}</span></h2><p>${over ? overText(g) : `${s.r.better ? T.xBetter(bdi(s.r.better)) + ' ' : ''}${T.xEval(ev(s.r.score))}`}</p>`
        : x.err ? `<h2>${T.checkFail}</h2><p>${T.xFail}</p>` : `<h2>${T.xRating(bdi(s.san))}</h2><p>${T.xP}</p>`;
      return [h + line, b('next', T.next, 'main') + b('line', T.xLine) + (S.solvedNow ? '' : b('retry', T.retry)) + b('free', T.freeBtn),
        stepRow(x.at, x.at >= x.moves.length, `<button class="btn" data-a="xbest" ${over ? 'disabled' : ''}>${T.xBest}</button>`)];
    });
  }
  async function xBest() {
    const run = S.run, x = S.x;
    try { const l = await lines(S.an, xGame(x.at).fen()); if (S && S.run === run) xMove(l[0].uci, true); } catch (e) { if (S && S.run === run) { x.err = true; xPanel(); } }
  }

  // ---------- משחק מול המנוע ----------
  function free() {
    clearTimers();
    if (S.state !== 'free') S.from = S.state === 'explore' ? S.x.moves.slice(0, S.x.at).map((m) => m.u) : [];
    S.state = 'free';
    const g = S.g = posGame(); S.from.forEach((u) => g.move(mv(u)));
    S.base = g.history.length; board.interactive = true; show(g);
    if (g.isGameOver()) { board.interactive = false; return freePanel(() => overText(g)); }
    if (g.turn !== S.p.meta.color) return engineReply(true);
    freePanel(() => T.yourMove); freeEval();
  }
  function freePanel(t) {
    const g = S.g, base = S.base;
    panel(() => [`<h2>${T.freeT}</h2><p>${t()}</p>`, b('next', T.next, 'main') + `<button class="btn" data-a="undo" ${g.history.length <= base ? 'disabled' : ''}>${T.undo}</button>` + b('free', T.restart)]);
  }
  function freeEval() { const run = S.run; engine().go(S.g.fen(), { nodes: 150000 }).then((r) => { if (S && S.run === run) setEval(r.score); }, () => {}); }
  function freeMove(m) {
    clearTimers(); const g = S.g;
    const d = g.move({ from: m.from, to: m.to, promotion: m.promotion }); if (!d) return;
    show(g, { animate: !m.dragged }); Sound.forMove(d, g);
    if (g.isGameOver()) { board.interactive = false; return freePanel(() => overText(g)); }
    engineReply(false);
  }
  async function engineReply(first) {
    const run = S.run, g = S.g;
    board.interactive = false; freePanel(() => T.thinking);
    let r;
    try { [r] = await Promise.all([engine().go(g.fen(), { movetime: 600 }), new Promise((x) => setTimeout(x, 400))]); } catch (e) { if (S && S.run === run) freePanel(() => T.freeFail); return; }
    if (!S || S.run !== run) return;
    const e = g.move(mv(r.best)); show(g, { animate: true }); Sound.forMove(e, g);
    if (first) S.base = g.history.length;
    setEval(-r.score); board.interactive = !g.isGameOver();
    freePanel(() => (g.isGameOver() ? overText(g) : T.enginePlayed(bdi(e.san))));
  }
  function undoFree() {
    clearTimers(); const g = S.g, me = S.p.meta.color;
    do { g.undo(); } while (g.history.length > S.base && g.turn !== me);
    board.interactive = true; show(g); freePanel(() => T.yourMove); freeEval();
  }

  // ---------- ציור ואירועים ----------
  function render() {
    paintNav();
    if (view === 'home') {
      const focus = document.activeElement && document.activeElement.id, typed = $('#u') && $('#u').value;
      $app.innerHTML = homeHtml();
      if (typed && $('#u')) $('#u').value = typed;
      if (focus && document.getElementById(focus)) document.getElementById(focus).focus();
    } else if (view === 'wait') $app.innerHTML = `<main class="wait"><h2>${T.waitTitle}</h2><div id="scan">${scanHtml()}</div></main>`;
  }
  function submit() {
    const u = $('#u').value.trim().replace(/^@/, '').replace(/^.*chess\.com\/(member\/)?/i, '').replace(/\/.*$/, '');
    const fail = (k) => { $('#ferr').textContent = T.err[k]; };
    if (!/^[\w-]{2,30}$/.test(u)) { $('#u').focus(); return fail('name'); }
    if (!prefs.classes.length) return fail('classes');
    if (prefs.range === 'custom' && prefs.from && prefs.to && prefs.from > prefs.to) return fail('dates');
    Analysis.stopScan(); scan = null;
    prefs.user = u; savePrefs(); loadDb(); editing = false; view = 'wait';
    startScan();
  }
  const ACT = {
    home: goHome, next: nextPuzzle, hint, reveal, proof, why, free, undo: undoFree, best: showBest, explore, xbest: xBest, line: () => demo(S.v), lang: switchLang, stop: stopScan,
    retry: () => solveState(false), replay: () => playFrom(0), back: () => manual(-1), fwd: () => manual(1),
    fav: () => { const id = S.p.id; if (db.fav[id]) delete db.fav[id]; else db.fav[id] = 1; save(); paintFav(); },
    sound: () => { prefs.sound = !prefs.sound; savePrefs(); paintNav(); },
    edit: () => { editing = true; render(); $('#u').focus(); },
    rescan: () => { view = 'home'; startScan(); },
  };
  document.addEventListener('click', (e) => {
    const t = e.target.closest('button'); if (!t || t.disabled) return;
    if (t.dataset.a) ACT[t.dataset.a]();
    else if (t.dataset.nav) navTo(t.dataset.nav);
    else if (t.dataset.mode) openMode(t.dataset.mode);
    else if (t.dataset.step && S.state === 'explore') xShow(+t.dataset.step, false);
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
    if (!S || (S.state !== 'proof' && S.state !== 'explore')) return;
    if (e.key === 'ArrowRight') manual(1); else if (e.key === 'ArrowLeft') manual(-1);
  });

  render();
  window.App = { get S() { return S; }, get db() { return db; }, get scan() { return scan; }, openMode, buildLine };
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');
})();
