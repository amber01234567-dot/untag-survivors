// 大廳的小生命：鴿子群、街貓。只在各自畫面上跑，不經過伺服器（不佔流量）。
// 鴿子在廣場啄地，有人走近就飛走，過一陣子再飛回來；街貓有的趴著睡、有的坐著看人、有一隻會慢慢巡街。走到貓旁邊按 E 可以摸摸。
const IMG = {};
const K = ['pigeon', 'pigeonfly', 'catloaf', 'catsit', 'catwalk'];
let ready = null;
function load() { if (!ready) ready = Promise.all(K.map((k) => new Promise((ok) => { const im = new Image(); im.onload = () => { IMG[k] = im; ok(); }; im.onerror = () => ok(); im.src = 'assets/lobby_city/' + k + '.webp'; }))); return ready; }

const FLOCKS = [[2250, 1330], [2560, 1360], [880, 1640], [2400, 800], [3000, 760], [4150, 1660], [1100, 1350]];
const CATS = [
  { k: 'catloaf', x: 2290, y: 1712, w: 40 },      // 大樹花台邊
  { k: 'catsit', x: 950, y: 1505, w: 26, flip: true },   // 噴水池旁
  { k: 'catloaf', x: 4300, y: 1830, w: 40, flip: true }, // 紀念碑草地
  { k: 'catsit', x: 3220, y: 600, w: 26 },        // 告示板旁
  { k: 'catloaf', x: 1270, y: 1120, w: 40 },      // 轉蛋屋門口
];
const WALK = [[1700, 1960], [2300, 1990], [2950, 1960], [3350, 1700], [3480, 1460], [3350, 1220], [2950, 1050], [2400, 1050], [1850, 1150], [1600, 1460]];

export class Life {
  constructor() {
    load(); this.t = 0; this.hearts = [];
    this.birds = [];
    FLOCKS.forEach(([x, y], fi) => { for (let i = 0; i < 5; i++) this.birds.push(this.bird(x, y, fi * 7 + i)); });
    this.cats = CATS.map((c) => ({ ...c, blink: Math.random() * 5 }));
    this.walker = { k: 'catwalk', x: WALK[0][0], y: WALK[0][1], w: 44, i: 1, wait: 0, flip: false };
    this.cats.push(this.walker);
  }
  bird(hx, hy, seed) { const a = seed * 2.39; return { hx, hy, x: hx + Math.cos(a) * 60, y: hy + Math.sin(a) * 28, flip: seed % 2 === 0, mode: 'peck', t: Math.random() * 3, z: 0, vx: 0, vy: 0, away: 0 }; }
  update(dt, people) {
    this.t += dt;
    const near = (x, y, r) => people.some((p) => Math.abs(p.x - x) < r && Math.abs(p.y - y) < r * 0.6 + 10);
    for (const b of this.birds) {
      b.t += dt;
      if (b.mode === 'fly') {
        b.x += b.vx * dt; b.y += b.vy * dt; b.z += 160 * dt; b.away += dt;
        if (b.away > 3) { b.mode = 'gone'; b.away = 0; }
      } else if (b.mode === 'gone') {
        b.away += dt;
        if (b.away > 14 + Math.random() * 6 && !near(b.hx, b.hy, 220)) { b.mode = 'land'; b.z = 260; const a = Math.random() * 6.28; b.x = b.hx + Math.cos(a) * 70; b.y = b.hy + Math.sin(a) * 30; }
      } else if (b.mode === 'land') {
        b.z -= 150 * dt; if (b.z <= 0) { b.z = 0; b.mode = 'peck'; }
      } else {
        if (near(b.x, b.y, 110)) { b.mode = 'fly'; const p = people.reduce((m, q) => (Math.hypot(q.x - b.x, q.y - b.y) < Math.hypot(m.x - b.x, m.y - b.y) ? q : m)); const a = Math.atan2(b.y - p.y, b.x - p.x) + (Math.random() - 0.5); b.vx = Math.cos(a) * 260; b.vy = Math.sin(a) * 120 - 40; b.flip = b.vx < 0; b.away = 0; continue; }
        // 偶爾往旁邊跳兩步
        if (b.t > 2 + Math.random() * 4) { b.t = 0; const nx = b.x + (Math.random() - 0.5) * 40, ny = b.y + (Math.random() - 0.5) * 20; if (Math.hypot(nx - b.hx, (ny - b.hy) * 2) < 110) { b.flip = nx < b.x; b.x = nx; b.y = ny; } }
      }
    }
    // 巡街的貓：走到下一個點，停一下再走；有人擋在前面就先坐下
    const w = this.walker;
    if (w.wait > 0) { w.wait -= dt; w.k = 'catsit'; }
    else {
      const [tx, ty] = WALK[w.i], d = Math.hypot(tx - w.x, ty - w.y);
      if (near(w.x, w.y, 50)) { w.k = 'catsit'; }
      else if (d < 4) { w.i = (w.i + 1) % WALK.length; w.wait = 2 + Math.random() * 5; }
      else { w.k = 'catwalk'; w.x += (tx - w.x) / d * 38 * dt; w.y += (ty - w.y) / d * 38 * dt; w.flip = tx < w.x; }
    }
    for (let i = this.hearts.length - 1; i >= 0; i--) { const h = this.hearts[i]; h.t += dt; if (h.t > 1.6) this.hearts.splice(i, 1); }
  }
  // 附近有貓嗎（按 E 摸摸用）
  catNear(x, y) { return this.cats.find((c) => Math.abs(c.x - x) < 70 && Math.abs(c.y - y) < 45) || null; }
  pet(c) { c.wait = 4; for (let i = 0; i < 3; i++) this.hearts.push({ x: c.x + (i - 1) * 12, y: c.y - 30, t: -i * 0.15 }); }
  // 回傳要跟玩家一起依 y 排序的物件
  items(vx0, vx1, vy0, vy1) {
    const out = [], inV = (o) => o.x > vx0 && o.x < vx1 && o.y > vy0 && o.y < vy1;
    for (const b of this.birds) if (b.mode !== 'gone' && inV(b)) out.push({ y: b.y, draw: (g) => this.drawBird(g, b) });
    for (const c of this.cats) if (inV(c)) out.push({ y: c.y, draw: (g) => this.drawCat(g, c) });
    return out;
  }
  shadows(g, vx0, vx1, vy0, vy1) {
    g.fillStyle = 'rgba(26,20,48,.22)';
    for (const b of this.birds) if (b.mode !== 'gone' && b.x > vx0 && b.x < vx1 && b.y > vy0 && b.y < vy1) { const s = Math.max(0.3, 1 - b.z / 300); g.beginPath(); g.ellipse(b.x + 3, b.y, 8 * s, 3 * s, 0, 0, 6.283); g.fill(); }
    for (const c of this.cats) if (c.x > vx0 && c.x < vx1 && c.y > vy0 && c.y < vy1) { g.beginPath(); g.ellipse(c.x + 4, c.y, c.w * 0.45, 5, 0, 0, 6.283); g.fill(); }
  }
  drawBird(g, b) {
    const fly = b.mode !== 'peck', im = IMG[fly ? 'pigeonfly' : 'pigeon']; if (!im) return;
    const w = fly ? 30 : 20, h = w * im.height / im.width, peck = !fly && (b.t % 1.4) < 0.25 ? 2 : 0, flap = fly ? Math.sin(this.t * 30) * 0.25 : 0;
    if (b.mode === 'fly') g.globalAlpha = Math.max(0, 1 - b.away / 3);
    g.save(); g.translate(b.x, b.y - b.z + peck); if (b.flip) g.scale(-1, 1); g.scale(1, 1 + flap); g.drawImage(im, -w / 2, -h, w, h); g.restore(); g.globalAlpha = 1;
  }
  drawCat(g, c) {
    const im = IMG[c.k]; if (!im) return;
    const w = c.k === 'catsit' ? 26 : c.w, h = w * im.height / im.width, bob = c.k === 'catwalk' ? Math.abs(Math.sin(this.t * 8)) * 1.5 : c.k === 'catloaf' ? Math.sin(this.t * 1.5) * 0.6 : 0;
    g.save(); g.translate(c.x, c.y - bob); if (c.flip) g.scale(-1, 1); g.drawImage(im, -w / 2, -h, w, h); g.restore();
    if (c.k === 'catloaf' && (this.t + c.x) % 6 < 3) { g.font = '700 11px sans-serif'; g.fillStyle = 'rgba(255,255,255,.85)'; g.textAlign = 'center'; g.fillText('z', c.x + 14 + ((this.t * 6) % 4), c.y - h - 4 - ((this.t * 4) % 8)); }
  }
  drawHearts(g) {
    g.font = '18px sans-serif'; g.textAlign = 'center';
    for (const h of this.hearts) { if (h.t < 0) continue; g.globalAlpha = Math.max(0, 1 - h.t / 1.6); g.fillStyle = '#ff6b8a'; g.fillText('❤', h.x + Math.sin(h.t * 6) * 4, h.y - h.t * 30); }
    g.globalAlpha = 1;
  }
}
