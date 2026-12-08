// 大廳紀念碑旁的裝飾：攻克銅牌（亮起來的格子）＋全服獻的花（越多堆越滿）。跟人物一起依 y 排序畫。
import { FAC } from './lobbymap.js';
const COL = [['#ff6fa8', '#ffd1e3'], ['#ffd23c', '#fff3b0'], ['#ffffff', '#ffe9f2'], ['#b98cff', '#eadcff'], ['#ff8a3d', '#ffd9b8'], ['#7fd8ff', '#dff4ff']];
let cacheN = -1, spots = [];
function layout(n, cx, cy) {
  spots = [];
  for (let i = 0; i < n; i++) {
    const ring = i < 24 ? 0 : i < 48 ? 1 : 2, k = ring === 0 ? i : ring === 1 ? i - 24 : i - 48, cnt = ring === 2 ? 24 : 24;
    const a = Math.PI * (0.05 + 0.9 * ((k * 0.618 + ring * 0.31) % 1)), r = 118 + ring * 26 + ((i * 37) % 11);
    spots.push({ x: cx + Math.cos(a) * r * (k % 2 ? 1 : -1) * 0.95, y: cy - 12 + Math.sin(a) * r * 0.32 + (k % 2 ? 0 : 0), c: COL[(i * 7) % COL.length], s: 0.8 + ((i * 13) % 5) * 0.08 });
  }
  cacheN = n;
}
function bouquet(g, f, t) {
  const sw = Math.sin(t * 1.6 + f.x * 0.05) * 1.5;
  g.save(); g.translate(f.x, f.y); g.scale(f.s, f.s);
  g.fillStyle = 'rgba(26,20,48,.25)'; g.beginPath(); g.ellipse(4, 1, 13, 4, 0, 0, 6.283); g.fill();
  g.strokeStyle = '#4f8a3a'; g.lineWidth = 2;
  for (const d of [-6, 0, 6]) { g.beginPath(); g.moveTo(0, 0); g.lineTo(d + sw, -16); g.stroke(); }
  g.fillStyle = '#5fa046'; g.beginPath(); g.ellipse(-5, -6, 5, 2.4, -0.6, 0, 6.283); g.fill(); g.beginPath(); g.ellipse(5, -7, 5, 2.4, 0.6, 0, 6.283); g.fill();
  for (const [dx, dy] of [[-6, -17], [6, -18], [0, -22]]) { g.fillStyle = f.c[0]; g.beginPath(); g.arc(dx + sw, dy, 4.6, 0, 6.283); g.fill(); g.fillStyle = f.c[1]; g.beginPath(); g.arc(dx + sw, dy, 1.8, 0, 6.283); g.fill(); }
  g.fillStyle = '#f4ead8'; g.beginPath(); g.moveTo(-6, -4); g.lineTo(6, -4); g.lineTo(2, 4); g.lineTo(-2, 4); g.closePath(); g.fill();
  g.restore();
}
// st＝紀念碑資料（可能是 null）。回傳要排序的物件
export function memItems(st, t) {
  const m = FAC.find((f) => f.id === 'memorial'); if (!m || !st) return [];
  const n = Math.min(72, Math.round(6 * Math.log2(1 + (st.total || 0))));
  if (n !== cacheN) layout(n, m.x, m.y);
  const out = spots.map((f) => ({ y: f.y, draw: (g) => bouquet(g, f, t) }));
  // 底座前緣的 10 塊銅牌：攻克的會發亮
  const lit = new Set((st.plaques || []).map((p) => p.region));
  out.push({ y: m.y + 2, draw: (g) => {
    for (let i = 0; i < 10; i++) {
      const x = m.x - 72 + i * 16, y = m.y - 14 + Math.abs(i - 4.5) * -1.2, on = lit.has(i + 1);
      if (on) { g.fillStyle = `rgba(255,210,60,${0.25 + 0.15 * Math.sin(t * 2 + i)})`; g.beginPath(); g.arc(x, y, 9, 0, 6.283); g.fill(); }
      g.globalAlpha = on ? 1 : 0.45; g.fillStyle = on ? '#e9b949' : '#6b6670'; g.strokeStyle = on ? '#fff0b0' : '#3a3740'; g.lineWidth = 1; g.fillRect(x - 4, y - 3, 8, 6); g.strokeRect(x - 4, y - 3, 8, 6); g.globalAlpha = 1;
    }
  } });
  return out;
}
