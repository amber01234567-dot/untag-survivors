// 角色特效 — 第 K 組：劇情加入的角色（董事長）。種類會自動登錄（見 src/fx/index.js）。
// 繪製函式的 H = { FXS, disc, tinted, TAU, fx }；z.p 為 0→1 的進度、z.on = 預警已結束、z.r 半徑、z.aux 自訂整數。
// 董事長＝金幣、金條、金庫門、鈔票。金條沿用區域五的 pfx_goldbar，其餘用自己的 dfx_*。
const ease = (k) => { k = Math.max(0, Math.min(1, k)); return 1 - (1 - k) * (1 - k); };
const fade = (z, a, b) => Math.max(0, Math.min(1, z.p * a, (1 - z.p) * b));
const add = (g) => { g.globalCompositeOperation = 'lighter'; };
const norm = (g) => { g.globalCompositeOperation = 'source-over'; };
const GOLD = ['#ffd84a', '#fff1a8', '#e8a92a'];
const spark = (H, x, y, n, v) => H.fx.spark(x, y, n, GOLD[(Math.random() * 3) | 0], v || 120, 0.5, 2.5, true, 160);
function img(g, im, x, y, w, rot, alpha, glow) {
  if (!im || alpha <= 0) return;
  const h = w * im.height / im.width;
  g.save(); g.translate(x, y); if (rot) g.rotate(rot); g.globalAlpha = Math.min(1, alpha); if (glow) add(g);
  g.drawImage(im, -w / 2, -h / 2, w, h); g.restore(); g.globalAlpha = 1;
}
function stand(g, im, x, y, w, alpha, sx = 1, sy = 1) {
  if (!im || alpha <= 0) return;
  const h = w * im.height / im.width;
  g.save(); g.translate(x, y); g.scale(sx, sy); g.globalAlpha = Math.min(1, alpha); g.drawImage(im, -w / 2, -h, w, h); g.restore(); g.globalAlpha = 1;
}

export default {
  proj: ['ds_door'],
  zone: ['ds_coinwave', 'ds_bar', 'ds_vortex', 'ds_grid', 'ds_wall', 'ds_slam', 'ds_packet'],
  sprites: ['dfx_door', 'dfx_coinwave', 'dfx_vortex', 'dfx_wall', 'dfx_packet', 'dfx_slam'],
  pspr: {},
  projDraw: {
    ds_door(g, p, t, H) {                 // 丟出去的金庫門：橫著旋轉飛行，邊緣灑金粉
      const im = H.FXS.dfx_door, s = 88;
      add(g); g.fillStyle = 'rgba(255,210,80,.22)'; g.beginPath(); g.arc(0, 0, s * 0.62, 0, H.TAU); g.fill(); norm(g);
      g.save(); g.scale(1, 0.62); g.rotate(t * 14 + p.id);
      if (im) g.drawImage(im, -s / 2, -s / 2, s, s);
      else { g.fillStyle = '#c9a03a'; g.beginPath(); g.arc(0, 0, s / 2, 0, H.TAU); g.fill(); }
      g.restore();
      if (Math.random() < 0.5) spark(H, p.x, p.y, 1, 60);
    },
  },
  ground: {
    ds_vortex(g, z, t, H) {               // 鈔票漩渦：地上轉動的鈔票圓盤，越轉越快
      const im = H.FXS.dfx_vortex, f = fade(z, 8, 6);
      if (im) { add(g); H.disc(g, im, z.x, z.y, z.r, -t * (2 + z.p * 4), f * 0.8); H.disc(g, im, z.x, z.y, z.r * 0.55, -t * 5 + 1, f * 0.6); norm(g); }
      if (Math.random() < 0.6) { const a = Math.random() * H.TAU, d = z.r * (0.4 + Math.random() * 0.6); spark(H, z.x + Math.cos(a) * d, z.y + Math.sin(a) * d * 0.86, 1, 40); }
    },
    ds_bar(g, z, t, H) {                  // 金條落點：地上一圈金色預警
      if (z.on) return;
      g.save(); add(g); g.globalAlpha = 0.25 + 0.35 * z.dp; g.strokeStyle = '#ffd84a'; g.lineWidth = 2;
      g.beginPath(); g.ellipse(z.x, z.y, z.r * (0.5 + 0.5 * z.dp), z.r * 0.42 * (0.5 + 0.5 * z.dp), 0, 0, H.TAU); g.stroke();
      g.fillStyle = 'rgba(255,200,60,.12)'; g.fill(); g.restore();
    },
  },
  beam: {},
  over: {
    ds_coinwave(g, z, t, H) {             // 金幣衝擊波：一圈金幣往外擴散
      const im = H.FXS.dfx_coinwave, e = ease(z.p * 1.4), f = Math.min(1, (1 - z.p) * 2.4);
      if (im) { add(g); g.save(); g.translate(z.x, z.y); g.scale(1, 0.62); g.globalAlpha = f; const w = z.r * 2.3 * (0.3 + 0.8 * e); g.rotate(z.id); g.drawImage(im, -w / 2, -w / 2, w, w); g.restore(); norm(g); g.globalAlpha = 1; }
      if (z.p < 0.08) spark(H, z.x, z.y, 3, 160);
    },
    ds_bar(g, z, t, H) {                  // 金條從天而降，砸地後彈一下淡出
      const im = H.FXS.pfx_goldbar; if (!im) return;
      const w = 92, rot = ((z.aux & 3) - 1.5) * 0.25;
      if (!z.on) { const k = z.dp, h = (1 - k) * (1 - k) * 620; img(g, im, z.x, z.y - 16 - h, w, rot + (1 - k) * 3, Math.min(1, k * 3)); return; }
      const f = Math.min(1, (1 - z.p) * 3), b = z.p < 0.15 ? Math.sin(z.p / 0.15 * Math.PI) * 10 : 0;
      img(g, im, z.x, z.y - 16 - b, w, rot, f);
      if (z.p < 0.04) { spark(H, z.x, z.y, 5, 180); add(g); g.globalAlpha = 0.6; g.fillStyle = '#fff1a8'; g.beginPath(); g.ellipse(z.x, z.y, z.r * 0.8, z.r * 0.35, 0, 0, H.TAU); g.fill(); norm(g); g.globalAlpha = 1; }
    },
    ds_grid(g, z, t, H) {                 // 雷射網格：紅色雷射交叉切過整個漩渦範圍
      const R = z.r, f = Math.min(1, (1 - z.p) * 3), k = ease(z.p * 5);
      g.save(); g.beginPath(); g.ellipse(z.x, z.y, R, R * 0.86, 0, 0, H.TAU); g.clip();
      for (let i = -3; i <= 3; i++) for (const rot of [0.6, -0.6]) {
        const off = i * R * 0.3, ca = Math.cos(rot), sa = Math.sin(rot), L = R * 1.3 * k;
        const cx = z.x - sa * off, cy = z.y + ca * off;
        g.strokeStyle = `rgba(230,20,40,${0.85 * f})`; g.lineWidth = 8; g.beginPath(); g.moveTo(cx - ca * L, cy - sa * L); g.lineTo(cx + ca * L, cy + sa * L); g.stroke();
        g.strokeStyle = `rgba(255,235,225,${f})`; g.lineWidth = 2.5; g.stroke();
      }
      g.restore(); norm(g);
      if (z.p < 0.1) for (let i = 0; i < 3; i++) { const a = Math.random() * H.TAU, d = Math.random() * R; spark(H, z.x + Math.cos(a) * d, z.y + Math.sin(a) * d * 0.86, 2, 200); }
    },
    ds_wall(g, z, t, H) {                 // 金庫封鎖：立在地上的金庫門（倒數最後半秒往前倒）
      const im = H.FXS.dfx_wall; if (!im) return;
      const up = ease(z.p * 14), end = z.p > 0.92 ? (z.p - 0.92) / 0.08 : 0, w = 128;
      const sx = Math.cos(z.a || 0) < 0 ? -1 : 1;
      stand(g, im, z.x, z.y + 30, w, Math.min(1, (1 - end) * 3 + 0.2), sx, up * (1 - end * 0.7));
      add(g); g.globalAlpha = (0.18 + 0.08 * Math.sin(t * 6)) * (1 - end); g.strokeStyle = '#7fd4ff'; g.lineWidth = 3;
      g.beginPath(); g.ellipse(z.x, z.y, z.r, z.r * 0.5, 0, 0, H.TAU); g.stroke(); norm(g); g.globalAlpha = 1;
    },
    ds_slam(g, z, t, H) {                 // 金色重砸：金幣與光炸開
      const im = H.FXS.dfx_slam, e = ease(z.p * 1.6);
      if (im) { add(g); g.save(); g.translate(z.x, z.y); g.scale(1, 0.7); img(g, im, 0, 0, z.r * 2.4 * (0.35 + 0.75 * e), z.id, Math.min(1, (1 - z.p) * 2.2)); g.restore(); norm(g); }
      if (z.p < 0.05) spark(H, z.x, z.y, 8, 240);
      if (z.aux === 1 && H.FXS.dfx_coinwave) { add(g); g.save(); g.translate(z.x, z.y); g.scale(1, 0.62); g.globalAlpha = Math.min(1, (1 - z.p) * 2); const w = z.r * 3 * e; g.drawImage(H.FXS.dfx_coinwave, -w / 2, -w / 2, w, w); g.restore(); norm(g); g.globalAlpha = 1; }
    },
    ds_packet(g, z, t, H) {               // 發紅包：紅包從頭上落下、啪一聲打開灑金粉
      const im = H.FXS.dfx_packet; if (!im) return;
      const k = ease(z.p * 3), f = Math.min(1, (1 - z.p) * 4), y = z.y - 90 + 30 * k;
      img(g, im, z.x, y, 40 * (0.6 + 0.4 * k), Math.sin(t * 6 + z.id) * 0.2, f);
      if (z.p > 0.3 && z.p < 0.36) spark(H, z.x, y, 4, 120);
    },
  },
};
