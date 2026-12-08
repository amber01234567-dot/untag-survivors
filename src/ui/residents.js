// 大廳居民：攻克區域搬來的退休小怪。在自己區域的紀念物附近慢慢散步，靠近按 E 會輪流講 3～4 句話。純前端。
import { RESIDENTS } from '../data/residents.js';
import { FAC, blocked } from './lobbymap.js';
const IM = {};
function img(k) { if (!IM[k]) { const im = new Image(); im.src = 'assets/enemies/' + k + '.webp'; IM[k] = im; } return IM[k]; }
const SIZE = 74, SPD = 48;

export class Residents {
  constructor() { this.list = []; this.key = null; }
  // conq＝攻克的區域（Set）。紀念物要已經在大廳上（街區開放）才搬進來
  sync(conq) {
    const homes = FAC.filter((f) => f.lm), key = homes.map((f) => f.lm).join(',');
    if (key === this.key) return; this.key = key;
    const keep = new Map(this.list.map((p) => [p.img, p])); this.list = [];
    RESIDENTS.forEach((d, i) => {
      const home = homes.find((f) => f.lm === d.r); if (!home || !conq.has(d.r)) return;
      let p = keep.get(d.img);
      if (!p) {
        const side = i % 2 ? 1 : -1; let hx = home.x + side * (home.w * 0.5 + 50), hy = home.y + 70;
        for (let k = 0; k < 12 && blocked(hx, hy); k++) { hx += side * 30; hy += 15; }
        p = { ...d, hx, hy, x: hx, y: hy, t: Math.random() * 9, face: side, wait: 1 + Math.random() * 4, tx: null, line: -1, say: '', sayT: 0 };
        img(d.img);
      }
      this.list.push(p);
    });
  }
  update(dt) {
    for (const p of this.list) {
      p.t += dt;
      if (p.sayT > 0) { p.sayT -= dt; p.moving = false; continue; }      // 講話時站著
      if (!p.tx) {
        p.moving = false;
        if ((p.wait -= dt) <= 0) { const a = Math.random() * 6.283, r = 40 + Math.random() * 170, tx = p.hx + Math.cos(a) * r, ty = p.hy + Math.sin(a) * r * 0.6; if (!blocked(tx, ty)) p.tx = { x: tx, y: ty }; else p.wait = 0.5; }
        continue;
      }
      const dx = p.tx.x - p.x, dy = p.tx.y - p.y, d = Math.hypot(dx, dy);
      if (d < 4) { p.tx = null; p.wait = 2 + Math.random() * 5; continue; }
      const nx = p.x + dx / d * SPD * dt, ny = p.y + dy / d * SPD * dt;
      if (blocked(nx, ny)) { p.tx = null; p.wait = 1 + Math.random() * 2; continue; }
      p.x = nx; p.y = ny; p.moving = true; if (Math.abs(dx) > 2) p.face = dx > 0 ? 1 : -1;
    }
  }
  near(x, y) {
    let best = null, bd = 95;
    for (const p of this.list) { const d = Math.hypot(p.x - x, (p.y - y) * 1.4); if (d < bd) { bd = d; best = p; } }
    return best;
  }
  talk(p, me) { p.line = (p.line + 1) % p.lines.length; p.say = p.lines[p.line]; p.sayT = 5.5; p.tx = null; p.face = me.x > p.x ? 1 : -1; }
  items(vx0, vx1, vy0, vy1) {
    return this.list.filter((p) => p.x > vx0 && p.x < vx1 && p.y > vy0 && p.y < vy1).map((p) => ({ y: p.y, draw: (g) => {
      const im = IM[p.img], bob = p.moving ? Math.abs(Math.sin(p.t * 8)) * 5 : Math.sin(p.t * 2) * 1.5;
      g.fillStyle = 'rgba(26,20,48,.28)'; g.beginPath(); g.ellipse(p.x + 6, p.y + 2, 22, 7, -0.2, 0, 6.283); g.fill();
      if (!im || !im.complete || !im.naturalWidth) return;
      const h = SIZE, w = h * im.naturalWidth / im.naturalHeight;
      g.save(); g.translate(p.x, p.y - bob); if (p.face < 0) g.scale(-1, 1); g.drawImage(im, -w / 2, -h, w, h); g.restore();
    } }));
  }
  // 名字（靠近才顯示）、對話框（自動換行）、可以說話的提示
  drawTags(g, me, sel, touch, t) {
    g.textAlign = 'center';
    for (const p of this.list) {
      const dist = Math.hypot(p.x - me.x, p.y - me.y), top = p.y - SIZE - 10;
      if (dist > 700) continue;
      if (p.sayT > 0) {
        g.font = '700 14px "Noto Sans TC", sans-serif';
        const lines = [], max = 220; let cur = '';
        for (const ch of p.say) { if (g.measureText(cur + ch).width > max) { lines.push(cur); cur = ch; } else cur += ch; }
        if (cur) lines.push(cur);
        const w = Math.min(max, Math.max(...lines.map((l) => g.measureText(l).width))) + 20, h = lines.length * 19 + 12, y0 = top - 22 - h;
        g.globalAlpha = Math.min(1, p.sayT * 2); g.fillStyle = 'rgba(255,250,238,.97)'; g.strokeStyle = 'rgba(120,90,40,.6)'; g.lineWidth = 1.5;
        g.beginPath(); g.roundRect(p.x - w / 2, y0, w, h, 9); g.fill(); g.stroke();
        g.beginPath(); g.moveTo(p.x - 7, y0 + h - 1); g.lineTo(p.x + 7, y0 + h - 1); g.lineTo(p.x, y0 + h + 8); g.closePath(); g.fill();
        g.fillStyle = '#2a2018'; g.textBaseline = 'top'; lines.forEach((l, i) => g.fillText(l, p.x, y0 + 7 + i * 19)); g.globalAlpha = 1;
      }
      if (dist < 420 || p === sel) {
        g.font = '700 12px "Noto Sans TC", sans-serif'; g.textBaseline = 'alphabetic'; g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,.75)';
        g.globalAlpha = p === sel ? 1 : Math.max(0, Math.min(1, (420 - dist) / 150)); g.strokeText(p.name, p.x, top); g.fillStyle = '#ffe9a8'; g.fillText(p.name, p.x, top); g.globalAlpha = 1;
      }
      if (p === sel && !(p.sayT > 0)) {
        const txt = (touch ? '' : '［E］') + '和' + p.name + '說話', y = top - 26 + Math.sin(t * 3) * 3;
        g.font = '800 15px "Noto Sans TC", sans-serif'; g.textBaseline = 'middle'; const w = g.measureText(txt).width + 24;
        g.fillStyle = 'rgba(16,20,30,.88)'; g.beginPath(); g.roundRect(p.x - w / 2, y - 15, w, 30, 15); g.fill(); g.strokeStyle = '#ffd23c'; g.lineWidth = 2; g.stroke(); g.fillStyle = '#fff'; g.fillText(txt, p.x, y + 1);
      }
    }
    g.textBaseline = 'alphabetic';
  }
}
