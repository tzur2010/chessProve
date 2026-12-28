// אימון יומי, רצף ימים וחזרה על טעויות. חישוב בלבד, בלי מסך; הנתונים נשמרים בתוך db שב-app.js.
// db.day = { d, ids, done: { id: 1 נכון מיד | 2 לא } } , db.streak = { last, n, best }
// db.srs[id] = { due, step }: חידה שלא נפתרה מיד חוזרת אחרי יום, ואז אחרי 3 ו-7 ימים. שלוש הצלחות = נלמדה
(function (global) {
  'use strict';
  const GAPS = [1, 3, 7];
  // מספר היום לפי השעון של השחקן, כדי שיום חדש יתחיל אצלו בחצות
  const today = (t) => { const x = new Date(t === undefined ? Date.now() : t); return Math.round(Date.UTC(x.getFullYear(), x.getMonth(), x.getDate()) / 864e5); };

  // משלים שדות חסרים. מי שכבר השתמש באתר מקבל בחזרה טעויות שלא פתר בניסיון הראשון, מפוזרות על כמה ימים
  function init(db, d) {
    if (!db.srs) {
      db.srs = {};
      Object.keys(db.res).filter((id) => db.puzzles[id] && !db.res[id].firstTry).forEach((id, i) => { db.srs[id] = { due: d + Math.floor(i / 2), step: 0 }; });
    }
    if (!db.streak) db.streak = { last: 0, n: 0, best: 0 };
    db.learned = db.learned || 0;
  }

  // o: { mistakes, brilliants: חידות מסודרות לפי עדיפות, m, b: כמה מכל סוג, fill: להשלים מהסוג השני, solved: האם העמדה כבר נפתרה }
  function plan(db, o, d) {
    if (!db.day || db.day.d !== d) db.day = { d, ids: [], done: {} };
    const day = db.day;
    day.ids = day.ids.filter((id) => db.puzzles[id]);
    if (complete(day)) return day;
    // חידה שכבר נפתרה חוזרת לחזרה רק אחרי שכל הטעויות נפתרו
    const solved = o.solved || ((p) => !!(db.res[p.id] && db.res[p.id].solved)), all = o.mistakes.every(solved);
    const due = (p) => db.srs[p.id] && db.srs[p.id].due <= d && (all || !solved(p)), fresh = (p) => !db.srs[p.id] && !solved(p);
    const ready = (list) => list.filter(due).sort((a, b) => db.srs[a.id].due - db.srs[b.id].due).concat(list.filter(fresh)).filter((p) => !day.ids.includes(p.id));
    const has = (list) => list.filter((p) => day.ids.includes(p.id)).length;
    const A = ready(o.mistakes), B = ready(o.brilliants), size = o.m + o.b;
    // אותה עמדה יכולה להיות גם טעות וגם בריליאנט; ביום אחד מספיקה פעם אחת
    const add = (list, n) => { while (n > 0 && list.length) { const p = list.shift(); if (p.fen && day.ids.some((id) => db.puzzles[id].fen === p.fen)) continue; day.ids.push(p.id); n--; } };
    // אימון שכבר נקבע להיום: מחליפים בו חידה פתורה כשיש לא פתורה במקומה
    if (!all) for (const id of day.ids.filter((x) => !day.done[x] && solved(db.puzzles[x]))) {
      const n = day.ids.length; add(db.puzzles[id].type === 'brilliant' && B.length ? B : A, 1);
      if (day.ids.length > n) day.ids[day.ids.indexOf(id)] = day.ids.pop();
    }
    add(A, o.m - has(o.mistakes)); add(B, o.b - has(o.brilliants));
    if (o.fill) { add(A, size - day.ids.length); add(B, size - day.ids.length); }
    return day;
  }
  const complete = (day) => !!day && day.ids.length > 0 && day.ids.every((id) => day.done[id]);
  const streak = (db, d) => (db.streak.last >= d - 1 ? db.streak.n : 0);

  // התשובה הראשונה לחידה. clean = נכון, בניסיון הראשון ובלי רמז. מחזיר true אם האימון היומי הסתיים עכשיו
  function answer(db, id, clean, d) {
    const s = db.srs[id];
    if (!clean) db.srs[id] = { due: d + GAPS[0], step: 0 };
    else if (s && s.due <= d) {
      if (s.step + 1 >= GAPS.length) { delete db.srs[id]; db.learned++; } else db.srs[id] = { due: d + GAPS[s.step + 1], step: s.step + 1 };
    }
    const day = db.day;
    if (!day || day.d !== d || !day.ids.includes(id) || day.done[id]) return false;
    day.done[id] = clean ? 1 : 2;
    if (!complete(day)) return false;
    const k = db.streak;
    if (k.last !== d) { k.n = k.last === d - 1 ? k.n + 1 : 1; k.last = d; k.best = Math.max(k.best, k.n); }
    return true;
  }
  const dueOn = (db, d, ok) => Object.keys(db.srs).filter((id) => db.puzzles[id] && (!ok || ok(db.puzzles[id])) && db.srs[id].due <= d).length;

  // באיזה שלב של המשחק הטעויות: פתיחה = 10 המהלכים הראשונים, סיום = עד 6 כלים כבדים וקלים על הלוח
  function phases(list) {
    const r = { open: 0, mid: 0, end: 0, low: 0, n: list.length };
    for (const p of list) {
      const pieces = (p.fen.split(' ')[0].match(/[nbrq]/gi) || []).length;
      r[pieces <= 6 ? 'end' : p.ply < 20 ? 'open' : 'mid']++;
      if (p.clock) { const s = p.clock.split(':').reduce((a, x) => a * 60 + +x, 0); if (s < 60) r.low++; }
    }
    return r;
  }
  global.Training = { today, init, plan, complete, streak, answer, dueOn, phases };
})(window);
