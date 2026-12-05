// 角色打法分支（天賦樹）。每隻角色 3 條分支，每條 4 個節點，要照順序點。
// 節點：前 2 個取自通用效果（G），後 2 個是角色專屬改動。
//   st → 角色數值（recalc 時套用）   w → 專屬武器數值（m 乘 / a 加 / s 設定，套在進化之後）   f → 旗標（技能、傷害計算讀取）
// type：輸出 / 範圍 / 控場 / 坦 / 召喚 / 支援 / 機動（給玩家看的分類，也對應裝備屬性）
const G = {
  dmg: { name: '強攻', desc: '傷害 +8%', st: { dmg: 0.08 } },
  crit: { name: '精準', desc: '暴擊率 +6%', st: { crit: 0.06 } },
  critDmg: { name: '致命', desc: '暴擊傷害 +25%', st: { critDmg: 0.25 } },
  area: { name: '擴張', desc: '攻擊範圍 +10%', st: { area: 0.10 } },
  hp: { name: '強韌', desc: '最大生命 +12%', st: { hp: 0.12 } },
  armor: { name: '堅甲', desc: '護甲 +2', st: { armor: 2 } },
  speed: { name: '迅捷', desc: '移動速度 +8%', st: { speed: 0.08 } },
  cd: { name: '專注', desc: '冷卻 -8%', st: { cd: 0.08 } },
  boss: { name: '獵首', desc: '對首領與精英傷害 +15%', f: { bossDmg: 0.15 } },
};
const N = (name, desc, mod) => Object.assign({ name, desc }, mod);
const B = (id, name, type, desc, nodes) => ({ id, name, type, desc, nodes });

export const BRANCHES = {
  laoliu: [
    B('wave', '劍氣', '範圍', '劍氣更多更遠，變成中距離打法', [G.area, G.dmg,
      N('連環劍氣', '每次揮砍都放出劍氣，劍氣傷害 +25%、飛得更遠', { w: { s: { waveEvery: 1, waveLife: 1.5 }, m: { waveDmg: 1.25 } } }),
      N('三重風暴', '寶具「劍氣風暴」多放一輪', { f: { ll_storm3: 1 } })]),
    B('spin', '旋斬', '範圍', '揮砍變成一整圈，貼身清怪', [G.hp, G.crit,
      N('迴旋斬', '揮砍變成 360 度，範圍 +15%', { w: { s: { arc: 6.283 }, m: { range: 1.15 } } }),
      N('收刀迴旋', '「衝鋒斬」結束時原地再斬一圈，造成大量傷害', { f: { ll_spin: 1 } })]),
    B('rush', '衝鋒', '機動', '衝鋒斬冷卻更短，可以連續突進', [G.speed, G.cd,
      N('連續突進', '「衝鋒斬」冷卻 -40%、距離 +30%', { f: { skillCd: 0.6, ll_dist: 1.3 } }),
      N('乘勝追擊', '衝鋒後 3 秒內攻速 +50%、暴擊率 +30%', { f: { ll_rush: 1 } })]),
  ],
  xia: [
    B('whirl', '旋風', '範圍', '長時間旋轉清場', [G.area, G.dmg,
      N('不停旋轉', '「旋風斬」持續時間 3 → 5 秒，旋轉時移動更快', { f: { xia_whirlDur: 5 } }),
      N('暴風眼', '連擊觸發的旋風斬傷害 +60%、範圍 +25%', { w: { m: { comboMul: 1.6, comboR: 1.25 } } })]),
    B('heavy', '重擊', '輸出', '每一下都很痛，專打首領', [G.dmg, G.boss,
      N('蓄力重劈', '攻擊變慢 15%，但傷害 +30% 並短暫暈眩', { w: { m: { dmg: 1.3, cd: 1.15 }, s: { hitStun: 0.4 } } }),
      N('山崩', '寶具「裂地斬」傷害 +35%', { f: { xia_quake: 1.35 } })]),
    B('bull', '蠻牛', '坦', '高生命、吸血，站著硬扛', [G.hp, G.armor,
      N('飲血', '造成傷害的 4% 轉為生命', { f: { lifesteal: 0.04 } }),
      N('背水一戰', '生命越低傷害越高（最多 +40%）；生命低於 30% 時受到的傷害 -25%', { f: { berserk: 0.4, lowDr: 0.25 } })]),
  ],
  gouqi: [
    B('toxin', '劇毒', '輸出', '毒素疊得更重，中毒的敵人更脆', [G.dmg, G.area,
      N('濃縮毒液', '毒素傷害 +80%、持續時間 +2 秒', { w: { m: { dot: 1.8 }, a: { dotDur: 2 } } }),
      N('腐蝕', '被菜刀砍中的敵人 3 秒內受到的傷害 +15%', { w: { s: { corr: 3, corrV: 0.15 } } })]),
    B('assassin', '暗殺', '輸出', '隱身後暴擊爆發，收割殘血', [G.crit, G.critDmg,
      N('潛行大師', '「氣息遮蔽」隱身時間 3 → 4 秒', { f: { gq_stealth: 4 } }),
      N('處決', '非首領的敵人生命低於 12% 時，攻擊直接擊殺', { f: { execute: 0.12 } })]),
    B('rats', '鼠群', '召喚', '邊砍邊叫老鼠出來幫忙', [G.hp, G.cd,
      N('呼朋引伴', '每砍 5 刀召喚一隻垃圾鼠（最多 4 隻）', { w: { s: { ratEvery: 5 } } }),
      N('鼠潮', '寶具「鼠道帝國」的老鼠 14 → 18 隻，存活更久', { f: { gq_rats: 18 } })]),
  ],
  tingge: [
    B('flurry', '連打', '輸出', '越打越快的極限攻速', [G.dmg, G.crit,
      N('快拳', '攻速 +30%', { w: { m: { cd: 0.77 } } }),
      N('節奏', '連續命中會越打越快（最多 +40% 攻速，2 秒沒出拳就歸零）', { f: { ramp: 0.4 } })]),
    B('impact', '重拳', '範圍', '每一拳都帶衝擊波', [G.area, G.hp,
      N('震盪', '每 2 拳就引爆衝擊波（單次威力降低），範圍 +20%', { w: { s: { combo: 2 }, m: { comboR: 1.2, comboMul: 0.7 } } }),
      N('終結一擊', '寶具結束時的終極一拳，範圍與傷害 +50%', { f: { tg_finish: 1.5 } })]),
    B('dodge', '閃身', '機動', '閃避後反擊，高機動', [G.speed, G.cd,
      N('殘影', '「心眼・閃身」冷卻 -40%，無敵時間更長', { f: { skillCd: 0.6, tg_inv: 1.3 } }),
      N('後發先至', '閃身後 2.5 秒內受到的傷害 -40%，而且每一拳都帶衝擊波', { f: { tg_counter: 1 } })]),
  ],
  shaonian: [
    B('homer', '全壘打', '控場', '把敵人打飛、打暈', [G.area, G.hp,
      N('強力揮棒', '擊退距離 +50%，揮擊附帶 0.3 秒暈眩', { w: { m: { kb: 1.5 }, s: { hitStun: 0.3 } } }),
      N('全場清壘', '「狼牙暴風擊」變成 360 度，暈眩時間加倍', { f: { sn_spin: 1 } })]),
    B('ball', '鐵球', '輸出', '彈跳鐵球，遠距離打法', [G.dmg, G.crit,
      N('強化鐵球', '鐵球傷害 +50%，多彈跳 2 次', { w: { m: { ballDmg: 1.5 }, a: { ballBounce: 2 } } }),
      N('雙響', '每次甩出 2 顆鐵球', { w: { s: { ballCount: 2 } } })]),
    B('rage', '暴走', '輸出', '殺得越多打得越快', [G.speed, G.cd,
      N('殺紅眼', '擊殺敵人後 3 秒內攻速 +20%', { f: { killHaste: 0.2 } }),
      N('沒完沒了', '寶具「狼牙制裁」持續時間 3 → 4.5 秒', { f: { sn_slam: 4.5 } })]),
  ],
  feijie: [
    B('quick', '快槍', '輸出', '彈匣更大、換彈更快，持續火力', [G.dmg, G.cd,
      N('加長彈匣', '彈匣 +4 發，裝填時間 -40%', { w: { a: { mag: 4 }, m: { reload: 0.6 } } }),
      N('全彈發射', '「扇形連射」同時射擊的目標 6 → 10 個', { f: { fj_fan: 10 } })]),
    B('snipe', '狙擊', '輸出', '射得慢但每發都很痛，專打首領', [G.crit, G.critDmg,
      N('瞄準射擊', '射擊變慢 25%，但傷害 +40%、貫穿 +3', { w: { m: { cd: 1.25, dmg: 1.4 }, a: { pierce: 3 } } }),
      N('一槍斃命', '對首領與精英傷害 +20%；寶具每一槍傷害 +20%', { f: { bossDmg: 0.2, fj_eye: 1.2 } })]),
    B('burst', '爆裂彈', '範圍', '每一發子彈都會爆炸', [G.area, G.dmg,
      N('爆裂彈頭', '每一發都是爆裂彈（爆炸範圍較小）', { w: { s: { allAoe: 62 } } }),
      N('燃燒彈', '爆炸會點燃敵人', { w: { s: { dot: 10, dotEl: 1, dotDur: 3 } } })]),
  ],
};

export const BRANCH_NODES = 4;
// 分支點數：隨角色熟練度取得。滿階共 6 點，可以點滿一條再加兩點，或分散投資
const PT_RANKS = [1, 3, 5, 7, 9, 10];
// （過渡）分支還是舊的 4 節點結構：先按等級比例給 1～6 點。改成新結構後會變成每級 1 點
export const branchPoints = (rank) => PT_RANKS.filter((r) => rank + 1 >= r * 4).length;
export const nextPointRank = (rank) => { const r = PT_RANKS.find((x) => x * 4 > rank + 1); return r ? r * 4 - 1 : 0; };
// 把配點（[a, b, c] 各 0..4）整理成合法的值：不超過節點數與可用點數
export function cleanAlloc(charId, alloc, rank) {
  const br = BRANCHES[charId]; if (!br) return [0, 0, 0];
  let left = rank === undefined ? 99 : branchPoints(rank);
  return br.map((_, i) => { const n = Math.max(0, Math.min(BRANCH_NODES, Math.floor(+(alloc && alloc[i]) || 0), left)); left -= n; return n; });
}
// 配點 → 合併後的效果
export function branchMods(charId, alloc) {
  const out = { st: {}, w: { m: {}, a: {}, s: {} }, f: {} }, br = BRANCHES[charId];
  if (!br || !alloc) return out;
  br.forEach((b, i) => {
    for (let k = 0; k < Math.min(BRANCH_NODES, alloc[i] | 0); k++) {
      const n = b.nodes[k];
      if (n.st) for (const key in n.st) out.st[key] = (out.st[key] || 0) + n.st[key];
      if (n.f) for (const key in n.f) out.f[key] = key === 'skillCd' ? (out.f[key] || 1) * n.f[key] : Math.max(out.f[key] || 0, n.f[key]);
      if (n.w) { for (const key in n.w.m || {}) out.w.m[key] = (out.w.m[key] || 1) * n.w.m[key]; for (const key in n.w.a || {}) out.w.a[key] = (out.w.a[key] || 0) + n.w.a[key]; Object.assign(out.w.s, n.w.s || {}); }
    }
  });
  return out;
}
