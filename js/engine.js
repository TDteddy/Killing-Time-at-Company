// ============================================================
// engine.js — 게임 엔진 (상태 관리 + 모든 시스템 로직)
// ============================================================
'use strict';

/* ---------- 유틸 ---------- */
function uid() { return Math.random().toString(36).slice(2, 10); }
function clamp(lo, hi, v) { return Math.max(lo, Math.min(hi, v)); }
function randInt(a, b) { return a + Math.floor(Math.random() * (b - a + 1)); }
function randFloat(a, b) { return a + Math.random() * (b - a); }
function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
function weightedPick(items) {
  // items = [{v, p}] where p is percentage
  const r = Math.random() * 100;
  let cum = 0;
  for (const it of items) { cum += it.p; if (r < cum) return it.v; }
  return items[items.length - 1].v;
}
function gradePick(dist) {
  const entries = Object.entries(dist);
  const r = Math.random() * 100;
  let cum = 0;
  for (const [grade, pct] of entries) { cum += pct; if (r < cum) return grade; }
  return entries[entries.length - 1][0];
}
function formatTime(sec) {
  sec = Math.ceil(sec);
  if (sec < 60) return sec + '초';
  if (sec < 3600) return Math.floor(sec / 60) + '분 ' + (sec % 60) + '초';
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  return h + '시간 ' + m + '분';
}

/* ---------- 게임 상태 초기화 ---------- */
function createNewGame() {
  return {
    version: 1,
    commanderLevel: 1,
    commanderXP: 0,
    resources: { supplies: 120, soulStones: 1, land: 0, usedLand: 0 },
    heroes: [],
    minions: { attacker: 0, defender: 0, scout: 0 },
    expeditions: [],
    facilities: [],
    equipment: [],       // 인벤토리
    forgeQueue: null,     // { type:'craft'|'synthesis', ... timer }
    expeditionSlots: 1,
    logs: [],
    gifts: {
      myCode: generateCode(),
      sentToday: 0,
      lastSendTimes: {},  // code -> timestamp
      inbox: [],
      lastDailyReset: Date.now(),
    },
    tutorialDone: false,
    lastTick: Date.now(),
    totalExpeditions: 0,
  };
}

function generateCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let c = '';
  for (let i = 0; i < 6; i++) c += chars[Math.floor(Math.random() * chars.length)];
  return c;
}

/* ---------- 저장/불러오기 ---------- */
function saveGame(state) {
  state.lastTick = Date.now();
  try { localStorage.setItem('expedition_manager_save', JSON.stringify(state)); } catch(e) {}
}

function loadGame() {
  try {
    const raw = localStorage.getItem('expedition_manager_save');
    if (!raw) return null;
    return JSON.parse(raw);
  } catch(e) { return null; }
}

function deleteSave() {
  localStorage.removeItem('expedition_manager_save');
}

/* ---------- 로그 ---------- */
function addLog(state, msg) {
  state.logs.unshift({ text: msg, time: Date.now() });
  if (state.logs.length > 100) state.logs.length = 100;
}

/* ---------- 지휘관 레벨 ---------- */
function getCommanderXPNeeded(level) {
  return 50 + level * 30;
}

function addCommanderXP(state, amount) {
  state.commanderXP += amount;
  let needed = getCommanderXPNeeded(state.commanderLevel);
  while (state.commanderXP >= needed) {
    state.commanderXP -= needed;
    state.commanderLevel++;
    addLog(state, `⬆ 지휘관 레벨 ${state.commanderLevel} 달성!`);
    needed = getCommanderXPNeeded(state.commanderLevel);
  }
}

function getHeroMax(state) {
  return DATA.heroMaxBase + Math.floor(state.commanderLevel / DATA.heroMaxPerLevel);
}

/* ---------- 전초기지 효과 계산 ---------- */
function getOutpostEffects(state) {
  const effects = { extraSlots: 0, timeReduction: 0, minionLossReduction: 0, successBonus: 0 };
  state.facilities.forEach(f => {
    if (f.type !== 'outpost' || f.building) return;
    if (f.level >= 1) effects.extraSlots += 1;
    if (f.level >= 2) effects.timeReduction += 0.05;
    if (f.level >= 3) effects.minionLossReduction += 0.05;
    if (f.level >= 4) effects.extraSlots += 1;
    if (f.level >= 5) { effects.timeReduction += 0.10; effects.successBonus += 0.03; }
  });
  return effects;
}

function getTotalExpeditionSlots(state) {
  return 1 + getOutpostEffects(state).extraSlots;
}

/* ---------- 대장간 효과 계산 ---------- */
function getForgeEffects(state) {
  const effects = { level: 0, synthRateBonus: 0, costDiscount: 0, transferBonus: 0, canCraftR: false, canCraftE: false, rExtraOption: 0, greatSuccessBonus: 0 };
  state.facilities.forEach(f => {
    if (f.type !== 'forge' || f.building) return;
    effects.level = Math.max(effects.level, f.level);
  });
  const lv = effects.level;
  if (lv >= 2) { effects.synthRateBonus += 0.03; effects.costDiscount += 0.05; }
  if (lv >= 3) { effects.canCraftR = true; effects.transferBonus += 0.03; }
  if (lv >= 4) { effects.synthRateBonus += 0.04; effects.rExtraOption = 0.10; }
  if (lv >= 5) { effects.canCraftE = true; effects.greatSuccessBonus += 0.05; }
  return effects;
}

/* ---------- 영웅 시스템 ---------- */
function generateHeroName() {
  return pick(DATA.heroTitles) + ' ' + pick(DATA.heroFirstNames);
}

function createHero(state) {
  const cost = DATA.heroCreationCost;
  if (state.resources.supplies < cost.supplies || state.resources.soulStones < cost.soulStones) {
    return '자원이 부족합니다.';
  }
  if (state.heroes.length >= getHeroMax(state)) {
    return '영웅 보유 한도에 도달했습니다.';
  }
  state.resources.supplies -= cost.supplies;
  state.resources.soulStones -= cost.soulStones;
  const s = { ...DATA.heroBaseStats };
  const hero = {
    id: uid(),
    name: generateHeroName(),
    level: 1,
    xp: 0,
    stats: s,
    equipment: { weapon: null, armor: null, charm: null },
    state: 'idle',
    injuryType: null,
    injuryTimer: 0,
  };
  state.heroes.push(hero);
  addLog(state, `새 영웅 [${hero.name}] 영입!`);
  return null;
}

function getHeroPower(hero) {
  let atk = hero.stats.atk, def = hero.stats.def, hp = hero.stats.hp;
  let spd = hero.stats.spd, luck = hero.stats.luck;
  // 장비 보정
  for (const slotKey of DATA.slots) {
    const eqId = hero.equipment[slotKey];
    if (!eqId) continue;
    const eq = G.state.equipment.find(e => e.id === eqId);
    if (!eq) { hero.equipment[slotKey] = null; continue; }
    // 베이스
    if (eq.baseStats.atk) atk += eq.baseStats.atk;
    if (eq.baseStats.def) def += eq.baseStats.def;
    if (eq.baseStats.hp) hp += eq.baseStats.hp;
    if (eq.baseStats.spd) spd += eq.baseStats.spd;
    if (eq.baseStats.luck) luck += eq.baseStats.luck;
    // 옵션
    eq.options.forEach(opt => {
      if (opt.id === 'atk') atk += opt.value;
      if (opt.id === 'def') def += opt.value;
      if (opt.id === 'hp') hp += opt.value;
      if (opt.id === 'spd') spd += opt.value;
      if (opt.id === 'luck') luck += opt.value;
    });
  }
  return atk * 2 + def * 2 + hp * 0.2 + spd * 1 + luck * 0.5;
}

function getHeroEquipBonuses(hero) {
  const bonuses = { suppliesBonus: 0, landBonus: 0, timeReduction: 0, equipDropBonus: 0, injuryReduction: 0 };
  for (const slotKey of DATA.slots) {
    const eqId = hero.equipment[slotKey];
    if (!eqId) continue;
    const eq = G.state.equipment.find(e => e.id === eqId);
    if (!eq) continue;
    eq.options.forEach(opt => {
      if (bonuses[opt.id] !== undefined) bonuses[opt.id] += opt.value;
    });
  }
  return bonuses;
}

function getHeroLuck(hero) {
  let luck = hero.stats.luck;
  for (const slotKey of DATA.slots) {
    const eqId = hero.equipment[slotKey];
    if (!eqId) continue;
    const eq = G.state.equipment.find(e => e.id === eqId);
    if (!eq) continue;
    if (eq.baseStats.luck) luck += eq.baseStats.luck;
    eq.options.forEach(opt => { if (opt.id === 'luck') luck += opt.value; });
  }
  return luck;
}

function heroGainXP(hero, amount) {
  hero.xp += amount;
  while (hero.level < 20) {
    const needed = DATA.xpTable[hero.level - 1];
    if (!needed || hero.xp < needed) break;
    hero.xp -= needed;
    hero.level++;
    // 스탯 증가
    hero.stats.atk += DATA.levelUpPerLevel.atk;
    hero.stats.def += DATA.levelUpPerLevel.def;
    hero.stats.hp += DATA.levelUpPerLevel.hp;
    if (DATA.spdLevels.includes(hero.level)) hero.stats.spd += 1;
    if (DATA.luckLevels.includes(hero.level)) hero.stats.luck += 1;
    addLog(G.state, `${hero.name} 레벨 ${hero.level} 달성! (ATK ${hero.stats.atk} DEF ${hero.stats.def} HP ${hero.stats.hp})`);
  }
}

/* ---------- 전투력 계산 ---------- */
function calcTotalPower(hero, minionCounts) {
  let power = getHeroPower(hero);
  power += (minionCounts.attacker || 0) * DATA.minions.attacker.power;
  power += (minionCounts.defender || 0) * DATA.minions.defender.power;
  power += (minionCounts.scout || 0) * DATA.minions.scout.power;
  return power;
}

function calcSuccessRate(totalPower, requiredPower, luck, outpostBonus) {
  let rate = 0.50 + 0.50 * (totalPower - requiredPower) / requiredPower;
  rate += luck * 0.002; // LUCK 보정 (최대 +5%p)
  rate += outpostBonus;
  return clamp(0.05, 0.95, rate);
}

/* ---------- 원정 시스템 ---------- */
function canStartExpedition(state) {
  const activeCount = state.expeditions.filter(e => e.active).length;
  return activeCount < getTotalExpeditionSlots(state);
}

function startExpedition(state, type, tier, heroId, minionCounts) {
  if (!canStartExpedition(state)) return '원정 슬롯이 부족합니다.';
  const hero = state.heroes.find(h => h.id === heroId);
  if (!hero) return '영웅을 찾을 수 없습니다.';
  if (hero.state !== 'idle') return '이 영웅은 현재 사용할 수 없습니다.';

  const total = (minionCounts.attacker || 0) + (minionCounts.defender || 0) + (minionCounts.scout || 0);
  if (total > DATA.maxMinionsPerExpedition) return '하수인이 너무 많습니다. (최대 6명)';
  if ((minionCounts.attacker || 0) > state.minions.attacker) return '공격병이 부족합니다.';
  if ((minionCounts.defender || 0) > state.minions.defender) return '수비병이 부족합니다.';
  if ((minionCounts.scout || 0) > state.minions.scout) return '정찰병이 부족합니다.';

  // 하수인 차감
  state.minions.attacker -= (minionCounts.attacker || 0);
  state.minions.defender -= (minionCounts.defender || 0);
  state.minions.scout -= (minionCounts.scout || 0);

  // 원정 시간 계산
  const tierData = DATA[type][tier];
  let duration = tierData.time;
  // 정찰병 시간 감소
  const scoutCount = minionCounts.scout || 0;
  const scoutReduction = Math.min(scoutCount * DATA.minions.scout.spdReduction, DATA.minions.scout.maxReduction);
  duration *= (1 - scoutReduction);
  // 전초기지 시간 감소
  const outpost = getOutpostEffects(state);
  duration *= (1 - outpost.timeReduction);
  // 장비 시간 감소
  const eqBonuses = getHeroEquipBonuses(hero);
  duration *= (1 - eqBonuses.timeReduction / 100);
  duration = Math.max(5, Math.round(duration));

  hero.state = 'expedition';

  const exp = {
    id: uid(),
    type: type,
    tier: tier,
    heroId: heroId,
    minions: { ...minionCounts },
    duration: duration,
    elapsed: 0,
    active: true,
  };
  state.expeditions.push(exp);
  addLog(state, `${hero.name}이(가) ${typeLabel(type)} 원정(T${tier + 1})에 출발! (${formatTime(duration)})`);
  return null;
}

function typeLabel(type) {
  return { gather: '채집', explore: '탐사', plunder: '약탈' }[type];
}

function completeExpedition(state, exp) {
  exp.active = false;
  const hero = state.heroes.find(h => h.id === exp.heroId);
  if (!hero) return;

  const tierData = DATA[exp.type][exp.tier];
  const requiredPower = DATA.tierPower[exp.tier];
  const totalPower = calcTotalPower(hero, exp.minions);
  const luck = getHeroLuck(hero);
  const outpost = getOutpostEffects(state);
  const eqBonuses = getHeroEquipBonuses(hero);
  const successRate = calcSuccessRate(totalPower, requiredPower, luck, outpost.successBonus);
  const success = Math.random() < successRate;

  const totalMinions = (exp.minions.attacker || 0) + (exp.minions.defender || 0) + (exp.minions.scout || 0);
  let logLines = [];

  // XP
  const baseXP = DATA.expeditionXP[exp.type];
  heroGainXP(hero, success ? baseXP : Math.floor(baseXP * 0.5));

  // 지휘관 XP
  addCommanderXP(state, success ? 10 + exp.tier * 2 : 5 + exp.tier);
  state.totalExpeditions++;

  if (success) {
    logLines.push(`✓ ${typeLabel(exp.type)} 원정(T${exp.tier + 1}) 성공!`);

    // 보급품
    let supplies = randInt(tierData.suppliesMin, tierData.suppliesMax);
    supplies = Math.round(supplies * (1 + eqBonuses.suppliesBonus / 100));
    state.resources.supplies += supplies;
    logLines.push(`  보급품 +${supplies}`);

    // 영혼석
    let soulStoneChance = tierData.soulStone + luck * 0.004;
    if (Math.random() < soulStoneChance) {
      state.resources.soulStones += 1;
      logLines.push(`  영혼석 +1`);
    }

    // 토지 (약탈만)
    if (exp.type === 'plunder' && tierData.land) {
      let landGain = weightedPick(tierData.land);
      if (eqBonuses.landBonus > 0 && landGain === 0) {
        // 장비 보정으로 재시도
        if (Math.random() < eqBonuses.landBonus / 100) landGain = 1;
      }
      if (landGain > 0) {
        state.resources.land += landGain;
        logLines.push(`  토지 +${landGain}`);
      }
    }

    // 장비 드랍
    let dropChance = tierData.equipDrop + luck * 0.004 + eqBonuses.equipDropBonus / 100;
    if (Math.random() < dropChance) {
      const eq = generateEquipment(exp.tier);
      state.equipment.push(eq);
      logLines.push(`  장비 획득: ${equipmentName(eq)}`);
    }

    // 성공 시 부상 (탐사/약탈만)
    if (exp.type === 'explore' || exp.type === 'plunder') {
      const injConf = exp.type === 'explore' ? DATA.exploreInjury : DATA.plunderInjury;
      let injuryChance = injConf.successBase + exp.tier * injConf.successPerTier;
      injuryChance = Math.max(0, injuryChance - eqBonuses.injuryReduction / 100);
      if (Math.random() < injuryChance) {
        applyInjury(hero, 'minor');
        logLines.push(`  ${hero.name} 경상!`);
      } else {
        hero.state = 'idle';
      }
      // 하수인 손실 (성공)
      const mlConf = exp.type === 'explore' ? DATA.exploreMinionLoss : DATA.plunderMinionLoss;
      let lossChance = mlConf.successBase + exp.tier * mlConf.successPerTier;
      lossChance = Math.max(0, lossChance - outpost.minionLossReduction);
      if (totalMinions > 0 && Math.random() < lossChance) {
        const lost = Math.min(mlConf.successMax, totalMinions);
        loseMinions(state, exp.minions, lost);
        logLines.push(`  하수인 ${lost}명 손실`);
      } else {
        returnMinions(state, exp.minions);
      }
    } else {
      hero.state = 'idle';
      returnMinions(state, exp.minions);
    }
  } else {
    logLines.push(`✗ ${typeLabel(exp.type)} 원정(T${exp.tier + 1}) 실패...`);

    // 실패 시 부상
    if (exp.type === 'explore' || exp.type === 'plunder') {
      const injConf = exp.type === 'explore' ? DATA.exploreInjury : DATA.plunderInjury;
      let injuryChance = injConf.failBase + exp.tier * injConf.failPerTier;
      injuryChance = Math.max(0, injuryChance - eqBonuses.injuryReduction / 100);
      if (Math.random() < injuryChance) {
        const severity = Math.random() < 0.3 ? 'critical' : (Math.random() < 0.5 ? 'major' : 'minor');
        applyInjury(hero, severity);
        const labels = { minor: '경상', major: '중상', critical: '치명상' };
        logLines.push(`  ${hero.name} ${labels[severity]}!`);
      } else {
        hero.state = 'idle';
      }
      // 하수인 손실 (실패)
      const mlConf = exp.type === 'explore' ? DATA.exploreMinionLoss : DATA.plunderMinionLoss;
      let lossChance = mlConf.failBase + exp.tier * mlConf.failPerTier;
      lossChance = Math.max(0, lossChance - outpost.minionLossReduction);
      if (totalMinions > 0 && Math.random() < lossChance) {
        const lost = Math.min(mlConf.failMax, totalMinions);
        loseMinions(state, exp.minions, lost);
        logLines.push(`  하수인 ${lost}명 손실`);
      } else {
        returnMinions(state, exp.minions);
      }
    } else {
      // 채집은 실패 없음 (스펙상)이지만 만약 실패해도 손실 없음
      hero.state = 'idle';
      returnMinions(state, exp.minions);
    }
  }

  logLines.forEach(l => addLog(state, l));
}

function applyInjury(hero, severity) {
  hero.state = 'injured';
  hero.injuryType = severity;
  hero.injuryTimer = DATA.injuryDuration[severity];
}

function returnMinions(state, minionCounts) {
  state.minions.attacker += (minionCounts.attacker || 0);
  state.minions.defender += (minionCounts.defender || 0);
  state.minions.scout += (minionCounts.scout || 0);
  // zero out so we don't double-return on loss path
  minionCounts.attacker = 0;
  minionCounts.defender = 0;
  minionCounts.scout = 0;
}

function loseMinions(state, minionCounts, count) {
  // 먼저 반환한 후 손실분 차감 방식 대신, 손실 후 나머지 반환
  let toReturn = { ...minionCounts };
  let lost = 0;
  const types = ['attacker', 'defender', 'scout'];
  // 랜덤하게 손실
  while (lost < count) {
    const available = types.filter(t => toReturn[t] > 0);
    if (available.length === 0) break;
    const t = pick(available);
    toReturn[t]--;
    lost++;
  }
  state.minions.attacker += toReturn.attacker;
  state.minions.defender += toReturn.defender;
  state.minions.scout += toReturn.scout;
  minionCounts.attacker = 0;
  minionCounts.defender = 0;
  minionCounts.scout = 0;
}

/* ---------- 시설 시스템 ---------- */
function canBuildFacility(state, type) {
  const landCost = DATA.facilityLand[type];
  const freeLand = state.resources.land - state.resources.usedLand;
  if (freeLand < landCost) return '토지가 부족합니다.';
  const existing = state.facilities.filter(f => f.type === type);
  // 농장/광산: 여러 개 가능, 전초기지/대장간: 1개
  if ((type === 'outpost' || type === 'forge') && existing.length > 0) {
    return `${DATA.facilityLabels[type]}은(는) 1개만 건설할 수 있습니다.`;
  }
  const levelData = DATA[type][0];
  if (state.resources.supplies < levelData.cost) return '보급품이 부족합니다.';
  return null;
}

function buildFacility(state, type) {
  const err = canBuildFacility(state, type);
  if (err) return err;
  const levelData = DATA[type][0];
  state.resources.supplies -= levelData.cost;
  state.resources.usedLand += DATA.facilityLand[type];
  const facility = {
    id: uid(),
    type: type,
    level: 1,
    building: true,
    isUpgrade: false,
    buildTimer: 0,
    buildDuration: levelData.time,
    accumulated: 0,
  };
  state.facilities.push(facility);
  addLog(state, `${DATA.facilityLabels[type]} 건설 시작! (${formatTime(levelData.time)})`);
  return null;
}

function canUpgradeFacility(state, facilityId) {
  const f = state.facilities.find(x => x.id === facilityId);
  if (!f) return '시설을 찾을 수 없습니다.';
  if (f.building) return '건설 중입니다.';
  if (f.level >= 5) return '최대 레벨입니다.';
  const nextData = DATA[f.type][f.level]; // level is 1-based, array is 0-based
  if (!nextData) return '최대 레벨입니다.';
  if (state.resources.supplies < nextData.cost) return '보급품이 부족합니다.';
  return null;
}

function upgradeFacility(state, facilityId) {
  const err = canUpgradeFacility(state, facilityId);
  if (err) return err;
  const f = state.facilities.find(x => x.id === facilityId);
  const nextData = DATA[f.type][f.level];
  state.resources.supplies -= nextData.cost;
  f.building = true;
  f.isUpgrade = true;
  f.buildTimer = 0;
  f.buildDuration = nextData.time;
  addLog(state, `${DATA.facilityLabels[f.type]} Lv.${f.level + 1} 업그레이드 시작!`);
  return null;
}

function completeFacilityBuild(state, facility) {
  facility.building = false;
  if (facility.isUpgrade) {
    facility.level++;
  }
  facility.isUpgrade = false;
  facility.buildTimer = 0;
  facility.buildDuration = 0;
  addLog(state, `${DATA.facilityLabels[facility.type]} Lv.${facility.level} 완성!`);
}

function getFacilityProduction(state) {
  let perMin = 0;
  state.facilities.forEach(f => {
    if (f.building) return;
    if (f.type === 'farm' || f.type === 'mine') {
      const data = DATA[f.type][f.level - 1];
      if (data && data.prodPerMin) perMin += data.prodPerMin;
    }
  });
  return perMin;
}

function harvestAll(state) {
  let total = 0;
  state.facilities.forEach(f => {
    if (f.building) return;
    if ((f.type === 'farm' || f.type === 'mine') && f.accumulated > 0) {
      const amount = Math.floor(f.accumulated);
      total += amount;
      f.accumulated -= amount;
    }
  });
  if (total > 0) {
    state.resources.supplies += total;
    addLog(state, `보급품 ${total} 수확!`);
  }
  return total;
}

/* ---------- 장비 시스템 ---------- */
function generateEquipment(tier, forceGrade, forceSlot) {
  const grade = forceGrade || gradePick(DATA.equipGradeDistribution[tier]);
  const slot = forceSlot || pick(DATA.slots);
  const eq = {
    id: uid(),
    slot: slot,
    grade: grade,
    baseStats: {},
    options: [],
  };

  // 베이스 스탯
  if (slot === 'weapon') {
    eq.baseStats.atk = randInt(...DATA.weaponBase[grade]);
  } else if (slot === 'armor') {
    eq.baseStats.def = randInt(...DATA.armorBaseDef[grade]);
    eq.baseStats.hp = randInt(...DATA.armorBaseHp[grade]);
  } else {
    // 부적: SPD 또는 LUCK
    if (Math.random() < 0.5) {
      eq.baseStats.spd = randInt(...DATA.charmBaseSpd[grade]);
    } else {
      eq.baseStats.luck = randInt(...DATA.charmBaseLuck[grade]);
    }
  }

  // 옵션 생성
  const optCount = DATA.gradeOptionCount[grade];
  const usedTypes = new Set();
  for (let i = 0; i < optCount; i++) {
    const available = DATA.allOptions.filter(o => !usedTypes.has(o.id));
    if (available.length === 0) break;
    const opt = pick(available);
    usedTypes.add(opt.id);
    const range = DATA.optionRanges[opt.id][grade];
    if (!range) continue;
    eq.options.push({
      id: opt.id,
      value: randInt(range[0], range[1]),
    });
  }

  return eq;
}

function equipmentName(eq) {
  const gradeTag = `[${eq.grade}]`;
  const slotName = DATA.slotLabels[eq.slot];
  let prefixStr = '';
  let suffixStr = '';
  eq.options.forEach(opt => {
    const def = DATA.optionMap[opt.id];
    if (!def) return;
    if (DATA.prefixOptions.find(p => p.id === opt.id)) {
      if (!prefixStr) prefixStr = def.label + ' ';
    } else {
      if (!suffixStr) suffixStr = ' ' + def.label;
    }
  });
  return `${gradeTag} ${prefixStr}${slotName}${suffixStr}`;
}

function equipmentStatsText(eq) {
  let parts = [];
  if (eq.baseStats.atk) parts.push(`ATK +${eq.baseStats.atk}`);
  if (eq.baseStats.def) parts.push(`DEF +${eq.baseStats.def}`);
  if (eq.baseStats.hp) parts.push(`HP +${eq.baseStats.hp}`);
  if (eq.baseStats.spd) parts.push(`SPD +${eq.baseStats.spd}`);
  if (eq.baseStats.luck) parts.push(`LUCK +${eq.baseStats.luck}`);
  eq.options.forEach(opt => {
    const def = DATA.optionMap[opt.id];
    if (!def) return;
    if (def.negative) {
      parts.push(`${def.stat} -${opt.value}${def.unit || ''}`);
    } else {
      parts.push(`${def.stat} +${opt.value}${def.unit || ''}`);
    }
  });
  return parts.join(', ');
}

function sellEquipment(state, eqId) {
  const idx = state.equipment.findIndex(e => e.id === eqId);
  if (idx === -1) return '장비를 찾을 수 없습니다.';
  const eq = state.equipment[idx];
  // 착용 중인지 확인
  for (const hero of state.heroes) {
    for (const s of DATA.slots) {
      if (hero.equipment[s] === eqId) return '착용 중인 장비는 판매할 수 없습니다.';
    }
  }
  const price = DATA.sellPrice[eq.grade];
  state.resources.supplies += price;
  state.equipment.splice(idx, 1);
  addLog(state, `${equipmentName(eq)} 판매 → 보급품 +${price}`);
  return null;
}

function equipItem(state, heroId, eqId, slot) {
  const hero = state.heroes.find(h => h.id === heroId);
  if (!hero) return '영웅을 찾을 수 없습니다.';
  const eq = state.equipment.find(e => e.id === eqId);
  if (!eq) return '장비를 찾을 수 없습니다.';
  if (eq.slot !== slot) return '장비 슬롯이 맞지 않습니다.';
  // 다른 영웅이 착용 중인지 확인
  for (const h of state.heroes) {
    if (h.equipment[slot] === eqId) {
      h.equipment[slot] = null;
    }
  }
  hero.equipment[slot] = eqId;
  return null;
}

function unequipItem(state, heroId, slot) {
  const hero = state.heroes.find(h => h.id === heroId);
  if (!hero) return;
  hero.equipment[slot] = null;
}

/* ---------- 장비 제작 ---------- */
function canCraftEquipment(state, grade, slot) {
  const forge = getForgeEffects(state);
  if (forge.level < 1) return '대장간이 필요합니다.';
  if (grade === 'R' && !forge.canCraftR) return '대장간 Lv.3이 필요합니다.';
  if (grade === 'E' && !forge.canCraftE) return '대장간 Lv.5가 필요합니다.';
  if (grade === 'L') return '전설 등급은 제작할 수 없습니다.';
  const cost = DATA.craftCost[grade];
  if (!cost) return '제작할 수 없는 등급입니다.';
  if (state.resources.supplies < cost.supplies) return '보급품이 부족합니다.';
  if (state.resources.soulStones < cost.soulStones) return '영혼석이 부족합니다.';
  if (state.forgeQueue) return '대장간이 사용 중입니다.';
  return null;
}

function craftEquipment(state, grade, slot) {
  const err = canCraftEquipment(state, grade, slot);
  if (err) return err;
  const cost = DATA.craftCost[grade];
  state.resources.supplies -= cost.supplies;
  state.resources.soulStones -= cost.soulStones;
  state.forgeQueue = {
    action: 'craft',
    grade: grade,
    slot: slot,
    timer: 0,
    duration: cost.time,
  };
  addLog(state, `${DATA.gradeLabels[grade]} ${DATA.slotLabels[slot]} 제작 시작!`);
  return null;
}

function completeForgeAction(state) {
  const q = state.forgeQueue;
  if (!q) return;
  if (q.action === 'craft') {
    const forge = getForgeEffects(state);
    const eq = generateEquipment(0, q.grade, q.slot);
    // R 제작 시 추가 옵션 확률
    if (q.grade === 'R' && forge.rExtraOption > 0 && Math.random() < forge.rExtraOption) {
      const used = new Set(eq.options.map(o => o.id));
      const available = DATA.allOptions.filter(o => !used.has(o.id));
      if (available.length > 0) {
        const opt = pick(available);
        const range = DATA.optionRanges[opt.id][q.grade];
        if (range) {
          eq.options.push({ id: opt.id, value: randInt(range[0], range[1]) });
        }
      }
    }
    state.equipment.push(eq);
    addLog(state, `제작 완료: ${equipmentName(eq)}`);
  } else if (q.action === 'synthesis') {
    completeSynthesis(state, q);
  }
  state.forgeQueue = null;
}

/* ---------- 장비 합성 ---------- */
function canSynthesize(state, eqId1, eqId2) {
  const forge = getForgeEffects(state);
  if (forge.level < 1) return '대장간이 필요합니다.';
  if (state.forgeQueue) return '대장간이 사용 중입니다.';
  const eq1 = state.equipment.find(e => e.id === eqId1);
  const eq2 = state.equipment.find(e => e.id === eqId2);
  if (!eq1 || !eq2) return '장비를 찾을 수 없습니다.';
  if (eq1.grade !== eq2.grade) return '같은 등급의 장비만 합성할 수 있습니다.';
  if (eq1.slot !== eq2.slot) return '같은 슬롯의 장비만 합성할 수 있습니다.';
  if (eq1.grade === 'L') return '전설 등급은 합성할 수 없습니다.';
  // 착용 중인지 확인
  for (const hero of state.heroes) {
    for (const s of DATA.slots) {
      if (hero.equipment[s] === eqId1 || hero.equipment[s] === eqId2) {
        return '착용 중인 장비는 합성할 수 없습니다.';
      }
    }
  }
  const key = eq1.grade + '>' + DATA.grades[DATA.grades.indexOf(eq1.grade) + 1];
  const synth = DATA.synthesis[key];
  if (!synth) return '합성할 수 없습니다.';
  const cost = Math.round(synth.cost * (1 - forge.costDiscount));
  if (state.resources.supplies < cost) return '보급품이 부족합니다.';
  return null;
}

function startSynthesis(state, eqId1, eqId2) {
  const err = canSynthesize(state, eqId1, eqId2);
  if (err) return err;
  const eq1 = state.equipment.find(e => e.id === eqId1);
  const forge = getForgeEffects(state);
  const nextGrade = DATA.grades[DATA.grades.indexOf(eq1.grade) + 1];
  const key = eq1.grade + '>' + nextGrade;
  const synth = DATA.synthesis[key];
  const cost = Math.round(synth.cost * (1 - forge.costDiscount));
  state.resources.supplies -= cost;

  state.forgeQueue = {
    action: 'synthesis',
    eqId1: eqId1,
    eqId2: eqId2,
    fromGrade: eq1.grade,
    toGrade: nextGrade,
    slot: eq1.slot,
    timer: 0,
    duration: 15, // 합성 시간 15초
  };
  addLog(state, `${DATA.gradeLabels[eq1.grade]} → ${DATA.gradeLabels[nextGrade]} 합성 시작!`);
  return null;
}

function completeSynthesis(state, q) {
  const eq1 = state.equipment.find(e => e.id === q.eqId1);
  const eq2 = state.equipment.find(e => e.id === q.eqId2);
  if (!eq1 || !eq2) { addLog(state, '합성 오류: 장비를 찾을 수 없습니다.'); return; }

  const forge = getForgeEffects(state);
  const key = q.fromGrade + '>' + q.toGrade;
  const synth = DATA.synthesis[key];
  let rate = synth.rate + forge.synthRateBonus;

  if (Math.random() < rate) {
    // 성공!
    const transferCoeff = DATA.transferCoeff[key] + forge.transferBonus;

    // 옵션 합산
    const optionMap = {};
    [...eq1.options, ...eq2.options].forEach(opt => {
      if (optionMap[opt.id]) {
        optionMap[opt.id] += opt.value;
      } else {
        optionMap[opt.id] = opt.value;
      }
    });

    // 전승계수 적용
    const mergedOptions = Object.entries(optionMap).map(([id, val]) => ({
      id: id,
      value: Math.floor(val * transferCoeff),
    })).filter(o => o.value > 0);

    // 최소 옵션 줄 수 보장
    const minOptions = DATA.gradeOptionCount[q.toGrade];
    const usedTypes = new Set(mergedOptions.map(o => o.id));
    while (mergedOptions.length < minOptions) {
      const available = DATA.allOptions.filter(o => !usedTypes.has(o.id));
      if (available.length === 0) break;
      const opt = pick(available);
      usedTypes.add(opt.id);
      const range = DATA.optionRanges[opt.id][q.toGrade];
      if (range) {
        mergedOptions.push({ id: opt.id, value: Math.round(randInt(range[0], range[1]) * 0.6) || 1 });
      }
    }

    // 결과 장비 생성
    const result = generateEquipment(0, q.toGrade, q.slot);
    result.options = mergedOptions;

    // 대성공
    const greatRate = DATA.greatSuccessBase + forge.greatSuccessBonus;
    let isGreat = false;
    if (Math.random() < greatRate) {
      isGreat = true;
      if (Math.random() < 0.5) {
        // 베이스 스탯 +10%
        for (const key of Object.keys(result.baseStats)) {
          result.baseStats[key] = Math.round(result.baseStats[key] * 1.1);
        }
      } else {
        // 추가 옵션 1줄
        const avail = DATA.allOptions.filter(o => !usedTypes.has(o.id));
        if (avail.length > 0) {
          const opt = pick(avail);
          const range = DATA.optionRanges[opt.id][q.toGrade];
          if (range) {
            result.options.push({ id: opt.id, value: Math.round(randInt(range[0], range[1]) * 0.5) || 1 });
          }
        }
      }
    }

    // 기존 장비 제거, 결과 추가
    state.equipment = state.equipment.filter(e => e.id !== q.eqId1 && e.id !== q.eqId2);
    state.equipment.push(result);
    addLog(state, `합성 성공! → ${equipmentName(result)}${isGreat ? ' ★대성공★' : ''}`);
  } else {
    // 실패
    const destroyFirst = Math.random() < 0.5;
    const destroyed = destroyFirst ? eq1 : eq2;
    const survived = destroyFirst ? eq2 : eq1;
    state.equipment = state.equipment.filter(e => e.id !== destroyed.id);
    const refund = Math.round(DATA.synthesis[key].cost * 0.2);
    state.resources.supplies += refund;
    addLog(state, `합성 실패... ${equipmentName(destroyed)} 파괴. 보급품 ${refund} 환급.`);
  }
}

/* ---------- 선물 시스템 ---------- */
function sendGift(state, targetCode, type, amount) {
  if (state.commanderLevel < DATA.giftLimits.minCommanderLevel) {
    return `지휘관 Lv.${DATA.giftLimits.minCommanderLevel} 이상이어야 합니다.`;
  }
  // 일일 리셋 체크
  const now = Date.now();
  const dayMs = 86400000;
  if (now - state.gifts.lastDailyReset > dayMs) {
    state.gifts.sentToday = 0;
    state.gifts.lastDailyReset = now;
  }
  if (state.gifts.sentToday >= DATA.giftLimits.dailySends) {
    return '오늘 전송 횟수를 초과했습니다. (3회/일)';
  }
  // 쿨타임
  const lastSend = state.gifts.lastSendTimes[targetCode] || 0;
  if (now - lastSend < DATA.giftLimits.cooldownMs) {
    const remain = Math.ceil((DATA.giftLimits.cooldownMs - (now - lastSend)) / 1000);
    return `같은 유저에게 ${formatTime(remain)} 후 재전송 가능합니다.`;
  }
  // 자원 확인
  if (type === 'supplies') {
    if (amount > DATA.giftLimits.maxSupplies) amount = DATA.giftLimits.maxSupplies;
    if (state.resources.supplies < amount) return '보급품이 부족합니다.';
    state.resources.supplies -= amount;
  } else {
    amount = 1;
    if (state.resources.soulStones < 1) return '영혼석이 부족합니다.';
    state.resources.soulStones -= 1;
  }

  state.gifts.sentToday++;
  state.gifts.lastSendTimes[targetCode] = now;

  // localStorage에 저장
  const giftKey = 'gift_' + targetCode;
  try {
    const existing = JSON.parse(localStorage.getItem(giftKey) || '[]');
    existing.push({
      from: state.gifts.myCode,
      type: type,
      amount: amount,
      time: now,
    });
    localStorage.setItem(giftKey, JSON.stringify(existing));
  } catch(e) {}

  addLog(state, `${targetCode}에게 ${type === 'supplies' ? '보급품 ' + amount : '영혼석 1'} 전송!`);
  return null;
}

function checkInbox(state) {
  const giftKey = 'gift_' + state.gifts.myCode;
  try {
    const gifts = JSON.parse(localStorage.getItem(giftKey) || '[]');
    if (gifts.length > 0) {
      state.gifts.inbox = gifts;
      localStorage.removeItem(giftKey);
    }
  } catch(e) {}
}

function claimGift(state, index) {
  if (index < 0 || index >= state.gifts.inbox.length) return;
  const gift = state.gifts.inbox[index];
  if (gift.type === 'supplies') {
    state.resources.supplies += gift.amount;
    addLog(state, `${gift.from}로부터 보급품 ${gift.amount} 수령!`);
  } else {
    state.resources.soulStones += gift.amount;
    addLog(state, `${gift.from}로부터 영혼석 ${gift.amount} 수령!`);
  }
  state.gifts.inbox.splice(index, 1);
}

/* ---------- 게임 틱 (1초마다) ---------- */
function gameTick(state, deltaSec) {
  deltaSec = deltaSec || 1;

  // 원정 진행
  for (let i = state.expeditions.length - 1; i >= 0; i--) {
    const exp = state.expeditions[i];
    if (!exp.active) continue;
    exp.elapsed += deltaSec;
    if (exp.elapsed >= exp.duration) {
      completeExpedition(state, exp);
    }
  }
  // 완료된 원정 정리
  state.expeditions = state.expeditions.filter(e => e.active);

  // 부상 회복
  state.heroes.forEach(hero => {
    if (hero.state === 'injured') {
      hero.injuryTimer -= deltaSec;
      if (hero.injuryTimer <= 0) {
        hero.state = 'idle';
        hero.injuryType = null;
        hero.injuryTimer = 0;
        addLog(state, `${hero.name} 부상 회복!`);
      }
    }
  });

  // 시설 건설/업그레이드
  state.facilities.forEach(f => {
    if (f.building) {
      f.buildTimer += deltaSec;
      if (f.buildTimer >= f.buildDuration) {
        completeFacilityBuild(state, f);
      }
    }
  });

  // 시설 생산 (분당 → 초당)
  state.facilities.forEach(f => {
    if (f.building) return;
    if (f.type === 'farm' || f.type === 'mine') {
      const data = DATA[f.type][f.level - 1];
      if (data && data.prodPerMin) {
        f.accumulated += (data.prodPerMin / 60) * deltaSec;
      }
    }
  });

  // 대장간 큐
  if (state.forgeQueue) {
    state.forgeQueue.timer += deltaSec;
    if (state.forgeQueue.timer >= state.forgeQueue.duration) {
      completeForgeAction(state);
    }
  }
}

/* ---------- 오프라인 진행 ---------- */
function processOffline(state) {
  const now = Date.now();
  let elapsed = Math.floor((now - state.lastTick) / 1000);
  if (elapsed <= 1) return 0;
  elapsed = Math.min(elapsed, DATA.maxOfflineSeconds);

  // 오프라인 동안은 원정/건설 완료 + 생산만 처리
  // 원정 완료
  state.expeditions.forEach(exp => {
    if (exp.active) {
      exp.elapsed += elapsed;
      if (exp.elapsed >= exp.duration) {
        completeExpedition(state, exp);
      }
    }
  });
  state.expeditions = state.expeditions.filter(e => e.active);

  // 부상 회복
  state.heroes.forEach(hero => {
    if (hero.state === 'injured') {
      hero.injuryTimer -= elapsed;
      if (hero.injuryTimer <= 0) {
        hero.state = 'idle';
        hero.injuryType = null;
        hero.injuryTimer = 0;
      }
    }
  });

  // 건설 완료
  state.facilities.forEach(f => {
    if (f.building) {
      f.buildTimer += elapsed;
      if (f.buildTimer >= f.buildDuration) {
        completeFacilityBuild(state, f);
      }
    }
  });

  // 생산 누적
  state.facilities.forEach(f => {
    if (f.building) return;
    if (f.type === 'farm' || f.type === 'mine') {
      const data = DATA[f.type][f.level - 1];
      if (data && data.prodPerMin) {
        f.accumulated += (data.prodPerMin / 60) * elapsed;
      }
    }
  });

  // 대장간 큐
  if (state.forgeQueue) {
    state.forgeQueue.timer += elapsed;
    if (state.forgeQueue.timer >= state.forgeQueue.duration) {
      completeForgeAction(state);
    }
  }

  state.lastTick = now;
  return elapsed;
}

/* ---------- 글로벌 게임 객체 ---------- */
const G = {
  state: null,
  init() {
    let saved = loadGame();
    if (saved) {
      G.state = saved;
      const offlineSec = processOffline(G.state);
      if (offlineSec > 60) {
        addLog(G.state, `${formatTime(offlineSec)} 동안 오프라인 생산이 진행되었습니다.`);
      }
    } else {
      G.state = createNewGame();
    }
  },
  tick() {
    gameTick(G.state);
    saveGame(G.state);
  },
};
