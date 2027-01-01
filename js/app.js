// ChessRetry – מסכים, מצב ושמירה מקומית
(function () {
  'use strict';
  const { Chess, Board, Engine, Analysis, Brilliant, ChessCom, Sound, Account, Looks } = window;
  const $app = document.getElementById('app');
  const $ = (s) => $app.querySelector(s);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const mv = Analysis.mv;

  // סמלי הסיווג: ציורים, צבעים וצורה משלנו, בכוונה שונים מאלה של Chess.com. לא להחזיר !! או ?? בתוך סמל. השמות וההסברים ב-i18n.js
  const svg = (d) => `<svg viewBox="0 0 24 24" width="64%" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const ICON = {
    brilliant: svg('<path d="M7 4h10l4 6-9 11L3 10z"/><path d="M3 10h18"/>'),       // יהלום
    great: svg('<path d="M13 2 5 14h6l-1 8 9-13h-6z" fill="currentColor" stroke-width="1.5"/>'), // ברק
    tricky: svg('<path d="M4 8h9a5 5 0 0 1 0 10H8M12 14l-4 4 4 4"/>'),             // חץ מתפתל
    inaccuracy: svg('<path d="M3 14c3-6 6-6 9-2s6 4 9-2"/>'),                      // גל
    mistake: svg('<path d="m5 9 7 7 7-7"/>'),                                      // חץ למטה
    blunder: svg('<path d="m5 4 7 7 7-7M5 12l7 7 7-7"/>'),                        // שני חצים למטה
    best: svg('<path d="M3 18V7l5 4 4-7 4 7 5-4v11z" fill="currentColor"/>'),      // כתר
    excellent: svg('<path d="m5 12 7-7 7 7M5 20l7-7 7 7"/>'),                      // שני חצים למעלה
    good: svg('<path d="m5 16 7-7 7 7"/>'),                                        // חץ למעלה
    miss: svg('<circle cx="12" cy="12" r="8" stroke-dasharray="6 6.5"/>'),         // עיגול מקווקו
  };
  const mark = (g) => `<span class="mark ${g}">${ICON[g]}</span>`;
  // מספיק טוב כדי לפתור את החידה: עד "טוב" בסולם של Chess.com
  const strongR = (r) => ['brilliant', 'great', 'best', 'excellent', 'good'].includes(r.grade) || (r.grade === 'tricky' && r.loss < 0.05);

  // ---------- שמירה ----------
  const K = 'chessprove:';
  const read = (k, d) => { try { return JSON.parse(localStorage.getItem(K + k)) || d; } catch (e) { return d; } };
  const PACES = ['rapid', 'blitz', 'daily']; // בולט רק למי שבחר בו (prefs.bullet): שם הטעויות הן לרוב של שעון
  const prefs = Object.assign({ user: '', classes: PACES, bullet: false, sound: true, evalBar: true, lang: '', board: '', pieces: '', bg: '', guest: '' }, read('prefs', {}));
  prefs.classes = PACES.filter((k) => prefs.classes.includes(k)); // הגדרה ישנה יכולה להכיל בולט
  const paceOk = (p) => prefs.bullet || p.meta.tc !== 'bullet';
  if (!prefs.classes.length) prefs.classes = PACES;
  prefs.user = Account.me ? Account.me.chess : prefs.guest; // שם המשתמש מגיע מהחשבון
  // ניסיון בלי הרשמה: עד 5 טעויות של השחקן prefs.guest. הכול נשמר רק בדפדפן, תחת g: ולא u:, ועובר לחשבון בהרשמה (enterApp)
  // db.trial = מזהי החידות, db.trialEnd = אין עוד מה לחפש
  const TRIAL = 5, trying = () => !Account.me && !!prefs.user;
  const dbKey = () => (Account.me ? 'u:' : 'g:') + prefs.user.toLowerCase();
  const savePrefs = () => { try { localStorage.setItem(K + 'prefs', JSON.stringify(prefs)); } catch (e) { /* אין מקום */ } };
  Looks.apply(prefs);
  window.Settings = { get: () => ({ sound: prefs.sound }) };
  // אותה עמדה ממשחקים שונים היא אותה חידה (בלי מוני המהלכים שבסוף ה-FEN)
  const posKey = (p) => p.fen.split(' ').slice(0, 4).join(' ');
  // העמדות שכבר נפתרו, גם כטעות וגם כבריליאנט
  function solvedPos() {
    const s = new Set();
    for (const id in db.res) if (db.res[id].solved) { const p = db.puzzles[id], k = p ? posKey(p) : db.res[id].k; if (k) s.add(k); }
    return s;
  }
  // מכל עמדה נשארת חידה אחת: זו שנפתרה, אחרת זו שכבר ניסו, אחרת הראשונה שנמצאה
  function unique(list) {
    const done = solvedPos(), best = new Map();
    for (const p of list) {
      const k = posKey(p), was = best.get(k);
      if (done.has(k) && rank(p) < 2) continue;
      if (!was || rank(p) > rank(was)) best.set(k, p);
    }
    return [...best.values()];
  }
  let db;
  // שמירה בחשבון (sync.js). changed: הגיעו נתונים ממכשיר אחר
  const cloud = Sync.start({ db: () => db, user: () => prefs.user, posOf: (id) => (db.puzzles[id] ? posKey(db.puzzles[id]) : ''), save: () => save(), changed: () => { if (['home', 'progress', 'opening', 'account'].includes(view)) render(); else paintRank(); } });
  function loadDb() {
    db = Object.assign({ puzzles: {}, done: {}, res: {}, fav: {}, played: {}, kpi: { sessions: [], first: [] } }, prefs.user ? read(dbKey(), {}) : {});
    if (db.open) db.open.items = db.open.items.filter(Openings.isMistake); // רשימה שנשמרה לפני שהוצאנו אי-דיוקים
    Training.init(db, Training.today()); Sync.init(db);
  }
  function save() {
    if (!prefs.user) return;
    cloud.touch();
    const key = K + dbKey();
    for (let i = 0; i < 6; i++) {
      try { localStorage.setItem(key, JSON.stringify(db)); return; } catch (e) {
        // האחסון מלא: מפנים חידות ישנות שכבר נפתרו ולא סומנו כמועדפות
        const old = Object.values(db.puzzles).filter((p) => db.res[p.id] && db.res[p.id].solved && !db.fav[p.id]).sort((a, b) => (db.srs[a.id] ? 1 : 0) - (db.srs[b.id] ? 1 : 0) || a.meta.end - b.meta.end);
        if (!old.length) return;
        old.slice(0, Math.ceil(old.length / 3)).forEach((p) => { db.res[p.id].k = posKey(p); delete db.puzzles[p.id]; }); // זוכרים את העמדה כדי שלא תחזור ממשחק אחר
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
  const isLegal = (v) => v === 'privacy' || v === 'terms' || v === 'contact';
  function paintNav() {
    if (isLegal(location.hash.slice(1)) && !isLegal(view)) history.replaceState(null, '', location.pathname + location.search);
    // מסך פנימי מקבל צעד בהיסטוריה, כדי ש"אחורה" בטלפון יחזור לבית ולא יצא מהאתר
    if (view !== 'home' && !isLegal(view) && !(history.state && history.state.cp)) history.pushState({ cp: 1 }, '');
    const cur = view === 'play' ? (S.mode === 'motif' || S.mode === 'trial' ? 'mistake' : S.mode) : view === 'home' || view === 'weak' || view === 'opening' ? view : '';
    const link = (id, t, c) => `<button class="nl ${c || ''}" data-nav="${id}" ${cur === id ? 'aria-current="page"' : ''}>${t}</button>`;
    const [long, short, code] = T.other;
    const n = document.getElementById('nav'); n.setAttribute('aria-label', T.nav); n.classList.toggle('tabs', view !== 'play');
    n.innerHTML = `<button class="logo" data-nav="home" aria-label="ChessRetry, ${T.home}">Chess<b>Retry</b></button>
      <div class="links">${link('home', T.home, 'wide')}${link('mistake', T.mistakes)}${link('brilliant', T.brilliants)}${link('fav', T.favs, 'wide')}${link('weak', T.weak, 'weak')}${link('opening', T.op, 'weak')}</div>
      <button class="nl lang" data-a="lang" lang="${code}" aria-label="${long}"><span class="long">${long}</span><span class="short">${short}</span></button>
      <button class="icon" data-nav="settings" aria-label="${T.set}" title="${T.set}" ${view === 'settings' ? 'aria-current="page"' : ''}><svg viewBox="0 0 24 24" width="21" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="3"/><circle cx="8" cy="17" r="3"/></svg></button>
      <button class="icon ${prefs.user ? 'me' : ''}" id="me" data-nav="account" aria-label="${Account.me ? T.account : T.signin}" ${view === 'account' ? 'aria-current="page"' : ''}>${prefs.user ? '' : '<svg viewBox="0 0 24 24" width="22" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/></svg>'}</button>`;
    paintRank();
  }
  // הדרגה וההתקדמות נמצאות תמיד למעלה, על כפתור הפרופיל: ציור, טבעת שמתמלאת ומספר
  function paintRank() {
    const e = document.getElementById('me'); if (!e || !prefs.user) return;
    const n = solvedN(), r = Looks.rank(n), text = `${T.ranks[r.i]}. ${r.next ? T.rkNext(n, r.next) : T.rkTop(n)}`;
    e.innerHTML = `<span class="ring"><svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="18"/><circle class="on" cx="20" cy="20" r="18" pathLength="100" stroke-dasharray="${Math.round(r.f * 100)} 100"/></svg>${Looks.rankSvg(r.i)}</span><bdi class="num">${n}${r.next ? '/' + r.next : ''}</bdi>`;
    e.title = text; e.setAttribute('aria-label', `${Account.me ? T.account : T.signin}. ${text}`);
  }
  // חלון שקופץ כשעולים דרגה. ההדגמה של החידה מחכה עד שסוגרים אותו (auto)
  let afterUp = null;
  function rankUp(i) {
    const d = document.createElement('dialog'); d.className = 'rankup'; d.dir = T.dir;
    d.innerHTML = `<div class="bits" aria-hidden="true">${Array.from({ length: 18 }, (_, k) => `<i style="--x:${(k * 37) % 100}%;--d:${(k * 13) % 9 / 10}s;--c:var(--${['great', 'best', 'brilliant', 'excellent'][k % 4]})"></i>`).join('')}</div>${Looks.rankSvg(i)}<p>${T.upT(i + 1)}</p><h2>${T.ranks[i]}</h2><p>${T.upP}</p><button class="btn main">${T.upGo}</button>`;
    d.addEventListener('click', (e) => { if (e.target === d || e.target.closest('button')) d.close ? d.close() : d.dispatchEvent(new Event('close')); });
    d.addEventListener('close', () => { d.remove(); const f = afterUp; afterUp = null; if (f) f(); });
    document.body.append(d); d.showModal ? d.showModal() : d.setAttribute('open', '');
    Sound.good();
  }
  function navTo(id) {
    if (id === 'account') return go(Account.me ? 'account' : 'signin');
    if (id === 'settings') return go(id);
    if (id === 'mistake' && trying() && pool('trial').length) return openTrial();
    if (id !== 'home' && !Account.me) return go('signup');
    if (id === 'weak' || id === 'opening') return go(id);
    if (id !== 'home' && pool(id).length) return openMode(id);
    goHome();
  }
  function go(v) { clearTimers(); S = null; view = v; note = ''; if (v === 'progress' || v === 'weak') measure(); if (v === 'opening') trainer(); render(); window.scrollTo(0, 0); const f = $('.field'); if (f && matchMedia('(pointer:fine)').matches) f.focus(); }
  function switchLang() {
    prefs.lang = I18N.lang === 'he' ? 'en' : 'he'; savePrefs(); setLang(prefs.lang); note = '';
    if (view !== 'play') return render();
    paintNav(); paintCtx(); repaint();
  }

  // ---------- סריקה ----------
  let focus = null; // סוג הטעות שמתרגלים עכשיו (motifs.js)
  let scan = null; // { total, done, found, brill, err, status }
  const rank = (p) => { const r = db.res[p.id]; return !r ? 0 : r.solved ? 2 : 1; }; // 0 חדשה, 1 עוד לא נפתרה, 2 נפתרה
  function pool(mode) {
    if (mode === 'sample') return SAMPLES;
    if (mode === 'trial') return (db.trial || []).map((id) => db.puzzles[id]).filter(Boolean);
    if (mode === 'daily') { const d = daily(); return d.ids.filter((id) => !d.done[id]).map((id) => db.puzzles[id]).sort((a, b) => rank(a) - rank(b)); }
    if (mode === 'opening') return db.open ? db.open.items : [];
    if (mode === 'motif') return pool('mistake').filter((p) => Motifs.of(p) === focus);
    const mine = Object.values(db.puzzles).filter((p) => (mode === 'fav' ? db.fav[p.id] : p.type === mode && paceOk(p))), all = mode === 'fav' ? mine : unique(mine);
    return all.sort((a, b) => rank(a) - rank(b) || b.meta.end - a.meta.end || a.ply - b.ply);
  }
  // האימון של היום. בתוכנית החינמית הגודל שווה למכסה: 2 טעויות ובריליאנט
  function daily() {
    const prem = Account.premium(), done = solvedPos();
    return Training.plan(db, { solved: (p) => done.has(posKey(p)), mistakes: pool('mistake'), brilliants: pool('brilliant'), m: prem ? 4 : 2, b: 1, fill: prem }, Training.today());
  }
  const doneIn = (mode, p) => (p.open ? !!db.open.ok[p.id] : !!(db.res[p.id] && db.res[p.id].solved));
  const open = (mode) => pool(mode).filter((p) => !doneIn(mode, p)).length;
  // חידות שנפתרו לא חוזרות כל עוד נשארו טעויות לא פתורות
  const locked = (mode) => (mode === 'brilliant' || mode === 'motif') && !open(mode) && open('mistake') > 0;

  // בכניסה לאתר: בודק בשקט רק משחקים חדשים, לכל היותר פעם בשעתיים
  function checkNew() {
    if (!Account.me || !prefs.user || view !== 'home' || (scan && !scan.over && !scan.err) || !Object.keys(db.done).length) return;
    if (Date.now() - (db.lastScan || 0) > 72e5) startScan(true);
  }
  async function startScan(quiet) {
    const now = Date.now() / 1000, user = prefs.user, t0 = performance.now(); measuring = null;
    const me = scan = { total: 0, done: 0, skipped: 0, found: 0, brill: 0, loading: true, auto: !quiet, quiet: quiet === true };
    if (quiet) progress(); else render();
    const q = new Analysis.GameQueue();
    const alive = () => scan === me;
    ChessCom.games(user, { classes: prefs.classes.concat(prefs.bullet ? 'bullet' : []), from: quiet ? (db.lastScan || Date.now() - 6048e5) / 1000 : 0, to: now, limit: Account.premium() && !matchMedia('(pointer:coarse)').matches ? 50 : 20, alive, skip: (url) => { if (db.done[url]) me.skipped++; return !!db.done[url]; } }, (g) => {
      if (!alive()) return;
      me.total++; q.push(g);
    }).catch((e) => { if (me.total) me.partial = true; else me.err = e.code || 'offline'; }).then(() => { me.loading = false; q.close(); if (alive()) progress(); });
    const r = await Analysis.scanGames(q, user, {
      emit(x) {
        if (!alive()) return;
        if (x.type === 'played') { db.played[x.item.id] = x.item; } else {
          db.puzzles[x.puzzle.id] = x.puzzle; me.found++;
          if (x.puzzle.type === 'brilliant') me.brill++;
          if (trying()) return addTrial(me, x.puzzle);
          if (me.auto && view === 'wait' && !doneIn(x.puzzle.type, x.puzzle) && pool(x.puzzle.type).some((p) => p.id === x.puzzle.id)) { me.auto = false; db.kpi.first.push(Math.round(performance.now() - t0)); save(); openMode(x.puzzle.type, x.puzzle.id); return; }
        }
        progress();
      },
      gameDone(raw, acc) { if (!alive()) return; me.done++; if (raw) db.done[raw.url] = acc; save(); progress(); },
    }).catch((e) => ({ finished: true, failed: 0, e }));
    if (!alive() || me.full) return;
    me.over = true; me.failed = r.failed;
    if (r.e) me.err = 'engine';
    if (trying()) { if (!me.err && !me.partial) { db.trialEnd = 1; save(); } if (view === 'wait') go(pool('trial').length && db.trialEnd ? 'more' : 'home'); else progress(); return; }
    if (!me.err && !me.partial) { db.lastScan = now * 1000; save(); }
    if (view === 'wait') { view = 'home'; render(); } else progress();
  }
  // ---------- ניסיון בלי הרשמה ----------
  let tried = {}; // חידות שכבר הוצגו בביקור הזה
  function startTrial(name) {
    prefs.guest = prefs.user = name; savePrefs(); Analysis.stopScan(); scan = null; tried = {}; loadDb();
    pool('trial').length ? goHome() : findTrial();
  }
  // חידה שנמצאה בסריקה. אחרי 5 טעויות עוצרים, כדי לא להעמיס על המכשיר סתם
  function addTrial(me, p) {
    const q = pool('trial');
    if (p.type !== 'mistake' || q.length >= TRIAL || q.some((x) => posKey(x) === posKey(p))) return;
    db.trial = q.map((x) => x.id).concat(p.id);
    if (db.trial.length >= TRIAL) { db.trialEnd = 1; me.full = me.over = true; Analysis.stopScan(); }
    save();
    if (me.auto && view === 'wait') { me.auto = false; openMode('trial', p.id); } else progress();
  }
  const nextTrial = () => { const l = pool('trial').filter((p) => !doneIn('trial', p)); return l.find((p) => !tried[p.id]); };
  function openTrial() {
    const q = pool('trial'), left = q.filter((p) => !doneIn('trial', p));
    if (!nextTrial() && db.trialEnd) tried = {}; // סיבוב נוסף על מה שלא נפתר
    const p = nextTrial() || (db.trialEnd ? q[0] : null);
    if (p) openMode('trial', p.id); else findTrial();
  }
  // מחכים לטעות הבאה, או ממשיכים חיפוש שנעצר
  function findTrial() {
    clearTimers(); S = null; view = 'wait';
    if (scan && !scan.over && !scan.err) { scan.auto = true; render(); } else startScan();
  }
  function leaveTrial() { Analysis.stopScan(); scan = null; try { localStorage.removeItem(K + dbKey()); } catch (e) { /* אין אחסון */ } prefs.guest = prefs.user = ''; savePrefs(); loadDb(); goHome(); }
  const trialDots = (q) => dots({ ids: q.map((p) => p.id), done: Object.fromEntries(q.filter((p) => db.res[p.id]).map((p) => [p.id, db.res[p.id].solved ? 1 : 2])) });
  const joinHtml = () => `<section class="offer"><h2>${T.joinT}</h2><ul>${T.joinL.map((x) => `<li>${x}</li>`).join('')}</ul>${nav('signup', T.landCta, 'btn main')}</section>`;
  function trialHome() {
    const q = pool('trial'), left = q.filter((p) => !doneIn('trial', p)).length, busy = scan && !scan.over && !scan.err, off = busy || db.trialEnd;
    return `<main class="home"><div><h1><bdi>${esc(prefs.user)}</bdi></h1><p class="lead">${T.leadUser}</p></div>
      ${q.length ? `<section class="daily"><h2>${T.tryT(q.length)}</h2>${trialDots(q)}<button class="btn ${left ? 'main' : ''}" data-a="trial">${!left && db.trialEnd ? T.moAgain : left === q.length ? T.dStart : T.dGo}</button></section>` : ''}
      ${scan && scan.full ? '' : scanHtml()}${q.length || off ? '' : `<div class="acts"><button class="btn main" data-a="trial">${T.tryBtn}</button></div>`}
      ${q.length || db.trialEnd ? joinHtml() : ''}<div class="acts">${nav('signin', T.haveAcc)}<button class="btn" data-a="untry">${T.tryOther}</button></div>${foot()}</main>`;
  }

  // משחקים שנסרקו לפני שנמדד דיוק: מודדים אותם פעם אחת, ברקע, כשנכנסים לדף ההתקדמות
  let measuring = null; // { n: כמה משחקים נמצאו }
  async function measure() {
    const user = prefs.user, mine = db, old = Object.values(db.done).filter((x) => x === 1).length;
    if (!Account.me || !user || !old || db.accDone || measuring || (scan && !scan.over && !scan.err)) return;
    const me = measuring = { n: 0 }, alive = () => measuring === me && db === mine, show = () => { if (view === 'progress' || view === 'weak') render(); };
    const q = new Analysis.GameQueue(); let ok = true;
    ChessCom.games(user, { classes: prefs.classes.concat(prefs.bullet ? 'bullet' : []), from: 0, to: Date.now() / 1000, limit: 20, alive: () => alive() && me.n < old, skip: (url) => db.done[url] !== 1 }, (g) => { me.n++; q.push(g); })
      .catch(() => { ok = false; }).then(() => q.close());
    const r = await Analysis.scanGames(q, user, { emit() {}, gameDone(raw, acc) { if (alive() && raw) { db.done[raw.url] = acc; save(); show(); } } }, true).catch(() => ({}));
    if (alive() && ok && r.finished) { db.accDone = 1; save(); }
    if (measuring === me) { measuring = null; show(); }
  }
  // ---------- אימון פתיחה ----------
  // קורא מאות משחקים אחרונים (רק את ההתחלה שלהם) ומחפש מהלכים חוזרים שהם טעות. רץ בכניסה ללשונית, לכל היותר פעם ביום
  let opRun = null; // { f: התקדמות 0..1, err }
  const opKey = () => prefs.classes.concat(prefs.bullet ? 'bullet' : []).join();
  async function trainer(force) {
    if (!Account.me || !prefs.user || (opRun && !opRun.err) || (!force && db.open && db.open.k === opKey() && Date.now() - db.open.t < 864e5)) return;
    const me = opRun = { f: 0 }, mine = db, user = prefs.user, k = opKey(), now = Date.now() / 1000, alive = () => opRun === me && db === mine;
    if (view === 'opening') render();
    try {
      const games = await ChessCom.games(user, { classes: k.split(','), from: now - 63072e3, to: now, limit: 300, alive });
      if (!alive()) return;
      const t = Openings.tree(games, user), half = Math.floor((navigator.hardwareConcurrency || 2) / 2);
      const items = await Openings.find(t, Math.max(1, Math.min(scan && !scan.over ? 1 : 3, half)), { alive, progress(f) { me.f = f; const e = $('#opf'); if (e && alive()) e.style.transform = `scaleX(${f})`; } });
      if (!alive()) return;
      const ok = db.opOk; // מהלך שכבר נלמד נשאר מסומן גם אם ירד מהרשימה וחזר
      db.open = { t: Date.now(), k, games: t.games, habits: Openings.habits(t), items, ok }; opRun = null; save();
      if (S && S.mode === 'opening') return; // באמצע תרגול: הרשימה החדשה תופיע בחזרה ללשונית
    } catch (e) { if (!alive()) return; me.err = T.err[e.code] ? e.code : 'offline'; }
    if (view === 'opening') render();
  }
  function openingHtml() {
    const o = db.open, run = opRun && !opRun.err, home = `<button class="btn" data-a="home">${T.homeBtn}</button>`;
    const state = opRun && opRun.err ? `<p class="err" role="alert">${T.err[opRun.err]}</p>` : run ? `<div class="scan" role="status"><p>${T.opRun}</p><div class="track"><i id="opf" style="transform:scaleX(${opRun.f})"></i></div></div>` : '';
    const again = `<button class="btn" data-a="opscan" ${run ? 'disabled' : ''}>${T.opAgain}</button>`;
    if (!o) return `<h1>${T.op}</h1><p class="lead">${T.opLead}</p>${state}<div class="acts">${opRun && opRun.err ? again : ''}${home}</div>`;
    const left = o.items.filter((p) => !o.ok[p.id]).length;
    const row = (p) => `<button class="om" data-om="${o.items.indexOf(p)}"><bdi class="path">${esc(Openings.text(p.path, 8)) || T.opStart}</bdi><span><bdi class="mv">${esc(p.played.san)}<span class="mini ${p.grade}">${ICON[p.grade]}</span></bdi> ${T.opTimes(p.n, p.of)}</span>${o.ok[p.id] ? `<span class="ok">✓ ${T.opOk}</span>` : ''}</button>`;
    const habit = (h) => `<li>${T.opHabit(h.color, h.vs && bdi(h.vs), bdi(h.san), Math.round(h.n / h.of * 100))}</li>`, rest = o.items.slice(5);
    return `<h1>${T.op}</h1><p class="lead">${T.opLead}</p>${state}
      ${o.items.length ? `<section class="daily"><p class="mot">${T.opFound(o.items.length)}</p><button class="btn main" data-mode="opening">${left ? T.opGo : T.moAgain}</button></section>
      <section><h2>${T.opList}</h2><div class="oms">${o.items.slice(0, 5).map(row).join('')}</div>${rest.length ? `<details class="more"><summary>${T.opMore(rest.length)}</summary><div class="oms">${rest.map(row).join('')}</div></details>` : ''}</section>` : `<p>${o.games < 10 ? T.opFew(o.games) : T.opNone}</p>`}
      ${o.habits.length ? `<section><h2>${T.opHabits}</h2><ul class="habits">${o.habits.map(habit).join('')}</ul></section>` : ''}
      <p class="hintp">${T.opNote(o.games)}</p><div class="acts">${again}${home}</div>`;
  }
  function stopScan() { Analysis.stopScan(); scan = measuring = null; view = 'home'; render(); }

  function scanHtml() {
    const s = scan; if (!s || (s.quiet && !s.total)) return '';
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
  let view = 'home', note = '', limited = null; // limited = המצב שבו נגמרה המכסה
  const bulletChip = (t) => `<button type="button" class="chip" data-a="bullet" aria-pressed="${prefs.bullet}">${t}</button>`;
  function toggleBullet() {
    prefs.bullet = !prefs.bullet; savePrefs();
    // חידות בולט שכבר נכנסו לאימון של היום ועוד לא נפתרו יוצאות ממנו
    if (!prefs.bullet && db.day) { db.day.ids = db.day.ids.filter((id) => db.day.done[id] || !db.puzzles[id] || paceOk(db.puzzles[id])); save(); }
    if (prefs.bullet) startScan(); else render();
  }
  const tcChips = () => `<div class="chips">${PACES.map((k) => `<button type="button" class="chip" data-tc="${k}" aria-pressed="${prefs.classes.includes(k)}">${T.tc[k]}</button>`).join('')}${bulletChip(T.tc.bullet)}</div>`;
  const field = (id, label, type, auto, hint) => `<div><label for="${id}">${label}</label><input class="field" id="${id}" type="${type}" dir="ltr" autocomplete="${auto}" autocapitalize="off" spellcheck="false" ${hint ? `aria-describedby="${id}h"` : ''}>${hint ? `<p class="hintp" id="${id}h">${hint}</p>` : ''}</div>`;
  const nav = (v, t, c) => `<button type="button" class="${c || 'btn'}" data-go="${v}">${t}</button>`;
  const err = () => `<p class="err" id="ferr" role="alert">${note}</p>`;
  const testNote = () => (Account.test ? `<p class="testmode">${T.testMode}</p>` : '');
  const L = () => LEGAL[I18N.lang];
  const foot = () => `<a class="btn fb" href="#contact"><span class="st">★</span>${T.fbBtn}</a><details class="legend"><summary>${T.legend}</summary><ul>${Object.entries(T.grades).map(([k, [n, d]]) => `<li>${mark(k)}<span><b>${n}</b> ${d}</span></li>`).join('')}</ul></details>
      <p class="foot">${T.foot('<a href="https://github.com/nmrugg/stockfish.js/tree/v19.0.2" target="_blank" rel="noopener">Stockfish</a>')}</p>
      <p class="foot links2"><a href="#privacy">${L().privacy}</a><a href="#terms">${L().terms}</a><a href="#contact">${L().contact}</a></p>`;
  const dots = (day) => `<div class="dots" role="img" aria-label="${T.dProg(Object.keys(day.done).length, day.ids.length)}">${day.ids.map((id) => `<i class="${['', 'ok', 'no'][day.done[id] || 0]}"></i>`).join('')}</div>`;
  function phasesHtml() {
    const a = Training.average(Object.values(db.done).filter((g) => prefs.bullet || g[0] !== 'bullet'));
    if (a.games < 3) return measuring ? `<section class="phases"><h2>${T.phT}</h2><p class="hintp">${T.phWait}</p></section>` : '';
    const row = (v, k) => `<div><span>${T.ph[k]}</span><span class="bar"><i style="width:${v === null ? 0 : v}%"></i></span><b class="num">${v === null ? '–' : `<bdi>${v.toFixed(1)}%</bdi>`}</b></div>`;
    return `<section class="phases"><h2>${T.phT}</h2>${a.ph.map(row).join('')}<p class="hintp">${T.phN(a.games)}${measuring ? ' ' + T.phWait : ''}</p></section>`;
  }
  // הטעות שחוזרת: רק כשיש מספיק טעויות כדי לדבר על הרגל
  function motifHtml() {
    const list = pool('mistake'), n = list.length, top = Motifs.top(list), a = top[0];
    if (n < 8 || !a || a.n < 3) return n ? `<p class="hintp">${T.moWait}</p>` : '';
    const [t, tip] = T.mo[a.k], left = list.filter((p) => Motifs.of(p) === a.k && !doneIn('motif', p)).length;
    return `<section class="daily"><h2>${T.moT}</h2><p class="mot">${t}</p><p>${T.moN(a.n, n)} ${tip}</p>${!left && open('mistake') ? `<p class="hintp">${T.lockDone}</p>` : `<button class="btn main" data-focus="${a.k}">${left ? T.moGo(left) : T.moAgain}</button>`}${top[1] && top[1].n > 1 ? `<p class="hintp">${T.moNext} ${top.slice(1, 3).filter((x) => x.n > 1).map((x) => `${T.mo[x.k][0]} (${x.n})`).join(', ')}</p>` : ''}</section>`;
  }
  function homeHtml() {
    if (trying()) return trialHome();
    if (!Account.me) {
      return `<main class="home"><div><h1>${T.h1}</h1><p class="lead">${T.lead}</p></div>
        <form class="try" novalidate>${field('u', T.user, 'text', 'off')}<button class="btn main">${T.tryBtn}</button>${err()}<p class="hintp agree2">${T.tryHint(TRIAL)} ${L().tryAgree(...['privacy', 'terms'].map((k) => `<a href="#${k}" target="_blank" rel="noopener">${L()[k]}</a>`))}</p></form>
        <div class="acts">${nav('signin', T.haveAcc)}<button class="btn" data-mode="sample">${T.sampleBtn}</button></div>${foot()}</main>`;
    }
    const prem = Account.premium();
    const mode = (id, icon, cls, [t, s]) => {
      const n = open(id), all = pool(id).length, lim = !prem && all && id !== 'fav' ? T.leftToday(Math.min(Account.left(id), n || Account.left(id))) : '';
      return `<button class="mode" data-mode="${id}" ${all && !locked(id) ? '' : 'disabled'}><span class="mark ${cls}">${ICON[icon]}</span><span><span class="t">${t}</span><span class="s">${all && !n ? (locked(id) ? T.lockDone : T.allDone) : s}</span>${lim ? `<span class="lim">${lim}</span>` : ''}</span><span class="n num">${n || ''}</span></button>`;
    };
    const day = daily(), left = day.ids.filter((id) => !day.done[id]).length, sn = Training.streak(db, Training.today()), any = Object.keys(db.puzzles).length;
    const dailyCard = !any ? '' : `<section class="daily"><div class="dh"><h2>${T.dTitle}</h2>${sn ? `<span class="streak">🔥 ${T.streak(sn)}</span>` : ''}</div>${day.ids.length ? dots(day) : ''}<p>${!day.ids.length ? T.dNone : !left ? T.dDone : T.dLead(left, day.ids.length)}</p>${left ? `<button class="btn main" data-mode="daily">${left < day.ids.length ? T.dGo : T.dStart}</button>` : ''}</section>`;
    return `<main class="home">
      <div><h1><bdi>${esc(prefs.user)}</bdi></h1><p class="lead">${T.leadUser}</p></div>${testNote()}${dailyCard}${scanHtml()}
        <div class="modes">${mode('mistake', 'blunder', 'blunder', T.modeMistake)}
        ${mode('brilliant', 'brilliant', 'brilliant', T.modeBrilliant)}
        ${Object.keys(db.fav).length ? mode('fav', 'best', 'best', T.modeFav) : ''}</div>
        ${prem ? '' : `<div class="plan"><p><b>${T.freePlan}</b> ${T.freeLine}</p>${nav('premium', T.premiumPlan)}</div>`}
        <div class="acts"><button class="btn" data-a="rescan" ${scan && !scan.over && !scan.err ? 'disabled' : ''}>${T.moreGames}</button>${any || Object.keys(db.done).length ? `<button class="btn" data-a="progress">${T.prT}</button>` : ''}</div>${foot()}</main>`;
  }

  // ---------- דרגה והגדרות מראה ----------
  const solvedN = () => Object.values(db.res).filter((r) => r.solved).length;
  function rankHtml() {
    const n = solvedN(), r = Looks.rank(n);
    return `<section class="rkcard">${Looks.rankSvg(r.i)}<div><p class="hintp">${T.rkNo(r.i + 1)}</p><h2>${T.ranks[r.i]}</h2><div class="track"><i style="transform:scaleX(${r.f})"></i></div><p class="hintp">${r.next ? T.rkNext(n, r.next) : T.rkTop(n)}</p></div></section>
      <section><h2>${T.titles}</h2><ul class="titles">${T.ranks.slice(0, r.i + 1).map((t, i) => `<li>${Looks.rankSvg(i)}<span>${t}</span></li>`).reverse().join('')}</ul></section>`;
  }
  function settingsHtml() {
    const cur = { board: Looks.pick(Looks.BOARDS, prefs.board), pieces: Looks.pieces, bg: Looks.pick(Looks.BGS, prefs.bg) }, P = Board.pieceSvg;
    const four = (a, set) => `<span class="sw" ${a}><i class="l">${P('K', set)}</i><i class="d">${P('n', set)}</i><i class="d">${P('P', set)}</i><i class="l">${P('q', set)}</i></span>`;
    const group = (k, title, ids, names, art) => `<section><h2>${title}</h2><div class="looks" role="group" aria-label="${title}">${ids.map((id, i) => `<button class="look" data-look="${k}" data-v="${id}" aria-pressed="${id === cur[k]}">${art(id)}<span>${names[i]}</span></button>`).join('')}</div></section>`;
    return `<h1>${T.set}</h1>${group('board', T.setBoard, Looks.BOARDS, T.boards, (id) => four(`data-board="${id}"`))}${group('pieces', T.setPieces, Looks.PIECES, T.pieceSets, (id) => four('', id))}${group('bg', T.setBg, Looks.BGS, T.bgs, (id) => `<span class="sw bgs" data-bg="${id}"><b></b><b></b></span>`)}
      <div class="acts"><button class="btn" data-a="home">${T.homeBtn}</button></div>`;
  }
  function setLook(k, v) {
    prefs[k] = v; savePrefs(); Looks.apply(prefs); render();
    const e = $(`[data-look="${k}"][data-v="${v}"]`); if (e) e.focus({ preventScroll: true }); // הציור מחדש מוחק את המיקוד של המקלדת
  }

  // ---------- חשבון ופרימיום ----------
  const legal = (k, list) => `<h1>${L()[k]}</h1><p class="hintp">${L().updated} <bdi>${dateOf(Date.parse(LEGAL.date) / 1000)}</bdi></p>${list.map(([h, p]) => `<section><h2>${h}</h2><p>${p}</p></section>`).join('')}<div class="acts"><button class="btn" data-a="home">${T.homeBtn}</button></div>`;
  let stars = 0; // הדירוג שנבחר בטופס חוות הדעת
  const pages = {
    progress: () => {
      const res = Object.values(db.res), solved = res.filter((r) => r.solved).length, first = res.filter((r) => r.firstTry).length;
      const played = Object.values(db.played).filter(paceOk).sort((a, b) => b.meta.end - a.meta.end), best = db.streak.best;
      return `<h1>${T.prT}</h1>${best > 1 ? `<p class="lead">${T.prBest(best)}</p>` : ''}${res.length || played.length ? '' : `<p class="hintp">${T.prNone}</p>`}${motifHtml()}
        ${res.length ? `<div class="stats num"><div><b>${solved}</b><span>${T.statSolved}</span></div><div><b>${Math.round(first / res.length * 100)}%</b><span>${T.statFirst}</span></div><div><b>${Object.keys(db.done).length}</b><span>${T.statGames}</span></div></div>` : ''}
        ${phasesHtml()}${played.length ? `<section><h2>${T.playedBr}</h2><ul class="plist">${played.slice(0, 8).map((p) => `<li><a href="${esc(p.meta.url)}" target="_blank" rel="noopener"><bdi class="mv">${esc(p.san)}<span class="mini brilliant">${ICON.brilliant}</span></bdi><span>${T.vs} <bdi>${esc(p.meta.opp)}</bdi></span><span class="d">${T.moveNo(p.move)}, ${dateOf(p.meta.end)}</span></a></li>`).join('')}</ul></section>` : ''}
        <div class="acts"><button class="btn" data-a="home">${T.homeBtn}</button></div>`;
    },
    // מפת חולשות: כל הטעויות שנאספו, גם אותה עמדה ממשחקים שונים, כי חזרה היא חלק מהחולשה
    weak: () => {
      const m = Themes.map(Object.values(db.puzzles).filter((p) => p.type === 'mistake' && paceOk(p))), a = Themes.main(m), pc = (n) => Math.round(n / m.n * 100);
      if (m.n < 5 || !a) return `<h1>${T.weak}</h1><p class="lead">${T.wkWait(m.n)}</p>${phasesHtml()}<div class="acts"><button class="btn" data-a="home">${T.homeBtn}</button></div>`;
      const row = (x) => `<div><span>${T.wk[x.k]}</span><span class="bar"><i style="width:${x.n / m.list[0].n * 100}%"></i></span><b class="num"><bdi>${pc(x.n)}%</bdi></b></div>`, rest = m.list.slice(5);
      return `<h1>${T.weak}</h1><section class="daily"><p class="mot">${T.wkLine(pc(a.n), T.wk[a.k])}</p><p>${Themes.BROAD.includes(a.k) ? T.wkBroad : T.wkSides(a.fell, a.missed)}</p></section>
        <section class="phases themes"><h2>${T.wkAll}</h2>${m.list.slice(0, 5).map(row).join('')}${rest.length ? `<details><summary>${T.wkMore(rest.length)}</summary>${rest.map(row).join('')}</details>` : ''}<p class="hintp">${T.wkNote(m.n)}</p></section>${phasesHtml()}
        <div class="acts"><button class="btn" data-a="home">${T.homeBtn}</button></div>`;
    },
    opening: openingHtml,
    more: () => { const q = pool('trial'), n = q.filter((p) => doneIn('trial', p)).length; return `<div class="fin"><h1>${T.moreT(n, q.length)}</h1>${trialDots(q)}</div>${joinHtml()}<div class="acts"><button class="btn" data-a="trial">${n < q.length ? T.moreBack : T.moAgain}</button><button class="btn" data-a="home">${T.homeBtn}</button></div>`; },
    settings: settingsHtml,
    done: () => {
      const day = daily(), n = day.ids.length, ok = day.ids.filter((id) => day.done[id] === 1).length, more = open('mistake'), gone = solvedPos(), back = Training.dueOn(db, Training.today() + 1, (p) => paceOk(p) && (!more || !gone.has(posKey(p)))), sn = Training.streak(db, Training.today());
      return `<div class="fin"><p class="big num">🔥 ${sn}</p><h1>${T.fT}</h1><p class="lead">${T.fStreak(sn)}</p>${dots(day)}<p>${T.fScore(ok, n)}</p>${back ? `<p class="hintp">${T.fBack(back)}</p>` : ''}</div>
      <div class="acts"><button class="btn main" data-a="home">${T.homeBtn}</button>${more ? `<button class="btn" data-mode="mistake">${T.fMore}</button>` : ''}</div>`;
    },
    privacy: () => legal('privacy', L().P),
    contact: () => `<h1>${L().contact}</h1><p class="lead">${T.cLead}</p><form novalidate><div><span class="lbl">${T.cStars}</span><div class="stars" role="group" aria-label="${T.cStars}">${[1, 2, 3, 4, 5].map((n) => `<button type="button" data-star="${n}" class="${n <= stars ? 'on' : ''}" aria-pressed="${n === stars}" aria-label="${T.starN(n)}">★</button>`).join('')}</div></div><div><label for="msg">${T.cMsg}</label><textarea class="field" id="msg" rows="6" maxlength="1990"></textarea></div>${field('cem', T.cMail, 'email', 'email')}${err()}<button class="btn main">${T.cSend}</button></form>`,
    terms: () => legal('terms', L().T),
    signup: () => `<h1>${T.signup}</h1>${testNote()}<form novalidate>${field('u', T.user, 'text', 'off', T.chessHint)}${field('em', T.email, 'email', 'email')}${field('pw', T.pass, 'password', 'new-password', T.passHint)}<label class="agree"><input type="checkbox" id="ok"><span>${L().agree(...['privacy', 'terms'].map((k) => `<a href="#${k}" target="_blank" rel="noopener">${L()[k]}</a>`))}</span></label>${err()}<button class="btn main">${T.signup}</button><p class="hintp">${T.stored}</p></form>${nav('signin', T.toSignin, 'link')}`,
    signin: () => `<h1>${T.signin}</h1>${testNote()}<form novalidate>${field('em', T.email, 'email', 'email')}${field('pw', T.pass, 'password', 'current-password')}${err()}<button class="btn main">${T.signin}</button></form>${nav('reset', T.forgot, 'link')}${nav('signup', T.toSignup, 'link')}`,
    reset: () => `<h1>${T.forgot}</h1><form novalidate>${field('em', T.email, 'email', 'email')}${err()}<button class="btn main">${T.sendReset}</button></form>${nav('signin', T.toSignin, 'link')}`,
    account: () => { const a = Account.me, prem = Account.premium(); return `<h1>${T.account}</h1><p class="lead"><bdi>${esc(a.email)}</bdi></p>${rankHtml()}
      ${Account.free ? '' : `<div class="plan"><p><b>${prem ? T.premiumPlan : T.freePlan}</b> ${prem ? T.until(dateOf(a.until / 1000)) : T.freeLine}</p>${prem ? '' : nav('premium', T.premiumPlan)}</div>`}
      <form novalidate>${field('u', T.user, 'text', 'off')}${err()}<button class="btn">${T.save}</button></form>
      <div><span class="lbl">${T.tcNote}</span>${tcChips()}<p class="hintp">${T.buNote}</p></div>${cloud.ok ? `<p class="hintp">✓ ${T.synced}</p>` : ''}
      <div class="acts"><button class="btn" data-a="signout">${T.signout}</button><button class="btn" data-a="del">${T.del}</button></div>`; },
    premium: () => {
      const prem = Account.premium(), url = Account.checkout(), today = limited && pool(limited).some((p) => Account.can(p.type, p.id));
      return `<h1>${limited ? T.limT : T.pTitle}</h1>${limited ? `<p class="lead">${T.limP(limited === 'brilliant')}</p>` : ''}
      <section class="offer">${limited ? `<h2>${T.pTitle}</h2>` : ''}<p class="price"><bdi>$4.90</bdi> <span>${T.perMonth}</span></p>
      <ul>${T.perks.map((x) => `<li>${x}</li>`).join('')}</ul>
      ${prem ? `<p>${T.have}</p>` : !Account.me ? nav('signup', T.landCta, 'btn main') : url ? `<a class="btn main" href="${esc(url)}" target="_blank" rel="noopener">${T.buy}</a>` : `<button class="btn main" disabled>${T.soon}</button><p class="hintp">${T.soonP}</p>`}</section>
      <div class="acts">${today ? `<button class="btn" data-a="again">${T.again}</button>` : ''}<button class="btn" data-a="home">${T.homeBtn}</button></div>`;
    },
  };

  // ---------- מסך החידה ----------
  let S = null, board = null;
  // חידה לדוגמה, בלי חשבון: מלכודת לגאל
  const SAMPLES = [{ id: 'sample', type: 'brilliant', kind: 'brilliant', fen: 'rn1qkbnr/ppp2p1p/3p2p1/4p3/2B1P1b1/2N2N2/PPPP1PPP/R1BQK2R w KQkq - 0 5', ply: 8, prevFen: null, prevUci: null, prev: null, played: { san: 'h3', uci: 'h2h3' }, best: 'f3e5', before: 219, after: 60, alt: 60, sac: { uci: 'f3e5', piece: 'q' },
    lines: [{ uci: 'f3e5', score: 219, pv: ['f3e5'] }, { uci: 'h2h3', score: 60, pv: ['h2h3'] }], accept: ['g4d1', 'c4f7', 'e8e7', 'c3d5'], meta: { color: 'w', myRating: 1200, oppRating: 1200, end: 0 } }];
  const guest = (p) => p.id === 'sample'; // לא מהמשחקים של השחקן: בלי מכסה ובלי שמירה
  const free1 = (p) => guest(p) || trying() || p.open || Account.can(p.type, p.id);
  function wall(mode) { go('premium'); limited = mode; render(); }
  // רושם את החידה במכסה היומית. false = אי אפשר לפתוח אותה עכשיו
  async function claim(p, mode) {
    if (guest(p) || p.open || trying()) return true;
    try { if (await Account.use(p.type, p.id)) return true; wall(mode); } catch (e) { goHome(); $app.querySelector('.home').insertAdjacentHTML('afterbegin', `<p class="err" role="alert">${T.err[e.code] || T.err.net}</p>`); }
    return false;
  }
  let opening = false;
  async function openMode(mode, id) {
    const q = pool(mode); if (!q.length || opening) return;
    if (!id && locked(mode)) return goHome();
    const first = id ? q.find((p) => p.id === id) : mode === 'daily' ? q.find(free1) : q.find((p) => free1(p) && !doneIn(mode, p)) || (Account.premium() || mode === 'sample' || open(mode) === 0 ? q.find(free1) : null);
    if (!first) return wall(mode === 'fav' || mode === 'daily' || mode === 'motif' ? q[0].type : mode);
    opening = true;
    const ok = await claim(first, first.type); opening = false;
    if (!ok) return;
    clearTimers(); markSession();
    view = 'play';
    S = { mode, seen: {}, p: null, redo: mode === 'opening' && !open(mode) };
    paintNav();
    $app.innerHTML = `<main class="play ${prefs.evalBar ? '' : 'noeval'}"><header class="top"><button class="icon back" data-a="home">←</button><div class="ctx" id="ctx"></div><button class="icon" id="pen" data-a="pen"><svg viewBox="0 0 24 24" width="22" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 19 19 5M9 5h10v10"/></svg></button><button class="icon" id="evb" data-a="evalbar"><svg viewBox="0 0 24 24" width="22" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="8" y="3" width="8" height="18" rx="2"/><path d="M8 12h8v7a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2z" fill="currentColor"/></svg></button><button class="icon" id="snd" data-a="sound"></button><button class="icon" id="fav" data-a="fav" ${mode === 'sample' || mode === 'opening' ? 'hidden' : ''}>☆</button></header>
      <div class="stage"><div class="boardwrap"><div class="eval" id="eval" role="img"><i></i><span class="num"></span></div><div id="board"></div></div><section class="panel" id="panel" aria-live="polite"></section></div></main>`;
    // בהסבר ובניתוח מותר להזיז את שני הצדדים; בחידה רק את הצד שלך
    board = new Board($('#board'), { onMove, canMove: (c) => S.p && (S.state === 'proof' || S.state === 'explore' || c === S.p.meta.color) });
    // נגיעה בלוח באמצע ההדגמה עוצרת אותה
    $('#board').addEventListener('pointerdown', () => { if (S && S.state === 'proof' && S.playing) { clearTimers(); S.playing = false; proofPanel(); lines(S.an, gameAt(S.at).fen()).catch(() => {}); } }, true);
    loadPuzzle(first);
  }
  async function nextPuzzle() {
    if (guest(S.p)) return go(Account.me ? 'home' : 'signup');
    if (S.mode === 'trial') { const n = nextTrial(); return n ? loadPuzzle(n) : db.trialEnd ? go('more') : findTrial(); }
    if (S.mode === 'daily' && Training.complete(db.day)) return go('done');
    if (opening) return;
    const [mode, rest] = upNext(), n = rest.find(free1);
    if (!n) return S.mode === 'opening' ? go('opening') : rest.length ? wall(rest[0].type) : goHome();
    clearTimers(); opening = true; const me = S;
    const ok = await claim(n, n.type); opening = false;
    if (ok && S === me) { S.mode = mode; paintNav(); loadPuzzle(n); }
  }
  // מה בא עכשיו: [מצב, חידות לפי הסדר]. קודם כל מה שלא נפתר, כולל מה שדילגו עליו, ורק כשאין כזה חוזרים לפתורות
  function upNext() {
    const m = S.mode, q = pool(m), fresh = q.filter((p) => !S.seen[p.id]), left = (k) => pool(k).filter((p) => !doneIn(k, p) && p.id !== S.p.id);
    if (m === 'opening') return [m, S.redo ? fresh : fresh.filter((p) => !doneIn(m, p))]; // redo = הכול כבר נלמד, ועוברים שוב על הכול
    if (m === 'daily' || m === 'fav') return [m, fresh.sort((a, b) => doneIn(m, a) - doneIn(m, b))];
    const now = fresh.filter((p) => !doneIn(m, p)); if (now.length) return [m, now];
    const skipped = left(m); if (skipped.length) { S.seen = {}; return [m, skipped]; }
    for (const k of ['mistake', 'brilliant']) { const l = k === m ? [] : left(k); if (l.length) return [k, l]; }
    return [m, doneIn(m, S.p) ? fresh : [S.p]];
  }
  function goHome() { go('home'); }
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
    clearTimers(); if (S.mode === 'trial') tried[p.id] = 1;
    Object.assign(S, { p, seen: { ...S.seen, [p.id]: 1 }, hints: 0, tries: 0, last: null, pev: {}, an: {}, x: null, solvedNow: false, playing: false, graded: false, again: !!db.srs[p.id] });
    paintCtx();
    solveState(true);
  }
  function paintCtx() {
    const p = S.p, m = p.meta, k = $('.back');
    k.textContent = T.dir === 'rtl' ? '→' : '←'; k.setAttribute('aria-label', T.back);
    $('#fav').setAttribute('aria-label', T.fav);
    paintSound(); paintPen(); paintBar();
    if (S.mode === 'sample') { $('#ctx').innerHTML = `<b>${T.sampleCtx}</b><span>${T.samplePlace}</span>`; return; }
    if (p.open) { $('#ctx').innerHTML = `<b>${p.name ? `<bdi>${esc(p.name)}</bdi>` : T.op}</b><span class="path"><bdi>${esc(Openings.text(p.path, 4)) || T.opStart}</bdi></span>`; return; }
    $('#ctx').innerHTML = `<b class="who">${T.vs} <bdi class="opp">${esc(m.opp)}</bdi> <bdi class="num rt">(${m.oppRating})</bdi> <i class="res-${m.result}">${T.res[m.result]}</i></b><span>${control(m)} · ${dateOf(m.end)}${rank(p) === 2 ? ` · <i class="okd">✓ ${T.solvedTag}</i>` : ` · ${T.moveNo(Math.floor(p.ply / 2) + 1)}`}${rank(p) !== 2 && p.clock ? ` · ${T.left(`<bdi>${esc(p.clock.replace(/^0:/, ''))}</bdi>`)}` : ''}</span>`;
    paintFav();
  }
  function paintSound() { const e = $('#snd'); if (e) { e.textContent = prefs.sound ? '🔊' : '🔇'; e.setAttribute('aria-label', prefs.sound ? T.soundOff : T.soundOn); } }
  function paintBar() { const e = $('#evb'), on = prefs.evalBar; $('.play').classList.toggle('noeval', !on); e.classList.toggle('off', !on); e.setAttribute('aria-pressed', on); e.title = on ? T.barOff : T.barOn; e.setAttribute('aria-label', e.title); }
  function paintPen() { const e = $('#pen'), on = board.drawMode; e.classList.toggle('on', on); e.setAttribute('aria-pressed', on); e.setAttribute('aria-label', T.draw); e.title = T.draw; }
  function togglePen() {
    board.drawMode = !board.drawMode; board.selected = -1; board.render(); paintPen();
    document.querySelectorAll('.tip').forEach((x) => x.remove());
    if (board.drawMode) $('#board').insertAdjacentHTML('afterend', `<div class="tip" role="status" dir="${T.dir}">${T.drawTip}</div>`);
  }
  const nextT = () => (S.mode === 'sample' ? T.sampleNext : (S.mode === 'daily' && Training.complete(db.day)) || (S.mode === 'trial' && db.trialEnd && !nextTrial()) ? T.finish : T.next);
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
      if (p.open) return [`<h2>${T.askT}</h2><p>${T.opAsk(bdi(p.played.san), p.n, p.of, col)}</p>`, b('reveal', T.bestBtn, 'main') + `<button class="btn" data-a="hint" ${S.hintShown === 2 ? 'disabled' : ''}>${S.hintShown ? T.hint2 : T.hint}</button>` + b('next', T.skip)];
      return [p.type === 'brilliant' ? `<h2>${mark('brilliant')}${T.askBrT}</h2><p>${T.askBr(col)}</p>` : `<h2>${T.askT}</h2><p>${S.again ? T.askAgain(col) : T.ask(p.kind === 'miss', col)}</p>`,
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
    if (guest(S.p)) return;
    if (S.p.open) { if (ok) { db.open.ok[S.p.id] = 1; save(); } S.graded = true; return; }
    const id = S.p.id, was = db.res[id];
    const r = db.res[id] = was || { grade, firstTry: ok && !S.hints, hints: S.hints, solved: false };
    if (ok && !r.solved) { r.solved = true; r.at = Date.now(); markSession().solved++; const n = solvedN(), up = Looks.rankOf(n); paintRank(); if (up > Looks.rankOf(n - 1)) setTimeout(rankUp, 700, up); } if (ok) paintCtx();
    if (!S.graded) { S.graded = true; if (Training.answer(db, id, ok && !S.hints, Training.today())) Stats.daily(); }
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
    const same = u === p.played.uci; if (p.open && same) r.grade = p.grade; // המהלך הקבוע שלו אף פעם לא פותר את החידה
    const strong = strongR(r), ok = p.type === 'brilliant' ? r.grade === 'brilliant' : strong;
    record(r.grade, ok); S.last = { u, san: done.san, r, ok }; S.solvedNow = S.solvedNow || ok;
    show(g, { badge: badge(done.to, r.grade) });
    setEval(r.score); ok ? Sound.good() : strong ? 0 : Sound.bad();
    const head = () => `<h2>${mark(r.grade)}${T.grades[r.grade][0]}</h2>`;
    if (p.type === 'brilliant') {
      panel(() => [`${head()}<p>${ok ? T.brOk(name, sacText(), ev(r.score)) : strong ? T.brStrong(name) : same ? T.brSame(name) : T.insteadOf(name, ev(r.score), ev(p.before))}</p>`,
        ok ? b('proof', T.proofBr, 'main auto') : b('retry', T.retry, 'main') + (strong ? '' : b('why', T.whyBtn)) + b('reveal', T.reveal)]);
      if (ok) auto(3200);
      return;
    }
    if (p.open) {
      panel(() => [`${head()}<p>${same ? T.opSame(name) : ok ? r.grade === 'best' ? T.bestP(name) : T.holdP(name, ev(r.score)) : T.insteadOf(name, ev(r.score), ev(p.before))}</p>`,
        ok ? b('good', T.opLine, 'main auto') : b('retry', T.retry, 'main') + b('good', T.bestBtn) + (same ? b('proof', T.whyBtn) : canWhy() ? b('why', T.whyBtn) : '')]);
      if (ok) auto(3000);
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
    const play = () => { if (S && S.run === run) document.querySelector('.rankup') ? afterUp = play : (S.p.open ? good : proof)(); };
    S.timer = setTimeout(play, ms);
  }
  const sacText = () => { const s = S.p.sac; return s ? T.sacOf(T.piece[s.piece][0]) : ''; };

  function reveal() {
    clearTimers();
    const p = S.p; record('blunder', false);
    if (p.open) return good();
    S.state = 'feedback'; board.interactive = false;
    const g = posGame(), m = g.move(mv(p.best)), gr = p.type === 'brilliant' ? 'brilliant' : 'best';
    show(g, { animate: true, badge: badge(m.to, gr) }); Sound.forMove(m, g); setEval(p.before);
    panel(() => [`<h2>${mark(gr)}${T.solution(bdi(m.san))}</h2><p>${p.type === 'brilliant' ? sacText() + ' ' : ''}${T.evalIs(ev(p.before))}</p>`,
      b('proof', p.type === 'brilliant' ? T.proofBr : T.proofGame, 'main') + b('next', nextT())]);
  }

  // ---------- הוכחה ----------
  const material = (g, c) => g.board.reduce((s, x) => s + (x ? (Chess.colorOf(x) === c ? 1 : -1) * Brilliant.VAL[x.toLowerCase()] : 0), 0);
  // בונה את רצף ההפרכה: המהלך המקורי ועוד 3–6 חצאי מהלכים, ועוצר היכן שהנזק נראה הכי ברור
  function buildLine(p) {
    const seq = p.good ? p.lines[0].pv : p.type === 'brilliant' ? [p.best, ...p.accept] : [p.played.uci, ...p.refute];
    const g = posGame(), me = p.meta.color, steps = [], base = material(g, me);
    for (const u of seq.slice(0, 7)) {
      const m = g.move(mv(u)); if (!m) break;
      // הערכה זהירה: מקזזים לקיחה מיידית שמחכה לצד השני, כדי לא להגזים בנזק (או ברווח)
      const pend = p.type === 'brilliant' ? (g.turn === me ? 0 : -Brilliant.bestGain(g)) : (g.turn === me ? Brilliant.bestGain(g) : 0);
      steps.push({ u, san: m.san, to: m.to, m, mat: material(g, me) + pend - base, over: g.isGameOver() });
      if (g.isGameOver()) break;
    }
    let end = steps.length;
    if (p.good) return steps;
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
    if (v.type === 'mistake' && !v.good && !v.mine && !v.grade) {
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
  const good = () => demo({ ...S.p, good: true }); // המהלך הנכון עם וריאנט לדוגמה (אימון פתיחה)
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
    if (n === 1) return (S.pev[1] = p.good || p.type === 'brilliant' ? p.before : p.after);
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
    const p = S.v, gr = p.good ? 'best' : p.type === 'brilliant' ? 'brilliant' : p.grade || 'blunder';
    S.at = n; S.best = false;
    const g = gameAt(n), s = S.steps[n - 1];
    show(g, { animate, badge: n === 1 ? badge(s.to, gr) : null });
    if (s && animate) Sound.forMove(s.m, g);
    proofPanel();
    let v; try { v = await evalAt(n); } catch (e) { return; }
    if (S && S.run === run && S.at === n) setEval(v);
  }
  function manual(d) {
    // בקצה השורה אין לאן לזוז, ולכן לא מציגים שוב את אותו מהלך
    const x = S.state === 'explore', at = x ? S.x.at : S.at, to = Math.max(0, Math.min(x ? S.x.moves.length : S.steps.length, at + d));
    if (to === at) return;
    if (x) return xShow(to, d > 0);
    clearTimers(); S.playing = false;
    stepTo(to, d > 0, S.run);
  }
  const stepRow = (at, end, mid) => `<div class="steps"><button class="btn" data-a="back" ${at ? '' : 'disabled'}>${T.stepBack}</button>${mid}<button class="btn" data-a="fwd" ${end ? 'disabled' : ''}>${T.stepFwd}</button></div>`;
  function proofPanel() {
    panel(() => {
      const p = S.v, br = p.type === 'brilliant', gr = p.good ? 'best' : br ? 'brilliant' : p.grade || 'blunder', end = S.at >= S.steps.length, done = end || !S.playing;
      const line = `<div class="line">${S.steps.map((s, i) => `<button data-step="${i + 1}" class="${i + 1 === S.at ? 'cur' : ''} ${i === 0 ? (br || p.good ? 'wow' : 'bad') : ''}">${esc(s.san)}${i === 0 ? `<span class="mini ${gr}">${ICON[gr]}</span>` : ''}</button>`).join('')}</div>`;
      const h = S.best ? `<h2>${T.rightMove(bdi(san(S.p.fen, S.p.best)))}</h2><p>${T.evalIs(ev(S.p.before))}</p>`
        : p.good ? `<h2>${T.rightMove(bdi(S.steps[0].san))}</h2><p>${T.opWhy(ev(p.before), bdi(p.played.san), ev(p.after))}</p>`
        : `<h2>${br ? T.ifTakes : p.mine ? T.whyT(bdi(p.played.san)) : `${mark(gr)}<span>${T.playedT(bdi(p.played.san))}</span>`}</h2><p>${done ? proofText(S.steps) : br ? T.runBr : p.mine ? T.runMine : T.runGame}</p>`;
      const acts = S.p.open ? b('next', nextT(), 'main') + (p.good ? b('proof', T.whyT(bdi(S.p.played.san))) : b('good', T.bestBtn)) + b('explore', T.analyze) + (S.solvedNow ? '' : b('retry', T.retry)) : p.mine ? b('retry', T.retry, 'main') + b('explore', T.analyze) + (S.p.type === 'mistake' ? b('proof', T.proofGame) : '') + b('reveal', T.reveal) + b('next', nextT())
        : b('next', nextT(), 'main') + b('explore', T.analyze) + (S.solvedNow ? '' : b('retry', T.retry)) + (canWhy() ? b('why', T.whyT(bdi(S.last.san))) : '') + (S.solvedNow || S.tries ? b('best', T.bestBtn) : '');
      return [`${h}${line}${done && !S.p.open ? `<p class="idea">${T.tryIdeas}</p>` : ''}`, acts, stepRow(S.at, end, b('replay', T.replay))];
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
      r: i ? null : v.good ? { grade: 'best', score: v.before, better: null } : { grade: br ? 'brilliant' : v.grade || 'blunder', score: br ? v.before : v.after, better: br ? null : san(S.p.fen, S.p.best) } })) };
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
      return [h + line, b('next', nextT(), 'main') + b('line', T.xLine) + (S.solvedNow ? '' : b('retry', T.retry)) + b('free', T.freeBtn),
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
    panel(() => [`<h2>${T.freeT}</h2><p>${t()}</p>`, b('next', nextT(), 'main') + `<button class="btn" data-a="undo" ${g.history.length <= base ? 'disabled' : ''}>${T.undo}</button>` + b('free', T.restart)]);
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
    if (view === 'account' && !Account.me) view = 'signin';
    if (view !== 'premium') limited = null;
    paintNav();
    let ticked = false;
    const keep = {}, focus = document.activeElement && document.activeElement.id;
    $app.querySelectorAll('input,textarea').forEach((i) => { if (i.type === 'checkbox') ticked = i.checked; else keep[i.id] = i.value; });
    const legend = $('.legend') && $('.legend').open;
    if (view === 'home') { $app.innerHTML = homeHtml(); if (legend) $('.legend').open = true; }
    else if (view === 'wait') $app.innerHTML = `<main class="wait"><h2>${trying() && pool('trial').length ? T.waitNext : T.waitTitle}</h2><div id="scan">${scanHtml()}</div></main>`;
    else $app.innerHTML = `<main class="home form ${isLegal(view) ? 'legal' : ''}">${pages[view]()}</main>`;
    if (view === 'account') $('#u').value = Account.me.chess;
    if (view === 'signup' && prefs.guest) $('#u').value = prefs.guest;
    for (const id in keep) { const e = document.getElementById(id); if (e && keep[id]) e.value = keep[id]; }
    if (ticked && $('#ok')) $('#ok').checked = true;
    if (focus && document.getElementById(focus)) document.getElementById(focus).focus();
  }
  // נכנסים לחשבון: טוענים את הנתונים של השחקן ומתחילים לנתח אם אין חידות
  function enterApp() {
    Analysis.stopScan(); scan = measuring = opRun = null;
    prefs.user = Account.me.chess;
    // מה שנעשה בניסיון בלי הרשמה עובר לחשבון, אם זה אותו שחקן ואין לו כבר נתונים כאן
    if (prefs.guest) try {
      const from = K + 'g:' + prefs.guest.toLowerCase(), to = K + dbKey(), old = localStorage.getItem(from);
      localStorage.removeItem(from);
      if (old && prefs.guest.toLowerCase() === prefs.user.toLowerCase() && !localStorage.getItem(to)) localStorage.setItem(to, old);
    } catch (e) { /* אין אחסון */ }
    prefs.guest = ''; savePrefs(); loadDb();
    const was = db.trial; if (was) { delete db.trial; delete db.trialEnd; save(); }
    if (!prefs.user) return go('account');
    cloud.run();
    if (Object.keys(db.puzzles).length) { goHome(); return was ? startScan() : checkNew(); } // אחרי ניסיון: ממשיכים לכל שאר המשחקים
    view = 'wait'; startScan();
  }
  function paintStars() { $app.querySelectorAll('[data-star]').forEach((x) => { x.className = +x.dataset.star <= stars ? 'on' : ''; x.setAttribute('aria-pressed', +x.dataset.star === stars); }); }
  async function submit(btn) {
    const val = (id) => $('#' + id).value.trim(), at = view;
    const ok = (t) => { const e = $('#ferr'); e.textContent = t; e.className = 'hintp'; };
    const say = (k, id) => { note = T.err[k]; $('#ferr').className = 'err'; $('#ferr').textContent = note; if (id) $('#' + id).focus(); };
    const u = $('#u') ? val('u').replace(/^@/, '').replace(/^.*chess\.com\/(member\/)?/i, '').replace(/\/.*$/, '') : null, em = $('#em') ? val('em').toLowerCase() : null, pw = $('#pw') ? $('#pw').value : null;
    if (at === 'contact') {
      const text = [stars ? '★'.repeat(stars) + '☆'.repeat(5 - stars) : '', val('msg')].filter(Boolean).join(' '), mail = val('cem');
      if (!text) return say('msg', 'msg');
      if (mail && !/^\S+@\S+\.\S+$/.test(mail)) return say('email', 'cem');
      btn.disabled = true; $('#ferr').textContent = T.working;
      try { await Account.contact(text, mail); stars = 0; if (view === at) { $('#msg').value = ''; paintStars(); ok(T.cSent); } } catch (e) { if (view === at) say('net'); }
      btn.disabled = false; return;
    }
    if (u !== null && !/^[\w-]{2,30}$/.test(u)) return say('name', 'u');
    if (em !== null && !/^\S+@\S+\.\S+$/.test(em)) return say('email', 'em');
    if (at === 'signup' && pw.length < 8) return say('pass', 'pw');
    if (at === 'signup' && !$('#ok').checked) return say('agree', 'ok');
    if (at === 'signin' && !pw) return say('login', 'pw');
    btn.disabled = true; $('#ferr').textContent = T.working;
    try {
      if (at === 'home') { const name = await ChessCom.player(u); if (view === at && !Account.me) startTrial(name); return; }
      if (at === 'signup') { await Account.signUp(em, pw, await ChessCom.player(u), I18N.lang); Stats.signup(); return enterApp(); }
      if (at === 'signin') { await Account.signIn(em, pw); return enterApp(); }
      if (at === 'reset') { await Account.reset(em); if (view === at) ok(T.resetSent); }
      if (at === 'account') { const old = Account.me.chess; await Account.setChess(await ChessCom.player(u)); if (old !== Account.me.chess) return enterApp(); if (view === at) ok(T.saved); }
    } catch (e) { if (view === at) say(T.err[e.code] ? e.code : 'net'); }
    btn.disabled = false;
  }
  // לפני יציאה מנסים לשמור מה שעוד לא נשמר, אבל לא מחכים יותר מ-3 שניות
  async function leave() { await Promise.race([cloud.run(), new Promise((r) => setTimeout(r, 3000))]); signOut(); }
  function signOut() { Analysis.stopScan(); scan = measuring = opRun = null; Account.signOut(); prefs.user = prefs.guest = ''; savePrefs(); loadDb(); goHome(); }
  async function delAccount() {
    const x = $('[data-a=del]');
    if (!x.dataset.sure) { x.dataset.sure = 1; x.textContent = T.delSure; x.classList.add('danger'); return; }
    x.disabled = true;
    const key = K + 'u:' + prefs.user.toLowerCase();
    try { await Account.remove(); localStorage.removeItem(key); signOut(); } catch (e) { x.disabled = false; $('#ferr').textContent = T.err[e.code] || T.err.net; }
  }
  const ACT = {
    home: () => (S && S.mode === 'opening' ? go('opening') : goHome()),
    opscan: () => { opRun = null; trainer(true); },
    evalbar: () => { prefs.evalBar = !prefs.evalBar; savePrefs(); paintBar(); }, next: nextPuzzle, hint, reveal, proof, good, why, free, undo: undoFree, best: showBest, explore, xbest: xBest, line: () => demo(S.v), lang: switchLang, stop: stopScan,
    retry: () => solveState(false), replay: () => playFrom(0), back: () => manual(-1), fwd: () => manual(1),
    fav: () => { const id = S.p.id; if (db.fav[id]) delete db.fav[id]; else db.fav[id] = 1; db.favT[id] = Date.now(); save(); paintFav(); },
    pen: togglePen, trial: openTrial, untry: leaveTrial,
    sound: () => { prefs.sound = !prefs.sound; savePrefs(); paintSound(); },
    signout: leave, del: delAccount, again: () => { const m = limited, p = pool(m).find(free1); if (p) openMode(m, p.id); },
    bullet: toggleBullet, progress: () => go('progress'),
    rescan: () => { view = 'home'; startScan(); },
  };
  document.addEventListener('click', (e) => {
    const t = e.target.closest('button'); if (!t || t.disabled) return;
    if (t.dataset.a) ACT[t.dataset.a]();
    else if (t.dataset.nav) navTo(t.dataset.nav);
    else if (t.dataset.star) { stars = stars === +t.dataset.star ? 0 : +t.dataset.star; paintStars(); }
    else if (t.dataset.look) setLook(t.dataset.look, t.dataset.v);
    else if (t.dataset.go) go(t.dataset.go);
    else if (t.dataset.focus) { focus = t.dataset.focus; openMode('motif'); }
    else if (t.dataset.om) openMode('opening', db.open.items[+t.dataset.om].id);
    else if (t.dataset.mode) openMode(t.dataset.mode);
    else if (t.dataset.step && S.state === 'explore') xShow(+t.dataset.step, false);
    else if (t.dataset.step) { clearTimers(); S.playing = false; stepTo(+t.dataset.step, false, S.run); }
    else if (t.dataset.tc) {
      const k = t.dataset.tc, on = prefs.classes.includes(k);
      if (on && prefs.classes.length === 1) return; // חייב להישאר קצב אחד
      prefs.classes = on ? prefs.classes.filter((x) => x !== k) : prefs.classes.concat(k);
      t.setAttribute('aria-pressed', !on); savePrefs();
    }
  });
  $app.addEventListener('submit', (e) => { e.preventDefault(); const x = e.target.querySelector('.btn'); if (!x.disabled) submit(x); });
  document.addEventListener('keydown', (e) => {
    if (!S || (S.state !== 'proof' && S.state !== 'explore')) return;
    if (e.key === 'ArrowRight') manual(1); else if (e.key === 'ArrowLeft') manual(-1);
  });

  if (Account.me && !prefs.user) view = 'account';
  // קישורים ישירים: ‎#privacy, ‎#terms, ‎#contact
  function fromHash() {
    const h = location.hash.slice(1);
    if (isLegal(h)) { go(h); return true; }
    if (isLegal(view)) goHome(); // כפתור "אחורה" של הדפדפן
    return false;
  }
  window.addEventListener('hashchange', fromHash);
  window.addEventListener('popstate', () => { if (!isLegal(location.hash.slice(1)) && view !== 'home') goHome(); });
  if (!fromHash()) render();
  // ברקע: מעדכנים מהשרת פרימיום, מכסה ושם משתמש
  function sync() {
    if (!Account.me) return;
    Account.refresh().then(() => { if (Account.me && Account.me.chess !== prefs.user) enterApp(); else { cloud.run(); if (view === 'home' || view === 'premium') render(); } }, (e) => { if (e.code === 'gone') { signOut(); go('signin'); note = T.err.gone; render(); } });
  }
  sync(); checkNew();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { sync(); if (view === 'home') render(); checkNew(); } else cloud.flush(); });
  window.App = { get S() { return S; }, get db() { return db; }, get scan() { return scan; }, openMode, buildLine };
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js');
})();
