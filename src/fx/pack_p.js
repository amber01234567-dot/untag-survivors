// 首領與精英的招式特效 — 第 P 組（正式版區域十：系統核心）。種類會自動登錄（見 src/fx/index.js）。
// 顏色：一片白色＋墨黑，標籤的三種顏色（緩慢藍、脆弱橘、沉默紫），錯誤是紅色。
const ease = (k) => 1 - (1 - k) * (1 - k);
const add = (g) => { g.globalCompositeOperation = 'lighter'; };
const norm = (g) => { g.globalCompositeOperation = 'source-over'; };
const WH = '246,246,240', INK = '28,28,38', RED = '232,58,58', GR = '170,176,188';
const TAGC = ['90,160,255', '255,150,60', '180,120,255'];              // 緩慢、脆弱、沉默
const TAGN = ['緩慢', '脆弱', '沉默'];
const STAMPT = ['退件', '無敵', '分類', '有用'];
// 守門者換裝時用的顏色（第幾位首領）
const FORMC = [WH, '214,170,90', '127,216,255', '255,122,60', '156,224,74', '255,210,60', '95,224,176', '199,154,90', '197,139,255', '61,242,210', WH];
function ell(g, x, y, r) { g.beginPath(); g.ellipse(x, y, r, r * 0.86, 0, 0, Math.PI * 2); }
// 一張白色標籤（左邊有穿線的圓孔）；w 寬，col 邊條顏色
function label(g, w, col, txt, alpha) {
  const h = w * 0.5;
  g.globalAlpha = alpha;
  g.fillStyle = `rgb(${WH})`; g.strokeStyle = `rgb(${INK})`; g.lineWidth = Math.max(1.5, w * 0.05);
  g.beginPath(); g.moveTo(-w / 2 + h * 0.45, -h / 2); g.lineTo(w / 2, -h / 2); g.lineTo(w / 2, h / 2); g.lineTo(-w / 2 + h * 0.45, h / 2); g.lineTo(-w / 2, 0); g.closePath(); g.fill(); g.stroke();
  if (col) { g.fillStyle = `rgb(${col})`; g.fillRect(w / 2 - w * 0.16, -h / 2, w * 0.16, h); }
  g.fillStyle = `rgb(${INK})`; g.beginPath(); g.arc(-w / 2 + h * 0.5, 0, h * 0.12, 0, Math.PI * 2); g.fill();
  if (txt && w > 40) { g.font = `bold ${Math.round(h * 0.5)}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, w * 0.02, 1); }
  g.globalAlpha = 1;
}
// 墨水印章（圓框＋字）
function stamp(g, x, y, r, txt, col, alpha) {
  g.save(); g.translate(x, y); g.scale(1, 0.86); g.rotate(-0.18); g.globalAlpha = alpha;
  g.strokeStyle = `rgb(${col})`; g.lineWidth = r * 0.09; g.beginPath(); g.arc(0, 0, r * 0.92, 0, Math.PI * 2); g.stroke();
  g.lineWidth = r * 0.035; g.beginPath(); g.arc(0, 0, r * 0.76, 0, Math.PI * 2); g.stroke();
  g.fillStyle = `rgb(${col})`; g.font = `bold ${Math.round(r * 0.55)}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, 0, 2);
  g.restore(); g.globalAlpha = 1;
}
function warnRing(g, z, t, col) {
  const k = z.dp;
  g.fillStyle = `rgba(${col},${0.05 + 0.14 * k})`; ell(g, z.x, z.y, z.r); g.fill();
  g.strokeStyle = `rgba(${col},${0.45 + 0.45 * Math.sin(t * (10 + 22 * k))})`; g.lineWidth = 3; g.setLineDash([10, 7]); ell(g, z.x, z.y, z.r); g.stroke(); g.setLineDash([]);
  g.strokeStyle = `rgba(${col},.7)`; g.lineWidth = 2; ell(g, z.x, z.y, z.r * k); g.stroke();
}
// 長條預警／發動（以 z.x, z.y 為起點、朝 z.a）
function strip(g, z, fn) { g.save(); g.translate(z.x, z.y); g.rotate(z.a); fn(z.len, z.w / 2); g.restore(); }
const bits = (H, x, y, n, c) => H.fx.spark(x, y, n, c || (Math.random() < 0.6 ? '#f6f6f0' : '#1c1c26'), 130, 0.5, 4);

export default {
  proj: ['b10_tag'],
  zone: ['bx10_tear', 'bx10_rip', 'bx10_belt', 'bx10_rain', 'bx10_scan', 'bx10_reach', 'bx10_sweep', 'bx10_format', 'bx10_barwarn', 'bx10_glitch',
    'bx10_grab', 'bx10_stamp', 'bx10_seal', 'bx10_inv', 'bx10_bin', 'bx10_armline', 'bx10_beam', 'bx10_relabel', 'bx10_slashw', 'bx10_lwall'],
  sprites: [],
  pspr: {},

  projDraw: {
    b10_tag(g, p, t, H) {                // 飛來的標籤：一張旋轉的小白標籤，拖著一條細線
      g.rotate(t * 6 + p.id);
      add(g); g.fillStyle = 'rgba(255,255,255,.25)'; g.beginPath(); g.arc(0, 0, 16, 0, H.TAU); g.fill(); norm(g);
      label(g, 28, TAGC[p.id % 3], '', 1);
    },
  },

  ground: {
    bx10_tear(g, z, t, H) {              // 撕標籤點：地上一圈白色虛線，中間一張撕一半的標籤，旁邊寫「撕」
      const pul = 0.5 + 0.5 * Math.sin(t * 3 + z.id);
      g.fillStyle = `rgba(${WH},${0.10 + 0.06 * pul})`; ell(g, z.x, z.y, z.r); g.fill();
      g.strokeStyle = `rgba(${WH},${0.55 + 0.3 * pul})`; g.lineWidth = 3; g.setLineDash([12, 8]); g.lineDashOffset = -t * 20; ell(g, z.x, z.y, z.r); g.stroke(); g.setLineDash([]);
      g.save(); g.translate(z.x - 8, z.y - 4); g.rotate(-0.3); label(g, 40, RED, '', 0.85); g.restore();
      g.save(); g.translate(z.x + 16, z.y + 6); g.rotate(0.5); g.globalAlpha = 0.7; g.fillStyle = `rgb(${WH})`; g.fillRect(-8, -9, 16, 18); g.restore(); g.globalAlpha = 1;
      g.fillStyle = `rgba(${INK},.85)`; g.font = 'bold 20px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('撕', z.x, z.y + z.r * 0.6);
    },
    bx10_belt(g, z, t, H) {              // 分類輸送帶：白色的帶子、灰色滾輪、黑色箭頭往前流
      const L = z.len, hw = z.w / 2;
      g.save(); g.translate(z.x, z.y); g.rotate(z.a);
      g.fillStyle = '#d9dbe0'; g.fillRect(0, -hw, L, hw * 2);
      g.fillStyle = '#c4c7cf'; for (let x = -((t * 170) % 24); x < L; x += 24) if (x >= 0) g.fillRect(x, -hw + 6, 12, hw * 2 - 12);
      g.fillStyle = '#8c909c'; g.fillRect(0, -hw, L, 5); g.fillRect(0, hw - 5, L, 5);
      g.strokeStyle = 'rgba(28,28,38,.75)'; g.lineWidth = 5; g.lineJoin = 'round';
      for (let x = ((t * 170) % 64) - 64; x < L - 10; x += 64) { if (x < 0) continue; g.beginPath(); g.moveTo(x, -hw * 0.45); g.lineTo(x + 18, 0); g.lineTo(x, hw * 0.45); g.stroke(); }
      g.restore();
    },
    bx10_rain(g, z, t, H) {              // 標籤雨：預警是一塊越來越深的標籤影子；落地時一張大標籤啪地貼在地上
      const c = TAGC[z.aux] || WH;
      if (!z.on) {
        const k = z.dp;
        g.save(); g.translate(z.x, z.y); g.scale(1, 0.86); g.fillStyle = `rgba(${INK},${0.08 + 0.22 * k})`; g.fillRect(-z.r * k, -z.r * 0.5 * k, z.r * 2 * k, z.r * k); g.restore();
        g.strokeStyle = `rgba(${c},${0.5 + 0.4 * Math.sin(t * (10 + 20 * k))})`; g.lineWidth = 3; g.setLineDash([9, 6]); ell(g, z.x, z.y, z.r); g.stroke(); g.setLineDash([]);
        const h = (1 - k) * 260;      // 從天上落下來
        g.save(); g.translate(z.x, z.y - h); g.rotate(Math.sin(t * 5 + z.id) * 0.4); label(g, z.r * 1.4 * (0.6 + 0.4 * k), c, TAGN[z.aux], 0.4 + 0.6 * k); g.restore();
        return;
      }
      const f = Math.min(1, (1 - z.p) * 4);
      g.save(); g.translate(z.x, z.y); g.scale(1, 0.86); g.rotate(z.id * 0.7); label(g, z.r * 1.9, c, TAGN[z.aux], f); g.restore();
      if (Math.random() < 0.3) bits(H, z.x, z.y, 2);
    },
    bx10_stamp(g, z, t, H) {             // 印章：預警是一圈虛線＋淡淡的印面；落下時紅色墨水印在地上（aux 0 退件 1 無敵 2 分類 3 有用）
      const txt = STAMPT[z.aux] || STAMPT[0];
      if (!z.on) { warnRing(g, z, t, RED); stamp(g, z.x, z.y, z.r, txt, RED, 0.15 + 0.35 * z.dp); const h = (1 - z.dp) * 180; g.fillStyle = `rgba(${INK},.25)`; ell(g, z.x, z.y, z.r * (0.4 + 0.6 * z.dp)); g.fill(); g.fillStyle = `rgba(${INK},${0.5 * z.dp})`; g.fillRect(z.x - z.r * 0.3, z.y - h - z.r * 0.9, z.r * 0.6, z.r * 0.6); return; }
      const f = Math.min(1, (1 - z.p) * 3), e = ease(Math.min(1, (z.p - (z.delay || 0)) * 8 + 0.4));
      stamp(g, z.x, z.y, z.r * e, txt, RED, f);
      if (Math.random() < 0.4) H.fx.spark(z.x, z.y, 2, '#e83a3a', 160, 0.4, 4);
    },
    bx10_seal(g, z, t, H) {              // 審判官舉起印章：腳下一圈金白色的法陣（純特效）
      const f = 1 - z.p, e = ease(z.p);
      g.strokeStyle = `rgba(255,220,140,${0.8 * f})`; g.lineWidth = 4; ell(g, z.x, z.y, z.r * (0.3 + 0.7 * e)); g.stroke();
      g.strokeStyle = `rgba(${WH},${0.6 * f})`; g.lineWidth = 2; g.setLineDash([6, 8]); ell(g, z.x, z.y, z.r * 0.6 * (0.3 + 0.7 * e)); g.stroke(); g.setLineDash([]);
    },
    bx10_bin(g, z, t, H) {               // 分類員的三個分類格（藍、橘、紫）：亮一下的方框
      const c = TAGC[(z.aux - 1) % 3] || WH, f = Math.min(1, (1 - z.p) * 3), h = z.r;
      g.fillStyle = `rgba(${c},${0.18 * f})`; g.fillRect(z.x - h, z.y - h * 0.8, h * 2, h * 1.6);
      g.strokeStyle = `rgba(${c},${0.85 * f})`; g.lineWidth = 4; g.strokeRect(z.x - h, z.y - h * 0.8, h * 2, h * 1.6);
      g.fillStyle = `rgba(${c},${f})`; g.font = 'bold 22px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(TAGN[(z.aux - 1) % 3] || '', z.x, z.y);
    },
    bx10_format(g, z, t, H) {            // 格式化：預警是越縮越緊的白色方框；爆開時一圈白光把顏色洗掉（aux 1：倒數中，跟著光球）
      if (z.aux) {
        const k = z.p, h = z.r * (1.2 - 0.6 * k);
        g.strokeStyle = `rgba(${WH},${0.5 + 0.45 * Math.sin(t * (12 + 30 * k))})`; g.lineWidth = 3; g.setLineDash([10, 6]); ell(g, z.x, z.y, z.r); g.stroke(); g.setLineDash([]);
        g.strokeStyle = `rgba(${INK},.6)`; g.lineWidth = 2; g.strokeRect(z.x - h * 0.5, z.y - h * 0.4, h, h * 0.8);
        g.fillStyle = `rgba(${WH},${0.06 + 0.16 * k})`; ell(g, z.x, z.y, z.r); g.fill();
        return;
      }
      const f = 1 - z.p, e = ease(Math.min(1, z.p * 2.5));
      add(g); g.fillStyle = `rgba(${WH},${0.55 * f})`; ell(g, z.x, z.y, z.r * e); g.fill(); norm(g);
      g.strokeStyle = `rgba(${INK},${0.6 * f})`; g.lineWidth = 3; ell(g, z.x, z.y, z.r * e); g.stroke();
      g.fillStyle = `rgba(${INK},${f})`; g.font = 'bold 16px monospace'; g.textAlign = 'center'; g.fillText('FORMAT', z.x, z.y - z.r * 0.2);
    },
    bx10_relabel(g, z, t, H) {           // 守門者換裝 / TAG 換階段：一圈帶顏色的標籤往外飛散
      const f = 1 - z.p, e = ease(z.p), c = FORMC[z.aux] || WH;
      add(g); g.strokeStyle = `rgba(${c},${0.8 * f})`; g.lineWidth = 6; ell(g, z.x, z.y, z.r * (0.25 + 0.75 * e)); g.stroke(); norm(g);
      for (let i = 0; i < 10; i++) {
        const a = i / 10 * H.TAU + z.id, R = z.r * (0.2 + 0.8 * e);
        g.save(); g.translate(z.x + Math.cos(a) * R, z.y + Math.sin(a) * R * 0.86); g.rotate(a + t * 4); label(g, 30, c, '', f); g.restore();
      }
    },
    bx10_sweep(g, z, t, H) {             // 分類手臂：aux 3 預警（前方半圓）；aux 1 / 2 揮過去的白色弧線
      if (z.aux === 3) {
        const k = z.p;
        g.fillStyle = `rgba(${WH},${0.06 + 0.16 * k})`; g.strokeStyle = `rgba(${WH},${0.5 + 0.4 * Math.sin(t * 20)})`; g.lineWidth = 3; g.setLineDash([8, 6]);
        g.beginPath(); g.moveTo(z.x, z.y); g.ellipse(z.x, z.y, z.r, z.r * 0.86, 0, z.a - 1.2, z.a + 1.2); g.closePath(); g.fill(); g.stroke(); g.setLineDash([]);
        return;
      }
      const f = 1 - z.p, sd = z.aux === 1 ? 1 : -1, a0 = z.a - 1.2 * sd, a1 = a0 + 2.4 * sd * ease(Math.min(1, z.p * 3));
      g.strokeStyle = `rgba(${WH},${0.9 * f})`; g.lineWidth = 16; g.lineCap = 'round';
      g.beginPath(); g.ellipse(z.x, z.y, z.r * 0.85, z.r * 0.73, 0, Math.min(a0, a1), Math.max(a0, a1)); g.stroke();
      g.strokeStyle = `rgba(${INK},${0.6 * f})`; g.lineWidth = 3; g.stroke(); g.lineCap = 'butt';
    },
    bx10_slashw(g, z, t, H) {            // 守門者的大斬預警：前方扇形，越來越亮
      const k = z.p;
      g.fillStyle = `rgba(${WH},${0.05 + 0.2 * k})`; g.strokeStyle = `rgba(${RED},${0.5 + 0.45 * Math.sin(t * (12 + 20 * k))})`; g.lineWidth = 3; g.setLineDash([12, 7]);
      g.beginPath(); g.moveTo(z.x, z.y); g.ellipse(z.x, z.y, z.r, z.r * 0.86, 0, z.a - 1.05, z.a + 1.05); g.closePath(); g.fill(); g.stroke(); g.setLineDash([]);
    },
  },

  beam: {
    bx10_scan(g, z, t, H) {              // TAG 的眼睛掃描：預警時一條細線；開啟後一道往外變寬的白色光錐
      strip(g, z, (L) => {
        if (!z.on) { g.strokeStyle = `rgba(${RED},${0.4 + 0.4 * Math.sin(t * 20)})`; g.lineWidth = 2; g.setLineDash([12, 8]); g.beginPath(); g.moveTo(0, 0); g.lineTo(L, 0); g.stroke(); g.setLineDash([]); return; }
        const f = Math.min(1, (1 - z.p) * 6), w1 = 30 + L * 0.09;
        add(g);
        const gr = g.createLinearGradient(0, 0, L, 0); gr.addColorStop(0, `rgba(${WH},${0.45 * f})`); gr.addColorStop(1, `rgba(${WH},0)`);
        g.fillStyle = gr; g.beginPath(); g.moveTo(0, -30); g.lineTo(L, -w1); g.lineTo(L, w1); g.lineTo(0, 30); g.closePath(); g.fill();
        norm(g);
        g.strokeStyle = `rgba(${RED},${0.55 * f})`; g.lineWidth = 2;
        g.beginPath(); g.moveTo(0, -30); g.lineTo(L, -w1); g.moveTo(0, 30); g.lineTo(L, w1); g.stroke();
        g.fillStyle = `rgba(${RED},${0.5 * f})`; for (let x = (t * 300) % 90; x < L; x += 90) g.fillRect(x, -1.5, 30, 3);       // 掃描線往外跑
      });
    },
    bx10_reach(g, z, t, H) {             // TAG 的分類手臂：預警是一條白色虛線長條；伸出時一隻長長的白色機械手臂
      strip(g, z, (L, hw) => {
        if (!z.on) { const k = z.dp; g.fillStyle = `rgba(${WH},${0.06 + 0.18 * k})`; g.fillRect(0, -hw, L, hw * 2); g.strokeStyle = `rgba(${WH},${0.5 + 0.4 * Math.sin(t * (10 + 20 * k))})`; g.lineWidth = 3; g.setLineDash([12, 8]); g.strokeRect(0, -hw, L, hw * 2); g.setLineDash([]); return; }
        const f = Math.min(1, (1 - z.p) * 6), Le = L;
        g.globalAlpha = f;
        g.fillStyle = '#e8e9ee'; g.strokeStyle = `rgb(${INK})`; g.lineWidth = 3;
        g.fillRect(0, -hw * 0.38, Le, hw * 0.76); g.strokeRect(0, -hw * 0.38, Le, hw * 0.76);
        for (let x = 60; x < Le - 20; x += 120) { g.fillStyle = '#9aa0ad'; g.beginPath(); g.arc(x, 0, hw * 0.42, 0, H.TAU); g.fill(); g.stroke(); }
        g.fillStyle = '#f6f6f0'; g.beginPath(); g.moveTo(Le, -hw); g.lineTo(Le + 26, -hw * 0.5); g.lineTo(Le + 26, hw * 0.5); g.lineTo(Le, hw); g.closePath(); g.fill(); g.stroke();
        g.globalAlpha = 1;
      });
    },
    bx10_armline(g, z, t, H) {           // 分類員的手臂直戳：白色長條預警，發動時一道灰白色的伸臂
      strip(g, z, (L, hw) => {
        if (!z.on) { const k = z.dp; g.fillStyle = `rgba(${WH},${0.05 + 0.16 * k})`; g.fillRect(0, -hw, L, hw * 2); g.strokeStyle = `rgba(${WH},${0.45 + 0.4 * Math.sin(t * (10 + 20 * k))})`; g.lineWidth = 3; g.setLineDash([10, 7]); g.strokeRect(0, -hw, L, hw * 2); g.setLineDash([]); return; }
        const f = Math.min(1, (1 - z.p) * 5);
        g.globalAlpha = f; g.fillStyle = '#dfe1e7'; g.strokeStyle = `rgb(${INK})`; g.lineWidth = 3;
        g.fillRect(0, -hw * 0.4, L, hw * 0.8); g.strokeRect(0, -hw * 0.4, L, hw * 0.8);
        g.fillStyle = `rgb(${INK})`; for (let x = 30; x < L; x += 50) g.fillRect(x, -hw * 0.4, 4, hw * 0.8);
        g.globalAlpha = 1;
      });
    },
    bx10_beam(g, z, t, H) {              // 清除光 / 標籤光：預警細線；發動時一道白光，邊緣是紅色（pHit 只有在模擬端用）
      strip(g, z, (L, hw) => {
        if (!z.on) { const k = z.dp; g.strokeStyle = `rgba(${WH},${0.4 + 0.5 * Math.sin(t * (12 + 25 * k))})`; g.lineWidth = 2 + 2 * k; g.setLineDash([14, 8]); g.beginPath(); g.moveTo(0, -hw); g.lineTo(L, -hw); g.moveTo(0, hw); g.lineTo(L, hw); g.stroke(); g.setLineDash([]); g.fillStyle = `rgba(${WH},${0.04 + 0.12 * k})`; g.fillRect(0, -hw, L, hw * 2); return; }
        const f = Math.min(1, (1 - z.p) * 5), j = Math.sin(t * 60) * 2;
        add(g); g.fillStyle = `rgba(${WH},${0.75 * f})`; g.fillRect(0, -hw + j, L, hw * 2 - j * 2); g.fillStyle = `rgba(${RED},${0.35 * f})`; g.fillRect(0, -hw - 4, L, 4); g.fillRect(0, hw, L, 4); norm(g);
        if (Math.random() < 0.5) { const x = Math.random() * L; bits(H, z.x + Math.cos(z.a) * x, z.y + Math.sin(z.a) * x, 1); }
      });
    },
    bx10_lwall(g, z, t, H) {             // 印製機吐出的一整排標籤牆（中間留缺口）：預警是一排淡淡的標籤，發動時是貼滿標籤的白牆
      strip(g, z, (L, hw) => {
        const on = z.on, f = on ? Math.min(1, (1 - z.p) * 5) : 0.25 + 0.4 * z.dp;
        if (!on) { g.strokeStyle = `rgba(${WH},${0.45 + 0.4 * Math.sin(t * 16)})`; g.lineWidth = 2; g.setLineDash([10, 6]); g.strokeRect(0, -hw, L, hw * 2); g.setLineDash([]); }
        else { g.fillStyle = `rgba(${WH},${0.5 * f})`; g.fillRect(0, -hw, L, hw * 2); }
        for (let x = 24, i = 0; x < L; x += 52, i++) { g.save(); g.translate(x, 0); g.rotate((i % 2 ? 0.2 : -0.2)); label(g, 44, TAGC[(i + z.id) % 3], '', f); g.restore(); }
      });
    },
    bx10_barwarn(g, z, t, H) {           // 條碼方陣衝過來：前方一整片寬長條預警，上面印著條碼
      strip(g, z, (L, hw) => {
        const k = z.p;
        g.fillStyle = `rgba(${WH},${0.05 + 0.14 * k})`; g.fillRect(0, -hw, L, hw * 2);
        g.strokeStyle = `rgba(${INK},${0.4 + 0.4 * Math.sin(t * 18)})`; g.lineWidth = 3; g.setLineDash([12, 8]); g.strokeRect(0, -hw, L, hw * 2); g.setLineDash([]);
        g.fillStyle = `rgba(${INK},${0.25 + 0.3 * k})`;
        for (let x = (t * 240) % 120; x < L; x += 120) for (let b = 0; b < 8; b++) g.fillRect(x + b * 6, -hw * 0.6, b % 3 ? 3 : 5, hw * 1.2);
      });
    },
  },

  over: {
    bx10_rip(g, z, t, H) {               // 撕掉標籤：幾片白紙往上飛散
      const f = 1 - z.p, e = ease(z.p);
      for (let i = 0; i < 6; i++) {
        const a = -Math.PI / 2 + (i - 2.5) * 0.45, R = z.r * e * 1.3;
        g.save(); g.translate(z.x + Math.cos(a) * R, z.y + Math.sin(a) * R + e * 20); g.rotate(i + t * 9);
        g.globalAlpha = f; g.fillStyle = i % 2 ? `rgb(${WH})` : `rgb(${TAGC[i % 3]})`; g.fillRect(-7, -5, 14, 10); g.restore();
      }
      g.globalAlpha = 1;
      g.fillStyle = `rgba(${INK},${f})`; g.font = 'bold 18px sans-serif'; g.textAlign = 'center'; g.fillText('撕！', z.x, z.y - z.r * e);
    },
    bx10_glitch(g, z, t, H) {            // 錯誤閃現：紅黑交錯的雜訊方塊＋驚嘆號
      const f = 1 - z.p;
      for (let i = 0; i < 9; i++) { const s = (z.id * 31 + i * 17 + Math.floor(t * 30)) % 97 / 97; g.fillStyle = i % 2 ? `rgba(${RED},${0.8 * f})` : `rgba(${INK},${0.7 * f})`; g.fillRect(z.x + (s - 0.5) * z.r * 3, z.y + ((s * 7) % 1 - 0.5) * z.r * 2.5, 6 + s * 18, 4 + s * 6); }
      g.fillStyle = `rgba(${RED},${f})`; g.font = 'bold 26px sans-serif'; g.textAlign = 'center'; g.fillText('!', z.x, z.y - z.r * 1.4);
    },
    bx10_grab(g, z, t, H) {              // 空白表格抓住玩家：一張白紙罩在身上、冷卻轉不動
      const f = Math.min(1, z.p * 10, (1 - z.p) * 6);
      g.save(); g.translate(z.x, z.y - 26); g.rotate(Math.sin(t * 8) * 0.06); g.globalAlpha = 0.85 * f;
      g.fillStyle = `rgb(${WH})`; g.strokeStyle = `rgb(${INK})`; g.lineWidth = 2; g.fillRect(-24, -30, 48, 60); g.strokeRect(-24, -30, 48, 60);
      g.strokeStyle = `rgba(${GR},1)`; g.lineWidth = 1.5; for (let y = -18; y < 26; y += 9) { g.beginPath(); g.moveTo(-16, y); g.lineTo(16, y); g.stroke(); }
      g.fillStyle = `rgb(${RED})`; g.font = 'bold 12px sans-serif'; g.textAlign = 'center'; g.fillText('冷卻凍結', 0, -34);
      g.restore(); g.globalAlpha = 1;
    },
    bx10_inv(g, z, t, H) {               // 審判官蓋了「無敵」的同伴：頭上一張發金光的印章＋外圈
      const f = Math.min(1, z.p * 10, (1 - z.p) * 6);
      g.strokeStyle = `rgba(255,220,140,${(0.5 + 0.3 * Math.sin(t * 8)) * f})`; g.lineWidth = 3; ell(g, z.x, z.y - z.r * 0.3, z.r * 0.7); g.stroke();
      stamp(g, z.x, z.y - z.r * 1.15, 22, '無敵', '200,150,40', f);
    },
  },
};
