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

// per：每 1 點的效果（加到帶進戰場的加成上）。ms：每 25 點的里程碑（25～150 共六個，150 點是招牌效果）
export const STATS = [
  { id: 'str', name: '力量', glyph: '力', color: '#e2574c', desc: '傷害 +0.5%',
    per: (b, n) => { b.dmg += n * 0.005; },
    ms: [['長臂', '攻擊範圍 +8%', (b) => { b.area += 0.08; }], ['破軍', '對首領與精英傷害 +12%', (b) => { b.boss += 0.12; }],
      ['會心', '暴擊傷害 +20%', (b) => { b.critDmg += 0.2; }], ['霸氣', '傷害 +8%', (b) => { b.dmg += 0.08; }],
      ['斬首', '對首領與精英傷害再 +10%', (b) => { b.boss += 0.1; }], ['一騎當千', '身邊 300 範圍內每有 10 隻敵人，傷害 +5%（最多 +25%）', (b) => { b.crowd = 1; }]] },
  { id: 'agi', name: '敏捷', glyph: '敏', color: '#2de2e6', desc: '攻速 +0.4%、移動速度 +0.12%',
    per: (b, n) => { b.haste += n * 0.004; b.speed += n * 0.0012; },
    ms: [['輕身', '移動速度再 +5%', (b) => { b.speed += 0.05; }], ['連擊', '每次攻擊有 10% 機率立刻再攻擊一次', (b) => { b.echo = 0.1; }],
      ['迅手', '攻擊速度 +6%', (b) => { b.haste += 0.06; }], ['殘影', '閃避 +5%', (b) => { b.dodge += 0.05; }],
      ['連環', '「連擊」機率提高到 20%', (b) => { b.echo = 0.2; }], ['疾風', '受傷後 1 秒內移動速度 +30%、無敵 0.3 秒（每 8 秒一次）', (b) => { b.gale = 1; }]] },
  { id: 'vit', name: '體質', glyph: '體', color: '#5dff9d', desc: '最大生命 +1%、護甲 +0.04',
    per: (b, n) => { b.hp += n * 0.01; b.armor += n * 0.04; },
    ms: [['自癒', '每秒回復 0.5% 最大生命', (b) => { b.regenPct = 0.005; }], ['不屈', '單次受到超過 25% 最大生命的傷害時，該次傷害 -30%', (b) => { b.bigHit = 0.3; }],
      ['強健', '最大生命 +10%', (b) => { b.hp += 0.1; }], ['鐵骨', '護甲 +3', (b) => { b.armor += 3; }],
      ['再生', '「自癒」提高到每秒 1%', (b) => { b.regenPct = 0.01; }], ['不死', '受到致命傷害時留 1 點生命並無敵 2 秒（每場一次）', (b) => { b.undying = 1; }]] },
  { id: 'int', name: '智力', glyph: '智', color: '#b56bff', desc: '技能冷卻 -0.3%、寶具充能 +0.5%、持續傷害與治療護盾 +0.5%',
    per: (b, n) => { b.cd += Math.min(0.45, n * 0.003); b.ult += n * 0.005; b.dotMul += n * 0.005; b.healMul += n * 0.005; },
    ms: [['蓄能', '寶具充能再 +10%', (b) => { b.ult += 0.1; }], ['迴響', '施放技能有 15% 機率不進入冷卻', (b) => { b.freeCast = 0.15; }],
      ['專注', '技能冷卻 -6%', (b) => { b.cd += 0.06; }], ['精通', '持續傷害與治療護盾 +15%', (b) => { b.dotMul += 0.15; b.healMul += 0.15; }],
      ['共鳴', '「迴響」機率提高到 25%', (b) => { b.freeCast = 0.25; }], ['過載', '施放寶具後 6 秒內，技能冷卻速度兩倍', (b) => { b.overload = 1; }]] },
  { id: 'luk', name: '幸運', glyph: '運', color: '#ffd76b', desc: '掉寶率 +0.5%、金幣 +0.4%、暴擊率 +0.15%、閃避 +0.1%',
    per: (b, n) => { b.drop += n * 0.005; b.coin += n * 0.004; b.crit += n * 0.0015; b.dodge = (b.dodge || 0) + Math.min(0.15, n * 0.001); },
    ms: [['好手氣', '升級三選一的重抽次數 +1', (b) => { b.rerolls += 1; }], ['幸運一擊', '攻擊有 5% 機率造成雙倍傷害（與暴擊分開計算）', (b) => { b.lucky = 0.05; }],
      ['尋寶', '掉寶率 +10%', (b) => { b.drop += 0.1; }], ['眼明', '暴擊率 +5%', (b) => { b.crit += 0.05; }],
      ['鴻運', '「幸運一擊」機率提高到 10%', (b) => { b.lucky = 0.1; }], ['天選', '升級改成四選一', (b) => { b.pick4 = 1; }]] },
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
  for (const k of ['haste', 'dotMul', 'healMul', 'drop', 'kbMul', 'echo', 'regenPct', 'bigHit', 'freeCast', 'lucky', 'critDmg', 'dodge', 'crowd', 'gale', 'undying', 'overload', 'pick4']) if (b[k] === undefined) b[k] = 0;
  for (const s of STATS) { const n = (alloc && alloc[s.id]) | 0; if (!n) continue; s.per(b, n); s.ms.forEach((m, i) => { if (n >= (i + 1) * MILESTONE) m[2](b); }); }
  return b;
}
