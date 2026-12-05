// 訓練場（僅測試環境）：一個空場地，木樁或小怪自動補滿；可切換無敵、冷卻歸零、寶具常滿，並量秒傷。
import { spawnEnemy } from './enemy.js';
import { applyOption } from './player.js';

export const TRAIN_DEFAULT = { mode: 'dummy', count: 12, god: true, cdZero: true, ultFull: false };
const MOBS = ['slime', 'bat', 'dog', 'roach'];

export function trainInit(W) {
  W.lvQueue = 0;
  W.train = Object.assign({}, TRAIN_DEFAULT, { log: [], t0: 0, dmg0: 0 });
}

// 每格呼叫一次
export function trainTick(W, dt) {
  const T = W.train, z = W.L.zones[0], live = W.enemies.filter((e) => !e.dead && e.train);
  // 換模式時清掉另一種
  for (const e of live) if (e.train !== T.mode) { e.dead = true; e.hp = 0; }
  const cur = live.filter((e) => e.train === T.mode);
  let need = T.count - cur.length;
  for (let i = W.enemies.length; need > 0; i++, need--) {
    const a = i * 2.399963, d = 120 + ((i * 53) % 260);
    if (T.mode === 'dummy') {
      const e = spawnEnemy(W, 'sentry', z.cx + Math.cos(a) * d, z.cy + Math.sin(a) * d * 0.7, { instant: true, noDrop: true });
      e.speed = 0; e.dmg = 0; e.hp = e.maxHp = 1e9; e.kbRes = 1; e.train = 'dummy';
    } else {
      const p = W.players[0], sa = W.rng.next() * 6.283;
      const e = spawnEnemy(W, MOBS[i % MOBS.length], p.x + Math.cos(sa) * 520, p.y + Math.sin(sa) * 380, { instant: true, noDrop: true });
      e.train = 'mob';
    }
  }
  for (const e of cur) if (T.mode === 'dummy') { e.hp = e.maxHp; e.kx = e.ky = 0; }      // 木樁不會死、不會被打飛
  for (const p of W.players) {
    if (T.cdZero && p.skillCd > 0.5) p.skillCd = 0.5;
    if (T.ultFull) p.ult = p.ultMax;
    if (p.hp < p.st.maxHp * 0.1) p.hp = p.st.maxHp;      // 關掉無敵時也不會倒地，只是看得到受傷
  }
  // 秒傷：每 0.25 秒記一筆，算最近 5 秒
  T.acc = (T.acc || 0) + dt;
  if (T.acc >= 0.25) { T.acc = 0; T.log.push([W.time, W.players[0].stats.dmg]); while (T.log.length > 1 && W.time - T.log[0][0] > 5) T.log.shift(); }
}

export function trainDps(W) {
  const L = W.train.log; if (L.length < 2) return 0;
  const a = L[0], b = L[L.length - 1]; return b[0] > a[0] ? (b[1] - a[1]) / (b[0] - a[0]) : 0;
}
export function trainReset(W) { const T = W.train, p = W.players[0]; T.log = []; T.t0 = W.time; T.dmg0 = p.stats.dmg; }
// 主武器直接升滿
export function trainMaxWeapon(W, p) { const m = p.weapons[0]; let n = 0; while (m.level < m.def.maxLv && n++ < 20) applyOption(W, p, { k: 'w', id: m.def.id, lv: 1 }); }
