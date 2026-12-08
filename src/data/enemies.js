// 敵人資料。ai 對應 sim/enemy.js 的行為；sprite 對應 render/enemySprites.js。
// 清單順序即網路同步索引：新增敵人請加在最後面。
export const ENEMY_LIST = [];
export const ENEMIES = {};
const E = (id, def) => { def.id = id; def.idx = ENEMY_LIST.length; ENEMY_LIST.push(def); ENEMIES[id] = def; };

// 第一章：霓虹後巷
E('slime', { name: '垃圾史萊姆', hp: 14, speed: 62, dmg: 6, r: 13, xp: 1, ai: 'chase' });
E('bat', { name: '霓虹蝙蝠', hp: 8, speed: 120, dmg: 5, r: 10, xp: 1, ai: 'swarm', fly: true });
E('bag', { name: '毒垃圾袋', hp: 20, speed: 84, dmg: 11, r: 13, xp: 2, ai: 'exploder', boomR: 72 });
E('vending', { name: '故障販賣機', hp: 60, speed: 42, dmg: 9, r: 17, xp: 4, ai: 'shooter', proj: 'e_can', shotCd: 2.6, shotRange: 340, shotSpeed: 230 });
E('dog', { name: '機械野狗', hp: 30, speed: 80, dmg: 7, r: 14, xp: 3, ai: 'charger' });
// 第二章：地下格鬥城
E('thug', { name: '浣熊打手', hp: 30, speed: 80, dmg: 10, r: 13, xp: 2, ai: 'chase' });
E('chip', { name: '籌碼蟲', hp: 10, speed: 132, dmg: 6, r: 9, xp: 1, ai: 'swarm' });
E('brute', { name: '鐵鍊猩猩', hp: 180, speed: 50, dmg: 20, r: 21, xp: 8, ai: 'chase', kbRes: 0.8 });
E('shroom', { name: '毒氣菇', hp: 45, speed: 46, dmg: 10, r: 14, xp: 4, ai: 'shooter', proj: 'e_spore', shotCd: 2.8, shotRange: 320, shotSpeed: 190, shotCount: 3 });
E('ooze', { name: '分裂軟泥', hp: 70, speed: 60, dmg: 10, r: 17, xp: 4, ai: 'chase', split: 'oozelet', splitN: 3 });
E('oozelet', { name: '小軟泥', hp: 18, speed: 96, dmg: 6, r: 10, xp: 1, ai: 'chase' });
// 第三章：虛空數據城
E('glitch', { name: '故障體', hp: 55, speed: 92, dmg: 12, r: 14, xp: 3, ai: 'blink' });
E('bug', { name: '資料蟲', hp: 16, speed: 142, dmg: 7, r: 9, xp: 1, ai: 'swarm' });
E('sentry', { name: '防火牆哨兵', hp: 320, speed: 44, dmg: 24, r: 22, xp: 12, ai: 'chase', kbRes: 0.9 });
E('eye', { name: '監視之眼', hp: 70, speed: 70, dmg: 12, r: 14, xp: 5, ai: 'shooter', fly: true, proj: 'e_laser', shotCd: 2.4, shotRange: 380, shotSpeed: 330 });
E('virus', { name: '病毒炸彈', hp: 40, speed: 106, dmg: 16, r: 13, xp: 3, ai: 'exploder', boomR: 80 });
// 目標物
E('nest', { name: '巢穴', hp: 220, speed: 0, dmg: 0, r: 26, xp: 20, ai: 'nest', kbRes: 1, structure: true });
// 首領
E('golem', { name: '垃圾巨像', hp: 18000, speed: 58, dmg: 22, r: 44, xp: 300, ai: 'boss_golem', kbRes: 1, boss: true });
E('champ', { name: '鐵籠拳王', hp: 32000, speed: 72, dmg: 26, r: 40, xp: 400, ai: 'boss_champ', kbRes: 1, boss: true });
E('warden', { name: '核心守門者', hp: 46000, speed: 50, dmg: 28, r: 46, xp: 500, ai: 'boss_warden', kbRes: 1, boss: true, fly: true });
// 獎勵關的寶藏怪
E('goblin', { name: '運鈔黃鼠狼', hp: 60, speed: 150, dmg: 0, r: 13, xp: 3, ai: 'flee', coins: 12 });
// ── 第二批新增（一律加在最後，順序是網路同步索引） ──
E('conecrab', { name: '路錐寄居蟹', hp: 70, speed: 42, dmg: 9, r: 16, xp: 5, ai: 'chase', kbRes: 0.6 });
E('signghost', { name: '霓虹招牌鬼', hp: 40, speed: 64, dmg: 9, r: 14, xp: 4, ai: 'shooter', fly: true, proj: 'e_orb', shotCd: 3.3, shotRange: 320, shotSpeed: 185 });
E('roach', { name: '後巷蟑螂', hp: 6, speed: 150, dmg: 4, r: 8, xp: 1, ai: 'swarm' });
E('sandbag', { name: '沙包怪', hp: 240, speed: 46, dmg: 18, r: 19, xp: 9, ai: 'chase', kbRes: 0.85 });
E('dice', { name: '骰子炸彈', hp: 30, speed: 96, dmg: 15, r: 13, xp: 3, ai: 'exploder', boomR: 78 });
E('tire', { name: '輪胎怪', hp: 48, speed: 90, dmg: 12, r: 15, xp: 4, ai: 'charger' });
E('cursor', { name: '游標群', hp: 12, speed: 150, dmg: 6, r: 9, xp: 1, ai: 'swarm' });
E('popup', { name: '彈出視窗怪', hp: 80, speed: 56, dmg: 11, r: 16, xp: 5, ai: 'shooter', fly: true, proj: 'e_orb', shotCd: 2.6, shotRange: 340, shotSpeed: 210, shotCount: 2 });
E('trojan', { name: '木馬', hp: 130, speed: 54, dmg: 14, r: 18, xp: 6, ai: 'chase', split: 'bug', splitN: 4, kbRes: 0.4 });
// ── 第二系列：廢土荒野（第四～六章） ──
// 第四章：廢棄公路
E('tumble', { name: '風滾草怪', hp: 18, speed: 150, dmg: 8, r: 10, xp: 2, ai: 'swarm' });
E('lizard', { name: '變異蜥蜴', hp: 58, speed: 92, dmg: 13, r: 13, xp: 3, ai: 'chase' });
E('vulture', { name: '禿鷹', hp: 46, speed: 96, dmg: 12, r: 13, xp: 4, ai: 'shooter', fly: true, proj: 'e_orb', shotCd: 2.8, shotRange: 360, shotSpeed: 220 });
E('scrapbot', { name: '拾荒機器人', hp: 95, speed: 54, dmg: 13, r: 15, xp: 5, ai: 'shooter', proj: 'e_can', shotCd: 2.4, shotRange: 380, shotSpeed: 250, shotCount: 2 });
E('barrelbug', { name: '油桶蟲', hp: 42, speed: 108, dmg: 20, r: 13, xp: 3, ai: 'exploder', boomR: 86 });
E('cactus', { name: '仙人掌怪', hp: 300, speed: 46, dmg: 20, r: 19, xp: 10, ai: 'burst', kbRes: 0.85, proj: 'e_spore', shotCd: 4.2, shotSpeed: 170, shotCount: 8 });
// 第五章：沙塵峽谷
E('scorp', { name: '沙蠍', hp: 70, speed: 92, dmg: 15, r: 14, xp: 4, ai: 'charger' });
E('raider', { name: '拾荒豺狼', hp: 74, speed: 98, dmg: 15, r: 13, xp: 3, ai: 'chase' });
E('sandworm', { name: '沙蟲', hp: 90, speed: 84, dmg: 16, r: 15, xp: 5, ai: 'blink' });
E('mortar', { name: '砲龜', hp: 150, speed: 40, dmg: 20, r: 17, xp: 7, ai: 'lobber', kbRes: 0.6, shotCd: 3.6, shotRange: 460 });
E('dustling', { name: '沙塵精', hp: 20, speed: 158, dmg: 9, r: 10, xp: 2, ai: 'swarm', fly: true });
E('bison', { name: '鐵甲野牛', hp: 400, speed: 62, dmg: 26, r: 22, xp: 13, ai: 'charger', kbRes: 0.9 });
// 第六章：隕石坑
E('shard', { name: '隕石碎塊', hp: 26, speed: 160, dmg: 10, r: 10, xp: 2, ai: 'swarm', fly: true });
E('magma', { name: '熔岩史萊姆', hp: 120, speed: 66, dmg: 16, r: 17, xp: 5, ai: 'chase', split: 'magmalet', splitN: 3 });
E('magmalet', { name: '小熔岩', hp: 30, speed: 110, dmg: 10, r: 10, xp: 1, ai: 'chase' });
E('wreckdrone', { name: '殘骸無人機', hp: 100, speed: 78, dmg: 15, r: 14, xp: 6, ai: 'shooter', fly: true, proj: 'e_laser', shotCd: 2.3, shotRange: 400, shotSpeed: 340, shotCount: 2 });
E('crystal', { name: '水晶甲蟲', hp: 460, speed: 48, dmg: 24, r: 21, xp: 14, ai: 'burst', kbRes: 0.9, proj: 'e_orb', shotCd: 3.8, shotSpeed: 180, shotCount: 10 });
E('radrat', { name: '輻射鼠', hp: 55, speed: 128, dmg: 24, r: 12, xp: 4, ai: 'exploder', boomR: 92 });
E('titanhand', { name: '機械殘肢', hp: 170, speed: 84, dmg: 20, r: 17, xp: 7, ai: 'charger', kbRes: 0.5 });
// 首領
E('rig', { name: '暴走聯結車', hp: 50000, speed: 70, dmg: 25, r: 48, xp: 600, ai: 'boss_rig', kbRes: 1, boss: true });
E('wormqueen', { name: '沙蟲女王', hp: 60000, speed: 56, dmg: 25, r: 46, xp: 700, ai: 'boss_wormqueen', kbRes: 1, boss: true });
E('colossus', { name: '隕星機神', hp: 72000, speed: 52, dmg: 26, r: 50, xp: 800, ai: 'boss_colossus', kbRes: 1, boss: true });
// ───── 第三系列：永凍冰原（冰屬性）─────
E('snowling', { name: '雪球怪', hp: 19, speed: 142, dmg: 8, r: 10, xp: 2, ai: 'swarm' });
E('frostwolf', { name: '雪狼', hp: 60, speed: 104, dmg: 13, r: 13, xp: 3, ai: 'chase' });
E('pengu', { name: '企鵝水兵', hp: 90, speed: 78, dmg: 18, r: 13, xp: 5, ai: 'charger', kbRes: 0.3 });
E('icecrab', { name: '冰晶蟹', hp: 72, speed: 58, dmg: 13, r: 14, xp: 4, ai: 'shooter', proj: 'e_ice', shotCd: 2.6, shotRange: 370, shotSpeed: 230 });
E('snowman', { name: '擲彈雪人', hp: 165, speed: 42, dmg: 20, r: 17, xp: 7, ai: 'lobber', kbRes: 0.6, shotCd: 3.4, shotRange: 450 });
E('captain', { name: '冰霜船長', hp: 74000, speed: 56, dmg: 27, r: 48, xp: 900, ai: 'boss_captain', kbRes: 1, boss: true });
E('icewalrus', { name: '冰甲海象', hp: 420, speed: 58, dmg: 26, r: 22, xp: 13, ai: 'charger', kbRes: 0.9 });
E('frostwisp', { name: '冰靈', hp: 44, speed: 112, dmg: 21, r: 13, xp: 3, ai: 'exploder', boomR: 90, fly: true });
E('snowowl', { name: '雪鴞', hp: 50, speed: 100, dmg: 13, r: 13, xp: 4, ai: 'shooter', fly: true, proj: 'e_ice', shotCd: 2.6, shotRange: 380, shotSpeed: 240 });
E('iceguard', { name: '冰甲衛兵', hp: 320, speed: 48, dmg: 21, r: 19, xp: 11, ai: 'burst', kbRes: 0.85, proj: 'e_ice', shotCd: 4.0, shotSpeed: 180, shotCount: 8 });
E('icegolem', { name: '冰晶巨像', hp: 72000, speed: 50, dmg: 28, r: 50, xp: 950, ai: 'boss_icegolem', kbRes: 1, boss: true });
E('icequeen', { name: '冰雪女王', hp: 74000, speed: 62, dmg: 29, r: 44, xp: 1000, ai: 'boss_icequeen', kbRes: 1, boss: true });
// ───── 第四系列：熔岩火山（火屬性）─────
E('ember', { name: '火星子', hp: 21, speed: 146, dmg: 9, r: 10, xp: 2, ai: 'swarm' });
E('lavalizard', { name: '熔岩蜥蜴', hp: 66, speed: 100, dmg: 14, r: 13, xp: 3, ai: 'chase' });
E('volturtle', { name: '火山龜', hp: 170, speed: 40, dmg: 21, r: 17, xp: 7, ai: 'lobber', kbRes: 0.6, shotCd: 3.4, shotRange: 460 });
E('bombbeetle', { name: '炸彈甲蟲', hp: 46, speed: 110, dmg: 22, r: 13, xp: 3, ai: 'exploder', boomR: 92 });
E('lavabull', { name: '熔岩蠻牛', hp: 76000, speed: 66, dmg: 29, r: 50, xp: 1050, ai: 'boss_lavabull', kbRes: 1, boss: true });
E('firebat', { name: '火蝙蝠', hp: 52, speed: 104, dmg: 13, r: 13, xp: 4, ai: 'shooter', fly: true, proj: 'e_fire', shotCd: 2.6, shotRange: 380, shotSpeed: 240 });
E('obgolem', { name: '黑曜石魔像', hp: 340, speed: 46, dmg: 22, r: 19, xp: 11, ai: 'burst', kbRes: 0.85, proj: 'e_fire', shotCd: 4.0, shotSpeed: 180, shotCount: 8 });
E('firepriest', { name: '火焰祭司', hp: 96, speed: 86, dmg: 17, r: 14, xp: 6, ai: 'blink' });
E('whelp', { name: '幼龍', hp: 430, speed: 62, dmg: 27, r: 21, xp: 13, ai: 'charger', kbRes: 0.85 });
E('obscorp', { name: '黑曜石巨蠍', hp: 70000, speed: 60, dmg: 30, r: 50, xp: 1100, ai: 'boss_obscorp', kbRes: 1, boss: true });
E('firedragon', { name: '炎龍', hp: 76000, speed: 58, dmg: 31, r: 56, xp: 1300, ai: 'boss_firedragon', kbRes: 1, boss: true });
// ───── 第五系列：瘴氣毒沼（毒屬性）─────
E('mudling', { name: '毒泥怪', hp: 22, speed: 144, dmg: 9, r: 10, xp: 2, ai: 'swarm' });
E('mosquito', { name: '沼澤蚊', hp: 50, speed: 122, dmg: 13, r: 12, xp: 3, ai: 'chase', fly: true });
E('toad', { name: '毒蟾蜍', hp: 175, speed: 40, dmg: 21, r: 17, xp: 7, ai: 'lobber', kbRes: 0.6, shotCd: 3.4, shotRange: 460 });
E('rotter', { name: '腐屍', hp: 300, speed: 50, dmg: 22, r: 18, xp: 9, ai: 'chase', kbRes: 0.7 });
E('bogfrog', { name: '沼澤巨蛙', hp: 68000, speed: 54, dmg: 31, r: 52, xp: 1250, ai: 'boss_bogfrog', kbRes: 1, boss: true });
E('sporeshroom', { name: '孢子菇', hp: 48, speed: 108, dmg: 23, r: 13, xp: 3, ai: 'exploder', boomR: 92 });
E('sporeflower', { name: '噴孢花', hp: 350, speed: 44, dmg: 23, r: 19, xp: 11, ai: 'burst', kbRes: 0.85, proj: 'e_spore', shotCd: 4.0, shotSpeed: 180, shotCount: 8 });
E('wraith', { name: '亡靈', hp: 100, speed: 88, dmg: 18, r: 14, xp: 6, ai: 'blink', fly: true });
E('skelarcher', { name: '骷髏射手', hp: 78, speed: 60, dmg: 14, r: 14, xp: 5, ai: 'shooter', proj: 'e_spore', shotCd: 2.4, shotRange: 400, shotSpeed: 260 });
E('sporemother', { name: '孢子母菇', hp: 64000, speed: 0, dmg: 32, r: 58, xp: 1300, ai: 'boss_sporemother', kbRes: 1, boss: true });
E('plaguelord', { name: '瘟疫領主', hp: 70000, speed: 62, dmg: 33, r: 48, xp: 1500, ai: 'boss_plaguelord', kbRes: 1, boss: true });
// ───── 第六系列：黃金神殿（金屬性：攻擊力較高）─────
E('coinling', { name: '金幣怪', hp: 23, speed: 146, dmg: 9, r: 10, xp: 2, ai: 'swarm' });
E('swordsman', { name: '持刀兵俑', hp: 72, speed: 98, dmg: 14, r: 13, xp: 3, ai: 'chase' });
E('crossbow', { name: '弓弩兵俑', hp: 76, speed: 56, dmg: 14, r: 14, xp: 4, ai: 'shooter', proj: 'e_gold', shotCd: 2.5, shotRange: 400, shotSpeed: 270 });
E('lionling', { name: '小石獅', hp: 110, speed: 78, dmg: 19, r: 14, xp: 5, ai: 'charger', kbRes: 0.4 });
E('stonelion', { name: '鎮殿石獅', hp: 64000, speed: 62, dmg: 33, r: 50, xp: 1500, ai: 'boss_stonelion', kbRes: 1, boss: true });
E('shieldman', { name: '持盾兵俑', hp: 330, speed: 50, dmg: 22, r: 18, xp: 9, ai: 'chase', kbRes: 0.8 });
E('dingmon', { name: '青銅鼎怪', hp: 185, speed: 40, dmg: 22, r: 17, xp: 7, ai: 'lobber', kbRes: 0.6, shotCd: 3.4, shotRange: 460 });
E('goldguard', { name: '金甲親衛', hp: 360, speed: 48, dmg: 24, r: 19, xp: 12, ai: 'burst', kbRes: 0.85, proj: 'e_gold', shotCd: 4.0, shotSpeed: 185, shotCount: 8 });
E('mimic', { name: '寶箱怪', hp: 60, speed: 112, dmg: 25, r: 14, xp: 4, ai: 'exploder', boomR: 96, coins: 2 });
E('general', { name: '兵俑將軍', hp: 68000, speed: 60, dmg: 34, r: 50, xp: 1600, ai: 'boss_general', kbRes: 1, boss: true });
E('emperor', { name: '黃金帝王', hp: 68000, speed: 70, dmg: 35, r: 56, xp: 1800, ai: 'boss_emperor', kbRes: 1, boss: true });
// ───── 第七系列：浮空風島（風屬性：移動較快）─────
E('windling', { name: '風精', hp: 22, speed: 150, dmg: 9, r: 10, xp: 2, ai: 'swarm', fly: true });
E('sparrow', { name: '山雀', hp: 56, speed: 118, dmg: 14, r: 12, xp: 3, ai: 'chase', fly: true });
E('kitemon', { name: '紙風箏怪', hp: 60, speed: 96, dmg: 14, r: 13, xp: 4, ai: 'shooter', fly: true, proj: 'e_wind', shotCd: 2.5, shotRange: 390, shotSpeed: 260 });
E('goat', { name: '山羊', hp: 130, speed: 80, dmg: 20, r: 15, xp: 6, ai: 'charger', kbRes: 0.5 });
E('thunderbird', { name: '風暴大鵬', hp: 66000, speed: 70, dmg: 35, r: 52, xp: 1800, ai: 'boss_thunderbird', kbRes: 1, boss: true, fly: true });
E('dandelion', { name: '蒲公英怪', hp: 50, speed: 110, dmg: 24, r: 13, xp: 3, ai: 'exploder', boomR: 94, fly: true });
E('millsoldier', { name: '風車兵', hp: 370, speed: 46, dmg: 24, r: 19, xp: 12, ai: 'burst', kbRes: 0.85, proj: 'e_wind', shotCd: 4.0, shotSpeed: 185, shotCount: 8 });
E('crowtengu', { name: '烏天狗', hp: 105, speed: 92, dmg: 19, r: 14, xp: 6, ai: 'blink', fly: true });
E('yamabushi', { name: '山伏僧', hp: 350, speed: 52, dmg: 23, r: 18, xp: 10, ai: 'chase', kbRes: 0.8 });
E('millgolem', { name: '風車巨怪', hp: 64000, speed: 54, dmg: 36, r: 56, xp: 1900, ai: 'boss_millgolem', kbRes: 1, boss: true });
E('tengu', { name: '大天狗', hp: 70000, speed: 74, dmg: 37, r: 46, xp: 2100, ai: 'boss_tengu', kbRes: 1, boss: true, fly: true });
E('tenguclone', { name: '天狗分身', hp: 1, speed: 0, dmg: 20, r: 40, xp: 0, ai: 'clone', kbRes: 1, fly: true });
// ───── 第八系列：巨岩峽谷（土屬性：較耐打）─────
E('pebble', { name: '碎石怪', hp: 24, speed: 144, dmg: 10, r: 10, xp: 2, ai: 'swarm' });
E('rocklizard', { name: '岩蜥', hp: 80, speed: 98, dmg: 15, r: 13, xp: 3, ai: 'chase' });
E('monkey', { name: '投石猴', hp: 150, speed: 60, dmg: 22, r: 15, xp: 6, ai: 'lobber', kbRes: 0.4, shotCd: 3.2, shotRange: 460 });
E('pangolin', { name: '穿山甲', hp: 150, speed: 80, dmg: 21, r: 15, xp: 6, ai: 'charger', kbRes: 0.6 });
E('rockturtle', { name: '岩甲巨龜', hp: 56000, speed: 50, dmg: 38, r: 58, xp: 2100, ai: 'boss_rockturtle', kbRes: 1, boss: true });
E('genin', { name: '下忍', hp: 110, speed: 94, dmg: 20, r: 13, xp: 6, ai: 'blink' });
E('shurinin', { name: '手裏劍忍者', hp: 90, speed: 62, dmg: 13, r: 13, xp: 5, ai: 'shooter', proj: 'e_rock', shotCd: 3.0, shotRange: 410, shotSpeed: 250 });
E('stonegolem', { name: '岩石魔像', hp: 460, speed: 44, dmg: 22, r: 20, xp: 13, ai: 'burst', kbRes: 0.9, proj: 'e_rock', shotCd: 4.6, shotSpeed: 185, shotCount: 6 });
E('haniwa', { name: '土偶', hp: 56, speed: 108, dmg: 26, r: 13, xp: 3, ai: 'exploder', boomR: 96 });
E('spiderling', { name: '小蜘蛛', hp: 26, speed: 150, dmg: 10, r: 10, xp: 2, ai: 'swarm' });
E('tsuchigumo', { name: '土蜘蛛', hp: 54000, speed: 64, dmg: 39, r: 56, xp: 2300, ai: 'boss_tsuchigumo', kbRes: 1, boss: true });
E('ninjamaster', { name: '忍軍頭領', hp: 56000, speed: 78, dmg: 40, r: 44, xp: 2500, ai: 'boss_ninjamaster', kbRes: 1, boss: true });
// ───── 第九系列：雷雲尖塔（雷屬性：打到會麻痺）─────
E('sparkball', { name: '電氣球', hp: 25, speed: 148, dmg: 10, r: 10, xp: 2, ai: 'swarm', fly: true });
E('weasel', { name: '雷鼬', hp: 78, speed: 124, dmg: 16, r: 12, xp: 3, ai: 'chase' });
E('drumkid', { name: '小鼓童', hp: 96, speed: 60, dmg: 16, r: 14, xp: 5, ai: 'shooter', proj: 'e_spark', shotCd: 2.4, shotRange: 400, shotSpeed: 270 });
E('lantern', { name: '提燈怪', hp: 58, speed: 110, dmg: 27, r: 13, xp: 3, ai: 'exploder', boomR: 96, fly: true });
E('raiju', { name: '雷獸', hp: 54000, speed: 84, dmg: 41, r: 50, xp: 2500, ai: 'boss_raiju', kbRes: 1, boss: true });
E('coilsentry', { name: '線圈哨兵', hp: 300, speed: 0, dmg: 22, r: 18, xp: 10, ai: 'burst', kbRes: 1, proj: 'e_spark', shotCd: 3.2, shotSpeed: 190, shotCount: 10 });
E('eeldragon', { name: '電鰻龍', hp: 120, speed: 96, dmg: 21, r: 14, xp: 6, ai: 'blink', fly: true });
E('drumwarrior', { name: '雷鼓武者', hp: 500, speed: 64, dmg: 29, r: 21, xp: 14, ai: 'charger', kbRes: 0.9 });
E('cloudsprite', { name: '雷雲精', hp: 150, speed: 70, dmg: 24, r: 15, xp: 7, ai: 'lobber', fly: true, shotCd: 3.0, shotRange: 470 });
E('mechguard', { name: '雷電機兵', hp: 56000, speed: 56, dmg: 42, r: 56, xp: 2700, ai: 'boss_mechguard', kbRes: 1, boss: true });
E('raijin', { name: '雷神', hp: 76000, speed: 72, dmg: 44, r: 52, xp: 4000, ai: 'boss_raijin', kbRes: 1, boss: true, fly: true });
// ───── 正式版區域一：下城區（Lv1–10）─────
// 小怪
E('r1drone', { name: '掃描無人機', hp: 8, speed: 115, dmg: 4, r: 11, xp: 1, ai: 'swarm', fly: true, tagHit: 1 });      // 撞到玩家會留下「標記」：受到的傷害 +20%
E('r1tagger', { name: '貼條機', hp: 22, speed: 55, dmg: 4, r: 13, xp: 2, ai: 'shooter', proj: 'e_tag', shotCd: 3.2, shotRange: 330, shotSpeed: 210, pHit: 'slow' });
E('r1cone', { name: '路錐兵', hp: 34, speed: 48, dmg: 8, r: 14, xp: 2, ai: 'chase', kbRes: 0.5 });
E('r1cat', { name: '亂碼野貓', hp: 6, speed: 150, dmg: 4, r: 10, xp: 1, ai: 'swarm' });
E('r1sign', { name: '招牌鬼', hp: 18, speed: 70, dmg: 6, r: 13, xp: 2, ai: 'chase', fly: true });
E('r1bag', { name: '垃圾袋怪', hp: 30, speed: 60, dmg: 7, r: 15, xp: 2, ai: 'chase', split: 'r1baglet', splitN: 2 });
E('r1baglet', { name: '小垃圾袋', hp: 10, speed: 95, dmg: 4, r: 10, xp: 1, ai: 'chase' });
E('r1chip', { name: '籌碼蟲', hp: 10, speed: 135, dmg: 5, r: 10, xp: 1, ai: 'swarm', coins: 2 });
E('r1riot', { name: '防暴機器警察', hp: 60, speed: 52, dmg: 9, r: 16, xp: 4, ai: 'chase', kbRes: 0.7, front: 0.65 });     // 正面盾：從前方打只吃 35%
// 精英（獨立的強怪，不是金色精英）
E('r1captain', { name: '執法隊長', hp: 420, speed: 70, dmg: 11, r: 19, xp: 18, ai: 'r1captain', kbRes: 0.85 });
E('r1bruiser', { name: '擂台打手', hp: 560, speed: 62, dmg: 18, r: 21, xp: 20, ai: 'r1bruiser', kbRes: 0.9, armor: 0.4 });
E('r1sniper', { name: '霓虹狙擊手', hp: 300, speed: 78, dmg: 15, r: 16, xp: 18, ai: 'r1sniper', kbRes: 0.6 });
// 首領
E('r1sweeper', { name: '清道夫', hp: 19000, speed: 62, dmg: 20, r: 46, xp: 300, ai: 'boss_r1sweeper', kbRes: 1, boss: true, aura: '#9dff3c', fxc: 1 });
E('r1cageking', { name: '籠中王', hp: 26000, speed: 74, dmg: 24, r: 44, xp: 400, ai: 'boss_r1cageking', kbRes: 1, boss: true, aura: '#ffc53d', fxc: 2 });
E('r1judge', { name: '審查官', hp: 34000, speed: 60, dmg: 26, r: 48, xp: 500, ai: 'boss_r1judge', kbRes: 1, boss: true, aura: '#ff2d86', fxc: 3 });
// ───── 正式版區域二：冷凍封存庫（Lv11–20，冰屬性：打到你會緩速）─────
// 小怪
E('r2drone', { name: '冷凍無人機', hp: 11, speed: 108, dmg: 4, r: 12, xp: 1, ai: 'swarm', fly: true, touchHit: 'slow' });      // 貼身噴冷氣：撞到會緩速
E('r2worker', { name: '霜凍工人', hp: 36, speed: 50, dmg: 8, r: 15, xp: 2, ai: 'r2row', kbRes: 0.6, front: 0.5 });          // 推著冷凍推車：正面吃一半
E('r2snowbot', { name: '雪球機器人', hp: 30, speed: 62, dmg: 7, r: 13, xp: 2, ai: 'r2roll', kbRes: 0.4 });                  // 滾動衝撞，越滾越大
E('r2crab', { name: '冰甲貨櫃蟹', hp: 74, speed: 44, dmg: 10, r: 17, xp: 4, ai: 'chase', kbRes: 0.75, shell: 0.65 });     // 背著貨櫃：左右兩側被打只吃 35%，從上下（側面）才打得痛
E('r2mite', { name: '冰晶蟲', hp: 7, speed: 138, dmg: 4, r: 9, xp: 1, ai: 'swarm', deathIce: 1 });                         // 死掉留下一小片冰面
E('r2ac', { name: '冷氣精', hp: 22, speed: 78, dmg: 7, r: 13, xp: 2, ai: 'blink', fly: true });
E('r2wolf', { name: '碎冰狼', hp: 28, speed: 122, dmg: 8, r: 13, xp: 2, ai: 'r2flank' });                                   // 成群從兩側包抄
E('r2snowman', { name: '條碼雪人', hp: 60, speed: 0, dmg: 9, r: 16, xp: 4, ai: 'lobber', kbRes: 1, shotCd: 3.6, shotRange: 440 });     // 原地不動的雪球砲台
// 精英
E('r2guard', { name: '冰甲守衛', hp: 720, speed: 58, dmg: 18, r: 22, xp: 22, ai: 'r2guard', kbRes: 0.9, armor: 0.45 });
E('r2priest', { name: '凍結祭司', hp: 430, speed: 64, dmg: 12, r: 18, xp: 20, ai: 'r2priest', kbRes: 0.6 });               // 替附近的怪上冰盾
E('r2summoner', { name: '冰霧召喚機', hp: 620, speed: 38, dmg: 12, r: 21, xp: 22, ai: 'r2summoner', kbRes: 0.9 });         // 持續吐出冰晶蟲
// 首領
E('r2foreman', { name: '冷凍主管', hp: 40000, speed: 60, dmg: 30, r: 50, xp: 600, ai: 'boss_r2foreman', kbRes: 1, boss: true, aura: '#6fd6ff', fxc: 4 });
E('r2indexer', { name: '霜晶索引者', hp: 44000, speed: 56, dmg: 32, r: 46, xp: 700, ai: 'boss_r2indexer', kbRes: 1, boss: true, fly: true, aura: '#b9a6ff', fxc: 5 });
E('r2keeper', { name: '封存者', hp: 62000, speed: 66, dmg: 34, r: 46, xp: 800, ai: 'boss_r2keeper', kbRes: 1, boss: true, aura: '#dff4ff', fxc: 7 });
E('r2statue', { name: '前代成員冰像', hp: 900, speed: 0, dmg: 0, r: 26, xp: 6, ai: 'r2statue', kbRes: 1, structure: true });   // 封存者召喚：打碎能救出前代成員、削弱封存者
// ───── 正式版區域三：焚化熔爐（Lv21–30，火屬性：打到你會燃燒）─────
// 小怪
E('r3fuel', { name: '燃料工人', hp: 34, speed: 56, dmg: 7, r: 15, xp: 2, ai: 'chase', deathFire: 1 });                         // 背著燃料桶：被打爆會炸開起火
E('r3box', { name: '輸送帶箱怪', hp: 26, speed: 92, dmg: 7, r: 14, xp: 2, ai: 'r3train', kbRes: 0.5, chain: 4 });              // 一串一串出現（每 3 隻約有 1 隻帶頭拉出一整串），排成一列直直衝過來
E('r3arm', { name: '焊接機器臂', hp: 46, speed: 0, dmg: 8, r: 16, xp: 3, ai: 'r3weld', kbRes: 1 });                          // 固定在地上：靠近會噴火花
E('r3can', { name: '噴火罐', hp: 30, speed: 70, dmg: 7, r: 13, xp: 2, ai: 'r3can', kbRes: 0.4 });                             // 滾過來，靠近就停下噴火
E('r3spark', { name: '火星蟲', hp: 6, speed: 150, dmg: 4, r: 9, xp: 1, ai: 'swarm', fly: true, touchHit: 'burn' });           // 小而快，碰到會燒起來
E('r3slime', { name: '煤炭史萊姆', hp: 44, speed: 46, dmg: 8, r: 16, xp: 3, ai: 'r3trail', kbRes: 0.5 });                    // 走過的地方會燒起來
E('r3lizard', { name: '熔渣蜥', hp: 30, speed: 92, dmg: 7, r: 13, xp: 2, ai: 'r3burrow' });                                  // 鑽進熔岩，從玩家身邊冒出來
E('r3dog', { name: '鏈條狗', hp: 44, speed: 116, dmg: 7, r: 14, xp: 3, ai: 'r3chain', kbRes: 0.6 });                         // 被鏈條拴著：只能在一定範圍內撲咬
// 精英
E('r3blaster', { name: '爆破工頭', hp: 640, speed: 60, dmg: 16, r: 21, xp: 22, ai: 'r3blaster', kbRes: 0.85 });
E('r3fpriest', { name: '熔爐祭司', hp: 460, speed: 64, dmg: 12, r: 18, xp: 20, ai: 'r3fpriest', kbRes: 0.6 });               // 替附近的怪加速
E('r3xbow', { name: '鍛造弩手', hp: 420, speed: 66, dmg: 14, r: 18, xp: 20, ai: 'r3xbow', kbRes: 0.7 });
// 首領
E('r3press', { name: '液壓工頭', hp: 46000, speed: 54, dmg: 36, r: 52, xp: 900, ai: 'boss_r3press', kbRes: 1, boss: true, aura: '#ffb347', fxc: 7 });
E('r3giant', { name: '鍛造巨人', hp: 72000, speed: 50, dmg: 38, r: 54, xp: 1000, ai: 'boss_r3giant', kbRes: 1, boss: true, aura: '#ff6a2a', fxc: 7 });
E('r3dragon', { name: '焚化之龍', hp: 86000, speed: 70, dmg: 40, r: 50, xp: 1200, ai: 'boss_r3dragon', kbRes: 1, boss: true, fly: true, aura: '#ffd84a', fxc: 7 });
// ───── 正式版區域四：汙染荒地（Lv31–40，毒屬性：打到你會中毒，中毒時受到的治療減少）─────
// 小怪
E('r4drone', { name: '汙染執法無人機', hp: 34, speed: 62, dmg: 7, r: 14, xp: 2, ai: 'r4spray', fly: true });                 // 繞著玩家飛，噴「淨化劑」在地上留毒
E('r4bug', { name: '毒桶蟲', hp: 34, speed: 56, dmg: 7, r: 15, xp: 2, ai: 'chase', deathTox: 1, kbRes: 0.3 });              // 死掉時桶子破裂，漏出一灘毒
E('r4ash', { name: '灰燼鬼', hp: 28, speed: 64, dmg: 7, r: 14, xp: 2, ai: 'chase', fly: true, reform: 1 });                  // 被打散後會在原地重新聚合一次
E('r4frog', { name: '毒泡蛙', hp: 28, speed: 70, dmg: 7, r: 14, xp: 2, ai: 'r4hop', kbRes: 0.3 });                           // 一跳一跳靠近，吐出慢速毒泡
E('r4gnat', { name: '腐蝕蚊群', hp: 7, speed: 140, dmg: 4, r: 10, xp: 1, ai: 'swarm', fly: true, touchHit: 'tox' });         // 一大團一起移動
E('r4slime', { name: '垃圾史萊姆', hp: 52, speed: 48, dmg: 8, r: 17, xp: 3, ai: 'chase', split: 'r4slimelet', splitN: 2, kbRes: 0.4 });
E('r4slimelet', { name: '小垃圾史萊姆', hp: 16, speed: 82, dmg: 5, r: 11, xp: 1, ai: 'chase' });
E('r4rat', { name: '變異鼠', hp: 18, speed: 108, dmg: 5, r: 11, xp: 1, ai: 'r4pack', touchHit: 'tox' });                    // 一群一群從地上的洞湧出來
E('r4tent', { name: '沼澤觸手', hp: 60, speed: 0, dmg: 9, r: 16, xp: 3, ai: 'r4slap', kbRes: 1 });                          // 從水裡伸出，固定位置拍打
E('r4doll', { name: '廢棄人偶', hp: 48, speed: 44, dmg: 6, r: 15, xp: 3, ai: 'chase', touchHit: 'hug', kbRes: 0.5 });        // 抱住玩家：大幅緩速
// 精英
E('r4mother', { name: '腐屍母體', hp: 700, speed: 44, dmg: 14, r: 22, xp: 24, ai: 'r4mother', kbRes: 0.9 });                 // 召喚型：持續生出變異鼠
E('r4truck', { name: '汙染執法車', hp: 620, speed: 70, dmg: 18, r: 22, xp: 22, ai: 'r4truck', kbRes: 0.95 });                // 執法型：衝撞，沿路灑毒
E('r4bomber', { name: '毒桶炸彈兵', hp: 480, speed: 62, dmg: 14, r: 18, xp: 22, ai: 'r4bomber', kbRes: 0.7 });               // 爆破型：丟毒桶
// 首領
E('r4colossus', { name: '灰燼巨像', hp: 44000, speed: 56, dmg: 42, r: 54, xp: 1300, ai: 'boss_r4colossus', kbRes: 1, boss: true, aura: '#c9c9b8', fxc: 1 });
E('r4swamp', { name: '沼澤之母', hp: 60000, speed: 40, dmg: 44, r: 58, xp: 1400, ai: 'boss_r4swamp', kbRes: 1, boss: true, aura: '#b06bff', fxc: 1 });
E('r4purifier', { name: '淨化者', hp: 50000, speed: 66, dmg: 46, r: 48, xp: 1600, ai: 'boss_r4purifier', kbRes: 1, boss: true, aura: '#9dff3c', fxc: 1 });
// ───── 正式版區域五：上城區金庫（Lv41–50，金屬性：攻擊力較高；鍍金招式疊滿 5 層會變成金像，短暫動不了）─────
// 小怪
E('r5drone', { name: '貴賓保全無人機', hp: 22, speed: 104, dmg: 5, r: 12, xp: 1, ai: 'swarm', fly: true, tagHit: 1 });         // 撞到會留下「標記」：受到的傷害 +20%
E('r5butler', { name: '香檳管家', hp: 44, speed: 54, dmg: 6, r: 14, xp: 2, ai: 'shooter', proj: 'b_glass', shotCd: 4.5, shotRange: 360, shotSpeed: 220, pHit: 'gild' });   // 丟液態黃金香檳：打到會鍍金
E('r5card', { name: '黑卡飛刃', hp: 36, speed: 70, dmg: 7, r: 13, xp: 2, ai: 'r5card', fly: true });                          // 旋轉著直線飛過來，撞牆會反彈
E('r5statue', { name: '鍍金雕像', hp: 90, speed: 30, dmg: 8, r: 17, xp: 4, ai: 'r5gaze', kbRes: 0.9 });                      // 走得很慢；盯著你看就會鍍金（扇形預警）
E('r5vip', { name: 'VIP 保鑣', hp: 56, speed: 54, dmg: 7, r: 16, xp: 3, ai: 'r2row', kbRes: 0.7, front: 0.65 });           // 拿紅絨柱擋在前面：正面只吃 35%
E('r5coin', { name: '金幣蟲', hp: 10, speed: 140, dmg: 4, r: 10, xp: 1, ai: 'swarm', coins: 2 });
E('r5mimic', { name: '名牌包寶箱怪', hp: 70, speed: 0, dmg: 9, r: 15, xp: 3, ai: 'r5mimic', kbRes: 0.8 });                   // 裝成地上的名牌包；靠近才撲過來咬
E('r5crab', { name: '珠寶寄居蟹', hp: 76, speed: 46, dmg: 8, r: 17, xp: 4, ai: 'chase', kbRes: 0.75, shell: 0.65 });          // 背著珠寶殼：左右兩側只吃 35%
E('r5chand', { name: '吊燈幽靈', hp: 40, speed: 80, dmg: 7, r: 14, xp: 2, ai: 'r5chand', fly: true });                        // 飄到頭上，預警後整盞砸下來
E('r5tag', { name: '價格標籤群', hp: 8, speed: 138, dmg: 4, r: 10, xp: 1, ai: 'swarm', fly: true, touchHit: 'gild' });       // 一大群，貼上來會鍍金
// 精英
E('r5guard', { name: '金庫守衛長', hp: 820, speed: 58, dmg: 19, r: 22, xp: 26, ai: 'r5guard', kbRes: 0.95, armor: 0.4, front: 0.6 });   // 金庫門當盾牌：正面難打；會把門丟出去
E('r5gavel', { name: '槌子拍賣官', hp: 560, speed: 64, dmg: 16, r: 19, xp: 24, ai: 'r5gavel', kbRes: 0.7 });                  // 法槌砸地；喊價叫出競標者
E('r5sniper', { name: '私人保鏢狙擊手', hp: 420, speed: 80, dmg: 18, r: 17, xp: 22, ai: 'r1sniper', kbRes: 0.6 });
// 首領
E('r5angel', { name: '迎賓天使像', hp: 44000, speed: 58, dmg: 48, r: 52, xp: 1800, ai: 'boss_r5angel', kbRes: 1, boss: true, fly: true, aura: '#ffd84a', fxc: 2 });
E('r5auction', { name: '落槌者', hp: 46000, speed: 62, dmg: 50, r: 50, xp: 1900, ai: 'boss_r5auction', kbRes: 1, boss: true, aura: '#c2304a', fxc: 2 });
E('r5chair', { name: '董事長', hp: 48000, speed: 60, dmg: 52, r: 56, xp: 2200, ai: 'boss_r5chair', kbRes: 1, boss: true, aura: '#ffe58a', fxc: 2 });            // 金庫門機甲：正面的門會慢慢轉向你，要繞到側面打
// ───── 正式版區域六：訊號高塔（Lv51–60，風屬性：移動較快；被打中會疊「風蝕」，每層受到的傷害 +4%，最多 5 層）─────
// 小怪
E('r6horn', { name: '喇叭蟲', hp: 50, speed: 56, dmg: 6, r: 15, xp: 2, ai: 'r6horn' });                                       // 停下來朝前方吹出扇形聲波，擊退
E('r6drone', { name: '訊號無人機', hp: 26, speed: 92, dmg: 5, r: 12, xp: 1, ai: 'r6drone', fly: true });                     // 兩台靠近時拉出訊號線，碰到會受傷
E('r6ant', { name: '天線兵', hp: 62, speed: 50, dmg: 7, r: 15, xp: 3, ai: 'r6ant', kbRes: 0.5 });                             // 在地上插天線：周圍的怪加速
E('r6balloon', { name: '氣象氣球', hp: 44, speed: 36, dmg: 6, r: 16, xp: 2, ai: 'r6balloon', fly: true });                   // 慢慢飄過來，貼近時爆開颳起一陣風
E('r6cable', { name: '纜車吊籃', hp: 72, speed: 40, dmg: 9, r: 16, xp: 3, ai: 'r6cable', kbRes: 0.8 });                     // 對準後沿直線高速滑過，撞到擊退
E('r6bird', { name: '雜訊鳥群', hp: 12, speed: 132, dmg: 4, r: 10, xp: 1, ai: 'r6bird', fly: true });                         // 成群繞著你盤旋，輪流俯衝
E('r6kite', { name: '風箏鬼', hp: 38, speed: 76, dmg: 6, r: 14, xp: 2, ai: 'r6kite', fly: true, touchHit: 'kite' });         // 亂飄；線纏到會緩速
E('r6bat', { name: '迴音蝙蝠', hp: 34, speed: 98, dmg: 6, r: 13, xp: 2, ai: 'r6bat', fly: true, ghost: true });               // 平常半透明；發出聲波時才看得清楚
E('r6plane', { name: '紙飛機群', hp: 8, speed: 150, dmg: 4, r: 9, xp: 1, ai: 'r6plane', fly: true });                         // 很多、很快、直線飛
E('r6twist', { name: '小旋風', hp: 48, speed: 40, dmg: 5, r: 15, xp: 2, ai: 'r6twist', kbRes: 1 });                           // 原地打轉，把靠近的人捲進去
// 精英
E('r6director', { name: '指揮台主任', hp: 620, speed: 52, dmg: 15, r: 20, xp: 24, ai: 'r6director', kbRes: 0.7 });          // 廣播：周圍的怪攻擊力提高
E('r6cannon', { name: '聲波砲手', hp: 460, speed: 60, dmg: 18, r: 19, xp: 22, ai: 'r6cannon', kbRes: 0.7 });                // 蓄力後射出貫穿整條直線的聲波砲
E('r6engine', { name: '颶風引擎', hp: 780, speed: 40, dmg: 16, r: 22, xp: 26, ai: 'r6engine', kbRes: 1 });                   // 周圍持續強風推開玩家，並吐出紙飛機
// 首領
E('r6tv', { name: '插播', hp: 42000, speed: 60, dmg: 52, r: 52, xp: 2000, ai: 'boss_r6tv', kbRes: 1, boss: true, aura: '#7fe8ff', fxc: 4 });
E('r6anchor', { name: '主播', hp: 41000, speed: 62, dmg: 54, r: 48, xp: 2100, ai: 'boss_r6anchor', kbRes: 1, boss: true, aura: '#bff4ff', fxc: 4 });
E('r6weather', { name: '氣象官', hp: 47000, speed: 60, dmg: 56, r: 54, xp: 2400, ai: 'boss_r6weather', kbRes: 1, boss: true, aura: '#9fe7ff', fxc: 4 });
// ───── 正式版區域七：地底根系（Lv61–70，土屬性：較耐打；被打中會疊「碎甲」，每層讓護甲、減傷與得到的護盾 −10%，最多 5 層）─────
// 小怪
E('r7drill', { name: '鑽地機', hp: 58, speed: 54, dmg: 7, r: 15, xp: 2, ai: 'r7drill' });                                        // 鑽進地下，預警後從玩家腳邊冒出來
E('r7spider', { name: '線路維修蛛', hp: 46, speed: 72, dmg: 6, r: 14, xp: 2, ai: 'r7spider' });                                   // 在地上拉出線網，踩到緩速
E('r7cart', { name: '礦車兵', hp: 82, speed: 42, dmg: 10, r: 17, xp: 3, ai: 'r7cart', kbRes: 0.8 });                            // 對準後沿直線衝刺，撞牆才停
E('r7dozer', { name: '岩甲推土機', hp: 130, speed: 34, dmg: 9, r: 20, xp: 4, ai: 'r7dozer', kbRes: 1, front: 0.7 });            // 正面很硬，推著前面的小怪往前
E('r7lamp', { name: '探照燈蟲', hp: 40, speed: 62, dmg: 5, r: 14, xp: 2, ai: 'r7lamp' });                                        // 用燈照到玩家就標記，周圍的怪集中過來
E('r7root', { name: '根鬚怪', hp: 54, speed: 50, dmg: 7, r: 15, xp: 2, ai: 'r7root', kbRes: 1, ghost: true });                               // 潛在地裡靠近，從腳下伸出來絆住（定身 0.5 秒）
E('r7pebble', { name: '石頭寶寶', hp: 66, speed: 58, dmg: 7, r: 16, xp: 2, ai: 'chase', split: 'r7pebble2', splitN: 2 });     // 被打碎會變成兩顆更小的
E('r7pebble2', { name: '小石頭', hp: 22, speed: 86, dmg: 4, r: 10, xp: 1, ai: 'chase' });
E('r7fossil', { name: '化石狗', hp: 60, speed: 92, dmg: 7, r: 15, xp: 3, ai: 'r7fossil', reform: true });                       // 骨頭散開後會重組一次
E('r7shroom', { name: '蘑菇孢子', hp: 48, speed: 44, dmg: 6, r: 15, xp: 2, ai: 'chase', deathSpore: true });                    // 死掉放出孢子雲，緩速
E('r7mole', { name: '鼴鼠群', hp: 16, speed: 124, dmg: 4, r: 11, xp: 1, ai: 'r7mole' });                                         // 從地洞成群冒出
// 精英
E('r7priest', { name: '地脈祭司', hp: 600, speed: 50, dmg: 15, r: 20, xp: 24, ai: 'r7priest', kbRes: 0.7 });                    // 替周圍的怪加上石甲（受到的傷害 −50%）
E('r7thrower', { name: '岩石投手', hp: 520, speed: 52, dmg: 19, r: 21, xp: 24, ai: 'r7thrower', kbRes: 0.8 });                  // 丟巨石，落點有預警；也會滾出一顆大石頭
E('r7nest', { name: '鑽頭母巢', hp: 900, speed: 22, dmg: 16, r: 24, xp: 28, ai: 'r7nest', kbRes: 1 });                          // 一直鑽出鑽地機；周圍會冒出地刺
// 首領
E('r7train', { name: '末班車', hp: 44000, speed: 66, dmg: 56, r: 52, xp: 2600, ai: 'boss_r7train', kbRes: 1, boss: true, aura: '#ffb347', fxc: 7 });
E('r7car', { name: '車廂', hp: 2600, speed: 66, dmg: 30, r: 34, xp: 0, ai: 'r7car', kbRes: 1 });               // 末班車的車廂：連成一串跟著車頭走；分離時各自追人。打掉一節，車頭受到重創
E('r7curator', { name: '館長', hp: 42000, speed: 54, dmg: 58, r: 54, xp: 2700, ai: 'boss_r7curator', kbRes: 1, boss: true, aura: '#e6c27a', fxc: 7 });
E('r7mother', { name: '根母', hp: 52000, speed: 0, dmg: 60, r: 62, xp: 3000, ai: 'boss_r7mother', kbRes: 1, boss: true, aura: '#9fd36a', fxc: 7 });
E('r7feed', { name: '補給根', hp: 3000, speed: 0, dmg: 0, r: 26, xp: 0, ai: 'r7feed', kbRes: 1, structure: true });                 // 根母的補給根：活著時根母會一直回血；砍斷時根母受到重創
// ── 區域八：電網中樞（雷屬性：所有攻擊都會疊「感電」，見 world.damagePlayer）──
E('r8snake', { name: '電纜蛇', hp: 62, speed: 66, dmg: 8, r: 14, xp: 2, ai: 'r8snake' });                                         // 貼著地面蛇行，靠近時咬一口（多疊一層感電）
E('r8tesla', { name: '特斯拉樁', hp: 150, speed: 0, dmg: 8, r: 18, xp: 3, ai: 'r8tesla', kbRes: 1 });                            // 不會動；跟附近的樁之間拉出電弧，也會電靠近的人
E('r8bot', { name: '巡檢機器人', hp: 78, speed: 64, dmg: 9, r: 16, xp: 2, ai: 'r8bot', kbRes: 0.6 });                            // 短距離帶電衝刺
E('r8battery', { name: '電池兵', hp: 70, speed: 56, dmg: 8, r: 15, xp: 2, ai: 'chase', deathBlast: true });                      // 死掉時過一下會爆炸
E('r8server', { name: '伺服器箱怪', hp: 140, speed: 36, dmg: 10, r: 20, xp: 4, ai: 'r8server', kbRes: 1, front: 0.5 });          // 一排一排推進，往前吹熱風
E('r8fuzz', { name: '靜電毛球', hp: 44, speed: 78, dmg: 5, r: 13, xp: 2, ai: 'r8fuzz' });                                         // 碰到就多疊感電
E('r8short', { name: '短路鬼', hp: 56, speed: 60, dmg: 8, r: 14, xp: 2, ai: 'r8short', ghost: true });                           // 閃現到玩家身邊
E('r8swarm', { name: '電子蜂群', hp: 18, speed: 128, dmg: 4, r: 10, xp: 1, ai: 'swarm' });                                        // 一大團一起移動
E('r8bulb', { name: '燈泡頭', hp: 60, speed: 58, dmg: 7, r: 15, xp: 2, ai: 'r8bulb' });                                           // 靠近後閃光爆炸，被閃到看不清楚
E('r8fuse', { name: '保險絲蟲', hp: 50, speed: 74, dmg: 6, r: 13, xp: 2, ai: 'chase', deathFuse: true });                        // 死掉時讓附近的怪充電加速
// 精英
E('r8trans', { name: '變壓器巨漢', hp: 700, speed: 40, dmg: 19, r: 24, xp: 28, ai: 'r8trans', kbRes: 1, armor: 0.25 });        // 有護甲；捶地放出電環
E('r8laser', { name: '雷射工程師', hp: 500, speed: 54, dmg: 20, r: 20, xp: 26, ai: 'r8laser', kbRes: 0.7 });                     // 掃射雷射
E('r8charger', { name: '充電樁祭司', hp: 560, speed: 50, dmg: 17, r: 21, xp: 26, ai: 'r8charger', kbRes: 0.7 });                 // 替周圍的怪加上電盾（受到的傷害 −50%）
// 首領
E('r8pylon', { name: '輸電者', hp: 50000, speed: 62, dmg: 62, r: 54, xp: 3000, ai: 'boss_r8pylon', kbRes: 1, boss: true, aura: '#ffe14d', fxc: 2 });
E('r8core', { name: '千核', hp: 40000, speed: 70, dmg: 62, r: 50, xp: 3100, ai: 'boss_r8core', kbRes: 1, boss: true, aura: '#b48cff', fxc: 5 });
E('r8clone', { name: '千核', hp: 900, speed: 70, dmg: 30, r: 50, xp: 0, ai: 'r8clone', kbRes: 1, aura: '#b48cff', fxc: 5 });                                // 千核的行程分身：跟本體長得一樣；打錯了會分裂出更多
E('r8hub', { name: '調度中樞', hp: 72000, speed: 0, dmg: 66, r: 64, xp: 3400, ai: 'boss_r8hub', kbRes: 1, boss: true, aura: '#8fd8ff', fxc: 5 });

// ── 區域九：數據之海（Lv 81～90，混合屬性：每波大怪潮輪替一種屬性）──
E('r9fish', { name: '位元魚群', hp: 24, speed: 128, dmg: 5, r: 10, xp: 1, ai: 'r9fish' });                                            // 一大群同時轉向、一起衝
E('r9jelly', { name: '封包水母', hp: 78, speed: 50, dmg: 8, r: 15, xp: 2, ai: 'r9jelly', fly: true });                              // 飄過來，在身邊放電並緩速
E('r9popup', { name: '彈出視窗蟹', hp: 175, speed: 36, dmg: 9, r: 20, xp: 3, ai: 'r9popup', kbRes: 1 });                            // 突然在你前方彈出來擋路，要打碎才過得去
E('r9cursor', { name: '游標鳥', hp: 56, speed: 104, dmg: 8, r: 12, xp: 2, ai: 'r9cursor', fly: true });                             // 鎖定你，點下去的位置會爆炸
E('r9ghost', { name: '404 幽靈', hp: 68, speed: 64, dmg: 8, r: 14, xp: 2, ai: 'r9ghost', ghost: true });                            // 消失之後從別處出現
// 資料殘影：前面區域的怪，用像素化的特效重畫（def.img 沿用舊圖）；那一波的屬性決定出現哪一種
E('r9g_ice', { name: '殘影・冷凍無人機', img: 'r2drone', glitch: true, hp: 34, speed: 112, dmg: 5, r: 12, xp: 1, ai: 'swarm', fly: true });
E('r9g_fire', { name: '殘影・火星蟲', img: 'r3spark', glitch: true, hp: 26, speed: 148, dmg: 5, r: 10, xp: 1, ai: 'swarm', fly: true });
E('r9g_poison', { name: '殘影・毒泡蛙', img: 'r4frog', glitch: true, hp: 62, speed: 74, dmg: 7, r: 14, xp: 2, ai: 'r4hop' });
E('r9g_gold', { name: '殘影・金幣蟲', img: 'r5coin', glitch: true, hp: 32, speed: 138, dmg: 5, r: 10, xp: 1, ai: 'swarm' });
E('r9g_wind', { name: '殘影・雜訊鳥群', img: 'r6bird', glitch: true, hp: 34, speed: 130, dmg: 5, r: 10, xp: 1, ai: 'r6bird', fly: true });
E('r9g_earth', { name: '殘影・鼴鼠群', img: 'r7mole', glitch: true, hp: 42, speed: 122, dmg: 6, r: 11, xp: 1, ai: 'r7mole' });
E('r9g_thunder', { name: '殘影・靜電毛球', img: 'r8fuzz', glitch: true, hp: 64, speed: 80, dmg: 6, r: 13, xp: 2, ai: 'r8fuzz' });
// 精英
E('r9wall', { name: '防火牆衛士', hp: 620, speed: 42, dmg: 20, r: 24, xp: 30, ai: 'r9wall', kbRes: 1, armor: 0.1 });               // 屬性盾：只怕剋它的屬性（盾每隔一陣子換一種，換盾的空檔沒有防護）
E('r9gc', { name: '垃圾回收器', hp: 600, speed: 46, dmg: 19, r: 23, xp: 28, ai: 'r9gc', kbRes: 1 });                               // 吞掉附近的小怪，越吃越大、回血
E('r9backup', { name: '備份祭司', hp: 680, speed: 52, dmg: 17, r: 20, xp: 28, ai: 'r9backup', kbRes: 0.7 });                       // 把附近剛死掉的怪還原回來
// 首領
E('r9whale', { name: '記憶之鯨', hp: 54000, speed: 74, dmg: 66, r: 58, xp: 3600, ai: 'boss_r9whale', kbRes: 1, boss: true, aura: '#3df2d2', fxc: 5 });
E('r9echo', { name: '回聲', hp: 46000, speed: 118, dmg: 64, r: 34, xp: 3700, ai: 'boss_r9echo', kbRes: 1, boss: true, aura: '#cfe8ff', fxc: 5 });
E('r9echo2', { name: '回聲', img: 'r9echo', hp: 2000, speed: 118, dmg: 40, r: 30, xp: 0, ai: 'r9echo2', kbRes: 1, aura: '#cfe8ff', fxc: 5 });      // 多人時：其他隊友各自的回聲
E('r9source', { name: '原始碼', hp: 42000, speed: 48, dmg: 68, r: 60, xp: 4000, ai: 'boss_r9source', kbRes: 1, boss: true, aura: '#e8fff8', fxc: 5 });
// ── 區域十：系統核心（Lv 91～100，全屬性；新機制「標籤」：緩慢／脆弱／沉默，持續到被撕掉為止）──
E('r10drone', { name: '標籤無人機', hp: 70, speed: 92, dmg: 8, r: 14, xp: 2, ai: 'r10drone', fly: true });                          // 射出標籤，打中會被貼標籤
E('r10arm', { name: '分類手臂', hp: 150, speed: 48, dmg: 10, r: 20, xp: 3, ai: 'r10arm', kbRes: 1 });                               // 靠近後往旁邊一掃，把人推開
E('r10orb', { name: '格式化光球', hp: 95, speed: 58, dmg: 9, r: 16, xp: 2, ai: 'r10orb', fly: true });                             // 靠近後爆開，清掉身上的增益與護盾
E('r10exec', { name: '白色執行者', hp: 120, speed: 62, dmg: 9, r: 16, xp: 2, ai: 'r10exec', kbRes: 0.6, armor: 0.15 });            // 六個一組，排成方陣推進
E('r10bar', { name: '條碼牆', hp: 420, speed: 150, dmg: 12, r: 22, xp: 3, ai: 'r10bar', kbRes: 1 });                                // 一整排條碼柱從一端推到另一端
E('r10err', { name: '錯誤碼', hp: 26, speed: 150, dmg: 5, r: 9, xp: 1, ai: 'r10err' });                                             // 小而多，閃爍亂竄
E('r10blank', { name: '空白人', hp: 115, speed: 76, dmg: 9, r: 16, xp: 2, ai: 'r10blank' });                                        // 抓住你時技能冷卻暫停
E('r10stamp', { name: '印章蟲', hp: 85, speed: 64, dmg: 9, r: 15, xp: 2, ai: 'r10stamp' });                                         // 跳起來蓋章，落點有預警
E('r10snake', { name: '標籤蛇', hp: 180, speed: 100, dmg: 8, r: 14, xp: 3, ai: 'r10snake' });                                       // 一長串標籤，打斷會變兩條
E('r10shred', { name: '撕碎的標籤', hp: 40, speed: 70, dmg: 3, r: 14, xp: 1, ai: 'r10shred', fly: true });                           // 不太會攻擊，打掉會掉回血球
// 精英
E('r10judge', { name: '審判官', hp: 700, speed: 50, dmg: 20, r: 24, xp: 32, ai: 'r10judge', kbRes: 1 });                            // 替周圍的怪蓋上「無敵」印章 3 秒
E('r10sorter', { name: '分類者', hp: 680, speed: 48, dmg: 19, r: 24, xp: 30, ai: 'r10sorter', kbRes: 1 });                          // 把小怪分成三群，從三個方向包圍
E('r10format', { name: '格式化者', hp: 560, speed: 56, dmg: 22, r: 22, xp: 30, ai: 'r10format', kbRes: 0.7 });                       // 清除光束：打中會清掉增益
// 首領
E('r10gate', { name: '守門者', hp: 56000, speed: 80, dmg: 70, r: 52, xp: 4400, ai: 'boss_r10gate', kbRes: 1, boss: true, aura: '#ffffff', fxc: 5 });
E('r10printer', { name: '印製機', hp: 50000, speed: 40, dmg: 72, r: 64, xp: 4600, ai: 'boss_r10printer', kbRes: 1, boss: true, aura: '#f2f2f2', fxc: 5 });
E('r10tag', { name: 'TAG', hp: 46000, speed: 46, dmg: 76, r: 66, xp: 6000, ai: 'boss_r10tag', kbRes: 1, boss: true, aura: '#ffffff', fxc: 5 });
// 世界王戰場（第 7 項）：小怪沿用區域十的圖、數值是區域一的強度（關卡等級另外放大）；世界王本身的血量以伺服器為準
E('wbm_err', { name: '散落的索引', img: 'r10err', hp: 8, speed: 150, dmg: 4, r: 9, xp: 1, ai: 'swarm' });
E('wbm_drone', { name: '巡檔無人機', img: 'r10drone', hp: 14, speed: 112, dmg: 4, r: 14, xp: 1, ai: 'swarm', fly: true });
E('wbm_blank', { name: '待歸檔者', img: 'r10blank', hp: 30, speed: 74, dmg: 7, r: 16, xp: 2, ai: 'chase' });
E('wbm_exec', { name: '歸檔執行者', img: 'r10exec', hp: 42, speed: 64, dmg: 8, r: 16, xp: 2, ai: 'chase', kbRes: 0.6 });
E('wbm_elite', { name: '歸檔衛士', img: 'r10sorter', hp: 420, speed: 60, dmg: 11, r: 24, xp: 18, ai: 'chase', kbRes: 1 });
E('wboss', { name: '總歸檔巨像', hp: 1e9, speed: 0, dmg: 22, r: 92, xp: 0, ai: 'boss_wb', kbRes: 1, boss: true, aura: '#ff5a3d', fxc: 5 });
