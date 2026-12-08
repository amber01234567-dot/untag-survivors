// 角色等級與素質點。整套照 1～100 級設計，分三階段開放（40 / 70 / 100）。
// 存檔裡的 rank = 等級 - 1（沿用舊欄位名稱）。每升一級：3 點素質、1 點分支點；1 級就有第一份。
export const PHASE = 3;                                  // 目前開放到第幾階段（3 = 全部開放到 100 級）
export const LEVEL_CAPS = [40, 70, 100];
export const STAT_CAPS = [60, 100, 150];                 // 單項素質上限
export const LEVEL_CAP = LEVEL_CAPS[PHASE - 1], STAT_CAP = STAT_CAPS[PHASE - 1];
export const STAT_PER_LV = 3, BRANCH_PER_LV = 1, MILESTONE = 25;
// 升到下一級需要的經驗（rank = 目前等級 - 1）。每場拿到的經驗跟著關卡等級（save.settle），主線依序打一遍大約跟上關卡等級
export const levelNeed = (rank) => { const lv = rank + 1; return Math.round(50 + lv * 22 + Math.max(0, lv - 40) * 30 + Math.max(0, lv - 70) * 45); };
export const statPoints = (rank) => Math.min(rank + 1, LEVEL_CAP) * STAT_PER_LV;

// per：每 1 點的效果（加到帶進戰場的加成上）。ms：每 25 點的里程碑（前兩個在第一階段可達成）
export const STATS = [
  { id: 'str', name: '力量', glyph: '力', color: '#e2574c', desc: '傷害 +0.5%',
    per: (b, n) => { b.dmg += n * 0.005; },
    ms: [['長臂', '攻擊範圍 +8%', (b) => { b.area += 0.08; }], ['破軍', '對首領與精英傷害 +12%', (b) => { b.boss += 0.12; }]] },
  { id: 'agi', name: '敏捷', glyph: '敏', color: '#2de2e6', desc: '攻速 +0.4%、移動速度 +0.12%',
    per: (b, n) => { b.haste += n * 0.004; b.speed += n * 0.0012; },
    ms: [['輕身', '移動速度再 +5%', (b) => { b.speed += 0.05; }], ['連擊', '每次攻擊有 10% 機率立刻再攻擊一次', (b) => { b.echo = 0.1; }]] },
  { id: 'vit', name: '體質', glyph: '體', color: '#5dff9d', desc: '最大生命 +1%、護甲 +0.04',
    per: (b, n) => { b.hp += n * 0.01; b.armor += n * 0.04; },
    ms: [['自癒', '每秒回復 0.5% 最大生命', (b) => { b.regenPct = 0.005; }], ['不屈', '單次受到超過 25% 最大生命的傷害時，該次傷害 -30%', (b) => { b.bigHit = 0.3; }]] },
  { id: 'int', name: '智力', glyph: '智', color: '#b56bff', desc: '技能冷卻 -0.3%、寶具充能 +0.5%、持續傷害與治療護盾 +0.5%',
    per: (b, n) => { b.cd += Math.min(0.45, n * 0.003); b.ult += n * 0.005; b.dotMul += n * 0.005; b.healMul += n * 0.005; },
    ms: [['蓄能', '寶具充能再 +10%', (b) => { b.ult += 0.1; }], ['迴響', '施放技能有 15% 機率不進入冷卻', (b) => { b.freeCast = 0.15; }]] },
  { id: 'luk', name: '幸運', glyph: '運', color: '#ffd76b', desc: '掉寶率 +0.5%、金幣 +0.4%、暴擊率 +0.15%、閃避 +0.1%',
    per: (b, n) => { b.drop += n * 0.005; b.coin += n * 0.004; b.crit += n * 0.0015; b.dodge = Math.min(0.15, (b.dodge || 0) + n * 0.001); },
    ms: [['好手氣', '升級三選一的重抽次數 +1', (b) => { b.rerolls += 1; }], ['幸運一擊', '攻擊有 5% 機率造成雙倍傷害（與暴擊分開計算）', (b) => { b.lucky = 0.05; }]] },
];
export const STAT = Object.fromEntries(STATS.map((s) => [s.id, s]));
// 把配點整理成合法的值
export function cleanStats(alloc, rank) {
  let left = rank === undefined ? 1e9 : statPoints(rank); const out = {};
  for (const s of STATS) { const n = Math.max(0, Math.min(STAT_CAP, Math.floor(+(alloc && alloc[s.id]) || 0), left)); out[s.id] = n; left -= n; }
  return out;
}
// 配點 → 加到加成物件上
export function applyStats(b, alloc) {
  for (const k of ['haste', 'dotMul', 'healMul', 'drop', 'kbMul', 'echo', 'regenPct', 'bigHit', 'freeCast', 'lucky']) if (b[k] === undefined) b[k] = 0;
  for (const s of STATS) { const n = (alloc && alloc[s.id]) | 0; if (!n) continue; s.per(b, n); s.ms.forEach((m, i) => { if (n >= (i + 1) * MILESTONE) m[2](b); }); }
  return b;
}
