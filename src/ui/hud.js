// 遊戲內介面：血條、經驗、目標、隊友、技能鈕、升級三選一、暫停、結算。
import { MAT } from '../data/supply.js';
import { branchSkill, BRANCHES, SKILL_REQ } from '../data/branches.js';
import { trainDps, trainReset, trainMaxWeapon } from '../sim/training.js';
import { CHARM, charmDesc } from '../data/charms.js';
import { recalc } from '../sim/player.js';
import { CHARS, ROLES } from '../data/characters.js';
import { WEAPONS, EVO_NEED } from '../data/weapons.js';
import { PASSIVES } from '../data/upgrades.js';
import { ENEMY_LIST } from '../data/enemies.js';
import { DIFFS, STAGES } from '../data/chapters.js';
import { OBJ_TEXT } from '../sim/stagectl.js';
import { portrait, loadSet } from '../render/chibi.js';
import { SLOT_COLORS } from '../render/renderer.js';
import { fmt } from '../core/util.js';
import { save } from '../core/save.js';
import { sfx } from '../core/audio.js';
import { icon, optIcon, U } from './icons.js';
import { dropsHtml } from './gearui.js';
import { EL, EL_IDS, FOE, SLOTS, BEATS, gearSummary, advMul, gearName } from '../data/gear.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const ICON = (id) => U('skills/' + id);
const CAT_COL = { 武器進化: '#ffd23c', 路線分支: '#ff8a5a', 專屬武器: '#ffd76b', 副武器: '#ff8fd0', 被動: '#2de2e6', 補給: '#5dff9d' };

export class Hud {
  constructor(app) {
    this.app = app; this.el = document.getElementById('hud'); this.modal = document.getElementById('modal');
    this.modal.addEventListener('click', (e) => { const t = e.target.closest('[data-a]'); if (t && !t.disabled) { sfx('click'); this.act(t.dataset.a, t.dataset.v); } });
    addEventListener('keydown', (e) => {
      if (!this.choices || this.choices.done) return;
      if (e.target && e.target.tagName === 'INPUT') return;      // 正在打聊天訊息
      const i = ['Digit1', 'Digit2', 'Digit3', 'Digit4'].indexOf(e.code);
      if (i >= 0 && i < this.choices.opts.length) this.act('opt', i); else if (e.code === 'KeyR') this.act('reroll');
    });
    this.choices = null; this.build = []; this.acc = 0; this.mode = null;
  }

  start(rt, msg) {
    this.rt = rt; this.roster = msg.players; this.myId = rt.myId; this.choices = null; this.mode = null; this._cd = this._ul = null;
    const mi = Math.max(0, msg.players.findIndex((p) => p.id === rt.myId)), me = msg.players[mi], def = CHARS[me.charId], st = STAGES[msg.stage];
    { const mb = me.bonus || save.bonusFor(me.charId); this.skill = branchSkill(me.charId, mb.br, mb.bsk) || def.skill; }      // 開場訊息不帶加成資料，自己的就從存檔取
    this.def = def; this.build = [{ k: 'w', id: def.weapon, lv: 1 }]; this.ultDef = null;
    const mates = msg.players.map((p, i) => (p.id === rt.myId ? '' : `<div class="mate" id="mate${p.id}" style="--c:${SLOT_COLORS[i]}"><span>${esc(p.name)}</span><div class="mb"><i></i></div></div>`)).join('');
    this.el.innerHTML = `<div class="vig"></div><div class="lowhp"></div>
      <div class="xp"><i></i></div><div class="lv"></div>
      <div class="me" style="--c:${SLOT_COLORS[mi]}"><span id="hp-port"></span><div><div class="nm">${esc(me.name)}・${def.name}</div><div class="hpbar"><i></i><u></u><span></span></div><div class="build"></div></div></div>
      <div class="team">${mates}</div>
      <div class="objs"></div>
      <div class="tr"><div class="time">0:00</div><div class="dim" style="font-size:11px">${st.tut ? '' : st.id + ' '}${st.name}・${DIFFS[msg.diff].name}</div><div>擊殺 <span class="kills">0</span></div><div class="coin gold coins">0</div><div class="net"></div>
        <button class="btn small ghost pausebtn" id="btn-pause">選單<span> (Esc)</span></button></div>
      <div class="skills">
        <button class="skbtn" id="btn-skill" style="--c:#2de2e6"><img class="ic" alt="" src="${ICON(this.skill.id)}" onerror="this.remove()"><div class="g">技</div><div class="cd"></div><div class="key">空白鍵</div><div class="nm">${this.skill.name}</div></button>
        <button class="skbtn ult" id="btn-ult" style="--c:#ffd76b"><img class="ic" alt="" src="${ICON(def.ult.id)}" onerror="this.remove()"><div class="g">寶</div><div class="fill"></div><div class="key">Q</div><div class="nm">${def.ult.name}</div></button>
      </div>`;
    { const cos = save.skinFor(def.id), slot = this.el.querySelector('#hp-port'), put = () => { const c = portrait(def.id, 62, cos); c.id = 'hp-port'; (this.el.querySelector('#hp-port') || slot).replaceWith(c); }; put(); if (cos) loadSet(def.id, cos).then(() => { if (this.rt === rt) put(); }); }      // 頭像顯示目前穿的造型
    // 章節屬性提示：這一關怪物的屬性、對我的影響、我的克制狀況
    this.stageEl = msg.el || null; this.erKey = ''; this.erChip = null; this.myGs = save.gearSum(def.id);
    if (this.stageEl === 'mix') {      // 區域九：屬性輪替。角落顯示這一波的屬性、下一波的屬性與倒數（內容在 update 依 L.er 更新）
      const chip = document.createElement('div'); chip.className = 'elchip elrot'; this.el.appendChild(chip); this.erChip = chip;
    } else if (this.stageEl) {
      const e = EL[this.stageEl], gs = save.gearSum(def.id), m = advMul(gs, this.stageEl), d = Math.round((m - 1) * 100);
      const chip = document.createElement('div'); chip.className = 'elchip'; chip.style.setProperty('--c', e.color);
      chip.innerHTML = `${e.name}屬性關卡：怪物${FOE[this.stageEl].text}${d ? `　｜　你的傷害 <b>${d > 0 ? '+' : ''}${d}%</b>` : ''}`;
      this.el.appendChild(chip);
    }
    this.el.classList.remove('hidden');
    document.getElementById('touch').classList.remove('hidden');
    const q = (s) => this.el.querySelector(s);
    this.r = { xp: q('.xp i'), lv: q('.lv'), hp: q('.hpbar i'), sh: q('.hpbar u'), hpt: q('.hpbar span'), build: q('.build'), objs: q('.objs'), time: q('.time'), kills: q('.kills'), coins: q('.coins'), low: q('.lowhp'), sk: q('#btn-skill'), skcd: q('#btn-skill .cd'), ult: q('#btn-ult'), ultf: q('#btn-ult .fill'), net: q('.net') };
    this.app.input.bindButton(this.r.sk, 1); this.app.input.bindButton(this.r.ult, 2);
    q('#btn-pause').addEventListener('click', () => this.togglePause());
    rt.onChoices = (m) => this.onChoices(m);
    rt.onPicked = (o) => { if (o.k !== 'w' && o.k !== 'p') return; if (o.k === 'w') this.setUlt(WEAPONS[o.id]); if (o.replace) this.build = this.build.filter((x) => !(x.k === 'w' && x.id === o.replace)); const b = this.build.find((x) => x.k === o.k && x.id === o.id); if (b) b.lv = o.lv; else this.build.push({ k: o.k, id: o.id, lv: o.lv }); this.renderBuild(); };
    rt.onSync = (b) => { this.build = b; for (const x of b) if (x.k === 'w') this.setUlt(WEAPONS[x.id]); this.renderBuild(); this.choices = null; if (this.mode === 'lvup') this.closeModal(); };
    { const sw = save.evoSel(def.id); if (sw && WEAPONS[sw]) { this.build = [{ k: 'w', id: sw, lv: 1 }]; this.setUlt(WEAPONS[sw]); } }      // 開場就帶進化武器
    this.renderBuild(); this.objKey = '';
    this.trainEl = null; if (st.training && rt.world) this.buildTrain(rt, me.charId);
    this.tutEl = null; this.tutKey = ''; if (st.tut) this.buildTut();
  }
  // ───────── 新手教學：教練框 ─────────
  buildTut() {
    const el = document.createElement('div'); el.className = 'tutbox'; this.el.appendChild(el); this.tutEl = el;
    el.addEventListener('click', (e) => { if (e.target.closest('[data-a="tutskip"]') && confirm('確定要略過新手教學嗎？之後可以在首頁的「新手教學」重新玩。')) this.app.quitGame(); });
  }
  tutText(step, prog, need) {
    const touch = document.body.classList.contains('touch'), sk = this.skill.name, ult = (this.ultDef || this.def.ult).name;
    const T = [
      ['移動', touch ? '手指在畫面空白處<b>按住、拖曳</b>就能移動（左下角有提示）。走到發光的圈圈裡。' : '用 <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> 或方向鍵移動，走到發光的圈圈裡。'],
      ['自動攻擊', `武器會<b>自動攻擊</b>附近的敵人，不用按任何鍵。靠近野貓，把牠們打倒！<span class="tp">${prog} / ${need}</span>`],
      ['撿經驗、升級', '敵人倒下會掉出<b>經驗晶片</b>，走近就會吸過來。最上方的經驗條集滿就升級——從卡片裡選一張：強化武器，或拿新能力。'],
      ['技能', `${touch ? '按右下角的<b>「技」</b>按鈕' : '按 <kbd>空白鍵</kbd>'}放出技能「${esc(sk)}」。用完要等冷卻，按鈕上的灰色退掉就能再放。`],
      ['寶具', `寶具能量滿了！${touch ? '按右下角金色的<b>「寶」</b>按鈕' : '按 <kbd>Q</kbd>'}放出寶具「${esc(ult)}」。平常打怪會慢慢充能，危急時拿來翻盤。`],
      ['小頭目', '巡邏隊長來了！把學到的招式全用上，打倒牠就完成教學。教學中不會倒下，放心打。'],
    ];
    const [h, b] = T[step] || T[0];
    return `<div class="th"><span>新手教學 ${step + 1} / ${T.length}</span><b>${h}</b><button class="btn small ghost" data-a="tutskip">略過</button></div><div class="tb">${b}</div>`;
  }
  // ───────── 訓練場面板（測試環境） ─────────
  buildTrain(rt, charId) {
    const W = rt.world, p = W.player(rt.myId), def = CHARS[charId], T = W.train;
    const al = save.branch(charId), bs = BRANCHES[charId] || [];
    const sks = [[-1, def.skill]].concat(bs.map((b, i) => [i, b.skill, al[i].reduce((x, y) => x + y, 0) >= SKILL_REQ]).filter((x) => x[1] && x[2]));
    this.el.classList.add('training');
    const el = document.createElement('div'); el.className = 'trainbox' + (this.trFold ? ' fold' : ''); this.el.appendChild(el); this.trainEl = el;
    const tg = (k, n) => `<button class="btn sm ${T[k] ? 'on' : ''}" data-t="${k}">${n}</button>`;
    const draw = () => { el.innerHTML = `<div class="trhead"><b>訓練場</b><span>秒傷 <i class="trdps">0</i></span><span>總傷害 <i class="trtot">0</i></span><button class="btn sm" data-t="reset">歸零</button><button class="btn sm" data-t="fold">${this.trFold ? "展開" : "收起"}</button></div>
      <div class="trrow">${tg('god', '無敵')}${tg('cdZero', '技能冷卻 0.5 秒')}${tg('ultFull', '寶具常滿')}</div>
      <div class="trrow"><button class="btn sm ${T.mode === 'dummy' ? 'on' : ''}" data-t="m:dummy">木樁</button><button class="btn sm ${T.mode === 'mob' ? 'on' : ''}" data-t="m:mob">小怪</button>${[1, 6, 12, 24].map((n) => `<button class="btn sm ${T.count === n ? 'on' : ''}" data-t="n:${n}">${n} 隻</button>`).join('')}</div>
      <div class="trrow">${sks.map(([i, s]) => `<button class="btn sm ${p.skill === s ? 'on' : ''}" data-t="s:${i}">${s.name}</button>`).join('')}</div>
      <div class="trrow"><button class="btn sm" data-t="wmax">武器升滿</button><button class="btn sm" data-t="evo">直接進化</button><button class="btn sm" data-t="exit">回角色頁</button></div>`; };
    draw();
    el.addEventListener('pointerdown', (e) => e.stopPropagation());
    el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-t]'); if (!b) return; const v = b.dataset.t; b.blur();
      if (v in T && typeof T[v] === 'boolean') T[v] = !T[v];
      else if (v === 'fold') { this.trFold = !this.trFold; el.classList.toggle('fold', this.trFold); }
      else if (v === 'reset') trainReset(W);
      else if (v.startsWith('m:')) T.mode = v.slice(2);
      else if (v.startsWith('n:')) T.count = +v.slice(2);
      else if (v.startsWith('s:')) { const s = sks.find((x) => x[0] === +v.slice(2))[1]; p.skill = s; p.skillCd = 0; this.skill = s; const nm = this.el.querySelector('#btn-skill .nm'); if (nm) nm.textContent = s.name; const ic = this.el.querySelector('#btn-skill .ic'); if (ic) ic.src = ICON(s.id); }
      else if (v === 'wmax') trainMaxWeapon(W, p);
      else if (v === 'evo') this.app.grantEvoReady();
      else if (v === 'exit') { this.app.quitGame(); return; }
      draw();
    });
  }
  stop() { this.el.classList.add('hidden'); this.el.classList.remove('training'); this.trainEl = null; this.el.innerHTML = ''; document.getElementById('touch').classList.add('hidden'); this.closeModal(); this.rt = null; }

  update(f, dt) {
    const h = f.hud, me = f.me, r = this.r;
    if (!h || !me) return;
    if (this.trainEl && this.rt && this.rt.world && this.rt.world.train) { const W = this.rt.world, T = W.train; this.trainEl.querySelector('.trdps').textContent = fmt(Math.round(trainDps(W))); this.trainEl.querySelector('.trtot').textContent = fmt(Math.round(W.players[0].stats.dmg - T.dmg0)); }
    // 技能鈕每幀更新，其餘 8Hz
    const mute = (me.tg | 0) & 4;      // 區域十：被貼上「沉默」標籤時技能和寶具都不能用
    r.skcd.style.height = (mute ? 100 : me.cdP) + '%'; r.sk.classList.toggle('ready', !mute && me.cdP <= 0 && !(me.fl & 1));
    r.ultf.style.height = me.ult + '%'; r.ult.classList.toggle('ready', !mute && me.ult >= 100); r.ult.classList.toggle('off', !!mute || me.ult < 100);
    { const cd = Math.round(mute ? 100 : me.cdP), ul = Math.round(me.ult); if (cd !== this._cd) { this._cd = cd; r.sk.style.setProperty('--cd', cd); } if (ul !== this._ul) { this._ul = ul; r.ult.style.setProperty('--ul', ul); } }      // 手機版的圓形冷卻／充能圈：數值有變才更新，避免每格重畫
    if (this._mute !== mute) { this._mute = mute; r.sk.classList.toggle('muted', !!mute); r.ult.classList.toggle('muted', !!mute); }
    if (h.st === 1) this.seenLv = true;
    if (this.choices && this.seenLv && h.st !== 1 && this.mode === 'lvup') { this.choices = null; this.closeModal(); }   // 快照比選項訊息晚到，要等看過升級狀態才關
    this.acc += dt; if (this.acc < 0.12) return; this.acc = 0;
    r.xp.style.width = Math.min(100, h.xp / h.xn * 100) + '%'; r.lv.textContent = 'LV ' + h.lv;
    r.hp.style.width = Math.max(0, me.hp / me.maxHp * 100) + '%'; r.sh.style.width = Math.min(100, me.shield / me.maxHp * 100) + '%'; r.hpt.textContent = `${Math.max(0, me.hp)} / ${me.maxHp}`;
    r.low.classList.toggle('on', me.hp > 0 && me.hp / me.maxHp < 0.3);
    const s = Math.floor(f.time); r.time.textContent = Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
    r.kills.textContent = h.ki; r.coins.textContent = h.co;
    for (const p of f.players) { if (p.id === this.myId) continue; const el = document.getElementById('mate' + p.id); if (!el) continue; el.classList.toggle('down', !!(p.fl & 1)); el.style.opacity = p.fl & 32 ? 0.3 : 1; el.querySelector('i').style.width = Math.max(0, p.hp / p.maxHp * 100) + '%'; }
    if (this.erChip && h.L.er) {
      const [ci, ni, left] = h.L.er, k = ci + ',' + ni + ',' + left;
      if (k !== this.erKey) {
        this.erKey = k;
        const cur = EL[EL_IDS[ci]], nx = EL[EL_IDS[ni]], d = Math.round((advMul(this.myGs, cur.id) - 1) * 100);
        this.erChip.style.setProperty('--c', cur.color);
        this.erChip.innerHTML = `<b style="color:${cur.color}">${cur.name}</b>屬性浪潮：怪物${FOE[cur.id].text}${d ? `（你的傷害 <b>${d > 0 ? '+' : ''}${d}%</b>）` : ''}　｜　下一波 <b style="color:${nx.color}">${nx.name}</b>${left < 1000 ? ` ${left} 秒` : ``}`;
      }
    }
    if (this.tutEl && h.L.tut) {
      const [st, pg, nd] = h.L.tut, k = st + ',' + pg + ',' + nd + ',' + document.body.classList.contains('touch');
      if (k !== this.tutKey) { const step = this.tutKey.split(',')[0]; this.tutKey = k; this.tutEl.innerHTML = this.tutText(st, pg, nd); if (step !== String(st)) { this.tutEl.classList.remove('pop'); void this.tutEl.offsetWidth; this.tutEl.classList.add('pop'); sfx('click'); }
        r.sk.classList.toggle('tuthl', st === 3); r.ult.classList.toggle('tuthl', st === 4); }
    }
    // 目標
    const key = JSON.stringify(h.L.o) + (h.L.b ? h.L.b[1] : '');
    if (key !== this.objKey) {
      this.objKey = key;
      let html = '';
      if (h.L.b) html += `<div class="boss"><div class="bn">${ENEMY_LIST[h.L.b[0]].name}</div><div class="bar"><i style="width:${h.L.b[1] / h.L.b[2] * 100}%"></i></div></div>`;
      for (const o of h.L.o) { if (o[1] === 'boss') continue; const tm = o[1] === 'survive' || o[1] === 'goblins' || o[1] === 'horde'; if (o[1] === 'exit') { html += `<div class="objv"><div class="r"><span>${OBJ_TEXT.exit}</span><span>${o[2]} m</span></div></div>`; continue; } html += `<div class="objv"><div class="r"><span>${OBJ_TEXT[o[1]]}</span><span>${tm ? Math.max(0, o[3] - o[2]) + ' 秒' : o[2] + ' / ' + o[3]}</span></div><div class="bar"><i style="width:${Math.min(100, o[2] / o[3] * 100)}%"></i></div></div>`; }
      if (!h.L.o.length && !h.L.b && h.st === 0 && !h.L.tut) html = '<div class="objv" style="text-align:center;font-weight:700;border-left-color:var(--teal)">跟著箭頭前往下一個區域</div>';
      r.objs.innerHTML = html;
    }
  }
  // 武器進化後寶具換成覺醒寶具：更新按鈕的名稱與圖示
  setUlt(wdef) {
    if (!wdef || !wdef.ult || this.ultDef === wdef.ult || !this.r) return;
    this.ultDef = wdef.ult;
    const b = this.r.ult, nm = b.querySelector('.nm'), old = b.querySelector('img.ic');
    if (nm) nm.textContent = wdef.ult.name;
    if (old) old.remove();
    const im = document.createElement('img'); im.className = 'ic'; im.alt = ''; im.onerror = () => im.remove(); im.src = ICON(wdef.ult.id); b.prepend(im);
    b.classList.add('awake');
  }
  renderBuild() {
    this.r.build.innerHTML = this.build.map((b) => { const d = b.k === 'w' ? WEAPONS[b.id] : PASSIVES[b.id]; return icon(optIcon(b), d.glyph, b.k === 'w' ? '#ffd76b' : '#2de2e6', d.evoOf ? 'evo' : '', d.evoOf ? '<em>★</em>' : `<em>${b.lv}</em>`); }).join('');
  }

  // ───────── 升級三選一 ─────────
  onChoices(m) {
    if (this.mode === 'result') return;
    if (this.choices && this.mode === 'lvup' && m.seq !== undefined && this.choices.seq === m.seq && !this.modal.classList.contains('hidden')) return;      // 房主重送的同一組選項：畫面已經在了，不用重畫
    if (!this.choices || this.mode !== 'lvup') this.seenLv = false;
    this.choices = m; this.mode = 'lvup';
    if (m.done) {
      this.showModal(`<div class="lvup"><h2>${m.reason === 'chest' ? '寶箱' : '升級'}</h2><div class="wait">等待其他隊友選擇…</div></div>`);
      return;
    }
    const cards = m.opts.map((o, i) => `<button class="upc panel ${o.evo ? 'evo' : ''}" data-a="opt" data-v="${i}" style="--c:${CAT_COL[o.cat] || '#2de2e6'}">
      <span class="tag" style="--c:${CAT_COL[o.cat]}">${o.cat}</span>${icon(optIcon(o), o.glyph, CAT_COL[o.cat], 'big')}
      <div class="nm">${o.name}${o.lv ? ` <span class="dim" style="font-size:12px">Lv ${o.lv}</span>` : ''}</div>${o.isNew ? '<div class="new">NEW</div>' : ''}<div class="ds">${o.desc}</div>${o.mat ? `<div class="mat">★ 進化素材 → ${o.mat}${o.k === 'p' ? `（需 ${EVO_NEED} 級）` : '（需升滿）'}</div>` : ''}<div class="dim" style="font-size:11px;margin-top:auto">按 ${i + 1}</div></button>`).join('');
    this.showModal(`<div class="lvup"><div class="sub">${m.reason === 'chest' ? 'TREASURE' : m.reason === 'supply' ? 'SUPPLY' : 'LEVEL UP'}</div><h2>${m.reason === 'chest' ? '開啟寶箱' : m.reason === 'supply' ? '戰前補給' : '選擇強化'}</h2>
      <div class="cards3">${cards}</div>
      <button class="btn small" data-a="reroll" ${m.rerolls > 0 ? '' : 'disabled'}>重抽（剩 ${m.rerolls} 次）R</button></div>`);
  }
  act(a, v) {
    if (a === 'opt' && this.choices && !this.choices.done) { this.rt.pick(+v); sfx('skill'); }
    else if (a === 'reroll' && this.choices && this.choices.rerolls > 0) this.rt.reroll();
    else if (a === 'resume') this.togglePause();
    else if (a === 'settest') { window.__SET = v || ''; this.togglePause(); }
    else if (a === 'charmtest') {      // 測試：直接換御守（單人）
      const W = this.rt.world, p = W && W.player(this.rt.myId);
      if (p) { const [id, st] = (v || '').split(':'); p.bonus.charm = id ? [id, +st] : null; recalc(p); this.charmTest = v || ''; this.app.toast(id ? `${CHARM[id].name} ${st} 星：${charmDesc(id, +st)}` : '已取下御守'); }
      this.togglePause();
    }
    else if (a === 'evotest') { this.togglePause(); this.app.grantEvoReady(); }
    else if (a === 'quit') { this.closeModal(); this.app.quitGame(); }
    else if (a === 'lobby') { this.closeModal(); this.app.endGame(); }
  }
  showModal(html) { this.modal.innerHTML = html; this.modal.classList.remove('hidden'); }
  closeModal() { this.modal.classList.add('hidden'); this.modal.innerHTML = ''; if (this.mode !== 'result') this.mode = null; }

  // ───────── 暫停 ─────────
  togglePause() {
    if (!this.rt || this.mode === 'lvup' || this.mode === 'result') return;
    if (this.mode === 'pause') { this.rt.setPaused(false); this.closeModal(); return; }
    this.mode = 'pause'; this.rt.setPaused(true);
    const solo = this.app.session.mode === 'solo';
    this.showModal(`<div class="panel pausebox"><h2>${solo ? '暫停' : '選單'}</h2>
      <div class="help">${document.body.classList.contains('touch') ? `手指按住拖曳：移動（攻擊全自動）<br>右下「技」：${this.skill.name}<br>右下「寶」：${(this.ultDef || this.def.ult).name}<br>` : `<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> 移動（攻擊全自動）<br><kbd>空白鍵</kbd> 技能：${this.skill.name}<br><kbd>Q</kbd> 寶具：${(this.ultDef || this.def.ult).name}<br>`}倒地的隊友：靠近約 3 秒即可救起（同一場倒越多次，救起越久）</div>
      ${solo ? '' : '<div class="dim" style="font-size:11px">連線遊戲不會暫停</div>'}
      ${window.__TEST ? `<div class="settest"><span>測試套裝：</span>${[['', '無'], ['ice', '冰'], ['fire', '火'], ['poison', '毒'], ['gold', '金'], ['wind', '風'], ['earth', '土'], ['thunder', '雷']].map(([v, n]) => `<button class="btn sm${(window.__SET || '') === v ? ' on' : ''}" data-a="settest" data-v="${v}">${n}</button>`).join('')}</div>` : ''}
      ${solo && window.__TEST ? `<div class="settest"><span>測試御守：</span>${[['', '無'], ['charge:1', '蓄力 1★'], ['charge:5', '蓄力 5★'], ['heal:1', '癒療 1★'], ['heal:5', '癒療 5★']].map(([v, n]) => `<button class="btn sm${(this.charmTest || '') === v ? ' on' : ''}" data-a="charmtest" data-v="${v}">${n}</button>`).join('')}</div>` : ''}
      ${solo && window.__TEST ? '<button class="btn" data-a="evotest" style="border-color:#ffd23c;color:#ffd23c">測試：直接達成進化條件</button>' : ''}
      <button class="btn primary" data-a="resume">繼續</button><button class="btn danger" data-a="quit">${this.app.session.party ? (this.app.session.isHost() ? '放棄關卡（全隊回大廳）' : '先回大廳（留在隊伍）') : this.app.session.mode === 'client' ? '離開房間' : this.app.isTut() ? '略過教學' : '放棄關卡'}</button></div>`);
  }

  // ───────── 結算 ─────────
  showResult(res) {
    this.mode = 'result'; this.choices = null;
    const won = res.state === 'won', me = res.players.find((p) => p.id === this.myId) || res.players[0];
    const rw = save.settle(Object.assign({}, res, { myChar: me.charId }));
    const rows = res.players.map((p, i) => `<tr style="color:${SLOT_COLORS[i]}"><td>${esc(p.name)}・${CHARS[p.charId].name}${p.gone ? '（離線）' : ''}</td><td>${fmt(p.dmg)}</td><td>${p.kills}</td><td>${fmt(p.heal)}</td><td>${fmt(p.taken)}</td><td>${p.downs}</td></tr>`).join('');
    const host = this.app.session.isHost();
    const wb = res.wb, wbKill = wb && /打倒/.test(wb.why || '');
    this.showModal(`<div class="panel result ${won ? 'won' : 'lost'} scroll"><div class="sub">${wb ? 'WORLD BOSS' : won ? 'STAGE CLEAR' : 'DEFEATED'}</div><h1>${wb ? (wbKill ? '世界王倒下了！' : esc(wb.why || '離開戰場')) : won ? '關卡完成' : '作戰失敗'}</h1>
      <div class="dim" style="margin-top:4px">${STAGES[res.stage].tut ? '' : res.stage + ' '}${STAGES[res.stage].name}・${DIFFS[res.diff].name}　時間 ${Math.floor(res.time / 60)}:${String(res.time % 60).padStart(2, '0')}　隊伍等級 ${res.level}　擊殺 ${res.kills}</div>
      ${wb ? `<div class="wbres">對世界王造成傷害 <b>${fmt(wb.dmg || 0)}</b>${wbKill ? '<br>依傷害名次的獎勵（金幣＋裝備）請到「世界王戰場入口」領取' : '<br>王還沒倒，傷害會一直累積；打倒後就能到「世界王戰場入口」領獎'}</div>` : ''}
      <table><tr><th>隊員</th><th>傷害</th><th>擊殺</th><th>治療</th><th>承傷</th><th>倒地</th></tr>${rows}</table>
      ${dropsHtml(rw.drops)}
      ${rw.charms && rw.charms.length ? `<div class="drops">${rw.charms.map((c) => `<div style="--c:${CHARM[c.id].color}">★ 首領掉落御守　${CHARM[c.id].name}${c.isNew ? '（新取得，可在商城裝備）' : `　升到 ${c.star} 星`}</div>`).join('')}</div>` : ''}
      ${rw.mats && Object.keys(rw.mats).length ? `<div class="drops">${Object.entries(rw.mats).map(([k, n]) => `<div style="--c:${MAT[k].col}">▣ 補給材料　${MAT[k].name} ×${n}（到大廳補給站製作補給）</div>`).join('')}</div>` : ''}
      ${rw.newSubs && rw.newSubs.length ? `<div class="drops">${rw.newSubs.map((id) => `<div style="--c:#ff8ad8">★ 取得新副武器　${WEAPONS[id].name}（已加入抽卡池，可在角色頁調整）</div>`).join('')}</div>` : ''}
      <div class="rewards"><div><b>+${rw.coins}</b>${wb ? '金幣（戰場內拾取）' : '金幣'}${rw.first ? '（首次通關 ×2）' : ''}</div><div><b>+${rw.xp}</b>${CHARS[me.charId].name} 經驗</div><div><b style="color:var(--teal)">Lv ${rw.rank + 1}</b>${rw.ranksUp ? `升級！素質點 +${rw.ranksUp * 3}` : '目前等級'}</div></div>
      <button class="btn primary" data-a="lobby">${wb ? '回到世界王戰場入口' : this.app.session.party ? '回到據點大廳（隊伍保留）' : host ? '返回大廳' : '返回大廳（等待房主）'}</button></div>`);
    sfx(won ? 'chest' : 'down');
  }
}
export { ROLES };
