// ההתקדמות של השחקן נשמרת גם בחשבון, כדי שתהיה זהה בכל מכשיר ובכל כתובת של האתר.
// נשמר: תוצאות של חידות, חזרות, רצף, האימון של היום, מועדפים ומהלכי פתיחה שנלמדו. החידות עצמן נבנות מחדש בכל מכשיר.
// pack ו-merge הם חישוב בלבד. המיזוג נותן אותה תוצאה בכל סדר, ולכן שני מכשירים תמיד מגיעים לאותו מצב
(function (global) {
  'use strict';
  const num = (x) => (Number.isFinite(+x) ? +x : 0), obj = (x) => (x && typeof x === 'object' && !Array.isArray(x) ? x : {}), list = (x) => (Array.isArray(x) ? x : []);
  const GRADES = ['brilliant', 'great', 'best', 'excellent', 'good', 'tricky', 'inaccuracy', 'mistake', 'miss', 'blunder'];
  const okId = (id) => /^[\w:-]{1,60}$/.test(id) && id !== '__proto__', okOpen = (id) => /^o:[\w/ :-]{10,120}$/.test(id);
  const sorted = (o, f) => { const r = {}; Object.keys(o).sort().forEach((k) => { r[k] = f(o[k], k); }); return r; };
  const MAX = 850000; // קצת פחות מהגבול שבחוקי השרת

  function init(db) { db.favT = db.favT || {}; db.opOk = Object.assign(db.opOk || {}, db.open && db.open.ok); if (db.open) db.open.ok = db.opOk; }
  // posOf(id) = העמדה של חידה שנפתרה, כדי שלא תחזור ממשחק אחר במכשיר שלא מכיר את המשחק הזה
  function pack(db, posOf) {
    const make = (pos) => JSON.stringify({
      r: sorted(db.res, (r, id) => [r.solved ? 1 : 0, r.firstTry ? 1 : 0, num(r.hints), r.grade || '', num(r.at), num(r.lt), (pos && r.solved && (r.k || posOf(id))) || '']),
      s: sorted(db.srs, (s) => [s.due, s.step, num(s.t)]), k: [db.streak.last, db.streak.n, db.streak.best], l: num(db.learned),
      d: db.day ? { d: db.day.d, ids: db.day.ids, done: sorted(db.day.done, num) } : null,
      f: sorted({ ...db.favT, ...db.fav }, (x, id) => (db.fav[id] ? 1 : -1) * Math.max(1, num(db.favT[id]))), o: Object.keys(db.opOk).sort(),
    });
    const s = make(true); return s.length <= MAX ? s : make(false);
  }
  const empty = (db) => !Object.keys(db.res).length && !Object.keys(db.fav).length && !Object.keys(db.opOk).length;

  // מוסיף ל-db את מה שנשמר בחשבון
  function merge(db, text) {
    let x; try { x = obj(JSON.parse(text)); } catch (e) { return; }
    for (const [id, v] of Object.entries(obj(x.r))) {
      if (!okId(id) || !Array.isArray(v)) continue;
      const b = { solved: !!v[0], firstTry: !!v[1], hints: num(v[2]), grade: GRADES.includes(v[3]) ? v[3] : '', at: num(v[4]), lt: num(v[5]), k: typeof v[6] === 'string' ? v[6].slice(0, 100) : '' }, a = db.res[id];
      const r = a || (db.res[id] = {});
      r.at = a && a.at && b.at ? Math.min(a.at, b.at) : (a && a.at) || b.at; r.lt = Math.max(num(r.lt), b.lt); r.k = r.k || b.k;
      r.solved = !!r.solved || b.solved; r.firstTry = a ? !!a.firstTry && b.firstTry : b.firstTry; r.hints = Math.max(num(r.hints), b.hints); r.grade = [r.grade, b.grade].filter(Boolean).sort()[0] || '';
      for (const k of ['at', 'lt', 'k']) if (!r[k]) delete r[k];
    }
    // חזרות: התשובה המאוחרת קובעת. מה שכבר נלמד לא חוזר
    for (const [id, v] of Object.entries(obj(x.s))) {
      if (!okId(id) || !Array.isArray(v)) continue;
      const b = { due: num(v[0]), step: num(v[1]), t: num(v[2]) }, a = db.srs[id], ta = a ? num(a.t) : -1;
      if (!a || b.t > ta || (b.t === ta && (b.step < a.step || (b.step === a.step && b.due > a.due)))) db.srs[id] = b;
    }
    for (const id in db.srs) { const r = db.res[id]; if (r && r.lt && num(db.srs[id].t) <= r.lt) delete db.srs[id]; }
    db.learned = Math.max(num(db.learned), num(x.l));
    const k = list(x.k).map(num), s = db.streak;
    if (k.length === 3) { const best = Math.max(s.best, k[2]); if (k[0] > s.last || (k[0] === s.last && k[1] > s.n)) { s.last = k[0]; s.n = k[1]; } s.best = best; }
    const d = obj(x.d);
    if (d.d && Array.isArray(d.ids)) {
      const b = { d: num(d.d), ids: d.ids.filter((id) => typeof id === 'string' && okId(id)).slice(0, 50), done: {} }, a = db.day, n = (q) => Object.keys(q.done).length;
      b.ids.forEach((id) => { const v = num(obj(d.done)[id]); if (v) b.done[id] = v === 1 ? 1 : 2; });
      if (!a || b.d > a.d) db.day = b;
      else if (b.d === a.d) {
        const w = n(b) > n(a) || (n(b) === n(a) && b.ids.join() < a.ids.join()) ? b : a, o = w === a ? b : a;
        w.ids.forEach((id) => { const v = Math.max(num(w.done[id]), num(o.done[id])); if (v) w.done[id] = v; });
        db.day = w;
      }
      const w = db.day; if (w.ids.length && w.ids.every((id) => w.done[id]) && s.last < w.d) { s.n = s.last === w.d - 1 ? s.n + 1 : 1; s.last = w.d; s.best = Math.max(s.best, s.n); } // חצי אימון בכל מכשיר
    }
    for (const [id, v] of Object.entries(obj(x.f))) {
      const t = Math.abs(num(v)); if (!okId(id) || !t) continue;
      const mine = Math.max(num(db.favT[id]), db.fav[id] ? 1 : 0); if (t < mine || (t === mine && (v < 0 || db.fav[id]))) continue;
      db.favT[id] = t; if (v > 0) db.fav[id] = 1; else delete db.fav[id];
    }
    list(x.o).forEach((id) => { if (typeof id === 'string' && okOpen(id)) db.opOk[id] = 1; });
  }

  // מנהל את השמירה. h: { db(), user(), posOf(id), save(), changed() }
  function start(h) {
    let timer = 0, busy = null, last = '', off = '', ok = false;
    const key = () => (global.Account.live && global.Account.me && h.user() ? global.Account.me.uid + '/' + h.user().toLowerCase() : '');
    async function once(k) {
      for (let i = 0; i < 4; i++) {
        const db = h.db(), same = () => key() === k && h.db() === db, r = await global.Account.progress.get();
        if (!same()) return;
        const mine = r && r.chess.toLowerCase() === h.user().toLowerCase(), was = pack(db, h.posOf);
        if (mine && r.data !== was) { merge(db, r.data); if (pack(db, h.posOf) !== was) { h.save(); h.changed(); } }
        const now = pack(db, h.posOf);
        if ((mine && r.data === now) || (!mine && empty(db))) { last = k + now; ok = true; return; }
        try { await global.Account.progress.put(h.user(), now, r && r.time); last = k + now; ok = true; return; } catch (e) { if (![400, 409, 412].includes(e.status)) throw e; } // מכשיר אחר שמר בינתיים: קוראים שוב וממזגים
      }
    }
    // מושך מהחשבון, ממזג, ושומר בחזרה אם יש מה
    function run() {
      const k = key(); clearTimeout(timer); timer = 0;
      if (!k || off === k) return Promise.resolve();
      if (busy) return busy.then(() => { touch(); });
      return (busy = once(k).catch((e) => { if (e.status === 403) { off = k; ok = false; } }).then(() => { busy = null; }));
    }
    const dirty = () => { const k = key(); return !!k && off !== k && last !== k + pack(h.db(), h.posOf); };
    // אחרי כל שמירה מקומית. מחכים קצת, כדי לשלוח פעם אחת
    function touch() { if (!timer && key()) timer = setTimeout(() => { timer = 0; if (dirty()) run(); }, 4000); }
    return { run, touch, flush: () => { if (dirty()) run(); }, get ok() { return ok && !!key(); } };
  }
  global.Sync = { init, pack, merge, empty, start };
})(window);
