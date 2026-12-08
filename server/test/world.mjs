// 全服進度測試（測試環境的快轉設定）：node test/world.mjs
const B = process.argv[2] || 'https://luhai-dev.bagholder-park.workers.dev';
const api = async (p, tk, body) => { const r = await fetch(B + p, { method: body ? 'POST' : 'GET', headers: { authorization: 'Bearer ' + tk, ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined }); return { s: r.status, j: await r.json() }; };
const guest = async (name) => (await (await fetch(B + '/auth/guest', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name }) })).json()).token;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const a = await guest('測試甲'), b = await guest('測試乙');
let w = await api('/world', a); console.log('state', w.s, 'front', w.j.front, w.j.regions.map((r) => `${r.id}:${r.pts}/${r.need}${r.conquered ? '✓' : ''}`).join(' '));
const R = w.j.regions.find((r) => !r.conquered) || w.j.regions[0];
console.log('conquer before full →', (await api('/world/conquer', a, { region: R.id })).j);
for (let i = 0; i < 8; i++) { const t = i % 2 ? a : b; const r = await api('/world/clear', t, { region: R.id, goal: 'boss', diff: 2 }); console.log('clear', r.s, JSON.stringify(r.j)); await sleep(2600); }
console.log('rate limit →', (await api('/world/clear', a, { region: R.id, goal: 'boss', diff: 0 })).s);
console.log('conquer →', (await api('/world/conquer', a, { region: R.id })).j, (await api('/world/conquer', b, { region: R.id })).j);
w = await api('/world', a); console.log('after', w.j.regions.map((r) => `${r.id}:${r.pts}/${r.need}${r.conquered ? '✓' + r.team.join('+') : ''} top=${r.top.map((t) => t.name + t.pts).join(',')}`).join(' | '), 'nextAt in', Math.round((w.j.nextAt - w.j.now) / 1000), 's');
