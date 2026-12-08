// 補給捐贈測試：node test/donate.mjs [人數]
// 每個訪客對前線區域捐 6 次（第 6 次要被每日上限擋下），看前線的捐贈數、首領削弱、進度條；對已攻克的區域捐要被擋。
const B = process.env.B || 'https://luhai-dev.bagholder-park.workers.dev', N = +(process.argv[2] || 3);
const req = async (p, tk, method = 'GET', body) => { const r = await fetch(B + p, { method, headers: { 'content-type': 'application/json', ...(tk ? { authorization: 'Bearer ' + tk } : {}) }, body: body && JSON.stringify(body) }); return { s: r.status, j: await r.json() }; };
const g0 = await req('/auth/guest', null, 'POST', { name: '捐補給0' });
const w0 = (await req('/world', g0.j.token)).j, fr0 = w0.regions.find((r) => r.id === w0.front);
console.log('前線', w0.front, '已攻克', !!fr0.conquered, '捐贈', fr0.sup, '削弱', fr0.weak, '進度', fr0.pts, '/', fr0.need);
const done = w0.regions.find((r) => r.conquered);
if (done) console.log('對已攻克的區域', done.id, '捐：', JSON.stringify((await req('/world/donate', g0.j.token, 'POST', { region: done.id, sup: 's_med' })).j));
console.log('壞的補給 id：', JSON.stringify((await req('/world/donate', g0.j.token, 'POST', { region: w0.front, sup: '<x>' })).j));
let ok = 0, lim = 0;
for (let i = 0; i < N; i++) {
  const g = i ? await req('/auth/guest', null, 'POST', { name: '捐補給' + i }) : g0;
  for (let k = 0; k < 6; k++) { const r = await req('/world/donate', g.j.token, 'POST', { region: w0.front, sup: 's_med' }); if (r.j.ok) ok++; else if (r.j.error === 'daily_limit') lim++; else console.log('其他結果', r.s, JSON.stringify(r.j)); if (k === 4 && i === N - 1) console.log('最後一次成功的回應', JSON.stringify(r.j)); }
}
const w1 = (await req('/world', g0.j.token)).j, fr1 = w1.regions.find((r) => r.id === w0.front);
console.log(`成功 ${ok}/${N * 5}、每日上限擋下 ${lim}/${N}`);
console.log('前線', w1.front, '捐贈', fr0.sup, '→', fr1 && fr1.sup, '削弱', fr1 && fr1.weak, '進度', fr1 && fr1.pts, '/', fr1 && fr1.need, '（/world 讀取有快取，可能晚一點才更新）');
