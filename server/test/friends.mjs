// 好友測試：node test/friends.mjs
// 建三個訪客 A、B、C：好友碼找人、邀請／同意／拒絕／自動成立、名片、在大廳狀態、送禮收禮、每日上限、信箱（含不雅字詞）、刪好友，最後量一次請求數。
const B = process.env.B || 'https://luhai-dev.bagholder-park.workers.dev';
let calls = 0, bad = 0;
const req = async (p, tk, method = 'GET', body) => { calls++; const r = await fetch(B + p, { method, headers: { 'content-type': 'application/json', ...(tk ? { authorization: 'Bearer ' + tk } : {}) }, body: body && JSON.stringify(body) }); return { s: r.status, j: await r.json() }; };
const ok = (name, cond, extra = '') => { console.log((cond ? '✔ ' : '✘ ') + name + (extra ? '　' + extra : '')); if (!cond) bad++; };
const guest = async (name) => (await req('/auth/guest', null, 'POST', { name })).j;
const A = await guest('好友測A'), Bb = await guest('好友測B'), C = await guest('好友測C');
const la = (await req('/friends', A.token)).j, lb = (await req('/friends', Bb.token)).j;
ok('有好友碼', /^[A-Z0-9]{8}$/.test(la.code), la.code);
ok('好友碼不會變', (await req('/friends', A.token)).j.code === la.code);
const f = (await req('/friends/find', A.token, 'POST', { code: lb.code.slice(0, 4) + '-' + lb.code.slice(4).toLowerCase() })).j;
ok('用好友碼找到 B（含小寫和連字號）', f.ok && f.card.id === Bb.id && f.card.rel === 'none', f.card && f.card.name);
ok('亂打的好友碼找不到', (await req('/friends/find', A.token, 'POST', { code: 'ZZZZZZZZ' })).j.error === 'not_found');
ok('不能加自己', (await req('/friends/req', A.token, 'POST', { code: la.code })).j.error === 'self');
ok('A 邀請 B', (await req('/friends/req', A.token, 'POST', { id: Bb.id })).j.rel === 'out');
ok('B 收到邀請', (await req('/friends', Bb.token)).j.reqIn.some((r) => r.id === A.id));
ok('B 看 A 的名片關係是 in', (await req('/friends/card?id=' + A.id, Bb.token)).j.card.rel === 'in');
ok('B 同意', (await req('/friends/accept', Bb.token, 'POST', { id: A.id })).j.rel === 'friend');
ok('A 的好友有 B', (await req('/friends', A.token)).j.friends.some((x) => x.id === Bb.id && x.online));
ok('重複邀請回 already', (await req('/friends/req', A.token, 'POST', { id: Bb.id })).j.error === 'already');
// C 邀 A，A 拒絕；C 再邀，A 也邀 C → 直接成立
await req('/friends/req', C.token, 'POST', { id: A.id });
ok('A 拒絕 C', (await req('/friends/decline', A.token, 'POST', { id: C.id })).j.ok && !(await req('/friends', A.token)).j.reqIn.length);
await req('/friends/req', C.token, 'POST', { id: A.id });
ok('互相邀請直接成為好友', (await req('/friends/req', A.token, 'POST', { id: C.id })).j.rel === 'friend');
// 送禮
const g1 = (await req('/friends/gift', A.token, 'POST', { all: true })).j;
ok('A 一鍵送禮給 2 位', g1.sent === 2, JSON.stringify(g1));
ok('同一天再送一次被擋', (await req('/friends/gift', A.token, 'POST', { id: Bb.id })).j.error === 'already');
ok('B 看到 1 份待收', (await req('/friends', Bb.token)).j.gifts === 1);
const c1 = (await req('/friends/claim', Bb.token, 'POST')).j;
ok('B 收到 2 個材料', c1.ok && Object.values(c1.mats).reduce((s, n) => s + n, 0) === 2, JSON.stringify(c1.mats) + ' 來自 ' + c1.from.join('、'));
ok('收過就沒了', (await req('/friends/claim', Bb.token, 'POST')).j.n === 0);
ok('不是好友不能送', (await req('/friends/gift', Bb.token, 'POST', { id: C.id })).j.error === 'not_friend');
// 信箱
ok('B 寫信給 A', (await req('/friends/mail', Bb.token, 'POST', { id: A.id, msg: '明天一起打世界王！' })).j.ok);
ok('不雅字詞被擋', (await req('/friends/mail', Bb.token, 'POST', { id: A.id, msg: '你這個智障' })).j.error === 'blocked');
ok('廣告被擋', (await req('/friends/mail', Bb.token, 'POST', { id: A.id, msg: '加line領寶物' })).j.error === 'blocked');
ok('太長被擋', (await req('/friends/mail', Bb.token, 'POST', { id: A.id, msg: '長'.repeat(41) })).j.error === 'too_long');
ok('不是好友不能寫', (await req('/friends/mail', C.token, 'POST', { id: Bb.id, msg: '嗨' })).j.error === 'not_friend');
ok('A 有 1 封未讀', (await req('/friends', A.token)).j.unread === 1);
const m = (await req('/friends/mail', A.token)).j;
ok('A 讀到信', m.list.length === 1 && m.list[0].msg === '明天一起打世界王！' && m.list[0].unread, m.list[0] && m.list[0].name);
ok('讀過變已讀', (await req('/friends', A.token)).j.unread === 0);
ok('刪信', (await req('/friends/maildel', A.token, 'POST', { mid: m.list[0].mid })).j.ok && !(await req('/friends/mail', A.token)).j.list.length);
// 刪好友
ok('A 刪掉 C', (await req('/friends/remove', A.token, 'POST', { id: C.id })).j.ok);
ok('C 那邊也沒了', !(await req('/friends', C.token)).j.friends.length);
ok('未登入被擋', (await req('/friends')).s === 401);
console.log(`\n共 ${calls} 次請求，${bad ? bad + ' 項失敗' : '全部通過'}`);
process.exit(bad ? 1 : 0);
