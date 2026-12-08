// 大廳負載測試：node test/lobby.mjs [人數=30] [秒=60] [伺服器]；環境變數 GAP（送出最短間隔毫秒）、MOVE（走動時間比例）、TURN（幾秒換一次方向）
// 機器人的行為模擬真人：大約三成時間在走動，走動時平均每 1.2 秒改變一次方向；偶爾聊天。
import WebSocket from 'ws';
import { HttpsProxyAgent } from 'https-proxy-agent';
const N = +(process.argv[2] || 30), SEC = +(process.argv[3] || 60), B = process.argv[4] || 'https://luhai-dev.bagholder-park.workers.dev';
const agent = process.env.HTTPS_PROXY ? new HttpsProxyAgent(process.env.HTTPS_PROXY) : undefined;
const room = 'load' + Date.now().toString(36);
const st = { sent: 0, recv: 0, bytesIn: 0, open: 0, err: 0, closed: 0, hello: 0, peersSeen: 0, lat: [] };
const bots = [];
import fs from 'node:fs';
const CF = new URL('./.bots.json', import.meta.url).pathname; const cache = fs.existsSync(CF) ? JSON.parse(fs.readFileSync(CF, 'utf8')) : [];
for (let i = 0; i < N; i++) {
  let token = cache[i];
  if (!token) { const r = await fetch(B + '/auth/guest', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'bot' + i }) }); token = (await r.json()).token; if (!token) { console.log('guest failed', r.status); continue; } cache[i] = token; fs.writeFileSync(CF, JSON.stringify(cache)); }
  const ws = new WebSocket(B.replace('https', 'wss') + `/lobby?room=${room}&t=${token}`, { agent });
  const b = { ws, moving: false, x: 400, y: 300 };
  ws.on('open', () => { st.open++; });
  ws.on('message', (d) => { st.recv++; st.bytesIn += d.length; const m = JSON.parse(d.toString()); if (m.t === 'hello') { st.hello++; st.peersSeen = Math.max(st.peersSeen, m.peers.length); } if (m.t === 'say' && m.text.startsWith('@')) st.lat.push(Date.now() - +m.text.slice(1)); });
  ws.on('error', (e) => { st.err++; if (st.err < 3) console.log('ws error', e.message); });
  ws.on('close', () => { st.closed++; });
  bots.push(b);
}
await new Promise((r) => setTimeout(r, 4000));
console.log('connected', st.open, '/', N, 'errors', st.err, 'max peers in hello', st.peersSeen);
const send = (b, m) => { if (b.ws.readyState === 1) { b.ws.send(JSON.stringify(m)); st.sent++; } };
const t0 = Date.now();
// 跟遊戲畫面一樣的送出規則：方向改變才送；距上次送出不到 GAP 毫秒就先記著，時間到再送最新狀態
const GAP = +(process.env.GAP || 1000), MOVE = +(process.env.MOVE || 0.3), TURN = +(process.env.TURN || 1.5);
const want = (b, dx, dy) => { b.dx = dx; b.dy = dy; const now = Date.now(); if (now - (b.at || 0) >= GAP) { b.at = now; b.pend = false; send(b, { t: 'mv', x: b.x, y: b.y, dx, dy }); } else b.pend = true; };
const iv = setInterval(() => {
  const now = Date.now();
  for (const b of bots) {
    if (!b.moving && Math.random() < 0.1 / (5 * (1 - MOVE) / MOVE)) { b.moving = true; const a = Math.random() * 6.28; want(b, Math.cos(a), Math.sin(a)); }   // 平均 MOVE 比例的時間在走，每段約 5 秒
    else if (b.moving) {
      if (Math.random() < 0.1 / 5) { b.moving = false; want(b, 0, 0); }
      else if (Math.random() < 0.1 / TURN) { const a = Math.random() * 6.28; want(b, Math.cos(a), Math.sin(a)); }       // 平均每 TURN 秒換一次方向
    }
    if (b.pend && now - b.at >= GAP) { b.at = now; b.pend = false; send(b, { t: 'mv', x: b.x, y: b.y, dx: b.dx, dy: b.dy }); }
    if (Math.random() < 0.1 / 40) send(b, { t: 'say', text: '@' + Date.now() });                // 每人約 40 秒講一句
  }
}, 100);
await new Promise((r) => setTimeout(r, SEC * 1000));
clearInterval(iv);
await new Promise((r) => setTimeout(r, 1500));
const el = (Date.now() - t0) / 1000, lat = st.lat.sort((a, b) => a - b);
console.log(JSON.stringify({ players: N, seconds: Math.round(el), sentTotal: st.sent, sentPerPlayerPerMin: +(st.sent / N / el * 60).toFixed(1), recvTotal: st.recv, kbInPerPlayerPerMin: +(st.bytesIn / N / el * 60 / 1024).toFixed(1), chatLatencyMs: { n: lat.length, p50: lat[lat.length >> 1], p95: lat[Math.floor(lat.length * 0.95)] }, errors: st.err, closedEarly: st.closed }));
const pm = st.sent / N / el * 60;
console.log('每人每分鐘', pm.toFixed(1), '則；10 萬則/天可撐', Math.round(100000 / pm), '人分鐘（約', (100000 / pm / 60 / N).toFixed(1), '小時的', N, '人同時在線）');
for (const b of bots) b.ws.close();
setTimeout(() => process.exit(0), 1500);
