// 分支技能專屬特效 — 第 B 組。只改這個檔就好，種類會自動登錄（見 src/fx/index.js）。
// 繪製函式的 H = { FXS, disc, tinted, TAU, fx }；z / p 是快照裡的區域 / 子彈（z.p 為 0→1 的進度、z.r 半徑、z.a 角度、z.len 長度、z.aux 自訂整數）。
// 角色主色：營長＝軍綠＋曳光黃（迷彩模板、危險斜紋）／深深＝深紅＋金（哥德式符印）／TK＝螢光綠＋黑（像素故障、電路）
//          哈基米＝黑白＋金（黑色電影漫畫、網點）／忘川＝幽紫＋銀（冥河水紋、魂火）／哞哞＝烈焰橘＋炭灰煙（重型拆除、蹄印）
const fin = (p, a, b) => Math.max(0, Math.min(1, p * a, (1 - p) * b));         // 淡入 a、淡出 b
const ease = (k) => 1 - (1 - k) * (1 - k);
const hsh = (n) => { const h = Math.sin(n * 12.9898) * 43758.5453; return h - Math.floor(h); };
// 沿 +x 方向、從原點往外延伸的長條素材（beam 類）
const strip = (g, im, x, y, a, L, h, x0 = 0) => { g.save(); g.translate(x, y); g.rotate(a); g.drawImage(im, x0, -h / 2, L, h); g.restore(); };
// 以中心點畫一張圖（寬 w，高依比例）
const sprite = (g, im, x, y, w, rot = 0, ay = 0.5) => { const h = w * im.height / im.width; g.save(); g.translate(x, y); if (rot) g.rotate(rot); g.drawImage(im, -w / 2, -h * ay, w, h); g.restore(); };

export default {
  proj: ['yz_round', 'yz_heavy', 'ss_rune', 'tk_wisp', 'hjm_round', 'wc_knife', 'wc_blade', 'wc_soul', 'mou_rocket'],
  zone: ['yz_spinfx', 'yz_fan', 'yz_mark', 'yz_drop', 'ss_halo', 'ss_bind', 'ss_pillar', 'ss_jmark', 'tk_burstfx', 'tk_hole', 'tk_lock', 'tk_link',
    'hjm_trail', 'hjm_kata', 'hjm_rain', 'hjm_drops', 'wc_ripple', 'wc_array', 'wc_mark', 'mou_launch', 'mou_quake', 'mou_turret', 'mou_pad'],
  sprites: ['yz_spinring', 'yz_heavyround', 'yz_fanblast', 'yz_target', 'yz_shelldrop', 'yz_blast',
    'ss_rune', 'ss_halo', 'ss_bindcircle', 'ss_chains', 'ss_pillar', 'ss_judgemark',
    'tk_ghost9', 'tk_glitchring', 'tk_vortex', 'tk_hacklock', 'tk_dataline',
    'hjm_rolltrail', 'hjm_poof', 'hjm_gunkata', 'hjm_raintarget', 'hjm_dropround',
    'wc_kunai', 'wc_ripple', 'wc_blade', 'wc_arraycircle', 'wc_soulknife', 'wc_soulmark',
    'mou_rocket', 'mou_launch', 'mou_crack', 'mou_dust', 'mou_turret', 'mou_deploy'],
  pspr: {
    yz_heavy: ['yz_heavyround', 66, 'aim'],
    tk_wisp: ['tk_ghost9', 50, 'aim'],
    wc_knife: ['wc_kunai', 46, 'aim'],
    mou_rocket: ['mou_rocket', 54, 'aim'],
  },
  projDraw: {
    yz_round(g, p) {                    // 旋轉掃射：短而亮的黃色曳光彈
      g.rotate(p.a); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
      g.strokeStyle = 'rgba(255,190,40,.55)'; g.lineWidth = 7; g.beginPath(); g.moveTo(-26, 0); g.lineTo(0, 0); g.stroke();
      g.strokeStyle = '#ffe14a'; g.lineWidth = 3.4; g.beginPath(); g.moveTo(-22, 0); g.lineTo(2, 0); g.stroke();
      g.strokeStyle = '#fffbe0'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(-8, 0); g.lineTo(3, 0); g.stroke();
    },
    ss_rune(g, p, t, H) {               // 符文齊射：深紅金符印，慢慢自轉，拖一道紅色殘光
      const im = H.FXS.ss_rune; if (!im) return;
      g.save(); g.rotate(p.a); g.globalCompositeOperation = 'lighter'; const gr = g.createLinearGradient(-34, 0, 0, 0); gr.addColorStop(0, 'rgba(224,36,78,0)'); gr.addColorStop(1, 'rgba(255,90,110,.55)');
      g.fillStyle = gr; g.beginPath(); g.moveTo(-34, 0); g.lineTo(0, -7); g.lineTo(0, 7); g.closePath(); g.fill(); g.restore();
      sprite(g, im, 0, 0, 28 * (1 + 0.08 * Math.sin(t * 10 + p.id)), t * 3 + p.id);
    },
    hjm_round(g, p) {                   // 雙槍亂舞：金色子彈＋白色漫畫速度線
      g.rotate(p.a); g.lineCap = 'round';
      g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 2; g.beginPath(); g.moveTo(-24, -3); g.lineTo(-6, -3); g.moveTo(-28, 3); g.lineTo(-8, 3); g.stroke();
      g.fillStyle = '#ffd84a'; g.strokeStyle = '#111'; g.lineWidth = 1.5; g.beginPath(); g.ellipse(0, 0, 7, 3.6, 0, 0, Math.PI * 2); g.fill(); g.stroke();
    },
    wc_blade(g, p, t, H) {              // 千刃陣：環繞的幽紫大刀
      const im = H.FXS.wc_blade; if (!im) return;
      g.rotate(p.a); g.globalAlpha = 0.95; sprite(g, im, 0, 0, 92);
      g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.25 + 0.15 * Math.sin(t * 12 + p.id); sprite(g, im, -6, 0, 96);
    },
    wc_soul(g, p, t, H) {               // 追魂刃：銀刃拖著魂火；aux 1 = 斬殺線以下，刀更大更亮
      const im = H.FXS.wc_soulknife; if (!im) return;
      const big = p.aux === 1; g.rotate(p.a);
      if (big) { g.shadowColor = '#c9a8ff'; g.shadowBlur = 18; }
      sprite(g, im, -10, 0, big ? 92 : 68);
    },
  },
  ground: {
    yz_spinfx(g, z, t, H) {             // 旋轉掃射：腳下旋轉的曳光彈環
      const im = H.FXS.yz_spinring; if (!im) return;
      const f = fin(z.p, 12, 8);
      g.globalCompositeOperation = 'lighter'; H.disc(g, im, z.x, z.y - 10, z.r * (0.92 + 0.06 * Math.sin(t * 30)), t * 14, f * 0.9);
      g.globalCompositeOperation = 'source-over'; H.disc(g, im, z.x, z.y - 10, z.r * 0.6, -t * 9, f * 0.45);
      if (Math.random() < 0.35) { const a = Math.random() * H.TAU; H.fx.spark(z.x + Math.cos(a) * 24, z.y - 14 + Math.sin(a) * 18, 1, '#e0b048', 140, 0.45, 2.5, false, 380); }
    },
    yz_mark(g, z, t, H) {               // 呼叫砲擊：地上的軍用標靶，從大縮到定位、閃爍
      const im = H.FXS.yz_target; if (!im) return;
      const k = ease(Math.min(1, z.p / 0.35)), blink = 0.75 + 0.25 * (Math.sin(t * 22) > 0 ? 1 : 0);
      H.disc(g, im, z.x, z.y, z.r * (1.6 - 0.6 * k), (1 - k) * 2.2, Math.min(1, z.p * 6) * blink);
    },
    ss_halo(g, z, t, H) {               // 符文齊射：身邊浮現十二枚符印的冠環
      const im = H.FXS.ss_halo; if (!im) return;
      const k = ease(Math.min(1, z.p / 0.4));
      g.globalCompositeOperation = 'lighter'; H.disc(g, im, z.x, z.y - 14, z.r * (0.5 + 0.7 * k), t * 2, fin(z.p, 8, 3));
    },
    ss_bind(g, z, t, H) {               // 連環束縛：深紅金束縛陣；成形後鎖鏈收緊
      const ci = H.FXS.ss_bindcircle, ch = H.FXS.ss_chains, f = Math.min(1, (1 - z.p) * 8);
      if (!ci) return;
      if (!z.on) { H.disc(g, ci, z.x, z.y, z.r * (0.3 + 0.7 * ease(z.dp)), -z.dp * 3, z.dp * 0.85); return; }
      H.disc(g, ci, z.x, z.y, z.r, t * 0.4, f * 0.55);
      g.globalCompositeOperation = 'lighter'; H.disc(g, ci, z.x, z.y, z.r * 1.02, t * 0.4, f * (0.1 + 0.1 * Math.sin(t * 5)));
      g.globalCompositeOperation = 'source-over';
      const k = Math.max(0, Math.min(1, (z.p - 0.1) / 0.15));      // 成形瞬間鎖鏈從外圈收緊，之後淡淡留著
      if (ch) H.disc(g, ch, z.x, z.y, z.r * (0.95 - 0.4 * ease(k)) * (1 + 0.03 * Math.sin(t * 7)), -t * 0.25, f * (0.95 - 0.55 * k));
    },
    ss_jmark(g, z, t, H) {              // 光柱審判：落點的十字審判印
      const im = H.FXS.ss_judgemark; if (!im) return;
      const k = ease(Math.min(1, z.p * 3));
      g.globalCompositeOperation = 'lighter'; H.disc(g, im, z.x, z.y, z.r * (0.4 + 0.75 * k), z.aux * 0.7, Math.min(1, (1 - z.p) * 2.2));
    },
    tk_burstfx(g, z, t, H) {            // 鬼火齊放：電路故障環炸開
      const im = H.FXS.tk_glitchring; if (!im) return;
      const k = ease(Math.min(1, z.p * 1.6)), f = Math.min(1, (1 - z.p) * 2.5);
      g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 3; i++) { const jx = (hsh(Math.floor(t * 20) + i * 7) - 0.5) * 12 * (i ? 1 : 0); H.disc(g, im, z.x + jx, z.y - 18, z.r * (0.35 + 0.85 * k) * (1 - i * 0.06), i * 0.3, f * (i ? 0.35 : 0.95)); }
    },
    tk_hole(g, z, t, H) {               // 雙子黑洞：像素數位漩渦
      const im = H.FXS.tk_vortex; if (!im) return;
      const f = fin(z.p, 10, 10), end = z.p > 0.9 ? (z.p - 0.9) * 10 : 0;
      H.disc(g, im, z.x, z.y, z.r * (0.92 - 0.15 * end), -t * 2.2, f * 0.85);
      g.globalCompositeOperation = 'lighter'; H.disc(g, im, z.x, z.y, z.r * 0.62, t * 3.4, f * 0.4);
      g.fillStyle = '#3dff8a';
      for (let i = 0; i < 14; i++) {      // 被吸進去的像素塊
        const q = (t * 0.9 + hsh(i + z.aux * 31)) % 1, a = i * 2.39996 + q * 4 + t * 0.6, d = z.r * (1 - q) * 1.05, s = 3 + 5 * (1 - q);
        g.globalAlpha = f * (0.3 + 0.6 * q); g.fillRect(z.x + Math.cos(a) * d - s / 2, z.y + Math.sin(a) * d * 0.86 - s / 2, s, s);
      }
      if (end > 0) { g.globalAlpha = end * 0.5; g.fillStyle = '#b8ffd4'; g.beginPath(); g.ellipse(z.x, z.y, z.r * 0.8, z.r * 0.69, 0, 0, H.TAU); g.fill(); }
    },
    hjm_kata(g, z, t, H) {              // 雙槍亂舞：腳下一格一格跳轉的槍火環（漫畫分格感）
      const im = H.FXS.hjm_gunkata; if (!im) return;
      const step = Math.floor(t * 14), f = fin(z.p, 10, 8);
      H.disc(g, im, z.x, z.y - 8, z.r * (0.96 + 0.08 * (step % 2)), step * 0.55, f * 0.9);
    },
    hjm_rain(g, z, t, H) {              // 子彈雨：黑白網點標靶區
      const im = H.FXS.hjm_raintarget; if (!im) return;
      const k = ease(Math.min(1, z.p / 0.2));
      H.disc(g, im, z.x, z.y, z.r * (1.25 - 0.25 * k), 0, fin(z.p, 8, 6) * 0.85);
    },
    wc_ripple(g, z, t, H) {             // 迴旋刃環：冥河水紋向外擴散
      const im = H.FXS.wc_ripple; if (!im) return;
      const k = ease(z.p);
      g.globalCompositeOperation = 'lighter'; H.disc(g, im, z.x, z.y - 6, z.r * (0.35 + 0.95 * k), z.aux ? 0.4 : 0, Math.min(1, (1 - z.p) * 1.8));
    },
    wc_array(g, z, t, H) {              // 千刃陣：腳下的冥河漩渦
      const im = H.FXS.wc_arraycircle; if (!im) return;
      const f = fin(z.p, 8, 12);
      H.disc(g, im, z.x, z.y - 10, z.r * (0.9 + 0.1 * Math.min(1, z.p * 10)), t * 2.4, f * 0.6);
      g.globalCompositeOperation = 'lighter'; H.disc(g, im, z.x, z.y - 10, z.r * 0.55, -t * 3.5, f * 0.25);
    },
    mou_quake(g, z, t, H) {             // 鐵蹄踐踏：蹄印裂地＋塵土衝擊環（aux 3 = 最後一下）
      const cr = H.FXS.mou_crack, du = H.FXS.mou_dust, k = ease(Math.min(1, z.p * 1.8)), big = z.aux === 3;
      if (cr) H.disc(g, cr, z.x, z.y, z.r * (big ? 0.6 : 0.42) * (0.7 + 0.3 * k), z.aux * 1.3, Math.min(1, (1 - z.p) * 2) * 0.85);
      if (du) H.disc(g, du, z.x, z.y, z.r * (0.4 + 0.7 * k), z.aux * 0.9, Math.min(1, (1 - z.p) * 1.6) * 0.7);
    },
    mou_pad(g, z, t, H) {               // 架設砲台：落地的鋼製底座
      const im = H.FXS.mou_deploy; if (!im) return;
      const drop = ease(Math.min(1, z.p * 25)), f = Math.min(1, (1 - z.p) * 30);
      H.disc(g, im, z.x, z.y, z.r * (1.5 - 0.5 * drop), 0, f * 0.9);
    },
  },
  beam: {
    yz_fan(g, z, t, H) {                // 鎮壓彈幕：前方扇形槍口爆焰
      const im = H.FXS.yz_fanblast; if (!im) return;
      const k = ease(Math.min(1, z.p * 3)), f = Math.min(1, (1 - z.p) * 2.2);
      g.globalAlpha = f; strip(g, im, z.x, z.y, z.a, z.len * (0.5 + 0.5 * k), z.w * (0.4 + 0.6 * k), -10);
    },
    tk_link(g, z, t, H) {               // 駭入：從 TK 連到敵人的綠色資料流
      const im = H.FXS.tk_dataline; if (!im) return;
      const k = Math.min(1, z.p * 4), f = Math.min(1, (1 - z.p) * 2.5), j = (hsh(Math.floor(t * 24) + z.aux) - 0.5) * 6;
      g.globalCompositeOperation = 'lighter'; g.globalAlpha = f; strip(g, im, z.x, z.y + j, z.a, Math.max(1, z.len * k), z.w);
    },
    hjm_trail(g, z, t, H) {             // 連環翻滾：漫畫速度線殘影＋起點的煙霧（aux 1 = 第二段，鏡像）
      const im = H.FXS.hjm_rolltrail, pf = H.FXS.hjm_poof, k = Math.min(1, z.p / 0.4), f = Math.min(1, (1 - z.p) * 2.2);
      if (im) { g.save(); g.translate(z.x, z.y); g.rotate(z.a); if (z.aux) g.scale(1, -1); g.globalAlpha = f; g.drawImage(im, -20, -z.w / 2, z.len * k + 40, z.w); g.restore(); }
      if (pf) { g.globalAlpha = Math.min(1, (1 - z.p) * 1.6); sprite(g, pf, z.x, z.y + 4, 58 * (0.6 + 0.6 * ease(z.p))); }
    },
    mou_launch(g, z, t, H) {            // 集束火箭：發射時的大片火焰與濃煙
      const im = H.FXS.mou_launch; if (!im) return;
      const k = ease(Math.min(1, z.p * 2.5)), f = Math.min(1, (1 - z.p) * 1.8);
      g.globalAlpha = f; strip(g, im, z.x, z.y, z.a, z.len * (0.45 + 0.55 * k), z.w * (0.5 + 0.5 * k), -14);
    },
  },
  over: {
    yz_drop(g, z, t, H) {               // 呼叫砲擊：砲彈從天而降，落地爆炸
      if (!z.on) {
        const im = H.FXS.yz_shelldrop; if (!im || z.dp < 0.45) return;
        const q = (z.dp - 0.45) / 0.55, h = 210, w = h * im.width / im.height, oy = -(1 - q * q) * 520;
        g.globalAlpha = Math.min(1, q * 4); g.drawImage(im, z.x - w / 2, z.y + oy - h, w, h); return;
      }
      const im = H.FXS.yz_blast; if (!im) return;
      const d = z.aux / 100, q = Math.max(0, Math.min(1, (z.p * (d + 0.6) - d) / 0.6));      // aux = 延遲（百分之一秒），區域總長 = 延遲 + 0.6 秒
      H.disc(g, im, z.x, z.y - 10, z.r * (0.35 + 0.45 * ease(Math.min(1, q * 3))), z.id, Math.min(1, (1 - q) * 2.6) * 0.9);
    },
    ss_pillar(g, z, t, H) {             // 光柱審判：深紅金光柱從天劈下
      const im = H.FXS.ss_pillar; if (!im) return;
      const drop = ease(Math.min(1, z.p / 0.18)), f = Math.min(1, (1 - z.p) * 2.6), h = 400, w = h * im.width / im.height * (1.15 - 0.25 * drop);
      g.globalAlpha = f; g.drawImage(im, z.x - w / 2, z.y + 18 - h * drop, w, h * drop);
      if (z.p < 0.2) { g.globalCompositeOperation = 'lighter'; g.globalAlpha = (0.2 - z.p) * 4; g.fillStyle = '#ffe1a8'; g.fillRect(z.x - w * 0.12, z.y - h, w * 0.24, h + 18); }
    },
    tk_lock(g, z, t, H) {               // 駭入：被駭敵人頭上的鎖定框
      const im = H.FXS.tk_hacklock; if (!im) return;
      const k = ease(Math.min(1, z.p * 12)), blink = z.p > 0.8 && Math.sin(t * 30) < 0 ? 0.35 : 1, jx = z.p < 0.08 ? (hsh(Math.floor(t * 40)) - 0.5) * 10 : 0;
      g.globalAlpha = blink; sprite(g, im, z.x + jx, z.y - z.r - 30, (z.r * 2 + 26) * (1.8 - 0.8 * k));
    },
    hjm_drops(g, z, t, H) {             // 子彈雨：從天而降的金色子彈
      const im = H.FXS.hjm_dropround; if (!im) return;
      const f = Math.min(1, (1 - z.p) * 6), h = 120, w = h * im.width / im.height;
      for (let i = 0; i < 9; i++) {
        const q = (t * 2.6 + hsh(i * 3.1 + z.aux)) % 1, a = hsh(i + Math.floor(t * 2.6 + hsh(i * 3.1 + z.aux)) * 9.7) * H.TAU, d = Math.sqrt(hsh(i * 5.3 + Math.floor(t * 2.6 + hsh(i * 3.1 + z.aux)))) * z.r;
        const x = z.x + Math.cos(a) * d, y = z.y + Math.sin(a) * d * 0.86;
        g.globalAlpha = f * Math.min(1, q * 4); g.drawImage(im, x - w / 2, y - h - (1 - q) * 360, w, h);
      }
    },
    wc_mark(g, z, t, H) {               // 追魂刃：目標頭上浮現的魂印
      const im = H.FXS.wc_soulmark; if (!im) return;
      const k = ease(Math.min(1, z.p * 5));
      g.globalAlpha = Math.min(1, (1 - z.p) * 2.5); sprite(g, im, z.x, z.y - z.r - 26 - z.p * 16, 52 * (1.5 - 0.5 * k));
    },
    mou_turret(g, z, t, H) {            // 架設砲台：蓋在借用坦克圖上的專屬砲台
      const im = H.FXS.mou_turret; if (!im) return;
      const drop = ease(Math.min(1, z.p * 25)), w = 84, h = w * im.height / im.width;
      g.globalAlpha = Math.min(1, z.p * 40, (1 - z.p) * 30); g.drawImage(im, z.x - w / 2, z.y + 8 - h - (1 - drop) * 160, w, h);
      if (Math.sin(t * 6) > 0.6) { g.globalCompositeOperation = 'lighter'; g.fillStyle = 'rgba(255,70,50,.5)'; g.beginPath(); g.arc(z.x, z.y + 8 - h * 0.92, 7, 0, H.TAU); g.fill(); }
    },
  },
};
