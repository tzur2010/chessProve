// משיכת משחקים מה-API הציבורי של Chess.com (קריאה בלבד, בלי סיסמה)
(function (global) {
  'use strict';
  const BASE = 'https://api.chess.com/pub/player/';
  const DRAWS = ['agreed', 'repetition', 'stalemate', 'insufficient', '50move', 'timevsinsufficient'];

  const fail = (code) => Object.assign(new Error(code), { code }); // הנוסח עצמו ב-i18n.js
  // בקשה אחת בכל פעם, כמו ש-Chess.com מבקשת ממי שמשתמש ב-API שלה, גם כשסריקה ואימון פתיחה רצים יחד
  let line = Promise.resolve();
  function get(url) { const p = line.then(() => load(url)); line = p.catch(() => {}); return p; }
  async function load(url) {
    // Chess.com מחזיר לפעמים שגיאה רגעית; מנסים שוב אחרי המתנה קצרה
    let r = null;
    for (const wait of [0, 1000, 3000]) {
      if (wait) await new Promise((f) => setTimeout(f, wait));
      try { r = await fetch(url); if (r.ok || r.status === 404) break; } catch (e) { r = null; }
    }
    if (!r) { throw fail('offline'); }
    if (r.status === 404) throw fail('nouser');
    if (r.status === 429) throw fail('slow');
    if (!r.ok) throw fail('server');
    return r.json();
  }

  function parsePgn(pgn) {
    const fenTag = /\[FEN "([^"]+)"\]/.exec(pgn);
    const body = pgn.replace(/^\s*\[[^\n]*\]\s*$/gm, '');
    const clocks = [];
    const text = body.replace(/\{([^}]*)\}/g, (_, c) => { const k = /%clk ([\d:.]+)/.exec(c); if (k) clocks.push(k[1].replace(/\.\d+$/, '')); return ' '; });
    const sans = text.split(/\s+/).map((t) => t.replace(/^\d+\.+/, '')).filter((t) => t && !/^(1-0|0-1|1\/2-1\/2|\*|\$\d+)$/.test(t));
    const g = new global.Chess(fenTag ? fenTag[1] : undefined);
    const fens = [g.fen()], moves = [];
    for (const s of sans) {
      const m = g.move(s);
      if (!m) break;
      moves.push({ san: m.san, uci: global.Brilliant.uci(m) });
      fens.push(g.fen());
    }
    return { fens, moves, clocks };
  }

  function describe(raw, user) {
    const me = raw.white.username.toLowerCase() === user.toLowerCase() ? 'white' : 'black';
    const my = raw[me], op = raw[me === 'white' ? 'black' : 'white'];
    return {
      url: raw.url, color: me[0], opp: op.username, oppRating: op.rating, myRating: my.rating,
      tc: raw.time_class, control: raw.time_control, end: raw.end_time,
      result: my.result === 'win' ? 'win' : DRAWS.includes(my.result) ? 'draw' : 'loss',
    };
  }

  // מזרים משחקים מהחדש לישן: onGame נקרא לכל משחק מיד כשהחודש שלו נטען.
  // o: { classes:[...], from, to (שניות), limit, alive }
  async function games(user, o, onGame) {
    const { archives } = await get(BASE + encodeURIComponent(user.toLowerCase()) + '/games/archives');
    const out = [];
    for (const url of archives.slice().reverse()) {
      const [y, m] = url.split('/').slice(-2).map(Number);
      if (Date.UTC(y, m, 1) / 1000 < o.from) break;
      if (Date.UTC(y, m - 1, 1) / 1000 > o.to) continue;
      if (o.alive && !o.alive()) return out;
      const list = (await get(url)).games || [];
      for (const g of list.reverse()) {
        if (g.rules !== 'chess' || !g.pgn || !o.classes.includes(g.time_class)) continue;
        if (o.skip && o.skip(g.url)) continue;
        if (g.end_time < o.from || g.end_time > o.to) continue;
        out.push(g); if (onGame) onGame(g);
        if (out.length >= o.limit) return out;
      }
    }
    return out;
  }

  // בודק שהשחקן קיים ומחזיר את שמו המדויק
  const player = async (user) => { const p = await get(BASE + encodeURIComponent(user.toLowerCase())); return p.url ? p.url.split("/").pop() : user; };

  global.ChessCom = { player, games, parsePgn, describe };
})(window);
