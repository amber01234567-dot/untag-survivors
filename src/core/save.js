// 局外成長存檔（localStorage）。SAVE_VERSION 升版時在 migrate() 補欄位即可，舊存檔不會壞。
import { CHARS, CHAR_LIST, MASTERY } from '../data/characters.js';
import { TALENTS, TALENT_PAGES, emptyBonus } from '../data/upgrades.js';
import { STAGES, DIFFS } from '../data/chapters.js';
import '../data/regions.js';      // 正式版關卡要先登記進 STAGES，存檔讀進來時才不會被當成不存在的關卡濾掉
import { WEAPONS, SUB_WEAPONS } from '../data/weapons.js';
import { EL, EL_IDS, SLOTS, ARMOR_SLOTS, MAX_STAR, DROP, gearId, CHAPTER_EL as CHAPTER_ELS } from '../data/gear.js';

import { ESLOT_IDS, BASE, BASES, RARITY, AFFIX, ILV_MAX, ENH_MAX, BAG_MAX, ENH_RATE, makeItem, rollAffixes, itemValid, reqLevel, stageIlv, enhCost, salvageShards, rerollCost, GACHA_W, GACHA_PITY, gachaPrice, UNIQUE_BY_STAGE, BOSS_GEAR, equipSummary } from '../data/equip.js';
import { CHARMS, CHARM, CHARM_MAX, CHARM_PRICE, CHARM_DROP, charmVal } from '../data/charms.js';
import { SKIN, skinOnSale } from '../data/skins.js';
import { SAVE_KEY, IS_TEST, LEGACY_KEY, LEGACY_DONE_KEY } from './config.js';
import { BRANCHES, branchPoints, cleanAlloc, allocSpent, nodeOpen, branchSkill } from '../data/branches.js';
import { STAT, STAT_CAP, statPoints, cleanStats, applyStats, levelNeed } from '../data/stats.js';
import { LEVEL_CAP } from '../data/stats.js';
import { world } from '../net/world.js';
import { wbPrepare, wbReward } from '../data/wboss.js';
import { MATS, MAT, SUP, SUPPLIES, MAT_MAX, SUP_MAX, CARRY, supActive } from '../data/supply.js';
const KEY = SAVE_KEY;      // v3：新的存檔名稱，不讀寫現行版本的存檔
export const SAVE_VERSION = 3;
const DEV = new URLSearchParams(location.search).get('dev') === '1' || (typeof window !== 'undefined' && !!window.__TEST);

function fresh() {
  return { v: SAVE_VERSION, name: '', coins: 0, talents: {}, chars: {}, gear: {}, equip: {}, evos: {}, evoSel: {}, subSel: [], mats: {}, sups: {}, supSel: [], gift: { day: '', res: [], crate: '' }, charms: {}, charmSel: '', bag: [], bagN: 1, wear: {}, shards: 0, gacha: { n: 0, e: 0, l: 0 }, skins: [], skinSel: {}, branch: {}, stats2: {}, unlocked: [], cleared: {}, seen: {}, char: 'tingge',
    settings: { sfx: 0.5, music: 0.35, shake: true, dmgNum: true }, stats: { runs: 0, wins: 0, kills: 0 }, tut: 0, tour: 0, open: 0, gk: 0 };
}
function migrate(s) {
  const f = fresh();
  if (s.tut === undefined) { s.tut = 9; s.tour = 9; s.open = 1; }      // 新手引導上線前就有的存檔：不再跑教學，功能全部開放
  if ((s.v || 1) < 2 && Array.isArray(s.unlocked)) {        // v2：角色全面免費，退還先前花在解鎖上的金幣
    const PRICY = ['xia', 'yingzhang', 'tk', 'moumou', 'laojin', 'nongfu'];
    for (const id of s.unlocked) s.coins = (s.coins || 0) + (PRICY.includes(id) ? 900 : 600);
    s.unlocked = [];
  }
  for (const k in f) if (s[k] === undefined) s[k] = f[k];
  if ((s.v || 1) < 3) { convertChars(s); convertGear(s); }
  for (const k in f.settings) if (s.settings[k] === undefined) s.settings[k] = f.settings[k];
  s.v = SAVE_VERSION;
  return s;
}

// v3：舊的熟練度（0～10 階，每階要 80＋70×階 經驗）換成新的角色等級（1～100）。
// 把這隻角色累積的經驗總量照新曲線重新換算；至少等於「舊熟練度＋1」級
const OLD_NEED = (r) => 80 + r * 70;
function convertChars(s) {
  if (!s.chars || typeof s.chars !== 'object') return;
  for (const id in s.chars) {
    const c = s.chars[id]; if (!c || typeof c !== 'object') continue;
    const r0 = Math.max(0, Math.min(10, Math.floor(+c.rank) || 0));
    let total = Math.max(0, Math.floor(+c.xp) || 0); for (let r = 0; r < r0; r++) total += OLD_NEED(r);
    let rank = 0; while (rank < LEVEL_CAP - 1 && total >= levelNeed(rank)) { total -= levelNeed(rank); rank++; }
    if (rank < r0) { rank = r0; total = 0; }
    s.chars[id] = { xp: total, rank };
  }
}
// v3：舊的元素裝備（每角色各自、升星制）轉成新背包裡的套裝件。1～2 星→精良、3～4 星→稀有、5 星→史詩
function convertGear(s) {
  if (!s.gear || typeof s.gear !== 'object' || (s.bag && s.bag.length)) return;
  s.bag = []; s.bagN = s.bagN || 1; s.wear = s.wear || {};
  for (const c in s.gear) {
    const g = s.gear[c]; if (!g || typeof g !== 'object') continue;
    for (const key in g) {
      const [el, slot] = key.split('_'), star = +g[key] || 0, bid = 's_' + el + '_' + slot;
      if (!BASE[bid] || !star) continue;
      const ch = 8 + 3 * EL_IDS.indexOf(el), lv = ((s.chars && s.chars[c] && s.chars[c].rank) || 0) + 1;      // 物品等級不超過角色換算後的等級：匯入後馬上穿得上
      const it = makeItem(Math.random, { base: bid, chapter: ch, ilv: Math.max(1, Math.min(stageIlv(ch, 0), lv + 5)), rarity: star >= 5 ? 3 : star >= 3 ? 2 : 1 });
      const u = s.bagN++; s.bag.push({ u, i: it, lk: 1, f: 0 });
      if (s.equip && s.equip[c] && s.equip[c][slot] === el) (s.wear[c] || (s.wear[c] = {}))[slot] = u;
    }
  }
}

const CODE_PREFIX = 'LUHAI1.';
function b64enc(str) { const u = new TextEncoder().encode(str); let b = ''; for (let i = 0; i < u.length; i++) b += String.fromCharCode(u[i]); return btoa(b).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
function b64dec(str) { const b = atob(str.replace(/-/g, '+').replace(/_/g, '/')); const u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return new TextDecoder().decode(u); }
function checksum(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); }
// 匯入的資料不可信：型別不對的欄位換回預設值，數字夾在合理範圍內，不認得的角色 / 天賦 / 關卡丟掉
function sanitize(s) {
  { const bs = {}; if (s.brSkill && typeof s.brSkill === 'object' && !Array.isArray(s.brSkill)) for (const c in s.brSkill) if (BRANCHES[c] && [-1, 0, 1, 2].includes(s.brSkill[c])) bs[c] = s.brSkill[c]; s.brSkill = bs; }
  { const st = {}; if (s.stats2 && typeof s.stats2 === 'object' && !Array.isArray(s.stats2)) for (const c in s.stats2) if (CHARS[c]) st[c] = cleanStats(s.stats2[c]); s.stats2 = st; }
  { const br = {}; if (s.branch && typeof s.branch === 'object' && !Array.isArray(s.branch)) for (const c in s.branch) if (BRANCHES[c] && Array.isArray(s.branch[c])) br[c] = cleanAlloc(c, s.branch[c]); s.branch = br; }
  const f = fresh(), obj = (v) => v && typeof v === 'object' && !Array.isArray(v), int = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.floor(+v) || 0));
  for (const k of ['talents', 'chars', 'gear', 'equip', 'evos', 'evoSel', 'cleared', 'settings', 'stats']) if (!obj(s[k])) s[k] = f[k];
  for (const k of ['subSel', 'unlocked']) if (!Array.isArray(s[k])) s[k] = [];
  s.tut = int(s.tut, 0, 9); s.tour = int(s.tour, 0, 9); s.gk = int(s.gk, 0, 1 << 20); s.open = s.open ? 1 : 0;
  s.coins = int(s.coins, 0, 99999999); s.name = String(s.name || '').slice(0, 12);
  if (!CHARS[s.char]) s.char = 'tingge';
  const tl = {}; for (const t of TALENTS) if (s.talents[t.id]) tl[t.id] = int(s.talents[t.id], 0, t.max); s.talents = tl;
  const ch = {}; for (const id in s.chars) if (CHARS[id] && obj(s.chars[id])) ch[id] = { xp: int(s.chars[id].xp, 0, 1e7), rank: int(s.chars[id].rank, 0, MASTERY.maxRank) }; s.chars = ch;
  const cl = {}; for (const id in s.cleared) if (STAGES[id]) cl[id] = int(s.cleared[id], 0, DIFFS.length); s.cleared = cl;
  { const sn = {}; if (obj(s.seen)) for (const k in s.seen) if (/^[a-z0-9]{1,16}$/.test(k) && s.seen[k]) sn[k] = 1; s.seen = sn; }      // 已經看過的劇情過場
  const gr = {}; for (const c in s.gear) if (CHARS[c] && obj(s.gear[c])) { gr[c] = {}; for (const g in s.gear[c]) { const [el, slot] = g.split('_'); if (EL[el] && SLOTS.some((x) => x.id === slot)) gr[c][g] = int(s.gear[c][g], 1, MAX_STAR); } } s.gear = gr;
  const eq = {}; for (const c in s.equip) if (CHARS[c] && obj(s.equip[c])) { eq[c] = {}; for (const slot in s.equip[c]) { const el = s.equip[c][slot]; if (SLOTS.some((x) => x.id === slot) && EL[el] && gr[c] && gr[c][gearId(el, slot)]) eq[c][slot] = el; } } s.equip = eq;
  const ev = {}; for (const c in s.evos) if (CHARS[c] && Array.isArray(s.evos[c])) ev[c] = s.evos[c].filter((w) => WEAPONS[w] && WEAPONS[w].evoOf); s.evos = ev;
  const es = {}; for (const c in s.evoSel) if (ev[c] && ev[c].includes(s.evoSel[c])) es[c] = s.evoSel[c]; s.evoSel = es;
  { const cm = {}; if (obj(s.charms)) for (const id in s.charms) if (CHARM[id]) cm[id] = int(s.charms[id], 0, CHARM_MAX); s.charms = cm; if (!cm[s.charmSel]) s.charmSel = ''; }
  s.skins = Array.isArray(s.skins) ? [...new Set(s.skins.filter((id) => SKIN[id]))] : [];
  { const ss = {}; if (obj(s.skinSel)) for (const c in s.skinSel) if (CHARS[c] && s.skins.includes(s.skinSel[c])) ss[c] = s.skinSel[c]; s.skinSel = ss; }
  { // v3 裝備背包
    const seen = new Set(), bag = [];
    if (Array.isArray(s.bag)) for (const x of s.bag) {
      if (!obj(x) || !Array.isArray(x.i) || !BASE[x.i[0]]) continue;
      const u = int(x.u, 1, 1e9); if (seen.has(u)) continue; seen.add(u);
      const b = BASE[x.i[0]], r = int(x.i[2], b.kind === 'unique' ? (b.floor !== undefined ? b.floor : 3) : 0, RARITY.length - 1), used = new Set();
      const aff = (Array.isArray(x.i[4]) ? x.i[4] : []).filter((a) => Array.isArray(a) && AFFIX[a[0]] && !used.has(a[0]) && used.add(a[0])).slice(0, RARITY[r].aff).map((a) => [a[0], Math.max(0, Math.min(1, +a[1] || 0))]);
      const el = b.slot === 'acc' ? (EL[x.i[5]] ? x.i[5] : b.el || 'fire') : '';
      bag.push({ u, i: [x.i[0], int(x.i[1], 1, ILV_MAX), r, int(x.i[3], 0, ENH_MAX), aff, el], lk: x.lk ? 1 : 0, f: int(x.f, 0, 20) });
    }
    s.bag = bag.slice(0, BAG_MAX + 50); s.bagN = Math.max(int(s.bagN, 1, 1e9), ...s.bag.map((x) => x.u + 1), 1);
    const wr = {}; if (obj(s.wear)) for (const c in s.wear) if (CHARS[c] && obj(s.wear[c])) { wr[c] = {}; for (const slot of ESLOT_IDS) { const it = s.bag.find((x) => x.u === s.wear[c][slot]); if (it && BASE[it.i[0]].slot === slot) wr[c][slot] = it.u; } } s.wear = wr;
    s.shards = int(s.shards, 0, 1e8);
    const g = obj(s.gacha) ? s.gacha : {}; s.gacha = { n: int(g.n, 0, 1e8), e: int(g.e, 0, 1e4), l: int(g.l, 0, 1e4) };
  }
  { // 第 11 項補給：材料、補給品、攜帶、每日贈送
    const m = {}; if (obj(s.mats)) for (const k in s.mats) if (MAT[k]) m[k] = int(s.mats[k], 0, MAT_MAX); s.mats = m;
    const u = {}; if (obj(s.sups)) for (const k in s.sups) if (SUP[k]) u[k] = int(s.sups[k], 0, SUP_MAX); s.sups = u;
    s.supSel = Array.isArray(s.supSel) ? [...new Set(s.supSel.filter((k) => SUP[k]))].slice(0, CARRY) : [];
    const g = obj(s.gift) ? s.gift : {}; s.gift = { day: String(g.day || '').slice(0, 12), res: Array.isArray(g.res) ? g.res.filter((x) => typeof x === 'string').slice(0, 30) : [], crate: String(g.crate || '').slice(0, 12) };
  }
  s.subSel = s.subSel.filter((id) => SUB_WEAPONS.includes(id)).slice(0, 4);
  s.unlocked = s.unlocked.filter((id) => CHARS[id]);
  for (const k of ['sfx', 'music']) s.settings[k] = Math.max(0, Math.min(1, +s.settings[k] || 0));
  for (const k of ['shake', 'dmgNum']) s.settings[k] = !!s.settings[k];
  for (const k of ['runs', 'wins', 'kills']) s.stats[k] = int(s.stats[k], 0, 1e9);
  return s;
}
function summary(d) {
  const cleared = Object.keys(d.cleared || {}), far = cleared.map((id) => STAGES[id]).filter(Boolean).reduce((m, st) => Math.max(m, st.chapter), 0);
  const gear = (d.bag || []).length;
  let evos = 0; for (const c in d.evos) evos += d.evos[c].length;
  return { name: d.name, coins: d.coins, cleared: cleared.length, chapter: far, talents: Object.values(d.talents || {}).reduce((a, b) => a + b, 0), ranks: Object.values(d.chars || {}).reduce((a, c) => a + (c.rank || 0), 0), gear, evos, runs: (d.stats && d.stats.runs) || 0 };
}

export const save = {
  data: fresh(),
  load() {
    this.hadSave = false;
    try { const raw = localStorage.getItem(KEY); if (raw) { this.data = migrate(JSON.parse(raw)); this.hadSave = true; } } catch (e) { this.data = fresh(); }
    if (DEV) { this.data.coins = Math.max(this.data.coins, 9999999); }      // 測試模式：金幣給足，商城的東西都買得起
    if (!this.data.name) this.data.name = '玩家' + Math.floor(100 + Math.random() * 900);
    if (!this.isUnlocked(this.data.char)) this.data.char = 'tingge';
    return this.data;
  },
  write() { if (DEV) return; try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch (e) { /* 無痕模式等情況：忽略 */ } if (this.onWrite) this.onWrite(); },
  wipe() { const keep = this.data.settings; this.data = fresh(); this.data.settings = keep; this.data.name = '玩家' + Math.floor(100 + Math.random() * 900); try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch (e) { /* 忽略 */ } },
  // 測試開關（只在測試環境有效）：所有角色熟練度調滿 / 歸零
  testRank(max) { if (!IS_TEST) return false; for (const c of CHAR_LIST) { const cur = this.data.chars[c.id] || (this.data.chars[c.id] = { xp: 0, rank: 0 }); cur.rank = max ? MASTERY.maxRank : 0; cur.xp = 0; } if (!max) { this.data.branch = {}; this.data.stats2 = {}; } this.write(); return true; },
  // ── 素質點 ──
  stats(charId) { return cleanStats((this.data.stats2 || {})[charId], this.rank(charId)); },
  statLeft(charId) { const a = this.stats(charId); return statPoints(this.rank(charId)) - Object.values(a).reduce((x, y) => x + y, 0); },
  statAdd(charId, id, n) { if (!STAT[id]) return 0; const a = this.stats(charId), k = Math.max(0, Math.min(n, this.statLeft(charId), STAT_CAP - a[id])); if (!k) return 0; a[id] += k; (this.data.stats2 || (this.data.stats2 = {}))[charId] = a; this.write(); return k; },
  statReset(charId) { if (this.data.stats2) delete this.data.stats2[charId]; this.write(); },
  // ── 打法分支 ──
  branch(charId) { return cleanAlloc(charId, (this.data.branch || {})[charId], this.rank(charId)); },
  branchLeft(charId) { return branchPoints(this.rank(charId)) - allocSpent(this.branch(charId)); },
  // 在第 i 條分支的第 k 個節點加一級
  branchAdd(charId, i, k) { const br = BRANCHES[charId], a = this.branch(charId); if (!br || !br[i] || !br[i].nodes[k] || this.branchLeft(charId) <= 0 || a[i][k] >= br[i].nodes[k].max || !nodeOpen(br[i], a[i], k, this.rank(charId))) return false; a[i][k]++; (this.data.branch || (this.data.branch = {}))[charId] = a; this.write(); return true; },
  // 分支技能：玩家選的那條（-1 = 用原本的技能）；沒選過就自動用已解鎖、投入最多的那條
  branchSkillSel(charId) {
    const a = this.branch(charId), sel = (this.data.brSkill || {})[charId];
    if (sel === -1) return -1;
    if (sel >= 0 && branchSkill(charId, a, sel)) return sel;
    let best = -1, bp = 0; a.forEach((r, i) => { const n = r.reduce((x, y) => x + y, 0); if (n > bp && branchSkill(charId, a, i)) { best = i; bp = n; } });
    return best;
  },
  setBranchSkill(charId, i) { (this.data.brSkill || (this.data.brSkill = {}))[charId] = i; this.write(); },
  branchReset(charId) { if (this.data.brSkill) delete this.data.brSkill[charId]; if (this.data.branch) delete this.data.branch[charId]; this.write(); },
  // 用雲端的存檔取代目前的（登入、換裝置、另一台裝置比較新時）
  replace(d) { try { this.data = sanitize(migrate(d)); if (!this.data.name) this.data.name = '玩家' + Math.floor(100 + Math.random() * 900); localStorage.setItem(KEY, JSON.stringify(this.data)); } catch (e) { /* 資料有問題就維持原狀 */ } },
  // ── 御守（夥伴）：全角色共用。重複取得升星 ──
  charmStar(id) { return this.data.charms[id] || 0; },
  charmCost(id) { const st = this.charmStar(id); return st >= CHARM_MAX ? 0 : CHARM_PRICE[st]; },
  addCharm(id) { const st = this.charmStar(id); if (st >= CHARM_MAX) return { id, star: st, maxed: true }; this.data.charms[id] = st + 1; if (!this.data.charmSel) this.data.charmSel = id; return { id, star: st + 1, isNew: st === 0 }; },
  buyCharm(id) { const c = this.charmCost(id); if (!CHARM[id] || !c || this.data.coins < c) return false; this.data.coins -= c; this.addCharm(id); this.write(); return true; },
  setCharm(id) { this.data.charmSel = id && this.charmStar(id) ? id : ''; this.write(); },
  charmEquipped() { const id = this.data.charmSel, st = id ? this.charmStar(id) : 0; return st ? [id, st] : null; },
  // ── 獨立造型：買一次全角色通用；每個角色各自選穿哪一套 ──
  skinOwned(id) { return this.data.skins.includes(id); },
  buySkin(id) { const s = SKIN[id]; if (!s || this.skinOwned(id) || !skinOnSale(s) || this.data.coins < s.price) return false; this.data.coins -= s.price; this.data.skins.push(id); this.write(); return true; },
  skinFor(charId) { const id = this.data.skinSel[charId]; return id && this.skinOwned(id) ? id : ''; },
  setSkin(charId, id) { if (id && this.skinOwned(id)) this.data.skinSel[charId] = id; else delete this.data.skinSel[charId]; this.write(); },
  // ── 存檔匯出 / 匯入 ──
  // 存檔碼 = "LUHAI1." + base64(JSON) + "." + 檢查碼。換瀏覽器、換裝置、清快取前先匯出，之後貼回來就能接續。
  exportCode() {
    const d = Object.assign({}, this.data, { exportedAt: Date.now() });
    const body = b64enc(JSON.stringify(d));
    return CODE_PREFIX + body + '.' + checksum(body);
  },
  // 只解析、不寫入：回傳 { ok, data, info } 或 { ok: false, err }。info 給畫面顯示「這份存檔裡有什麼」
  parseCode(str) {
    const t = String(str || '').replace(/\s+/g, '');
    if (!t) return { ok: false, err: '請先貼上存檔碼' };
    if (!t.startsWith(CODE_PREFIX)) return { ok: false, err: '這不是 LUHAI 的存檔碼' };
    const i = t.lastIndexOf('.'), body = t.slice(CODE_PREFIX.length, i), sum = t.slice(i + 1);
    if (i <= CODE_PREFIX.length || checksum(body) !== sum) return { ok: false, err: '存檔碼不完整或被改過（請確認整段都有複製到）' };
    let d;
    try { d = JSON.parse(b64dec(body)); } catch (e) { return { ok: false, err: '存檔碼內容讀不出來' }; }
    if (!d || typeof d !== 'object' || Array.isArray(d) || typeof d.coins !== 'number') return { ok: false, err: '存檔碼內容不正確' };
    if ((d.v || 1) > SAVE_VERSION) return { ok: false, err: '這份存檔來自比較新的遊戲版本，請先重新整理頁面更新遊戲' };
    delete d.exportedAt;
    d = sanitize(migrate(d));
    return { ok: true, data: d, info: summary(d) };
  },
  importCode(str) {
    const r = this.parseCode(str);
    if (!r.ok) return r;
    this.data = r.data;
    if (!this.data.name) this.data.name = '玩家' + Math.floor(100 + Math.random() * 900);
    if (!this.isUnlocked(this.data.char)) this.data.char = 'tingge';
    this.write();
    return r;
  },
  summary() { return summary(this.data); },
  // ── 舊版存檔匯入（正式上線後）：新存檔還沒有、而且瀏覽器裡有舊版存檔時，問玩家要不要匯入。只讀舊存檔，不改也不刪 ──
  legacy() {
    if (!LEGACY_KEY || this.hadSave) return null;
    try {
      if (localStorage.getItem(LEGACY_DONE_KEY)) return null;
      const raw = localStorage.getItem(LEGACY_KEY); if (!raw) return null;
      const d = JSON.parse(raw);
      if (!d || typeof d !== 'object' || Array.isArray(d) || typeof d.coins !== 'number' || (d.v || 1) >= 3) return null;
      const data = sanitize(migrate(d));
      return { data, info: summary(data) };
    } catch (e) { return null; }
  },
  legacyDone() { try { localStorage.setItem(LEGACY_DONE_KEY, '1'); } catch (e) { /* 忽略 */ } },
  importLegacy() {
    const r = this.legacy(); if (!r) return null;
    const keep = this.data.settings; this.data = r.data; if (!r.data.settings) this.data.settings = keep;
    if (!this.data.name) this.data.name = '玩家' + Math.floor(100 + Math.random() * 900);
    if (!this.isUnlocked(this.data.char)) this.data.char = 'tingge';
    this.hadSave = true; this.write(); this.legacyDone();
    return r.info;
  },
  reset() { this.data = fresh(); this.data.name = '玩家' + Math.floor(100 + Math.random() * 900); this.write(); },

  // story = 劇情加入的角色：打倒指定關卡（例：封存者 = R2-15）後加入據點；測試站直接開放方便試玩
  isUnlocked(id) { const c = CHARS[id]; if (!c) return false; if (DEV) return true; if (c.story) return IS_TEST || !!this.data.cleared[c.story]; return !c.unlock || this.data.unlocked.includes(id); },
  unlock(id) {
    const c = CHARS[id];
    if (this.isUnlocked(id) || this.data.coins < c.unlock) return false;
    this.data.coins -= c.unlock; this.data.unlocked.push(id); this.write();
    return true;
  },
  rank(id) { return (this.data.chars[id] && this.data.chars[id].rank) || 0; },
  charXp(id) { return (this.data.chars[id] && this.data.chars[id].xp) || 0; },
  addCharXp(id, xp) {
    const c = this.data.chars[id] || (this.data.chars[id] = { xp: 0, rank: 0 });
    c.xp += xp;
    let up = 0;
    while (c.rank < MASTERY.maxRank && c.xp >= MASTERY.need(c.rank)) { c.xp -= MASTERY.need(c.rank); c.rank++; up++; }
    return up;
  },
  talent(id) { return this.data.talents[id] || 0; },
  buyTalent(id) {
    const t = TALENTS.find((x) => x.id === id), lv = this.talent(id);
    if (!t || lv >= t.max) return false;
    const pg = TALENT_PAGES.find((x) => x.id === (t.page || 1));
    if (pg && pg.req && !DEV && !this.data.cleared[pg.req]) return false;
    const cost = t.cost(lv);
    if (this.data.coins < cost) return false;
    this.data.coins -= cost; this.data.talents[id] = lv + 1; this.write();
    return true;
  },
  // ── 裝備：每個角色各自的背包。gear = { 角色: { '<屬性>_<部位>': 星數 } }；equip = { 角色: { 部位: 屬性 } } ──
  star(charId, el, slot) { const g = this.data.gear[charId]; return (g && g[gearId(el, slot)]) || 0; },
  gearCount(charId) { return Object.keys(this.data.gear[charId] || {}).length; },
  // 取得一件（給指定角色）：沒有就 1 星，重複取得升星（滿星後不再變化）
  addGear(charId, el, slot) {
    const g = this.data.gear[charId] || (this.data.gear[charId] = {}), id = gearId(el, slot), cur = g[id] || 0;
    g[id] = Math.min(MAX_STAR, cur + 1);
    return { el, slot, star: g[id], isNew: !cur, maxed: cur >= MAX_STAR };
  },
  equipped(charId, slot) { const e = this.data.equip[charId]; const el = e && e[slot]; return el && this.star(charId, el, slot) ? el : null; },
  setEquip(charId, slot, el) {
    const e = this.data.equip[charId] || (this.data.equip[charId] = {});
    if (el && this.star(charId, el, slot)) e[slot] = el; else delete e[slot];
    this.write();
  },
  // ── v3 裝備：背包全帳號共用（同一件每個角色都能穿），每個角色各自決定穿哪幾件 ──
  bagItem(u) { return this.data.bag.find((x) => x.u === u) || null; },
  charLevel(charId) { return this.rank(charId) + 1; },
  canWear(charId, x) { return !!x && reqLevel(x.i[1]) <= this.charLevel(charId); },
  wearing(charId) { return (this.data.wear || {})[charId] || {}; },
  wornBy(u) { const out = []; for (const c in this.data.wear) for (const sl in this.data.wear[c]) if (this.data.wear[c][sl] === u) out.push(c); return out; },
  wearItem(charId, u) {
    const x = this.bagItem(u); if (!x || !this.canWear(charId, x)) return false;
    (this.data.wear[charId] || (this.data.wear[charId] = {}))[BASE[x.i[0]].slot] = u; this.write(); return true;
  },
  unwear(charId, slot) { if (this.data.wear[charId]) delete this.data.wear[charId][slot]; this.write(); },
  // 帶進戰場的裝備：物品陣列（等級不夠的不算）
  gearFor(charId) {
    const w = this.wearing(charId), out = [];
    for (const sl of ESLOT_IDS) { const x = this.bagItem(w[sl]); if (x && this.canWear(charId, x)) out.push(x.i); }
    return out;
  },
  gearSum(charId) { return equipSummary(this.gearFor(charId)); },
  // 放進背包；滿了就自動分解成碎片
  addItem(it) {
    if (this.data.bag.length >= BAG_MAX) { const n = salvageShards(it); this.data.shards += n; return { it, salvaged: n }; }
    const u = this.data.bagN++; this.data.bag.push({ u, i: it, lk: it[2] >= 3 ? 1 : 0, f: 0 }); return { it, u };
  },
  setLock(u, v) { const x = this.bagItem(u); if (x) { x.lk = v ? 1 : 0; this.write(); } },
  // 強化：花金幣＋碎片，失敗只扣材料（每次失敗下次成功率 +5%）
  enhRate(x) { return Math.min(1, ENH_RATE[x.i[3]] + 0.05 * (x.f || 0)); },
  enhance(u) {
    const x = this.bagItem(u); if (!x || x.i[3] >= ENH_MAX) return null;
    const c = enhCost(x.i); if (this.data.coins < c.coins || this.data.shards < c.shards) return null;
    this.data.coins -= c.coins; this.data.shards -= c.shards;
    const ok = Math.random() < this.enhRate(x);
    if (ok) { x.i[3]++; x.f = 0; } else x.f = (x.f || 0) + 1;
    this.write(); return { ok, e: x.i[3] };
  },
  // 分解：鎖定中或有人穿著的不分解
  salvage(us) {
    let n = 0; const set = new Set(us);
    this.data.bag = this.data.bag.filter((x) => { if (!set.has(x.u) || x.lk || this.wornBy(x.u).length) return true; n += salvageShards(x.i); return false; });
    this.data.shards += n; this.write(); return n;
  },
  // 重洗一條詞綴（特殊換特殊、一般換一般）
  reroll(u, k) {
    const x = this.bagItem(u); if (!x || !x.i[4][k]) return null;
    const c = rerollCost(x.i); if (this.data.coins < c.coins || this.data.shards < c.shards) return null;
    this.data.coins -= c.coins; this.data.shards -= c.shards;
    const old = x.i[4][k], sp = AFFIX[old[0]].cat === 6, keep = x.i[4].filter((_, j) => j !== k), base = BASE[x.i[0]];
    const used = new Set(keep.map((a) => a[0]).concat(base.fix ? [base.fix] : [], [old[0]]));
    const pool = Object.values(AFFIX).filter((a) => !used.has(a.id) && (a.cat === 6) === sp);
    const a = pool[Math.floor(Math.random() * pool.length)];
    x.i[4][k] = [a.id, Math.round(Math.random() * 100) / 100];
    this.write(); return x.i[4][k];
  },
  // 打過的最遠章節（轉蛋只出這些章節的東西）
  farChapter() { let m = 0; for (const id in this.data.cleared) { const st = STAGES[id]; if (st && st.chapter) m = Math.max(m, st.chapter); } return m; },
  gachaInfo() { const ch = Math.max(1, this.farChapter()), ilv = stageIlv(ch, 0); return { ch, ilv, price: gachaPrice(ilv), pity: this.data.gacha, open: this.farChapter() > 0 }; },
  gacha(n = 1) {
    const g = this.gachaInfo(); if (!g.open || this.data.coins < g.price * n) return null;
    this.data.coins -= g.price * n; const out = [], st = this.data.gacha;
    for (let k = 0; k < n; k++) {
      const ch = 1 + Math.floor(Math.random() * g.ch), el = ch >= 7 ? CHAPTER_ELS[ch] : '';
      st.n++; st.e++; st.l++;
      let floor = 0; if (st.l >= GACHA_PITY.legend) floor = 4; else if (st.e >= GACHA_PITY.epic) floor = 3;
      const it = makeItem(Math.random, { chapter: ch, el, ilv: Math.max(1, g.ilv - Math.floor(Math.random() * 4)), floor, weights: GACHA_W });
      if (it[2] >= 3) st.e = 0; if (it[2] >= 4) st.l = 0;
      out.push(this.addItem(it));
    }
    this.write(); return out;
  },
  // ── 副武器：基本 4 把一開始就有；章節副武器打倒特定首領（通關該關卡）後永久解鎖，全角色共用。出戰前最多選 4 把放進抽卡池 ──
  subUnlocked(id) { const u = WEAPONS[id].unlock; return !u || DEV || !!this.data.cleared[u]; },
  subPool() {
    const all = SUB_WEAPONS.filter((id) => this.subUnlocked(id)), sel = (this.data.subSel || []).filter((id) => all.includes(id));
    return sel.length ? sel : all;
  },
  toggleSub(id) {
    if (!this.subUnlocked(id)) return false;
    const s = (this.data.subSel || []).filter((x) => SUB_WEAPONS.includes(x) && this.subUnlocked(x)), i = s.indexOf(id);
    if (i >= 0) s.splice(i, 1); else { if (s.length >= 4) return false; s.push(id); }
    this.data.subSel = s; this.write(); return true;
  },
  // ── 武器進化：每個角色在戰鬥中進化過一次就永久解鎖，之後可在角色頁選擇開場就用進化型態 ──
  evoUnlocked(charId, wid) { return DEV || (this.data.evos[charId] || []).includes(wid); },
  unlockEvo(charId, wid) {
    const a = this.data.evos[charId] || (this.data.evos[charId] = []);
    if (a.includes(wid)) return false;
    a.push(wid); if (!this.data.evoSel[charId]) this.data.evoSel[charId] = wid;      // 第一次解鎖：預設直接選用
    this.write(); return true;
  },
  evoSel(charId) { const w = this.data.evoSel[charId]; return w && this.evoUnlocked(charId, w) ? w : ''; },
  setEvoSel(charId, wid) { this.data.evoSel[charId] = wid && this.evoUnlocked(charId, wid) ? wid : ''; this.write(); },
  // ───── 補給（第 11 項）─────
  mat(id) { return this.data.mats[id] | 0; },
  addMat(id, n) { if (!MAT[id] || !(n > 0)) return; this.data.mats[id] = Math.min(MAT_MAX, this.mat(id) + n); },
  matTotal() { return Object.values(this.data.mats).reduce((a, b) => a + b, 0); },
  sup(id) { return this.data.sups[id] | 0; },
  // 製作需要什麼、夠不夠。any＝任意材料：從最多的開始扣
  craftPlan(id, times = 1) {
    const s = SUP[id]; if (!s) return null;
    const c = s.cost, take = {}, have = Object.assign({}, this.data.mats);
    let ok = this.data.coins >= (c.coins || 0) * times && this.sup(id) + times <= SUP_MAX;
    if (c.mat) { const [m, n] = c.mat; take[m] = n * times; if ((have[m] | 0) < n * times) ok = false; else have[m] -= n * times; }
    if (c.any) {
      let need = c.any * times;
      while (need > 0) { const k = Object.keys(have).filter((x) => have[x] > 0).sort((a, b) => have[b] - have[a])[0]; if (!k) { ok = false; break; } have[k]--; take[k] = (take[k] || 0) + 1; need--; }
    }
    return { ok, coins: (c.coins || 0) * times, take };
  },
  craft(id, times = 1) {
    const pl = this.craftPlan(id, times); if (!pl || !pl.ok) return false;
    this.data.coins -= pl.coins; for (const k in pl.take) this.data.mats[k] -= pl.take[k];
    this.data.sups[id] = this.sup(id) + times; this.write(); return true;
  },
  // 出擊要帶的補給（最多 2 個，沒有存貨的不算）
  supCarry() { return (this.data.supSel || []).filter((id) => this.sup(id) > 0).slice(0, CARRY); },
  toggleCarry(id) {
    const a = this.data.supSel = (this.data.supSel || []).filter((x) => SUP[x]);
    const i = a.indexOf(id); if (i >= 0) a.splice(i, 1); else { if (!SUP[id] || this.sup(id) <= 0) return false; if (a.length >= CARRY) a.shift(); a.push(id); }
    this.write(); return true;
  },
  // 開場：把這一關有效的補給扣掉（克制藥劑只在對應區域扣、世界王用的只在世界王戰場扣）
  useSupplies(stageId) {
    const st = STAGES[stageId]; const used = [];
    for (const id of this.supCarry()) if (supActive(SUP[id], st)) { this.data.sups[id]--; used.push(id); }
    this.runSup = { stage: stageId, list: used };
    if (used.length) this.write();
    return used;
  },
  // 捐給前線：扣一個補給（伺服器那邊成功才扣）
  takeSup(id) { if (this.sup(id) <= 0) return false; this.data.sups[id]--; if (!this.data.sups[id]) this.data.supSel = this.data.supSel.filter((x) => x !== id); this.write(); return true; },
  // 每日贈送：今天（玩家電腦的日期）
  giftDay() { const d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); },
  giftReset() { const g = this.data.gift, day = this.giftDay(); if (g.day !== day) { g.day = day; g.res = []; } return g; },
  // 居民：每位每天第一次聊天送 1～2 個那區的材料
  residentGift(img, region) {
    const g = this.giftReset(); if (g.res.includes(img) || !MATS[region - 1]) return 0;
    const n = 1 + (Math.random() < 0.5 ? 1 : 0); g.res.push(img); this.addMat(MATS[region - 1].id, n); this.write(); return n;
  },
  // 補給站的每日捐贈箱：去過的區域裡隨機給材料（去過越多區給越多）
  crateReady() { return this.data.gift.crate !== this.giftDay(); },
  openCrate() {
    if (!this.crateReady()) return null;
    let far = 1; for (const id in this.data.cleared) { const st = STAGES[id]; if (st && st.v3 && st.region) far = Math.max(far, st.region); }
    const out = {}, n = 4 + far;
    for (let i = 0; i < n; i++) { const m = MATS[Math.floor(Math.random() * far)].id; out[m] = (out[m] || 0) + 1; this.addMat(m, 1); }
    this.data.gift.crate = this.giftDay(); this.write(); return out;
  },
  // 帶進戰場的加成 = 天賦 + 該角色熟練度 + 裝備
  bonusFor(charId) {
    const b = emptyBonus();
    // v3：全域天賦已移除；成長來自素質點、分支、裝備
    const gear = this.gearFor(charId), es = equipSummary(gear), stt = Object.assign({}, this.stats(charId));
    for (const k in es.stat) stt[k] = (stt[k] || 0) + es.stat[k];      // 裝備的素質點（可超過配點上限）
    applyStats(b, stt);
    for (const k in es.b) b[k] = (b[k] || 0) + es.b[k];      // 拾取、經驗、金幣、掉寶
    b.gear = gear;
    { const cm = this.charmEquipped(); if (cm && cm[0] === 'treasure') b.drop += charmVal('treasure', cm[1]).a * 3; } b.evo = this.evoSel(charId); b.subs = this.subPool(); b.charm = this.charmEquipped(); b.cos = this.skinFor(charId);
    b.br = this.branch(charId); b.bsk = this.branchSkillSel(charId);
    b.sup = this.supCarry();
    return b;
  },
  // 結算：回傳這一場拿到的東西
  settle(res) {
    const d = this.data, st = STAGES[res.stage], diff = DIFFS[res.diff], won = res.state === 'won';
    if (st.tut) {      // 新手教學：不算通關，只記下教過了；第一次完成給一點金幣與經驗
      const first = won && !d.tut, coins = first ? 300 : 0, xp = first ? 40 : 0;
      this.lastRes = { stage: res.stage, won, firstClear: first };
      if (won) d.tut = Math.max(d.tut || 0, 1);
      d.coins += coins; const ranksUp = xp ? this.addCharXp(res.myChar, xp) : 0;
      this.write();
      return { coins, xp, first, ranksUp, rank: this.rank(res.myChar), drops: [], newSubs: [], charms: [], mats: {} };
    }
    const first = won && !st.wb && !((d.cleared[res.stage] || 0) > res.diff);
    this.lastRes = { stage: res.stage, won, firstClear: won && !d.cleared[res.stage] };      // 回選單時用來接劇情（不存檔）
    const b = this.bonusFor(res.myChar);
    const rs = (this.runSup && this.runSup.stage === res.stage ? this.runSup.list : []).map((id) => SUP[id]).filter(Boolean), sb = (k) => rs.reduce((a, x) => a + ((x.b && x.b[k]) || 0), 0);
    let coins = res.coins + (won ? st.coins * diff.reward * (first ? 2 : 1) : st.coins * 0.12 * Math.max(0, res.zones));
    coins = Math.round(coins * (1 + b.coin + sb('coin')) * (st.coinMul || 1));      // 金系列：金幣 +50%
    const base = 60 + st.diff * 40, k = st.lv ? Math.max(1, levelNeed(st.lv - 1) * 0.6 / base) : 1;      // 經驗跟著關卡等級：主線依序打一遍，角色等級大約跟上關卡等級
    const xp = Math.round((won ? base : 15 + res.zones * 10) * k * diff.reward);
    d.coins += coins;
    const ranksUp = this.addCharXp(res.myChar, xp);
    const newSubs = won && !d.cleared[res.stage] ? SUB_WEAPONS.filter((id) => WEAPONS[id].unlock === res.stage) : [];      // 第一次打倒這個首領：解鎖牠身上的副武器
    if (won && !st.wb) d.cleared[res.stage] = Math.max(d.cleared[res.stage] || 0, res.diff + 1);      // 世界王戰場不算通關
    if (won && st.v3 && !st.wb) world.report(st, res.diff | 0);      // 全服進度：每個打贏的人各自回報自己這一場      // 全服進度：每個打贏的人各自回報自己這一場
    d.stats.runs++; if (won) d.stats.wins++; d.stats.kills += res.kills;
    // 裝備掉落：精英與首領倒下時噴的裝備箱，結算時一次領（多人各拿各的）。幸運與老瑾的撒幣會提高掉寶與稀有度
    const drops = [], ch = st.chapter || 1, el = ch >= 7 && EL[res.el] ? res.el : '';
    const luck = (b.drop || 0) + sb('drop') + ((res.players || []).some((q) => q.charId === 'laojin') ? 0.1 : 0);
    // 正式版關卡：裝備等級跟著關卡等級走（困難 +2、地獄 +4），掉落池換成該區散件、那張地圖的套裝、精英專屬
    const v3 = st.v3 ? { region: st.region, map: st.map, ilv: Math.min(ILV_MAX, st.lv + (res.diff | 0) * 2) } : {};
    const roll = (o) => drops.push(this.addItem(makeItem(Math.random, Object.assign({ chapter: ch, diff: res.diff, el, drop: luck }, v3, o))));
    for (let i = 0; i < Math.min(8, res.elites | 0); i++) if (Math.random() < 0.3 * (1 + luck) * diff.reward) roll(st.v3 ? { elites: (st.elites || []).map((x) => x[0]) } : {});      // 精英箱：正式版有 25% 是那張地圖精英的專屬裝備
    for (let i = 0; i < Math.min(2, res.bosses | 0); i++) roll({ floor: 1 });
    if (won && st.kind !== 'boss' && Math.random() < 0.35 * (1 + luck)) roll({});
    if (won && st.v3 && BOSS_GEAR[res.stage] && Math.random() < Math.min(1, (first ? 0.6 : 0.2) * diff.reward * (1 + luck))) { const g = BOSS_GEAR[res.stage]; roll({ base: g[Math.floor(Math.random() * g.length)] }); }
    if (won && st.kind === 'boss' && UNIQUE_BY_STAGE[res.stage] && Math.random() < Math.min(1, (first ? 0.5 : 0.15) * diff.reward * (1 + luck))) roll({ base: UNIQUE_BY_STAGE[res.stage] });
    drops.splice(10);
    // 補給材料：正式版關卡掉該區的材料（贏了較多、難度越高越多、首領關再多）；輸了照打到的區段給一點
    const mats = {};
    if (st.v3 && !st.wb && st.region && MATS[st.region - 1]) {
      const id = MATS[st.region - 1].id, n = won ? 2 + (res.diff | 0) + (st.kind === 'boss' ? 2 : 0) + Math.min(3, Math.floor((res.elites | 0) / 2)) + (Math.random() < 0.5 ? 1 : 0) : Math.min(2, Math.max(0, res.zones | 0));
      if (n > 0) { this.addMat(id, n); mats[id] = n; }
    }
    this.runSup = null;
    // 御守：打倒對應的首領有機率掉落（已滿星就不掉）
    const charms = [];
    if (won && st.kind === 'boss') for (const c of CHARMS) if (c.drop === res.stage && this.charmStar(c.id) < CHARM_MAX && Math.random() < Math.min(1, CHARM_DROP * diff.reward)) charms.push(this.addCharm(c.id));
    this.write();
    return { coins, xp, first, ranksUp, rank: this.rank(res.myChar), drops, newSubs, charms, mats };
  },
  // 世界王被打倒後領獎：每一隻王依名次給金幣與裝備（裝備等級跟著自己的進度）
  wbClaim(list) {
    const st = wbPrepare(this.data.cleared), out = { coins: 0, drops: [] };
    for (const r of list) {
      const rw = wbReward(r.rank, r.n, st.lv);
      out.coins += rw.coins;
      for (let i = 0; i < rw.boxes; i++) out.drops.push(this.addItem(makeItem(Math.random, { chapter: 1, region: st.region, ilv: Math.min(ILV_MAX, st.lv + 2), floor: r.rank <= 3 ? 2 : 1 })));
    }
    this.data.coins += out.coins; this.write();
    return out;
  },
};
export { CHAR_LIST, DEV, EL_IDS };
