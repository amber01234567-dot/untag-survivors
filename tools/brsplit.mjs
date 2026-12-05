// 分支拆解：每條分支「只點節點（不換技能）」與「點滿並換成分支技能」的木樁輸出倍率。
// 用法：node tools/brsplit.mjs <charId,...>     NOULT=1 不放寶具
import { World } from '../src/sim/world.js';
import { STAGES } from '../src/data/chapters.js';
import { BRANCHES } from '../src/data/branches.js';
import { spawnEnemy } from '../src/sim/enemy.js';
import { applyOption } from '../src/sim/player.js';
function dps(charId, br, bsk, noUlt, N = 24) {
  const W = new World({ stage: STAGES['3-1'], diff: 0, seed: 11, players: [{ id: 0, name: 'b', charId, bonus: { br, bsk } }] });
  const p = W.players[0]; W.lvQueue = 0;
  const main = p.weapons[0]; while (main.level < main.def.maxLv) applyOption(W, p, { k: 'w', id: main.def.id, lv: 1 });
  const z = W.L.zones[0]; let total = 0;
  for (let t = 0; t < 60 * 40; t++) {
    if (W.state === 'levelup') W.choose(0, 0);
    p.hp = Math.max(p.hp, p.st.maxHp * 0.5); p.invuln = 1; p.x = z.cx; p.y = z.cy; p.in.mx = p.in.my = 0; p.in.k = noUlt ? 1 : 3;
    if (!noUlt) p.ult = Math.min(p.ultMax, p.ult + p.ultMax / (60 * 20));
    while (W.enemies.filter((e) => !e.dead).length < N) { const i = W.enemies.length, a = i * 2.399963, d = 60 + ((i * 53) % 200); const e = spawnEnemy(W, 'sentry', z.cx + Math.cos(a) * d, z.cy + Math.sin(a) * d, { instant: true, noDrop: true }); e.speed = 0; e.dmg = 0; e.hp = e.maxHp = 1e8; }
    const before = p.stats.dmg; W.step(1 / 60); total += p.stats.dmg - before; W.ev.length = 0;
  }
  return Math.round(total / 40);
}
const noUlt = !!process.env.NOULT;
for (const c of (process.argv[2] || '').split(',').filter(Boolean)) {
  const zero = BRANCHES[c].map((b) => b.nodes.map(() => 0)), base = dps(c, zero, -1, noUlt);
  console.log(c, 'base', base, noUlt ? '(不放寶具)' : '');
  BRANCHES[c].forEach((b, i) => {
    const al = BRANCHES[c].map((bb, j) => bb.nodes.map((n) => (j === i ? n.max : 0)));
    const a = dps(c, al, -1, noUlt), s = dps(c, al, i, noUlt);
    console.log(`  ${b.name}  只點節點 ${(a / base).toFixed(2)}x  換分支技能 ${(s / base).toFixed(2)}x`);
  });
}
