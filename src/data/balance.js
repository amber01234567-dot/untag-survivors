// 整體平衡係數（玩家看不到的隱藏倍率）。依 v3 區域關卡實測（存活、清怪、首領擊殺時間三項）把離群的角色、分支拉回中間帶。
// base：角色本身（分支沒點時全額，隨分支點數增加淡出）；分支 id：照該分支投入點數的比例套用（點滿全額）。
// dmg 乘在角色傷害倍率上，hp 乘在最大生命上。量測腳本與結果記在文件「整體平衡」一節。
export const TUNE = {
  gouqi: { rats: { dmg: 0.85 }, toxin: { dmg: 1.1 } },
  xiaoshunzi: { lion: { dmg: 0.85 }, base: { dmg: 1.32 }, purr: { dmg: 1.65, hp: 1.38 } },
  moumou: { turret: { dmg: 0.85 }, rocket: { dmg: 0.85 } },
  hajimi: { storm: { dmg: 0.85 }, roll: { dmg: 0.92 } },
  maomaochong: { bomb: { dmg: 0.85 }, mark: { dmg: 1.2, hp: 1.1 } },
  qixiang: { storm: { dmg: 0.85 }, gale: { dmg: 0.92 } },
  nongfu: { flame: { dmg: 0.85 }, field: { dmg: 0.92 } },
  tiaotiao: { mine: { dmg: 0.85 }, firework: { dmg: 0.92 } },
  feijie: { quick: { dmg: 0.92 } },
  genmu: { bloom: { dmg: 0.92 }, guard: { dmg: 1.1 }, thorn: { dmg: 1.1 } },
  xia: { whirl: { dmg: 1.1 }, bull: { dmg: 1.1 }, heavy: { dmg: 1.1 } },
  tingge: { impact: { dmg: 1.1 }, flurry: { dmg: 1.1 } },
  yuanma: { rot: { dmg: 1.1 }, bak: { dmg: 1.2, hp: 1.1 } },
  allen: { vajra: { dmg: 1.1 } },
  laoliu: { rush: { dmg: 1.1 }, base: { dmg: 1.2 } },
  qiqiu: { ram: { dmg: 1.1 }, lead: { dmg: 1.21, hp: 1.1 } },
  guomei: { back: { dmg: 1.1 }, fry: { dmg: 1.2, hp: 1.1 }, wall: { dmg: 1.32, hp: 1.21 }, base: { dmg: 1.32 } },
  wangchuan: { boomerang: { dmg: 1.1 }, reaper: { dmg: 1.2, hp: 1.1 }, array: { dmg: 1.2, hp: 1.1 }, base: { dmg: 1.2 } },
  tk: { wisp: { dmg: 1.1 }, hole: { dmg: 1.2, hp: 1.1 }, hack: { dmg: 1.43, hp: 1.26 } },
  yingzhang: { barrage: { dmg: 1.2, hp: 1.1 } },
  diaodu: { grid: { dmg: 1.2, hp: 1.1 }, dash: { dmg: 1.43, hp: 1.26 }, base: { dmg: 1.2 } },
  laijie: { toxin: { dmg: 1.2, hp: 1.1 }, heart: { dmg: 1.8, hp: 1.44 }, med: { dmg: 1.8, hp: 1.44 }, base: { dmg: 1.68, hp: 1.21 } },
  laojin: { cash: { dmg: 1.2, hp: 1.1 }, base: { dmg: 1.2 } },
  yangdidi: { food: { dmg: 1.3, hp: 1.15 } },
  yexiao: { feather: { dmg: 1.43, hp: 1.26 }, bond: { dmg: 1.65, hp: 1.38 }, base: { dmg: 1.68, hp: 1.21 } },
};
// 回傳 { dmg, hp } 倍率
export function tuneFor(charId, br, branches) {
  const T = TUNE[charId]; if (!T) return null;
  let dmg = 1, hp = 1, wMax = 0;
  if (branches && br) branches.forEach((b, i) => {
    const pts = (br[i] || []).reduce((a, x) => a + (x | 0), 0), max = b.nodes.reduce((a, n) => a + n.max, 0), w = Math.min(1, pts / max);
    wMax = Math.max(wMax, w); const t = T[b.id]; if (!t || !w) return;
    dmg *= 1 + ((t.dmg || 1) - 1) * w; hp *= 1 + ((t.hp || 1) - 1) * w;
  });
  if (T.base) { const w = 1 - wMax; dmg *= 1 + ((T.base.dmg || 1) - 1) * w; hp *= 1 + ((T.base.hp || 1) - 1) * w; }
  return { dmg, hp };
}
