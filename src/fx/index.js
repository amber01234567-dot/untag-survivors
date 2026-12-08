// 分支技能專屬特效的登錄處：四組各自一個檔，依固定順序合併（種類索引因此固定）。
import A from './pack_a.js';
import B from './pack_b.js';
import C from './pack_c.js';
import D from './pack_d.js';
import E from './pack_e.js';      // 首領與精英的招式特效
import F from './pack_f.js';      // 區域二（冷凍封存庫）的招式特效
import G from './pack_g.js';      // 區域三（焚化熔爐）的招式特效
import H from './pack_h.js';      // 劇情加入的角色（封存者）
import I from './pack_i.js';      // 區域四（汙染荒地）的招式特效
import J from './pack_j.js';      // 區域五（上城區金庫）的招式特效
import K from './pack_k.js';      // 劇情加入的角色（董事長）
import L from './pack_l.js';      // 區域六（訊號高塔）的招式特效
import M from './pack_m.js';      // 區域七（地底根系）的招式特效
import N from './pack_n.js';      // 區域八（電網中樞）的招式特效
import O from './pack_o.js';      // 區域九（數據之海）的招式特效
import P from './pack_p.js';      // 區域十（系統核心）的招式特效
import Q from './pack_q.js';      // 劇情加入的角色（氣象官）
import R from './pack_r.js';      // 劇情加入的角色（根母）
import S from './pack_s.js';      // 劇情加入的角色（調度中樞）
import T from './pack_t.js';      // 劇情加入的角色（原始碼）
export const PACKS = [A, B, C, D, E, F, G, H, I, J, K, L, M, N, O, P, Q, R, S, T];
const merge = (key) => Object.assign({}, ...PACKS.map((P) => P[key] || {}));
export const FX_PSPR = merge('pspr'), FX_PROJ = merge('projDraw'), FX_GROUND = merge('ground'), FX_BEAM = merge('beam'), FX_OVER = merge('over');
export const FX_SPRITES = PACKS.flatMap((P) => P.sprites || []);
