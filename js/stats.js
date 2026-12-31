// ספירת כניסות אנונימית: חמישה מספרים לכל יום (UTC) ב-Firestore, בלי מזהה, בלי IP ובלי עוגיות.
// v = כניסות, u = מכשירים שונים באותו יום, s = הרשמות, r = מכשירים שכבר ביקרו ביום אחר, d = אימונים יומיים שהסתיימו. צפייה: README, "כמה נכנסו".
// לא נספרים: כל כתובת שאינה האתר עצמו, ומכשיר שנפתח בו פעם אחת הקישור עם ‎?nocount
(function (global) {
  'use strict';
  const C = global.CP_CONFIG, K = 'chessprove:';
  const get = (k) => { try { return localStorage.getItem(K + k); } catch (e) { return null; } };
  const put = (k, v) => { try { localStorage.setItem(K + k, v); } catch (e) { /* אין מקום */ } };
  if (new URLSearchParams(location.search).has('nocount')) put('nocount', '1');
  const on = C.projectId && !get('nocount') && C.hosts.includes(location.hostname);
  const day = () => new Date().toISOString().slice(0, 10).replace(/-/g, '');
  function add(n) {
    if (!on) return;
    const root = `projects/${C.projectId}/databases/(default)/documents`;
    const inc = (f) => ({ fieldPath: f, increment: { integerValue: n[f] ? 1 : 0 } });
    fetch(`https://firestore.googleapis.com/v1/${root}:commit`, { method: 'POST', keepalive: true, body: JSON.stringify({
      writes: [{ update: { name: `${root}/stats/${day()}`, fields: {} }, updateMask: { fieldPaths: [] }, updateTransforms: ['v', 'u', 's', 'r', 'd'].map(inc) }] }) }).catch(() => {});
  }
  const last = get('seen'), fresh = last !== day();
  if (fresh && on) put('seen', day());
  add({ v: 1, u: fresh, r: fresh && !!last });
  global.Stats = { signup: () => add({ s: 1 }), daily: () => add({ d: 1 }) };
})(window);
