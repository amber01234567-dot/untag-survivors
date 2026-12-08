// 新手教學關：照步驟教移動、自動攻擊、撿經驗升級、技能、寶具，最後打一隻小頭目。
// 只會單人玩；教學中不會倒下。步驟與進度放在 state().tut，畫面上的教練框由 hud.js 依步驟顯示文字。
import { HordeCtl } from './horde.js';
import { spawnEnemy } from './enemy.js';
import { TILE, T_FLOOR } from './const.js';

export const TUT_STEPS = ['move', 'auto', 'xp', 'skill', 'ult', 'boss'];
const MOB = 'r1cat';

export class TutCtl extends HordeCtl {
  constructor(W) {
    super(W);
    this.step = 0; this.prog = 0; this.need = 1; this.mark = null; this.tagged = 0; this.cast0 = 0; this.hold = 0; this.trickT = 0;
  }
  // 在玩家附近找一塊空地
  spot(p, r0, r1) { return this.ring(p, r0, r1) || this.ring(p, r0 * 0.6, r1) || { x: p.x + r0, y: p.y }; }
  spawnN(p, n, r0, r1, tag, noDrop) {
    let k = 0;
    for (let i = 0; i < n * 3 && k < n; i++) {
      const c = this.spot(p, r0, r1), tx = Math.floor(c.x / TILE), ty = Math.floor(c.y / TILE);
      if (this.L.tiles[ty * this.L.W + tx] !== T_FLOOR) continue;
      const e = spawnEnemy(this.W, MOB, c.x, c.y, { zone: 0, hpMul: 0.7, noDrop: !!noDrop }); e.tut = tag || 0; e.dmg *= 0.5; k++;
    }
    return k;
  }
  go(step) {
    const W = this.W, p = W.alive()[0] || W.players[0];
    this.step = step; this.prog = 0; this.hold = 0.6;
    const name = TUT_STEPS[step];
    W.emit('a', 'gate');
    if (name === 'auto') { this.need = this.spawnN(p, 6, 260, 380, 1, true) || 1; }      // 這一批不掉經驗，升級留到下一步教
    else if (name === 'xp') { this.need = 1; this.lv0 = W.level; if (W.xp < W.xpNeed * 0.55) W.xp = Math.floor(W.xpNeed * 0.55); this.spawnN(p, 6, 240, 360, 0); }      // 經驗條先補到一半多，撿幾顆就會升級
    else if (name === 'skill') { p.skillCd = 0; this.cast0 = p.castN; this.need = 1; this.spawnN(p, 8, 200, 320, 0, true); }
    else if (name === 'ult') { p.ult = p.ultMax; this.need = 1; this.spawnN(p, 12, 220, 360, 0, true); }
    else if (name === 'boss') {
      const c = this.spot(p, 380, 480), e = spawnEnemy(W, W.stage.mini, c.x, c.y, { zone: 0, elite: true, hpMul: 0.45 });
      e.isObj = true; e.dmg *= 0.5; e.spawnT = 1.2; this.bossE = e; this.need = 1;
      W.emit('bn', e.def.name, 'MINI BOSS', 3); W.emit('a', 'boss'); W.emit('sh', 8);
    }
  }
  update(dt) {
    const W = this.W;
    if (W.endT > 0) return;
    this.t += dt;
    const p = W.alive()[0] || W.players[0];
    if (!p) return;
    if (p.hp < p.st.maxHp * 0.35) { p.hp = Math.round(p.st.maxHp * 0.7); W.emit('r', p.x | 0, p.y | 0, 90, 1); }      // 教學中不會倒下
    if (this.hold > 0) { this.hold -= dt; return; }
    const name = TUT_STEPS[this.step];
    if (name === 'move') {
      if (!this.mark) this.mark = this.spot(p, 420, 520);
      const d = Math.hypot(p.x - this.mark.x, p.y - this.mark.y);
      this.prog = d < 90 ? 1 : 0;
      if (this.prog) { W.emit('r', this.mark.x | 0, this.mark.y | 0, 140, 2); this.mark = null; this.go(1); }
      return;
    }
    // 第二步以後：附近保持幾隻小怪，經驗和寶具能量才有來源
    this.trickT -= dt;
    if (this.trickT <= 0 && name !== 'auto') {
      this.trickT = 2.5;
      let n = 0; for (const e of W.enemies) if (!e.dead && !e.isObj) n++;
      if (n < 8) this.spawnN(p, 3, 420, 560, 0, this.step !== 2);      // 只有「撿經驗」那一步的怪會掉經驗，其他步驟不被升級畫面打斷
    }
    if (name === 'auto') {
      let left = 0; for (const e of W.enemies) if (!e.dead && e.tut === 1) left++;
      this.prog = this.need - left;
      if (left === 0) this.go(2);
    } else if (name === 'xp') {
      this.prog = W.level > this.lv0 && W.state === 'play' ? 1 : 0;
      if (this.prog) this.go(3);
    } else if (name === 'skill') {
      this.prog = p.castN > this.cast0 ? 1 : 0;
      if (this.prog) this.go(4);
    } else if (name === 'ult') {
      if (p.ult < p.ultMax * 0.5) { this.prog = 1; this.go(5); }
      else if (p.ult < p.ultMax) p.ult = p.ultMax;      // 能量被別的東西扣掉也補滿，等玩家自己按
    } else if (name === 'boss') {
      if (this.bossE && this.bossE.dead) { this.prog = 1; this.cleared = 1; W.win(); }
    }
  }
  onKill() {}
  state() {
    const b = this.bossE && !this.bossE.dead ? [this.bossE.def.idx, Math.ceil(this.bossE.hp), Math.ceil(this.bossE.maxHp)] : null;
    const tg = this.mark ? [this.mark.x | 0, this.mark.y | 0, 1, 0] : 0;
    return { z: [2], g: [], o: [], b, tg, er: 0, tut: [this.step, this.prog, this.need] };
  }
}
