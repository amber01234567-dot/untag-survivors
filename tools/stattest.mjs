// 素質點測試：各種配法對輸出、生命的影響，並實際跑關卡確認不會出錯。用法：node tools/stattest.mjs [charId=laoliu]
import { World } from '../src/sim/world.js';
import { STAGES } from '../src/data/chapters.js';
import { emptyBonus } from '../src/data/upgrades.js';
import { applyStats, STATS, levelNeed } from '../src/data/stats.js';
import { spawnEnemy } from '../src/sim/enemy.js';
import { applyOption } from '../src/sim/player.js';
import { botStep } from './bot.mjs';
const c = process.argv[2] || 'laoliu';
const B = (al) => applyStats(emptyBonus(), al);
function dps(al) {
  const W = new World({ stage: STAGES['3-1'], diff: 0, seed: 11, players: [{ id: 0, name: 'b', charId: c, bonus: B(al) }] });
  const p = W.players[0]; W.lvQueue = 0; const main = p.weapons[0]; while (main.level < main.def.maxLv) applyOption(W, p, { k: 'w', id: main.def.id, lv: 1 });
  const z = W.L.zones[0]; let total = 0;
  for (let t = 0; t < 60 * 40; t++) {
    if (W.state === 'levelup') W.choose(0, 0);
    p.hp = p.st.maxHp; p.invuln = 1; p.x = z.cx; p.y = z.cy; p.in.mx = p.in.my = 0; p.in.k = 3; p.ult = Math.min(p.ultMax, p.ult + p.ultMax / (60 * 20) * p.st.ultRate);
    while (W.enemies.filter((e) => !e.dead).length < 24) { const i = W.enemies.length, a = i * 2.399963, d = 60 + ((i * 53) % 200); const e = spawnEnemy(W, 'sentry', z.cx + Math.cos(a) * d, z.cy + Math.sin(a) * d, { instant: true, noDrop: true }); e.speed = 0; e.dmg = 0; e.hp = e.maxHp = 1e8; }
    const b0 = p.stats.dmg; W.step(1 / 60); total += p.stats.dmg - b0; W.ev.length = 0;
  }
  return { dps: Math.round(total / 40), hp: p.st.maxHp, armor: +p.st.armor.toFixed(1), spd: Math.round(p.st.speed), crit: +p.st.crit.toFixed(3) };
}
function run(al, stage, seed) {
  const W = new World({ stage: STAGES[stage], diff: 0, seed, players: [{ id: 0, name: 'b', charId: c, bonus: B(al) }] }); const st = { nav: null, navKey: '', minHp: 1 };
  for (let tick = 0; tick < 60 * 60 * 12 && (W.state === 'play' || W.state === 'levelup'); tick++) { if (W.state === 'levelup') for (const p of W.players) W.choose(p.id, 0); botStep(W, st, tick, (p, mx, my, k) => { p.in.mx = mx; p.in.my = my; p.in.k = k; }); W.step(1 / 60); W.ev.length = 0; }
  return W.state === 'won' ? 1 : 0;
}
const base = dps({});
const sets = { 不點: {}, 全力量60: { str: 60 }, 全敏捷60: { agi: 60 }, 全體質60: { vit: 60 }, 全智力60: { int: 60 }, 全幸運60: { luk: 60 }, '力60體60': { str: 60, vit: 60 }, '力60敏60': { str: 60, agi: 60 }, '平均各24': { str: 24, agi: 24, vit: 24, int: 24, luk: 24 }, 全力量150: { str: 150 }, 全敏捷150: { agi: 150 }, 全體質150: { vit: 150 }, 全智力150: { int: 150 }, 全幸運150: { luk: 150 }, '力150體150': { str: 150, vit: 150 }, '平均各60': { str: 60, agi: 60, vit: 60, int: 60, luk: 60 } };
for (const [n, al] of Object.entries(sets)) {
  let r; try { r = dps(al); const w = [1, 2].map((s) => run(al, '2-2', 100 + s)).reduce((a, b) => a + b, 0) + [1, 2].map((s) => run(al, '4-2', 200 + s)).reduce((a, b) => a + b, 0); console.log(n.padEnd(8, '　'), `輸出 ${(r.dps / base.dps).toFixed(2)}x  生命 ${r.hp}  護甲 ${r.armor}  移速 ${r.spd}  暴擊 ${r.crit}  過關(2-2,4-2 各兩場) ${w}/4`); } catch (e) { console.log(n, 'ERROR', e.stack.split('\n').slice(0, 2).join(' | ')); }
}
let tot = 0; for (let r = 0; r < 99; r++) tot += levelNeed(r); console.log('1→100 級總經驗', tot);
