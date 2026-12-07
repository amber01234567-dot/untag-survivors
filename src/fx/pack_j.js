// 首領與精英的招式特效 — 第 J 組（正式版區域五：上城區金庫）。種類會自動登錄（見 src/fx/index.js）。
// 顏色沿用 pack_e 的編號 2（金色）。
import { RGB, telegraph, flash, stand } from './pack_e.js';
const ease = (k) => 1 - (1 - k) * (1 - k);
const add = (g) => { g.globalCompositeOperation = 'lighter'; };
const norm = (g) => { g.globalCompositeOperation = 'source-over'; };
const GOLD = ['#ffd84a', '#fff1a8', '#e8a92a'];
const spark = (H, x, y, n, v) => H.fx.spark(x, y, n, GOLD[(Math.random() * 3) | 0], v || 80, 0.5, 2.5);
// 從天上掉下來的東西：預警時越掉越低，落地後停一下淡出
function drop(g, z, im, w, hgt, spin) {
  if (!im) return;
  if (!z.on) { const k = z.dp, h = (1 - k) * (1 - k) * hgt; g.save(); g.translate(z.x, z.y - h - w * 0.3); if (spin) g.rotate(spin * (1 - k) * 6 + z.id); g.globalAlpha = Math.min(1, k * 3); g.drawImage(im, -w / 2, -w / 2 * im.height / im.width, w, w * im.height / im.width); g.restore(); g.globalAlpha = 1; }
  else { const f = Math.min(1, (1 - z.p) * 3); g.save(); g.translate(z.x, z.y - w * 0.25); g.globalAlpha = f; g.drawImage(im, -w / 2, -w / 2 * im.height / im.width, w, w * im.height / im.width); g.restore(); g.globalAlpha = 1; }
}

export default {
  proj: ['b_glass', 'b_feather', 'b_coin', 'b_vault', 'b_goldbar'],
  zone: ['bx_gaze', 'bx_chand', 'bx_gavel', 'bx_coin', 'bx_bar', 'bx_bid', 'bx_gring', 'bx_safe', 'bx_deal', 'bx_vshield', 'bx_glint', 'bx_fount', 'bx_post'],
  sprites: ['pfx_feather', 'pfx_coin', 'pfx_goldbar', 'pfx_gavel', 'pfx_vault', 'pfx_glint', 'pfx_glass', 'pfx_plaque'],
  pspr: {},

  projDraw: {
    b_glass(g, p, t, H) {                // 液態黃金香檳：一邊轉一邊灑出金滴
      const im = H.FXS.pfx_glass, s = 30;
      g.rotate(t * 9 + p.id);
      if (im) g.drawImage(im, -s / 2, -s / 2 * im.height / im.width, s, s * im.height / im.width);
      else { g.fillStyle = GOLD[0]; g.beginPath(); g.arc(0, 0, 8, 0, H.TAU); g.fill(); }
      if (Math.random() < 0.3) spark(H, p.x, p.y, 1, 40);
    },
    b_feather(g, p, t, H) {              // 金羽毛：沿飛行方向
      const im = H.FXS.pfx_feather, w = 46;
      add(g); g.fillStyle = 'rgba(255,216,74,.2)'; g.beginPath(); g.ellipse(0, 0, 22, 10, p.a, 0, H.TAU); g.fill(); norm(g);
      g.rotate(p.a);
      if (im) g.drawImage(im, -w / 2, -w / 2 * im.height / im.width, w, w * im.height / im.width);
      else { g.fillStyle = GOLD[1]; g.beginPath(); g.ellipse(0, 0, 18, 5, 0, 0, H.TAU); g.fill(); }
    },
    b_coin(g, p, t, H) {                 // 金幣：翻轉著飛
      const im = H.FXS.pfx_coin, s = 26, f = Math.abs(Math.cos(t * 10 + p.id));
      add(g); g.fillStyle = 'rgba(255,216,74,.25)'; g.beginPath(); g.arc(0, 0, 15, 0, H.TAU); g.fill(); norm(g);
      g.scale(0.25 + 0.75 * f, 1);
      if (im) g.drawImage(im, -s / 2, -s / 2, s, s); else { g.fillStyle = GOLD[0]; g.beginPath(); g.arc(0, 0, 10, 0, H.TAU); g.fill(); }
    },
    b_vault(g, p, t, H) {                // 金庫門：大圓盤旋轉著飛
      const im = H.FXS.pfx_vault, s = 64;
      g.rotate(t * 7 + p.id);
      if (im) g.drawImage(im, -s / 2, -s / 2, s, s); else { g.fillStyle = '#d9c48a'; g.beginPath(); g.arc(0, 0, 26, 0, H.TAU); g.fill(); }
      if (Math.random() < 0.3) spark(H, p.x, p.y, 1, 60);
    },
    b_goldbar(g, p, t, H) {              // 金條
      const im = H.FXS.pfx_goldbar, s = 36;
      g.rotate(t * 6 + p.id);
      if (im) g.drawImage(im, -s / 2, -s / 2 * im.height / im.width, s, s * im.height / im.width); else { g.fillStyle = GOLD[0]; g.fillRect(-14, -7, 28, 14); }
    },
  },

  ground: {
    bx_chand(g, z, t, H) { if (!z.on) telegraph(g, z, t, H, z.r); else flash(g, z, H, z.r); },
    bx_gavel(g, z, t, H) { if (!z.on) telegraph(g, z, t, H, z.r); else flash(g, z, H, z.r); },
    bx_coin(g, z, t, H) { if (!z.on) telegraph(g, z, t, H, z.r); else flash(g, z, H, z.r); },
    bx_bar(g, z, t, H) { if (!z.on) telegraph(g, z, t, H, z.r); else flash(g, z, H, z.r); },
    bx_bid(g, z, t, H) {                 // 出價台：地上的拍賣台，外圈像倒數計時一樣慢慢走完一圈
      const im = H.FXS.pfx_plaque, R = z.r;
      if (im) H.disc(g, im, z.x, z.y, R * 1.05, 0, z.on ? Math.min(1, (1 - z.p) * 4) : Math.min(1, z.dp * 4));
      if (!z.on) {
        const c = RGB[2], k = z.dp;
        g.save(); g.translate(z.x, z.y); g.scale(1, 0.86);
        g.fillStyle = `rgba(${c},${0.12 + 0.3 * k * k})`; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, R, -Math.PI / 2, -Math.PI / 2 + H.TAU * k); g.closePath(); g.fill();
        g.strokeStyle = `rgba(255,80,80,${0.6 + 0.4 * Math.sin(t * (8 + k * 24))})`; g.lineWidth = 4; g.beginPath(); g.arc(0, 0, R, 0, H.TAU); g.stroke();
        g.restore();
        const n = Math.ceil((1 - k) * 3);
        g.font = 'bold 30px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 5; g.strokeStyle = '#2a0a12'; g.fillStyle = '#ffe58a';
        if (n > 0) { g.strokeText(String(n), z.x, z.y); g.fillText(String(n), z.x, z.y); }
      } else flash(g, z, H, R);
    },
    bx_gring(g, z, t, H) {               // 雙翼橫掃的金環：缺口是暗的
      const c = RGB[2], R0 = z.r - z.w, R1 = z.r, gap = 0.5, a0 = z.a + gap, a1 = z.a + H.TAU - gap;
      const k = z.on ? 1 : z.dp, f = z.on ? Math.max(0, 1 - z.p * 2.5) : 1;
      g.save(); g.scale(1, 0.86); const cy = z.y / 0.86;
      g.fillStyle = `rgba(${c},${(0.12 + 0.3 * k) * f})`;
      g.beginPath(); g.arc(z.x, cy, R1, a0, a1); g.arc(z.x, cy, R0, a1, a0, true); g.closePath(); g.fill();
      g.strokeStyle = `rgba(${c},${(0.5 + 0.5 * Math.sin(t * 18)) * f})`; g.lineWidth = 4;
      g.beginPath(); g.arc(z.x, cy, R1, a0, a1); g.stroke(); g.beginPath(); g.arc(z.x, cy, R0, a0, a1); g.stroke();
      g.restore();
      if (z.on && z.p < 0.5 && H.FXS.pfx_feather) for (let i = 0; i < 18; i++) { const q = a0 + (a1 - a0) * (i + 0.5) / 18, rr = R0 + (R1 - R0) * ease(Math.min(1, z.p * 3)); g.save(); g.translate(z.x + Math.cos(q) * rr, z.y + Math.sin(q) * rr * 0.86); g.rotate(q); g.globalAlpha = f; g.drawImage(H.FXS.pfx_feather, -24, -10, 48, 20); g.restore(); }
      g.globalAlpha = 1;
    },
    bx_safe(g, z, t, H) {                // 成交前的安全拍賣台：綠白色的光圈
      const im = H.FXS.pfx_plaque, f = Math.min(1, z.t0 === undefined ? 1 : 1, (1 - z.p) * 8, z.p * 10);
      if (im) H.disc(g, im, z.x, z.y, z.r, 0, f);
      add(g); g.strokeStyle = `rgba(140,255,170,${(0.6 + 0.4 * Math.sin(t * 10)) * f})`; g.lineWidth = 5; g.beginPath(); g.ellipse(z.x, z.y, z.r, z.r * 0.86, 0, 0, H.TAU); g.stroke();
      g.fillStyle = `rgba(140,255,170,${0.12 * f})`; g.fill(); norm(g);
    },
    bx_deal(g, z, t, H) {                // 成交：整片畫面染成暗紅，最後一下金光
      if (!z.on) { g.fillStyle = `rgba(120,10,30,${0.1 + 0.18 * z.dp * (0.6 + 0.4 * Math.sin(t * 14))})`; g.fillRect(z.x - 2000, z.y - 2000, 4000, 4000); }
      else { add(g); g.fillStyle = `rgba(255,216,74,${0.4 * Math.max(0, 1 - z.p * 4)})`; g.fillRect(z.x - 2000, z.y - 2000, 4000, 4000); norm(g); }
    },
    bx_fount(g, z, t, H) {               // 金幣噴泉：腳下一圈淡淡的金光，噴發範圍的提示
      add(g); g.fillStyle = `rgba(255,216,74,${0.05 + 0.03 * Math.sin(t * 2 + z.id)})`; g.beginPath(); g.ellipse(z.x, z.y, 270, 232, 0, 0, H.TAU); g.fill(); norm(g);
      if (Math.random() < 0.08) spark(H, z.x + (Math.random() - 0.5) * 80, z.y - 40, 1, 60);
    },
  },

  beam: {
    bx_gaze(g, z, t, H) {                // 凝視光束：預警是淡金色的細長錐形，發動時是一道閃爍的金光
      const L = z.len, hw = z.w / 2;
      g.save(); g.translate(z.x, z.y); g.rotate(z.a);
      if (!z.on) {
        const k = z.dp; g.fillStyle = `rgba(255,216,74,${0.1 + 0.2 * k})`;
        g.beginPath(); g.moveTo(0, -hw * 0.2); g.lineTo(L, -hw); g.lineTo(L, hw); g.lineTo(0, hw * 0.2); g.fill();
        g.strokeStyle = `rgba(255,216,74,${0.4 + 0.4 * Math.sin(t * 20)})`; g.lineWidth = 2; g.stroke();
      } else {
        const f = Math.min(1, (1 - z.p) * 8), fl = 0.85 + 0.15 * Math.sin(t * 40 + z.id);
        add(g); const gr = g.createLinearGradient(0, 0, L, 0); gr.addColorStop(0, `rgba(255,250,210,${0.9 * f})`); gr.addColorStop(1, `rgba(255,190,40,${0.25 * f})`);
        g.fillStyle = gr; g.beginPath(); g.moveTo(0, -hw * 0.25 * fl); g.lineTo(L, -hw * fl); g.lineTo(L, hw * fl); g.lineTo(0, hw * 0.25 * fl); g.fill();
        g.fillStyle = `rgba(255,255,255,${0.5 * f})`; g.fillRect(0, -3, L * 0.9, 6);
      }
      g.restore(); norm(g);
      if (z.on && Math.random() < 0.6) { const d = Math.random() * z.len; spark(H, z.x + Math.cos(z.a) * d, z.y + Math.sin(z.a) * d, 1, 60); }
    },
    bx_post(g, z, t, H) {                // 展示櫃雷射的兩根金色柱子
      for (const d of [0, z.len]) {
        const x = z.x + Math.cos(z.a) * d, y = z.y + Math.sin(z.a) * d;
        g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.ellipse(x, y + 4, 14, 6, 0, 0, H.TAU); g.fill();
        g.fillStyle = '#b8862a'; g.fillRect(x - 6, y - 38, 12, 40); g.fillStyle = '#ffe58a'; g.fillRect(x - 6, y - 38, 4, 40);
        g.fillStyle = '#ff3b3b'; g.beginPath(); g.arc(x, y - 40, 5 + Math.sin(t * 6 + z.id), 0, H.TAU); g.fill();
      }
    },
  },

  over: {
    bx_chand(g, z, t, H) {               // 吊燈從上面掉下來：用金色光點畫出搖晃的吊燈輪廓
      if (z.on) return;
      const k = z.dp, h = (1 - k) * (1 - k) * 380;
      add(g); g.globalAlpha = Math.min(1, k * 3);
      for (let i = 0; i < 7; i++) { const a = i / 7 * H.TAU + t * 2, x = z.x + Math.cos(a) * 26, y = z.y - h - 30 + Math.sin(a) * 9; g.fillStyle = i % 2 ? GOLD[0] : '#fff6d0'; g.beginPath(); g.arc(x, y, 5, 0, H.TAU); g.fill(); }
      g.fillStyle = 'rgba(255,216,74,.35)'; g.beginPath(); g.arc(z.x, z.y - h - 30, 26, 0, H.TAU); g.fill();
      g.globalAlpha = 1; norm(g);
    },
    bx_gavel(g, z, t, H) {               // 巨槌從天上砸下來
      const im = H.FXS.pfx_gavel; if (!im) return;
      const w = z.r * 1.5;
      if (!z.on) { const k = z.dp, h = (1 - k) * (1 - k) * 520; stand(g, im, z.x, z.y + z.r * 0.25 - h, w, Math.min(1, k * 2)); }
      else stand(g, im, z.x, z.y + z.r * 0.25, w, Math.min(1, (1 - z.p) * 3));
    },
    bx_coin(g, z, t, H) { drop(g, z, H.FXS.pfx_coin, z.r * 0.8, 460, 1); },
    bx_bar(g, z, t, H) { drop(g, z, H.FXS.pfx_goldbar, z.r * 1.2, 520, 0.4); },
    bx_vshield(g, z, t, H) {             // 董事長的金庫門：擋在他面前、朝著盾的方向
      const im = H.FXS.pfx_vault, R = z.r, x = z.x + Math.cos(z.a) * R, y = z.y + Math.sin(z.a) * R * 0.86 - 30, s = 92;
      if (z.aux) return;      // 門丟出去了：這幾秒沒有門
      add(g); g.strokeStyle = `rgba(255,216,74,${0.35 + 0.2 * Math.sin(t * 5)})`; g.lineWidth = 6;
      g.beginPath(); g.ellipse(z.x, z.y - 30, R, R * 0.86, 0, z.a - 1.0, z.a + 1.0); g.stroke(); norm(g);
      if (!im) return;
      g.save(); g.translate(x, y); g.scale(0.45 + 0.55 * Math.abs(Math.sin(z.a)), 1); g.drawImage(im, -s / 2, -s / 2, s, s); g.restore();
    },
    bx_glint(g, z, t, H) {               // 金光四射：往外擴散的金色閃光
      const im = H.FXS.pfx_glint, e = ease(z.p), R = z.r * (0.25 + 0.85 * e);
      add(g);
      if (im) H.disc(g, im, z.x, z.y, R, z.id, (1 - z.p) * 1.1);
      g.strokeStyle = GOLD[0]; g.globalAlpha = (1 - z.p) * 0.8; g.lineWidth = 7 * (1 - z.p) + 2; g.beginPath(); g.ellipse(z.x, z.y, R * 1.05, R * 0.9, 0, 0, H.TAU); g.stroke();
      g.globalAlpha = 1; norm(g);
      if (z.p < 0.3 && Math.random() < 0.5) { const a = Math.random() * H.TAU; spark(H, z.x + Math.cos(a) * R, z.y + Math.sin(a) * R * 0.86, 2, 120); }
    },
  },
};
