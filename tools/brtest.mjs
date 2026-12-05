// 分支測試：每隻角色「不點 / 三條分支各點滿」對木樁群的輸出，以及實際跑一關的結果（確認不會出錯、強度沒有離譜）。
// 用法：node tools/brtest.mjs [charId,...|all] [關卡=6-2]
import { World } from '../src/sim/world.js';
import { STAGES } from '../src/data/chapters.js';
import { BRANCHES } from '../src/data/branches.js';
import { spawnEnemy } from '../src/sim/enemy.js';
import { applyOption } from '../src/sim/player.js';
import { botStep } from './bot.mjs';
const who = process.argv[2] || 'all', stageId = process.argv[3] || '3-2';
const list = who === 'all' ? Object.keys(BRANCHES) : who.split(',');
const full = (c, i) => BRANCHES[c].map((b, j) => b.nodes.map((n) => (j === i ? n.max : 0)));      // 第 i 條點滿（27 點）
const ALLOC = (c) => [full(c, -1), full(c, 0), full(c, 1), full(c, 2)];
function dps(charId, br, N = 24, bsk = -1) {
  const W = new World({ stage: STAGES['3-1'], diff: 0, seed: 11, players: [{ id: 0, name: 'b', charId, bonus: { br, bsk } }] });
  const p = W.players[0]; W.lvQueue = 0;
  const main = p.weapons[0]; while (main.level < main.def.maxLv) applyOption(W, p, { k: 'w', id: main.def.id, lv: 1 });
  const z = W.L.zones[0]; let total = 0, casts = 0;
  for (let t = 0; t < 60 * 40; t++) {
    if (W.state === 'levelup') W.choose(0, 0);
    p.hp = Math.max(p.hp, p.st.maxHp * 0.5); p.invuln = 1; p.x = z.cx; p.y = z.cy; p.in.mx = p.in.my = 0; p.in.k = 3; p.ult = Math.min(p.ultMax, p.ult + p.ultMax / (60 * 20));      // 技能一好就放、寶具每 20 秒一次
    while (W.enemies.filter((e) => !e.dead).length < N) { const i = W.enemies.length, a = i * 2.399963, d = 60 + ((i * 53) % 200); const e = spawnEnemy(W, 'sentry', z.cx + Math.cos(a) * d, z.cy + Math.sin(a) * d, { instant: true, noDrop: true }); e.speed = 0; e.dmg = 0; e.hp = e.maxHp = 1e8; }
    const before = p.stats.dmg, c0 = p.castN; W.step(1 / 60); total += p.stats.dmg - before; casts += p.castN - c0; W.ev.length = 0;
  }
  return Math.round(total / 40);
}
function run(charId, br, seed, bsk = -1) {
  const W = new World({ stage: STAGES[stageId], diff: 0, seed, players: [{ id: 0, name: 'b', charId, bonus: { br, bsk, hp: 0.3, dmg: 0.25, armor: 1, regen: 0.3 } }] });
  const st = { nav: null, navKey: '', minHp: 1 };
  for (let tick = 0; tick < 60 * 60 * 12 && (W.state === 'play' || W.state === 'levelup'); tick++) {
    if (W.state === 'levelup') for (const p of W.players) W.choose(p.id, 0);
    botStep(W, st, tick, (p, mx, my, k) => { p.in.mx = mx; p.in.my = my; p.in.k = k; });
    W.step(1 / 60); W.ev.length = 0;
  }
  const p = W.players[0];
  return { won: W.state === 'won', t: Math.round(W.time), taken: +(p.stats.taken / p.st.maxHp).toFixed(1), downs: p.stats.downs };
}
let errors = 0;
for (const c of list) {
  const base = dps(c, ALLOC(c)[0]);
  const rows = ALLOC(c).map((al, i) => {
    let d = 0, r = [];
    try { d = i ? dps(c, al, 24, i - 1) : base; if (!process.env.NORUN) for (const seed of [101, 202, 303]) r.push(run(c, al, seed, i - 1)); } catch (e) { errors++; return `  ${i ? BRANCHES[c][i - 1].name : '不點'}  ERROR ${e.stack.split('\n').slice(0, 2).join(' | ')}`; }
    return `  ${(i ? BRANCHES[c][i - 1].name : '不點').padEnd(4, '　')} 輸出 ${String(d).padStart(5)} (${(d / base).toFixed(2)}x)  ` + (r.length ? `過關 ${r.filter((x) => x.won).length}/${r.length}  時間 ${Math.round(r.reduce((a, x) => a + x.t, 0) / r.length)}s  倒地 ${r.reduce((a, x) => a + x.downs, 0)}` : '');
  });
  console.log(c + '\n' + rows.join('\n'));
}
console.log('errors', errors);
