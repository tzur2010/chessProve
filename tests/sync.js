// בדיקות לשמירת ההתקדמות. SYNC() = המיזוג עצמו. await DEVICES() = שני מכשירים מדומים מול שרת מדומה, בלי רשת
window.SYNC = () => {
  const out = [], T = (n, ok) => out.push((ok ? 'PASS ' : 'FAIL ') + n), Y = window.Sync, t = window.Training;
  let seed = 7; const R = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor(seed / 65536) % n; };
  const fresh = () => { const db = { puzzles: {}, done: {}, res: {}, fav: {} }; t.init(db, 100); Y.init(db); return db; }, pk = (db) => Y.pack(db, () => ''), cp = (x) => { const c = JSON.parse(JSON.stringify(x)); Y.init(c); return c; };
  const rnd = () => {
    const db = fresh();
    for (let i = 0; i < 6; i++) {
      const id = 'g' + R(5) + ':' + R(3) + (R(3) ? '' : 'b'), ok = !!R(2);
      db.res[id] = { solved: ok, firstTry: ok && !!R(2), hints: R(3), grade: ['best', 'mistake', 'blunder'][R(3)], ...(ok ? { at: 1000 + R(9), k: 'pos ' + id } : {}) };
      if (R(2)) db.srs[id] = { due: 100 + R(5), step: R(3), t: 98 + R(3) }; if (!R(4)) db.res[id].lt = 98 + R(3);
      if (R(2)) { db.favT[id] = 1 + R(4); if (R(2)) db.fav[id] = 1; }
    }
    if (R(3)) db.opOk[`o:w/w w - -:e2e${R(5)}`] = 1; db.learned = R(4);
    db.streak = { last: 97 + R(3), n: 1 + R(5), best: 5 + R(3) }; const ids = Object.keys(db.res).slice(0, 3); db.day = { d: 99 + R(2), ids, done: Object.fromEntries(ids.filter(() => R(2)).map((x) => [x, 1 + R(2)])) };
    return db;
  };
  const M = (a, b) => { const c = cp(a); Y.merge(c, pk(b)); return c; }; let same = 0, twice = 0, settle = 0; const N = 400;
  for (let i = 0; i < N; i++) {
    const a = rnd(), b = rnd(), ab = M(a, b), ba = M(b, a);
    if (pk(ab) === pk(ba)) same++; if (pk(M(ab, b)) === pk(ab) && pk(M(ab, a)) === pk(ab)) twice++;
    let x = cp(a), y = cp(b), z = rnd(), srv = ''; for (let k = 0; k < 3; k++) for (const q of [x, y, z]) { if (srv) Y.merge(q, srv); srv = pk(q); }
    if (pk(x) === pk(y) && pk(y) === pk(z)) settle++;
  }
  T(`same result in both orders ${same}/${N}`, same === N); T(`merging again changes nothing ${twice}/${N}`, twice === N); T(`three devices settle ${settle}/${N}`, settle === N);
  const a = fresh(), b = fresh(); a.res['1:2'] = { solved: true, firstTry: true, hints: 0, grade: 'best', at: 5 }; b.res['1:2'] = { solved: false, firstTry: false, hints: 1, grade: 'mistake' };
  T('solved wins', M(b, a).res['1:2'].solved && M(b, a).res['1:2'].firstTry === false);
  a.fav['1:2'] = 1; a.favT['1:2'] = 10; b.favT['1:2'] = 20; T('later favorite change wins', !M(a, b).fav['1:2']);
  const c = fresh(), was = pk(c); for (const bad of ['', '{', '[]', 'null', '5', '{"r":5,"s":[1],"k":"x","d":{"d":1,"ids":5},"f":7,"o":{}}', '{"r":{"<img src=x>":[1,1,0,"best",1,0,""],"__proto__":[1]},"o":["<b>"]}']) Y.merge(c, bad);
  T('bad data is ignored', pk(c) === was && !({}).solved);
  const big = fresh(); for (let i = 0; i < 12000; i++) big.res['1234567890:' + i] = { solved: true, firstTry: true, hints: 0, grade: 'best', at: Date.now(), k: 'x'.repeat(60) };
  T('very long history still fits', pk(big).length <= 850000);
  return out.join('\n');
};
window.DEVICES = async () => {
  const out = [], T = (n, ok, x) => out.push((ok ? 'PASS ' : 'FAIL ') + n + (ok || x === undefined ? '' : ' ' + JSON.stringify(x))), wait = (ms) => new Promise((r) => setTimeout(r, ms)), saved = { ...localStorage };
  const docs = { 'users/U': { f: { chess: { stringValue: 'erik' }, email: { stringValue: 'a@example.com' } }, t: '1' } }, writes = []; let n = 1, deny = false, clash = false, down = false;
  const J = (s, b) => new Response(JSON.stringify(b), { status: s }), E = (s) => J(s, { error: { message: 'X' } });
  const net = async (url, o = {}) => {
    const u = new URL(url, location.href); if (u.host.startsWith('securetoken')) return down ? Promise.reject(new TypeError('off')) : J(200, { id_token: 'T', refresh_token: 'R', expires_in: '3600' });
    if (!down && u.host.startsWith('identity')) return J(200, {});
    if (down || !u.host.startsWith('firestore')) throw new TypeError('off');
    const p = decodeURIComponent(u.pathname.split('/documents/')[1] || ''), d = docs[p], prog = p.endsWith('/progress/main');
    if (prog && deny) return E(403);
    if (!o.method || o.method === 'GET') return p.endsWith('/usage') ? J(200, {}) : d ? J(200, { fields: d.f, updateTime: d.t }) : E(404);
    if (o.method === 'DELETE') { delete docs[p]; return J(200, {}); }
    if (o.method !== 'PATCH') return J(200, {});
    if (prog && clash) { clash(); clash = false; }
    const c = docs[p], ut = u.searchParams.get('currentDocument.updateTime'), ex = u.searchParams.get('currentDocument.exists');
    if (ut && (!c || c.t !== ut)) return E(400); if (ex === 'false' && c) return E(409);
    docs[p] = { f: JSON.parse(o.body).fields, t: String(++n) }; if (prog) writes.push(p); return J(200, { fields: docs[p].f, updateTime: docs[p].t });
  };
  const meta = (i) => ({ color: 'w', myRating: 1500, oppRating: 1500, opp: 'opp' + i, result: 'loss', tc: 'rapid', control: '600', url: 'https://www.chess.com/game/live/' + i, end: 1766000000 + i });
  const P = (i) => ({ id: 'x' + i, type: 'mistake', kind: 'blunder', grade: 'blunder', fen: `rn1qkbnr/ppp2p1p/3p2p1/4p3/2B1P1b1/2N2N2/PPPP1PPP/R1BQK2R w KQkq - 0 5`.replace('R1BQK2R', ['R1BQK2R', 'R1BQK1R1', '1RBQK2R', 'R1BQ1K1R', 'R1BQ1RK1'][i]).replace('KQkq', i ? 'kq' : 'KQkq'), ply: 8, prevFen: null, prevUci: null, prev: null, played: { san: 'h3', uci: 'h2h3' }, best: 'f3e5', before: 219, after: 60, alt: 60, refute: ['g4f3'], lines: [{ uci: 'f3e5', score: 219, pv: ['f3e5'] }], accept: ['g4d1'], meta: meta(i) });
  const device = (ids) => ({ 'chessprove:session': JSON.stringify({ uid: 'U', email: 'a@example.com', chess: 'erik', until: 0, refresh: 'R', usage: null }), 'chessprove:prefs': JSON.stringify({ user: 'erik', lang: 'en' }), 'chessprove:u:erik': JSON.stringify({ puzzles: Object.fromEntries(ids.map((i) => ['x' + i, P(i)])), done: { a: 1 }, res: {}, fav: {}, played: {}, kpi: { sessions: [], first: [] }, lastScan: Date.now() }) });
  let f = null; const put = (o) => { localStorage.clear(); for (const k in o) localStorage.setItem(k, o[k]); };
  const use = async (store) => { // פותח את האתר כמכשיר אחד
    put(store); f = document.createElement('iframe'); f.style.cssText = 'width:390px;height:850px;border:0;position:fixed;left:0;top:0;z-index:9'; document.body.append(f);
    await new Promise((r) => { f.onload = r; f.src = 'index.html?nocount&t=' + Math.random(); const t = setInterval(() => { const w = f.contentWindow; if (w && w.location.href !== 'about:blank' && !w.cut) { w.cut = 1; w.fetch = net; clearInterval(t); } }, 1); });
    await wait(500); return f.contentWindow;
  };
  const close = () => { const s = { ...localStorage }; f.remove(); return s; }, cloudData = () => JSON.parse(docs['users/U/progress/main'].f.data.stringValue);
  const solve = (w, id) => { w.App.openMode('mistake', id); return wait(250).then(() => { w.document.querySelector('[data-a=fav],#fav').click(); }); };
  try {
    let A = device([0, 1, 2]), B = device([0, 1, 2, 3]);
    let w = await use(A); T('live account', w.Account.live && w.Account.me.uid === 'U'); T('an empty device writes nothing', !docs['users/U/progress/main']);
    w.App.db.res.x0 = { solved: true, firstTry: true, hints: 0, grade: 'best', at: 5 }; await solve(w, 'x1'); T('waits before sending', !writes.length); await wait(4600);
    T('saved in the account', writes.length === 1 && cloudData().r.x0[0] === 1 && cloudData().f.x1 > 0, writes.length); await wait(4300); T('no more writes when nothing changed', writes.length === 1, writes.length);
    T('no opponent names or email in it', !/opp\d|example|chess\.com/.test(JSON.stringify(docs['users/U/progress/main']))); A = close();
    w = await use(B); T('other device knows it is solved', !!(w.App.db.res.x0 || {}).solved && w.App.db.fav.x1 === 1); T('at most one write, for the plan of the day', writes.length <= 2, writes.length);
    w.document.querySelector('[data-mode=mistake]').click(); await wait(300); T('solved one is not given', w.App.S.p.id !== 'x0', w.App.S.p.id);
    w.App.db.res.x2 = { solved: true, firstTry: false, hints: 1, grade: 'best', at: 9 }; const other = cloudData(); other.r.x9 = [1, 1, 0, 'best', 7, 0, '']; // מכשיר שלישי שומר בדיוק באותו רגע
    clash = () => { docs['users/U/progress/main'] = { f: { chess: { stringValue: 'erik' }, data: { stringValue: JSON.stringify(other) } }, t: String(++n) }; };
    await solve(w, 'x3'); await wait(4800); T('two devices at once: nothing lost', !!cloudData().r.x9 && !!cloudData().r.x2 && !!cloudData().r.x0 && !!w.App.db.res.x9);
    down = true; w.App.db.res.x3 = { solved: true, firstTry: true, hints: 0, grade: 'best', at: 11 }; await solve(w, 'x3'); await wait(4500); T('offline keeps it here', !cloudData().r.x3 && !!JSON.parse(localStorage['chessprove:u:erik']).res.x3); down = false; B = close();
    w = await use(B); T('sent when back online', !!cloudData().r.x3); w.document.querySelector('[data-nav=account]').click(); await wait(100); T('account page says so', w.document.body.textContent.includes(w.I18N.t.synced)); B = close();
    deny = true; w = await use(device([0, 1])); await solve(w, 'x1'); await wait(4500); T('works without the server rules', !!w.App.db.fav.x1); w.document.querySelector('[data-nav=account]').click(); await wait(100); T('and does not claim it was saved', !w.document.body.textContent.includes(w.I18N.t.synced)); close(); deny = false;
    w = await use(A); w.App.db.res.x1 = { solved: true, firstTry: true, hints: 0, grade: 'best', at: 12 }; w.document.querySelector('[data-nav=account]').click(); await wait(100); w.document.querySelector('[data-a=signout]').click(); await wait(500); T('sign out saves first', !!cloudData().r.x1 && !w.Account.me); close();
    w = await use(A); w.document.querySelector('[data-nav=account]').click(); await wait(100); w.document.querySelector('[data-a=del]').click(); w.document.querySelector('[data-a=del]').click(); await wait(600); T('deleting the account deletes it', !Object.keys(docs).length && !w.Account.me, Object.keys(docs)); close();
  } catch (e) { out.push('FAIL ' + e.stack); }
  document.querySelectorAll('iframe').forEach((x) => x.remove()); put(saved); return out.join('\n');
};
