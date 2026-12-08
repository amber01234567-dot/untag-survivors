// 大廳分流（頻道）測試：node test/chan.mjs [伺服器]
// 用 test/.bots.json 的機器人帳號（至少 33 個；不夠會自動建立）。
// 驗證：自動分配先填 1 號到 27 人再開新頻道、指定頻道、滿 30 人被擋並改分配、/chan 人數、跨頻道組隊邀請、離開後人數歸零。
import WebSocket from 'ws';
import { HttpsProxyAgent } from 'https-proxy-agent';
import fs from 'node:fs';
const B = process.argv[2] || 'https://luhai-dev.bagholder-park.workers.dev';
const agent = process.env.HTTPS_PROXY ? new HttpsProxyAgent(process.env.HTTPS_PROXY) : undefined;
const CF = new URL('./.bots.json', import.meta.url).pathname; const toks = fs.existsSync(CF) ? JSON.parse(fs.readFileSync(CF, 'utf8')) : [];
let ok = 0, bad = 0; const check = (c, s) => { if (c) ok++; else bad++; console.log(c ? '✓' : '✗', s); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
while (toks.length < 34) { const r = await fetch(B + '/auth/guest', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'bot' + toks.length }) }); const t = (await r.json()).token; if (!t) throw new Error('guest ' + r.status); toks.push(t); fs.writeFileSync(CF, JSON.stringify(toks)); }
const api = async (p, t) => (await fetch(B + p, { headers: { authorization: 'Bearer ' + t } })).json();
const join = (t, ch) => new Promise((res) => {
  const ws = new WebSocket(B.replace('https', 'wss') + `/lobby?ch=${ch}&t=${t}`, { agent }), b = { ws, msgs: [] };
  ws.on('message', (d) => { const m = JSON.parse(d.toString()); b.msgs.push(m); if (m.t === 'hello') { b.ch = m.ch; b.id = m.you; b.moved = m.moved; res(b); } if (m.t === 'full') b.full = true; });
  ws.on('close', (c) => { b.code = c; if (!b.ch) res(b); });
  ws.on('error', () => res(b));
});
const before = await api('/chan', toks[0]); console.log('before', JSON.stringify(before.list));
const base = (before.list.find((c) => c.ch === 1) || { n: 0 }).n;
if (base) console.log('（頻道 1 已有', base, '人，結果的人數會跟著位移）');
const bots = [];
for (let i = 0; i < 29; i++) { bots.push(await join(toks[i], 0)); }
const c1 = bots.filter((b) => b.ch === 1).length, c2 = bots.filter((b) => b.ch !== 1);
check(c1 === Math.max(0, 27 - base), `自動分配：頻道 1 填到 27 人（新加入 ${c1} 人）`);
check(c2.length && c2.every((b) => b.ch === c2[0].ch), `之後開新頻道 ${c2[0] && c2[0].ch}（${c2.length} 人）`);
for (let i = 29; i < 32; i++) bots.push(await join(toks[i], 1));
check(bots.slice(29, 32).filter((b) => b.ch === 1).length === Math.min(3, Math.max(0, 30 - base - c1)), '指定頻道 1：沒滿 30 人前都進得去');
const x = await join(toks[32], 1); bots.push(x);
check(x.ch && x.ch !== 1 && x.moved, `頻道 1 滿 30 人：改分配到頻道 ${x.ch}，並告知 moved`);
await sleep(1500);
const mid = await api('/chan', toks[0]); console.log('during', JSON.stringify(mid.list));
check((mid.list.find((c) => c.ch === 1) || {}).n === 30, '/chan 頻道 1 顯示 30 人');
// 跨頻道組隊邀請：頻道 2 的人邀請頻道 1 的人
const a = bots.find((b) => b.ch !== 1), t = bots.find((b) => b.ch === 1);
a.ws.send(JSON.stringify({ t: 'pinv', to: t.id, code: 'ABCDE', n: 2, ch: 1 }));
await sleep(2500);
const got = t.msgs.find((m) => m.t === 'pinv');
check(got && got.code === 'ABCDE' && got.ch === a.ch, `跨頻道邀請送到（邀請人在頻道 ${got && got.ch}）`);
for (const b of bots) b.ws.close();
await sleep(4000);
const after = await api('/chan', toks[0]); console.log('after', JSON.stringify(after.list));
check(after.list.every((c) => c.n <= base), '全部離開後人數歸零');
console.log(`\n${ok} 通過，${bad} 失敗`); process.exit(bad ? 1 : 0);
