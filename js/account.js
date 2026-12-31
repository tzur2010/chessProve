// חשבון, מכסה יומית ופרימיום. Firebase דרך REST, בלי ספריות. הסיסמה נשלחת ישר ל-Google ולא נשמרת כאן.
(function (global) {
  'use strict';
  const C = global.CP_CONFIG, KEY = 'chessprove:session', LIMIT = { mistake: 2, brilliant: 1 }, F = { mistake: 'm', brilliant: 'b' };
  const live = !!(C.apiKey && C.projectId);
  const test = !live && ['localhost', '127.0.0.1'].includes(location.hostname);
  const fail = (code) => Object.assign(new Error(code), { code });
  const day = () => new Date().toISOString().slice(0, 10).replace(/-/g, ''); // UTC, כמו בחוקי השרת
  let me = null; // { uid, email, chess, until, refresh, usage: { day, m, b } }
  try { me = JSON.parse(localStorage.getItem(KEY)); } catch (e) { /* אין חשבון שמור */ }
  if (me && !!me.test !== !live) me = null;
  let tok = null;
  const keep = () => { try { me ? localStorage.setItem(KEY, JSON.stringify(me)) : localStorage.removeItem(KEY); } catch (e) { /* אין מקום */ } };

  // ---------- Firebase ----------
  const CODES = { EMAIL_EXISTS: 'exists', INVALID_LOGIN_CREDENTIALS: 'login', EMAIL_NOT_FOUND: 'login', INVALID_PASSWORD: 'login', INVALID_EMAIL: 'email', MISSING_EMAIL: 'email', WEAK_PASSWORD: 'pass', TOO_MANY_ATTEMPTS_TRY_LATER: 'tries', USER_DISABLED: 'login', CREDENTIAL_TOO_OLD_LOGIN_AGAIN: 'relogin', TOKEN_EXPIRED: 'gone', USER_NOT_FOUND: 'gone', INVALID_REFRESH_TOKEN: 'gone' };
  async function call(url, o) {
    let r; try { r = await fetch(url, o); } catch (e) { throw fail('net'); }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(fail(CODES[String(j.error && j.error.message).split(/[ :]/)[0]] || 'net'), { status: r.status });
    return j;
  }
  const post = (body) => ({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const auth = (op, body) => call(`https://identitytoolkit.googleapis.com/v1/accounts:${op}?key=${C.apiKey}`, post(body));
  async function token() {
    if (tok && tok.exp > Date.now() + 60000) return tok.id;
    const j = await call(`https://securetoken.googleapis.com/v1/token?key=${C.apiKey}`, post({ grant_type: 'refresh_token', refresh_token: me.refresh }));
    tok = { id: j.id_token, exp: Date.now() + j.expires_in * 1000 }; if (me) me.refresh = j.refresh_token;
    return tok.id;
  }
  async function doc(path, method, fields) {
    const o = { method: method || 'GET', headers: { Authorization: 'Bearer ' + await token(), 'Content-Type': 'application/json' } };
    if (fields) o.body = JSON.stringify({ fields });
    try { return (await call(`https://firestore.googleapis.com/v1/projects/${C.projectId}/databases/(default)/documents/${path}`, o)).fields || {}; } catch (e) { if (e.status === 404) return null; throw e; }
  }
  // ההתקדמות (sync.js): מסמך אחד לחשבון. time = גרסת המסמך; שמירה נדחית אם מכשיר אחר שמר בינתיים
  const progress = {
    async get() {
      try {
        const j = await call(`https://firestore.googleapis.com/v1/projects/${C.projectId}/databases/(default)/documents/users/${me.uid}/progress/main`, { headers: { Authorization: 'Bearer ' + await token() } }), f = j.fields || {};
        return { chess: f.chess ? f.chess.stringValue : '', data: f.data ? f.data.stringValue : '', time: j.updateTime };
      } catch (e) { if (e.status === 404) return null; throw e; }
    },
    async put(chess, data, time) {
      const body = JSON.stringify({ fields: { chess: { stringValue: chess }, data: { stringValue: data } } });
      await call(`https://firestore.googleapis.com/v1/projects/${C.projectId}/databases/(default)/documents/users/${me.uid}/progress/main?${time ? 'currentDocument.updateTime=' + encodeURIComponent(time) : 'currentDocument.exists=false'}`,
        { method: 'PATCH', headers: { Authorization: 'Bearer ' + await token(), 'Content-Type': 'application/json' }, body, keepalive: body.length < 60000 }); // keepalive: גם אם העמוד נסגר עכשיו
    },
  };
  const arr = (a) => ({ arrayValue: { values: a.map((s) => ({ stringValue: s })) } });
  const unarr = (f) => ((f && f.arrayValue.values) || []).map((v) => v.stringValue);

  // ---------- מצב בדיקה מקומי (רק ב-localhost, הסיסמה לא נבדקת ולא נשמרת) ----------
  const TK = 'chessprove:test-accounts';
  const tAll = () => JSON.parse(localStorage.getItem(TK) || '{}');
  const tPut = () => { const a = tAll(); a[me.email] = { chess: me.chess, until: me.until, usage: me.usage }; localStorage.setItem(TK, JSON.stringify(a)); };

  // ---------- פעולות ----------
  async function refresh() { // מושך פרטים, פרימיום ומכסה מהשרת
    if (!me || !live) return;
    const m = me, d = day();
    const [u, p, g] = await Promise.all([doc('users/' + m.uid), doc('premium/' + m.uid), doc(`users/${m.uid}/usage/${d}`)]);
    if (me !== m) return;
    m.chess = u && u.chess ? u.chess.stringValue : '';
    m.until = p && p.until ? Date.parse(p.until.timestampValue) : 0;
    m.usage = { day: d, m: unarr(g && g.m), b: unarr(g && g.b) };
    keep();
    if (m.chess && !u.email) saveProfile(m.chess).catch(() => {}); // חשבון שנפתח לפני שהמייל נשמר כאן
    if (tidied !== m.uid + d) { tidied = m.uid + d; clearUsage(d).catch(() => {}); }
  }
  // מוחק את רשימות החידות שנפתחו, חוץ מהיום keepDay. כך נשמר בשרת רק מה שכתוב בעמוד הפרטיות
  let tidied = '';
  async function clearUsage(keepDay) {
    const uid = me.uid, base = `https://firestore.googleapis.com/v1/projects/${C.projectId}/databases/(default)/documents/users/${uid}/usage`;
    for (;;) {
      const l = await call(base + '?pageSize=100', { headers: { Authorization: 'Bearer ' + await token() } });
      const old = (l.documents || []).map((x) => x.name.split('/').pop()).filter((x) => x !== keepDay);
      if (!old.length) return;
      await Promise.all(old.map((x) => doc(`users/${uid}/usage/${x}`, 'DELETE')));
    }
  }
  function enter(j) { tok = { id: j.idToken, exp: Date.now() + j.expiresIn * 1000 }; me = { uid: j.localId, email: j.email, chess: '', until: 0, refresh: j.refreshToken, usage: null }; }
  // המייל נשמר ליד שם המשתמש כדי שיופיע באתר הניהול. השרת מקבל רק את המייל של החשבון עצמו
  const saveProfile = (name) => doc('users/' + me.uid, 'PATCH', { chess: { stringValue: name }, email: { stringValue: me.email } });
  async function setChess(name) {
    if (live) await saveProfile(name);
    me.chess = name; keep(); if (!live) tPut();
  }
  async function signUp(email, pass, chess, lang) {
    if (live) {
      enter(await auth('signUp', { email, password: pass, returnSecureToken: true })); keep();
      auth('sendOobCode', { requestType: 'VERIFY_EMAIL', idToken: tok.id, locale: lang }).catch(() => {});
    } else {
      if (!test) throw fail('closed');
      if (tAll()[email]) throw fail('exists');
      me = { uid: 'test', email, chess: '', until: 0, usage: null, test: true };
    }
    await setChess(chess);
  }
  async function signIn(email, pass) {
    if (live) { enter(await auth('signInWithPassword', { email, password: pass, returnSecureToken: true })); keep(); return refresh(); }
    if (!test) throw fail('closed');
    const a = tAll()[email]; if (!a) throw fail('login');
    me = { uid: 'test', email, test: true, ...a }; keep();
  }
  async function reset(email) {
    if (live) { try { await auth('sendOobCode', { requestType: 'PASSWORD_RESET', email, locale: global.I18N.lang }); } catch (e) { if (e.code !== 'login') throw e; } } else if (!test) throw fail('closed');
  }
  // הודעה מטופס יצירת הקשר. כולם יכולים רק לשלוח; קוראים בעמוד הניהול admin.html
  async function contact(text, email) {
    if (!live) return;
    const root = `projects/${C.projectId}/databases/(default)/documents`;
    await call(`https://firestore.googleapis.com/v1/${root}:commit`, post({ writes: [{ update: { name: `${root}/contact/${[...crypto.getRandomValues(new Uint8Array(16))].map((x) => x.toString(16).padStart(2, '0')).join('')}`, fields: { text: { stringValue: text }, email: { stringValue: email } } }, updateTransforms: [{ fieldPath: 'at', setToServerValue: 'REQUEST_TIME' }], currentDocument: { exists: false } }] }));
  }
  // ---------- ניהול (admin.html). השרת מרשה את זה רק לחשבון שרשום ב-firestore.rules ----------
  const admin = (() => {
    const base = 'https://firestore.googleapis.com/v1/';
    const ask = async (path, o) => {
      try { return await call(base + path, { ...o, headers: { Authorization: 'Bearer ' + await token() } }); } catch (e) { throw e.status === 403 ? fail('denied') : e; }
    };
    async function all(coll) {
      const out = []; let page = '';
      do {
        const j = await ask(`projects/${C.projectId}/databases/(default)/documents/${coll}?pageSize=300${page && '&pageToken=' + encodeURIComponent(page)}`);
        out.push(...(j.documents || [])); page = j.nextPageToken || '';
      } while (page);
      return out;
    }
    const n = (f) => +((f && f.integerValue) || 0);
    return {
      stats: async () => (await all('stats')).map((d) => ({ id: d.name.split('/').pop(), v: n(d.fields.v), u: n(d.fields.u), s: n(d.fields.s), r: n(d.fields.r), d: n(d.fields.d) })).sort((a, b) => (a.id < b.id ? 1 : -1)),
      users: async () => (await all('users')).map((d) => ({ chess: d.fields && d.fields.chess ? d.fields.chess.stringValue : '', email: d.fields && d.fields.email ? d.fields.email.stringValue : '', at: Date.parse(d.createTime) || 0 })).sort((a, b) => b.at - a.at),
      inbox: async () => (await all('contact')).map((d) => {
        const f = d.fields || {}, t = f.text ? f.text.stringValue : '', m = /^(★*)☆*(?: |$)/.exec(t), r = m && /^[★☆]{5}/.test(t);
        return { name: d.name, stars: r ? m[1].length : 0, text: r ? t.slice(5).trim() : t, email: f.email ? f.email.stringValue : '', at: f.at ? Date.parse(f.at.timestampValue) : 0 };
      }).sort((a, b) => b.at - a.at),
      remove: (name) => ask(name, { method: 'DELETE' }),
    };
  })();
  function signOut() { me = tok = null; keep(); }
  async function remove() {
    if (live) {
      const id = await token();
      const old = me.chess, u = usage();
      await doc('users/' + me.uid, 'DELETE');
      // חוקי השרת מרשים למחוק את המכסה של היום רק אחרי שהפרופיל נמחק. אם המחיקה נכשלה, מחזירים הכול
      try { await doc(`users/${me.uid}/progress/main`, 'DELETE').catch((e) => { if (e.status !== 403) throw e; }); await clearUsage(); await auth('delete', { idToken: id }); } catch (e) {
        if (old) await setChess(old).catch(() => {});
        if (u.m.length + u.b.length) await doc(`users/${me.uid}/usage/${u.day}`, 'PATCH', { m: arr(u.m), b: arr(u.b) }).catch(() => {});
        throw e;
      }
    } else { const a = tAll(); delete a[me.email]; localStorage.setItem(TK, JSON.stringify(a)); }
    signOut();
  }

  // ---------- מכסה יומית ----------
  const free = !!C.free; // הכול פתוח: אין מכסה ולא נרשם אילו חידות נפתחו
  const premium = () => !!me && (free || me.until > Date.now());
  const usage = () => (me && me.usage && me.usage.day === day() ? me.usage : { day: day(), m: [], b: [] });
  const left = (type) => (premium() ? Infinity : Math.max(0, LIMIT[type] - usage()[F[type]].length));
  const can = (type, id) => usage()[F[type]].includes(id) || left(type) > 0;
  // רושם חידה במכסה. מחזיר false אם המכסה נגמרה
  async function use(type, id) {
    if (premium()) return true;
    for (let i = 0; ; i++) {
      const u = usage(), k = F[type];
      if (u[k].includes(id)) return true;
      if (!left(type)) return false;
      const n = { ...u, [k]: u[k].concat(id) };
      try {
        if (live) await doc(`users/${me.uid}/usage/${n.day}`, 'PATCH', { m: arr(n.m), b: arr(n.b) });
        me.usage = n; keep(); if (!live) tPut();
        return true;
      } catch (e) { if (i || e.status !== 403) throw e; await refresh(); } // נפתחו חידות במכשיר אחר
    }
  }
  const checkout = () => { if (!C.checkoutUrl || !me) return ''; const u = new URL(C.checkoutUrl); u.searchParams.set('client_reference_id', me.uid); return u.href; };

  global.Account = { get me() { return me; }, live, test, free, LIMIT, signUp, signIn, reset, signOut, remove, contact, admin, progress, setChess, refresh, premium, left, can, use, checkout };
})(window);
