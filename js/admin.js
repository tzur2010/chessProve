// עמוד הניהול: מספרי כניסות וחוות דעת. ההגנה היא בחוקי השרת (firestore.rules, admin), לא כאן
(function () {
  'use strict';
  const el = document.getElementById('admin'), $ = (s) => el.querySelector(s), SEEN = 'chessprove:admin-seen';
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const ERR = { login: 'המייל או הסיסמה לא נכונים.', email: 'המייל לא תקין.', net: 'אין חיבור לשרת. נסה שוב.', tries: 'יותר מדי ניסיונות. נסה שוב בעוד כמה דקות.', denied: 'לחשבון הזה אין גישה לעמוד הניהול.', gone: 'צריך להתחבר מחדש.' };
  const get = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } }, put = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* אין מקום */ } };
  let data = null, seen = +get(SEEN) || 0, busy = false;

  function login(msg) {
    data = null;
    el.innerHTML = `<div><h1>אתר הניהול</h1><p class="lead">כאן רואים את הכניסות ואת חוות הדעת של chessProve. היכנס עם החשבון שלך באתר.</p></div><form novalidate>
      <div><label for="em">מייל</label><input class="field" id="em" type="email" dir="ltr" autocomplete="email" autocapitalize="off"></div>
      <div><label for="pw">סיסמה</label><input class="field" id="pw" type="password" dir="ltr" autocomplete="current-password"></div>
      <p class="err" role="alert">${msg || ''}</p><button class="btn main">היכנס</button></form>`;
  }

  const day = (d) => `${+d.slice(6)}.${+d.slice(4, 6)}`;
  function paint(note) {
    const { days, inbox, users } = data, today = new Date().toISOString().slice(0, 10).replace(/-/g, ''), t = days.find((d) => d.id === today) || { v: 0, u: 0, s: 0, r: 0, d: 0 };
    const sum = (k) => days.reduce((a, d) => a + d[k], 0), rated = inbox.filter((m) => m.stars), avg = rated.length ? (rated.reduce((a, m) => a + m.stars, 0) / rated.length).toFixed(1) : '';
    const fresh = inbox.filter((m) => m.at > seen).length;
    const when = (t) => (t ? new Date(t).toLocaleString('he-IL', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '');
    const box = (x) => `<div class="stats num"><div><b>${x.v}</b><span>כניסות</span></div><div><b>${x.u}</b><span>מכשירים</span></div><div><b>${x.s}</b><span>הרשמות</span></div><div><b>${x.r}</b><span>חזרו</span></div><div><b>${x.d}</b><span>אימונים</span></div></div>`;
    el.innerHTML = `<div class="plan"><h1>אתר הניהול</h1><button class="btn" data-a="load">רענן</button></div><p class="err" role="alert">${note || ''}</p>
      <section><h2>היום</h2>${box(t)}</section>
      ${days.length > 1 ? `<section><h2>מההתחלה</h2>${box({ v: sum('v'), u: sum('u'), s: sum('s'), r: sum('r'), d: sum('d') })}
        <table class="days num"><tr><th>יום</th><th>כניסות</th><th>מכשירים</th><th>הרשמות</th><th>חזרו</th><th>אימונים</th></tr>${days.slice(0, 14).map((d) => `<tr><td>${day(d.id)}</td><td>${d.v}</td><td>${d.u}</td><td>${d.s}</td><td>${d.r}</td><td>${d.d}</td></tr>`).join('')}</table></section>` : ''}
      <p class="foot"><b>חזרו</b>: מכשירים שכבר ביקרו באתר ביום אחר. <b>אימונים</b>: כמה אימונים יומיים הסתיימו.</p><p class="foot">יום חדש מתחיל ב-02:00 בלילה (ב-03:00 בשעון קיץ).</p>
      <section><h2>חוות דעת (${inbox.length})${fresh ? ` <span class="new">${fresh} חדשות</span>` : ''}</h2>${avg ? `<p class="lead">ממוצע: <b class="st">${avg} ★</b> מתוך ${rated.length} דירוגים</p>` : ''}
      ${inbox.length ? `<ul class="inbox">${inbox.map((m, i) => `<li><p class="meta">${m.stars ? `<span class="st" aria-label="${m.stars} מתוך 5">${'★'.repeat(m.stars)}<i>${'★'.repeat(5 - m.stars)}</i></span>` : '<span>בלי דירוג</span>'}<span>${when(m.at)}</span>${m.at > seen ? '<span class="new">חדש</span>' : ''}</p>
        ${m.text ? `<p class="text" dir="auto">${esc(m.text)}</p>` : ''}<p class="meta">${m.email ? `<bdi>${esc(m.email)}</bdi>` : '<span>לא השאירו מייל</span>'}<button class="link" data-del="${i}">מחק</button></p></li>`).join('')}</ul>` : '<p class="lead">עוד אין חוות דעת.</p>'}</section>
      <section><h2>מי נרשם (${users.length})</h2>${users.length ? `<ul class="plist">${users.map((u) => `<li><a ${u.chess ? `href="https://www.chess.com/member/${encodeURIComponent(u.chess)}" target="_blank" rel="noopener noreferrer"` : ''}><bdi class="who1">${esc(u.chess || 'בלי שם')}</bdi><span class="d">${when(u.at)}</span>${u.at > seen ? '<span class="new">חדש</span>' : ''}</a><p class="mail">${u.email ? `<bdi>${esc(u.email)}</bdi>` : 'המייל יופיע אחרי הכניסה הבאה שלו לאתר'}</p></li>`).join('')}</ul><p class="foot">שמות המשתמש ב-Chess.com. מי שמחק את החשבון לא מופיע כאן. המיילים הם פרטים אישיים: להשתמש בהם רק בשביל האתר ולא להעביר הלאה.</p>` : '<p class="lead">עוד אף אחד לא נרשם.</p>'}</section>
      <div class="acts"><a class="btn" href="./">לאתר הרגיל</a><button class="btn" data-a="out">התנתק</button></div>`;
  }

  async function load() {
    if (busy) return; busy = true;
    const b = $('[data-a=load]'); if (b) b.disabled = true;
    try {
      const [days, inbox, users] = await Promise.all([Account.admin.stats(), Account.admin.inbox(), Account.admin.users()]);
      data = { days, inbox, users };
      put('chessprove:nocount', '1'); // המכשיר של המנהל לא נספר בכניסות
      paint();
      put(SEEN, Math.max(seen, ...inbox.concat(users).map((m) => m.at)));
    } catch (e) {
      if (e.code === 'net' && data) paint(ERR.net);
      else if (e.code === 'net') el.innerHTML = `<h1>אתר הניהול</h1><p class="err" role="alert">${ERR.net}</p><button class="btn" data-a="load">נסה שוב</button>`;
      else login(ERR[e.code] || ERR.net);
    }
    busy = false;
  }

  el.addEventListener('submit', async (e) => {
    e.preventDefault();
    const b = $('form .btn'), em = $('#em').value.trim().toLowerCase(), pw = $('#pw').value; if (b.disabled) return;
    if (!em || !pw) { $('.err').textContent = 'צריך למלא מייל וסיסמה.'; return; }
    b.disabled = true; $('.err').textContent = '';
    try { await Account.signIn(em, pw); await load(); } catch (x) { b.disabled = false; $('.err').textContent = ERR[x.code] || ERR.net; }
  });
  el.addEventListener('click', async (e) => {
    const t = e.target.closest('button'); if (!t || t.disabled) return;
    if (t.dataset.a === 'load') load();
    else if (t.dataset.a === 'out') { Account.signOut(); login(); }
    else if (t.dataset.del) {
      if (!t.dataset.sure) { t.dataset.sure = 1; t.textContent = 'למחוק לתמיד?'; t.classList.add('danger'); return; }
      const m = data.inbox[+t.dataset.del]; t.disabled = true;
      try { await Account.admin.remove(m.name); data.inbox = data.inbox.filter((x) => x !== m); paint(); } catch (x) { paint('המחיקה לא הצליחה. נסה שוב.'); }
    }
  });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && data) { seen = +get(SEEN) || seen; load(); } });
  if (Account.me) { el.innerHTML = '<h1>אתר הניהול</h1><p class="lead">טוען…</p>'; load(); } else login();
})();
