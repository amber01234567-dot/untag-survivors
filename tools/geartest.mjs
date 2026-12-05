// 裝備測試：穿不同裝備，比較對木樁群的輸出與承受傷害，並確認特效觸發沒有錯誤。
// 用法：node tools/geartest.mjs [角色]
import { World } from '../src/sim/world.js';
import { STAGES } from '../src/data/chapters.js';
import { spawnEnemy } from '../src/sim/enemy.js';
import { makeItem, BASES, ESLOT_IDS, equipSummary } from '../src/data/equip.js';
const charId = process.argv[2] || 'tingge';
let seed = 7; const rng = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
function run(gear, label) {
  const W = new World({ stage: STAGES['3-1'], diff: 0, seed: 11, players: [{ id: 0, name: 'b', charId, bonus: { gear } }] });
  const p = W.players[0]; W.lvQueue = 0;
  const z = W.L.zones[0]; let total = 0, taken = 0;
  for (let t = 0; t < 60 * 30; t++) {
    if (W.state === 'levelup') W.choose(0, 0);
    p.x = z.cx; p.y = z.cy; p.in.mx = p.in.my = 0; p.in.k = 0;
    if (t % 30 === 0) { const h = p.hp + p.shield; p.invuln = 0; W.damagePlayer(p, 20); taken += h - p.hp - p.shield; p.hp = p.st.maxHp; }
    while (W.enemies.filter((e) => !e.dead).length < 24) { const i = W.enemies.length, a = i * 2.399963, d = 60 + ((i * 53) % 200); const e = spawnEnemy(W, 'sentry', z.cx + Math.cos(a) * d, z.cy + Math.sin(a) * d, { instant: true, noDrop: true }); e.speed = 0; e.dmg = 0; e.hp = e.maxHp = (i % 3 ? 400 : 1e7); }
    const before = p.stats.dmg; W.step(1 / 60); total += p.stats.dmg - before; W.ev.length = 0;
  }
  console.log(label.padEnd(16), 'dps', Math.round(total / 30), 'hp', p.st.maxHp, 'taken/hit', (taken / 60).toFixed(1), 'kills', p.stats.kills, 'fx', (p.es.fx || []).length);
}
run([], '沒穿');
for (const r of [1, 3, 4]) run(ESLOT_IDS.map((sl) => makeItem(rng, { chapter: 27, rarity: r, base: BASES.find((b) => b.kind === 'loose' && b.slot === sl).id })), `散件 r${r} 40級`);
for (const set of ['thunder', 'siege', 'bastion', 'ice', 'sunny', 'fire', 'warden']) run(ESLOT_IDS.map((sl) => makeItem(rng, { chapter: 27, rarity: 3, base: `s_${set}_${sl}` })), `套裝 ${set}`);
const U = BASES.filter((b) => b.kind === 'unique');
for (let i = 0; i < U.length; i += 5) run(U.slice(i, i + 5).map((b) => makeItem(rng, { chapter: 27, rarity: 4, base: b.id })), `專屬 ${i}-${i + 4}`);
