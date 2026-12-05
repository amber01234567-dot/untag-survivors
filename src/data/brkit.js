// 分支資料共用的工具：通用基礎節點 G、專屬節點 X、流派節點 S、分支 B
export const sum = (a) => a.reduce((x, y) => x + y, 0);
export const pc = (v) => Math.round(v * 1000) / 10;
export const pk = (l, ...v) => v[Math.min(l, v.length) - 1];
// 基礎節點（各 5 級）
export const basic = (name, per, fmt, mod) => ({ name, max: 5, kind: 'b', req: 0, desc: (l) => fmt(per * l), mod: (l) => mod(per * l) });
export const G = {
  dmg: basic('強攻', 0.03, (v) => `傷害 +${pc(v)}%`, (v) => ({ st: { dmg: v } })),
  crit: basic('精準', 0.02, (v) => `暴擊率 +${pc(v)}%`, (v) => ({ st: { crit: v } })),
  critDmg: basic('致命', 0.08, (v) => `暴擊傷害 +${pc(v)}%`, (v) => ({ st: { critDmg: v } })),
  area: basic('擴張', 0.03, (v) => `攻擊範圍 +${pc(v)}%`, (v) => ({ st: { area: v } })),
  hp: basic('強韌', 0.04, (v) => `最大生命 +${pc(v)}%`, (v) => ({ st: { hp: v } })),
  armor: basic('堅甲', 1, (v) => `護甲 +${v}`, (v) => ({ st: { armor: v } })),
  speed: basic('迅捷', 0.025, (v) => `移動速度 +${pc(v)}%`, (v) => ({ st: { speed: v } })),
  cd: basic('專注', 0.025, (v) => `冷卻 -${pc(v)}%`, (v) => ({ st: { cd: v } })),
  haste: basic('疾攻', 0.03, (v) => `攻擊速度 +${pc(v)}%`, (v) => ({ st: { haste: v } })),
  boss: basic('獵首', 0.05, (v) => `對首領與精英傷害 +${pc(v)}%`, (v) => ({ f: { bossDmg: v } })),
  ult: basic('蓄勢', 0.05, (v) => `寶具充能速度 +${pc(v)}%`, (v) => ({ st: { ult: v } })),
  dot: basic('蝕骨', 0.06, (v) => `持續傷害（毒、燃燒、撕裂）+${pc(v)}%`, (v) => ({ st: { dot: v } })),
  regen: basic('回復', 0.0015, (v) => `每秒回復 ${pc(v)}% 最大生命`, (v) => ({ st: { regenPct: v } })),
};
export const REQ = [3, 8, 13];      // 三個專屬節點的開放門檻
export const X = (name, desc, mod) => ({ name, max: 3, kind: 'x', desc, mod });
export const S = (name, desc, mod) => ({ name, max: 3, kind: 's', req: 18, desc, mod });
export const B = (id, name, type, desc, basics, xs, style) => ({ id, name, type, desc, nodes: [...basics, ...xs.map((n, i) => Object.assign({ req: REQ[i] }, n)), style] });

