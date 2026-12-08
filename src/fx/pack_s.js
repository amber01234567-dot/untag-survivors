// 角色特效 — 第 S 組：劇情加入的角色（調度中樞）。種類會自動登錄（見 src/fx/index.js）。
// 繪製函式的 H = { FXS, disc, tinted, TAU, fx }；z.p 為 0→1 的進度、z.on = 預警已結束、z.r 半徑、z.aux 自訂整數。
// 調度中樞＝電軌、電環、放電、無人機網、分區格子、雷電列車。閃電本體沿用通用的閃電線（emit 'l'）。
// sfx_rail / sfx_ring / sfx_burst / sfx_tile 是黑底光效圖（加亮混合），sfx_drone / sfx_train 是透明底的物件圖。
const fade = (z, a, b) => Math.max(0, Math.min(1, z.p * a, (1 - z.p) * b));
const add = (g) => { g.globalCompositeOperation = 'lighter'; };
const norm = (g) => { g.globalCompositeOperation = 'source-over'; };
const ZAP = ['#fff6a0', '#8fd8ff', '#ffffff'];
const spark = (H, x, y, n, v, c) => H.fx.spark(x, y, n, c || ZAP[(Math.random() * 3) | 0], v || 160, 0.4, 2.5, true, 160);
function img(g, im, x, y, w, rot, alpha, glow) {
  if (!im || alpha <= 0) return;
  const h = w * im.height / im.width;
  g.save(); g.translate(x, y); if (rot) g.rotate(rot); g.globalAlpha = Math.min(1, alpha); if (glow) add(g);
  g.drawImage(im, -w / 2, -h / 2, w, h); g.restore(); g.globalAlpha = 1;
}
// 鋸齒閃電線
function bolt(g, x0, y0, x1, y1, c, w) {
  const n = 7, dx = (x1 - x0) / n, dy = (y1 - y0) / n, L = Math.hypot(x1 - x0, y1 - y0) || 1, nx = -(y1 - y0) / L, ny = (x1 - x0) / L;
  g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(x0, y0);
  for (let i = 1; i < n; i++) { const j = (Math.random() - 0.5) * 18; g.lineTo(x0 + dx * i + nx * j, y0 + dy * i + ny * j); }
  g.lineTo(x1, y1); g.stroke();
}

export default {
  proj: [],
  zone: ['db_rail', 'db_ring', 'db_burst', 'db_net', 'db_tile', 'db_train'],
  sprites: ['sfx_rail', 'sfx_ring', 'sfx_burst', 'sfx_tile', 'sfx_drone', 'sfx_train'],
  pspr: {},
  projDraw: {},
  ground: {
    db_rail(g, z, t, H) {                 // 電軌：地上一條發光的鐵軌，上面竄著電
      const im = H.FXS.sfx_rail, f = fade(z, 12, 5);
      g.save(); g.translate(z.x, z.y); g.rotate(z.a);
      if (im) { add(g); g.globalAlpha = f * (0.75 + 0.25 * Math.sin(t * 20)); g.drawImage(im, 0, -z.w / 2, z.len, z.w); norm(g); }
      else { g.globalAlpha = f * 0.6; g.fillStyle = '#8fd8ff'; g.fillRect(0, -6, z.len, 12); }
      g.restore(); g.globalAlpha = 1;
      if (Math.random() < 0.6) { const k = Math.random() * z.len; spark(H, z.x + Math.cos(z.a) * k, z.y + Math.sin(z.a) * k, 1, 90); }
    },
    db_tile(g, z, t, H) {                 // 分區供電：預警時黃框閃爍，通電時整格亮起來
      const S = z.aux || z.r * 2, im = H.FXS.sfx_tile;
      if (!z.on) { g.save(); g.globalAlpha = 0.35 + 0.35 * Math.sin(t * 18); g.strokeStyle = '#ffe14d'; g.lineWidth = 3; g.strokeRect(z.x - S / 2, z.y - S * 0.43, S, S * 0.86); g.restore(); return; }
      const f = fade(z, 10, 4);
      if (im) { add(g); g.globalAlpha = 0.55 * f; g.drawImage(im, z.x - S / 2, z.y - S * 0.43, S, S * 0.86); norm(g); g.globalAlpha = 1; }
      if (Math.random() < 0.5) spark(H, z.x + (Math.random() - 0.5) * S, z.y + (Math.random() - 0.5) * S * 0.8, 1, 100);
    },
    db_ring(g, z, t, H) {                 // 汽笛：一圈電環往外擴散
      const im = H.FXS.sfx_ring, f = fade(z, 12, 3), R = z.r * (0.4 + 0.6 * z.p);
      if (im) { add(g); H.disc(g, im, z.x, z.y, R, t * 3, f); norm(g); }
    },
  },
  beam: {},
  over: {
    db_burst(g, z, t, H) {                // 放電：一團炸開的電光
      const im = H.FXS.sfx_burst, f = fade(z, 14, 3);
      img(g, im, z.x, z.y - 10, z.r * 2.2 * (0.6 + 0.4 * z.p), z.id, f, true);
      if (z.t < 0.05) spark(H, z.x, z.y - 10, 10, 260);
    },
    db_net(g, z, t, H) {                  // 無人機網：無人機繞著轉，彼此之間連著閃電
      const n = z.aux || 4, R = z.r, f = fade(z, 10, 6), rot = t * 1.6, pts = [];
      for (let i = 0; i < n; i++) { const a = rot + i * H.TAU / n; pts.push([z.x + Math.cos(a) * R, z.y - 30 + Math.sin(a) * R * 0.86]); }
      add(g); g.globalAlpha = f;
      for (let i = 0; i < n; i++) { const [x0, y0] = pts[i], [x1, y1] = pts[(i + 1) % n]; bolt(g, x0, y0, x1, y1, '#8fd8ff', 4); bolt(g, x0, y0, x1, y1, '#ffffff', 1.5); }
      norm(g); g.globalAlpha = 1;
      for (const [x, y] of pts) img(g, H.FXS.sfx_drone, x, y + Math.sin(t * 6 + x) * 3, 44, 0, f);
    },
    db_train(g, z, t, H) {                // 雷電列車：一列發光的列車衝過畫面
      const im = H.FXS.sfx_train, f = fade(z, 20, 6), k = Math.min(1, z.p * 1.2), hx = z.x + Math.cos(z.a) * z.len * k, hy = z.y + Math.sin(z.a) * z.len * k;      // 只用會同步的欄位算車頭位置
      g.save(); add(g); g.globalAlpha = 0.35 * f; g.strokeStyle = '#8fd8ff'; g.lineWidth = 50; g.beginPath();
      g.moveTo(hx - Math.cos(z.a) * 520, hy - Math.sin(z.a) * 520); g.lineTo(hx, hy); g.stroke(); norm(g); g.restore(); g.globalAlpha = 1;
      if (im) { g.save(); g.translate(hx, hy - 30); if (Math.cos(z.a) < 0) { g.scale(-1, 1); g.rotate(-(Math.PI - z.a)); } else g.rotate(z.a); g.globalAlpha = f; const w = 300, h = w * im.height / im.width; g.drawImage(im, -w * 0.85, -h / 2, w, h); g.restore(); g.globalAlpha = 1; }
      if (Math.random() < 0.9) spark(H, hx, hy - 20, 2, 300);
    },
  },
};
