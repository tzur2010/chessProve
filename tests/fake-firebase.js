// שרת Firebase מדומה לבדיקת js/account.js בלי רשת. שימוש במסוף של tests/index.html: await FAKE()
window.FAKE = async () => {
  const real = window.fetch, users = {}, docs = {}, out = []; let forbid = 0;
  const J = (s, b) => new Response(JSON.stringify(b), { status: s }), E = (s, m) => J(s, { error: { message: m } });
  window.fetch = async (url, o = {}) => {
    const u = new URL(url), b = o.body ? JSON.parse(o.body) : {}, op = u.pathname.split(':')[1];
    const sess = (e) => J(200, { localId: 'id-' + e, email: e, idToken: 'T-' + e, refreshToken: 'R-' + e, expiresIn: '3600' });
    if (u.host.startsWith('identity')) {
      if (op === 'signUp') { if (users[b.email]) return E(400, 'EMAIL_EXISTS'); users[b.email] = b.password; return sess(b.email); }
      if (op === 'signInWithPassword') return users[b.email] === b.password ? sess(b.email) : E(400, 'INVALID_LOGIN_CREDENTIALS');
      if (op === 'delete') { delete users[b.idToken.slice(2)]; return J(200, {}); }
      return J(200, {});
    }
    if (u.host.startsWith('securetoken')) return J(200, { id_token: 'T' + b.refresh_token.slice(1), refresh_token: b.refresh_token, expires_in: '3600' });
    const path = decodeURIComponent(u.pathname.split('/documents/')[1]);
    if (!o.headers.Authorization.startsWith('Bearer T-')) return E(401, 'UNAUTHENTICATED');
    if (path.endsWith('/usage') && !o.method) return J(200, { documents: Object.keys(docs).filter((k) => k.startsWith(path + '/')).map((k) => ({ name: 'x/documents/' + k })) });
    if (o.method === 'PATCH') { if (forbid) { forbid--; return E(403, 'PERMISSION_DENIED'); } docs[path] = b.fields; }
    if (o.method === 'DELETE') { delete docs[path]; return J(200, {}); }
    return docs[path] ? J(200, { fields: docs[path] }) : E(404, 'NOT_FOUND');
  };
  const T = (n, ok) => out.push((ok ? 'PASS ' : 'FAIL ') + n), code = (p) => p.then(() => 'none', (e) => e.code);
  const conf = window.CP_CONFIG;
  window.CP_CONFIG = { apiKey: 'k', projectId: 'p', checkoutUrl: 'https://pay.example/x' };
  localStorage.removeItem('chessprove:session');
  try {
    await new Promise((r) => { const s = document.createElement('script'); s.src = 'js/account.js?' + Math.random(); s.onload = r; document.body.append(s); });
    const A = window.Account, e = 'a@example.com', now = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    await A.signUp(e, 'test-pass-1', 'erik', 'he'); T('signup saves chess name', docs['users/id-' + e].chess.stringValue === 'erik');
    T('email saved for the admin list', docs['users/id-' + e].email.stringValue === e);
    delete docs['users/id-' + e].email; await A.refresh(); await new Promise((r) => setTimeout(r, 50)); T('older account gets its email', docs['users/id-' + e].email.stringValue === e && docs['users/id-' + e].chess.stringValue === 'erik');
    T('no password stored', !JSON.stringify({ ...localStorage }).includes('test-pass-1'));
    T('duplicate email', await code(A.signUp(e, 'test-pass-1', 'erik', 'he')) === 'exists');
    await A.refresh(); T('two mistakes', await A.use('mistake', '1') && await A.use('mistake', '2'));
    T('third refused, same allowed', !(await A.use('mistake', '3')) && await A.use('mistake', '1'));
    T('one brilliant', await A.use('brilliant', '9') && !(await A.use('brilliant', '8')));
    A.signOut(); T('wrong password', await code(A.signIn(e, 'nope-nope')) === 'login');
    await A.signIn(e, 'test-pass-1'); T('quota survives sign out', A.left('mistake') === 0 && A.left('brilliant') === 0 && A.me.chess === 'erik');
    docs[`users/id-${e}/usage/${now}`].m = { arrayValue: { values: [{ stringValue: '1' }] } }; docs[`users/id-${e}/usage/${now}`].b = { arrayValue: {} };
    await A.refresh(); T('empty server list', A.left('brilliant') === 1 && A.left('mistake') === 1);
    forbid = 1; T('retry after conflict', await A.use('mistake', '5')); forbid = 2; T('server refusal is an error', await code(A.use('brilliant', '7')) === 'net');
    docs['premium/id-' + e] = { until: { timestampValue: new Date(Date.now() + 864e5).toISOString() } };
    await A.refresh(); T('premium is unlimited', A.premium() && await A.use('mistake', '77'));
    T('checkout link has uid', A.checkout().includes('client_reference_id=id-'));
    docs[`users/id-${e}/usage/20200101`] = { m: { arrayValue: {} } }; A.signOut(); await A.signIn(e, 'test-pass-1');
    docs[`users/other/usage/${now}`] = {};
    await A.remove(); T('delete account', !users[e] && !docs['users/id-' + e] && !A.me);
    T('nothing left in the database', !Object.keys(docs).some((k) => k.startsWith('users/id-' + e)) && !!docs[`users/other/usage/${now}`]);
  } catch (x) { out.push('FAIL ' + x.stack); }
  window.fetch = real; window.CP_CONFIG = conf; return out.join('\n');
};
