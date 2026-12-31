// אימון יומי, רצף ימים וחזרה על טעויות. חישוב בלבד, בלי מסך; הנתונים נשמרים בתוך db שב-app.js.
// db.day = { d, ids, done: { id: 1 נכון מיד | 2 לא } } , db.streak = { last, n, best }
// db.srs[id] = { due, step, t: יום התשובה האחרונה }: חידה שלא נפתרה מיד חוזרת אחרי יום, ואז אחרי 3 ו-7 ימים. שלוש הצלחות = נלמדה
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
    day.ids = day.ids.filter((id) => db.puzzles[id] || day.done[id]); // חידה שנפתרה היום במכשיר אחר לא תמיד קיימת כאן
    if (complete(day)) return day;
    // הסדר: קודם חידות חדשות, אחר כך כאלה שעוד לא נפתרו, ורק כשהכול נפתר חוזרות חידות פתורות
    const solved = o.solved || ((p) => !!(db.res[p.id] && db.res[p.id].solved)), all = o.mistakes.concat(o.brilliants).every(solved);
    const due = (p) => db.srs[p.id] && db.srs[p.id].due <= d && (all || !solved(p)), fresh = (p) => !db.srs[p.id] && !solved(p), rank = (p) => (solved(p) ? 2 : fresh(p) ? 0 : 1);
    const ready = (list) => list.filter(fresh).concat(list.filter(due).sort((a, b) => db.srs[a.id].due - db.srs[b.id].due)).filter((p) => !day.ids.includes(p.id));
    const has = (list, b) => list.filter((p) => day.ids.includes(p.id)).length + day.ids.filter((id) => !db.puzzles[id] && id.endsWith('b') === b).length;
    const A = ready(o.mistakes), B = ready(o.brilliants), size = o.m + o.b;
    // אותה עמדה יכולה להיות גם טעות וגם בריליאנט; ביום אחד מספיקה פעם אחת
    const add = (list, n) => { while (n > 0 && list.length) { const p = list.shift(); if (p.fen && day.ids.some((id) => db.puzzles[id] && db.puzzles[id].fen === p.fen)) continue; day.ids.push(p.id); n--; } };
    // אימון שכבר נקבע להיום: מחליפים חידה שעוד לא עשו בחידה שקודמת לה בסדר, למשל כשנמצאו חדשות אחרי שהיום התחיל
    if (!all) for (const id of day.ids.filter((x) => !day.done[x] && rank(db.puzzles[x])).sort((a, b) => rank(db.puzzles[b]) - rank(db.puzzles[a]))) {
      const r = rank(db.puzzles[id]), list = [db.puzzles[id].type === 'brilliant' ? B : A, r === 2 ? A : []].find((l) => l.length && rank(l[0]) < r), n = day.ids.length;
      if (!list) continue;
      add(list, 1);
      if (day.ids.length > n) { const x = day.ids.pop(); if (rank(db.puzzles[x]) < r) day.ids[day.ids.indexOf(id)] = x; }
    }
    add(A, o.m - has(o.mistakes, false)); add(B, o.b - has(o.brilliants, true));
    if (o.fill) { add(A, size - day.ids.length); add(B, size - day.ids.length); }
    return day;
  }
  const complete = (day) => !!day && day.ids.length > 0 && day.ids.every((id) => day.done[id]);
  const streak = (db, d) => (db.streak.last >= d - 1 ? db.streak.n : 0);

  // התשובה הראשונה לחידה. clean = נכון, בניסיון הראשון ובלי רמז. מחזיר true אם האימון היומי הסתיים עכשיו
  function answer(db, id, clean, d) {
    const s = db.srs[id];
    if (!clean) db.srs[id] = { due: d + GAPS[0], step: 0, t: d };
    else if (s && s.due <= d) {
      if (s.step + 1 >= GAPS.length) { delete db.srs[id]; db.learned++; if (db.res[id]) db.res[id].lt = d; } else db.srs[id] = { due: d + GAPS[s.step + 1], step: s.step + 1, t: d };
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

  // דיוק לפי שלב: פתיחה = 10 המהלכים הראשונים, סיום = עד 6 כלים כבדים וקלים על הלוח
  const phase = (fen, ply) => ((fen.split(' ')[0].match(/[nbrq]/gi) || []).length <= 6 ? 2 : ply < 20 ? 0 : 1);
  // דיוק של מהלך אחד, 0 עד 100, לפי הירידה בסיכויי הניצחון (הנוסחה הפתוחה של Lichess). before/after מנקודת המבט של השחקן
  const chance = (cp) => 100 / (1 + Math.exp(-0.00368208 * Math.max(-1000, Math.min(1000, cp))));
  const accuracy = (before, after) => Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * Math.max(0, chance(before) - chance(after))) - 2.1669));
  // סיכום משחק נשמר ב-db.done[url]: [קצב, סכום פתיחה, מהלכים, סכום אמצע, מהלכים, סכום סיום, מהלכים]. במשחק ישן יש שם רק 1
  // SCALE מקרב את המספר לדיוק של Chess.com: נמדד על 60 משחקים של 10 שחקנים, הפרש ממוצע של כ-4 נקודות למשחק
  const SCALE = 2.13;
  function average(games) {
    const r = { games: 0, ph: [0, 1, 2].map(() => ({ sum: 0, n: 0 })) };
    for (const g of games) if (Array.isArray(g)) { r.games++; r.ph.forEach((p, i) => { p.sum += g[1 + i * 2]; p.n += g[2 + i * 2]; }); }
    r.ph = r.ph.map((p) => (p.n >= 10 ? Math.max(0, 100 - SCALE * (100 - p.sum / p.n)) : null)); // פחות מ-10 מהלכים זה לא ממוצע
    return r;
  }
  global.Training = { today, init, plan, complete, streak, answer, dueOn, phase, accuracy, average };
})(window);
