// 分支公平量測：寶具固定每 20 秒一次（不讓打不死的木樁幫寶具充能），分支點滿並帶上該分支的技能。
// 用法：node tools/brfair.mjs 角色,角色,...   （哞哞可加 ROUTE=rocket|siege 指定路線）
import { World } from '../src/sim/world.js';
import { STAGES } from '../src/data/chapters.js';
import { BRANCHES } from '../src/data/branches.js';
import { spawnEnemy } from '../src/sim/enemy.js';
import { applyOption } from '../src/sim/player.js';
function dps(charId, br, bsk, N = 24) {
  const W = new World({ stage: STAGES['3-1'], diff: 0, seed: 11, players: [{ id: 0, name: 'b', charId, bonus: { br, bsk } }] });
  const p = W.players[0]; W.lvQueue = 0;
  let main = p.weapons[0];
  while (main.level < main.def.maxLv) applyOption(W, p, { k: 'w', id: main.def.id, lv: 1 });
  if (main.def.branch) { applyOption(W, p, { k: 'w', id: process.env.ROUTE || main.def.branch[0], lv: 1, replace: main.def.id }); main = p.weapons[0]; while (main.level < main.def.maxLv) applyOption(W, p, { k: 'w', id: main.def.id, lv: 1 }); }
  const z = W.L.zones[0]; let total = 0, u = 0;
  for (let t = 0; t < 60 * 40; t++) {
    if (W.state === 'levelup') W.choose(0, 0);
    p.hp = Math.max(p.hp, p.st.maxHp * 0.5); p.invuln = 1; p.x = z.cx; p.y = z.cy; p.in.mx = p.in.my = 0; p.in.k = 3;
    u = Math.min(p.ultMax, u + p.ultMax / (60 * 20)); p.ult = u;
    while (W.enemies.filter((e) => !e.dead).length < N) { const i = W.enemies.length, a = i * 2.399963, d = 60 + ((i * 53) % 200); const e = spawnEnemy(W, 'sentry', z.cx + Math.cos(a) * d, z.cy + Math.sin(a) * d, { instant: true, noDrop: true }); e.speed = 0; e.dmg = 0; e.hp = e.maxHp = 1e8; }
    const before = p.stats.dmg; W.step(1 / 60); total += p.stats.dmg - before; W.ev.length = 0;
    if (p.ult < u) u = 0;
    p.ult = u;
  }
  return total / 40;
}
const zero = (c) => BRANCHES[c].map((b) => b.nodes.map(() => 0));
for (const c of process.argv[2].split(',')) {
  const base = dps(c, zero(c), -1);
  console.log(c.padEnd(10), 'base', Math.round(base), BRANCHES[c].map((b, i) => { const al = zero(c); al[i] = b.nodes.map((n) => n.max); return b.name + ' ' + (dps(c, al, i) / base).toFixed(2) + 'x'; }).join('  '));
}
