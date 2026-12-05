// 割草原型測試：用機器人跑完整一關，每 30 秒印出場上怪數、擊殺、等級、模擬耗時與快照大小。
// 用法：node tools/hordetest.mjs [charId] [players] [diff] [dur秒]；STAGE=R1-5 指定關卡
import { World } from '../src/sim/world.js';
import { STAGES, HORDE_ID } from '../src/data/chapters.js';
import '../src/data/regions.js';
import { snapOf, encode } from '../src/net/protocol.js';
import { botStep } from './bot.mjs';

const [who = 'tingge', nP = '1', diff = '0', dur = ''] = process.argv.slice(2);
const stage = Object.assign({}, STAGES[process.env.STAGE || HORDE_ID], dur ? { dur: +dur } : {});
const W = new World({ stage, diff: +diff, seed: 4242, players: Array.from({ length: +nP }, (_, i) => ({ id: i, name: 'bot' + i, charId: who })) });
const st = { nav: null, navKey: '', minHp: 1 };
let simMs = 0, worst = 0, snapB = 0, snapN = 0, maxAlive = 0;
const t0 = Date.now();
for (let tick = 0; tick < 60 * 60 * 16 && (W.state === 'play' || W.state === 'levelup'); tick++) {
  if (W.state === 'levelup') for (const p of W.players) W.choose(p.id, 0);
  botStep(W, st, tick, (p, mx, my, k) => { p.in.mx = mx; p.in.my = my; p.in.k = k; });
  const a = performance.now(); W.step(1 / 60); const d = performance.now() - a;
  simMs += d; worst = Math.max(worst, d);
  if (tick % 3 === 0) { const ev = W.ev; const b = encode(snapOf(W), ev); snapB += b.byteLength; snapN++; } else W.ev.length = 0;
  let alive = 0; for (const e of W.enemies) if (!e.dead) alive++;
  maxAlive = Math.max(maxAlive, alive);
  if (tick % 1800 === 0 && tick) {
    console.log(`t=${Math.round(W.time)}s o=${JSON.stringify(W.ctl.state().o)} alive=${alive} max=${maxAlive} kills=${W.kills} lv=${W.level} hp=${W.players.map((p) => Math.round(p.hp / p.st.maxHp * 100) + '%').join(',')} sim=${(simMs / 1800).toFixed(2)}ms/tick worst=${worst.toFixed(1)} snap=${Math.round(snapB / snapN)}B (${Math.round(snapB / snapN * 20 / 1024)}KB/s)`);
    simMs = 0; worst = 0; snapB = 0; snapN = 0; maxAlive = 0;
  }
}
console.log('END', W.state, 'time', Math.round(W.time), 'kills', W.kills, 'lv', W.level, 'minHp', st.minHp.toFixed(2), 'downs', W.players.map((p) => p.stats.downs), 'real', ((Date.now() - t0) / 1000).toFixed(1) + 's');
