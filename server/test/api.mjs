// 帳號與存檔的整合測試：node test/api.mjs [伺服器網址]
const B = process.argv[2] || 'https://luhai-dev.bagholder-park.workers.dev';
let pass = 0, fail = 0;
const ok = (c, name, extra = '') => { if (c) pass++; else { fail++; console.log('FAIL', name, extra); } };
const call = async (path, { method = 'GET', token, body } = {}) => { const r = await fetch(B + path, { method, headers: { ...(token ? { authorization: 'Bearer ' + token } : {}), ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined }); let j = null; try { j = await r.json(); } catch (e) {} return { s: r.status, j }; };
const a = await call('/auth/guest', { method: 'POST', body: { name: '測試<b>玩家</b>一二三四五六七八' } });
ok(a.s === 200 && /^p_/.test(a.j.id) && a.j.token.length === 64, 'guest', JSON.stringify(a));
const T = a.j.token;
let r = await call('/me', { token: T }); ok(r.s === 200 && r.j.guest === true && !r.j.name.includes('<') && r.j.name.length <= 12 && r.j.save === null, 'me', JSON.stringify(r.j));
r = await call('/me'); ok(r.s === 401, 'no token 401');
r = await call('/me', { token: 'f'.repeat(64) }); ok(r.s === 401, 'bad token 401');
r = await call('/save', { token: T }); ok(r.s === 200 && r.j.rev === 0 && r.j.data === null, 'empty save');
r = await call('/save', { method: 'PUT', token: T, body: { rev: 0, data: { coins: 100, chars: { laoliu: { rank: 3 } } } } }); ok(r.s === 200 && r.j.rev === 1, 'save 1', JSON.stringify(r));
r = await call('/save', { method: 'PUT', token: T, body: { rev: 0, data: { coins: 999999 } } }); ok(r.s === 409 && r.j.rev === 1, 'stale rev 409', JSON.stringify(r));
r = await call('/save', { method: 'PUT', token: T, body: { rev: 1, data: { coins: 150 } } }); ok(r.s === 200 && r.j.rev === 2, 'save 2');
r = await call('/save', { token: T }); ok(r.j.rev === 2 && r.j.data.coins === 150, 'read back', JSON.stringify(r.j));
r = await call('/save', { method: 'PUT', token: T, body: { rev: 2, data: [1, 2] } }); ok(r.s === 400, 'array rejected');
r = await call('/save', { method: 'PUT', token: T, body: { rev: 2, data: { big: 'x'.repeat(70000) } } }); ok(r.s === 413, 'too large', String(r.s));
// 別人讀不到我的存檔
const b = await call('/auth/guest', { method: 'POST', body: {} });
r = await call('/save', { token: b.j.token }); ok(r.j.data === null, 'isolation');
// 引繼碼
r = await call('/auth/code', { method: 'POST', token: T }); ok(r.s === 200 && /^[A-Z0-9]{4}(-[A-Z0-9]{4}){3}$/.test(r.j.code), 'code format', JSON.stringify(r.j));
const code = r.j.code;
r = await call('/auth/redeem', { method: 'POST', body: { code: 'AAAA-BBBB-CCCC-DDDD' } }); ok(r.s === 404, 'wrong code');
r = await call('/auth/redeem', { method: 'POST', body: { code: code.toLowerCase().replace(/-/g, ' ') } }); ok(r.s === 200 && r.j.id === a.j.id && r.j.token !== T, 'redeem', JSON.stringify(r));
const T2 = r.j.token;
r = await call('/save', { token: T2 }); ok(r.j.data && r.j.data.coins === 150, 'save follows account');
r = await call('/me', { token: T }); ok(r.s === 401, 'old device logged out');
r = await call('/auth/redeem', { method: 'POST', body: { code } }); ok(r.s === 404, 'code single-use');
r = await call('/me/name', { method: 'POST', token: T2, body: { name: '  新名字  ' } }); ok(r.s === 200 && r.j.name === '新名字', 'rename');
r = await call('/nope', { token: T2 }); ok(r.s === 404, '404');
console.log(`pass ${pass} fail ${fail}`); process.exit(fail ? 1 : 0);
