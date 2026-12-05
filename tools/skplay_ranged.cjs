// 瀏覽器實測：遠攻七隻的 21 招分支技能（node tools/skplay_ranged.cjs，伺服器開在 8081）
const { chromium } = require('playwright');
const URL = 'http://localhost:8081/';
const LIST = [['enjidou', 0], ['enjidou', 1], ['enjidou', 2], ['yingzhang', 0], ['yingzhang', 1], ['yingzhang', 2], ['shenshen', 0], ['shenshen', 1], ['shenshen', 2],
  ['tk', 0], ['tk', 1], ['tk', 2], ['hajimi', 0], ['hajimi', 1], ['hajimi', 2], ['wangchuan', 0], ['wangchuan', 1], ['wangchuan', 2], ['moumou', 0], ['moumou', 1], ['moumou', 2]];
(async () => {
  const b = await chromium.launch({ proxy: { server: process.env.HTTPS_PROXY, bypass: 'localhost,127.0.0.1' } });
  const errs = [];
  const pg = await (await b.newContext({ viewport: { width: 1280, height: 720 }, ignoreHTTPSErrors: true })).newPage();
  pg.on('pageerror', (e) => errs.push(e.message)); pg.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errs.push(m.text()); });
  const home = async () => { await pg.goto(URL); await pg.waitForFunction(() => window.__app && window.__app.screens && window.__app.screens.cur === 'home', null, { timeout: 30000 }); };
  await home();
  for (const [c, bi] of LIST) {
    await pg.evaluate(async ([c, bi]) => {
      const { save } = await import('/src/core/save.js'); const { BRANCHES } = await import('/src/data/branches.js');
      save.data.char = c; save.testRank(true);
      save.data.branch[c] = BRANCHES[c].map((b, j) => b.nodes.map((n) => (j === bi ? n.max : 0))); delete (save.data.brSkill || {})[c]; save.write();
      const s = window.__app.session; await s.startHost(); s.select('1-1', 0); s.launch();
    }, [c, bi]);
    await pg.waitForFunction(() => window.__app.rt, null, { timeout: 20000 }); await pg.waitForTimeout(8000);
    const hud = await pg.evaluate(() => window.__app.hud.skill.name);
    await pg.keyboard.down('Space'); await pg.waitForTimeout(700); await pg.keyboard.up('Space'); await pg.waitForTimeout(500);
    const r = await pg.evaluate(() => { const p = window.__app.rt.world.players[0]; return { castN: p.castN, dmg: Math.round(p.stats.dmg), hp: Math.round(p.hp) }; });
    if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/rk_${c}_${bi}.png` });
    console.log(c.padEnd(10), bi, hud.padEnd(6, '　'), 'castN', r.castN, 'dmg', r.dmg);
    await home();
  }
  console.log('errors', errs.length, errs.slice(0, 5));
  await b.close();
})();
