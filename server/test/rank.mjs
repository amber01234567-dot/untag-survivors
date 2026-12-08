// 排行榜測試：node test/rank.mjs [人數]
// 建立幾個訪客帳號、上傳假存檔（主線進度、角色等級、擊殺），再讀 /rank 看排名與自己的名次。
const B = process.env.B || 'https://luhai-dev.bagholder-park.workers.dev', N = +(process.argv[2] || 8);
const post = async (p, body, tk) => (await fetch(B + p, { method: 'POST', headers: { 'content-type': 'application/json', ...(tk ? { authorization: 'Bearer ' + tk } : {}) }, body: JSON.stringify(body) })).json();
const req = async (p, tk, method = 'GET', body) => { const r = await fetch(B + p, { method, headers: { 'content-type': 'application/json', ...(tk ? { authorization: 'Bearer ' + tk } : {}) }, body: body && JSON.stringify(body) }); return { s: r.status, j: await r.json() }; };
const CH = ['tingge', 'xia', 'moumou', 'laojin'];
let last;
for (let i = 0; i < N; i++) {
  const { token } = await post('/auth/guest', { name: '排名測試' + (i + 1) });
  const cleared = {}; const reg = 1 + (i % 4), n = 1 + ((i * 7) % 15); for (let r = 1; r <= reg; r++) for (let k = 1; k <= (r < reg ? 15 : n); k++) cleared[`R${r}-${k}`] = 1 + (i % 3);
  cleared['R99-1'] = 5;      // 不合法的關卡要被忽略
  const data = { name: '排名測試' + (i + 1), char: CH[i % 4], skinSel: {}, cleared, chars: { tingge: { rank: 5 + i * 3 }, xia: { rank: 999 } }, stats: { kills: 1000 * (i + 1), runs: 1, wins: 1 } };
  const g = await req('/save', token); const s = await req('/save', token, 'PUT', { rev: g.j.rev, data });
  if (s.s !== 200) console.log('存檔失敗', s.s, s.j);
  // 第二次上傳：擊殺暴增要被擋住
  data.stats.kills += 9e8; const s2 = await req('/save', token, 'PUT', { rev: s.j.rev, data }); if (s2.s !== 200) console.log('第二次存檔失敗', s2.j);
  last = token;
}
const t0 = Date.now(), r = await req('/rank', last), ms = Date.now() - t0;
const show = (k) => console.log(k.padEnd(6), (r.j[k] || []).slice(0, 5).map((x) => `${x[1]}=${x[3]}`).join('  '));
console.log('狀態', r.s, `${ms}ms`, '週', r.j.week, '週末', new Date(r.j.weekEnd).toISOString());
['prog', 'lv', 'kills', 'kweek', 'klast'].forEach(show);
console.log('世界王 週', (r.j.wb.week || []).slice(0, 3).map((x) => `${x[1]}=${x[3]}`).join('  '), '｜總', (r.j.wb.all || []).slice(0, 3).map((x) => `${x[1]}=${x[3]}`).join('  '), '｜上週', JSON.stringify(r.j.wb.last));
console.log('名人堂', JSON.stringify(r.j.hall).slice(0, 300));
console.log('稱號', JSON.stringify(r.j.titles).slice(0, 300));
console.log('我', JSON.stringify(r.j.me));
const anon = await req('/rank'); console.log('不登入', anon.s, anon.j.me, '快取同一份', anon.j.at === r.j.at);
