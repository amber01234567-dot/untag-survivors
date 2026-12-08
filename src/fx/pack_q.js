// 角色特效 — 第 Q 組：劇情加入的角色（氣象官）。種類會自動登錄（見 src/fx/index.js）。
// 繪製函式的 H = { FXS, disc, tinted, TAU, fx }；z.p 為 0→1 的進度、z.on = 預警已結束、z.r 半徑、z.aux 自訂整數。
// 氣象官＝風刃、旋風、颱風、雷雲、陽光。落雷本體沿用通用的閃電線（emit 'l'）。
const ease = (k) => { k = Math.max(0, Math.min(1, k)); return 1 - (1 - k) * (1 - k); };
const fade = (z, a, b) => Math.max(0, Math.min(1, z.p * a, (1 - z.p) * b));
const add = (g) => { g.globalCompositeOperation = 'lighter'; };
const norm = (g) => { g.globalCompositeOperation = 'source-over'; };
const WIND = ['#bff4ff', '#7fd8ff', '#ffffff'];
const spark = (H, x, y, n, v, c) => H.fx.spark(x, y, n, c || WIND[(Math.random() * 3) | 0], v || 120, 0.5, 2.5, true, 160);
function img(g, im, x, y, w, rot, alpha, glow) {
  if (!im || alpha <= 0) return;
  const h = w * im.height / im.width;
  g.save(); g.translate(x, y); if (rot) g.rotate(rot); g.globalAlpha = Math.min(1, alpha); if (glow) add(g);
  g.drawImage(im, -w / 2, -h / 2, w, h); g.restore(); g.globalAlpha = 1;
}
// 立在地上的圖（底部對齊 y），sx / sy 縮放
function stand(g, im, x, y, w, alpha, sx = 1, sy = 1) {
  if (!im || alpha <= 0) return;
  const h = w * im.height / im.width;
  g.save(); g.translate(x, y); g.scale(sx, sy); g.globalAlpha = Math.min(1, alpha); g.drawImage(im, -w / 2, -h, w, h); g.restore(); g.globalAlpha = 1;
}
// 小旋風：漏斗圖左右搖擺、上下拉伸，腳下一圈風
function twister(g, z, t, H, w) {
  const im = H.FXS.qfx_tornado, f = fade(z, 10, 5), sw = Math.sin(t * 9 + z.id) * 0.08;
  add(g); g.globalAlpha = 0.35 * f; g.strokeStyle = '#bff4ff'; g.lineWidth = 3;
  g.beginPath(); g.ellipse(z.x, z.y, z.r, z.r * 0.4, 0, t * 6, t * 6 + 4.5); g.stroke(); norm(g); g.globalAlpha = 1;
  if (im) { g.save(); g.translate(z.x, z.y + 8); g.rotate(sw); stand(g, im, 0, 0, w, f * 0.95, Math.sin(t * 14 + z.id) > 0 ? 1 : -1, 1 + Math.sin(t * 7) * 0.05); g.restore(); }
  if (Math.random() < 0.4) spark(H, z.x + (Math.random() - 0.5) * z.r, z.y - Math.random() * w, 1, 50);
}

export default {
  proj: ['qx_gust'],
  zone: ['qx_tornado', 'qx_typhoon', 'qx_storm', 'qx_eye', 'qx_cloud', 'qx_mark', 'qx_sun'],
  sprites: ['qfx_gust', 'qfx_tornado', 'qfx_cloud', 'qfx_bolt', 'qfx_spiral', 'qfx_sun'],
  pspr: {},
  projDraw: {
    qx_gust(g, p, t, H) {                 // 風刃：朝飛行方向的新月形風（座標已轉到飛行方向）
      const im = H.FXS.qfx_gust; g.rotate(p.a);
      if (im) { add(g); g.globalAlpha = 0.95; g.drawImage(im, -26, -26, 52, 52); norm(g); g.globalAlpha = 1; }
      else { g.strokeStyle = '#bff4ff'; g.lineWidth = 4; g.beginPath(); g.arc(-6, 0, 16, -1.1, 1.1); g.stroke(); }
      if (Math.random() < 0.3) spark(H, p.x, p.y, 1, 40);
    },
  },
  ground: {
    qx_typhoon(g, z, t, H) {              // 局部颱風：地上的旋渦圓盤，越轉越快
      const im = H.FXS.qfx_spiral, f = fade(z, 8, 6);
      if (im) { add(g); H.disc(g, im, z.x, z.y, z.r * 1.1, -t * (3 + z.p * 4), f * 0.85); H.disc(g, im, z.x, z.y, z.r * 0.6, -t * 6 + 1, f * 0.7); norm(g); }
      if (Math.random() < 0.7) { const a = Math.random() * H.TAU, d = z.r * (0.5 + Math.random() * 0.6); spark(H, z.x + Math.cos(a) * d, z.y + Math.sin(a) * d * 0.86, 1, 60); }
    },
    qx_eye(g, z, t, H) {                  // 颱風眼：大颱風圍著自己轉，中間是晴朗的風眼
      const im = H.FXS.qfx_spiral, f = fade(z, 6, 5);
      if (im) { add(g); H.disc(g, im, z.x, z.y, z.r, -t * 4, f * 0.75); H.disc(g, im, z.x, z.y, z.r * 0.75, -t * 6 + 2, f * 0.55); norm(g); }
      g.save(); g.globalAlpha = 0.25 * f; g.fillStyle = '#e8fbff'; g.beginPath(); g.ellipse(z.x, z.y, 120, 120 * 0.86, 0, 0, H.TAU); g.fill(); g.restore();
      if (Math.random() < 0.8) { const a = Math.random() * H.TAU, d = z.r * (0.6 + Math.random() * 0.4); spark(H, z.x + Math.cos(a) * d, z.y + Math.sin(a) * d * 0.86, 1, 80); }
    },
    qx_sun(g, z, t, H) {                  // 晴天：腳下一圈暖暖的陽光
      const im = H.FXS.qfx_sun, f = fade(z, 6, 4);
      if (im) { add(g); H.disc(g, im, z.x, z.y, z.r, t * 0.4, f * (0.55 + 0.1 * Math.sin(t * 3))); norm(g); }
      else { g.save(); g.globalAlpha = 0.2 * f; g.fillStyle = '#ffe27a'; g.beginPath(); g.ellipse(z.x, z.y, z.r, z.r * 0.86, 0, 0, H.TAU); g.fill(); g.restore(); }
      if (Math.random() < 0.3) spark(H, z.x + (Math.random() - 0.5) * z.r * 1.6, z.y + (Math.random() - 0.5) * z.r, 1, 30, '#ffe27a');
    },
    qx_mark(g, z, t, H) {                 // 落雷預報：目標腳下的紅色準星
      if (z.on) return;
      g.save(); g.globalAlpha = 0.4 + 0.5 * z.dp; g.strokeStyle = '#ff5a3c'; g.lineWidth = 3;
      const r = z.r * (1.4 - 0.6 * z.dp);
      g.beginPath(); g.ellipse(z.x, z.y, r, r * 0.5, 0, 0, H.TAU); g.stroke();
      g.beginPath(); g.moveTo(z.x - r, z.y); g.lineTo(z.x + r, z.y); g.moveTo(z.x, z.y - r * 0.5); g.lineTo(z.x, z.y + r * 0.5); g.stroke(); g.restore();
    },
  },
  beam: {},
  over: {
    qx_tornado(g, z, t, H) { twister(g, z, t, H, z.r * (z.aux ? 1.7 : 1.9)); },
    qx_cloud(g, z, t, H) {                // 雷暴雲：飄在氣象官頭上
      const im = H.FXS.qfx_cloud; if (!im) return;
      img(g, im, z.x + Math.sin(t * 1.3) * 6, z.y - 112 + Math.sin(t * 2) * 3, 74, 0, 0.92);
      if (Math.random() < 0.04) { add(g); g.globalAlpha = 0.7; g.strokeStyle = '#fff6a0'; g.lineWidth = 2; g.beginPath(); g.moveTo(z.x - 6, z.y - 100); g.lineTo(z.x + 2, z.y - 88); g.lineTo(z.x - 3, z.y - 84); g.lineTo(z.x + 5, z.y - 72); g.stroke(); norm(g); g.globalAlpha = 1; }
    },
    qx_storm(g, z, t, H) {                // 氣象警報：畫面上方一排雷雲＋斜斜的雨
      const im = H.FXS.qfx_cloud, f = fade(z, 8, 5);
      g.save(); g.globalAlpha = 0.18 * f; g.fillStyle = '#0a1830'; g.fillRect(z.x - 1400, z.y - 900, 2800, 1800); g.restore();
      if (im) for (let i = 0; i < 7; i++) img(g, im, z.x - 540 + i * 180 + Math.sin(t + i) * 20, z.y - 300 + (i % 2) * 30, 150, 0, 0.85 * f);
      g.save(); g.globalAlpha = 0.35 * f; g.strokeStyle = '#a8d8ff'; g.lineWidth = 1.5; g.beginPath();
      for (let i = 0; i < 70; i++) { const x = z.x - 640 + ((i * 97 + t * 900) % 1280), y = z.y - 360 + ((i * 53 + t * 1300) % 720); g.moveTo(x, y); g.lineTo(x - 8, y + 22); }
      g.stroke(); g.restore();
    },
  },
};
