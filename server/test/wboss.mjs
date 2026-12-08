// 世界王戰場測試：node test/wboss.mjs [機器人數] [秒數]
// 機器人照前端的節奏：每 2 秒送一則狀態（位置、速度、這 2 秒的傷害），倒地時提早送；統計每人每分鐘送出幾則。
const B = process.env.B || 'https://luhai-dev.bagholder-park.workers.dev';
const N = +(process.argv[2] || 10), SEC = +(process.argv[3] || 30), DPS = +(process.env.DPS || 3000);
const guest = async (name) => (await (await fetch(B + '/auth/guest', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name }) })).json()).token;
const get = async (p, tk, post) => { const r = await fetch(B + p, { method: post ? 'POST' : 'GET', headers: { authorization: 'Bearer ' + tk, 'content-type': 'application/json' }, body: post ? '{}' : undefined }); return { s: r.status, j: await r.json() }; };
const t0 = await guest('觀察員'); const st = await get('/wb', t0);
console.log('狀態', st.s, JSON.stringify({ open: st.j.open, next: new Date(st.j.next).toISOString(), end: st.j.end && new Date(st.j.end).toISOString(), boss: st.j.boss, n: st.j.n }));
if (!st.j.open) { console.log('目前沒開放，結束'); process.exit(0); }
let sent = 0, recv = 0, err = 0, peersSeen = 0, killed = false, hp0 = st.j.boss.hp, hp1 = hp0;
const bots = [];
for (let i = 0; i < N; i++) {
  const tk = await guest('戰士' + (i + 1));
  const ws = new WebSocket(B.replace(/^http/, 'ws') + `/wbws?t=${tk}&look=tingge|`);
  const b = { tk, ws, x: 1000 + Math.random() * 900, y: 1200 + Math.random() * 400, a: Math.random() * 6.28, down: false, sh: -1 };
  ws.onmessage = (ev) => { recv++; const m = JSON.parse(ev.data); if (m.t === 'hi') { b.sh = m.sh; peersSeen = Math.max(peersSeen, m.peers.length); } if (m.t === 'tk') hp1 = m.hp; if (m.t === 'kill') killed = true; };
  ws.onerror = () => err++;
  bots.push(b);
  await new Promise((r) => setTimeout(r, 60));
}
await new Promise((r) => setTimeout(r, 1500));
const T = setInterval(() => {
  for (const b of bots) {
    if (b.ws.readyState !== 1) continue;
    if (Math.random() < 0.1) b.a += (Math.random() - 0.5) * 2;
    b.x += Math.cos(b.a) * 230 * 2; b.y += Math.sin(b.a) * 230 * 2;
    if (b.x < 300 || b.x > 2600) b.a = Math.PI - b.a; if (b.y < 250 || b.y > 1850) b.a = -b.a;
    b.x = Math.max(300, Math.min(2600, b.x)); b.y = Math.max(250, Math.min(1850, b.y));
    b.ws.send(JSON.stringify({ t: 's', x: b.x | 0, y: b.y | 0, vx: Math.round(Math.cos(b.a) * 230), vy: Math.round(Math.sin(b.a) * 230), f: 6, st: 0, u: 0, dm: DPS * 2 })); sent++;
  }
}, 2000);
await new Promise((r) => setTimeout(r, SEC * 1000));
clearInterval(T);
const shards = {}; for (const b of bots) shards[b.sh] = (shards[b.sh] || 0) + 1;
console.log(`機器人 ${N}、${SEC} 秒：送出 ${sent} 則（每人每分鐘 ${(sent / N / (SEC / 60)).toFixed(1)} 則）、收到 ${recv} 則、錯誤 ${err}、分流 ${JSON.stringify(shards)}、進場看到最多 ${peersSeen} 人`);
console.log(`王血量 ${hp0} → ${hp1}（少了 ${hp0 - hp1}）${killed ? '・被打倒了' : ''}`);
for (const b of bots) b.ws.close();
await new Promise((r) => setTimeout(r, 1500));
const after = await get('/wb', t0); console.log('前五名', JSON.stringify(after.j.top), '戰場人數', after.j.n);
if (after.j.boss.killed) { const c1 = await get('/wb/claim', bots[0].tk, 1), c2 = await get('/wb/claim', bots[0].tk, 1); console.log('領獎', c1.s, JSON.stringify(c1.j), '再領一次', JSON.stringify(c2.j)); }
process.exit(0);
