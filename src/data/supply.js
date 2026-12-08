// 第 11 項：補給製作。材料（關卡掉落、居民每天送、補給站每日捐贈箱）→ 在大廳補給站製作補給品 →
// 出擊前選最多 2 個帶進去（只在那一場有效，用完就沒了），或捐給全服前線（加進度、削弱區域首領）。
// 規則：大廳不給永久戰力，補給全部是一場內有效的消耗品。
export const MATS = [
  { id: 'm1', r: 1, name: '廢零件', col: '#ff4fd8' },
  { id: 'm2', r: 2, name: '冰晶', col: '#7fd8ff' },
  { id: 'm3', r: 3, name: '熔渣', col: '#ff8a3d' },
  { id: 'm4', r: 4, name: '菌苔', col: '#9dff3c' },
  { id: 'm5', r: 5, name: '金箔', col: '#ffd24d' },
  { id: 'm6', r: 6, name: '訊號線圈', col: '#b8f5e0' },
  { id: 'm7', r: 7, name: '根鬚', col: '#d9a066' },
  { id: 'm8', r: 8, name: '電容', col: '#7ab8ff' },
  { id: 'm9', r: 9, name: '數據珍珠', col: '#3df2d2' },
  { id: 'm10', r: 10, name: '標籤碎片', col: '#ffffff' },
];
export const MAT = Object.fromEntries(MATS.map((m) => [m.id, m]));
export const MAT_MAX = 9999, SUP_MAX = 99, CARRY = 2;

// 補給品。kind：gen＝一般（哪裡都有效）、ward＝克制藥劑（只在對應區域的關卡生效、也只在那裡消耗）、wb＝世界王戰場專用
// cost：coins＝金幣；any＝任意材料幾個（自動從最多的扣）；mat＝指定材料 [id, 數量]
// b＝加到這一場的加成（同 bonus 欄位）；ward＝擋掉哪些區域異常（機率）
export const SUPPLIES = [
  { id: 's_med', kind: 'gen', name: '急救包', desc: '這一場最大生命 +20%', b: { hp: 0.2 }, cost: { coins: 150, any: 3 } },
  { id: 's_ration', kind: 'gen', name: '能量口糧', desc: '這一場移動速度 +12%', b: { speed: 0.12 }, cost: { coins: 150, any: 3 } },
  { id: 's_stim', kind: 'gen', name: '戰鬥興奮劑', desc: '這一場傷害 +12%', b: { dmg: 0.12 }, cost: { coins: 200, any: 4 } },
  { id: 's_note', kind: 'gen', name: '學習筆記', desc: '這一場撿到的經驗 +30%（升級更快）', b: { xp: 0.3 }, cost: { coins: 150, any: 3 } },
  { id: 's_map', kind: 'gen', name: '尋寶地圖', desc: '這一場結算金幣 +30%、裝備掉寶 +15%', b: { coin: 0.3, drop: 0.15 }, cost: { coins: 120, any: 4 } },
  { id: 's_phoenix', kind: 'gen', name: '復活膠囊', desc: '這一場倒下時自動復活 1 次', b: { revives: 1 }, cost: { coins: 400, any: 8 } },
  { id: 'w1', kind: 'ward', r: 1, name: '反掃描貼紙', desc: '下城區關卡：60% 擋掉標記、緩速', kinds: ['mark', 'slow'], cost: { coins: 80, mat: ['m1', 4] } },
  { id: 'w2', kind: 'ward', r: 2, name: '暖暖包', desc: '冷凍封存庫關卡：60% 擋掉冰面打滑', kinds: ['ice'], cost: { coins: 80, mat: ['m2', 4] } },
  { id: 'w3', kind: 'ward', r: 3, name: '防火凝膠', desc: '焚化熔爐關卡：60% 擋掉燃燒、輸送帶', kinds: ['burn', 'belt'], cost: { coins: 80, mat: ['m3', 4] } },
  { id: 'w4', kind: 'ward', r: 4, name: '解毒血清', desc: '汙染荒地關卡：60% 擋掉中毒、抱住、拖拉', kinds: ['tox', 'hug', 'pull'], cost: { coins: 80, mat: ['m4', 4] } },
  { id: 'w5', kind: 'ward', r: 5, name: '去金漆噴霧', desc: '上城區金庫關卡：60% 擋掉鍍金', kinds: ['gild'], cost: { coins: 80, mat: ['m5', 4] } },
  { id: 'w6', kind: 'ward', r: 6, name: '防風斗篷', desc: '訊號高塔關卡：60% 擋掉風蝕、風箏線、吹飛', kinds: ['wind', 'kite', 'shove'], cost: { coins: 80, mat: ['m6', 4] } },
  { id: 'w7', kind: 'ward', r: 7, name: '護甲油', desc: '地底根系關卡：60% 擋掉碎甲、定身、黏網、流沙', kinds: ['crack', 'root', 'web', 'sand'], cost: { coins: 80, mat: ['m7', 4] } },
  { id: 'w8', kind: 'ward', r: 8, name: '絕緣手套', desc: '電網中樞關卡：60% 擋掉感電', kinds: ['zap'], cost: { coins: 80, mat: ['m8', 4] } },
  { id: 'w9', kind: 'ward', r: 9, name: '防火牆晶片', desc: '數據之海關卡：30% 擋掉所有異常狀態', kinds: ['*'], p: 0.3, cost: { coins: 80, mat: ['m9', 4] } },
  { id: 'w10', kind: 'ward', r: 10, name: '反標籤噴霧', desc: '系統核心關卡：60% 擋掉貼標籤、空白人抓住、錯誤', kinds: ['tag', 'blank', 'err'], cost: { coins: 80, mat: ['m10', 4] } },
  { id: 'b_flag', kind: 'wb', name: '世界王戰旗', desc: '世界王戰場：傷害 +20%', b: { dmg: 0.2 }, cost: { coins: 250, any: 6 } },
  { id: 'b_horn', kind: 'wb', name: '集結號角', desc: '世界王戰場：技能與攻擊冷卻 −12%、移動速度 +10%', b: { cd: 0.12, speed: 0.1 }, cost: { coins: 250, any: 6 } },
];
export const SUP = Object.fromEntries(SUPPLIES.map((s) => [s.id, s]));
export const WARD_P = 0.6;

// 這個補給在這一關有沒有效（也決定開場時要不要消耗）
export function supActive(s, stage) {
  if (!s || !stage) return false;
  if (s.kind === 'wb') return !!stage.wb;
  if (s.kind === 'ward') return !stage.wb && stage.region === s.r;
  return true;
}
// 開場套用：加成加進這一場的 bonus，克制藥劑變成 p.ward[異常種類] = 擋掉的機率
export function applySupplies(p, stage) {
  const list = Array.isArray(p.bonus.sup) ? p.bonus.sup : [];
  for (const id of list.slice(0, CARRY)) {
    const s = SUP[id]; if (!supActive(s, stage)) continue;
    if (s.b) for (const k in s.b) p.bonus[k] = (p.bonus[k] || 0) + s.b[k];
    if (s.kinds) { p.ward = p.ward || {}; for (const k of s.kinds) p.ward[k] = Math.max(p.ward[k] || 0, s.p || WARD_P); }
  }
}
// 捐給前線：每個補給加多少全服進度、削弱首領多少（伺服器也有一份同樣的數字）
export const DONATE = { pts: 0.6, ptsCap: 0.5, weak: 0.01, weakMax: 0.3, perDay: 5 };      // 捐贈加的進度最多到進度條的一半
