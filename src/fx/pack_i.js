// 首領與精英的招式特效 — 第 I 組（正式版區域四：汙染荒地）。種類會自動登錄（見 src/fx/index.js）。
// 顏色沿用 pack_e 的編號 1（毒綠）。
import { RGB, telegraph, flash, stand } from './pack_e.js';
const ease = (k) => 1 - (1 - k) * (1 - k);
const add = (g) => { g.globalCompositeOperation = 'lighter'; };
const norm = (g) => { g.globalCompositeOperation = 'source-over'; };
const GREEN = ['#9dff3c', '#c6ff6b', '#5fd43a'];

export default {
  proj: ['b_bubble', 'b_ash', 'b_spray'],
  zone: ['bx_tox', 'bx_bog', 'bx_smog', 'bx_spray', 'bx_barrel', 'bx_tent', 'bx_afist', 'bx_ring', 'bx_ashpuff', 'bx_splash'],
  sprites: ['pfx_pool', 'pfx_bog', 'pfx_cloud', 'pfx_ash', 'pfx_bubble', 'pfx_barrel', 'pfx_splash', 'pfx_tent', 'pfx_spray', 'pfx_fist'],
  pspr: {},

  projDraw: {
    b_bubble(g, p, t, H) {               // 毒泡：慢慢飛、會晃動變形
      const im = H.FXS.pfx_bubble, s = 30 + (p.id % 3) * 3, w = 1 + 0.08 * Math.sin(t * 9 + p.id);
      add(g); g.fillStyle = 'rgba(157,255,60,.22)'; g.beginPath(); g.arc(0, 0, s * 0.62, 0, H.TAU); g.fill(); norm(g);
      g.scale(w, 2 - w);
      if (im) g.drawImage(im, -s / 2, -s / 2, s, s);
      else { g.fillStyle = 'rgba(157,255,60,.8)'; g.beginPath(); g.arc(0, 0, s * 0.4, 0, H.TAU); g.fill(); }
      if (Math.random() < 0.1) H.fx.spark(p.x, p.y + 6, 1, '#9dff3c', 20, 0.5, 2.5, true, 50);
    },
    b_ash(g, p, t, H) {                  // 灰燼彈：一團旋轉的灰，帶綠色火星
      const im = H.FXS.pfx_ash, s = 30;
      g.rotate(t * 4 + p.id);
      if (im) g.drawImage(im, -s / 2, -s / 2, s, s);
      else { g.fillStyle = '#8a8a7a'; g.beginPath(); g.arc(0, 0, 10, 0, H.TAU); g.fill(); }
      if (Math.random() < 0.2) H.fx.spark(p.x, p.y, 1, Math.random() < 0.5 ? '#9dff3c' : '#b8b8a8', 30, 0.5, 2.5, true, -30);
    },
    b_spray(g, p, t, H) {                // 淨化噴霧：一團一團往外擴散的毒霧
      const im = H.FXS.pfx_cloud, s = 40 + (p.id % 4) * 6 + 4 * Math.sin(t * 8 + p.id);
      add(g); g.globalAlpha = 0.75;
      if (im) { g.rotate(p.id + t); g.drawImage(im, -s / 2, -s / 2, s, s); }
      else { g.fillStyle = 'rgba(157,255,60,.4)'; g.beginPath(); g.arc(0, 0, s * 0.4, 0, H.TAU); g.fill(); }
      g.globalAlpha = 1; norm(g);
    },
  },

  ground: {
    bx_tox(g, z, t, H) {                 // 毒地：預警時淡綠一圈慢慢長大，冒出後一灘冒泡的毒液，快消失時變淡
      const im = H.FXS.pfx_pool, a = Math.min(1, (1 - z.p) * 5), R = z.r;
      if (!z.on) { g.fillStyle = `rgba(120,230,40,${0.12 + 0.22 * z.dp})`; g.beginPath(); g.ellipse(z.x, z.y, R * z.dp, R * z.dp * 0.86, 0, 0, H.TAU); g.fill(); return; }
      const fl = 0.97 + 0.03 * Math.sin(t * 6 + z.id);
      if (im) H.disc(g, im, z.x, z.y, R * 1.12 * fl, z.id * 1.3, a * 0.82);
      else { g.fillStyle = `rgba(120,230,40,${0.4 * a})`; g.beginPath(); g.ellipse(z.x, z.y, R, R * 0.86, 0, 0, H.TAU); g.fill(); }
      if (Math.random() < 0.12 * a) { const q = Math.random() * H.TAU, d = Math.random() * R * 0.7; H.fx.spark(z.x + Math.cos(q) * d, z.y + Math.sin(q) * d * 0.86, 1, GREEN[(Math.random() * 3) | 0], 20, 0.7, 3, true, -40); }
    },
    bx_bog(g, z, t, H) {                 // 毒沼：一直存在的沼澤池，邊緣一圈淡淡的綠光
      const im = H.FXS.pfx_bog, R = z.r, a = z.on ? Math.min(1, (1 - z.p) * 8) : z.dp;
      if (im) H.disc(g, im, z.x, z.y, R * 1.18 * Math.min(1, 0.4 + a * 0.6), z.id, a);
      else { g.fillStyle = `rgba(60,90,30,${0.8 * a})`; g.beginPath(); g.ellipse(z.x, z.y, R, R * 0.86, 0, 0, H.TAU); g.fill(); }
      add(g); g.fillStyle = `rgba(157,255,60,${(0.06 + 0.04 * Math.sin(t * 1.8 + z.id)) * a})`; g.beginPath(); g.ellipse(z.x, z.y, R * 1.2, R * 1.02, 0, 0, H.TAU); g.fill(); norm(g);
      if (Math.random() < 0.1 * a) { const q = Math.random() * H.TAU, d = Math.random() * R * 0.7; H.fx.spark(z.x + Math.cos(q) * d, z.y + Math.sin(q) * d * 0.86, 1, '#c6ff6b', 15, 0.8, 3.5, true, -25); }
    },
    bx_barrel(g, z, t, H) { if (!z.on) telegraph(g, z, t, H, z.r); else flash(g, z, H, z.r); },
    bx_afist(g, z, t, H) { if (!z.on) telegraph(g, z, t, H, z.r); else flash(g, z, H, z.r); },
    bx_tent(g, z, t, H) {                // 觸手：預警圈底下有一灘冒泡的沼水
      const im = H.FXS.pfx_bog;
      if (im) H.disc(g, im, z.x, z.y, z.r * 0.8 * (z.on ? Math.min(1, (1 - z.p) * 4) : z.dp), z.id, 0.85);
      if (!z.on) telegraph(g, z, t, H, z.r); else if (z.p < 0.4) flash(g, z, H, z.r);
    },
    bx_ring(g, z, t, H) {                // 淨化環：預警時整圈發亮（缺口是暗的），發動時噴出一圈毒霧
      const c = RGB[1], R0 = z.r - z.w, R1 = z.r, gap = 0.42, a0 = z.a + gap, a1 = z.a + H.TAU - gap;
      const k = z.on ? 1 : z.dp, f = z.on ? Math.max(0, 1 - z.p * 2.5) : 1;
      g.save(); g.scale(1, 0.86); const cy = z.y / 0.86;
      g.fillStyle = `rgba(${c},${(0.12 + 0.3 * k) * f})`;
      g.beginPath(); g.arc(z.x, cy, R1, a0, a1); g.arc(z.x, cy, R0, a1, a0, true); g.closePath(); g.fill();
      g.strokeStyle = `rgba(${c},${(0.5 + 0.5 * Math.sin(t * 18)) * f})`; g.lineWidth = 4;
      g.beginPath(); g.arc(z.x, cy, R1, a0, a1); g.stroke(); g.beginPath(); g.arc(z.x, cy, R0, a0, a1); g.stroke();
      g.restore();
      if (z.on && z.p < 0.5 && H.FXS.pfx_cloud) { add(g); for (let i = 0; i < 14; i++) { const q = a0 + (a1 - a0) * (i + 0.5) / 14, rr = (R0 + R1) / 2; H.disc(g, H.FXS.pfx_cloud, z.x + Math.cos(q) * rr, z.y + Math.sin(q) * rr * 0.86, z.w * (0.8 + z.p), z.id + i, f * 0.7); } norm(g); }
    },
  },

  beam: {
    bx_spray(g, z, t, H) {               // 噴灑：預警是一道淡綠色的錐形，發動時噴出毒霧
      const im = H.FXS.pfx_spray, L = z.len, hw = z.w / 2;
      g.save(); g.translate(z.x, z.y); g.rotate(z.a);
      if (!z.on) {
        const k = z.dp; g.fillStyle = `rgba(120,230,40,${0.12 + 0.22 * k})`;
        g.beginPath(); g.moveTo(0, -hw * 0.25); g.lineTo(L * k, -hw); g.lineTo(L * k, hw); g.lineTo(0, hw * 0.25); g.fill();
      } else {
        const f = Math.min(1, (1 - z.p) * 6), fl = 0.92 + 0.08 * Math.sin(t * 40 + z.id);
        add(g); g.globalAlpha = f;
        if (im) g.drawImage(im, -8, -hw * 1.3 * fl, L + 16, hw * 2.6 * fl);
        else { g.fillStyle = 'rgba(157,255,60,.6)'; g.beginPath(); g.moveTo(0, -hw * 0.25); g.lineTo(L, -hw); g.lineTo(L, hw); g.lineTo(0, hw * 0.25); g.fill(); }
      }
      g.restore(); g.globalAlpha = 1; norm(g);
    },
  },

  over: {
    bx_smog(g, z, t, H) {                // 毒霧：一團慢慢翻滾、飄動的綠霧
      const im = H.FXS.pfx_cloud, a = Math.min(z.on ? 1 : z.dp, (1 - z.p) * 6), R = z.r;
      if (!im) return;
      add(g);
      H.disc(g, im, z.x, z.y - 10, R * 1.25, t * 0.15 + z.id, a * 0.5);
      H.disc(g, im, z.x + Math.sin(t * 0.7 + z.id) * R * 0.25, z.y - 20, R * 0.95, -t * 0.22 + z.id, a * 0.35);
      norm(g);
    },
    bx_ashpuff(g, z, t, H) {             // 灰燼雲：往外擴散變淡
      const im = H.FXS.pfx_ash, e = ease(z.p);
      if (im) H.disc(g, im, z.x, z.y - 10, z.r * (0.45 + 0.8 * e), z.id * 0.7, (1 - z.p) * 0.9);
    },
    bx_splash(g, z, t, H) {              // 毒液四濺：綠色的水花往外炸開
      const im = H.FXS.pfx_splash, e = ease(z.p), R = z.r * (0.2 + 0.9 * e);
      add(g);
      if (im) H.disc(g, im, z.x, z.y, R, z.id, (1 - z.p) * 1.1);
      g.strokeStyle = GREEN[0]; g.globalAlpha = (1 - z.p) * 0.8; g.lineWidth = 7 * (1 - z.p) + 2; g.beginPath(); g.ellipse(z.x, z.y, R * 1.05, R * 0.9, 0, 0, H.TAU); g.stroke();
      g.globalAlpha = 1; norm(g);
      if (z.p < 0.3 && Math.random() < 0.5) { const a = Math.random() * H.TAU; H.fx.spark(z.x + Math.cos(a) * R, z.y + Math.sin(a) * R * 0.86, 2, GREEN[1], 120, 0.5, 3); }
    },
    bx_barrel(g, z, t, H) {              // 毒桶：從上面翻滾著掉下來
      const im = H.FXS.pfx_barrel; if (!im || z.on) return;
      const k = z.dp, h = (1 - k) * (1 - k) * 420, w = 46;
      g.save(); g.translate(z.x, z.y - h); g.rotate(t * 7 + z.id); g.globalAlpha = Math.min(1, k * 3); g.drawImage(im, -w / 2, -w / 2 * im.height / im.width, w, w * im.height / im.width); g.restore(); g.globalAlpha = 1;
      if (Math.random() < 0.3) H.fx.spark(z.x, z.y - h, 1, '#9dff3c', 40, 0.4, 2.5);
    },
    bx_tent(g, z, t, H) {                // 觸手：發動時從地裡竄出拍下，停一下再縮回去
      const im = H.FXS.pfx_tent; if (!im || !z.on) return;
      const k = z.p < 0.15 ? z.p / 0.15 : z.p > 0.7 ? Math.max(0, (1 - z.p) / 0.3) : 1, w = z.r * 1.5;
      stand(g, im, z.x, z.y + z.r * 0.2, w, Math.min(1, k * 1.5), 1, Math.max(0.05, k));
    },
    bx_afist(g, z, t, H) {               // 灰燼巨拳：從天上砸下來，落地後慢慢散成灰
      const im = H.FXS.pfx_fist; if (!im) return;
      const w = z.r * 1.4;
      if (!z.on) { const k = z.dp, h = (1 - k) * (1 - k) * 600; stand(g, im, z.x, z.y + z.r * 0.3 - h, w, Math.min(1, k * 2)); }
      else stand(g, im, z.x, z.y + z.r * 0.3, w, Math.min(1, (1 - z.p) * 2.5));
    },
  },
};
