// 全服共同推進的進度（第 6 項）。跟帳號放在同一個 Durable Object（SQLite），不另外開資料庫。
//
// 規則（2026-12 定案）：
//   - 開服時區域一～三開放。之後「前線」一次往前推一區。
//   - 每個開放中、還沒被攻克的區域有一條全服進度條：任何玩家在這區通關都會加進度（首領關加得多、難度越高加越多）。
//     同一個人同一天在同一區貢獻越多，之後的加成越少，進度條反映的是「很多人一起打」。
//   - 進度條滿了，這區的區域首領才能挑戰；第一支打倒它的隊伍就是首次攻克，名字記下來（之後刻在紀念碑上）。
//   - 前線那一區被攻克後，下一區開放，但距離上一次開放至少要隔一週（開放節奏）。
//   - 進度條的需求量隨開放天數慢慢降低（每天 -5%，最低 30%），人少時也推得動。
//   - 進度到 25%、50%、75%、滿了、被攻克、新區域開放，都會通知大廳裡的所有人。
// 測試環境用 wrangler.toml 的 WORLD_FAST 把「一週」縮成幾分鐘、需求量調小，方便實測；正式環境不設。
const REGIONS = 10, FIRST_OPEN = 3;
const GOAL_PTS = { survive: 1, hunt: 1.5, boss: 2, final: 3 };
const DIFF_MUL = [1, 1.3, 1.6];
const DON = { pts: 0.6, ptsCap: 0.5, weak: 0.01, weakMax: 0.3, perDay: 5 };      // 跟 src/data/supply.js 的 DONATE 一致
const NAMES = ['', '下城區', '區域二', '區域三', '區域四', '區域五', '區域六', '區域七', '區域八', '區域九', '區域十'];

export class World {
  constructor(ctx, env) {
    this.ctx = ctx; this.env = env;
    const fast = !!(env && env.WORLD_FAST);
    this.cfg = fast
      ? { gap: 10 * 60e3, day: 10 * 60e3 / 7, need: 12, clearGapSec: 5 }        // 測試：一週＝10 分鐘、進度條 12 點
      : { gap: 7 * 86400e3, day: 86400e3, need: 400, clearGapSec: 60 };
    const sql = ctx.storage.sql;
    sql.exec(`CREATE TABLE IF NOT EXISTS world_region (id INTEGER PRIMARY KEY, opened INTEGER NOT NULL, pts REAL NOT NULL DEFAULT 0, mile INTEGER NOT NULL DEFAULT 0, conquered INTEGER, team TEXT)`);
    try { sql.exec('ALTER TABLE world_region ADD COLUMN sup INTEGER NOT NULL DEFAULT 0'); } catch (e) { /* 已經有了 */ }
    sql.exec(`CREATE TABLE IF NOT EXISTS world_don (id TEXT PRIMARY KEY, day INTEGER NOT NULL, n INTEGER NOT NULL)`);
    sql.exec(`CREATE TABLE IF NOT EXISTS world_contrib (region INTEGER NOT NULL, id TEXT NOT NULL, name TEXT NOT NULL, total REAL NOT NULL, day INTEGER NOT NULL, today REAL NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (region, id))`);
  }
  rows() { return this.ctx.storage.sql.exec('SELECT * FROM world_region ORDER BY id').toArray(); }
  need(r, now) { const days = Math.max(0, (now - r.opened) / this.cfg.day); return Math.max(1, Math.round(this.cfg.need * Math.max(0.3, 1 - 0.05 * days))); }
  // 開服第一次被讀取時建立區域一～三；之後每次讀取順便檢查「該不該開下一區」
  tick(now) {
    const sql = this.ctx.storage.sql;
    let rs = this.rows();
    if (!rs.length) { for (let i = 1; i <= FIRST_OPEN; i++) sql.exec('INSERT INTO world_region (id, opened) VALUES (?, ?)', i, now); rs = this.rows(); }
    const front = rs[rs.length - 1], last = Math.max(...rs.map((r) => r.opened));
    if (front.conquered && front.id < REGIONS && now >= last + this.cfg.gap) {
      sql.exec('INSERT INTO world_region (id, opened) VALUES (?, ?)', front.id + 1, now);
      this.news(`前線推進！${NAMES[front.id + 1]}的黑霧散開了，現在可以進入`, 'open');
      rs = this.rows();
    }
    return rs;
  }
  state(now) {
    const rs = this.tick(now), sql = this.ctx.storage.sql, front = rs[rs.length - 1], last = Math.max(...rs.map((r) => r.opened));
    return {
      now, gap: this.cfg.gap, front: front.id, total: REGIONS,
      nextAt: front.id < REGIONS ? last + this.cfg.gap : null,      // 最快什麼時候能開下一區（還要前線那區被攻克）
      regions: rs.map((r) => ({
        id: r.id, opened: r.opened, pts: Math.round(r.pts * 10) / 10, need: this.need(r, now), conquered: r.conquered || null, team: r.team ? JSON.parse(r.team) : [], sup: r.sup | 0, weak: this.weak(r),
        top: sql.exec('SELECT name, total FROM world_contrib WHERE region = ? ORDER BY total DESC LIMIT 5', r.id).toArray().map((c) => ({ name: c.name, pts: Math.round(c.total * 10) / 10 })),
      })),
    };
  }
  clear(me, body, now) {
    const rs = this.tick(now), id = body.region | 0, r = rs.find((x) => x.id === id), goal = GOAL_PTS[body.goal] ? body.goal : 'survive', diff = Math.max(0, Math.min(2, body.diff | 0));
    if (!r || r.conquered) return { ok: true, added: 0 };      // 已經攻克或還沒開放：不加進度
    const sql = this.ctx.storage.sql, day = Math.floor(now / this.cfg.day);
    const c = sql.exec('SELECT * FROM world_contrib WHERE region = ? AND id = ?', id, me.id).toArray()[0];
    const today = c && c.day === day ? c.today : 0;
    const k = today < 20 ? 1 : today < 50 ? 0.5 : 0.1;          // 同一天貢獻越多，之後加得越少
    const add = GOAL_PTS[goal] * DIFF_MUL[diff] * k;
    sql.exec('INSERT OR REPLACE INTO world_contrib (region, id, name, total, day, today, at) VALUES (?, ?, ?, ?, ?, ?, ?)', id, me.id, me.name || '玩家', (c ? c.total : 0) + add, day, today + add, now);
    const pts = r.pts + add, need = this.need(r, now), pct = Math.min(100, Math.floor(pts / need * 100)), mile = [25, 50, 75, 100].filter((m) => pct >= m).pop() || 0;
    sql.exec('UPDATE world_region SET pts = ?, mile = ? WHERE id = ?', pts, Math.max(mile, r.mile), id);
    if (mile > r.mile) this.news(mile === 100 ? `${NAMES[id]}的全服進度滿了！區域首領現在可以挑戰` : `${NAMES[id]}的全服進度到 ${mile}%`, mile === 100 ? 'full' : 'mile');
    return { ok: true, added: Math.round(add * 10) / 10, pts: Math.round(pts * 10) / 10, need };
  }
  // 第 11 項：捐補給給前線。每個補給加一點全服進度（跟通關一樣記在貢獻裡）、並削弱這區的區域首領（最多 −30% 血量）。
  // 每人每天最多捐 5 個（補給在玩家存檔裡，伺服器驗不到，所以靠每日上限擋灌水）
  weak(r) { return Math.min(DON.weakMax, (r.sup | 0) * (this.env && this.env.WORLD_FAST ? 0.05 : DON.weak)); }
  donate(me, body, now) {
    const rs = this.tick(now), id = body.region | 0, r = rs.find((x) => x.id === id), sql = this.ctx.storage.sql;
    if (!r) return { ok: false, error: 'not_open' };
    if (r.conquered) return { ok: false, error: 'conquered' };
    if (!/^[a-z0-9_]{1,12}$/.test(String(body.sup || ''))) return { ok: false, error: 'bad_sup' };
    const day = Math.floor(now / this.cfg.day), d = sql.exec('SELECT * FROM world_don WHERE id = ?', me.id).toArray()[0], n = d && d.day === day ? d.n : 0;
    if (n >= DON.perDay) return { ok: false, error: 'daily_limit', left: 0 };
    sql.exec('INSERT OR REPLACE INTO world_don (id, day, n) VALUES (?, ?, ?)', me.id, day, n + 1);
    const c = sql.exec('SELECT * FROM world_contrib WHERE region = ? AND id = ?', id, me.id).toArray()[0], cd = Math.floor(now / this.cfg.day), today = c && c.day === cd ? c.today : 0;
    sql.exec('INSERT OR REPLACE INTO world_contrib (region, id, name, total, day, today, at) VALUES (?, ?, ?, ?, ?, ?, ?)', id, me.id, me.name || '玩家', (c ? c.total : 0) + add, cd, today + add, now);
    const need0 = this.need(r, now), add = (r.sup | 0) * DON.pts < need0 * DON.ptsCap ? DON.pts : 0;      // 捐贈最多只能推滿進度條的一半，其餘要靠打關卡
    const pts = r.pts + add, need = need0, pct = Math.min(100, Math.floor(pts / need * 100)), mile = [25, 50, 75, 100].filter((m) => pct >= m).pop() || 0;
    sql.exec('UPDATE world_region SET pts = ?, mile = ?, sup = sup + 1 WHERE id = ?', pts, Math.max(mile, r.mile), id);
    if (mile > r.mile) this.news(mile === 100 ? `${NAMES[id]}的全服進度滿了！區域首領現在可以挑戰` : `${NAMES[id]}的全服進度到 ${mile}%`, mile === 100 ? 'full' : 'mile');
    const sup = (r.sup | 0) + 1;
    if (sup % 25 === 0) this.news(`大家已經捐了 ${sup} 份補給給${NAMES[id]}的前線，區域首領變弱了！`, 'mile');
    return { ok: true, added: add, left: DON.perDay - n - 1, sup, weak: this.weak({ sup }), pts: Math.round(pts * 10) / 10, need };
  }
  // 打倒區域首領：進度條要先滿。第一個回報的人算首次攻克，兩分鐘內同隊的隊友回報也一起刻名（最多 4 人）
  conquer(me, body, now) {
    const rs = this.tick(now), id = body.region | 0, r = rs.find((x) => x.id === id), sql = this.ctx.storage.sql;
    if (!r) return { ok: false, error: 'not_open' };
    if (r.conquered) {
      const team = r.team ? JSON.parse(r.team) : [];
      if (now - r.conquered < 120e3 && team.length < 4 && !team.includes(me.name)) { team.push(me.name || '玩家'); sql.exec('UPDATE world_region SET team = ? WHERE id = ?', JSON.stringify(team), id); return { ok: true, first: true }; }
      return { ok: true, first: false };
    }
    if (r.pts < this.need(r, now)) return { ok: false, error: 'not_full' };
    sql.exec('UPDATE world_region SET conquered = ?, team = ? WHERE id = ?', now, JSON.stringify([me.name || '玩家']), id);
    this.news(`${me.name || '玩家'} 的隊伍打倒了${NAMES[id]}的區域首領！${NAMES[id]}已被攻克`, 'conquer');
    this.tick(now);
    return { ok: true, first: true };
  }
  // 通知大廳：交給大廳房間廣播（很少發生，用量可忽略）
  news(text, kind) {
    if (this.onNews) { this.onNews(text, kind); return; }      // 第 15 項：送給所有頻道
    try { const lb = this.env.LOBBY.get(this.env.LOBBY.idFromName('main')); this.ctx.waitUntil(lb.fetch('https://lobby/news', { method: 'POST', body: JSON.stringify({ text, kind }) }).catch(() => {})); } catch (e) { /* 大廳沒開也沒關係 */ }
  }
}
