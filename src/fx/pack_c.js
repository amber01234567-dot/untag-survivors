// 分支技能專屬特效 — 第 C 組。只改這個檔就好，種類會自動登錄（見 src/fx/index.js）。
// 繪製函式的 H = { FXS, disc, tinted, TAU, fx }；z / p 是快照裡的區域 / 子彈（z.p 為 0→1 的進度、z.r 半徑、z.a 角度、z.len 長度、z.aux 自訂整數）。
//
// 本組角色的主色與造型語言：
//   賴姐姐＝玫瑰粉＋白（醫療十字、愛心、心電圖）；毒針改成紫紅毒液
//   羊弟弟＝炭火橘紅＋炭黑（烤架、炭堆、火星、煙）
//   ALLEN ＝金色＋暗紅（蓮花、法輪、佛珠、梵文般的紋樣）
//   跳跳  ＝電光紫＋檸檬黃星星（普普風漫畫星爆、網點）
//   起秋  ＝氮氣藍火＋黑白賽車格（胎痕、速度線）
//   貓貓蟲＝戰術螢光綠全像 HUD＋紅色警示（準星、六角網格）

const io = (p, a, b) => Math.max(0, Math.min(1, p * a, (1 - p) * b));
const ease = (k) => 1 - (1 - k) * (1 - k);
const add = (g) => { g.globalCompositeOperation = 'lighter'; };
const norm = (g) => { g.globalCompositeOperation = 'source-over'; };
// 置中畫一張圖（寬度 w，高度依比例）
const spr = (g, im, x, y, w, rot, a) => {
  if (!im || a <= 0) return;
  const h = w * im.height / im.width;
  g.save(); g.translate(x, y); if (rot) g.rotate(rot); g.globalAlpha = Math.min(1, a); g.drawImage(im, -w / 2, -h / 2, w, h); g.restore(); g.globalAlpha = 1;
};
// 沿著區域角度畫一條長條圖（從起點往前延伸）
const strip = (g, im, z, L, h, a, back = 30) => {
  if (!im || a <= 0) return;
  g.save(); g.translate(z.x, z.y); g.rotate(z.a); g.globalAlpha = Math.min(1, a); g.drawImage(im, -back, -h / 2, L, h); g.restore(); g.globalAlpha = 1;
};
const glow = (g, x, y, r, col, a) => {
  if (a <= 0) return;
  const gr = g.createRadialGradient(x, y, 0, x, y, r);
  gr.addColorStop(0, col); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.save(); g.globalAlpha = Math.min(1, a); g.translate(x, y); g.scale(1, 0.86); g.translate(-x, -y); g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); g.restore(); g.globalAlpha = 1;
};

export default {
  proj: ['lj_needle', 'yd_skewer', 'al_bead', 'mm_drone', 'tt_shell'],
  zone: ['lj_ward', 'lj_venomburst', 'lj_adren', 'lj_adrenheart',
    'yd_feast', 'yd_coal', 'yd_coalboom', 'yd_lunge',
    'al_scatter', 'al_seal', 'al_vajra', 'al_vajrawave',
    'tt_fieldring', 'tt_poof', 'tt_land', 'tt_rocket', 'tt_fw',
    'qq_drift', 'qq_boost', 'qq_pit', 'qq_spin', 'qq_fire',
    'mm_squad', 'mm_emp', 'mm_lane', 'mm_lock'],
  sprites: ['lj_wardfield', 'lj_wardcross', 'lj_needle', 'lj_venomburst', 'lj_ecgring', 'lj_adrenheart',
    'yd_feastgrill', 'yd_feastpop', 'yd_coal', 'yd_coalboom', 'yd_lungetrail', 'yd_skewer',
    'al_bead', 'al_beadburst', 'al_sealmandala', 'al_sealchains', 'al_vajrabell', 'al_vajrawave',
    'tt_fieldring', 'tt_poof', 'tt_landstar', 'tt_bouncering', 'tt_fwburst', 'tt_fwrocket',
    'qq_nitrotrail', 'qq_boostburst', 'qq_pitpad', 'qq_pitflag', 'qq_spinring', 'qq_bluefire',
    'mm_drone', 'mm_squadhud', 'mm_empwave', 'mm_empnet', 'mm_reticle', 'mm_lane'],
  pspr: {
    lj_needle: ['lj_needle', 46, 'aim'],      // 致命注射：紫色毒液針
    yd_skewer: ['yd_skewer', 64, 'aim'],      // 疾風串刺：著火的烤肉串
    al_bead: ['al_bead', 30, 'spin'],         // 佛珠飛散：帶金色光環的佛珠
    mm_drone: ['mm_drone', 36, 'aim'],        // 自爆小隊：貓耳自爆無人機
  },
  projDraw: {
    tt_shell() {},                            // 煙火大會：子彈本身不畫，改由 tt_rocket 區域沿拋物線畫煙火
  },
  ground: {
    // ── 賴姐姐 ──
    lj_ward(g, z, t, H) {                     // 治療結界：粉紅醫療陣，邊緣隨心跳脈動
      const im = H.FXS.lj_wardfield; if (!im) return;
      const f = io(z.p, 12, 10), e = ease(Math.min(1, z.p * 8)), beat = Math.max(0, Math.sin(t * 6)) ** 4;
      glow(g, z.x, z.y, z.r, 'rgba(255,111,168,.22)', f);
      H.disc(g, im, z.x, z.y, z.r * e, t * 0.25, f * 0.55);
      add(g); H.disc(g, im, z.x, z.y, z.r * e * (1 + beat * 0.04), t * 0.25, f * 0.25 * beat);
    },
    lj_venomburst(g, z, t, H) {               // 致命注射：紫紅毒液向外濺開
      const im = H.FXS.lj_venomburst; if (!im) return;
      H.disc(g, im, z.x, z.y, z.r * (0.3 + 0.9 * ease(z.p)), z.id, (1 - z.p) * 1.8);
    },
    lj_adren(g, z, t, H) {                    // 腎上腺素：心電圖光環向外擴散
      const im = H.FXS.lj_ecgring; if (!im) return;
      add(g);
      H.disc(g, im, z.x, z.y, z.r * (0.2 + 0.9 * ease(z.p)), t * 1.2, io(z.p, 14, 2.2));
      H.disc(g, im, z.x, z.y, z.r * (0.1 + 0.6 * ease(z.p)), -t * 1.6, io(z.p, 14, 2.2) * 0.5);
    },
    // ── 羊弟弟 ──
    yd_feast(g, z, t, H) {                    // 滿漢全席：腳下翻出一座大烤架
      const im = H.FXS.yd_feastgrill; if (!im) return;
      const e = ease(Math.min(1, z.p * 5)), f = io(z.p, 12, 3.5);
      glow(g, z.x, z.y, z.r * 1.3, 'rgba(255,120,40,.35)', f);
      H.disc(g, im, z.x, z.y, z.r * e, z.id * 0.7 + z.p * 0.6, f);
    },
    yd_coal(g, z, t, H) {                     // 炭火圈：一堆堆燒紅的炭，快爆時越來越亮、抖動
      const im = H.FXS.yd_coal; if (!im) return;
      const f = Math.min(1, z.p * 10), hot = z.p, shake = z.p > 0.8 ? Math.sin(t * 70 + z.id) * 2.5 * (z.p - 0.8) * 5 : 0;
      add(g); glow(g, z.x, z.y, z.r * (1.1 + 0.5 * hot), `rgba(255,${(110 - hot * 60) | 0},30,.55)`, f * (0.5 + 0.5 * hot) * (0.85 + 0.15 * Math.sin(t * 13 + z.id)));
      norm(g); spr(g, im, z.x + shake, z.y - z.r * 0.35, z.r * (1.5 + 0.15 * hot), 0, f);
      if (z.p > 0.75) { add(g); spr(g, im, z.x + shake, z.y - z.r * 0.35, z.r * 1.6, 0, (z.p - 0.75) * 3 * (0.6 + 0.4 * Math.sin(t * 40))); }
      if (Math.random() < 0.06 && H.fx) H.fx.spark(z.x, z.y - z.r * 0.6, 1, '#ffb347', 60, 0.6, 2.5, true, -60);
    },
    yd_coalboom(g, z, t, H) {                 // 炭火圈：炭堆爆開
      const im = H.FXS.yd_coalboom; if (!im) return;
      H.disc(g, im, z.x, z.y, z.r * (0.35 + 0.9 * ease(z.p)), z.id, (1 - z.p) * 2);
    },
    // ── ALLEN ──
    al_scatter(g, z, t, H) {                  // 佛珠飛散：金色佛珠光輪向外推開
      const im = H.FXS.al_beadburst; if (!im) return;
      add(g); H.disc(g, im, z.x, z.y, z.r * (0.3 + 0.85 * ease(z.p)), t * 2, (1 - z.p) * 1.8);
    },
    al_seal(g, z, t, H) {                     // 縛魂陣：金色曼荼羅鋪在地上，每秒一次鎖鏈收緊
      const im = H.FXS.al_sealmandala, ch = H.FXS.al_sealchains; if (!im) return;
      const f = io(z.p, 25, 12), e = ease(Math.min(1, z.p * 10)), ph = (z.p * 5) % 1;
      g.fillStyle = `rgba(90,16,24,${0.15 * f})`; g.beginPath(); g.ellipse(z.x, z.y, z.r * e, z.r * e * 0.86, 0, 0, H.TAU); g.fill();
      H.disc(g, im, z.x, z.y, z.r * e, t * 0.35, f * 0.55);
      add(g); H.disc(g, im, z.x, z.y, z.r * e * 0.98, t * 0.35, f * 0.3 * (1 - ph));
      norm(g); if (ch) H.disc(g, ch, z.x, z.y, z.r * (1.2 - 0.25 * ease(Math.min(1, ph * 3))), -t * 0.2, f * (1 - ph) * 0.95);
    },
    al_vajrawave(g, z, t, H) {                // 金剛罩：蓮瓣震波把敵人推開
      const im = H.FXS.al_vajrawave; if (!im) return;
      add(g); H.disc(g, im, z.x, z.y, z.r * (0.3 + 0.95 * ease(z.p)), z.id, (1 - z.p) * 1.8);
    },
    // ── 跳跳 ──
    tt_fieldring(g, z, t, H) {                // 地雷陣：紫色雷區警戒圈
      const im = H.FXS.tt_fieldring; if (!im) return;
      H.disc(g, im, z.x, z.y, z.r * Math.min(1, 0.5 + z.p * 5), t * (z.aux ? -0.8 : 0.8), io(z.p, 10, 4) * 0.9);
    },
    tt_land(g, z, t, H) {                     // 連環跳：落地的漫畫星爆＋彈簧震波
      const im = H.FXS.tt_landstar, ring = H.FXS.tt_bouncering; if (!im) return;
      const e = ease(z.p);
      H.disc(g, im, z.x, z.y, z.r * (0.35 + 0.7 * e), z.id, (1 - z.p) * 2);
      if (ring) H.disc(g, ring, z.x, z.y, z.r * (0.5 + 0.75 * e), t * 3, (1 - z.p) * 1.3);
    },
    // ── 起秋 ──
    qq_boost(g, z, t, H) {                    // 雙段衝刺：氮氣點火的爆炸
      const im = H.FXS.qq_boostburst; if (!im) return;
      add(g); H.disc(g, im, z.x, z.y, z.r * (0.3 + 0.9 * ease(z.p)), z.id, (1 - z.p) * 2);
    },
    qq_pit(g, z, t, H) {                      // 補給站：黑白格的維修區地墊
      const im = H.FXS.qq_pitpad; if (!im) return;
      const f = io(z.p, 25, 15), e = ease(Math.min(1, z.p * 10)), pulse = (t * 0.8) % 1;
      H.disc(g, im, z.x, z.y, z.r * e, t * 0.15, f * 0.35);
      g.strokeStyle = `rgba(61,168,255,${0.6 * f * (1 - pulse)})`; g.lineWidth = 4; g.beginPath(); g.ellipse(z.x, z.y, z.r * (0.3 + 0.7 * pulse), z.r * (0.3 + 0.7 * pulse) * 0.86, 0, 0, H.TAU); g.stroke();
    },
    qq_spin(g, z, t, H) {                     // 火焰甩尾：一圈藍火胎痕高速旋轉
      const im = H.FXS.qq_spinring; if (!im) return;
      const f = io(z.p, 12, 4);
      H.disc(g, im, z.x, z.y, z.r * 1.15, t * 13, f);
      add(g); H.disc(g, im, z.x, z.y, z.r * 0.8, t * 9 + 1, f * 0.4);
    },
    qq_fire(g, z, t, H) {                     // 火焰甩尾：留在地上的氮氣藍火
      const im = H.FXS.qq_bluefire; if (!im) return;
      const f = io(z.p, 10, 6), fl = 1 + 0.08 * Math.sin(t * 17 + z.id * 1.7);
      add(g); glow(g, z.x, z.y, z.r * 1.1, 'rgba(61,168,255,.5)', f * 0.7);
      norm(g); spr(g, im, z.x, z.y - z.r * 0.4 * fl, z.r * 1.6 * fl, 0, f);
    },
    // ── 貓貓蟲 ──
    mm_squad(g, z, t, H) {                    // 自爆小隊：腳下展開無人機起飛的全像圈
      const im = H.FXS.mm_squadhud; if (!im) return;
      add(g); H.disc(g, im, z.x, z.y, z.r * (0.5 + 0.6 * ease(Math.min(1, z.p * 3))), t * 2.5, io(z.p, 12, 3) * 0.95);
    },
    mm_emp(g, z, t, H) {                      // 電磁網：脈衝環擴散，留下一面閃爍的電網
      const w = H.FXS.mm_empwave, n = H.FXS.mm_empnet; if (!w) return;
      add(g);
      if (n) H.disc(g, n, z.x, z.y, z.r * (0.6 + 0.4 * ease(Math.min(1, z.p * 2))), z.id, io(z.p, 4, 2.5) * (0.55 + 0.25 * Math.sin(t * 40)));
      H.disc(g, w, z.x, z.y, z.r * (0.15 + 0.95 * ease(z.p)), t * 3, (1 - z.p) * 1.8);
    },
    mm_lock(g, z, t, H) {                     // 地毯轟炸：每個落點的鎖定準星，一路收緊到命中
      const im = H.FXS.mm_reticle; if (!im) return;
      const k = Math.min(1, z.p * 1.25), blink = z.p > 0.75 ? (Math.sin(t * 45) > 0 ? 1 : 0.4) : 1;
      add(g); H.disc(g, im, z.x, z.y, z.r * (1.6 - 0.65 * ease(k)), -t * 3 + z.id, Math.min(1, z.p * 6) * blink);
    },
  },
  beam: {
    yd_lunge(g, z, t, H) {                    // 疾風串刺：火焰突刺的殘影
      const grow = Math.min(1, z.p / 0.4), f = Math.min(1, (1 - z.p) * 2.5);
      add(g); strip(g, H.FXS.yd_lungetrail, z, z.len * grow + 70, z.w, f);
    },
    qq_drift(g, z, t, H) {                    // 雙段衝刺：氮氣藍火＋胎痕（第二段更粗）
      const grow = Math.min(1, z.p / 0.32), f = Math.min(1, (1 - z.p) * 2.4);
      strip(g, H.FXS.qq_nitrotrail, z, z.len * grow + 60, z.w * (z.aux ? 1.25 : 1), f);
    },
    mm_lane(g, z, t, H) {                     // 地毯轟炸：沿瞄準方向的轟炸航道
      const im = H.FXS.mm_lane; if (!im) return;
      const grow = ease(Math.min(1, z.p * 6)), f = io(z.p, 10, 4) * 0.95;
      add(g); strip(g, im, z, z.len * grow, 56, f, -40);
    },
    tt_rocket(g, z, t, H) {                   // 煙火大會：煙火沿拋物線飛向落點
      const im = H.FXS.tt_fwrocket; if (!im) return;
      const q = z.p, H0 = 70, ca = Math.cos(z.a), sa = Math.sin(z.a);
      const x = z.x + ca * z.len * q, gy = z.y + sa * z.len * q, y = gy - Math.sin(q * Math.PI) * H0;
      const vx = ca * z.len, vy = sa * z.len - Math.cos(q * Math.PI) * Math.PI * H0;
      g.fillStyle = 'rgba(0,0,0,.3)'; g.beginPath(); g.ellipse(x, gy, 7, 3.5, 0, 0, H.TAU); g.fill();
      spr(g, im, x, y, z.aux ? 48 : 72, Math.atan2(vy, vx), Math.min(1, (1 - q) * 10 + 0.2));
      if (Math.random() < 0.4 && H.fx) H.fx.spark(x, y, 1, Math.random() < 0.5 ? '#ffe45a' : '#c08bff', 50, 0.35, 2.5);
    },
  },
  over: {
    lj_ward(g, z, t, H) {                     // 治療結界：結界裡不斷飄起的粉紅十字
      const im = H.FXS.lj_wardcross; if (!im) return;
      const f = io(z.p, 12, 10);
      for (let i = 0; i < 6; i++) {
        const q = (t * 0.45 + i / 6) % 1, a = i * 2.4 + z.id, d = z.r * (0.25 + 0.45 * ((i * 0.37) % 1));
        spr(g, im, z.x + Math.cos(a) * d, z.y + Math.sin(a) * d * 0.8 - q * 70, 24, 0, f * Math.sin(q * Math.PI) * 0.9);
      }
    },
    lj_adrenheart(g, z, t, H) {               // 腎上腺素：每位隊友頭上跳動的閃電愛心
      const im = H.FXS.lj_adrenheart; if (!im) return;
      const pop = ease(Math.min(1, z.p * 7)), beat = 1 + 0.22 * Math.max(0, Math.sin(t * 15)) ** 3;
      spr(g, im, z.x, z.y - 80 - z.p * 14, 50 * pop * beat, 0, io(z.p, 12, 4));
    },
    yd_feast(g, z, t, H) {                    // 滿漢全席：冒出一團香噴噴的蒸氣與食物
      const im = H.FXS.yd_feastpop; if (!im || z.p > 0.75) return;
      const k = z.p / 0.75;
      spr(g, im, z.x, z.y - 50 - k * 36, 120 * (0.6 + 0.55 * ease(k)), 0, io(k, 8, 2.5));
    },
    al_vajra(g, z, t, H) {                    // 金剛罩：金色大鐘罩住自己（4 秒）
      const im = H.FXS.al_vajrabell; if (!im) return;
      const drop = Math.min(1, z.p * 16), oy = (1 - drop * drop) * -120, f = io(z.p, 16, 5), wob = z.p < 0.09 ? Math.sin(t * 50) * 0.03 : 0;
      spr(g, im, z.x, z.y - 40 + oy, 140 * (1 + wob), 0, f * (0.6 + 0.08 * Math.sin(t * 5)));
      if (drop >= 1 && z.p < 0.12) { add(g); spr(g, im, z.x, z.y - 40, 144, 0, (0.12 - z.p) * 6); }
    },
    tt_poof(g, z, t, H) {                     // 起跳的漫畫煙團
      const im = H.FXS.tt_poof; if (!im) return;
      const w = z.r * 2.2 * (0.7 + 0.5 * ease(z.p));
      spr(g, im, z.x, z.y - w * im.height / im.width * 0.3 - z.p * 18, w, 0, (1 - z.p) * 1.6);
    },
    tt_fw(g, z, t, H) {                       // 煙火大會：落點炸開的大朵煙火
      const im = H.FXS.tt_fwburst; if (!im) return;
      add(g); spr(g, im, z.x, z.y - z.r * 0.25, z.r * 2.3 * (0.3 + 0.8 * ease(z.p)), z.id, (1 - z.p) * 1.7);
    },
    qq_pit(g, z, t, H) {                      // 補給站：中央插著的黑白格旗
      const im = H.FXS.qq_pitflag; if (!im) return;
      spr(g, im, z.x, z.y - 64 + Math.sin(t * 3) * 3, 80, Math.sin(t * 4) * 0.06, io(z.p, 25, 15) * 0.95);
    },
  },
};
