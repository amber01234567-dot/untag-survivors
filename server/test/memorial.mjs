// 紀念碑測試：node test/memorial.mjs [人數]
// 建立訪客帳號獻花（有的附留言、有的含不雅字詞），同一人再獻一次要被擋，最後讀 /memorial。
const B = process.env.B || 'https://luhai-dev.bagholder-park.workers.dev', N = +(process.argv[2] || 12);
const req = async (p, tk, method = 'GET', body) => { const r = await fetch(B + p, { method, headers: { 'content-type': 'application/json', ...(tk ? { authorization: 'Bearer ' + tk } : {}) }, body: body && JSON.stringify(body) }); return { s: r.status, j: await r.json() }; };
const MSG = ['區域一我們做到了！', '', '謝謝一起打王的大家', '幹你娘', '加line abc123', '下城區永遠的家', '', '庭哥最帥', 'www.spam.com', '明天繼續推進度', '辛苦了', '願標籤不再'];
const before = (await req('/memorial')).j;
let ok = 0, blocked = 0, again = 0;
for (let i = 0; i < N; i++) {
  const g = await req('/auth/guest', null, 'POST', { name: '獻花者' + (i + 1) });
  const r = await req('/memorial/flower', g.j.token, 'POST', { msg: MSG[i % MSG.length] });
  if (r.j.ok) ok++; if (r.j.blocked) blocked++;
  const r2 = await req('/memorial/flower', g.j.token, 'POST', { msg: '再一次' }); if (r2.j.error === 'done_today') again++;
  if (i === N - 1) { const m = await req('/memorial', g.j.token); console.log('最後一人 offered =', m.j.offered); }
}
const after = (await req('/memorial')).j;
console.log(`獻花 ${ok}/${N}、留言被擋 ${blocked}、同日再獻被擋 ${again}/${N}`);
console.log('總數', before.total, '→', after.total, '今天', after.today, '（讀取有 60 秒快取，數字可能晚一分鐘）');
console.log('銅牌', JSON.stringify(after.plaques));
console.log('留言', after.msgs.slice(0, 8).map((m) => `${m[0]}：${m[1]}`).join(' ｜ '));
