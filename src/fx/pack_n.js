// 首領與精英的招式特效 — 第 N 組（正式版區域八：電網中樞）。種類會自動登錄（見 src/fx/index.js）。
// 顏色：電紫＋亮黃，點綴藍白火花。aux 2 = pack_e 的黃（預警圈顏色）、aux 5 = 紫。
import { telegraph, flash } from './pack_e.js';
const ease = (k) => 1 - (1 - k) * (1 - k);
const add = (g) => { g.globalCompositeOperation = 'lighter'; };
const norm = (g) => { g.globalCompositeOperation = 'source-over'; };
const PUR = '170,110,255', YEL = '255,226,70', WH = '215,235,255';
const spark = (H, x, y, n, v) => H.fx.spark(x, y, n, Math.random() < 0.5 ? '#ffe14d' : Math.random() < 0.5 ? '#b48cff' : '#dff0ff', v || 120, 0.4, 2.5);
// 一張圖置中畫（寬 w）
function img(g, im, x, y, w, a, alpha) {
  if (!im || alpha <= 0) return;
  const h = w * im.height / im.width;
  g.save(); g.translate(x, y); if (a) g.rotate(a); g.globalAlpha = Math.min(1, alpha); g.drawImage(im, -w / 2, -h / 2, w, h); g.restore(); g.globalAlpha = 1;
}
// 鋸齒狀的閃電折線（每次畫都會抖動）
function zig(g, x1, y1, x2, y2, amp, seg) {
  const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L, n = Math.max(2, Math.round(L / (seg || 28)));
  g.beginPath(); g.moveTo(x1, y1);
  for (let i = 1; i < n; i++) { const k = i / n, o = (Math.random() - 0.5) * 2 * amp; g.lineTo(x1 + dx * k + nx * o, y1 + dy * k + ny * o); }
  g.lineTo(x2, y2);
}
// 一道電（外光暈＋白芯）
function bolt(g, x1, y1, x2, y2, amp, f, w, col) {
  add(g);
  zig(g, x1, y1, x2, y2, amp);
  g.lineCap = 'round'; g.lineJoin = 'round';
  g.strokeStyle = `rgba(${col || PUR},${0.45 * f})`; g.lineWidth = (w || 3) * 3.5; g.stroke();
  g.strokeStyle = `rgba(${YEL},${0.8 * f})`; g.lineWidth = (w || 3) * 1.4; g.stroke();
  g.strokeStyle = `rgba(255,255,255,${0.9 * f})`; g.lineWidth = Math.max(1, (w || 3) * 0.5); g.stroke();
  norm(g);
}
function sector(g, x, y, r, a, h) { g.beginPath(); g.moveTo(x, y); g.ellipse(x, y, r, r * 0.86, 0, a - h, a + h); g.closePath(); }
function annulus(g, x, y, r0, r1, a, h) { g.beginPath(); g.ellipse(x, y, r1, r1 * 0.86, 0, a - h, a + h); g.ellipse(x, y, r0, r0 * 0.86, 0, a + h, a - h, true); g.closePath(); }
function strip(g, z, fn) { g.save(); g.translate(z.x, z.y); g.rotate(z.a); fn(z.len, z.w / 2); g.restore(); }
// 直線類招式的共用畫法：預警時一條閃爍的虛線框；通電時一道（或幾道）鋸齒電
function lineWarn(g, z, t, col) {
  strip(g, z, (L, hw) => {
    const k = z.dp;
    g.fillStyle = `rgba(${col},${0.05 + 0.14 * k})`; g.fillRect(0, -hw, L, hw * 2);
    g.strokeStyle = `rgba(${col},${0.45 + 0.45 * Math.sin(t * (12 + 20 * k))})`; g.lineWidth = 2; g.setLineDash([12, 8]); g.strokeRect(0, -hw, L, hw * 2); g.setLineDash([]);
    g.fillStyle = `rgba(${col},${0.25 * k})`; g.fillRect(0, -2, L * k, 4);
  });
}
function lineOn(g, z, f, n, amp, w) {
  const ca = Math.cos(z.a), sa = Math.sin(z.a), x2 = z.x + ca * z.len, y2 = z.y + sa * z.len;
  add(g); strip(g, z, (L, hw) => { g.fillStyle = `rgba(${PUR},${0.16 * f})`; g.fillRect(0, -hw, L, hw * 2); }); norm(g);
  for (let i = 0; i < n; i++) bolt(g, z.x, z.y, x2, y2, amp, f, w);
}

export default {
  proj: ['b8_spark', 'b8_packet'],
  zone: ['bx8_disc', 'bx8_arc', 'bx8_whip', 'bx8_wire', 'bx8_grid', 'bx8_laser', 'bx8_ring', 'bx8_heat', 'bx8_floor', 'bx8_tile', 'bx8_bolt', 'bx8_cast',
    'bx8_shield', 'bx8_glare', 'bx8_spark', 'bx8_flash', 'bx8_bulbwarn', 'bx8_slam', 'bx8_flicker', 'bx8_safe', 'bx8_over', 'bx8_post'],
  sprites: ['pfx_packet', 'pfx_eltile', 'pfx_coil', 'pfx_zap', 'pfx_eshield', 'pfx_flash'],
  pspr: {},

  projDraw: {
    b8_spark(g, p, t, H) {               // 電球：一顆劈啪作響的黃色電光
      add(g);
      g.fillStyle = `rgba(${PUR},.35)`; g.beginPath(); g.arc(0, 0, 16, 0, H.TAU); g.fill();
      g.fillStyle = `rgba(${YEL},.9)`; g.beginPath(); g.arc(0, 0, 7, 0, H.TAU); g.fill();
      g.fillStyle = '#fff'; g.beginPath(); g.arc(0, 0, 3.5, 0, H.TAU); g.fill();
      g.strokeStyle = `rgba(${YEL},.85)`; g.lineWidth = 1.5;
      for (let i = 0; i < 3; i++) { const a = Math.random() * H.TAU; zig(g, 0, 0, Math.cos(a) * 17, Math.sin(a) * 17, 4, 6); g.stroke(); }
      norm(g);
    },
    b8_packet(g, p, t, H) {              // 資料封包：旋轉的紫色資料方塊
      const im = H.FXS.pfx_packet;
      add(g); g.fillStyle = `rgba(${PUR},.3)`; g.beginPath(); g.arc(0, 0, 17, 0, H.TAU); g.fill(); norm(g);
      g.rotate(t * 3 + p.id);
      if (im) g.drawImage(im, -14, -14, 28, 28); else { g.fillStyle = '#9a6cff'; g.strokeStyle = '#ffe14d'; g.lineWidth = 2; g.fillRect(-9, -9, 18, 18); g.strokeRect(-9, -9, 18, 18); }
    },
  },

  ground: {
    bx8_ring(g, z, t, H) {               // 電環：往外擴的電圈（可能有缺口）
      const f = Math.min(1, (1 - z.p) * 4), gap = z.w ? 0.42 : 0, a0 = z.a + gap, a1 = z.a + H.TAU - gap;
      g.save(); g.scale(1, 0.86); const cy = z.y / 0.86; add(g);
      g.strokeStyle = `rgba(${PUR},${0.35 * f})`; g.lineWidth = 36; g.beginPath(); g.arc(z.x, cy, z.r, a0, a1); g.stroke();
      g.strokeStyle = `rgba(${YEL},${0.85 * f})`; g.lineWidth = 4; g.beginPath();
      const n = Math.max(24, Math.round(z.r / 9));
      for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n, rr = z.r + (Math.random() - 0.5) * 14; i ? g.lineTo(z.x + Math.cos(a) * rr, cy + Math.sin(a) * rr) : g.moveTo(z.x + Math.cos(a) * rr, cy + Math.sin(a) * rr); }
      g.stroke(); g.strokeStyle = `rgba(255,255,255,${0.7 * f})`; g.lineWidth = 1.5; g.stroke();
      norm(g); g.restore();
      if (Math.random() < 0.6) { const a = a0 + Math.random() * (a1 - a0); spark(H, z.x + Math.cos(a) * z.r, z.y + Math.sin(a) * z.r * 0.86, 1); }
    },
    bx8_heat(g, z, t, H) {               // 熱風：前方扇形，預警時框線，發動時一片橘紅的熱浪
      const h = (z.w || 90) / 200, r = z.r;
      if (!z.on) {
        const k = z.dp;
        g.fillStyle = `rgba(255,140,60,${0.06 + 0.14 * k})`; sector(g, z.x, z.y, r, z.a, h); g.fill();
        g.strokeStyle = `rgba(255,160,60,${0.5 + 0.4 * Math.sin(t * (12 + k * 20))})`; g.lineWidth = 2 + 2 * k; sector(g, z.x, z.y, r, z.a, h); g.stroke();
        return;
      }
      const f = Math.max(0, 1 - z.p * 1.3), e = ease(Math.min(1, z.p * 3));
      add(g);
      for (let i = 0; i < 3; i++) { g.fillStyle = `rgba(255,${150 + i * 30},${60 + i * 40},${0.22 * f})`; sector(g, z.x, z.y, r * e * (1 - i * 0.2), z.a, h * (1 - i * 0.15)); g.fill(); }
      norm(g);
      if (Math.random() < 0.5) { const a = z.a + (Math.random() - 0.5) * h * 2, d = Math.random() * r; H.fx.spark(z.x + Math.cos(a) * d, z.y + Math.sin(a) * d * 0.86, 1, '#ffb070', 100, 0.4, 3); }
    },
    bx8_floor(g, z, t, H) {              // 地板分區：預警時一塊扇環閃黃框，通電時整塊爬滿電
      const h = (z.w || 78) / 200, r0 = z.aux || 80, r1 = z.r;
      if (!z.on) {
        const k = z.dp;
        g.fillStyle = `rgba(${YEL},${0.05 + 0.16 * k})`; annulus(g, z.x, z.y, r0, r1, z.a, h); g.fill();
        g.strokeStyle = `rgba(${YEL},${0.4 + 0.5 * Math.sin(t * (10 + k * 22))})`; g.lineWidth = 3; g.setLineDash([16, 10]); annulus(g, z.x, z.y, r0, r1, z.a, h); g.stroke(); g.setLineDash([]);
        return;
      }
      const f = Math.min(1, (1 - z.p) * 6);
      add(g); g.fillStyle = `rgba(${PUR},${0.28 * f})`; annulus(g, z.x, z.y, r0, r1, z.a, h); g.fill(); norm(g);
      for (let i = 0; i < 3; i++) {
        const a1 = z.a + (Math.random() - 0.5) * h * 1.8, a2 = z.a + (Math.random() - 0.5) * h * 1.8, d1 = r0 + Math.random() * (r1 - r0), d2 = r0 + Math.random() * (r1 - r0);
        bolt(g, z.x + Math.cos(a1) * d1, z.y + Math.sin(a1) * d1 * 0.86, z.x + Math.cos(a2) * d2, z.y + Math.sin(a2) * d2 * 0.86, 16, f * 0.8, 2);
      }
    },
    bx8_tile(g, z, t, H) {               // 通電地磚：方形；預警時閃黃框，通電時整塊亮紫、表面劈啪
      const h = z.r, im = H.FXS.pfx_eltile;
      if (!z.on) {
        const k = z.dp;
        g.fillStyle = `rgba(${YEL},${0.05 + 0.15 * k})`; g.fillRect(z.x - h, z.y - h, h * 2, h * 2);
        g.strokeStyle = `rgba(${YEL},${0.4 + 0.5 * Math.sin(t * (10 + k * 22))})`; g.lineWidth = 3; g.setLineDash([12, 8]); g.strokeRect(z.x - h, z.y - h, h * 2, h * 2); g.setLineDash([]);
        return;
      }
      const f = Math.min(1, (1 - z.p) * 8);
      if (im) { add(g); g.globalAlpha = f * (0.75 + 0.25 * Math.random()); g.drawImage(im, z.x - h, z.y - h, h * 2, h * 2); g.globalAlpha = 1; norm(g); }
      else { add(g); g.fillStyle = `rgba(${PUR},${0.35 * f})`; g.fillRect(z.x - h, z.y - h, h * 2, h * 2); norm(g); }
      if (Math.random() < 0.5) bolt(g, z.x - h + Math.random() * h * 2, z.y - h + Math.random() * h * 2, z.x - h + Math.random() * h * 2, z.y - h + Math.random() * h * 2, 10, f * 0.8, 2);
    },
    bx8_bolt(g, z, t, H) { if (!z.on) telegraph(g, z, t, H, z.r); else if (z.p > 0.5) flash(g, z, H, z.r); },
    bx8_slam(g, z, t, H) {               // 捶地／落地／電池爆炸：預警圈，發動時一圈電光
      if (!z.on) { telegraph(g, z, t, H, z.r); return; }
      const f = Math.min(1, (1 - z.p) * 4);
      if (f <= 0) return;
      flash(g, z, H, z.r);
      for (let i = 0; i < 5; i++) { const a = Math.random() * H.TAU; bolt(g, z.x, z.y, z.x + Math.cos(a) * z.r * 1.1, z.y + Math.sin(a) * z.r * 0.95, 12, f, 2.5); }
    },
    bx8_cast(g, z, t, H) {               // 施法／充電：往外擴的紫色電圈
      const e = ease(z.p), R = z.r * e, f = 1 - z.p;
      add(g); g.strokeStyle = `rgba(${YEL},${0.8 * f})`; g.lineWidth = 4; g.beginPath(); g.ellipse(z.x, z.y, R, R * 0.86, 0, 0, H.TAU); g.stroke();
      g.fillStyle = `rgba(${PUR},${0.1 * f})`; g.fill(); norm(g);
    },
    bx8_safe(g, z, t, H) {               // 過載時的安全區：藍白的圈，中間一個盾牌記號
      const f = Math.min(1, z.p * 15, (1 - z.p) * 12), pulse = 0.5 + 0.5 * Math.sin(t * 8);
      g.fillStyle = `rgba(120,230,255,${0.16 * f})`; g.beginPath(); g.ellipse(z.x, z.y, z.r, z.r * 0.86, 0, 0, H.TAU); g.fill();
      g.strokeStyle = `rgba(160,240,255,${(0.6 + 0.4 * pulse) * f})`; g.lineWidth = 4; g.stroke();
      g.globalAlpha = f * 0.85; g.fillStyle = '#c8f4ff'; g.font = 'bold 34px sans-serif'; g.textAlign = 'center'; g.fillText('安全', z.x, z.y + 12); g.globalAlpha = 1;
    },
    bx8_over(g, z, t, H) {               // 過載倒數：整片地面一圈圈的黃色警示
      if (!z.on) {
        const k = z.dp; add(g);
        for (let i = 0; i < 4; i++) { const R = (z.r * ((t * 0.5 + i / 4) % 1)); g.strokeStyle = `rgba(${YEL},${(0.1 + 0.25 * k) * (1 - R / z.r)})`; g.lineWidth = 10; g.beginPath(); g.ellipse(z.x, z.y, R, R * 0.86, 0, 0, H.TAU); g.stroke(); }
        norm(g);
      }
    },
  },

  beam: {
    bx8_arc(g, z, t, H) {                // 電弧：預警虛線框，通電時兩條抖動的電
      if (!z.on) { lineWarn(g, z, t, YEL); return; }
      const f = Math.min(1, (1 - z.p) * 6 + 0.3);
      lineOn(g, z, f, 2, Math.min(22, z.w * 0.5), 2.5);
      if (Math.random() < 0.3) { const k = Math.random() * z.len; spark(H, z.x + Math.cos(z.a) * k, z.y + Math.sin(z.a) * k, 1); }
    },
    bx8_whip(g, z, t, H) {               // 電線鞭：一條粗的電纜甩出去（尾端有火花）
      if (!z.on) { lineWarn(g, z, t, YEL); return; }
      const f = Math.min(1, (1 - z.p) * 5);
      strip(g, z, (L, hw) => {
        const e = 1, Le = L;
        g.strokeStyle = 'rgba(30,24,40,.9)'; g.lineWidth = 12; g.lineCap = 'round'; g.beginPath(); g.moveTo(0, 0);
        for (let i = 1; i <= 12; i++) g.lineTo(Le * i / 12, Math.sin(i * 1.3 + t * 20) * hw * 0.3 * (1 - e)); g.stroke();
      });
      lineOn(g, z, f, 2, 14, 3);
      spark(H, z.x + Math.cos(z.a) * z.len, z.y + Math.sin(z.a) * z.len, 2, 180);
    },
    bx8_wire(g, z, t, H) {               // 高壓電網：細電線，預警時灰線閃黃，通電時整條爬電
      if (!z.on) {
        strip(g, z, (L) => { const k = z.dp; g.strokeStyle = `rgba(40,34,52,${0.5 + 0.3 * k})`; g.lineWidth = 4; g.beginPath(); g.moveTo(0, 0); g.lineTo(L, 0); g.stroke(); g.strokeStyle = `rgba(${YEL},${(0.3 + 0.5 * Math.sin(t * (10 + 22 * k))) * k})`; g.lineWidth = 2; g.stroke(); });
        return;
      }
      const f = Math.min(1, (1 - z.p) * 6 + 0.3);
      strip(g, z, (L) => { g.strokeStyle = 'rgba(40,34,52,.8)'; g.lineWidth = 4; g.beginPath(); g.moveTo(0, 0); g.lineTo(L, 0); g.stroke(); });
      lineOn(g, z, f, 1, 9, 2.2);
    },
    bx8_grid(g, z, t, H) {               // 雷射格線：預警細紅紫線，發動時一道很亮的紫白雷射
      if (!z.on) { strip(g, z, (L, hw) => { const k = z.dp; g.fillStyle = `rgba(${PUR},${0.05 + 0.12 * k})`; g.fillRect(0, -hw * k, L, hw * 2 * k); g.strokeStyle = `rgba(${PUR},${0.4 + 0.5 * Math.sin(t * (12 + 20 * k))})`; g.lineWidth = 2; g.beginPath(); g.moveTo(0, 0); g.lineTo(L, 0); g.stroke(); }); return; }
      const f = Math.min(1, (1 - z.p) * 4);
      add(g); strip(g, z, (L, hw) => {
        g.fillStyle = `rgba(${PUR},${0.4 * f})`; g.fillRect(0, -hw, L, hw * 2);
        g.fillStyle = `rgba(${WH},${0.8 * f})`; g.fillRect(0, -hw * 0.3, L, hw * 0.6);
      }); norm(g);
    },
    bx8_laser(g, z, t, H) {              // 掃射雷射：預警時一條細線指向起點，發動時一道粗雷射（跟著施放者轉）
      if (!z.on) { strip(g, z, (L) => { const k = z.dp; g.strokeStyle = `rgba(${PUR},${0.35 + 0.5 * Math.sin(t * (14 + 20 * k))})`; g.lineWidth = 2 + 3 * k; g.setLineDash([10, 8]); g.beginPath(); g.moveTo(0, 0); g.lineTo(L, 0); g.stroke(); g.setLineDash([]); }); return; }
      const f = Math.min(1, (1 - z.p) * 8);
      add(g); strip(g, z, (L, hw) => {
        const gr = g.createLinearGradient(0, -hw, 0, hw); gr.addColorStop(0, `rgba(${PUR},0)`); gr.addColorStop(0.5, `rgba(${PUR},${0.7 * f})`); gr.addColorStop(1, `rgba(${PUR},0)`);
        g.fillStyle = gr; g.fillRect(0, -hw, L, hw * 2);
        g.fillStyle = `rgba(255,240,255,${0.9 * f})`; g.fillRect(0, -4, L, 8);
        g.fillStyle = `rgba(${YEL},${0.9 * f})`; g.beginPath(); g.arc(L, 0, 12 + Math.random() * 6, 0, H.TAU); g.fill();
      }); norm(g);
      if (Math.random() < 0.7) spark(H, z.x + Math.cos(z.a) * z.len, z.y + Math.sin(z.a) * z.len, 2, 160);
    },
  },

  over: {
    bx8_disc(g, z, t, H) {               // 感電疊滿放電：從玩家身上往外炸開一圈電
      const f = 1 - z.p, e = ease(z.p), im = H.FXS.pfx_zap;
      if (im) { add(g); img(g, im, z.x, z.y - 20, z.r * 2.2 * (0.6 + 0.4 * e), z.id, f); norm(g); }
      for (let i = 0; i < 6; i++) { const a = i * H.TAU / 6 + z.id; bolt(g, z.x, z.y - 20, z.x + Math.cos(a) * z.r * e, z.y - 20 + Math.sin(a) * z.r * 0.86 * e, 10, f, 2.5); }
    },
    bx8_shield(g, z, t, H) {             // 電盾：罩住怪的一顆電力泡泡
      const f = Math.min(1, z.p * 20, (1 - z.p) * 8), im = H.FXS.pfx_eshield;
      add(g);
      if (im) img(g, im, z.x, z.y - z.r * 0.5, z.r * 2.1, t * 0.6 + z.id, f * (0.6 + 0.2 * Math.sin(t * 7)));
      else { g.strokeStyle = `rgba(${PUR},${0.7 * f})`; g.lineWidth = 3; g.beginPath(); g.ellipse(z.x, z.y - z.r * 0.5, z.r, z.r, 0, 0, H.TAU); g.stroke(); }
      norm(g);
      if (Math.random() < 0.08) { const a = Math.random() * H.TAU; bolt(g, z.x + Math.cos(a) * z.r, z.y - z.r * 0.5 + Math.sin(a) * z.r, z.x + Math.cos(a + 0.6) * z.r, z.y - z.r * 0.5 + Math.sin(a + 0.6) * z.r, 6, f, 1.5); }
    },
    bx8_glare(g, z, t, H) {              // 眩光：被燈泡頭閃到的人周圍一大片白光
      const f = Math.min(1, z.p * 20, (1 - z.p) * 3);
      const gr = g.createRadialGradient(z.x, z.y - 30, 10, z.x, z.y - 30, z.r);
      gr.addColorStop(0, `rgba(255,255,240,${0.78 * f})`); gr.addColorStop(0.45, `rgba(255,250,220,${0.55 * f})`); gr.addColorStop(1, 'rgba(255,240,200,0)');
      g.fillStyle = gr; g.fillRect(z.x - z.r, z.y - 30 - z.r, z.r * 2, z.r * 2);
    },
    bx8_spark(g, z, t, H) {              // 小電火花（短路鬼閃現、分身消失）
      const f = 1 - z.p, e = ease(z.p);
      for (let i = 0; i < 4; i++) { const a = Math.random() * H.TAU; bolt(g, z.x, z.y - 20, z.x + Math.cos(a) * z.r * (0.5 + e), z.y - 20 + Math.sin(a) * z.r * (0.5 + e), 6, f, 1.8); }
      if (Math.random() < 0.5) spark(H, z.x, z.y - 20, 2);
    },
    bx8_flash(g, z, t, H) {              // 燈泡頭的閃光爆炸
      const f = 1 - z.p, im = H.FXS.pfx_flash;
      add(g);
      if (im) img(g, im, z.x, z.y - 20, z.r * 2.6 * (0.7 + 0.5 * ease(z.p)), 0, f);
      else { g.fillStyle = `rgba(255,255,230,${0.8 * f})`; g.beginPath(); g.arc(z.x, z.y - 20, z.r, 0, H.TAU); g.fill(); }
      norm(g);
    },
    bx8_bulbwarn(g, z, t, H) {           // 燈泡頭要爆了：一閃一閃越來越快
      const k = z.dp, on = Math.sin(t * (14 + 40 * k)) > 0;
      g.strokeStyle = `rgba(${YEL},${0.3 + 0.5 * k})`; g.lineWidth = 2; g.setLineDash([10, 8]); g.beginPath(); g.ellipse(z.x, z.y, z.r, z.r * 0.86, 0, 0, H.TAU); g.stroke(); g.setLineDash([]);
      if (on) { add(g); const gr = g.createRadialGradient(z.x, z.y - 30, 2, z.x, z.y - 30, 60); gr.addColorStop(0, `rgba(255,255,220,${0.9 * k})`); gr.addColorStop(1, 'rgba(255,230,120,0)'); g.fillStyle = gr; g.fillRect(z.x - 60, z.y - 90, 120, 120); norm(g); }
    },
    bx8_bolt(g, z, t, H) {               // 落雷：從天上劈下來一道雷
      if (!z.on) return;
      const f = Math.min(1, (1 - z.p) * 3);
      if (f <= 0) return;
      bolt(g, z.x + (Math.random() - 0.5) * 60, z.y - 640, z.x, z.y, 34, f, 4.5);
      bolt(g, z.x + (Math.random() - 0.5) * 80, z.y - 600, z.x + (Math.random() - 0.5) * 30, z.y, 26, f * 0.6, 2.5);
      const im = H.FXS.pfx_zap; if (im) { add(g); img(g, im, z.x, z.y, z.r * 2.2, z.id, f); norm(g); }
    },
    bx8_flicker(g, z, t, H) {            // 過載：整個房間一閃一閃（畫在畫面上的大片紫白光，閃爍不規則）
      const n = Math.sin(t * 23) + Math.sin(t * 7.3) + Math.sin(t * 2.1);
      if (n < 0.9) return;
      const f = Math.min(0.35, (n - 0.9) * 0.25);
      add(g); g.fillStyle = `rgba(200,180,255,${f})`; g.fillRect(z.x - z.r, z.y - z.r, z.r * 2, z.r * 2); norm(g);
    },
    bx8_over(g, z, t, H) {               // 過載放電的瞬間：全場閃白、幾道大雷
      if (!z.on) return;
      const f = Math.min(1, (1 - z.p) * 5);
      if (f <= 0) return;
      add(g); g.fillStyle = `rgba(230,220,255,${0.45 * f})`; g.fillRect(z.x - z.r, z.y - z.r, z.r * 2, z.r * 2); norm(g);
      for (let i = 0; i < 8; i++) { const a = Math.random() * H.TAU, d = 200 + Math.random() * 600; bolt(g, z.x, z.y - 40, z.x + Math.cos(a) * d, z.y + Math.sin(a) * d * 0.86, 40, f, 4); }
    },
    bx8_post(g, z, t, H) {               // 地圖機關：特斯拉線圈柱（變電場、反應爐）
      const im = H.FXS.pfx_coil;
      g.fillStyle = 'rgba(0,0,0,.3)'; g.beginPath(); g.ellipse(z.x, z.y + 4, 26, 10, 0, 0, H.TAU); g.fill();
      if (im) { const w = 74, h = w * im.height / im.width; g.drawImage(im, z.x - w / 2, z.y - h + 10, w, h); }
      else { g.fillStyle = '#5a5470'; g.fillRect(z.x - 10, z.y - 80, 20, 80); g.fillStyle = '#b48cff'; g.beginPath(); g.arc(z.x, z.y - 86, 14, 0, H.TAU); g.fill(); }
      if (z.aux & 8) { add(g); const gr = g.createRadialGradient(z.x, z.y - 90, 2, z.x, z.y - 90, 50); gr.addColorStop(0, `rgba(${YEL},${0.6 + 0.3 * Math.random()})`); gr.addColorStop(1, `rgba(${PUR},0)`); g.fillStyle = gr; g.fillRect(z.x - 50, z.y - 140, 100, 100); norm(g); }
      else if (Math.random() < 0.04) spark(H, z.x, z.y - 90, 1, 60);
    },
  },
};
