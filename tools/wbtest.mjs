// 世界王戰場無頭測試：一個機器人從入口走進王房打王，印出每 30 秒的傷害（DPS）、倒地次數、場上怪數。
// 用法：node tools/wbtest.mjs [charId] [關卡等級] [秒數]
import { World } from '../src/sim/world.js';
import { STAGES } from '../src/data/chapters.js';
import { wbPrepare } from '../src/data/wboss.js';
import { snapOf } from '../src/net/protocol.js';

const [who = 'tingge', lv = '30', sec = '180'] = process.argv.slice(2);
const cl = {}; for (const id in STAGES) if (STAGES[id].v3 && !STAGES[id].wb && STAGES[id].lv <= +lv) cl[id] = 1;
const stage = wbPrepare(cl);
const W = new World({ stage, diff: 0, seed: 7, players: [{ id: 0, name: 'bot', charId: who }] });
W.wbGhosts = [{ x: 1500, y: 1400, down: 0 }, { x: 1460, y: 1380, down: 0 }]; W.wbNear = () => false;
const p = W.players[0], boss = W.L.wb.boss;
let dmg = 0, total = 0, t0 = Date.now(), lastDowns = 0;
for (let tick = 0; tick < +sec * 60; tick++) {
  if (W.state === 'levelup') W.choose(0, 0);
  // 走到王前方 420 像素的位置，繞著王慢慢轉；有預警圈就往外閃
  const ang = tick / 60 * 0.25, tx = boss.x + Math.cos(ang) * 420, ty = boss.y + 300 + Math.sin(ang) * 220;
  let dx = tx - p.x, dy = ty - p.y;
  for (const z of W.zones) if (z.kind === 'e_warn' && !z.dead && Math.hypot(p.x - z.x, p.y - z.y) < z.r + 20 && z.dmg) { dx = p.x - z.x; dy = p.y - z.y; }
  const d = Math.hypot(dx, dy); p.in.mx = d > 20 ? dx / d : 0; p.in.my = d > 20 ? dy / d : 0; p.in.k = tick % 120 === 0 ? 1 : 0;
  W.step(1 / 60);
  if (tick % 2 === 0) { snapOf(W); W.ev.length = 0; }
  dmg += W.wbDmg; total += W.wbDmg; W.wbDmg = 0;
  if (tick % 1800 === 0 && tick) {
    let alive = 0; for (const e of W.enemies) if (!e.dead) alive++;
    console.log(`t=${Math.round(W.time)}s 等級${W.level} DPS=${Math.round(dmg / 30)} 倒地=${p.stats.downs - lastDowns} hp=${Math.round(p.hp)}/${Math.round(p.st.maxHp)} 怪=${alive} zones=${W.zones.length} state=${W.state}`);
    dmg = 0; lastDowns = p.stats.downs;
  }
}
console.log('END', W.state, '總傷害', Math.round(total), '平均 DPS', Math.round(total / +sec), '倒地', p.stats.downs, 'real', ((Date.now() - t0) / 1000).toFixed(1) + 's');
