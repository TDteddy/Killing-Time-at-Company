// ============================================================
// data.js — 원정대 매니저: 텍스트 프론티어 — 모든 게임 상수
// ============================================================
'use strict';

const DATA = {

  // ---- 원정 티어 요구 전투력 (T1~T10) ----
  tierPower: [55, 75, 100, 135, 180, 240, 320, 425, 560, 740],

  // ---- 영웅 ----
  heroCreationCost: { supplies: 60, soulStones: 1 },
  heroBaseStats: { atk: 10, def: 8, hp: 60, spd: 10, luck: 5 },
  // 레벨업 매 레벨
  levelUpPerLevel: { atk: 2, def: 2, hp: 10 },
  // SPD +1 at levels 3,6,9,12,15,18
  spdLevels: [3, 6, 9, 12, 15, 18],
  // LUCK +1 at levels 4,8,12,16,20
  luckLevels: [4, 8, 12, 16, 20],
  // XP table (index 0 = level 1→2)
  xpTable: [100, 130, 170, 220, 290, 380, 500, 650, 850],
  // level 10+: prev * 1.25 (rounded) — computed at runtime

  heroMaxBase: 3, // 기본 보유 한도
  heroMaxPerLevel: 5, // +1 per 5 commander levels

  // 부상 시간 (초)
  injuryDuration: { minor: 120, major: 360, critical: 720 },

  // 원정 XP (성공 기준, 실패 시 50%)
  expeditionXP: { gather: 25, explore: 35, plunder: 40 },

  // ---- 하수인 ----
  minions: {
    attacker: { cost: 10, power: 6, label: '공격병' },
    defender: { cost: 10, power: 6, label: '수비병' },
    scout:    { cost: 12, power: 5, label: '정찰병', spdReduction: 0.03, maxReduction: 0.15 }
  },
  maxMinionsPerExpedition: 6,

  // ---- 채집 원정 (안전) ----
  gather: [
    { time: 30, suppliesMin: 25, suppliesMax: 35, soulStone: 0.06, equipDrop: 0.05 },
    { time: 35, suppliesMin: 32, suppliesMax: 45, soulStone: 0.07, equipDrop: 0.06 },
    { time: 40, suppliesMin: 40, suppliesMax: 58, soulStone: 0.08, equipDrop: 0.07 },
    { time: 45, suppliesMin: 52, suppliesMax: 75, soulStone: 0.09, equipDrop: 0.08 },
    { time: 50, suppliesMin: 65, suppliesMax: 95, soulStone: 0.10, equipDrop: 0.09 },
    { time: 55, suppliesMin: 82, suppliesMax: 120, soulStone: 0.11, equipDrop: 0.10 },
    { time: 60, suppliesMin: 105, suppliesMax: 150, soulStone: 0.12, equipDrop: 0.11 },
    { time: 65, suppliesMin: 135, suppliesMax: 195, soulStone: 0.13, equipDrop: 0.12 },
    { time: 70, suppliesMin: 175, suppliesMax: 250, soulStone: 0.14, equipDrop: 0.13 },
    { time: 75, suppliesMin: 225, suppliesMax: 320, soulStone: 0.15, equipDrop: 0.15 },
  ],

  // ---- 탐사 원정 (중간) ----
  explore: [
    { time: 45,  suppliesMin: 18,  suppliesMax: 26,  soulStone: 0.10, equipDrop: 0.20 },
    { time: 52,  suppliesMin: 25,  suppliesMax: 36,  soulStone: 0.12, equipDrop: 0.24 },
    { time: 59,  suppliesMin: 34,  suppliesMax: 49,  soulStone: 0.14, equipDrop: 0.28 },
    { time: 66,  suppliesMin: 46,  suppliesMax: 66,  soulStone: 0.16, equipDrop: 0.32 },
    { time: 73,  suppliesMin: 62,  suppliesMax: 88,  soulStone: 0.18, equipDrop: 0.36 },
    { time: 80,  suppliesMin: 84,  suppliesMax: 120, soulStone: 0.20, equipDrop: 0.40 },
    { time: 87,  suppliesMin: 115, suppliesMax: 165, soulStone: 0.22, equipDrop: 0.44 },
    { time: 94,  suppliesMin: 155, suppliesMax: 225, soulStone: 0.24, equipDrop: 0.50 },
    { time: 101, suppliesMin: 210, suppliesMax: 300, soulStone: 0.25, equipDrop: 0.55 },
    { time: 108, suppliesMin: 280, suppliesMax: 400, soulStone: 0.25, equipDrop: 0.60 },
  ],
  // 탐사 부상 확률
  exploreInjury: {
    successBase: 0.02, successPerTier: 0.01,
    failBase: 0.08,    failPerTier: 0.02,
  },
  // 탐사 하수인 손실
  exploreMinionLoss: {
    successBase: 0, successPerTier: 0.005, successMax: 1,
    failBase: 0.10, failPerTier: 0.01, failMax: 1,
  },

  // ---- 약탈 원정 (위험) ----
  plunder: [
    { time: 60,  suppliesMin: 15,  suppliesMax: 25,  soulStone: 0.07, equipDrop: 0.10, land: [{v:1,p:60},{v:0,p:40}] },
    { time: 70,  suppliesMin: 22,  suppliesMax: 35,  soulStone: 0.08, equipDrop: 0.13, land: [{v:1,p:70},{v:2,p:10},{v:0,p:20}] },
    { time: 80,  suppliesMin: 32,  suppliesMax: 50,  soulStone: 0.09, equipDrop: 0.16, land: [{v:1,p:60},{v:2,p:20},{v:0,p:20}] },
    { time: 90,  suppliesMin: 46,  suppliesMax: 72,  soulStone: 0.10, equipDrop: 0.19, land: [{v:1,p:50},{v:2,p:30},{v:3,p:5},{v:0,p:15}] },
    { time: 100, suppliesMin: 66,  suppliesMax: 100, soulStone: 0.11, equipDrop: 0.22, land: [{v:1,p:40},{v:2,p:35},{v:3,p:10},{v:0,p:15}] },
    { time: 110, suppliesMin: 95,  suppliesMax: 140, soulStone: 0.12, equipDrop: 0.25, land: [{v:1,p:30},{v:2,p:40},{v:3,p:15},{v:4,p:5},{v:0,p:10}] },
    { time: 120, suppliesMin: 135, suppliesMax: 200, soulStone: 0.13, equipDrop: 0.28, land: [{v:1,p:20},{v:2,p:40},{v:3,p:25},{v:4,p:8},{v:0,p:7}] },
    { time: 130, suppliesMin: 190, suppliesMax: 280, soulStone: 0.14, equipDrop: 0.32, land: [{v:1,p:10},{v:2,p:35},{v:3,p:30},{v:4,p:15},{v:5,p:5},{v:0,p:5}] },
    { time: 140, suppliesMin: 260, suppliesMax: 380, soulStone: 0.15, equipDrop: 0.38, land: [{v:1,p:5},{v:2,p:30},{v:3,p:35},{v:4,p:20},{v:5,p:7},{v:6,p:3}] },
    { time: 150, suppliesMin: 360, suppliesMax: 520, soulStone: 0.17, equipDrop: 0.45, land: [{v:2,p:25},{v:3,p:35},{v:4,p:25},{v:5,p:10},{v:6,p:4},{v:7,p:1}] },
  ],
  // 약탈 부상 확률
  plunderInjury: {
    successBase: 0.06, successPerTier: 0.015,
    failBase: 0.15,    failPerTier: 0.025,
  },
  // 약탈 하수인 손실
  plunderMinionLoss: {
    successBase: 0.05, successPerTier: 0.01, successMax: 1,
    failBase: 0.20,    failPerTier: 0.02, failMax: 2,
  },

  // ---- 장비 등급별 원정 드랍 분포 (장비 드랍 시) ----
  equipGradeDistribution: [
    { C: 70, U: 30 },                          // T1
    { C: 60, U: 35, R: 5 },                    // T2
    { C: 50, U: 40, R: 10 },                   // T3
    { C: 40, U: 45, R: 15 },                   // T4
    { C: 30, U: 45, R: 22, E: 3 },             // T5
    { C: 20, U: 45, R: 30, E: 5 },             // T6
    { C: 15, U: 40, R: 35, E: 10 },            // T7
    { C: 10, U: 35, R: 38, E: 15, L: 2 },      // T8
    { C: 5,  U: 30, R: 40, E: 22, L: 3 },      // T9
    { C: 0,  U: 25, R: 42, E: 28, L: 5 },      // T10
  ],

  // ---- 시설 ----
  facilityLand: { farm: 1, mine: 1, outpost: 2, forge: 2 },
  facilityLabels: { farm: '농장', mine: '광산', outpost: '전초기지', forge: '대장간' },

  farm: [
    { cost: 40,   time: 60,   prodPerMin: 5 },
    { cost: 80,   time: 120,  prodPerMin: 9 },
    { cost: 160,  time: 300,  prodPerMin: 16 },
    { cost: 320,  time: 720,  prodPerMin: 28 },
    { cost: 640,  time: 1500, prodPerMin: 48 },
  ],
  mine: [
    { cost: 60,   time: 90,   prodPerMin: 7 },
    { cost: 120,  time: 180,  prodPerMin: 13 },
    { cost: 240,  time: 420,  prodPerMin: 23 },
    { cost: 480,  time: 900,  prodPerMin: 40 },
    { cost: 960,  time: 1800, prodPerMin: 70 },
  ],
  outpost: [
    { cost: 120,  time: 180,  effect: '원정 슬롯 +1' },
    { cost: 240,  time: 480,  effect: '원정 시간 -5%' },
    { cost: 480,  time: 1080, effect: '약탈 실패 시 하수인 손실 확률 -5%p' },
    { cost: 960,  time: 2400, effect: '원정 슬롯 +1 (누적 +2)' },
    { cost: 1920, time: 5400, effect: '원정 시간 -10%(누적 -15%), 성공확률 +3%p' },
  ],
  forge: [
    { cost: 100,  time: 120,  effect: 'C/U 제작 + 합성 해금' },
    { cost: 220,  time: 360,  effect: '합성 성공률 +3%p, 비용 -5%' },
    { cost: 480,  time: 900,  effect: 'R 확정 제작, 전승계수 +0.03' },
    { cost: 1050, time: 2100, effect: '합성 성공률 +4%p, R제작 추가옵션 10%' },
    { cost: 2300, time: 4800, effect: 'E 제작 3%, 합성 대성공 +5%p' },
  ],

  // ---- 장비 ----
  grades: ['C', 'U', 'R', 'E', 'L'],
  gradeLabels: { C: '일반', U: '고급', R: '희귀', E: '영웅', L: '전설' },
  gradeColors: { C: '#aaa', U: '#4a4', R: '#48f', E: '#c6f', L: '#fa0' },
  gradeOptionCount: { C: 0, U: 1, R: 2, E: 3, L: 4 },

  slots: ['weapon', 'armor', 'charm'],
  slotLabels: { weapon: '무기', armor: '방어구', charm: '부적' },

  weaponBase: { C: [2,4], U: [4,7], R: [7,12], E: [12,20], L: [20,32] },
  armorBaseDef: { C: [1,3], U: [3,5], R: [5,8], E: [8,13], L: [13,20] },
  armorBaseHp:  { C: [5,12], U: [12,22], R: [22,38], E: [38,60], L: [60,95] },
  charmBaseSpd:  { C: [0,1], U: [1,2], R: [2,3], E: [3,5], L: [5,7] },
  charmBaseLuck: { C: [1,2], U: [2,4], R: [4,7], E: [7,11], L: [11,16] },

  // 옵션 풀
  prefixOptions: [
    { id: 'atk',  label: '날카로운', stat: 'ATK' },
    { id: 'def',  label: '강철의',   stat: 'DEF' },
    { id: 'hp',   label: '생명의',   stat: 'HP' },
    { id: 'spd',  label: '신속한',   stat: 'SPD' },
    { id: 'luck', label: '행운의',   stat: 'LUCK' },
  ],
  suffixOptions: [
    { id: 'suppliesBonus', label: '탐욕',   stat: '보급품 획득량', unit: '%' },
    { id: 'landBonus',     label: '약탈',   stat: '토지 획득 확률', unit: '%p' },
    { id: 'timeReduction', label: '정찰',   stat: '원정 시간', unit: '%', negative: true },
    { id: 'equipDropBonus',label: '수확',   stat: '장비 드랍률', unit: '%p' },
    { id: 'injuryReduction',label:'보호',   stat: '부상 확률', unit: '%p', negative: true },
  ],

  // 등급별 옵션 수치 범위 [min, max]
  optionRanges: {
    atk:  { U: [1,2], R: [2,4], E: [4,7], L: [7,12] },
    def:  { U: [1,2], R: [2,4], E: [4,7], L: [7,12] },
    hp:   { U: [8,12], R: [14,22], E: [25,38], L: [45,70] },
    spd:  { U: [1,1], R: [1,2], E: [2,3], L: [3,5] },
    luck: { U: [1,2], R: [2,4], E: [4,6], L: [6,10] },
    suppliesBonus:  { U: [2,4], R: [4,7], E: [7,11], L: [11,16] },
    landBonus:      { U: [2,4], R: [4,7], E: [7,11], L: [11,16] },
    timeReduction:  { U: [3,5], R: [5,8], E: [8,12], L: [12,18] },
    equipDropBonus: { U: [2,3], R: [3,5], E: [5,8], L: [8,12] },
    injuryReduction:{ U: [3,5], R: [5,8], E: [8,12], L: [12,18] },
  },

  // 장비 제작 비용
  craftCost: {
    C: { supplies: 20, soulStones: 0, time: 10 },
    U: { supplies: 60, soulStones: 0, time: 20 },
    R: { supplies: 180, soulStones: 1, time: 40 },
    E: { supplies: 600, soulStones: 2, time: 90 },
  },

  // 장비 판매 가격
  sellPrice: { C: 8, U: 20, R: 55, E: 140, L: 350 },

  // 합성
  synthesis: {
    'C>U': { cost: 30, rate: 0.70 },
    'U>R': { cost: 80, rate: 0.55 },
    'R>E': { cost: 160, rate: 0.40 },
    'E>L': { cost: 320, rate: 0.25 },
  },
  transferCoeff: { 'C>U': 1.00, 'U>R': 0.95, 'R>E': 0.90, 'E>L': 0.85 },
  greatSuccessBase: 0.10,

  // ---- 선물 ----
  giftLimits: {
    dailySends: 3,
    maxSupplies: 200,
    maxSoulStones: 1,
    cooldownMs: 600000, // 10분
    minCommanderLevel: 3,
  },

  // ---- 오프라인 생산 최대 시간 (초) ----
  maxOfflineSeconds: 28800, // 8시간

  // ---- 영웅 이름 목록 ----
  heroFirstNames: [
    '카일','아렌','세라','리온','모건','칼라','에릭','미라','던컨','엘라',
    '토르','이나','하겐','루나','바론','피오나','가렌','비비안','오딘','제인',
    '레이','아리아','크로','실비아','다리우스','에밀리','헥터','로제','볼프','나디아',
    '아서','클레어','브루스','소피아','그레이','아이린','울릭','마야','로크','하나',
  ],

  heroTitles: [
    '용맹한','조용한','기민한','강인한','현명한','그림자','불꽃의','서리의',
    '바람의','번개의','고독한','충실한','광기의','축복받은','저주받은','무자비한',
  ],
};

// XP 테이블 확장 (레벨 10~20)
(function() {
  let last = DATA.xpTable[DATA.xpTable.length - 1];
  while (DATA.xpTable.length < 20) {
    last = Math.round(last * 1.25);
    DATA.xpTable.push(last);
  }
})();

// 전체 옵션 풀 (합쳐서 쉽게 접근)
DATA.allOptions = [...DATA.prefixOptions, ...DATA.suffixOptions];
DATA.optionMap = {};
DATA.allOptions.forEach(o => DATA.optionMap[o.id] = o);
