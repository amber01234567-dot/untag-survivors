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
// ── 第二、三層（70 / 90 級開放）──
// 進階：5 級，效果依分支類型（同類型共用）。極意：3 級，把流派節點往上推到「第 4～6 級」，再加一點同類型加成。
const ADV = {
  輸出: ['極限輸出', (l) => `傷害 +${3 * l}%、暴擊傷害 +${5 * l}%`, (l) => ({ st: { dmg: 0.03 * l, critDmg: 0.05 * l } })],
  範圍: ['連鎖爆破', (l) => `攻擊範圍 +${3 * l}%；擊殺敵人時有 ${3 * l}% 機率在原地小爆炸`, (l) => ({ st: { area: 0.03 * l }, f: { advBlast: 0.03 * l } })],
  控場: ['壓制', (l) => `對暈眩中的敵人傷害 +${4 * l}%、冷卻 -${pc(0.015 * l)}%`, (l) => ({ st: { cd: 0.015 * l }, f: { stunDmg: 0.04 * l } })],
  坦: ['鋼鐵意志', (l) => `最大生命 +${4 * l}%、受到的傷害 -${pc(0.015 * l)}%；受傷時有 ${4 * l}% 機率震退周圍敵人`, (l) => ({ st: { hp: 0.04 * l }, f: { dr: 0.015 * l, advCounter: 0.04 * l } })],
  召喚: ['大軍', (l) => `召喚物傷害 +${8 * l}%、存活時間 +${6 * l}%`, (l) => ({ f: { minionDmg: 0.08 * l, minionLife: 0.06 * l } })],
  支援: ['庇護', (l) => `治療與護盾 +${5 * l}%、寶具充能 +${3 * l}%、每秒回復 ${pc(0.001 * l)}% 最大生命`, (l) => ({ st: { heal: 0.05 * l, ult: 0.03 * l, regenPct: 0.001 * l } })],
  機動: ['疾行', (l) => `移動速度 +${pc(0.025 * l)}%、冷卻 -${2 * l}%、閃避 +${l}%`, (l) => ({ st: { speed: 0.025 * l, cd: 0.02 * l }, f: { dodge: 0.01 * l } })],
};
ADV.坦克 = ADV.坦;
export const ADV_LV = 70, MASTER_LV = 90;
const isInt = (v) => Math.abs(v - Math.round(v)) < 1e-9;
// 流派節點延伸：第 3 級的值再往前推（每級 = 1→3 級成長量的 25%）。冷卻類倍率最低 0.5，整數維持整數
function stretch(style, k) {
  const a = style.mod(1), c = style.mod(3), out = {};
  const ext = (v1, v3, key) => { if (typeof v3 !== 'number' || typeof v1 !== 'number') return v3; let v = v3 + (v3 - v1) * 0.25 * k; if (v3 < v1 && !/cd|Cd|reload/.test(key)) v = Math.max(v, v3 * 0.8);      // 越小越強的值（間隔、次數門檻）最多再推 20%
    if (isInt(v1) && isInt(v3)) v = Math.round(v); if (/cd|Cd|reload/.test(key) && v3 < 1 && v3 > 0) v = Math.max(0.5, v); return v; };
  for (const g of ['st', 'f']) if (c[g]) { out[g] = {}; for (const key in c[g]) { const v = ext((a[g] || {})[key], c[g][key], key); out[g][key] = key === 'skillCd' ? v / c[g][key] : v - c[g][key]; } }
  if (c.w) { out.w = { m: {}, a: {}, s: {} }; const aw = a.w || {};
    for (const key in c.w.m || {}) out.w.m[key] = ext((aw.m || {})[key], c.w.m[key], key) / c.w.m[key];
    for (const key in c.w.a || {}) out.w.a[key] = ext((aw.a || {})[key], c.w.a[key], key) - c.w.a[key];
    for (const key in c.w.s || {}) out.w.s[key] = ext((aw.s || {})[key], c.w.s[key], key); }
  return out;
}
const addMod = (x, y) => { const o = JSON.parse(JSON.stringify(x)); for (const g of ['st', 'f']) if (y[g]) { o[g] = o[g] || {}; for (const k in y[g]) o[g][k] = k === 'skillCd' ? (o[g][k] || 1) * y[g][k] : (o[g][k] || 0) + y[g][k]; } return o; };
const advNode = (type) => { const t = ADV[type] || ADV.輸出; return { name: t[0], max: 5, kind: 'a', req: 18, lv: ADV_LV, desc: t[1], mod: t[2] }; };
const masterNode = (type, style) => { const t = ADV[type] || ADV.輸出; return { name: '極意・' + style.name, max: 3, kind: 'm', req: 27, lv: MASTER_LV,
  desc: (l) => `流派「${style.name}」再強化（相當於第 ${3 + l} 級）；另外 ${t[1](l * 0.4).replace(/(\d+\.\d{2,})/g, (m) => String(Math.round(+m * 10) / 10))}`,
  mod: (l) => addMod(stretch(style, l), t[2](l * 0.4)) }; };
export const B = (id, name, type, desc, basics, xs, style) => ({ id, name, type, desc, nodes: [...basics, ...xs.map((n, i) => Object.assign({ req: REQ[i] }, n)), style, advNode(type), masterNode(type, style)] });

