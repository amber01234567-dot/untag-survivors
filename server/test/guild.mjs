// 公會測試：node test/guild.mjs
// 會長 L 建公開公會、M 直接加入；L 改成審核制、N 申請→被同意；職位、踢人、冷卻、留言板（含不雅字）、
// 每週目標（通關＋捐補給累積點數 → 領獎，不能重領）、排行榜、會長離開交棒、最後一人離開解散。
const B = process.env.B || 'https://luhai-dev.bagholder-park.workers.dev';
let calls = 0, bad = 0;
const req = async (p, tk, method = 'GET', body) => { calls++; const r = await fetch(B + p, { method, headers: { 'content-type': 'application/json', ...(tk ? { authorization: 'Bearer ' + tk } : {}) }, body: body && JSON.stringify(body) }); return { s: r.status, j: await r.json() }; };
const ok = (name, cond, extra = '') => { console.log((cond ? '✔ ' : '✘ ') + name + (extra ? '　' + extra : '')); if (!cond) bad++; };
const guest = async (name) => (await req('/auth/guest', null, 'POST', { name })).j;
const sfx = Date.now().toString(36).slice(-4);
const L = await guest('會長' + sfx), M = await guest('成員' + sfx), N = await guest('新人' + sfx), X = await guest('路人' + sfx);
const s0 = (await req('/guild', L.token)).j;
ok('沒公會時拿到列表', s0.ok && s0.guild === null && Array.isArray(s0.list), `建立費 ${s0.cost}、上限 ${s0.max}`);
ok('名字有不雅字被擋', (await req('/guild/create', L.token, 'POST', { name: '智障公會', tag: 'ZZ' })).j.error === 'blocked');
const c = (await req('/guild/create', L.token, 'POST', { name: '測試團' + sfx, tag: sfx.slice(0, 3), emb: 3, col: '#ff4fd8', open: true, intro: '一起推前線' })).j;
ok('建立公會', c.ok && c.gid, JSON.stringify(c));
ok('名字重複被擋', (await req('/guild/create', X.token, 'POST', { name: '測試團' + sfx, tag: 'QQ' })).j.error === 'name_taken');
ok('公開公會：直接加入', (await req('/guild/join', M.token, 'POST', { id: c.gid })).j.joined);
ok('已在公會不能再加', (await req('/guild/join', M.token, 'POST', { id: c.gid })).j.error === 'in_guild');
ok('改成審核制', (await req('/guild/edit', L.token, 'POST', { open: false, notice: '週末一起打世界王！' })).j.ok);
ok('一般成員不能改設定', (await req('/guild/edit', M.token, 'POST', { notice: '我來改' })).j.error === 'no_right');
ok('審核制：送出申請', (await req('/guild/join', N.token, 'POST', { id: c.gid })).j.applied);
const sl = (await req('/guild', L.token)).j;
ok('會長看到申請', sl.apps.some((a) => a.id === N.id));
ok('一般成員不能審核', (await req('/guild/accept', M.token, 'POST', { id: N.id })).j.error === 'no_right');
ok('升 M 為幹部', (await req('/guild/role', L.token, 'POST', { id: M.id, role: 1 })).j.ok);
ok('幹部同意申請', (await req('/guild/accept', M.token, 'POST', { id: N.id })).j.ok);
ok('幹部不能踢會長', (await req('/guild/kick', M.token, 'POST', { id: L.id })).j.error === 'no_right');
// 留言板
ok('留言', (await req('/guild/post', N.token, 'POST', { msg: '大家好，請多指教' })).j.ok);
ok('不雅留言被擋', (await req('/guild/post', N.token, 'POST', { msg: '你們都是垃圾人' })).j.error === 'blocked');
// 每週目標
const w = (await req('/world', L.token)).j, front = w.regions.find((r) => r.id === w.front);
let gain = 0;
for (let round = 0; round < 2; round++) { if (round) await new Promise((r) => setTimeout(r, 5500)); for (const u of [L, M, N]) { const r = (await req('/world/clear', u.token, 'POST', { region: 1, goal: 'survive', diff: 0 })).j; if (r.ok) gain++; } }      // 通關有間隔限制（測試環境 5 秒）
if (front && !front.conquered) for (const u of [L, M, N]) for (let k = 0; k < 3; k++) { const r = (await req('/world/donate', u.token, 'POST', { region: front.id, sup: 's_med' })).j; if (r.ok) gain++; }
const s1 = (await req('/guild', N.token)).j;
ok('通關與捐補給累積公會點數', s1.guild.wpts >= gain && gain > 0, `點數 ${s1.guild.wpts}，門檻 ${s1.week.tiers.join('/')}，公會第 ${s1.week.rank} 名`);
ok('看到公告與留言', s1.guild.notice === '週末一起打世界王！' && s1.board.length === 1);
const cl = (await req('/guild/claim', N.token, 'POST')).j;
ok('領每週獎勵', cl.ok && cl.coins > 0, JSON.stringify(cl));
ok('不能重領', (await req('/guild/claim', N.token, 'POST')).j.error === 'nothing');
// 排行榜
const rk = (await req('/rank', L.token)).j;
ok('排行榜有公會分頁資料', rk.guild && Array.isArray(rk.guild.week), `本週 ${rk.guild.week.length} 個公會（排行榜快取 60 秒，可能還沒出現）`);
// 大廳名牌
ok('whoami 帶公會縮寫', (await req('/whoami', N.token)).j.g.startsWith(sfx.slice(0, 3)));
// 踢人與冷卻
ok('幹部踢一般成員', (await req('/guild/kick', M.token, 'POST', { id: N.id })).j.ok);
const cd = (await req('/guild/join', N.token, 'POST', { id: c.gid })).j;
ok('被踢後有冷卻', cd.error === 'cooldown', '到 ' + new Date(cd.until).toLocaleTimeString());
ok('冷卻中也不能建公會', (await req('/guild/create', N.token, 'POST', { name: 'X' + sfx, tag: 'X' + sfx.slice(0, 2) })).j.error === 'cooldown');
// 會長離開 → 交給幹部；最後一人離開 → 解散
ok('會長離開', (await req('/guild/leave', L.token, 'POST')).j.result === 'passed');
const s2 = (await req('/guild', M.token)).j;
ok('會長交給幹部 M', s2.me.role === 2 && s2.guild.leader === M.id);
ok('最後一人離開就解散', (await req('/guild/leave', M.token, 'POST')).j.result === 'disbanded');
ok('解散後查不到', (await req('/guild/info?id=' + c.gid, X.token)).j.error === 'not_found');
ok('未登入被擋', (await req('/guild')).s === 401);
console.log(`\n共 ${calls} 次請求，${bad ? bad + ' 項失敗' : '全部通過'}`);
process.exit(bad ? 1 : 0);
