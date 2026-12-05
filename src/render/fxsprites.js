// 特效、掉落物、閘門的圖片素材（assets/fx/）。沒載到的項目，各處會退回原本的程式繪製。
import { FX_SPRITES } from '../fx/index.js';
export const FXS = {};
const NAMES = ['pk_g1', 'pk_g2', 'pk_g3', 'pk_c', 'pk_h', 'pk_k', 'pk_m', 'pk_x', 'boom', 'slash', 'hit', 'circle', 'gate',
  'bullet', 'knife', 'cleaver', 'blade', 'rune', 'syringe', 'skewer', 'bead', 'ball', 'missile', 'molotov', 'grenade', 'orb', 'mine', 'drone', 'cat', 'lion', 'rat', 'tank', 'decoy',
  'flame', 'fireground', 'coalground', 'dragonring', 'swordqi', 'whirl', 'crack', 'garbageground', 'blackhole', 'zerogrid', 'mandala', 'palm', 'kart', 'dev_barrel', 'dev_turret', 'dev_pylon', 'dev_icebomb', 'dev_brazier', 'dev_water', 'dev_totem', 'dev_gas', 'dev_drum', 'dev_ballista', 'dev_chime', 'dev_boulder', 'dev_smoke', 'sub_log', 'dev_ground', 'dev_drumcharge',
  'evo_starslash', 'evo_starwave', 'evo_wheel', 'evo_skyblade', 'evo_reticle',
  'evo_rockspike', 'evo_chop', 'evo_bigcleaver', 'evo_fist', 'evo_thunderball',
  'evo_tracer', 'evo_lance', 'evo_glaive', 'evo_nuke', 'evo_mushroom', 'skull', 'bit',
  'evo_meatslice', 'evo_moneybag', 'evo_discoball', 'evo_cashnado', 'kebab', 'mothership', 'tiger', 'goldtank', 'dragon', 'evo_peel', 'coindart', 'charm_charge', 'charm_heal', 'charm_pick', 'charm_guard', 'charm_coin', 'charm_mark', 'charm_frost', 'charm_revive', 'charm_learn', 'charm_swift', 'charm_focus', 'charm_treasure',
  'gm_clang', 'gm_taunt', 'gm_guard', 'gm_dome', 'gm_bigwok', 'gm_firewave', 'yx_flame', 'yx_feather', 'yx_bubble', 'yx_wings', 'yx_circle', 'yx_owl', 'yx_lampburst',
  'll_iaiwave', 'll_iaistance', 'll_swordring', 'll_swordburst', 'll_dashtrail',
  'sub_cyclone', 'sub_drum', 'sub_frostring', 'sub_iceshard', 'sub_sporecloud', 'sub_thunder'];
NAMES.push(...FX_SPRITES);
export function loadFxSprites() {
  return Promise.all(NAMES.map((n) => new Promise((res) => {
    const im = new Image(); im.onload = () => { FXS[n] = im; res(); }; im.onerror = () => res();
    im.src = (typeof window !== 'undefined' && window.__FX && window.__FX[n]) || new URL(`../../assets/fx/${n}.webp`, import.meta.url).href;      // 測試頁把特效圖內嵌成一個檔
  })));
}
// 把白色素材染成指定顏色（結果會快取）
const tints = new Map();
export function tinted(name, color) {
  const key = name + color;
  let c = tints.get(key);
  if (c) return c;
  const im = FXS[name];
  if (!im) return null;
  c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
  const g = c.getContext('2d');
  g.drawImage(im, 0, 0); g.globalCompositeOperation = 'source-atop'; g.globalAlpha = 0.72; g.fillStyle = color; g.fillRect(0, 0, c.width, c.height);
  tints.set(key, c);
  return c;
}
