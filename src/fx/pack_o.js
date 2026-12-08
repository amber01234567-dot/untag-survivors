// 首領與精英的招式特效 — 第 O 組（正式版區域九：數據之海）。種類會自動登錄（見 src/fx/index.js）。
// 顏色：深海藍＋青綠像素光；屬性相關的效果用該屬性的顏色。
import { telegraph, flash } from './pack_e.js';
const ease = (k) => 1 - (1 - k) * (1 - k);
const add = (g) => { g.globalCompositeOperation = 'lighter'; };
const norm = (g) => { g.globalCompositeOperation = 'source-over'; };
const CY = '61,242,210', AQ = '90,200,255', WH = '225,250,255';
// 場景碎片 / 屬性的顏色：1 冰 2 火 3 毒 4 金 5 風 6 土 7 雷 8 輸送帶
const ELC = ['61,242,210', '127,216,255', '255,122,60', '156,224,74', '255,210,60', '95,224,176', '199,154,90', '197,139,255', '255,160,64'];
const pix = (H, x, y, n, c) => H.fx.spark(x, y, n, c || (Math.random() < 0.5 ? '#3df2d2' : '#9ff8ff'), 110, 0.45, 3);
function img(g, im, x, y, w, a, alpha) {
  if (!im || alpha <= 0) return;
  const h = w * im.height / im.width;
  g.save(); g.translate(x, y); if (a) g.rotate(a); g.globalAlpha = Math.min(1, alpha); g.drawImage(im, -w / 2, -h / 2, w, h); g.restore(); g.globalAlpha = 1;
}
function strip(g, z, fn) { g.save(); g.translate(z.x, z.y); g.rotate(z.a); fn(z.len, z.w / 2); g.restore(); }
// 一格一格的像素方塊（固定亂數，不會每幀亂跳）
function pixels(g, x, y, w, h, n, seed, col, alpha, sz) {
  let s = seed * 9301 + 49297;
  const rnd = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
  g.fillStyle = `rgba(${col},${alpha})`;
  for (let i = 0; i < n; i++) { const q = sz * (0.5 + rnd()); g.fillRect(x + rnd() * w - q / 2, y + rnd() * h - q / 2, q, q); }
}
// 方框預警（刪除區、壓縮方塊）
function boxWarn(g, z, t, h, col) {
  const k = z.dp;
  g.fillStyle = `rgba(${col},${0.05 + 0.16 * k})`; g.fillRect(z.x - h, z.y - h, h * 2, h * 2);
  g.strokeStyle = `rgba(${col},${0.45 + 0.45 * Math.sin(t * (10 + 22 * k))})`; g.lineWidth = 3; g.setLineDash([10, 7]); g.strokeRect(z.x - h, z.y - h, h * 2, h * 2); g.setLineDash([]);
}
function ellRing(g, x, y, r, a0, a1) { g.beginPath(); g.ellipse(x, y, r, r * 0.86, 0, a0, a1); }

export default {
  proj: ['b9_bit', 'b9_echo'],
  zone: ['bx9_tide', 'bx9_frag', 'bx9_del', 'bx9_jzap', 'bx9_click', 'bx9_pop', 'bx9_blink', 'bx9_shield', 'bx9_eat', 'bx9_glyph', 'bx9_restore', 'bx9_cube',
    'bx9_fw', 'bx9_splash', 'bx9_ring', 'bx9_block', 'bx9_slash', 'bx9_echo', 'bx9_mline', 'bx9_mirror', 'bx9_recomp'],
  sprites: ['pfx_fin', 'pfx_wave9', 'pfx_block', 'pfx_popup', 'pfx_cursor', 'pfx_target', 'pfx_void', 'pfx_glyph', 'pfx_bubble9', 'pfx_mirror', 'pfx_shield9', 'pfx_tide'],
  pspr: {},

  projDraw: {
    b9_bit(g, p, t, H) {                 // 像素塊：一顆發青光的小方塊
      add(g); g.fillStyle = `rgba(${CY},.3)`; g.beginPath(); g.arc(0, 0, 15, 0, H.TAU); g.fill(); norm(g);
      g.rotate(t * 4 + p.id);
      const im = H.FXS.pfx_block;
      if (im) g.drawImage(im, -12, -12, 24, 24); else { g.fillStyle = '#3df2d2'; g.strokeStyle = '#0a2440'; g.lineWidth = 2; g.fillRect(-8, -8, 16, 16); g.strokeRect(-8, -8, 16, 16); g.fillStyle = '#fff'; g.fillRect(-8, -8, 6, 6); }
    },
    b9_echo(g, p, t, H) {                // 回聲的鏡片：一片銀色的碎鏡，拖著殘影
      g.rotate(p.a || 0);
      add(g); g.fillStyle = `rgba(${AQ},.25)`; g.beginPath(); g.ellipse(-10, 0, 22, 8, 0, 0, H.TAU); g.fill(); norm(g);
      g.fillStyle = '#e8f6ff'; g.strokeStyle = '#3a6a8a'; g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(12, 0); g.lineTo(-4, -7); g.lineTo(-9, 0); g.lineTo(-4, 7); g.closePath(); g.fill(); g.stroke();
      g.fillStyle = 'rgba(120,220,255,.8)'; g.beginPath(); g.moveTo(8, 0); g.lineTo(-2, -3); g.lineTo(-2, 3); g.closePath(); g.fill();
    },
  },

  ground: {
    bx9_frag(g, z, t, H) {               // 場景碎片：一塊方形的別區地面漂在海上，邊緣是故障的像素
      const c = ELC[z.aux] || CY, h = z.r;
      g.fillStyle = `rgba(${c},.10)`; g.fillRect(z.x - h, z.y - h * 0.8, h * 2, h * 1.6);
      g.strokeStyle = `rgba(${c},${0.55 + 0.2 * Math.sin(t * 2 + z.id)})`; g.lineWidth = 3; g.strokeRect(z.x - h, z.y - h * 0.8, h * 2, h * 1.6);
      const o = Math.floor(t * 3) % 4;
      pixels(g, z.x - h - 8, z.y - h * 0.8 - 8, h * 2 + 16, 14, 10, z.id + o, c, 0.6, 7);
      pixels(g, z.x - h - 8, z.y + h * 0.8 - 6, h * 2 + 16, 14, 10, z.id * 3 + o, c, 0.6, 7);
    },
    bx9_del(g, z, t, H) {                // 刪除區：預警時方框裡的像素一格一格閃掉；接著變成黑洞
      const h = z.r;
      if (!z.on) {
        boxWarn(g, z, t, h, '255,70,90');
        const k = z.dp, n = Math.floor(k * 40);
        pixels(g, z.x - h, z.y - h, h * 2, h * 2, n, z.id * 7 + Math.floor(t * 8) % 3, '5,10,20', 0.9, 16);
        return;
      }
      const f = Math.min(1, z.p * 30, (1 - z.p) * 8), im = H.FXS.pfx_void;
      if (im) { g.globalAlpha = f; g.drawImage(im, z.x - h * 1.08, z.y - h * 1.08, h * 2.16, h * 2.16); g.globalAlpha = 1; }
      else { g.fillStyle = `rgba(2,4,10,${0.95 * f})`; g.fillRect(z.x - h, z.y - h, h * 2, h * 2); }
      g.strokeStyle = `rgba(${CY},${0.7 * f})`; g.lineWidth = 2; g.strokeRect(z.x - h, z.y - h, h * 2, h * 2);
      if (Math.random() < 0.3) pix(H, z.x + (Math.random() - 0.5) * h * 2, z.y + (Math.random() - 0.5) * h * 2, 1);
    },
    bx9_jzap(g, z, t, H) {               // 水母放電（緩速）／404 冒出來的亂碼圈
      if (!z.on) { const k = z.dp; g.strokeStyle = `rgba(${CY},${0.4 + 0.5 * Math.sin(t * (12 + 20 * k))})`; g.lineWidth = 2 + 3 * k; g.setLineDash([8, 6]); ellRing(g, z.x, z.y, z.r, 0, H.TAU); g.stroke(); g.setLineDash([]); g.fillStyle = `rgba(${CY},${0.05 + 0.15 * k})`; g.fill(); return; }
      const f = Math.max(0, 1 - z.p * 2.5), e = ease(Math.min(1, z.p * 4));
      add(g); g.fillStyle = `rgba(${CY},${0.35 * f})`; ellRing(g, z.x, z.y, z.r * e, 0, H.TAU); g.fill();
      g.strokeStyle = `rgba(${WH},${0.9 * f})`; g.lineWidth = 3; g.stroke(); norm(g);
      if (f > 0 && Math.random() < 0.6) pix(H, z.x + (Math.random() - 0.5) * z.r * 1.6, z.y + (Math.random() - 0.5) * z.r * 1.2, 2);
    },
    bx9_click(g, z, t, H) {              // 游標點擊：準星縮小鎖定，點下去炸開一圈像素
      if (!z.on) {
        const k = z.dp, im = H.FXS.pfx_target, R = z.r * (1.4 - 0.4 * k);
        if (im) { add(g); img(g, im, z.x, z.y, R * 2.1, t * 2, 0.5 + 0.5 * k); norm(g); }
        else { g.strokeStyle = `rgba(${CY},${0.6 + 0.4 * k})`; g.lineWidth = 3; ellRing(g, z.x, z.y, R, 0, H.TAU); g.stroke(); }
        const ci = H.FXS.pfx_cursor;
        if (ci) img(g, ci, z.x + 18 + 40 * (1 - k), z.y - 30 - 50 * (1 - k), 44, -0.3, 1);
        return;
      }
      if (z.p < 0.6) { flash(g, Object.assign({}, z, { aux: 4 }), H, z.r); if (Math.random() < 0.8) pix(H, z.x, z.y, 3, '#ffffff'); }
    },
    bx9_eat(g, z, t, H) {                // 回收：往內收的旋渦圈
      const f = 1 - z.p, R = z.r * (1 - ease(z.p) * 0.85);
      add(g); g.strokeStyle = `rgba(${CY},${0.7 * f})`; g.lineWidth = 5; g.setLineDash([16, 10]); g.lineDashOffset = -t * 60; ellRing(g, z.x, z.y, R, 0, H.TAU); g.stroke(); g.setLineDash([]);
      g.fillStyle = `rgba(${CY},${0.08 * f})`; g.fill(); norm(g);
      if (Math.random() < 0.5) { const a = Math.random() * H.TAU; pix(H, z.x + Math.cos(a) * R, z.y + Math.sin(a) * R * 0.86, 1); }
    },
    bx9_cube(g, z, t, H) {               // 壓縮方塊：方框預警，落地時一顆大方塊砸下
      if (!z.on) { boxWarn(g, z, t, z.r * 0.8, CY); return; }
      const f = Math.min(1, (1 - z.p) * 4), h = z.r * 0.75, im = H.FXS.pfx_block;
      if (im) { g.globalAlpha = f; g.drawImage(im, z.x - h, z.y - h * 1.2, h * 2, h * 2); g.globalAlpha = 1; }
      else { g.fillStyle = `rgba(${CY},${0.8 * f})`; g.fillRect(z.x - h, z.y - h, h * 2, h * 2); }
      if (z.p < 0.3) flash(g, Object.assign({}, z, { aux: 4 }), H, z.r);
    },
    bx9_splash(g, z, t, H) {             // 鯨魚落水：預警圈；砸下時一大圈水花（aux 1：只有水花，不是攻擊）
      if (!z.aux && !z.on) { telegraph(g, Object.assign({}, z, { aux: 4 }), t, H, z.r); return; }
      const f = Math.max(0, 1 - z.p * (z.aux ? 1 : 1.6)), e = ease(Math.min(1, z.p * 3)), im = H.FXS.pfx_wave9;
      add(g);
      g.fillStyle = `rgba(${CY},${0.3 * f})`; ellRing(g, z.x, z.y, z.r * e, 0, H.TAU); g.fill();
      g.strokeStyle = `rgba(${WH},${0.8 * f})`; g.lineWidth = 4; g.stroke();
      if (im) img(g, im, z.x, z.y - z.r * 0.35, z.r * 1.8 * (0.5 + 0.5 * e), 0, f * 0.9);
      norm(g);
      const bb = H.FXS.pfx_bubble9;
      if (bb && f > 0) for (let i = 0; i < 4; i++) { const a = i * 1.7 + z.id, rr = z.r * (0.3 + 0.15 * i) * e; img(g, bb, z.x + Math.cos(a) * rr, z.y + Math.sin(a) * rr * 0.6 - z.p * 70, 22 + i * 6, 0, f * 0.85); }      // 冒上來的氣泡
      if (f > 0.3) pix(H, z.x + (Math.random() - 0.5) * z.r, z.y + (Math.random() - 0.5) * z.r * 0.6, 3, '#e8ffff');
    },
    bx9_ring(g, z, t, H) {               // 鯨歌 / 震波：往外擴的像素浪圈（可能有缺口）
      const f = Math.min(1, (1 - z.p) * 4), gap = z.aux ? 0.42 : 0, a0 = z.a + gap, a1 = z.a + H.TAU - gap;
      g.save(); g.scale(1, 0.86); const cy = z.y / 0.86; add(g);
      g.strokeStyle = `rgba(${AQ},${0.3 * f})`; g.lineWidth = 40; g.beginPath(); g.arc(z.x, cy, z.r, a0, a1); g.stroke();
      g.strokeStyle = `rgba(${CY},${0.85 * f})`; g.lineWidth = 6; g.setLineDash([14, 6]); g.beginPath(); g.arc(z.x, cy, z.r, a0, a1); g.stroke(); g.setLineDash([]);
      g.strokeStyle = `rgba(255,255,255,${0.6 * f})`; g.lineWidth = 1.5; g.beginPath(); g.arc(z.x, cy, z.r + 8, a0, a1); g.stroke();
      norm(g); g.restore();
      if (Math.random() < 0.6) { const a = a0 + Math.random() * (a1 - a0); pix(H, z.x + Math.cos(a) * z.r, z.y + Math.sin(a) * z.r * 0.86, 1); }
    },
    bx9_block(g, z, t, H) {              // 場景碎片方塊：落點預警；落地後是一塊帶該區顏色的方塊（障礙物）
      const c = ELC[z.aux] || CY;
      if (!z.on) { boxWarn(g, z, t, z.r, c); return; }
      const f = Math.min(1, (1 - z.p) * 10), h = z.r * 0.9, drop = Math.max(0, 1 - z.p * 30);
      const y = z.y - drop * 300;
      g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.ellipse(z.x, z.y + 6, h * 1.05, h * 0.4, 0, 0, H.TAU); g.fill();
      g.globalAlpha = f;
      g.fillStyle = `rgba(${c},.85)`; g.fillRect(z.x - h, y - h * 1.3, h * 2, h * 0.5);
      g.fillStyle = 'rgba(14,30,52,.95)'; g.fillRect(z.x - h, y - h * 0.8, h * 2, h * 0.95);
      g.strokeStyle = `rgba(${c},.95)`; g.lineWidth = 3; g.strokeRect(z.x - h, y - h * 1.3, h * 2, h * 1.45);
      pixels(g, z.x - h, y - h * 0.75, h * 2, h * 0.85, 8, z.id, c, 0.5, 8);
      g.globalAlpha = 1;
    },
    bx9_echo() {},                       // 回聲的標記（不畫；renderer 依它畫出玩家的樣子）
    bx9_recomp(g, z, t, H) {             // 重新編譯：整片地面閃一層該屬性顏色的掃描線
      const c = ELC[z.aux] || CY, f = Math.min(1, z.p * 25, (1 - z.p) * 20) * (0.07 + 0.04 * Math.sin(t * 3));
      g.fillStyle = `rgba(${c},${f})`; g.beginPath(); g.ellipse(z.x, z.y, z.r, z.r * 0.86, 0, 0, H.TAU); g.fill();
      const y0 = z.y - z.r * 0.86 + ((t * 120) % (z.r * 1.72));
      g.fillStyle = `rgba(${c},${f * 2.5})`; g.fillRect(z.x - z.r * 0.8, y0, z.r * 1.6, 3);
    },
  },

  beam: {
    bx9_tide(g, z, t, H) {               // 資料浪潮：預警時整條線閃、標出缺口；推進時一整道像素浪
      const L = z.len, gaps = [z.aux, z.r].filter((v) => v > 1), d = (z.w | 0) - 130, sgn = d < 2 ? 1 : -1, im = H.FXS.pfx_tide;
      strip(g, z, (len, hw0) => {
        const hw = 60;
        if (!z.on) {
          const k = z.dp;
          g.fillStyle = `rgba(${CY},${0.08 + 0.18 * k})`; g.fillRect(0, -hw, len, hw * 2);
          g.strokeStyle = `rgba(${CY},${0.5 + 0.45 * Math.sin(t * (10 + 20 * k))})`; g.lineWidth = 3; g.setLineDash([16, 10]); g.strokeRect(0, -hw, len, hw * 2); g.setLineDash([]);
          for (const gp of gaps) { g.fillStyle = 'rgba(120,255,160,.35)'; g.fillRect(gp - 105, -hw - 20, 210, hw * 2 + 40); g.strokeStyle = 'rgba(160,255,190,.95)'; g.lineWidth = 3; g.strokeRect(gp - 105, -hw - 20, 210, hw * 2 + 40); }
          return;
        }
        // 浪前進的方向：line 是沿 a 畫的；浪往垂直方向推，用 sgn 決定浪頭朝哪邊
        const dir = (z.a > 1 ? -1 : 1) * sgn;
        add(g);
        let x0 = 0;
        const segs = [];
        for (const gp of gaps.slice().sort((a, b) => a - b)) { segs.push([x0, gp - 105]); x0 = gp + 105; }
        segs.push([x0, len]);
        for (const [a, b] of segs) {
          if (b <= a) continue;
          g.fillStyle = `rgba(${AQ},.28)`; g.fillRect(a, -hw * 1.4, b - a, hw * 2.8);
          if (im) { const tw = 220; g.save(); g.beginPath(); g.rect(a, -hw * 1.5, b - a, hw * 3); g.clip(); for (let x = a - ((t * 200) % tw); x < b; x += tw) { g.save(); g.translate(x + tw / 2, 0); g.rotate(dir > 0 ? Math.PI / 2 : -Math.PI / 2); g.drawImage(im, -hw * 1.5, -tw / 2, hw * 3, tw); g.restore(); } g.restore(); }
          else { g.fillStyle = `rgba(${CY},.6)`; g.fillRect(a, -hw * 0.4, b - a, hw * 0.8); }
          g.fillStyle = 'rgba(255,255,255,.75)'; g.fillRect(a, dir * hw * 0.9 - 3, b - a, 6);
        }
        norm(g);
        for (const gp of gaps) { g.strokeStyle = 'rgba(160,255,190,.6)'; g.lineWidth = 2; g.strokeRect(gp - 105, -hw, 210, hw * 2); }
      });
      if (z.on && Math.random() < 0.7) { const k = Math.random() * z.len; pix(H, z.x + Math.cos(z.a) * k, z.y + Math.sin(z.a) * k, 2, '#e8ffff'); }
    },
    bx9_fw(g, z, t, H) {                 // 防火牆：預警虛線框；亮起時一排六角格的青色牆
      strip(g, z, (L, hw) => {
        if (!z.on) { const k = z.dp; g.fillStyle = `rgba(${CY},${0.06 + 0.15 * k})`; g.fillRect(0, -hw, L, hw * 2); g.strokeStyle = `rgba(${CY},${0.5 + 0.4 * Math.sin(t * (12 + 20 * k))})`; g.lineWidth = 2; g.setLineDash([12, 8]); g.strokeRect(0, -hw, L, hw * 2); g.setLineDash([]); return; }
        const f = Math.min(1, (1 - z.p) * 6);
        add(g); g.fillStyle = `rgba(${CY},${0.22 * f})`; g.fillRect(0, -hw, L, hw * 2);
        g.strokeStyle = `rgba(${WH},${0.75 * f})`; g.lineWidth = 2;
        for (let x = 0; x < L; x += 30) { g.beginPath(); for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3, px = x + 15 + Math.cos(a) * 13, py = Math.sin(a) * 13 + Math.sin(t * 6 + x) * 3; i ? g.lineTo(px, py) : g.moveTo(px, py); } g.closePath(); g.stroke(); }
        norm(g);
      });
    },
    bx9_mline(g, z, t, H) {              // 倒影線：預警時一條淡淡的鏡面線；發動時一道銀白的光
      strip(g, z, (L, hw) => {
        if (!z.on) { const k = z.dp; g.fillStyle = `rgba(${WH},${0.05 + 0.15 * k})`; g.fillRect(0, -hw, L, hw * 2); g.strokeStyle = `rgba(${AQ},${0.5 + 0.4 * Math.sin(t * (12 + 20 * k))})`; g.lineWidth = 2; g.setLineDash([12, 8]); g.strokeRect(0, -hw, L, hw * 2); g.setLineDash([]); return; }
        const f = Math.min(1, (1 - z.p) * 4);
        add(g); g.fillStyle = `rgba(${AQ},${0.3 * f})`; g.fillRect(0, -hw, L, hw * 2);
        g.fillStyle = `rgba(255,255,255,${0.85 * f})`; g.fillRect(0, -hw * 0.25, L, hw * 0.5); norm(g);
      });
    },
  },

  over: {
    bx9_pop(g, z, t, H) {                // 彈出視窗：跳出來 / 關掉
      const im = H.FXS.pfx_popup, k = z.aux ? 1 - z.p : ease(Math.min(1, z.p * 3)), f = z.aux ? 1 - z.p : 1 - Math.max(0, z.p - 0.6) * 2.5;
      if (im) img(g, im, z.x, z.y - 40, z.r * 2.2 * k, 0, f);
      else { g.globalAlpha = f; g.fillStyle = '#9ab8d8'; g.fillRect(z.x - z.r * k, z.y - 40 - z.r * 0.7 * k, z.r * 2 * k, z.r * 1.4 * k); g.globalAlpha = 1; }
    },
    bx9_blink(g, z, t, H) {              // 404：消失 / 出現時的像素雜訊
      const f = 1 - z.p;
      pixels(g, z.x - z.r, z.y - z.r * 2.2, z.r * 2, z.r * 2.2, 18, z.id + Math.floor(t * 12), CY, 0.75 * f, 7);
      if (z.aux) pixels(g, z.x - z.r, z.y - z.r * 2.2, z.r * 2, z.r * 2.2, 10, z.id * 5 + Math.floor(t * 12), '5,10,20', 0.8 * f, 9);
    },
    bx9_shield(g, z, t, H) {             // 屬性盾：罩住防火牆衛士的一顆六角格盾（該屬性的顏色）
      const c = ELC[z.aux] || CY, f = Math.min(1, z.p * 14, (1 - z.p) * 8), im = H.FXS.pfx_shield9, cy = z.y - z.r * 0.55;
      if (im) {
        const s = z.r * 2.2;
        if (!z._c || z._ca !== z.aux) {      // 把青色的盾圖染成該屬性的顏色（每顆盾快取一次）
          const cv = document.createElement('canvas'); cv.width = im.width; cv.height = im.height; const cg = cv.getContext('2d');
          cg.drawImage(im, 0, 0); cg.globalCompositeOperation = 'source-atop'; cg.fillStyle = `rgba(${c},.55)`; cg.fillRect(0, 0, cv.width, cv.height); z._c = cv; z._ca = z.aux;
        }
        add(g); img(g, z._c, z.x, cy, s, t * 0.4, f * (0.65 + 0.15 * Math.sin(t * 6))); norm(g);
      } else { add(g); g.strokeStyle = `rgba(${c},${0.8 * f})`; g.lineWidth = 3; g.beginPath(); g.ellipse(z.x, cy, z.r, z.r, 0, 0, H.TAU); g.stroke(); g.fillStyle = `rgba(${c},${0.12 * f})`; g.fill(); norm(g); }
    },
    bx9_glyph(g, z, t, H) {              // 亂碼爆散（被回收、還原、首領的招式片段）
      const f = 1 - z.p, e = ease(z.p), im = H.FXS.pfx_glyph, c = ELC[z.aux] || CY;
      if (im) { add(g); img(g, im, z.x, z.y - 24, z.r * 2 * (0.5 + 0.6 * e), z.id, f); norm(g); }
      else pixels(g, z.x - z.r * e, z.y - 24 - z.r * e * 0.8, z.r * 2 * e, z.r * 1.6 * e, 16, z.id, c, f, 6);
      if (z.aux) { add(g); g.strokeStyle = `rgba(${c},${0.8 * f})`; g.lineWidth = 3; ellRing(g, z.x, z.y, z.r * (0.4 + e), 0, H.TAU); g.stroke(); norm(g); }
    },
    bx9_restore(g, z, t, H) {            // 從備份還原：由下往上一格一格組起來的像素柱
      const f = 1 - z.p, k = ease(Math.min(1, z.p * 1.6));
      add(g); g.fillStyle = `rgba(${CY},${0.25 * f})`; g.fillRect(z.x - z.r * 0.6, z.y - 90 * k, z.r * 1.2, 90 * k); norm(g);
      pixels(g, z.x - z.r * 0.7, z.y - 90 * k, z.r * 1.4, 90 * k, 14, z.id + Math.floor(t * 10), CY, 0.85 * f, 6);
    },
    bx9_slash(g, z, t, H) {              // 回聲的近戰揮斬：一道銀色月牙
      const f = 1 - z.p, e = ease(z.p);
      add(g); g.strokeStyle = `rgba(${WH},${0.9 * f})`; g.lineWidth = 10 * f + 2; ellRing(g, z.x, z.y - 20, z.r * (0.6 + 0.4 * e), z.a - 1, z.a + 1); g.stroke();
      g.strokeStyle = `rgba(${AQ},${0.6 * f})`; g.lineWidth = 22 * f; g.stroke(); norm(g);
    },
    bx9_mirror(g, z, t, H) {             // 鏡面漣漪（回聲出現 / 消失 / 閃現）
      const f = 1 - z.p, e = ease(z.p), im = H.FXS.pfx_mirror;
      add(g);
      if (im) img(g, im, z.x, z.y - z.r * 0.8, z.r * 1.6 * (0.6 + 0.6 * e), 0, f);
      g.strokeStyle = `rgba(${WH},${0.8 * f})`; g.lineWidth = 3; g.beginPath(); g.ellipse(z.x, z.y, z.r * (0.4 + e), z.r * 0.35 * (0.4 + e), 0, 0, H.TAU); g.stroke();
      norm(g);
    },
  },
};
