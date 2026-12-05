// 角色打法分支（天賦樹）。每隻角色 3 條分支。整套照 1～100 級設計，分三層開放（40 / 70 / 100 級）。
// 第一層（1～40 級）每條 7 個節點、共 27 點：
//   基礎 ×3（各 5 級）  專屬 ×3（各 3 級，改這隻角色的武器、技能）  流派 ×1（3 級，這條分支的招牌打法）
// 每升一級得 1 點（1 級就有第一點），第一層滿級 40 點 → 最多點滿一條半。
// 節點要在同一條分支投入足夠點數才會開放（req）。
// 節點效果 mod(l)：st → 角色數值   w → 專屬武器數值（m 乘 / a 加 / s 設定，套在進化之後）   f → 旗標（技能、傷害計算讀取）
// type：輸出 / 範圍 / 控場 / 坦 / 召喚 / 支援 / 機動（給玩家看的分類）
import { LEVEL_CAP } from './stats.js';

const sum = (a) => a.reduce((x, y) => x + y, 0);
const pc = (v) => Math.round(v * 1000) / 10;
const pk = (l, ...v) => v[Math.min(l, v.length) - 1];
// 基礎節點（各 5 級）
const basic = (name, per, fmt, mod) => ({ name, max: 5, kind: 'b', req: 0, desc: (l) => fmt(per * l), mod: (l) => mod(per * l) });
const G = {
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
const REQ = [3, 8, 13];      // 三個專屬節點的開放門檻
const X = (name, desc, mod) => ({ name, max: 3, kind: 'x', desc, mod });
const S = (name, desc, mod) => ({ name, max: 3, kind: 's', req: 18, desc, mod });
const B = (id, name, type, desc, basics, xs, style) => ({ id, name, type, desc, nodes: [...basics, ...xs.map((n, i) => Object.assign({ req: REQ[i] }, n)), style] });

export const BRANCHES = {
  laoliu: [
    B('wave', '劍氣', '範圍', '劍氣更多更遠，變成中距離打法', [G.area, G.dmg, G.cd], [
      X('連環劍氣', (l) => `每次揮砍都放出劍氣；劍氣傷害 +${pk(l, 10, 20, 30)}%、射程 +${pk(l, 20, 35, 50)}%`, (l) => ({ w: { s: { waveEvery: 1, waveLife: pk(l, 1.2, 1.35, 1.5) }, m: { waveDmg: pk(l, 1.1, 1.2, 1.3) } } })),
      X('寬刃劍氣', (l) => `劍氣寬度 +${pk(l, 15, 30, 45)}%`, (l) => ({ w: { s: { waveR: pk(l, 1.15, 1.3, 1.45) } } })),
      X('寒芒', (l) => `劍氣讓敵人緩速 ${pk(l, 20, 30, 40)}%，持續 1.5 秒`, (l) => ({ w: { s: { waveSlow: pk(l, 0.2, 0.3, 0.4) } } })),
    ], S('風暴劍域', (l) => `寶具「劍氣風暴」多放一輪${l >= 2 ? `，劍氣傷害 +${pk(l, 0, 20, 40)}%` : ''}`, (l) => ({ f: { ll_storm: 1, ll_stormDmg: pk(l, 0, 0.2, 0.4) } }))),
    B('spin', '旋斬', '範圍', '揮砍變成一整圈，貼身清怪', [G.hp, G.crit, G.area], [
      X('迴旋斬', (l) => `揮砍變成 360 度，範圍 +${pk(l, 5, 10, 15)}%`, (l) => ({ w: { s: { arc: 6.283 }, m: { range: pk(l, 1.05, 1.1, 1.15) } } })),
      X('厚刃', (l) => `雙手劍傷害 +${pk(l, 6, 12, 18)}%、擊退 +${pk(l, 15, 30, 45)}%`, (l) => ({ w: { m: { dmg: pk(l, 1.06, 1.12, 1.18), kb: pk(l, 1.15, 1.3, 1.45) } } })),
      X('浴血', (l) => `造成傷害的 ${pk(l, 1, 2, 3)}% 轉為生命`, (l) => ({ f: { lifesteal: pk(l, 0.01, 0.02, 0.03) } })),
    ], S('收刀迴旋', (l) => `「衝鋒斬」或「劍舞」結束時原地再斬一圈（${pk(l, 2.5, 3.5, 4.5)} 倍傷害）${l >= 3 ? '並暈眩 0.6 秒' : ''}`, (l) => ({ f: { ll_spin: pk(l, 2.5, 3.5, 4.5) } }))),
    B('rush', '衝鋒', '機動', '衝鋒斬冷卻更短，可以連續突進', [G.speed, G.cd, G.critDmg], [
      X('連續突進', (l) => `「衝鋒斬」冷卻 -${pk(l, 15, 28, 40)}%、距離 +${pk(l, 10, 20, 30)}%`, (l) => ({ f: { skillCd: pk(l, 0.85, 0.72, 0.6), ll_dist: pk(l, 0.1, 0.2, 0.3) } })),
      X('破陣', (l) => `「衝鋒斬」傷害 +${pk(l, 30, 60, 90)}%`, (l) => ({ f: { ll_dashDmg: pk(l, 0.3, 0.6, 0.9) } })),
      X('殘影', (l) => `衝鋒後 ${pk(l, 0.4, 0.6, 0.8)} 秒內無敵`, (l) => ({ f: { ll_inv: pk(l, 0.4, 0.6, 0.8) } })),
    ], S('乘勝追擊', (l) => `衝鋒後 3 秒內攻速 +${pk(l, 25, 38, 50)}%、暴擊率 +${pk(l, 15, 22, 30)}%`, (l) => ({ f: { ll_rush: pk(l, 0.25, 0.38, 0.5), ll_rushCrit: pk(l, 0.15, 0.22, 0.3) } }))),
  ],
  xia: [
    B('whirl', '旋風', '範圍', '長時間旋轉清場', [G.area, G.dmg, G.speed], [
      X('不停旋轉', (l) => `「旋風斬」持續時間 3 → ${pk(l, 3.7, 4.4, 5)} 秒，旋轉時移動更快`, (l) => ({ f: { xia_whirlDur: pk(l, 3.7, 4.4, 5) } })),
      X('利刃旋風', (l) => `「旋風斬」傷害 +${pk(l, 15, 30, 45)}%`, (l) => ({ f: { xia_whirlDmg: pk(l, 0.15, 0.3, 0.45) } })),
      X('風壓', (l) => `「旋風斬」範圍 +${pk(l, 8, 16, 24)}%`, (l) => ({ f: { xia_whirlR: pk(l, 0.08, 0.16, 0.24) } })),
    ], S('暴風眼', (l) => `連擊觸發的旋風斬傷害 +${pk(l, 20, 40, 60)}%、範圍 +${pk(l, 8, 16, 25)}%`, (l) => ({ w: { m: { comboMul: pk(l, 1.2, 1.4, 1.6), comboR: pk(l, 1.08, 1.16, 1.25) } } }))),
    B('heavy', '重擊', '輸出', '每一下都很痛，專打首領', [G.dmg, G.boss, G.critDmg], [
      X('蓄力重劈', (l) => `攻擊變慢 15%，但傷害 +${pk(l, 14, 22, 30)}% 並暈眩 ${pk(l, 0.2, 0.3, 0.4)} 秒`, (l) => ({ w: { m: { dmg: pk(l, 1.14, 1.22, 1.3), cd: 1.15 }, s: { hitStun: pk(l, 0.2, 0.3, 0.4) } } })),
      X('破甲', (l) => `被斧頭砍中的敵人 3 秒內受到的傷害 +${pk(l, 5, 10, 15)}%`, (l) => ({ w: { s: { corr: 3, corrV: pk(l, 0.05, 0.1, 0.15) } } })),
      X('趁勢', (l) => `對暈眩中的敵人傷害 +${pk(l, 10, 20, 30)}%`, (l) => ({ f: { stunDmg: pk(l, 0.1, 0.2, 0.3) } })),
    ], S('山崩', (l) => `寶具「裂地斬」傷害 +${pk(l, 15, 25, 35)}%${l >= 3 ? '，暈眩時間 +1 秒' : ''}`, (l) => ({ f: { xia_quake: pk(l, 0.15, 0.25, 0.35), xia_quakeStun: l >= 3 ? 1 : 0 } }))),
    B('bull', '蠻牛', '坦', '高生命、吸血，站著硬扛', [G.hp, G.armor, G.regen], [
      X('飲血', (l) => `造成傷害的 ${pk(l, 2, 3, 4)}% 轉為生命`, (l) => ({ f: { lifesteal: pk(l, 0.02, 0.03, 0.04) } })),
      X('厚皮', (l) => `受到的傷害 -${pk(l, 4, 8, 12)}%`, (l) => ({ f: { dr: pk(l, 0.04, 0.08, 0.12) } })),
      X('戰吼', (l) => `每擊殺一個敵人回復 ${pk(l, 0.4, 0.8, 1.2)}% 最大生命`, (l) => ({ f: { killHeal: pk(l, 0.004, 0.008, 0.012) } })),
    ], S('背水一戰', (l) => `生命越低傷害越高（最多 +${pk(l, 20, 30, 40)}%）；生命低於 30% 時受到的傷害 -${pk(l, 15, 20, 25)}%`, (l) => ({ f: { berserk: pk(l, 0.2, 0.3, 0.4), lowDr: pk(l, 0.15, 0.2, 0.25) } }))),
  ],
  gouqi: [
    B('toxin', '劇毒', '輸出', '毒素疊得更重，中毒的敵人更脆', [G.dmg, G.area, G.dot], [
      X('濃縮毒液', (l) => `毒素傷害 +${pk(l, 25, 50, 80)}%${l >= 2 ? `、持續時間 +${l - 1} 秒` : ''}`, (l) => ({ w: { m: { dot: pk(l, 1.25, 1.5, 1.8) }, a: { dotDur: l - 1 } } })),
      X('淬毒飛刀', (l) => `飛旋菜刀傷害 +${pk(l, 20, 40, 60)}%${l >= 3 ? '，多丟 1 把' : ''}`, (l) => ({ w: { m: { throwDmg: pk(l, 1.2, 1.4, 1.6) }, a: { throwCount: l >= 3 ? 1 : 0 } } })),
      X('趁病要命', (l) => `對中毒、燃燒中的敵人傷害 +${pk(l, 6, 12, 18)}%`, (l) => ({ f: { dotDmg: pk(l, 0.06, 0.12, 0.18) } })),
    ], S('腐蝕', (l) => `被菜刀砍中的敵人 3 秒內受到的傷害 +${pk(l, 7, 11, 15)}%`, (l) => ({ w: { s: { corr: 3, corrV: pk(l, 0.07, 0.11, 0.15) } } }))),
    B('assassin', '暗殺', '輸出', '隱身後暴擊爆發，收割殘血', [G.crit, G.critDmg, G.speed], [
      X('潛行大師', (l) => `「氣息遮蔽」隱身時間 3 → ${pk(l, 3.4, 3.7, 4)} 秒，冷卻 -${pk(l, 5, 10, 15)}%`, (l) => ({ f: { gq_stealth: pk(l, 3.4, 3.7, 4), skillCd: pk(l, 0.95, 0.9, 0.85) } })),
      X('先手', (l) => `對生命 90% 以上的敵人傷害 +${pk(l, 15, 30, 45)}%`, (l) => ({ f: { fullDmg: pk(l, 0.15, 0.3, 0.45) } })),
      X('背刺', (l) => `隱身期間（包含「瞬身暗殺」）的傷害加成再 +${pk(l, 20, 40, 60)}%`, (l) => ({ f: { gq_stab: pk(l, 0.2, 0.4, 0.6) } })),
    ], S('處決', (l) => `非首領的敵人生命低於 ${pk(l, 6, 9, 12)}% 時，攻擊直接擊殺（精英減半）`, (l) => ({ f: { execute: pk(l, 0.06, 0.09, 0.12) } }))),
    B('rats', '鼠群', '召喚', '邊砍邊叫老鼠出來幫忙', [G.hp, G.cd, G.ult], [
      X('呼朋引伴', (l) => `每砍 ${pk(l, 7, 6, 5)} 刀召喚一隻垃圾鼠（最多 ${pk(l, 2, 3, 4)} 隻）`, (l) => ({ w: { s: { ratEvery: pk(l, 7, 6, 5), ratMax: pk(l, 2, 3, 4) } } })),
      X('利牙', (l) => `老鼠的傷害 +${pk(l, 20, 40, 60)}%`, (l) => ({ f: { minionDmg: pk(l, 0.2, 0.4, 0.6) } })),
      X('打不死的鼠輩', (l) => `老鼠的存活時間 +${pk(l, 25, 50, 75)}%`, (l) => ({ f: { minionLife: pk(l, 0.25, 0.5, 0.75) } })),
    ], S('鼠潮', (l) => `寶具「鼠道帝國」的老鼠 14 → ${pk(l, 16, 18, 20)} 隻`, (l) => ({ f: { gq_rats: pk(l, 16, 18, 20) } }))),
  ],
  tingge: [
    B('flurry', '連打', '輸出', '越打越快的極限攻速', [G.dmg, G.crit, G.haste], [
      X('快拳', (l) => `拳套攻速 +${pk(l, 10, 20, 30)}%`, (l) => ({ w: { m: { cd: pk(l, 0.91, 0.83, 0.77) } } })),
      X('寸勁', (l) => `拳套傷害 +${pk(l, 6, 12, 18)}%`, (l) => ({ w: { m: { dmg: pk(l, 1.06, 1.12, 1.18) } } })),
      X('打上癮', (l) => `擊殺敵人後 3 秒內攻速 +${pk(l, 8, 14, 20)}%`, (l) => ({ f: { killHaste: pk(l, 0.08, 0.14, 0.2) } })),
    ], S('節奏', (l) => `連續命中會越打越快（最多 +${pk(l, 20, 30, 40)}% 攻速，2 秒沒出拳就歸零）`, (l) => ({ f: { ramp: pk(l, 0.2, 0.3, 0.4) } }))),
    B('impact', '重拳', '範圍', '每一拳都帶衝擊波', [G.area, G.hp, G.armor], [
      X('震盪', (l) => `每 2 拳就引爆衝擊波（單次威力降低），範圍 +${pk(l, 7, 14, 20)}%`, (l) => ({ w: { s: { combo: 2 }, m: { comboR: pk(l, 1.07, 1.14, 1.2), comboMul: pk(l, 0.6, 0.65, 0.7) } } })),
      X('餘震', (l) => `衝擊波的暈眩時間 +${pk(l, 0.2, 0.4, 0.6)} 秒`, (l) => ({ w: { a: { comboStun: pk(l, 0.2, 0.4, 0.6) } } })),
      X('追打', (l) => `對暈眩中的敵人傷害 +${pk(l, 10, 20, 30)}%`, (l) => ({ f: { stunDmg: pk(l, 0.1, 0.2, 0.3) } })),
    ], S('終結一擊', (l) => `寶具結束時的終極一拳，範圍與傷害 +${pk(l, 20, 35, 50)}%`, (l) => ({ f: { tg_finish: pk(l, 0.2, 0.35, 0.5) } }))),
    B('dodge', '閃身', '機動', '閃避後反擊，高機動', [G.speed, G.cd, G.critDmg], [
      X('殘影', (l) => `「心眼・閃身」冷卻 -${pk(l, 15, 28, 40)}%，無敵時間 +${pk(l, 10, 20, 30)}%`, (l) => ({ f: { skillCd: pk(l, 0.85, 0.72, 0.6), tg_inv: pk(l, 0.1, 0.2, 0.3) } })),
      X('借力', (l) => `閃身衝撞的傷害 +${pk(l, 40, 80, 120)}%`, (l) => ({ f: { tg_dashDmg: pk(l, 0.4, 0.8, 1.2) } })),
      X('看破', (l) => `有 ${pk(l, 3, 6, 9)}% 機率閃避攻擊`, (l) => ({ f: { dodge: pk(l, 0.03, 0.06, 0.09) } })),
    ], S('後發先至', (l) => `閃身後 2.5 秒內受到的傷害 -${pk(l, 20, 30, 40)}%，而且每一拳都帶衝擊波`, (l) => ({ f: { tg_counter: pk(l, 0.2, 0.3, 0.4) } }))),
  ],
  shaonian: [
    B('homer', '全壘打', '控場', '把敵人打飛、打暈', [G.area, G.hp, G.armor], [
      X('強力揮棒', (l) => `擊退距離 +${pk(l, 20, 35, 50)}%，揮擊附帶 ${pk(l, 0.1, 0.2, 0.3)} 秒暈眩`, (l) => ({ w: { m: { kb: pk(l, 1.2, 1.35, 1.5) }, s: { hitStun: pk(l, 0.1, 0.2, 0.3) } } })),
      X('趁暈追打', (l) => `對暈眩中的敵人傷害 +${pk(l, 10, 20, 30)}%`, (l) => ({ f: { stunDmg: pk(l, 0.1, 0.2, 0.3) } })),
      X('加長球棒', (l) => `揮擊範圍 +${pk(l, 6, 12, 18)}%`, (l) => ({ w: { m: { range: pk(l, 1.06, 1.12, 1.18) } } })),
    ], S('全場清壘', (l) => `「狼牙暴風擊」變成 360 度，暈眩 ${pk(l, 0.8, 1, 1.2)} 秒${l >= 2 ? `，傷害 +${pk(l, 0, 20, 40)}%` : ''}`, (l) => ({ f: { sn_spin: pk(l, 0.8, 1, 1.2), sn_spinDmg: pk(l, 0, 0.2, 0.4) } }))),
    B('ball', '鐵球', '輸出', '彈跳鐵球，遠距離打法', [G.dmg, G.crit, G.critDmg], [
      X('強化鐵球', (l) => `鐵球傷害 +${pk(l, 20, 35, 50)}%，多彈跳 ${pk(l, 1, 1, 2)} 次`, (l) => ({ w: { m: { ballDmg: pk(l, 1.2, 1.35, 1.5) }, a: { ballBounce: pk(l, 1, 1, 2) } } })),
      X('觸身球', (l) => `鐵球命中附帶 ${pk(l, 0.15, 0.3, 0.45)} 秒暈眩`, (l) => ({ w: { s: { ballStun: pk(l, 0.15, 0.3, 0.45) } } })),
      X('滿壘', (l) => `「狼牙暴風擊」打出的鐵球 3 → ${pk(l, 5, 7, 9)} 顆`, (l) => ({ f: { sn_balls: pk(l, 5, 7, 9) } })),
    ], S('雙響', (l) => pk(l, '每次甩出 2 顆鐵球', '每次甩出 2 顆鐵球，鐵球傷害 +15%', '每次甩出 3 顆鐵球，鐵球傷害 +15%'), (l) => ({ w: { s: { ballCount: pk(l, 2, 2, 3) }, m: { ballDmg: pk(l, 1, 1.15, 1.15) } } }))),
    B('rage', '暴走', '輸出', '殺得越多打得越快', [G.speed, G.cd, G.haste], [
      X('殺紅眼', (l) => `擊殺敵人後 3 秒內攻速 +${pk(l, 8, 14, 20)}%`, (l) => ({ f: { killHaste: pk(l, 0.08, 0.14, 0.2) } })),
      X('嗜血', (l) => `每擊殺一個敵人回復 ${pk(l, 0.4, 0.8, 1.2)}% 最大生命`, (l) => ({ f: { killHeal: pk(l, 0.004, 0.008, 0.012) } })),
      X('蠻力', (l) => `生命越低傷害越高（最多 +${pk(l, 10, 20, 30)}%）`, (l) => ({ f: { berserk: pk(l, 0.1, 0.2, 0.3) } })),
    ], S('沒完沒了', (l) => `寶具「狼牙制裁」持續時間 3 → ${pk(l, 3.5, 4, 4.5)} 秒`, (l) => ({ f: { sn_slam: pk(l, 3.5, 4, 4.5) } }))),
  ],
  feijie: [
    B('quick', '快槍', '輸出', '彈匣更大、換彈更快，持續火力', [G.dmg, G.cd, G.haste], [
      X('加長彈匣', (l) => `彈匣 +${pk(l, 2, 3, 4)} 發，裝填時間 -${pk(l, 15, 28, 40)}%`, (l) => ({ w: { a: { mag: pk(l, 2, 3, 4) }, m: { reload: pk(l, 0.85, 0.72, 0.6) } } })),
      X('快速擊發', (l) => `射擊間隔 -${pk(l, 5, 10, 15)}%`, (l) => ({ w: { m: { cd: pk(l, 0.95, 0.9, 0.85) } } })),
      X('跳彈', (l) => `子彈命中後會彈向另一個敵人 ${pk(l, 1, 2, 3)} 次`, (l) => ({ w: { a: { bounce: pk(l, 1, 2, 3) } } })),
    ], S('全彈發射', (l) => `「扇形連射」同時射擊的目標 6 → ${pk(l, 8, 10, 12)} 個${l >= 3 ? '，傷害 +25%' : ''}`, (l) => ({ f: { fj_fan: pk(l, 8, 10, 12), fj_fanDmg: l >= 3 ? 0.25 : 0 } }))),
    B('snipe', '狙擊', '輸出', '射得慢但每發都很痛，專打首領', [G.crit, G.critDmg, G.boss], [
      X('瞄準射擊', (l) => `射擊變慢 25%，但傷害 +${pk(l, 20, 30, 40)}%、貫穿 +${l}`, (l) => ({ w: { m: { cd: 1.25, dmg: pk(l, 1.2, 1.3, 1.4) }, a: { pierce: l } } })),
      X('遠距優勢', (l) => `對遠處（約半個畫面外）的敵人傷害 +${pk(l, 8, 16, 24)}%`, (l) => ({ f: { farDmg: pk(l, 0.08, 0.16, 0.24) } })),
      X('第一槍', (l) => `對生命 90% 以上的敵人傷害 +${pk(l, 15, 30, 45)}%`, (l) => ({ f: { fullDmg: pk(l, 0.15, 0.3, 0.45) } })),
    ], S('一槍斃命', (l) => `對首領與精英傷害 +${pk(l, 8, 14, 20)}%；寶具每一槍傷害 +${pk(l, 8, 14, 20)}%`, (l) => ({ f: { bossDmg: pk(l, 0.08, 0.14, 0.2), fj_eye: pk(l, 0.08, 0.14, 0.2) } }))),
    B('burst', '爆裂彈', '範圍', '每一發子彈都會爆炸', [G.area, G.dmg, G.dot], [
      X('爆裂彈頭', (l) => `每一發都是爆裂彈（爆炸半徑 ${pk(l, 50, 56, 62)}）`, (l) => ({ w: { s: { allAoe: pk(l, 50, 56, 62) } } })),
      X('震撼彈', (l) => `爆炸附帶 ${pk(l, 0.1, 0.2, 0.3)} 秒暈眩`, (l) => ({ w: { s: { hitStun: pk(l, 0.1, 0.2, 0.3) } } })),
      X('燃燒彈', (l) => `爆炸會點燃敵人（每秒 ${pk(l, 6, 8, 10)} 點，持續 3 秒）`, (l) => ({ w: { s: { dot: pk(l, 6, 8, 10), dotEl: 1, dotDur: 3 } } })),
    ], S('火上加油', (l) => `對燃燒、中毒中的敵人傷害 +${pk(l, 10, 20, 30)}%`, (l) => ({ f: { dotDmg: pk(l, 0.1, 0.2, 0.3) } }))),
  ],
};

// ── 分支技能：在一條分支投入 SKILL_REQ 點後，可以把角色的技能（空白鍵）換成這條分支的招 ──
export const SKILL_REQ = 8;
const SK = {
  laoliu: {
    wave: { id: 'll_iai', name: '拔刀斬', cd: 6, desc: '原地蓄力半秒，朝前方斬出一道貫穿整條線的巨大劍氣。' },
    spin: { id: 'll_dance', name: '劍舞', cd: 9, desc: '原地連續迴旋斬 2 秒，把周圍的敵人吸過來，最後一斬把他們震開。期間受到的傷害 -30%。' },
    rush: { id: 'll_charge2', name: '二段衝鋒斬', cd: 7, desc: '衝鋒斬可以連續使出兩次，第二段結束後才開始冷卻。' },
  },
  xia: {
    whirl: { id: 'xia_whirl2', name: '颶風斬', cd: 9, desc: '旋風斬範圍更大，而且會把周圍的敵人捲進來。' },
    heavy: { id: 'xia_cleave', name: '斷頭斬', cd: 8, desc: '蓄力後朝前方重劈一斧，造成巨大傷害並暈眩 1 秒，對首領與精英傷害 +50%。' },
    bull: { id: 'xia_roar', name: '戰吼', cd: 12, desc: '大吼震退周圍敵人，回復 15% 最大生命，4 秒內受到的傷害 -40%。' },
  },
  gouqi: {
    toxin: { id: 'gq_burst', name: '毒爆', cd: 8, desc: '引爆周圍中毒敵人身上的毒素，每個都會炸傷旁邊的敵人；同時讓附近的敵人中毒。' },
    assassin: { id: 'gq_blink', name: '瞬身暗殺', cd: 9, desc: '瞬間移動到最近的首領、精英或敵人身邊，給予必定暴擊的一刀，然後進入隱身。' },
    rats: { id: 'gq_call', name: '鼠群突襲', cd: 10, desc: '立刻召喚 5 隻垃圾鼠攻擊敵人。' },
  },
  tingge: {
    flurry: { id: 'tg_barrage', name: '百裂拳', cd: 7, desc: '1.5 秒內朝前方連打 12 拳，期間受到的傷害 -30%。' },
    impact: { id: 'tg_slam', name: '崩山', cd: 8, desc: '蓄力捶地，震出大範圍衝擊波並暈眩 1 秒。' },
    dodge: { id: 'tg_dash2', name: '連閃', cd: 6, desc: '心眼・閃身可以連續使出兩次，第二次結束後才開始冷卻。' },
  },
  shaonian: {
    homer: { id: 'sn_double', name: '左右開弓', cd: 9, desc: '狼牙暴風擊連揮兩次。' },
    ball: { id: 'sn_magic', name: '魔球', cd: 8, desc: '投出一顆貫穿整條線的雷電大鐵球，命中的敵人會暈眩，同時甩出尖刺鐵球。' },
    rage: { id: 'sn_frenzy', name: '狂暴', cd: 12, desc: '5 秒內攻速 +50%、移動速度 +20%。' },
  },
  feijie: {
    quick: { id: 'fj_fan2', name: '連環快拔', cd: 8, desc: '快拔連射連續打出兩輪，並立即裝填。' },
    snipe: { id: 'fj_pierce', name: '穿甲狙擊', cd: 8, desc: '瞄準半秒後開出貫穿整條線的一槍（必定暴擊），優先瞄準首領與精英，對他們傷害 +60%。' },
    burst: { id: 'fj_bomb', name: '定時炸彈', cd: 8, desc: '在最近的 5 個敵人身上裝炸彈，隨後依序引爆。' },
  },
};
for (const c in SK) for (const b of BRANCHES[c]) if (SK[c][b.id]) b.skill = SK[c][b.id];
// 配點與選擇 → 實際使用的分支技能（沒解鎖或沒選就回傳 null，用角色原本的技能）
export function branchSkill(charId, alloc, sel) {
  const b = BRANCHES[charId] && BRANCHES[charId][sel];
  return b && b.skill && alloc && Array.isArray(alloc[sel]) && sum(alloc[sel]) >= SKILL_REQ ? b.skill : null;
}

export const BRANCH_NODES = 7;
export const BRANCH_MAX = 27;      // 第一層一條分支點滿的點數
// 分支點數：每升一級 1 點（1 級就有第一點）
export const branchPoints = (rank) => Math.min((rank | 0) + 1, LEVEL_CAP);
// 某條分支的某個節點現在能不能點（row = 這條分支各節點的等級）
export const nodeOpen = (b, row, k) => sum(row) - row[k] >= b.nodes[k].req;
export const maxAlloc = (charId, i) => BRANCHES[charId][i].nodes.map((n) => n.max);
// 把配點整理成合法的值：[[7 個節點等級] × 3]。不超過節點上限、開放門檻與可用點數
export function cleanAlloc(charId, alloc, rank) {
  const br = BRANCHES[charId]; if (!br) return [];
  let left = rank === undefined ? 999 : branchPoints(rank);
  return br.map((b, i) => {
    const src = alloc && Array.isArray(alloc[i]) ? alloc[i] : [], row = b.nodes.map(() => 0);
    b.nodes.forEach((n, k) => {      // 節點依門檻由低到高排列，照順序檢查即可
      const v = Math.max(0, Math.min(n.max, Math.floor(+src[k] || 0), left));
      if (v && sum(row) >= n.req) { row[k] = v; left -= v; }
    });
    return row;
  });
}
export const allocSpent = (alloc) => (alloc || []).reduce((a, r) => a + (Array.isArray(r) ? sum(r) : 0), 0);
// 配點 → 合併後的效果。旗標預設相加；skillCd 相乘
export function branchMods(charId, alloc) {
  const out = { st: {}, w: { m: {}, a: {}, s: {} }, f: {} }, br = BRANCHES[charId];
  if (!br || !alloc) return out;
  br.forEach((b, i) => {
    const row = Array.isArray(alloc[i]) ? alloc[i] : [];
    b.nodes.forEach((n, k) => {
      const l = Math.min(n.max, row[k] | 0); if (l <= 0) return;
      const m = n.mod(l);
      if (m.st) for (const key in m.st) out.st[key] = (out.st[key] || 0) + m.st[key];
      if (m.f) for (const key in m.f) out.f[key] = key === 'skillCd' ? (out.f[key] || 1) * m.f[key] : (out.f[key] || 0) + m.f[key];
      if (m.w) { for (const key in m.w.m || {}) out.w.m[key] = (out.w.m[key] || 1) * m.w.m[key]; for (const key in m.w.a || {}) out.w.a[key] = (out.w.a[key] || 0) + m.w.a[key]; Object.assign(out.w.s, m.w.s || {}); }
    });
  });
  return out;
}
