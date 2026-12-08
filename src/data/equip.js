// 正式版裝備（v3）。
// 部位 6 格：頭部、上衣、下身、鞋子、飾品（這 5 格是隨機裝備），以及御守（沿用 charms.js 的吊飾，不在這裡）。
// 一件裝備 = 底材（名稱、部位、主屬性、所屬套裝或首領專屬效果）＋ 裝備等級 ＋ 稀有度 ＋ 強化 ＋ 隨機詞綴。
// 背包全帳號共用，同一件裝備每隻角色都能穿。裝備不改變外觀。
// 存檔與網路用的精簡格式（陣列）：[底材 id, 裝備等級, 稀有度 0~4, 強化 0~10, [[詞綴 id, 0~1 擲骰值], ...], 飾品屬性]
import { EL, EL_IDS } from './gear.js';

export const ESLOTS = [
  { id: 'head', name: '頭部', glyph: '頭' },
  { id: 'top', name: '上衣', glyph: '衣' },
  { id: 'pants', name: '下身', glyph: '褲' },
  { id: 'shoes', name: '鞋子', glyph: '鞋' },
  { id: 'acc', name: '飾品', glyph: '飾' },
];
export const ESLOT = Object.fromEntries(ESLOTS.map((s) => [s.id, s]));
export const ESLOT_IDS = ESLOTS.map((s) => s.id);
export const ILV_MAX = 100, ENH_MAX = 10, BAG_MAX = 300;

export const RARITY = [
  { name: '普通', color: '#c9ced8', aff: 0, mul: 1 },
  { name: '精良', color: '#5dff9d', aff: 1, mul: 1.15 },
  { name: '稀有', color: '#5ab8ff', aff: 2, mul: 1.3 },
  { name: '史詩', color: '#b56bff', aff: 3, mul: 1.5 },
  { name: '傳說', color: '#ff9a3c', aff: 4, mul: 1.75 },
];
// 等級係數：1 級 0.36 → 40 級 1
export const lvScale = (lv) => 0.35 + 0.65 * Math.max(1, Math.min(ILV_MAX, lv)) / 40;      // 40 級 = 1 倍；上限提高到 70 後，40 級以下的數值維持不變
export const reqLevel = (lv) => Math.max(1, lv - 5);      // 角色要幾級才能穿
export const enhMul = (e) => 1 + 0.07 * e;                // 強化：主屬性每級 +7%

// ── 數值的去處 ──
// st：和分支的 st 同一套鍵（dmg crit critDmg area hp armor speed cd haste ult dot regenPct heal）
// f ：和分支旗標同一套鍵（bossDmg dodge dr lowDr lifesteal execute killHaste killHeal stunDmg dotDmg fullDmg farDmg minionDmg minionLife berserk）
// b ：只影響結算或帶進場的加成（magnet xp coin drop）
// stat：素質點（str agi vit int luk）
// el：元素（elPow 飾品屬性效果、elAdv 克制傷害、eres 全屬性抗性）
const P = (v) => Math.round(v * 1000) / 10 + '%';
const N = (v) => String(Math.round(v * 10) / 10);
const SEC = (v) => Math.round(v * 10) / 10 + ' 秒';

// 主屬性（40 級、普通、未強化時的數值）
export const MAIN = {
  head: [['st', 'hp', 0.06], ['st', 'cd', 0.03]],
  top: [['st', 'hp', 0.1], ['st', 'armor', 1]],
  pants: [['st', 'armor', 1.2], ['st', 'speed', 0.025]],
  shoes: [['st', 'speed', 0.06], ['f', 'dodge', 0.015]],
  acc: [['st', 'dmg', 0.08], ['el', 'elPow', 0]],      // 飾品：傷害，並把武器轉成飾品的屬性
};

// ── 詞綴：7 類 43 種。lo~hi 是 40 級的數值（等級越低越小；素質點與護甲取整數）──
export const AFFIX_CATS = ['基礎', '攻擊', '防禦', '元素', '流派', '功能', '特殊'];
export const AFFIXES = [
  // 基礎：素質點
  { id: 'str', cat: 0, name: '力量', to: ['stat', 'str'], lo: 2, hi: 6, int: true, fmt: (v) => `力量 +${v}` },
  { id: 'agi', cat: 0, name: '敏捷', to: ['stat', 'agi'], lo: 2, hi: 6, int: true, fmt: (v) => `敏捷 +${v}` },
  { id: 'vit', cat: 0, name: '體質', to: ['stat', 'vit'], lo: 2, hi: 6, int: true, fmt: (v) => `體質 +${v}` },
  { id: 'int', cat: 0, name: '智力', to: ['stat', 'int'], lo: 2, hi: 6, int: true, fmt: (v) => `智力 +${v}` },
  { id: 'luk', cat: 0, name: '幸運', to: ['stat', 'luk'], lo: 2, hi: 6, int: true, fmt: (v) => `幸運 +${v}` },
  // 攻擊
  { id: 'dmg', cat: 1, to: ['st', 'dmg'], lo: 0.03, hi: 0.07, fmt: (v) => `傷害 +${P(v)}` },
  { id: 'haste', cat: 1, to: ['st', 'haste'], lo: 0.03, hi: 0.06, fmt: (v) => `攻擊速度 +${P(v)}` },
  { id: 'crit', cat: 1, to: ['st', 'crit'], lo: 0.02, hi: 0.04, fmt: (v) => `暴擊率 +${P(v)}` },
  { id: 'critDmg', cat: 1, to: ['st', 'critDmg'], lo: 0.08, hi: 0.18, fmt: (v) => `暴擊傷害 +${P(v)}` },
  { id: 'area', cat: 1, to: ['st', 'area'], lo: 0.04, hi: 0.09, fmt: (v) => `攻擊範圍 +${P(v)}` },
  { id: 'boss', cat: 1, to: ['f', 'bossDmg'], lo: 0.05, hi: 0.1, fmt: (v) => `對首領與精英傷害 +${P(v)}` },
  { id: 'full', cat: 1, to: ['f', 'fullDmg'], lo: 0.08, hi: 0.15, fmt: (v) => `對生命 90% 以上的敵人傷害 +${P(v)}` },
  { id: 'far', cat: 1, to: ['f', 'farDmg'], lo: 0.06, hi: 0.12, fmt: (v) => `對遠處敵人傷害 +${P(v)}` },
  // 防禦
  { id: 'hp', cat: 2, to: ['st', 'hp'], lo: 0.04, hi: 0.09, fmt: (v) => `最大生命 +${P(v)}` },
  { id: 'armor', cat: 2, to: ['st', 'armor'], lo: 0.5, hi: 1.5, fmt: (v) => `護甲 +${N(v)}` },
  { id: 'dodge', cat: 2, to: ['f', 'dodge'], lo: 0.01, hi: 0.03, fmt: (v) => `閃避 +${P(v)}` },
  { id: 'dr', cat: 2, to: ['f', 'dr'], lo: 0.02, hi: 0.04, fmt: (v) => `受到的傷害 -${P(v)}` },
  { id: 'regen', cat: 2, to: ['st', 'regenPct'], lo: 0.002, hi: 0.005, fmt: (v) => `每秒回復 ${P(v)} 最大生命` },
  { id: 'lowDr', cat: 2, to: ['f', 'lowDr'], lo: 0.08, hi: 0.15, fmt: (v) => `生命低於 30% 時受到的傷害 -${P(v)}` },
  { id: 'eres', cat: 2, to: ['el', 'eres'], lo: 0.06, hi: 0.14, fmt: (v) => `屬性怪物的傷害與負面效果 -${P(v)}` },
  // 元素
  { id: 'elPow', cat: 3, to: ['el', 'elPow'], lo: 0.1, hi: 0.25, fmt: (v) => `飾品屬性效果 +${P(v)}` },
  { id: 'elAdv', cat: 3, to: ['el', 'elAdv'], lo: 0.03, hi: 0.07, fmt: (v) => `對被克制的屬性怪物傷害 +${P(v)}` },
  { id: 'stunDmg', cat: 3, to: ['f', 'stunDmg'], lo: 0.06, hi: 0.12, fmt: (v) => `對暈眩中的敵人傷害 +${P(v)}` },
  { id: 'dotDmg', cat: 3, to: ['f', 'dotDmg'], lo: 0.06, hi: 0.12, fmt: (v) => `對燃燒、中毒中的敵人傷害 +${P(v)}` },
  // 流派
  { id: 'minionDmg', cat: 4, to: ['f', 'minionDmg'], lo: 0.06, hi: 0.14, fmt: (v) => `召喚物傷害 +${P(v)}` },
  { id: 'minionLife', cat: 4, to: ['f', 'minionLife'], lo: 0.08, hi: 0.16, fmt: (v) => `召喚物持續時間 +${P(v)}` },
  { id: 'heal', cat: 4, to: ['st', 'heal'], lo: 0.06, hi: 0.14, fmt: (v) => `治療與護盾 +${P(v)}` },
  { id: 'dot', cat: 4, to: ['st', 'dot'], lo: 0.06, hi: 0.14, fmt: (v) => `持續傷害 +${P(v)}` },
  // 功能
  { id: 'cd', cat: 5, to: ['st', 'cd'], lo: 0.02, hi: 0.05, fmt: (v) => `技能冷卻 -${P(v)}` },
  { id: 'ult', cat: 5, to: ['st', 'ult'], lo: 0.04, hi: 0.09, fmt: (v) => `寶具充能 +${P(v)}` },
  { id: 'speed', cat: 5, to: ['st', 'speed'], lo: 0.02, hi: 0.05, fmt: (v) => `移動速度 +${P(v)}` },
  { id: 'magnet', cat: 5, to: ['b', 'magnet'], lo: 0.1, hi: 0.25, fmt: (v) => `拾取範圍 +${P(v)}` },
  { id: 'xp', cat: 5, to: ['b', 'xp'], lo: 0.03, hi: 0.07, fmt: (v) => `經驗 +${P(v)}` },
  { id: 'coin', cat: 5, to: ['b', 'coin'], lo: 0.04, hi: 0.1, fmt: (v) => `金幣 +${P(v)}` },
  { id: 'drop', cat: 5, to: ['b', 'drop'], lo: 0.04, hi: 0.1, fmt: (v) => `掉寶率 +${P(v)}` },
  // 特殊：只出現在史詩以上
  { id: 'lifesteal', cat: 6, to: ['f', 'lifesteal'], lo: 0.02, hi: 0.04, fmt: (v) => `吸血 ${P(v)}（每秒最多回 6% 生命）` },
  { id: 'execute', cat: 6, to: ['f', 'execute'], lo: 0.05, hi: 0.08, fmt: (v) => `直接處決生命低於 ${P(v)} 的敵人` },
  { id: 'killHaste', cat: 6, to: ['f', 'killHaste'], lo: 0.08, hi: 0.15, fmt: (v) => `擊殺後 3 秒內攻擊速度 +${P(v)}` },
  { id: 'killHeal', cat: 6, to: ['f', 'killHeal'], lo: 0.004, hi: 0.008, fmt: (v) => `擊殺時回復 ${P(v)} 最大生命` },
  { id: 'berserk', cat: 6, to: ['f', 'berserk'], lo: 0.1, hi: 0.2, fmt: (v) => `生命越低傷害越高（最多 +${P(v)}）` },
  { id: 'xNova', cat: 6, fx: { on: 'kill', k: 'nova', chance: 0.08, cd: 0.6, r: 90, mul: 1.5 }, lo: 0.06, hi: 0.12, fmt: (v) => `擊殺時 ${P(v)} 機率爆炸` },
  { id: 'xChain', cat: 6, fx: { on: 'crit', k: 'chain', chance: 0.15, cd: 0.5, n: 2, mul: 0.6 }, lo: 0.1, hi: 0.2, fmt: (v) => `暴擊時 ${P(v)} 機率放出連鎖閃電` },
  { id: 'xGuard', cat: 6, fx: { on: 'hurt', k: 'shield', cd: 8, pct: 0.06 }, lo: 0.04, hi: 0.08, fmt: (v) => `受傷時獲得 ${P(v)} 生命的護盾（8 秒一次）` },
];
export const AFFIX = Object.fromEntries(AFFIXES.map((a) => [a.id, a]));
// 擲骰值 0~1 → 實際數值（隨等級縮放）
export function affixVal(id, roll, lv) {
  const a = AFFIX[id]; if (!a) return 0;
  const v = (a.lo + (a.hi - a.lo) * Math.max(0, Math.min(1, roll))) * (a.int ? 0.5 + 0.5 * lvScale(lv) : lvScale(lv));
  return a.int ? Math.max(1, Math.round(v)) : v;
}

// ── 套裝：每套 5 件（五個部位），穿 2 件、4 件各觸發一次 ──
// 元素套在該屬性的系列掉落；流派套全章節都會掉
const ESET_NAMES = {
  ice: ['冰甲頭盔', '冰甲胸鎧', '冰甲腿甲', '冰甲戰靴', '冰晶徽章'],
  fire: ['獵龍頭盔', '火龍皮甲', '獵龍護腿', '獵龍長靴', '龍牙項鍊'],
  poison: ['死神兜帽', '瘴氣長袍', '死神綁腿', '死神布靴', '骨鈴'],
  gold: ['武將金盔', '武將金甲', '武將戰裙', '武將金靴', '虎符'],
  wind: ['天狗面具', '天狗羽衣', '天狗袴', '天狗木屐', '羽扇墜'],
  earth: ['忍者頭巾', '大地忍裝', '忍者綁腿', '忍者足袋', '土遁卷軸'],
  thunder: ['雷神頭帶', '太鼓法被', '雷神燈籠褲', '雷神草鞋', '雷鼓墜子'],
};
export const SETS = [
  { id: 'ice', el: 'ice', name: '騎士冰甲', two: '冰屬性抗性 +15%，對火屬性怪物傷害 +6%', four: '每 8 秒凍結身邊的敵人 1 秒',
    s2: { el: { res: 0.15, adv: 0.06 } }, s4: { fx: [{ on: 'tick', k: 'nova', cd: 8, r: 150, mul: 0.5, stun: 1, color: 1 }] } },
  { id: 'fire', el: 'fire', name: '火龍獵人', two: '火屬性抗性 +15%，對毒屬性怪物傷害 +6%', four: '擊殺時留下一片火焰（1 秒一次）',
    s2: { el: { res: 0.15, adv: 0.06 } }, s4: { fx: [{ on: 'kill', k: 'fire', cd: 1, r: 70, dur: 2.5, mul: 0.4 }] } },
  { id: 'poison', el: 'poison', name: '瘴氣死神', two: '毒屬性抗性 +15%，對金屬性怪物傷害 +6%', four: '持續傷害 +20%，對中毒的敵人傷害 +15%',
    s2: { el: { res: 0.15, adv: 0.06 } }, s4: { st: { dot: 0.2 }, f: { dotDmg: 0.15 } } },
  { id: 'gold', el: 'gold', name: '黃金武將', two: '金屬性抗性 +15%，對風屬性怪物傷害 +6%', four: '傷害 +10%，金幣 +10%',
    s2: { el: { res: 0.15, adv: 0.06 } }, s4: { st: { dmg: 0.1 }, b: { coin: 0.1 } } },
  { id: 'wind', el: 'wind', name: '天狗行者', two: '風屬性抗性 +15%，對土屬性怪物傷害 +6%', four: '移動速度 +8%，閃避 +4%',
    s2: { el: { res: 0.15, adv: 0.06 } }, s4: { st: { speed: 0.08 }, f: { dodge: 0.04 } } },
  { id: 'earth', el: 'earth', name: '大地忍者', two: '土屬性抗性 +15%，對雷屬性怪物傷害 +6%', four: '護甲 +2，受傷時 15% 機率震開周圍的敵人',
    s2: { el: { res: 0.15, adv: 0.06 } }, s4: { st: { armor: 2 }, fx: [{ on: 'hurt', k: 'nova', chance: 0.15, cd: 1.5, r: 130, mul: 1, kb: 300 }] } },
  { id: 'thunder', el: 'thunder', name: '雷神太鼓', two: '雷屬性抗性 +15%，對冰屬性怪物傷害 +6%', four: '暴擊時放出連鎖閃電，跳 3 個敵人',
    s2: { el: { res: 0.15, adv: 0.06 } }, s4: { fx: [{ on: 'crit', k: 'chain', chance: 1, cd: 0.5, n: 3, mul: 0.4 }] } },
  { id: 'hunter', type: '輸出', name: '獵首者', two: '傷害 +6%', four: '暴擊傷害 +25%，對首領與精英傷害 +10%',
    s2: { st: { dmg: 0.06 } }, s4: { st: { critDmg: 0.25 }, f: { bossDmg: 0.1 } }, names: ['獵首者面罩', '獵首者風衣', '獵首者長褲', '獵首者靴', '獵首者勳章'] },
  { id: 'siege', type: '範圍', name: '破城者', two: '攻擊範圍 +8%', four: '擊殺時 20% 機率引發爆炸',
    s2: { st: { area: 0.08 } }, s4: { fx: [{ on: 'kill', k: 'nova', chance: 0.2, cd: 0.4, r: 100, mul: 1.6 }] }, names: ['破城者頭盔', '破城者胸甲', '破城者護腿', '破城者鐵靴', '破城者火藥袋'] },
  { id: 'warden', type: '控場', name: '鎮壓者', two: '對暈眩中的敵人傷害 +10%', four: '每 10 秒暈眩身邊的敵人 0.8 秒',
    s2: { f: { stunDmg: 0.1 } }, s4: { fx: [{ on: 'tick', k: 'nova', cd: 10, r: 170, mul: 0.6, stun: 0.8, color: 2 }] }, names: ['鎮壓者頭盔', '鎮壓者制服', '鎮壓者長褲', '鎮壓者短靴', '鎮壓者警哨'] },
  { id: 'bastion', type: '坦', name: '鋼鐵堡壘', two: '最大生命 +8%', four: '受到的傷害 -5%，受傷時獲得 5% 生命的護盾（6 秒一次）',
    s2: { st: { hp: 0.08 } }, s4: { f: { dr: 0.05 }, fx: [{ on: 'hurt', k: 'shield', cd: 6, pct: 0.05 }] }, names: ['堡壘鐵盔', '堡壘重鎧', '堡壘腿甲', '堡壘鐵靴', '堡壘鉚釘環'] },
  { id: 'legion', type: '召喚', name: '百鬼夜行', two: '召喚物傷害 +12%', four: '召喚物傷害再 +15%，持續時間 +30%',
    s2: { f: { minionDmg: 0.12 } }, s4: { f: { minionDmg: 0.15, minionLife: 0.3 } }, names: ['百鬼面具', '百鬼羽織', '百鬼袴', '百鬼草履', '百鬼燈籠'] },
  { id: 'sunny', type: '支援', name: '暖陽', two: '治療與護盾 +12%', four: '每 12 秒幫附近的隊友（含自己）回復 6% 生命',
    s2: { st: { heal: 0.12 } }, s4: { fx: [{ on: 'tick', k: 'heal', cd: 12, pct: 0.06, team: 360 }] }, names: ['暖陽遮陽帽', '暖陽圍裙', '暖陽短褲', '暖陽涼鞋', '暖陽向日葵胸針'] },
  // ── 正式版地圖套裝：每張地圖一套，只在那張地圖的關卡掉落 ──
  { id: 'r1alley', region: 1, map: 'alley', name: '後巷野貓', two: '移動速度 +6%，閃避 +3%', four: '移動中傷害 +12%，擊殺時回復 0.5% 生命',
    s2: { st: { speed: 0.06 }, f: { dodge: 0.03 } }, s4: { f: { moveDmg: 0.12, killHeal: 0.005 } }, names: ['野貓耳帽', '野貓連帽外套', '野貓工作短褲', '野貓球鞋', '野貓鈴鐺項圈'] },
  { id: 'r1arena', region: 1, map: 'arena', name: '地下拳手', two: '最大生命 +8%，護甲 +1', four: '擊殺時傷害 +2%，最多疊 10 層（8 秒）',
    s2: { st: { hp: 0.08, armor: 1 } }, s4: { fx: [{ on: 'kill', k: 'stack', cd: 0, max: 10, t: 8, dmg: 0.02 }] }, names: ['拳手頭套', '拳擊背心', '拳手短褲', '拳擊鞋', '冠軍拳套吊墜'] },
  { id: 'r1plaza', region: 1, map: 'plaza', name: '反審查', two: '技能冷卻 -5%', four: '每 9 秒放出一圈廣播衝擊波，暈眩身邊的敵人 0.6 秒',
    s2: { st: { cd: 0.05 } }, s4: { fx: [{ on: 'tick', k: 'nova', cd: 9, r: 170, mul: 1, stun: 0.6, color: 2 }] }, names: ['廣播耳罩', '反審查風衣', '條碼迷彩褲', '霓虹滑板鞋', '撕下的標籤吊飾'] },
  { id: 'r2cold', region: 2, map: 'cold', name: '冷凍搬運工', two: '最大生命 +8%，受到的傷害 -3%', four: '每 8 秒放出一圈寒氣，凍結身邊的敵人 1 秒',
    s2: { st: { hp: 0.08 }, f: { dr: 0.03 } }, s4: { fx: [{ on: 'tick', k: 'nova', cd: 8, r: 150, mul: 0.6, stun: 1, color: 1 }] }, names: ['冷凍工毛帽', '搬運工羽絨衣', '保冷工作褲', '冷凍庫防滑靴', '叉車鑰匙圈'] },
  { id: 'r2vault', region: 2, map: 'vault', name: '冰晶檔案', two: '技能冷卻 -5%，暴擊率 +3%', four: '暴擊時 20% 機率凍結周圍的敵人 0.5 秒',
    s2: { st: { cd: 0.05, crit: 0.03 } }, s4: { fx: [{ on: 'crit', k: 'nova', chance: 0.2, cd: 1, r: 100, mul: 0.8, stun: 0.5, color: 1 }] }, names: ['索引員冰冠', '檔案員長袍', '歸檔員長褲', '資料庫拖鞋', '冰晶索引卡'] },
  { id: 'r2core', region: 2, map: 'core', name: '解凍者', two: '最大生命 +6%，治療與護盾 +8%', four: '受傷時獲得 6% 生命的護盾（6 秒一次）；生命低於 30% 時受到的傷害 -20%',
    s2: { st: { hp: 0.06, heal: 0.08 } }, s4: { f: { lowDr: 0.2 }, fx: [{ on: 'hurt', k: 'shield', cd: 6, pct: 0.06 }] }, names: ['前代圍巾帽', '解凍者大衣', '封存庫戰術褲', '冰原行軍靴', '冷凍艙封條吊飾'] },
  { id: 'r4ash', region: 4, map: 'ash', name: '拾荒者', two: '移動速度 +5%，撿取範圍 +15%', four: '擊殺時 12% 機率揚起一團灰燼毒霧（3 秒），持續傷害並緩速敵人',
    s2: { st: { speed: 0.05, magnet: 0.15 } }, s4: { fx: [{ on: 'kill', k: 'cloud', chance: 0.12, cd: 0.5, r: 100, dur: 3, mul: 0.5 }] }, names: ['拾荒者防塵面罩', '灰燼斗篷', '補丁工作褲', '廢輪胎涼鞋', '加油站鑰匙圈'] },
  { id: 'r4swamp', region: 4, map: 'swamp', name: '沼澤行者', two: '最大生命 +6%，護甲 +1', four: '受傷時 20% 機率在腳下冒出一片毒沼（4 秒），緩速並腐蝕周圍的敵人',
    s2: { st: { hp: 0.06, armor: 1 } }, s4: { fx: [{ on: 'hurt', k: 'cloud', chance: 0.2, cd: 2, r: 130, dur: 4, mul: 0.6 }] }, names: ['蘆葦草帽', '防水連身雨衣', '涉水長褲', '沼澤長筒靴', '青蛙骨吊飾'] },
  { id: 'r4tower', region: 4, map: 'tower', name: '淨水工', two: '傷害 +5%，治療與護盾 +6%', four: '每 7 秒放出一圈淨化水環，傷害並緩速周圍的敵人；對首領與精英傷害 +8%',
    s2: { st: { dmg: 0.05, heal: 0.06 } }, s4: { f: { bossDmg: 0.08 }, fx: [{ on: 'tick', k: 'nova', cd: 7, r: 170, mul: 1.4, color: 1 }] }, names: ['淨水工防毒面具', '防護工作服', '防水吊帶褲', '絕緣工作靴', '閥門鑰匙'] },
  { id: 'r5blvd', region: 5, map: 'blvd', name: '名流', two: '金幣 +15%，移動速度 +4%', four: '擊殺時 10% 機率灑出一圈金幣雨，砸傷周圍的敵人；對首領與精英傷害 +6%',
    s2: { st: { speed: 0.04 }, b: { coin: 0.15 } }, s4: { f: { bossDmg: 0.06 }, fx: [{ on: 'kill', k: 'meteor', chance: 0.1, cd: 0.6, r: 120, mul: 1.6 }] }, names: ['名流禮帽', '燕尾晚禮服', '絲絨西裝褲', '漆皮紳士鞋', '鑽石袖扣'] },
  { id: 'r5auction', region: 5, map: 'auction', name: '收藏家', two: '暴擊率 +4%，掉寶率 +8%', four: '暴擊時 18% 機率落槌，砸暈周圍的敵人 0.5 秒',
    s2: { st: { crit: 0.04 }, b: { drop: 0.08 } }, s4: { fx: [{ on: 'crit', k: 'meteor', chance: 0.18, cd: 0.9, r: 120, mul: 1.8, stun: 0.5 }] }, names: ['收藏家單片眼鏡', '拍賣會絲絨外套', '鑑定師長褲', '展示廳皮鞋', '第 47 號拍品牌'] },
  { id: 'r5bank', region: 5, map: 'bank', name: '保全', two: '最大生命 +6%，護甲 +1', four: '受傷時獲得 7% 生命的護盾（7 秒一次）；每 9 秒放出一圈金庫衝擊波，擊退周圍的敵人',
    s2: { st: { hp: 0.06, armor: 1 } }, s4: { fx: [{ on: 'hurt', k: 'shield', cd: 7, pct: 0.07 }, { on: 'tick', k: 'nova', cd: 9, r: 170, mul: 1.2, kb: 380, color: 2 }] }, names: ['保全頭盔', '防彈西裝背心', '金庫守衛褲', '防滑巡邏靴', '金庫鑰匙卡'] },
  { id: 'r6antenna', region: 6, map: 'antenna', name: '天線工', two: '移動速度 +5%，技能冷卻 -5%', four: '擊殺時 12% 機率放出一道電弧，在敵人之間彈跳 3 次；暴擊率 +4%',
    s2: { st: { speed: 0.05, cd: 0.05 } }, s4: { st: { crit: 0.04 }, fx: [{ on: 'kill', k: 'chain', chance: 0.12, cd: 0.4, n: 3, mul: 0.7 }] }, names: ['天線工安全帽', '高空作業背心', '攀爬吊帶褲', '鐵塔防滑靴', '訊號接收器吊飾'] },
  { id: 'r6radio', region: 6, map: 'radio', name: '播音員', two: '技能冷卻 -6%，治療與護盾 +6%', four: '每 6 秒放出一圈音波，擊退並傷害周圍的敵人；擊殺時 8% 機率大招充能 +3%',
    s2: { st: { cd: 0.06, heal: 0.06 } }, s4: { fx: [{ on: 'tick', k: 'nova', cd: 6, r: 170, mul: 1.3, kb: 360, color: 3 }, { on: 'kill', k: 'ult', chance: 0.08, cd: 0.5, amt: 0.03 }] }, names: ['播音員耳機', '錄音室針織衫', '主控台工作褲', '隔音地毯拖鞋', '老式麥克風吊飾'] },
  { id: 'r6spire', region: 6, map: 'spire', name: '追風者', two: '移動速度 +6%，閃避 +3%', four: '受傷時 15% 機率捲起旋風，震開並傷害周圍的敵人；對首領與精英傷害 +8%',
    s2: { st: { speed: 0.06 }, f: { dodge: 0.03 } }, s4: { f: { bossDmg: 0.08 }, fx: [{ on: 'hurt', k: 'nova', chance: 0.15, cd: 1.5, r: 150, mul: 1.6, kb: 340, color: 3 }] }, names: ['追風護目鏡', '防風衝鋒衣', '輕量登山褲', '尖塔攀登鞋', '風向儀吊飾'] },
  { id: 'r7subway', region: 7, map: 'subway', name: '礦工', two: '護甲 +1，最大生命 +5%', four: '擊殺時 12% 機率引發落石，砸傷並暈眩周圍的敵人 0.4 秒；受到的傷害 -4%',
    s2: { st: { armor: 1, hp: 0.05 } }, s4: { f: { dr: 0.04 }, fx: [{ on: 'kill', k: 'meteor', chance: 0.12, cd: 0.5, r: 110, mul: 1.6, stun: 0.4 }] }, names: ['礦工頭燈帽', '礦坑工作服', '耐磨吊帶褲', '鋼頭礦工靴', '鐵道號誌燈'] },
  { id: 'r7ruins', region: 7, map: 'ruins', name: '館員', two: '技能冷卻 -5%，掉寶率 +8%', four: '每 8 秒獲得 6% 生命的護盾；暴擊時 15% 機率翻出書頁，在敵人之間彈跳 3 次',
    s2: { st: { cd: 0.05 }, b: { drop: 0.08 } }, s4: { fx: [{ on: 'tick', k: 'shield', cd: 8, pct: 0.06 }, { on: 'crit', k: 'chain', chance: 0.15, cd: 0.5, n: 3, mul: 0.6 }] }, names: ['館員圓框眼鏡', '圖書館羊毛背心', '燈芯絨長褲', '安靜軟底鞋', '舊城借書證'] },
  { id: 'r7root', region: 7, map: 'rootheart', name: '根語者', two: '最大生命 +6%，屬性抗性 +6%', four: '受傷時 15% 機率讓根刺破土，暈眩周圍的敵人 0.5 秒；每 8 秒替附近隊友恢復 4% 生命；對首領與精英傷害 +6%',
    s2: { st: { hp: 0.06 }, el: { eres: 0.06 } }, s4: { f: { bossDmg: 0.06 }, fx: [{ on: 'hurt', k: 'nova', chance: 0.15, cd: 1.5, r: 150, mul: 1.6, stun: 0.5 }, { on: 'tick', k: 'heal', cd: 8, pct: 0.04, team: 220 }] }, names: ['苔蘚花冠', '古樹皮護甲', '根鬚綁腿', '苔蘚軟靴', '發光種子吊墜'] },
  { id: 'r8sub', region: 8, map: 'substation', name: '電工', two: '傷害 +5%，屬性抗性 +6%', four: '擊殺時 12% 機率降下落雷，電暈周圍的敵人 0.4 秒；移動中傷害 +6%',
    s2: { st: { dmg: 0.05 }, el: { eres: 0.06 } }, s4: { f: { moveDmg: 0.06 }, fx: [{ on: 'kill', k: 'meteor', chance: 0.12, cd: 0.5, r: 110, mul: 1.6, stun: 0.4, bolt: 1 }] }, names: ['電工安全帽', '絕緣工作服', '電工工具褲', '絕緣膠鞋', '驗電筆吊飾'] },
  { id: 'r8server', region: 8, map: 'serverfarm', name: '機房管理員', two: '技能冷卻 -5%，暴擊率 +4%', four: '暴擊時 15% 機率放出電流，在敵人之間彈跳 4 次；每 8 秒獲得 6% 生命的護盾',
    s2: { st: { cd: 0.05, crit: 0.04 } }, s4: { fx: [{ on: 'crit', k: 'chain', chance: 0.15, cd: 0.5, n: 4, mul: 0.6 }, { on: 'tick', k: 'shield', cd: 8, pct: 0.06 }] }, names: ['降噪耳機', '機房連帽外套', '多口袋工作褲', '防靜電拖鞋', '機房門禁卡'] },
  { id: 'r8core', region: 8, map: 'reactor', name: '斷電者', two: '最大生命 +6%，護甲 +1', four: '受傷時 15% 機率放出電磁脈衝，暈眩周圍的敵人 0.5 秒；擊殺時 8% 機率大招充能 +3%；對首領與精英傷害 +6%',
    s2: { st: { hp: 0.06, armor: 1 } }, s4: { f: { bossDmg: 0.06 }, fx: [{ on: 'hurt', k: 'nova', chance: 0.15, cd: 1.5, r: 150, mul: 1.6, stun: 0.5 }, { on: 'kill', k: 'ult', chance: 0.08, cd: 0.5, amt: 0.03 }] }, names: ['斷電者護目鏡', '絕緣防護甲', '高壓護腿', '接地長靴', '燒斷的保險絲'] },
  { id: 'r9diver', region: 9, map: 'shallows', name: '潛水員', two: '移動速度 +5%，最大生命 +5%', four: '每 7 秒吐出一圈資料氣泡，震開並傷害周圍的敵人；受到的傷害 -4%',
    s2: { st: { speed: 0.05, hp: 0.05 } }, s4: { f: { dr: 0.04 }, fx: [{ on: 'tick', k: 'nova', cd: 7, r: 170, mul: 1.6, kb: 300 }] }, names: ['像素潛水頭盔', '資料潛水衣', '防水潛水褲', '位元蛙鞋', '氧氣瓶吊飾'] },
  { id: 'r9arch', region: 9, map: 'echosea', name: '資料考古學家', two: '掉寶率 +8%，暴擊率 +4%', four: '暴擊時 15% 機率挖出舊資料，在敵人之間彈跳 4 次；擊殺時 8% 機率大招充能 +3%',
    s2: { st: { crit: 0.04 }, b: { drop: 0.08 } }, s4: { fx: [{ on: 'crit', k: 'chain', chance: 0.15, cd: 0.5, n: 4, mul: 0.6 }, { on: 'kill', k: 'ult', chance: 0.08, cd: 0.5, amt: 0.03 }] }, names: ['考古探照頭燈', '多口袋考古背心', '耐磨田野褲', '沙地考古靴', '修復用小刷子'] },
  { id: 'r9echo', region: 9, map: 'trench', name: '回聲', two: '傷害 +5%，技能冷卻 -5%', four: '受傷時 15% 機率放出回聲，暈眩周圍的敵人 0.5 秒；每 8 秒獲得 6% 生命的護盾；對首領與精英傷害 +6%',
    s2: { st: { dmg: 0.05, cd: 0.05 } }, s4: { f: { bossDmg: 0.06 }, fx: [{ on: 'hurt', k: 'nova', chance: 0.15, cd: 1.5, r: 150, mul: 1.6, stun: 0.5 }, { on: 'tick', k: 'shield', cd: 8, pct: 0.06 }] }, names: ['鏡面頭冠', '回聲長袍', '殘影護腿', '倒影長靴', '鏡片吊墜'] },
  { id: 'r10free', region: 10, map: 'corridor', name: '無標籤者', two: '最大生命 +6%，移動速度 +4%', four: '被貼上標籤時 30% 機率當場撕掉；每 8 秒獲得 6% 生命的護盾',
    s2: { st: { hp: 0.06, speed: 0.04 } }, s4: { f: { untag: 0.3 }, fx: [{ on: 'tick', k: 'shield', cd: 8, pct: 0.06 }] }, names: ['空白頭巾', '無標籤外套', '撕痕工作褲', '白色跑鞋', '撕下的標籤吊飾'] },
  { id: 'r10sort', region: 10, map: 'factory', name: '分類員', two: '傷害 +5%，暴擊率 +4%', four: '暴擊時 15% 機率蓋下印章，在敵人之間彈跳 4 次；擊殺時 8% 機率大招充能 +3%',
    s2: { st: { dmg: 0.05, crit: 0.04 } }, s4: { fx: [{ on: 'crit', k: 'chain', chance: 0.15, cd: 0.5, n: 4, mul: 0.6 }, { on: 'kill', k: 'ult', chance: 0.08, cd: 0.5, amt: 0.03 }] }, names: ['分類員帽', '標籤工作服', '多袋分類褲', '防滑工作鞋', '條碼掃描器'] },
  { id: 'r10err', region: 10, map: 'heart', name: '錯誤', two: '傷害 +6%，技能冷卻 -5%', four: '受傷時 15% 機率爆出亂碼，暈眩周圍的敵人 0.5 秒；對首領與精英傷害 +8%；擊殺時 10% 機率恢復 2% 生命',
    s2: { st: { dmg: 0.06, cd: 0.05 } }, s4: { f: { bossDmg: 0.08 }, fx: [{ on: 'hurt', k: 'nova', chance: 0.15, cd: 1.5, r: 160, mul: 1.8, stun: 0.5 }, { on: 'kill', k: 'heal', chance: 0.1, cd: 1, pct: 0.02 }] }, names: ['亂碼頭盔', '錯誤代碼外套', '故障護腿', '跳針長靴', '紅色驚嘆號吊飾'] },
  { id: 'r3belt', region: 3, map: 'belt', name: '產線工人', two: '傷害 +5%，移動速度 +4%', four: '擊殺時 12% 機率引爆燃料，炸傷並燒傷周圍的敵人',
    s2: { st: { dmg: 0.05, speed: 0.04 } }, s4: { fx: [{ on: 'kill', k: 'nova', chance: 0.12, cd: 0.4, r: 110, mul: 1.5, burn: 1 }] }, names: ['產線安全帽', '燃料工連身服', '防火工作褲', '鋼頭工作靴', '產線識別證'] },
  { id: 'r3forge', region: 3, map: 'forge', name: '鍛造師', two: '護甲 +1，暴擊傷害 +10%', four: '暴擊時 20% 機率敲出火焰震波，燒傷並暈眩周圍的敵人 0.4 秒',
    s2: { st: { armor: 1, critDmg: 0.1 } }, s4: { fx: [{ on: 'crit', k: 'nova', chance: 0.2, cd: 0.8, r: 120, mul: 1.2, stun: 0.4, burn: 1 }] }, names: ['鍛造護目鏡', '皮革鍛造圍裙', '耐熱護腿', '鐵砧戰靴', '小鐵鎚吊飾'] },
  { id: 'r3furnace', region: 3, map: 'furnace', name: '熄火者', two: '最大生命 +6%，傷害 +5%', four: '每 6 秒在腳下燃起一片火焰（4 秒）；對首領與精英傷害 +8%',
    s2: { st: { hp: 0.06, dmg: 0.05 } }, s4: { f: { bossDmg: 0.08 }, fx: [{ on: 'tick', k: 'fire', cd: 6, r: 110, dur: 4, mul: 0.5 }] }, names: ['熄火者頭巾', '爐心防火衣', '灰燼長褲', '爐頂行軍靴', '熄滅的火種吊飾'] },
];
export const SET = Object.fromEntries(SETS.map((s) => [s.id, s]));

// ── 底材 ──
// loose：散件（每件自帶一條固定詞綴）；set：套裝件；unique：首領專屬（固定效果＋隨機詞綴，必定史詩以上）
const LOOSE = {
  head: [['安全帽', 'armor'], ['棒球帽', 'crit'], ['毛線帽', 'hp'], ['電競耳機', 'cd'], ['運動頭帶', 'haste'], ['墨鏡', 'critDmg'], ['狐狸面具', 'dodge'], ['紙王冠', 'luk']],
  top: [['連帽衫', 'hp'], ['皮夾克', 'armor'], ['運動外套', 'speed'], ['廚師服', 'heal'], ['防彈背心', 'dr'], ['花襯衫', 'coin'], ['實驗袍', 'int'], ['道袍', 'ult']],
  pants: [['工作褲', 'armor'], ['運動褲', 'speed'], ['牛仔褲', 'hp'], ['迷彩褲', 'dodge'], ['海灘短褲', 'haste'], ['戰術褲', 'area'], ['西裝褲', 'boss'], ['睡褲', 'regen']],
  shoes: [['球鞋', 'speed'], ['夾腳拖', 'luk'], ['釘鞋', 'dmg'], ['雨鞋', 'eres'], ['皮靴', 'armor'], ['滑板鞋', 'haste'], ['高跟鞋', 'critDmg'], ['布鞋', 'dodge']],
  acc: [['骷髏項鍊', 'dmg'], ['銀戒指', 'crit'], ['機械錶', 'cd'], ['錢包鍊', 'coin'], ['幸運手環', 'luk'], ['耳環', 'critDmg'], ['狗牌', 'hp'], ['念珠', 'heal']],
};
// 首領專屬：[章, 部位, 名稱, 飾品屬性, 固定詞綴 {st,f,b,el}, 特效 fx, 說明]
const UNIQ = [
  [1, 'head', '垃圾王的鐵桶盔', '', { st: { armor: 1 } }, [{ on: 'hurt', k: 'nova', chance: 0.2, cd: 2, r: 130, mul: 1.5, kb: 260 }], '受傷時 20% 機率爆出垃圾，炸開周圍的敵人'],
  [2, 'top', '冠軍腰帶背心', '', {}, [{ on: 'kill', k: 'stack', cd: 0, max: 10, t: 8, dmg: 0.03 }], '擊殺時傷害 +3%，最多疊 10 層（8 秒）'],
  [3, 'acc', '零與一的晶片', 'thunder', { st: { cd: 0.04 } }, [{ on: 'crit', k: 'chain', chance: 0.25, cd: 0.4, n: 4, mul: 0.5 }], '暴擊時 25% 機率放出跳 4 次的連鎖閃電'],
  [4, 'shoes', '斷橋飛車靴', '', { f: { moveDmg: 0.12 } }, [], '移動中傷害 +12%'],
  [5, 'pants', '沙蟲甲褲', '', {}, [{ on: 'tick', k: 'shield', cd: 10, pct: 0.08 }], '每 10 秒獲得 8% 生命的護盾'],
  [6, 'acc', '墜星碎片', 'fire', {}, [{ on: 'kill', k: 'meteor', chance: 0.15, cd: 0.8, r: 120, mul: 3 }], '擊殺時 15% 機率召喚隕石落下'],
  [7, 'top', '船長大衣', '', { f: { lowDr: 0.25 } }, [], '生命低於 30% 時受到的傷害 -25%'],
  [8, 'head', '冰晶礦燈', '', {}, [{ on: 'tick', k: 'nova', cd: 8, r: 140, mul: 0.5, stun: 1, color: 1 }], '每 8 秒凍結身邊的敵人 1 秒'],
  [9, 'acc', '極光之心', 'ice', { el: { elPow: 0.4 }, st: { cd: 0.06 } }, [], '飾品屬性效果 +40%，技能冷卻 -6%'],
  [10, 'shoes', '蠻牛蹄靴', '', {}, [{ on: 'kill', k: 'fire', chance: 0.12, cd: 0.8, r: 80, dur: 3, mul: 0.5 }], '擊殺時 12% 機率踩出一片火焰'],
  [11, 'acc', '蠍尾毒針', 'poison', { f: { dotDmg: 0.2 } }, [], '對燃燒、中毒中的敵人傷害 +20%'],
  [12, 'top', '炎龍鱗甲', '', {}, [{ on: 'hurt', k: 'nova', chance: 0.25, cd: 1.5, r: 140, mul: 1.8, burn: 1 }], '受傷時 25% 機率噴出龍炎燒傷周圍的敵人'],
  [13, 'pants', '泥沼蛙皮褲', '', { st: { regenPct: 0.006 } }, [{ on: 'hurt', k: 'heal', chance: 0.1, cd: 2, pct: 0.03 }], '每秒回復 0.6% 生命；受傷時 10% 機率回復 3%'],
  [14, 'head', '母菇帽', '', {}, [{ on: 'kill', k: 'cloud', chance: 0.12, cd: 0.8, r: 90, dur: 3, mul: 0.35 }], '擊殺時 12% 機率噴出一團毒孢子'],
  [15, 'acc', '瘟疫鐘', 'poison', { st: { dot: 0.25 } }, [], '持續傷害 +25%'],
  [16, 'shoes', '金牌樓靴', '', { b: { coin: 0.12, drop: 0.1 } }, [], '金幣 +12%，掉寶率 +10%'],
  [17, 'top', '兵俑陶甲', '', { st: { armor: 2 } }, [{ on: 'hurt', k: 'invuln', chance: 0.1, cd: 8, t: 1 }], '護甲 +2；受傷時 10% 機率 1 秒無敵（8 秒一次）'],
  [18, 'acc', '黃金王印', 'gold', { st: { dmg: 0.12 }, f: { bossDmg: 0.12 } }, [], '傷害 +12%，對首領與精英傷害 +12%'],
  [19, 'shoes', '大鵬羽靴', '', { st: { speed: 0.08 }, f: { dodge: 0.05 } }, [], '移動速度 +8%，閃避 +5%'],
  [20, 'head', '風車頭巾', '', {}, [{ on: 'tick', k: 'nova', cd: 6, r: 160, mul: 1.2, kb: 320, color: 3 }], '每 6 秒捲起一圈旋風，吹開周圍的敵人'],
  [21, 'acc', '天狗團扇', 'wind', {}, [{ on: 'kill', k: 'cdr', chance: 0.1, cd: 0.3, sec: 1 }], '擊殺時 10% 機率技能冷卻 -1 秒'],
  [22, 'pants', '龜甲護腿', '', { f: { dr: 0.06 } }, [{ on: 'hurt', k: 'shield', cd: 5, pct: 0.06 }], '受到的傷害 -6%；受傷時獲得 6% 生命的護盾（5 秒一次）'],
  [23, 'head', '忍者頭帶', '', { st: { crit: 0.06, critDmg: 0.2 } }, [], '暴擊率 +6%，暴擊傷害 +20%'],
  [24, 'top', '天守鎧', '', { st: { hp: 0.15 }, f: { bossDmg: 0.08 } }, [], '最大生命 +15%，對首領與精英傷害 +8%'],
  [25, 'acc', '雷鼓槌', 'thunder', {}, [{ on: 'tick', k: 'chain', cd: 7, n: 3, mul: 1.2, self: 1 }], '每 7 秒用雷擊打周圍 3 個敵人'],
  [26, 'shoes', '避雷針靴', '', {}, [{ on: 'kill', k: 'ult', chance: 0.15, cd: 0.2, amt: 0.03 }], '擊殺時 15% 機率寶具充能 +3%'],
  [27, 'acc', '雷神之錘', 'thunder', {}, [{ on: 'crit', k: 'meteor', chance: 0.3, cd: 0.5, r: 100, mul: 2.5, stun: 0.3, bolt: 1 }], '暴擊時 30% 機率落雷，暈眩敵人'],
];

// ── 正式版區域裝備 ──
// 區域散件：每區 5 部位 × 4 款新的（加上上面 40 件通用散件，等於每區每部位 12 款），只在該區掉落
const R_LOOSE = {
  1: {
    head: [['巡邏機護目鏡', 'crit'], ['路錐頭盔', 'armor'], ['霓虹貓耳', 'speed'], ['條碼頭巾', 'xp']],
    top: [['外送員背心', 'speed'], ['便利商店制服', 'coin'], ['鐵捲門護甲', 'dr'], ['螢光夜跑外套', 'magnet']],
    pants: [['垃圾袋雨褲', 'eres'], ['執法隊制式褲', 'armor'], ['格鬥短褲', 'dmg'], ['賭場西裝褲', 'drop']],
    shoes: [['外送員球鞋', 'speed'], ['停車場拖鞋', 'luk'], ['霓虹發光鞋', 'haste'], ['鐵釘戰靴', 'critDmg']],
    acc: [['撕下的錯誤標籤', 'dmg'], ['籌碼耳環', 'coin'], ['便利商店會員卡', 'drop'], ['無人機零件吊飾', 'cd']],
  },
  2: {
    head: [['冷凍工安全帽', 'armor'], ['霜凍護目鏡', 'crit'], ['毛絨耳罩', 'hp'], ['出風口面罩', 'cd']],
    top: [['保冷羽絨衣', 'hp'], ['冷凍庫工作服', 'dr'], ['碎冰狼毛披肩', 'speed'], ['結霜伺服器背心', 'area']],
    pants: [['防寒工作褲', 'armor'], ['雪地迷彩褲', 'dodge'], ['冰甲護膝褲', 'eres'], ['索引員工作褲', 'xp']],
    shoes: [['冰爪靴', 'speed'], ['雪球鞋', 'haste'], ['防滑雪靴', 'luk'], ['碎冰鞋', 'critDmg']],
    acc: [['冷凍庫通行證', 'drop'], ['冰晶蟲琥珀', 'crit'], ['前代 UNTAG 徽章', 'dmg'], ['結霜檔案夾吊飾', 'cd']],
  },
  3: {
    head: [['焊接面罩', 'armor'], ['煤灰護目鏡', 'crit'], ['防火頭巾', 'eres'], ['爐工安全帽', 'hp']],
    top: [['石綿防火衣', 'dr'], ['燃料桶背帶', 'dmg'], ['鍛造皮圍裙', 'armor'], ['煙囪清潔工外套', 'magnet']],
    pants: [['耐熱工作褲', 'eres'], ['鏈條護腿', 'armor'], ['熔渣迷彩褲', 'dodge'], ['產線吊帶褲', 'xp']],
    shoes: [['鋼頭安全鞋', 'armor'], ['輸送帶滑行鞋', 'haste'], ['隔熱靴', 'speed'], ['鐵釘戰靴', 'critDmg']],
    acc: [['燒剩的標籤', 'dmg'], ['火星蟲琥珀', 'crit'], ['熔爐通行牌', 'drop'], ['煤炭幸運符', 'luk']],
  },
  4: {
    head: [['防毒面具', 'eres'], ['拾荒頭巾', 'magnet'], ['護目防塵鏡', 'crit'], ['蚊帳斗笠', 'dodge']],
    top: [['橡膠防護衣', 'dr'], ['廢料桶背架', 'dmg'], ['灰燼斗篷', 'hp'], ['補丁皮夾克', 'armor']],
    pants: [['涉水褲', 'eres'], ['輪胎護膝', 'armor'], ['迷彩工作褲', 'dodge'], ['多口袋拾荒褲', 'xp']],
    shoes: [['雨鞋', 'armor'], ['廢胎跑鞋', 'speed'], ['沼澤蹼鞋', 'haste'], ['鐵釘鞋底', 'critDmg']],
    acc: [['生鏽的閥門', 'dmg'], ['毒蛙琥珀', 'crit'], ['加油站集點卡', 'drop'], ['四葉幸運草（變異）', 'luk']],
  },
  5: {
    head: [['貴賓耳麥', 'cd'], ['金框墨鏡', 'crit'], ['羽毛禮帽', 'luk'], ['天使光環髮箍', 'hp']],
    top: [['香檳金禮服', 'coin'], ['保鑣西裝', 'dr'], ['鍍金胸甲', 'armor'], ['拍賣師燕尾服', 'area']],
    pants: [['絲絨長褲', 'dodge'], ['金線西裝褲', 'dmg'], ['保全制服褲', 'armor'], ['收藏家馬褲', 'xp']],
    shoes: [['紅底高跟鞋', 'critDmg'], ['金扣樂福鞋', 'speed'], ['大理石舞鞋', 'haste'], ['金庫防滑靴', 'eres']],
    acc: [['黑卡', 'drop'], ['金條吊墜', 'dmg'], ['拍賣號碼牌', 'luk'], ['名牌包吊飾', 'magnet']],
  },
  6: {
    head: [['天線頭盔', 'cd'], ['耳罩式耳機', 'haste'], ['氣象觀測帽', 'luk'], ['防風頭巾', 'hp']],
    top: [['高空作業背心', 'armor'], ['電台夾克', 'area'], ['防風斗篷', 'dodge'], ['避雷針護甲', 'eres']],
    pants: [['纜線工作褲', 'dmg'], ['播音員西裝褲', 'xp'], ['攀登褲', 'speed'], ['鐵塔護腿', 'dr']],
    shoes: [['鋼索步道鞋', 'speed'], ['錄音室拖鞋', 'critDmg'], ['風暴長靴', 'eres'], ['塔頂防滑靴', 'armor']],
    acc: [['無線電對講機', 'cd'], ['風向雞吊墜', 'crit'], ['真空管', 'dmg'], ['紙飛機', 'magnet']],
  },
  7: {
    head: [['礦工頭燈', 'luk'], ['工地安全帽', 'armor'], ['讀書眼鏡', 'xp'], ['苔蘚頭巾', 'hp']],
    top: [['隧道反光背心', 'speed'], ['舊城長袍', 'cd'], ['岩石胸甲', 'dr'], ['樹皮外衣', 'eres']],
    pants: [['礦工吊帶褲', 'armor'], ['燈芯絨褲', 'crit'], ['沙地綁腿', 'dodge'], ['根鬚護腿', 'hp']],
    shoes: [['鐵軌步道靴', 'speed'], ['圖書館軟鞋', 'haste'], ['流沙長靴', 'eres'], ['鑽頭鋼靴', 'dmg']],
    acc: [['十字鎬吊墜', 'dmg'], ['失物招領牌', 'drop'], ['琥珀化石', 'critDmg'], ['發光蘑菇', 'magnet']],
  },
  8: {
    head: [['絕緣頭盔', 'armor'], ['資料頭戴裝置', 'xp'], ['電光護目鏡', 'crit'], ['散熱頭帶', 'hp']],
    top: [['反光工作背心', 'speed'], ['機房毛衣', 'cd'], ['變壓器護甲', 'dr'], ['絕緣外套', 'eres']],
    pants: [['電工工作褲', 'armor'], ['線材收納褲', 'luk'], ['防靜電長褲', 'dodge'], ['高壓護腿', 'hp']],
    shoes: [['絕緣膠靴', 'eres'], ['磁浮鞋', 'speed'], ['靜電滑板鞋', 'haste'], ['電弧踏靴', 'dmg']],
    acc: [['電池吊墜', 'dmg'], ['隨身碟', 'drop'], ['小型線圈', 'critDmg'], ['磁鐵鑰匙圈', 'magnet']],
  },
  9: {
    head: [['像素泳帽', 'hp'], ['游標護目鏡', 'crit'], ['資料耳機', 'xp'], ['珊瑚頭飾', 'eres']],
    top: [['防水連帽衣', 'dodge'], ['鯨骨胸甲', 'armor'], ['氣泡背心', 'speed'], ['亂碼毛衣', 'cd']],
    pants: [['衝浪短褲', 'speed'], ['潛水綁腿', 'hp'], ['海溝工作褲', 'dr'], ['回收站長褲', 'luk']],
    shoes: [['蛙鞋', 'haste'], ['沙灘涼鞋', 'magnet'], ['深海重靴', 'armor'], ['位元滑鞋', 'dmg']],
    acc: [['貝殼隨身碟', 'drop'], ['水母吊飾', 'critDmg'], ['游標戒指', 'dmg'], ['舊磁碟片', 'xp']],
  },  10: {
    head: [['白色鴨舌帽', 'hp'], ['掃描護目鏡', 'crit'], ['降噪耳罩', 'xp'], ['條碼頭帶', 'eres']],
    top: [['白色制服', 'armor'], ['紙片斗篷', 'dodge'], ['標籤背心', 'speed'], ['無塵衣', 'cd']],
    pants: [['白色工作褲', 'hp'], ['輸送帶護腿', 'speed'], ['印章短褲', 'dr'], ['分類長褲', 'luk']],
    shoes: [['無塵室拖鞋', 'magnet'], ['白色運動鞋', 'haste'], ['工廠安全鞋', 'armor'], ['滑輪鞋', 'dmg']],
    acc: [['空白標籤', 'drop'], ['小印章', 'critDmg'], ['條碼戒指', 'dmg'], ['識別證夾', 'xp']],
  },

};
// 精英專屬（必定稀有以上）與首領專屬（必定史詩以上）：[id, 怪物 id, 部位, 名稱, 固定詞綴, 特效, 說明]
const R_ELITE = [
  ['e_r1captain_head', 'r1captain', 'head', '執法隊長警帽', { f: { bossDmg: 0.06 } }, [{ on: 'tick', k: 'nova', cd: 12, r: 160, mul: 1.2 }], '對首領與精英傷害 +6%；每 12 秒呼叫無人機掃射周圍的敵人'],
  ['e_r1captain_acc', 'r1captain', 'acc', '電擊警棍吊飾', {}, [{ on: 'crit', k: 'nova', chance: 0.2, cd: 1, r: 90, mul: 1, stun: 0.5 }], '暴擊時 20% 機率電擊周圍的敵人並暈眩 0.5 秒'],
  ['e_r1bruiser_acc', 'r1bruiser', 'acc', '打手綁手帶', { st: { armor: 1 } }, [{ on: 'hurt', k: 'nova', chance: 0.15, cd: 1.5, r: 130, mul: 1.2, kb: 280 }], '護甲 +1；受傷時 15% 機率震開周圍的敵人'],
  ['e_r1bruiser_pants', 'r1bruiser', 'pants', '打手拳擊褲', { f: { dr: 0.05 } }, [], '受到的傷害 -5%'],
  ['e_r1sniper_head', 'r1sniper', 'head', '狙擊手護目鏡', { st: { crit: 0.05 }, f: { farDmg: 0.1 } }, [], '暴擊率 +5%，對遠處的敵人傷害 +10%'],
  ['e_r1sniper_top', 'r1sniper', 'top', '狙擊手迷彩斗篷', { f: { dodge: 0.03, bossDmg: 0.08 } }, [], '閃避 +3%，對首領與精英傷害 +8%'],
  ['e_r2guard_top', 'r2guard', 'top', '冰甲守衛胸甲', { st: { armor: 1 }, f: { dr: 0.04 } }, [{ on: 'hurt', k: 'shield', cd: 7, pct: 0.05 }], '護甲 +1，受到的傷害 -4%；受傷時獲得 5% 生命的護盾（7 秒一次）'],
  ['e_r2guard_shoes', 'r2guard', 'shoes', '冰甲戰靴', { st: { hp: 0.06 } }, [{ on: 'hurt', k: 'nova', chance: 0.15, cd: 1.5, r: 120, mul: 1, stun: 0.6, color: 1 }], '最大生命 +6%；受傷時 15% 機率冒出冰刺，凍結周圍的敵人 0.6 秒'],
  ['e_r2priest_head', 'r2priest', 'head', '凍結祭司兜帽', { st: { cd: 0.06 } }, [{ on: 'tick', k: 'shield', cd: 12, pct: 0.08 }], '技能冷卻 -6%；每 12 秒獲得 8% 生命的冰盾'],
  ['e_r2priest_acc', 'r2priest', 'acc', '冰晶法杖吊飾', { st: { crit: 0.03 } }, [{ on: 'crit', k: 'nova', chance: 0.2, cd: 1, r: 100, mul: 1, stun: 0.5, color: 1 }], '暴擊率 +3%；暴擊時 20% 機率凍結周圍的敵人 0.5 秒'],
  ['e_r2summoner_pants', 'r2summoner', 'pants', '冰霧排氣褲', {}, [{ on: 'kill', k: 'nova', chance: 0.1, cd: 0.6, r: 90, mul: 1, stun: 0.4, color: 1 }], '擊殺時 10% 機率爆出冰霧，凍結周圍的敵人 0.4 秒'],
  ['e_r2summoner_acc', 'r2summoner', 'acc', '召喚機溫控晶片', { st: { area: 0.06 }, b: { magnet: 0.3 } }, [], '攻擊範圍 +6%，拾取範圍 +30%'],
  ['e_r3blaster_top', 'r3blaster', 'top', '爆破工頭炸藥背心', { st: { dmg: 0.06 } }, [{ on: 'kill', k: 'nova', chance: 0.1, cd: 0.6, r: 120, mul: 1.6, burn: 1 }], '傷害 +6%；擊殺時 10% 機率引爆炸藥，燒傷周圍的敵人'],
  ['e_r3blaster_head', 'r3blaster', 'head', '礦工頭燈帽', { b: { drop: 0.06 } }, [{ on: 'tick', k: 'nova', cd: 10, r: 150, mul: 1.5, burn: 1 }], '掉寶率 +6%；每 10 秒丟出一綑炸藥，燒傷周圍的敵人'],
  ['e_r3fpriest_acc', 'r3fpriest', 'acc', '熔爐香爐', { st: { cd: 0.06 } }, [{ on: 'kill', k: 'fire', chance: 0.1, cd: 0.6, r: 80, dur: 3, mul: 0.5 }], '技能冷卻 -6%；擊殺時 10% 機率留下一片火焰'],
  ['e_r3fpriest_head', 'r3fpriest', 'head', '火環兜帽', { st: { speed: 0.05, heal: 0.06 } }, [], '移動速度 +5%，治療與護盾 +6%'],
  ['e_r3xbow_acc', 'r3xbow', 'acc', '燒紅的鐵釘', { st: { crit: 0.04 }, f: { farDmg: 0.08 } }, [], '暴擊率 +4%，對遠處的敵人傷害 +8%'],
  ['e_r3xbow_shoes', 'r3xbow', 'shoes', '鍛工護甲靴', { st: { armor: 1 } }, [{ on: 'crit', k: 'chain', chance: 0.15, cd: 0.5, n: 3, mul: 0.5 }], '護甲 +1；暴擊時 15% 機率射出在敵人之間彈跳 3 次的鐵釘'],
  ['e_r4mother_top', 'r4mother', 'top', '母體育兒袋', { st: { hp: 0.08 } }, [{ on: 'kill', k: 'cloud', chance: 0.1, cd: 0.6, r: 90, dur: 3, mul: 0.5 }], '最大生命 +8%；擊殺時 10% 機率留下一團毒霧'],
  ['e_r4mother_acc', 'r4mother', 'acc', '瓶蓋王冠', { b: { drop: 0.06 }, st: { magnet: 0.1 } }, [], '掉寶率 +6%，撿取範圍 +10%'],
  ['e_r4truck_shoes', 'r4truck', 'shoes', '執法車輪胎靴', { st: { speed: 0.06 } }, [{ on: 'hurt', k: 'nova', chance: 0.12, cd: 1.5, r: 140, mul: 1.4, kb: 360 }], '移動速度 +6%；受傷時 12% 機率撞開周圍的敵人'],
  ['e_r4truck_head', 'r4truck', 'head', '警示燈頭盔', { st: { armor: 1 }, f: { dr: 0.03 } }, [], '護甲 +1，受到的傷害 -3%'],
  ['e_r4bomber_acc', 'r4bomber', 'acc', '漏水的毒桶', { st: { dmg: 0.05 } }, [{ on: 'tick', k: 'cloud', cd: 8, r: 130, dur: 4, mul: 0.6 }], '傷害 +5%；每 8 秒在腳下打翻一桶毒（4 秒）'],
  ['e_r4bomber_top', 'r4bomber', 'top', '防化衣', { el: { eres: 0.1 }, f: { dr: 0.03 } }, [], '屬性抗性 +10%，受到的傷害 -3%'],
  ['e_r5guard_top', 'r5guard', 'top', '金庫門胸甲', { st: { armor: 2 }, f: { dr: 0.03 } }, [], '護甲 +2，受到的傷害 -3%'],
  ['e_r5guard_acc', 'r5guard', 'acc', '密碼轉盤', { st: { cd: 0.06 } }, [{ on: 'hurt', k: 'nova', chance: 0.12, cd: 1.5, r: 140, mul: 1.4, kb: 360 }], '技能冷卻 -6%；受傷時 12% 機率用門撞開周圍的敵人'],
  ['e_r5gavel_acc', 'r5gavel', 'acc', '小金槌', { st: { dmg: 0.05 } }, [{ on: 'crit', k: 'meteor', chance: 0.15, cd: 1, r: 110, mul: 1.6, stun: 0.4 }], '傷害 +5%；暴擊時 15% 機率落槌，暈眩周圍的敵人 0.4 秒'],
  ['e_r5gavel_head', 'r5gavel', 'head', '拍賣官高帽', { b: { coin: 0.1, drop: 0.05 } }, [], '金幣 +10%，掉寶率 +5%'],
  ['e_r5sniper_head', 'r5sniper', 'head', '紅點瞄準墨鏡', { st: { crit: 0.05 }, f: { farDmg: 0.08 } }, [], '暴擊率 +5%，對遠處的敵人傷害 +8%'],
  ['e_r5sniper_shoes', 'r5sniper', 'shoes', '保鏢皮鞋', { st: { speed: 0.06 }, f: { dodge: 0.03 } }, [], '移動速度 +6%，閃避 +3%'],
  ['e_r6director_head', 'r6director', 'head', '導播耳麥', { st: { cd: 0.06 } }, [{ on: 'kill', k: 'ult', chance: 0.06, cd: 0.5, amt: 0.03 }], '技能冷卻 -6%；擊殺時 6% 機率大招充能 +3%'],
  ['e_r6director_acc', 'r6director', 'acc', '倒數提詞卡', { st: { crit: 0.04 } }, [{ on: 'crit', k: 'chain', chance: 0.15, cd: 0.5, n: 3, mul: 0.5 }], '暴擊率 +4%；暴擊時 15% 機率放出在敵人之間彈跳 3 次的訊號'],
  ['e_r6cannon_top', 'r6cannon', 'top', '音波炮背架', { st: { armor: 1, area: 0.06 } }, [], '護甲 +1，攻擊範圍 +6%'],
  ['e_r6cannon_shoes', 'r6cannon', 'shoes', '共振底座靴', { st: { speed: 0.05 } }, [{ on: 'hurt', k: 'nova', chance: 0.12, cd: 1.5, r: 140, mul: 1.4, kb: 360, color: 3 }], '移動速度 +5%；受傷時 12% 機率震出一圈音波，擊退周圍的敵人'],
  ['e_r6engine_pants', 'r6engine', 'pants', '渦輪護腿', { st: { hp: 0.06 }, f: { dr: 0.04 } }, [], '最大生命 +6%，受到的傷害 -4%'],
  ['e_r6engine_acc', 'r6engine', 'acc', '螺旋槳葉片', { st: { dmg: 0.05 } }, [{ on: 'tick', k: 'nova', cd: 8, r: 150, mul: 1.3, kb: 300, color: 3 }], '傷害 +5%；每 8 秒捲起一圈旋風，擊退周圍的敵人'],
  ['e_r7priest_head', 'r7priest', 'head', '地脈石冠', { st: { cd: 0.06 }, el: { eres: 0.06 } }, [], '技能冷卻 -6%，屬性抗性 +6%'],
  ['e_r7priest_acc', 'r7priest', 'acc', '共鳴石', { st: { dmg: 0.05 } }, [{ on: 'tick', k: 'nova', cd: 8, r: 160, mul: 1.3, stun: 0.4 }], '傷害 +5%；每 8 秒震動地面，暈眩周圍的敵人 0.4 秒'],
  ['e_r7thrower_top', 'r7thrower', 'top', '投石帶背心', { st: { armor: 1, hp: 0.05 } }, [], '護甲 +1，最大生命 +5%'],
  ['e_r7thrower_shoes', 'r7thrower', 'shoes', '碎石踏靴', { st: { speed: 0.05 } }, [{ on: 'hurt', k: 'meteor', chance: 0.12, cd: 1.5, r: 120, mul: 1.5, stun: 0.3 }], '移動速度 +5%；受傷時 12% 機率砸下一顆石頭，暈眩周圍的敵人'],
  ['e_r7nest_pants', 'r7nest', 'pants', '鑽頭護腿', { st: { hp: 0.06 }, f: { dr: 0.04 } }, [], '最大生命 +6%，受到的傷害 -4%'],
  ['e_r7nest_acc', 'r7nest', 'acc', '小鑽頭', { st: { crit: 0.04 } }, [{ on: 'crit', k: 'chain', chance: 0.15, cd: 0.5, n: 3, mul: 0.5 }], '暴擊率 +4%；暴擊時 15% 機率放出小鑽頭，在敵人之間鑽 3 次'],
  ['e_r8trans_top', 'r8trans', 'top', '變壓器胸甲', { st: { armor: 2, hp: 0.05 } }, [], '護甲 +2，最大生命 +5%'],
  ['e_r8trans_pants', 'r8trans', 'pants', '升壓護腿', { st: { hp: 0.05 }, f: { dr: 0.04 } }, [{ on: 'hurt', k: 'nova', chance: 0.12, cd: 1.5, r: 150, mul: 1.5, stun: 0.4 }], '最大生命 +5%，受到的傷害 -4%；受傷時 12% 機率捶地放出電環，暈眩周圍的敵人 0.4 秒'],
  ['e_r8laser_head', 'r8laser', 'head', '雷射瞄準鏡', { st: { crit: 0.04, critDmg: 0.1 } }, [], '暴擊率 +4%，暴擊傷害 +10%'],
  ['e_r8laser_acc', 'r8laser', 'acc', '工程師雷射筆', { st: { dmg: 0.05 } }, [{ on: 'crit', k: 'chain', chance: 0.15, cd: 0.5, n: 4, mul: 0.5 }], '傷害 +5%；暴擊時 15% 機率射出雷射，在敵人之間折射 4 次'],
  ['e_r8charger_shoes', 'r8charger', 'shoes', '充電步行鞋', { st: { speed: 0.05 } }, [{ on: 'tick', k: 'shield', cd: 9, pct: 0.05 }], '移動速度 +5%；每 9 秒獲得 5% 生命的護盾'],
  ['e_r8charger_acc', 'r8charger', 'acc', '充電樁鑰匙', { st: { cd: 0.05 } }, [{ on: 'kill', k: 'ult', chance: 0.06, cd: 0.5, amt: 0.03 }], '技能冷卻 -5%；擊殺時 6% 機率大招充能 +3%'],
  ['e_r9wall_top', 'r9wall', 'top', '防火牆胸甲', { st: { armor: 2 }, el: { eres: 0.08 } }, [], '護甲 +2，屬性抗性 +8%'],
  ['e_r9wall_head', 'r9wall', 'head', '屬性護盾頭盔', { st: { hp: 0.05 }, f: { dr: 0.04 } }, [{ on: 'tick', k: 'shield', cd: 10, pct: 0.06 }], '最大生命 +5%，受到的傷害 -4%；每 10 秒獲得 6% 生命的護盾'],
  ['e_r9gc_pants', 'r9gc', 'pants', '回收桶護腿', { st: { hp: 0.06 } }, [{ on: 'kill', k: 'heal', chance: 0.1, cd: 1, pct: 0.02 }], '最大生命 +6%；擊殺時 10% 機率恢復 2% 生命'],
  ['e_r9gc_acc', 'r9gc', 'acc', '壓縮核心', { st: { dmg: 0.05 } }, [{ on: 'kill', k: 'nova', chance: 0.12, cd: 0.5, r: 120, mul: 1.5 }], '傷害 +5%；擊殺時 12% 機率把殘骸壓縮爆開，傷害周圍的敵人'],
  ['e_r9backup_shoes', 'r9backup', 'shoes', '還原步伐', { st: { speed: 0.05 } }, [{ on: 'tick', k: 'heal', cd: 9, pct: 0.04, team: 220 }], '移動速度 +5%；每 9 秒替附近隊友恢復 4% 生命'],
  ['e_r9backup_acc', 'r9backup', 'acc', '備份權杖吊飾', { st: { cd: 0.05 } }, [{ on: 'crit', k: 'chain', chance: 0.15, cd: 0.5, n: 4, mul: 0.5 }], '技能冷卻 -5%；暴擊時 15% 機率複製攻擊，在敵人之間彈跳 4 次'],
  ['e_r10judge_head', 'r10judge', 'head', '審判官面具', { st: { hp: 0.05, armor: 1 } }, [{ on: 'tick', k: 'shield', cd: 9, pct: 0.06 }], '最大生命 +5%，護甲 +1；每 9 秒獲得 6% 生命的護盾'],
  ['e_r10judge_acc', 'r10judge', 'acc', '無敵印章', { st: { dmg: 0.05 } }, [{ on: 'hurt', k: 'nova', chance: 0.12, cd: 1.5, r: 150, mul: 1.6, stun: 0.5 }], '傷害 +5%；受傷時 12% 機率蓋下印章，暈眩周圍的敵人'],
  ['e_r10sorter_top', 'r10sorter', 'top', '三臂分類背架', { st: { hp: 0.06, armor: 1 } }, [], '最大生命 +6%，護甲 +1'],
  ['e_r10sorter_pants', 'r10sorter', 'pants', '輸送帶護腿', { st: { speed: 0.05 } }, [{ on: 'kill', k: 'nova', chance: 0.12, cd: 0.5, r: 120, mul: 1.5 }], '移動速度 +5%；擊殺時 12% 機率把殘骸分類炸開，傷害周圍的敵人'],
  ['e_r10format_shoes', 'r10format', 'shoes', '清除者長靴', { st: { speed: 0.05 }, f: { dodge: 0.03 } }, [], '移動速度 +5%，閃避 +3%'],
  ['e_r10format_acc', 'r10format', 'acc', '橡皮擦槍管', { st: { crit: 0.05 } }, [{ on: 'crit', k: 'chain', chance: 0.15, cd: 0.5, n: 4, mul: 0.55 }], '暴擊率 +5%；暴擊時 15% 機率射出清除光，在敵人之間彈跳 4 次'],
];
const R_BOSS = [
  ['b_r1sweeper_top', 'R1-5', 'top', '清道夫吸塵背包', { b: { magnet: 0.4 } }, [{ on: 'tick', k: 'nova', cd: 8, r: 150, mul: 1.3, color: 1 }], '拾取範圍 +40%；每 8 秒噴出一圈垃圾打周圍的敵人'],
  ['b_r1sweeper_shoes', 'R1-5', 'shoes', '清道夫刷輪靴', { st: { speed: 0.08 }, f: { moveDmg: 0.1 } }, [], '移動速度 +8%，移動中傷害 +10%'],
  ['b_r1sweeper_acc', 'R1-5', 'acc', '回收標章', { b: { coin: 0.1 } }, [{ on: 'kill', k: 'cloud', chance: 0.1, cd: 0.8, r: 90, dur: 3, mul: 0.35 }], '金幣 +10%；擊殺時 10% 機率噴出一團毒氣'],
  ['b_r1cageking_pants', 'R1-10', 'pants', '冠軍腰帶', {}, [{ on: 'kill', k: 'stack', cd: 0, max: 10, t: 8, dmg: 0.035 }], '擊殺時傷害 +3.5%，最多疊 10 層（8 秒）'],
  ['b_r1cageking_acc', 'R1-10', 'acc', '籠中王拳套', {}, [{ on: 'crit', k: 'meteor', chance: 0.25, cd: 0.6, r: 110, mul: 2.5, stun: 0.3 }], '暴擊時 25% 機率打出重拳衝擊，暈眩敵人'],
  ['b_r1cageking_head', 'R1-10', 'head', '籠門頭盔', { st: { hp: 0.08 } }, [{ on: 'hurt', k: 'invuln', chance: 0.1, cd: 8, t: 1 }], '最大生命 +8%；受傷時 10% 機率 1 秒無敵（8 秒一次）'],
  ['b_r1judge_acc', 'R1-15', 'acc', '審查官的印章', { f: { bossDmg: 0.08 } }, [{ on: 'crit', k: 'meteor', chance: 0.3, cd: 0.6, r: 130, mul: 3, stun: 0.5 }], '對首領與精英傷害 +8%；暴擊時 30% 機率蓋下巨大印章，暈眩敵人'],
  ['b_r1judge_top', 'R1-15', 'top', '審查官法袍', { st: { hp: 0.12 }, f: { dr: 0.06 } }, [], '最大生命 +12%，受到的傷害 -6%'],
  ['b_r1judge_head', 'R1-15', 'head', '駁回之冠', { st: { cd: 0.08 } }, [{ on: 'kill', k: 'cdr', chance: 0.1, cd: 0.3, sec: 1 }], '技能冷卻 -8%；擊殺時 10% 機率技能冷卻 -1 秒'],
  ['b_r2foreman_top', 'R2-5', 'top', '主管保冷大衣', { st: { hp: 0.1 }, f: { dr: 0.05 } }, [], '最大生命 +10%，受到的傷害 -5%'],
  ['b_r2foreman_shoes', 'R2-5', 'shoes', '叉車履帶靴', { st: { speed: 0.06 } }, [{ on: 'tick', k: 'nova', cd: 7, r: 150, mul: 1.2, stun: 0.5, color: 1 }], '移動速度 +6%；每 7 秒震出一圈寒氣，凍結周圍的敵人 0.5 秒'],
  ['b_r2foreman_acc', 'R2-5', 'acc', '貨櫃鑰匙', { b: { coin: 0.1, drop: 0.08 } }, [{ on: 'kill', k: 'meteor', chance: 0.08, cd: 1, r: 120, mul: 2.5 }], '金幣 +10%，掉寶率 +8%；擊殺時 8% 機率砸下一個貨櫃'],
  ['b_r2indexer_head', 'R2-10', 'head', '索引者冰晶冠', { st: { cd: 0.08 } }, [{ on: 'kill', k: 'cdr', chance: 0.08, cd: 0.3, sec: 1 }], '技能冷卻 -8%；擊殺時 8% 機率技能冷卻 -1 秒'],
  ['b_r2indexer_acc', 'R2-10', 'acc', '千手檔案夾', { st: { crit: 0.05 } }, [{ on: 'crit', k: 'chain', chance: 0.2, cd: 0.4, n: 4, mul: 0.5 }], '暴擊率 +5%；暴擊時 20% 機率放出在敵人之間彈跳 4 次的連鎖攻擊'],
  ['b_r2indexer_top', 'R2-10', 'top', '歸檔員霜袍', { st: { area: 0.06 }, f: { bossDmg: 0.08 } }, [], '攻擊範圍 +6%，對首領與精英傷害 +8%'],
  ['b_r2keeper_acc', 'R2-15', 'acc', '封存者冰拳', { st: { dmg: 0.1 } }, [{ on: 'crit', k: 'meteor', chance: 0.25, cd: 0.6, r: 120, mul: 2.8, stun: 0.6 }], '傷害 +10%；暴擊時 25% 機率砸下冰拳，暈眩敵人 0.6 秒'],
  ['b_r2keeper_top', 'R2-15', 'top', '前代反抗軍大衣', { st: { hp: 0.12 }, f: { lowDr: 0.25 } }, [], '最大生命 +12%；生命低於 30% 時受到的傷害 -25%'],
  ['b_r2keeper_head', 'R2-15', 'head', '前代隊長護目鏡', { st: { crit: 0.05, critDmg: 0.15 } }, [{ on: 'hurt', k: 'invuln', chance: 0.1, cd: 8, t: 1 }], '暴擊率 +5%，暴擊傷害 +15%；受傷時 10% 機率 1 秒無敵（8 秒一次）'],
  ['b_r3press_top', 'R3-5', 'top', '液壓防護甲', { st: { hp: 0.1, armor: 1 } }, [{ on: 'hurt', k: 'nova', chance: 0.15, cd: 1.5, r: 150, mul: 1.6, kb: 320 }], '最大生命 +10%，護甲 +1；受傷時 15% 機率噴出蒸汽，震開周圍的敵人'],
  ['b_r3press_pants', 'R3-5', 'pants', '工頭吊帶褲', { f: { dr: 0.05 } }, [{ on: 'kill', k: 'stack', cd: 0, max: 8, t: 8, dmg: 0.025 }], '受到的傷害 -5%；擊殺時傷害 +2.5%，最多疊 8 層（8 秒）'],
  ['b_r3press_acc', 'R3-5', 'acc', '壓力錶吊飾', { st: { cd: 0.06 } }, [{ on: 'tick', k: 'meteor', cd: 6, r: 140, mul: 2.4, stun: 0.5 }], '技能冷卻 -6%；每 6 秒在身邊壓下一塊液壓板，暈眩敵人 0.5 秒'],
  ['b_r3giant_acc', 'R3-10', 'acc', '鍛造巨人的鐵鎚', { st: { dmg: 0.1 } }, [{ on: 'crit', k: 'nova', chance: 0.25, cd: 0.6, r: 130, mul: 2, stun: 0.4, burn: 1 }], '傷害 +10%；暴擊時 25% 機率敲出火焰震波，燒傷並暈眩敵人'],
  ['b_r3giant_shoes', 'R3-10', 'shoes', '鐵砧重靴', { st: { armor: 2 }, f: { dr: 0.04 } }, [], '護甲 +2，受到的傷害 -4%'],
  ['b_r3giant_head', 'R3-10', 'head', '熔爐面甲', { st: { critDmg: 0.2 } }, [{ on: 'kill', k: 'fire', chance: 0.1, cd: 0.5, r: 90, dur: 3, mul: 0.6 }], '暴擊傷害 +20%；擊殺時 10% 機率留下一片火焰'],
  ['b_r3dragon_acc', 'R3-15', 'acc', '焚化之龍的逆鱗', { st: { dmg: 0.12 } }, [{ on: 'tick', k: 'nova', cd: 5, r: 180, mul: 1.6, burn: 1 }], '傷害 +12%；每 5 秒噴出一圈龍炎，燒傷周圍的敵人'],
  ['b_r3dragon_top', 'R3-15', 'top', '標籤鱗甲', { st: { hp: 0.12 }, f: { bossDmg: 0.1 } }, [], '最大生命 +12%，對首領與精英傷害 +10%'],
  ['b_r3dragon_head', 'R3-15', 'head', '餘燼之角', { st: { crit: 0.05, cd: 0.06 } }, [{ on: 'hurt', k: 'invuln', chance: 0.1, cd: 8, t: 1 }], '暴擊率 +5%，技能冷卻 -6%；受傷時 10% 機率 1 秒無敵（8 秒一次）'],
  ['b_r5angel_acc', 'R5-5', 'acc', '天使的金羽', { st: { dmg: 0.1, crit: 0.03 } }, [{ on: 'crit', k: 'chain', chance: 0.2, cd: 0.6, n: 3, mul: 0.8 }], '傷害 +10%，暴擊率 +3%；暴擊時 20% 機率射出金羽，連鎖打中 3 個敵人'],
  ['b_r5angel_head', 'R5-5', 'head', '迎賓光環', { st: { heal: 0.1, hp: 0.06 } }, [{ on: 'tick', k: 'heal', cd: 10, pct: 0.06, team: 260 }], '治療與護盾 +10%，最大生命 +6%；每 10 秒替身邊的隊友回復 6% 生命'],
  ['b_r5angel_top', 'R5-5', 'top', '石像披風', { st: { armor: 2, hp: 0.08 } }, [{ on: 'hurt', k: 'invuln', chance: 0.08, cd: 12, t: 1 }], '護甲 +2，最大生命 +8%；受傷時 8% 機率變成金像 1 秒無敵（12 秒一次）'],
  ['b_r5auction_acc', 'R5-10', 'acc', '落槌者的金槌', { st: { dmg: 0.1 }, f: { stunDmg: 0.12 } }, [{ on: 'kill', k: 'meteor', chance: 0.1, cd: 0.8, r: 140, mul: 2, stun: 0.6 }], '傷害 +10%，對暈眩的敵人傷害 +12%；擊殺時 10% 機率落槌，暈眩周圍的敵人'],
  ['b_r5auction_head', 'R5-10', 'head', '白瓷面具', { st: { crit: 0.05, critDmg: 0.15 } }, [], '暴擊率 +5%，暴擊傷害 +15%'],
  ['b_r5auction_pants', 'R5-10', 'pants', '成交紅絨褲', { b: { coin: 0.15, drop: 0.1 }, f: { dr: 0.03 } }, [], '金幣 +15%，掉寶率 +10%，受到的傷害 -3%'],
  ['b_r5chair_acc', 'R5-15', 'acc', '「價值」標籤的碎片', { st: { dmg: 0.12 }, f: { bossDmg: 0.1 } }, [{ on: 'kill', k: 'stack', cd: 0, max: 10, t: 8, dmg: 0.02 }], '傷害 +12%，對首領與精英傷害 +10%；擊殺時傷害 +2%，最多疊 10 層（8 秒）'],
  ['b_r5chair_top', 'R5-15', 'top', '董事長的金西裝', { st: { hp: 0.12, armor: 2 }, el: { eres: 0.1 } }, [{ on: 'hurt', k: 'shield', cd: 6, pct: 0.08 }], '最大生命 +12%，護甲 +2，屬性抗性 +10%；受傷時獲得 8% 生命的護盾（6 秒一次）'],
  ['b_r5chair_shoes', 'R5-15', 'shoes', '金庫機甲的腳', { st: { speed: 0.07 } }, [{ on: 'tick', k: 'nova', cd: 6, r: 160, mul: 1.6, kb: 340, color: 2 }], '移動速度 +7%；每 6 秒重踩一下，擊退並傷害周圍的敵人'],
  ['b_r4colossus_acc', 'R4-5', 'acc', '巨像的灰燼核心', { st: { dmg: 0.1 } }, [{ on: 'kill', k: 'stack', cd: 0, max: 10, t: 8, dmg: 0.02 }], '傷害 +10%；擊殺時傷害 +2%，最多疊 10 層（8 秒）'],
  ['b_r4colossus_top', 'R4-5', 'top', '灰燼重鎧', { st: { hp: 0.1, armor: 2 } }, [], '最大生命 +10%，護甲 +2'],
  ['b_r4colossus_shoes', 'R4-5', 'shoes', '灰燼散步鞋', { st: { speed: 0.06 } }, [{ on: 'hurt', k: 'invuln', chance: 0.1, cd: 10, t: 0.8 }], '移動速度 +6%；受傷時 10% 機率化成灰 0.8 秒無敵（10 秒一次）'],
  ['b_r4swamp_acc', 'R4-10', 'acc', '沼澤之母的眼珠', { st: { crit: 0.05 } }, [{ on: 'crit', k: 'cloud', chance: 0.2, cd: 0.8, r: 100, dur: 3, mul: 0.6 }], '暴擊率 +5%；暴擊時 20% 機率噴出一團毒霧'],
  ['b_r4swamp_pants', 'R4-10', 'pants', '苔蘚纏腿', { f: { dr: 0.05 }, st: { hp: 0.05 } }, [], '受到的傷害 -5%，最大生命 +5%'],
  ['b_r4swamp_head', 'R4-10', 'head', '觸手髮飾', { st: { cd: 0.06 } }, [{ on: 'tick', k: 'meteor', cd: 6, r: 130, mul: 2.2, stun: 0.5 }], '技能冷卻 -6%；每 6 秒從地下拍出一根觸手，暈眩敵人 0.5 秒'],
  ['b_r4purifier_acc', 'R4-15', 'acc', '淨化者的噴嘴', { st: { dmg: 0.12 } }, [{ on: 'tick', k: 'cloud', cd: 5, r: 170, dur: 3, mul: 0.7 }], '傷害 +12%；每 5 秒噴出一圈淨化劑，腐蝕周圍的敵人'],
  ['b_r4purifier_top', 'R4-15', 'top', '全罩式防護衣', { st: { hp: 0.12 }, el: { eres: 0.1 }, f: { bossDmg: 0.1 } }, [], '最大生命 +12%，屬性抗性 +10%，對首領與精英傷害 +10%'],
  ['b_r4purifier_head', 'R4-15', 'head', '綠色護目面罩', { st: { crit: 0.05, heal: 0.08 } }, [{ on: 'hurt', k: 'heal', chance: 0.12, cd: 6, pct: 0.08 }], '暴擊率 +5%，治療與護盾 +8%；受傷時 12% 機率回復 8% 生命（6 秒一次）'],
  ['b_r6tv_acc', 'R6-5', 'acc', '故障的遙控器', { st: { dmg: 0.1, cd: 0.05 } }, [{ on: 'crit', k: 'chain', chance: 0.2, cd: 0.5, n: 4, mul: 0.6 }], '傷害 +10%，技能冷卻 -5%；暴擊時 20% 機率轉台，放出在敵人之間彈跳 4 次的雜訊'],
  ['b_r6tv_head', 'R6-5', 'head', '映像管頭盔', { st: { hp: 0.08, armor: 1 }, el: { eres: 0.08 } }, [], '最大生命 +8%，護甲 +1，屬性抗性 +8%'],
  ['b_r6tv_shoes', 'R6-5', 'shoes', '插播跑馬燈鞋', { st: { speed: 0.07 }, f: { moveDmg: 0.08 } }, [], '移動速度 +7%，移動中傷害 +8%'],
  ['b_r6anchor_acc', 'R6-10', 'acc', '主播的金麥克風', { st: { dmg: 0.1 }, f: { bossDmg: 0.08 } }, [{ on: 'tick', k: 'nova', cd: 5, r: 180, mul: 1.6, kb: 320, color: 3 }], '傷害 +10%，對首領與精英傷害 +8%；每 5 秒唱出一圈音波，擊退周圍的敵人'],
  ['b_r6anchor_top', 'R6-10', 'top', '晚間新聞套裝', { st: { hp: 0.1, heal: 0.08 } }, [{ on: 'tick', k: 'heal', cd: 10, pct: 0.06, team: 260 }], '最大生命 +10%，治療與護盾 +8%；每 10 秒替身邊的隊友回復 6% 生命'],
  ['b_r6anchor_head', 'R6-10', 'head', '提詞機耳機', { st: { crit: 0.05, cd: 0.06 } }, [{ on: 'kill', k: 'ult', chance: 0.08, cd: 0.5, amt: 0.03 }], '暴擊率 +5%，技能冷卻 -6%；擊殺時 8% 機率大招充能 +3%'],
  ['b_r6weather_acc', 'R6-15', 'acc', '氣象官的避雷針', { st: { dmg: 0.12, crit: 0.03 } }, [{ on: 'crit', k: 'meteor', chance: 0.25, cd: 0.6, r: 120, mul: 2.6, stun: 0.4, bolt: 1 }], '傷害 +12%，暴擊率 +3%；暴擊時 25% 機率劈下落雷，暈眩敵人 0.4 秒'],
  ['b_r6weather_top', 'R6-15', 'top', '風暴觀測大衣', { st: { hp: 0.12 }, el: { eres: 0.1 }, f: { bossDmg: 0.1 } }, [], '最大生命 +12%，屬性抗性 +10%，對首領與精英傷害 +10%'],
  ['b_r6weather_shoes', 'R6-15', 'shoes', '浮空石板靴', { st: { speed: 0.08 }, f: { dodge: 0.04 } }, [{ on: 'hurt', k: 'invuln', chance: 0.1, cd: 10, t: 1 }], '移動速度 +8%，閃避 +4%；受傷時 10% 機率乘風 1 秒無敵（10 秒一次）'],
  ['b_r7train_acc', 'R7-5', 'acc', '末班車票根', { st: { dmg: 0.1, speed: 0.04 } }, [{ on: 'tick', k: 'nova', cd: 6, r: 190, mul: 1.6, kb: 380 }], '傷害 +10%，移動速度 +4%；每 6 秒鳴笛，震開並傷害周圍的敵人'],
  ['b_r7train_head', 'R7-5', 'head', '列車長的帽子', { st: { hp: 0.08, armor: 1 }, el: { eres: 0.08 } }, [], '最大生命 +8%，護甲 +1，屬性抗性 +8%'],
  ['b_r7train_shoes', 'R7-5', 'shoes', '鐵輪滑行鞋', { st: { speed: 0.08 }, f: { moveDmg: 0.08 } }, [], '移動速度 +8%，移動中傷害 +8%'],
  ['b_r7curator_acc', 'R7-10', 'acc', '館長的登記簿', { st: { dmg: 0.1, cd: 0.06 } }, [{ on: 'kill', k: 'ult', chance: 0.08, cd: 0.5, amt: 0.03 }], '傷害 +10%，技能冷卻 -6%；擊殺時 8% 機率大招充能 +3%'],
  ['b_r7curator_top', 'R7-10', 'top', '館長長袍', { st: { hp: 0.1, heal: 0.08 } }, [{ on: 'tick', k: 'shield', cd: 9, pct: 0.08 }], '最大生命 +10%，治療與護盾 +8%；每 9 秒獲得 8% 生命的護盾'],
  ['b_r7curator_head', 'R7-10', 'head', '單邊老花眼鏡', { st: { crit: 0.05 }, b: { drop: 0.1 } }, [{ on: 'crit', k: 'meteor', chance: 0.2, cd: 0.7, r: 110, mul: 2, stun: 0.4 }], '暴擊率 +5%，掉寶率 +10%；暴擊時 20% 機率推倒書架，砸暈周圍的敵人'],
  ['b_r7mother_acc', 'R7-15', 'acc', '根母的種子', { st: { dmg: 0.12, hp: 0.06 } }, [{ on: 'tick', k: 'heal', cd: 8, pct: 0.05, team: 260 }], '傷害 +12%，最大生命 +6%；每 8 秒替附近隊友恢復 5% 生命'],
  ['b_r7mother_top', 'R7-15', 'top', '古樹皮鎧', { st: { hp: 0.12, armor: 2 }, el: { eres: 0.1 }, f: { dr: 0.04 } }, [], '最大生命 +12%，護甲 +2，屬性抗性 +10%，受到的傷害 -4%'],
  ['b_r7mother_shoes', 'R7-15', 'shoes', '盤根靴', { st: { speed: 0.06 }, f: { bossDmg: 0.1 } }, [{ on: 'hurt', k: 'nova', chance: 0.15, cd: 1.5, r: 160, mul: 1.8, stun: 0.6 }], '移動速度 +6%，對首領與精英傷害 +10%；受傷時 15% 機率讓盤根破土，暈眩周圍的敵人 0.6 秒'],
  ['b_r8pylon_acc', 'R8-5', 'acc', '輸電者的礙子', { st: { dmg: 0.1, crit: 0.04 } }, [{ on: 'tick', k: 'meteor', cd: 5, r: 130, mul: 2, stun: 0.4, bolt: 1 }], '傷害 +10%，暴擊率 +4%；每 5 秒對附近的敵人降下落雷，暈眩 0.4 秒'],
  ['b_r8pylon_top', 'R8-5', 'top', '鋼架胸甲', { st: { hp: 0.1, armor: 2 }, el: { eres: 0.08 } }, [], '最大生命 +10%，護甲 +2，屬性抗性 +8%'],
  ['b_r8pylon_shoes', 'R8-5', 'shoes', '跳閘長靴', { st: { speed: 0.08 } }, [{ on: 'hurt', k: 'nova', chance: 0.15, cd: 1.5, r: 170, mul: 1.8, stun: 0.5 }], '移動速度 +8%；受傷時 15% 機率踩出電環，暈眩周圍的敵人 0.5 秒'],
  ['b_r8core_acc', 'R8-10', 'acc', '千核的處理器', { st: { dmg: 0.1, cd: 0.06 } }, [{ on: 'crit', k: 'chain', chance: 0.2, cd: 0.4, n: 5, mul: 0.6 }], '傷害 +10%，技能冷卻 -6%；暴擊時 20% 機率分出行程，在敵人之間跳 5 次'],
  ['b_r8core_head', 'R8-10', 'head', '多執行緒頭盔', { st: { crit: 0.05, critDmg: 0.12 } }, [], '暴擊率 +5%，暴擊傷害 +12%'],
  ['b_r8core_pants', 'R8-10', 'pants', '散熱鰭片護腿', { st: { hp: 0.08 }, f: { dodge: 0.04 } }, [{ on: 'tick', k: 'shield', cd: 8, pct: 0.07 }], '最大生命 +8%，閃避 +4%；每 8 秒獲得 7% 生命的護盾'],
  ['b_r8hub_acc', 'R8-15', 'acc', '調度中樞的核心', { st: { dmg: 0.12, hp: 0.06 } }, [{ on: 'kill', k: 'ult', chance: 0.08, cd: 0.5, amt: 0.03 }], '傷害 +12%，最大生命 +6%；擊殺時 8% 機率大招充能 +3%'],
  ['b_r8hub_top', 'R8-15', 'top', '中樞電網鎧', { st: { hp: 0.12, armor: 2 }, el: { eres: 0.1 }, f: { dr: 0.04 } }, [], '最大生命 +12%，護甲 +2，屬性抗性 +10%，受到的傷害 -4%'],
  ['b_r8hub_head', 'R8-15', 'head', '總調度員的耳機', { st: { cd: 0.08 }, f: { bossDmg: 0.1 } }, [{ on: 'tick', k: 'nova', cd: 7, r: 200, mul: 1.8, kb: 300 }], '技能冷卻 -8%，對首領與精英傷害 +10%；每 7 秒放出脈衝，震開並傷害周圍的敵人'],
  ['b_r9whale_acc', 'R9-5', 'acc', '鯨歌貝殼', { st: { dmg: 0.1, hp: 0.05 } }, [{ on: 'tick', k: 'nova', cd: 6, r: 190, mul: 1.8, kb: 320 }], '傷害 +10%，最大生命 +5%；每 6 秒發出鯨歌，震開並傷害周圍的敵人'],
  ['b_r9whale_top', 'R9-5', 'top', '記憶鯨皮外套', { st: { hp: 0.1, armor: 2 }, el: { eres: 0.08 } }, [], '最大生命 +10%，護甲 +2，屬性抗性 +8%'],
  ['b_r9whale_shoes', 'R9-5', 'shoes', '浪頭長靴', { st: { speed: 0.08 } }, [{ on: 'hurt', k: 'nova', chance: 0.15, cd: 1.5, r: 170, mul: 1.8, kb: 360 }], '移動速度 +8%；受傷時 15% 機率捲起浪花，震開周圍的敵人'],
  ['b_r9echo_acc', 'R9-10', 'acc', '回聲的鏡片', { st: { dmg: 0.1, crit: 0.05 } }, [{ on: 'crit', k: 'chain', chance: 0.2, cd: 0.4, n: 5, mul: 0.6 }], '傷害 +10%，暴擊率 +5%；暴擊時 20% 機率打出回聲，在敵人之間跳 5 次'],
  ['b_r9echo_head', 'R9-10', 'head', '倒影面具', { st: { critDmg: 0.12, cd: 0.06 } }, [], '暴擊傷害 +12%，技能冷卻 -6%'],
  ['b_r9echo_pants', 'R9-10', 'pants', '鏡面護腿', { st: { hp: 0.08 }, f: { dodge: 0.05 } }, [{ on: 'tick', k: 'shield', cd: 8, pct: 0.07 }], '最大生命 +8%，閃避 +5%；每 8 秒獲得 7% 生命的護盾'],
  ['b_r9source_acc', 'R9-15', 'acc', '第一行程式碼', { st: { dmg: 0.12, hp: 0.06 } }, [{ on: 'kill', k: 'ult', chance: 0.08, cd: 0.5, amt: 0.03 }], '傷害 +12%，最大生命 +6%；擊殺時 8% 機率大招充能 +3%'],
  ['b_r9source_top', 'R9-15', 'top', '分類機外殼', { st: { hp: 0.12, armor: 2 }, el: { eres: 0.1 }, f: { dr: 0.04 } }, [], '最大生命 +12%，護甲 +2，屬性抗性 +10%，受到的傷害 -4%'],
  ['b_r9source_head', 'R9-15', 'head', '失物招領天線', { st: { cd: 0.08 }, f: { bossDmg: 0.1 }, b: { drop: 0.1 } }, [], '技能冷卻 -8%，對首領與精英傷害 +10%，掉寶率 +10%'],
  ['b_r10gate_top', 'R10-5', 'top', '標籤拼布鎧甲', { st: { hp: 0.12, armor: 2 }, el: { eres: 0.1 } }, [], '最大生命 +12%，護甲 +2，屬性抗性 +10%'],
  ['b_r10gate_head', 'R10-5', 'head', '守門者頭盔', { st: { hp: 0.06, cd: 0.06 } }, [{ on: 'tick', k: 'shield', cd: 8, pct: 0.07 }], '最大生命 +6%，技能冷卻 -6%；每 8 秒獲得 7% 生命的護盾'],
  ['b_r10gate_acc', 'R10-5', 'acc', '撕下的九張標籤', { st: { dmg: 0.12, critDmg: 0.1 } }, [{ on: 'crit', k: 'chain', chance: 0.2, cd: 0.4, n: 5, mul: 0.6 }], '傷害 +12%，暴擊傷害 +10%；暴擊時 20% 機率甩出標籤，在敵人之間跳 5 次'],
  ['b_r10printer_pants', 'R10-10', 'pants', '印製機履帶護腿', { st: { hp: 0.1 }, f: { dr: 0.05 } }, [], '最大生命 +10%，受到的傷害 -5%'],
  ['b_r10printer_shoes', 'R10-10', 'shoes', '印章踏靴', { st: { speed: 0.08 } }, [{ on: 'hurt', k: 'nova', chance: 0.15, cd: 1.5, r: 180, mul: 2.0, stun: 0.5 }], '移動速度 +8%；受傷時 15% 機率踩下印章，暈眩周圍的敵人'],
  ['b_r10printer_acc', 'R10-10', 'acc', '最後一卷墨帶', { st: { dmg: 0.12, cd: 0.06 } }, [{ on: 'kill', k: 'ult', chance: 0.08, cd: 0.5, amt: 0.03 }], '傷害 +12%，技能冷卻 -6%；擊殺時 8% 機率大招充能 +3%'],
  ['b_r10tag_acc', 'R10-15', 'acc', '「有用」的標籤', { st: { dmg: 0.15, hp: 0.08 }, el: { eres: 0.15 }, f: { bossDmg: 0.1 } }, [{ on: 'tick', k: 'nova', cd: 6, r: 200, mul: 2.0, kb: 320 }], '全屬性：沒有單一屬性，屬性抗性 +15%；傷害 +15%，最大生命 +8%，對首領與精英傷害 +10%；每 6 秒震開並傷害周圍的敵人'],
  ['b_r10tag_top', 'R10-15', 'top', '核心白袍', { st: { hp: 0.14, armor: 3 }, el: { eres: 0.1 }, f: { dr: 0.05 } }, [], '最大生命 +14%，護甲 +3，屬性抗性 +10%，受到的傷害 -5%'],
  ['b_r10tag_head', 'R10-15', 'head', '單眼掃描頭冠', { st: { crit: 0.06, cd: 0.08 }, b: { drop: 0.12 } }, [], '暴擊率 +6%，技能冷卻 -8%，掉寶率 +12%'],
];
export const BASES = [];
for (const slot of ESLOT_IDS) LOOSE[slot].forEach(([name, fix], i) => BASES.push({ id: `l_${slot}${i}`, kind: 'loose', slot, name, fix }));
for (const s of SETS) ESLOT_IDS.forEach((slot, i) => BASES.push({ id: `s_${s.id}_${slot}`, kind: 'set', slot, set: s.id, name: (s.names || ESET_NAMES[s.el])[i], el: slot === 'acc' && s.el ? s.el : '' }));
for (const [ch, slot, name, el, mod, fx, desc] of UNIQ) BASES.push({ id: `u_${ch}`, kind: 'unique', slot, name, el, mod, fx, desc, ch, stage: ch + '-B' });
for (const rid in R_LOOSE) for (const slot of ESLOT_IDS) R_LOOSE[rid][slot].forEach(([name, fix], i) => BASES.push({ id: `l${rid}_${slot}${i}`, kind: 'loose', slot, name, fix, region: +rid }));
for (const [id, enemy, slot, name, mod, fx, desc] of R_ELITE) BASES.push({ id, kind: 'unique', src: 'elite', floor: 2, slot, name, el: '', mod, fx, desc, enemy, region: +id.match(/_r(\d+)/)[1] });
for (const [id, stage, slot, name, mod, fx, desc] of R_BOSS) BASES.push({ id, kind: 'unique', src: 'boss', floor: 3, slot, name, el: '', mod, fx, desc, stage, region: +stage.slice(1).split('-')[0] });
export const BASE = Object.fromEntries(BASES.map((b) => [b.id, b]));
BASE.b_r10tag_acc.noEl = true;      // TAG 的「有用」標籤：全屬性飾品，不帶單一屬性
export const UNIQUE_BY_STAGE = Object.fromEntries(BASES.filter((b) => b.kind === 'unique' && !b.region).map((b) => [b.stage, b.id]));
// 正式版：每個首領關的專屬裝備（多件，掉的時候抽一件）
export const BOSS_GEAR = {}; for (const b of BASES) if (b.src === 'boss') (BOSS_GEAR[b.stage] = BOSS_GEAR[b.stage] || []).push(b.id);
// 正式版關卡的掉落池：散件 60%（一半是該區專屬款）、那張地圖的套裝 28%、流派套 12%；精英倒下另有機會掉精英專屬
const regionDrop = (region) => region === 1;      // 下城區的飾品沒有屬性
export function pickRegionBase(rng, region, map, elites) {
  if (elites && elites.length && rng() < 0.25) { const pool = BASES.filter((b) => b.src === 'elite' && elites.includes(b.enemy)); if (pool.length) return pool[Math.floor(rng() * pool.length)]; }
  const r = rng(); let pool;
  if (r < 0.6) { const own = rng() < 0.5; pool = BASES.filter((b) => b.kind === 'loose' && (own ? b.region === region : !b.region)); }      // 散件一半是該區專屬款
  else if (r < 0.88) pool = BASES.filter((b) => b.kind === 'set' && SET[b.set].region === region && SET[b.set].map === map);
  if (!pool || !pool.length) pool = BASES.filter((b) => b.kind === 'set' && SET[b.set].type);
  return pool[Math.floor(rng() * pool.length)];
}
export const regionNoEl = regionDrop;
const REGION_EL = { 2: 'ice', 3: 'fire', 4: 'poison', 5: 'gold', 6: 'wind', 7: 'earth', 8: 'thunder' };

// ── 裝備等級：跟著章節走（第 1 章約 2 級、第 27 章 40 級），困難 +2、地獄 +4 ──
export const stageIlv = (chapter, diff) => Math.min(40, Math.round(2 + (chapter - 1) * 38 / 26) + (diff | 0) * 2);

// ── 產生一件裝備 ──
// rng()：0~1 亂數。o = { chapter, diff, el(章節屬性), drop(掉寶加成), floor(最低稀有度), base(指定底材), ilv }
export const RARITY_W = [45, 32, 16, 6, 1];
export function rollRarity(rng, drop = 0, diff = 0, floor = 0, weights = RARITY_W) {
  const boost = (1 + drop) * [1, 1.4, 1.9][diff | 0];
  const w = weights.map((x, i) => (i < floor ? 0 : i >= 2 ? x * boost : x));
  let t = rng() * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < w.length; i++) { t -= w[i]; if (t < 0) return i; }
  return w.length - 1;
}
export function pickBase(rng, chapter, el) {
  // 散件 60%；有屬性的章節：該屬性套 30%、流派套 10%；沒有屬性的章節：流派套 40%
  const r = rng(), types = SETS.filter((s) => s.type);
  let pool;
  if (r < 0.6) pool = BASES.filter((b) => b.kind === 'loose');
  else if (el && SET[el] && r < 0.9) pool = BASES.filter((b) => b.set === el);
  else pool = BASES.filter((b) => b.kind === 'set' && types.some((s) => s.id === b.set));
  return pool[Math.floor(rng() * pool.length)];
}
export function rollAffixes(rng, base, rarity, keep) {
  const n = RARITY[rarity].aff, out = keep ? keep.slice() : [], used = new Set(out.map((a) => a[0]));
  if (base.fix) used.add(base.fix);
  let special = rarity >= 4 ? 1 : 0;      // 傳說：必有 1 條特殊；史詩：30% 機率 1 條特殊
  if (rarity === 3 && rng() < 0.3) special = 1;
  while (out.length < n) {
    const wantSp = special > 0;
    const pool = AFFIXES.filter((a) => !used.has(a.id) && (wantSp ? a.cat === 6 : a.cat !== 6));
    const a = pool[Math.floor(rng() * pool.length)];
    out.push([a.id, Math.round(rng() * 100) / 100]); used.add(a.id); if (wantSp) special--;
  }
  return out;
}
export function makeItem(rng, o) {
  const base = o.base ? BASE[o.base] : o.region ? pickRegionBase(rng, o.region, o.map, o.elites) : pickBase(rng, o.chapter || 1, o.el);
  let r = o.rarity !== undefined ? o.rarity : rollRarity(rng, o.drop || 0, o.diff || 0, o.floor || 0, o.weights);
  if (base.kind === 'unique') r = Math.max(base.floor !== undefined ? base.floor : 3, r);
  const lv = o.ilv || stageIlv(o.chapter || 1, o.diff || 0);
  // 飾品屬性：底材指定的屬性；正式版下城區（無屬性區域）掉的飾品沒有屬性；其他隨機
  const rel = REGION_EL[o.region || base.region];      // 有屬性的區域：飾品一半是該區的屬性
  const el = base.slot !== 'acc' || base.noEl ? '' : base.el ? base.el : (o.region && regionNoEl(o.region)) || base.region === 1 ? '' : rel && rng() < 0.5 ? rel : EL_IDS[Math.floor(rng() * EL_IDS.length)];
  return [base.id, lv, r, 0, rollAffixes(rng, base, r), el];
}
export const itemValid = (it) => Array.isArray(it) && BASE[it[0]] && it[1] >= 1 && it[2] >= 0 && it[2] < RARITY.length;

// ── 強化、分解、重洗 ──
export const ENH_RATE = [1, 1, 0.95, 0.9, 0.8, 0.7, 0.6, 0.5, 0.4, 0.3];      // +0→+1 … +9→+10 的成功率（每次失敗下次 +5%）
export const enhCost = (it) => ({ coins: Math.round(60 + it[1] * 25 * Math.pow(it[3] + 1, 1.35)), shards: (it[3] + 1) * 2 });
export const salvageShards = (it) => [1, 2, 4, 8, 16][it[2]] + Math.floor(it[1] / 10) + it[3];
export const rerollCost = (it) => ({ coins: Math.round(40 + it[1] * 15), shards: [0, 3, 6, 12, 24][it[2]] });

// ── 轉蛋：只用金幣、內容與打怪掉落相同（只出你打過的章節）。保底：20 抽內必出史詩、80 抽內必出傳說 ──
export const GACHA_W = [0, 60, 30, 8.5, 1.5];
export const GACHA_PITY = { epic: 20, legend: 80 };
export const gachaPrice = (ilv) => Math.round((150 + 15 * Math.pow(ilv, 1.6)) / 10) * 10;

// ── 彙總：把穿著的裝備（陣列）整理成戰鬥用的加成 ──
// 裝備這一層的上限（同一項從多件裝備疊加時，超過就截斷）
export const CAP = {
  st: { dmg: 0.5, hp: 0.6, crit: 0.15, critDmg: 0.6, haste: 0.35, cd: 0.25, speed: 0.2, area: 0.35, armor: 5, ult: 0.4, regenPct: 0.012, heal: 0.5, dot: 0.5 },
  f: { dodge: 0.1, dr: 0.12, bossDmg: 0.4, lifesteal: 0.06, execute: 0.12, lowDr: 0.35, killHaste: 0.3, killHeal: 0.015, berserk: 0.35, stunDmg: 0.3, dotDmg: 0.4, fullDmg: 0.3, farDmg: 0.3, minionDmg: 0.5, minionLife: 0.6, moveDmg: 0.2 },
  b: { magnet: 0.6, xp: 0.2, coin: 0.4, drop: 0.5 },
};
const add = (o, k, v) => { o[k] = (o[k] || 0) + v; };
export function equipSummary(items) {
  const s = { st: {}, f: {}, b: {}, stat: {}, fx: [], acc: null, accMul: 0, set: null, allFive: false, resist: {}, adv: {}, sets: {}, setOn: [], pieces: {}, n: 0, eres: 0, elPow: 0, elAdv: 0 };
  const list = (items || []).filter(itemValid);
  const apply = (m, mul = 1) => { if (!m) return; for (const g of ['st', 'f', 'b']) for (const k in m[g] || {}) add(s[g], k, m[g][k] * mul); if (m.el) { s.elPow += m.el.elPow || 0; s.elAdv += m.el.elAdv || 0; s.eres += m.el.eres || 0; } };
  for (const it of list) {
    const base = BASE[it[0]], lv = it[1], r = it[2], m = lvScale(lv) * RARITY[r].mul * enhMul(it[3]);
    s.n++;
    for (const [g, k, v] of MAIN[base.slot]) if (v) { if (g === 'st' && k === 'armor') add(s.st, k, v * m); else if (g === 'st' || g === 'f') add(s[g], k, v * m); }
    const affs = (it[4] || []).slice(); if (base.fix) affs.push([base.fix, 0.6]);
    for (const [id, roll] of affs) {
      const a = AFFIX[id]; if (!a) continue;
      const v = affixVal(id, roll, lv);
      if (a.fx) { s.fx.push(Object.assign({}, a.fx, a.fx.k === 'shield' ? { pct: v } : { chance: v })); continue; }
      const [g, k] = a.to;
      if (g === 'stat') add(s.stat, k, v); else if (g === 'el') s[k] += v; else add(s[g], k, v);
    }
    if (base.kind === 'unique') { apply(base.mod); for (const f of base.fx) s.fx.push(Object.assign({ src: base.id }, f)); }
    if (base.set) add(s.sets, base.set, 1);
    if (base.slot === 'acc') { s.acc = it[5] || base.el || null; s.accMul = m; }
  }
  for (const id in s.sets) {
    const set = SET[id], n = s.sets[id];
    if (n >= 2) { apply(set.s2); s.setOn.push([id, 2]); if (set.el) { add(s.resist, set.el, set.s2.el.res); add(s.adv, set.el, set.s2.el.adv); } }
    if (n >= 4) { apply(set.s4); s.setOn.push([id, 4]); for (const f of set.s4.fx || []) s.fx.push(Object.assign({ src: id }, f)); }
  }
  // 元素：飾品屬性效果、克制、抗性
  if (s.acc) { s.accMul = Math.min(2.5, (0.7 + 0.3 * s.accMul) * (1 + s.elPow)); add(s.adv, s.acc, 0.05 + s.elAdv); }
  if (s.eres) for (const el of EL_IDS) add(s.resist, el, s.eres);
  for (const g of ['st', 'f', 'b']) for (const k in s[g]) if (CAP[g][k] !== undefined) s[g][k] = Math.min(CAP[g][k], s[g][k]);
  if (s.st.armor) s.st.armor = Math.round(s.st.armor * 10) / 10;
  for (const k in s.stat) s.stat[k] = Math.round(s.stat[k]);
  return s;
}

// ── 顯示用 ──
export const itemName = (it) => (it && BASE[it[0]] ? BASE[it[0]].name : '？') + (it && it[3] ? ` +${it[3]}` : '');
export const itemColor = (it) => RARITY[(it && it[2]) | 0].color;
// 主屬性與詞綴的說明文字
export function itemLines(it) {
  const base = BASE[it[0]], lv = it[1], m = lvScale(lv) * RARITY[it[2]].mul * enhMul(it[3]), out = { main: [], fix: '', aff: [], unique: '', set: null, el: '' };
  const nm = { hp: (v) => `最大生命 +${P(v)}`, cd: (v) => `技能冷卻 -${P(v)}`, armor: (v) => `護甲 +${N(v)}`, speed: (v) => `移動速度 +${P(v)}`, dodge: (v) => `閃避 +${P(v)}`, dmg: (v) => `傷害 +${P(v)}` };
  for (const [g, k, v] of MAIN[base.slot]) if (v && nm[k]) out.main.push(nm[k](v * m));
  if (base.slot === 'acc') { const el = it[5] || base.el; if (EL[el]) out.el = `${EL[el].name}屬性：${EL[el].acc}`; }
  if (base.fix) out.fix = AFFIX[base.fix].fmt(affixVal(base.fix, 0.6, lv));
  for (const [id, roll] of it[4] || []) if (AFFIX[id]) out.aff.push({ id, special: AFFIX[id].cat === 6, text: AFFIX[id].fmt(affixVal(id, roll, lv)) });
  if (base.kind === 'unique') out.unique = base.desc;
  if (base.set) out.set = SET[base.set];
  return out;
}
export const affixCat = (id) => AFFIX_CATS[AFFIX[id].cat];
export { SEC };
