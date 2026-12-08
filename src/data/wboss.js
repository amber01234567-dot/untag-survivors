// 世界王戰場的關卡資料（第 7 項）。只有一關，強度跟著玩家：關卡等級＝自己打過的最高正式版關卡等級。
import { STAGES, CHAPTERS } from './chapters.js';
import './regions.js';

const BASE = CHAPTERS[0].nodes[0];
STAGES.WB = Object.assign({}, BASE, {
  id: 'WB', name: '世界王戰場', kind: 'normal', v3: true, wb: true, region: 1, el: null, map: 'wb', mapName: '世界王戰場',
  horde: true, layout: 'horde', theme: 'icemine', mapKind: 'wb', outdoor: true, goal: 'wb', lv: 1, diff: 1,
  xpMul: 0.6, coins: 100, pool: [['wbm_err', 1]], swarm: [['wbm_err', 1]], elites: [['wbm_elite', 1]], mini: 'wbm_elite', boss: 'wboss',
  story: null, clearStory: null, next: [], pos: [0, 0], objs: [], hazard: null, devices: null, shapes: null, chapter: 1, series: 1, coinMul: 1,
});
// 進場前呼叫：依自己的進度設定關卡等級、掉落的區域
export function wbPrepare(cleared) {
  let lv = 1, region = 1;
  for (const id in cleared || {}) { const s = STAGES[id]; if (s && s.v3 && !s.wb && cleared[id] > 0) { lv = Math.max(lv, s.lv); region = Math.max(region, s.region); } }
  const s = STAGES.WB;
  s.lv = lv; s.region = region; s.diff = Math.round((1 + (lv - 1) * 0.06) * 1.05 * 100) / 100;
  s.coins = (40 + lv * 12) * 3;      // 一場最長 30 分鐘：參加到時段結束的基本獎勵
  return s;
}
// 打倒世界王後的獎勵（依名次）：金幣＋裝備箱。rank 第幾名、n 總人數
export function wbReward(rank, n, lv) {
  const pct = rank / Math.max(1, n), top = rank <= 3;
  return { coins: Math.round((1500 + lv * 80) * (pct <= 0.1 ? 2 : pct <= 0.5 ? 1.5 : 1) * (top ? 1.5 : 1)), boxes: (pct <= 0.1 ? 3 : pct <= 0.5 ? 2 : 1) + (top ? 1 : 0) };
}
