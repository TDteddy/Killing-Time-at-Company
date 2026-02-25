"""
game_data.py — 게임 상수 (data.js 포팅)
"""
import math

# ---- 원정 티어 요구 전투력 (T1~T10) ----
TIER_POWER = [55, 75, 100, 135, 180, 240, 320, 425, 560, 740]

# ---- 영웅 ----
HERO_CREATION_COST = {"supplies": 60, "soulStones": 1}
HERO_BASE_STATS = {"atk": 10, "def": 8, "hp": 60, "spd": 10, "luck": 5}
LEVEL_UP_PER_LEVEL = {"atk": 2, "def": 2, "hp": 10}
SPD_LEVELS = {3, 6, 9, 12, 15, 18}
LUCK_LEVELS = {4, 8, 12, 16, 20}

HERO_MAX_BASE = 3
HERO_MAX_PER_LEVEL = 5  # +1 per 5 commander levels

INJURY_DURATION = {"minor": 120, "major": 360, "critical": 720}
EXPEDITION_XP = {"gather": 25, "explore": 35, "plunder": 40}

# XP 테이블 (index 0 = level 1→2)
XP_TABLE = [100, 130, 170, 220, 290, 380, 500, 650, 850]
_last = XP_TABLE[-1]
while len(XP_TABLE) < 20:
    _last = round(_last * 1.25)
    XP_TABLE.append(_last)

# ---- 하수인 ----
MINIONS = {
    "attacker": {"cost": 10, "power": 6, "label": "공격병"},
    "defender": {"cost": 10, "power": 6, "label": "수비병"},
    "scout":    {"cost": 12, "power": 5, "label": "정찰병", "spdReduction": 0.03, "maxReduction": 0.15},
}
MAX_MINIONS_PER_EXPEDITION = 6

# ---- 채집 원정 (안전) ----
GATHER = [
    {"time": 30, "sMin": 25, "sMax": 35, "soul": 0.06, "equip": 0.05},
    {"time": 35, "sMin": 32, "sMax": 45, "soul": 0.07, "equip": 0.06},
    {"time": 40, "sMin": 40, "sMax": 58, "soul": 0.08, "equip": 0.07},
    {"time": 45, "sMin": 52, "sMax": 75, "soul": 0.09, "equip": 0.08},
    {"time": 50, "sMin": 65, "sMax": 95, "soul": 0.10, "equip": 0.09},
    {"time": 55, "sMin": 82, "sMax": 120, "soul": 0.11, "equip": 0.10},
    {"time": 60, "sMin": 105, "sMax": 150, "soul": 0.12, "equip": 0.11},
    {"time": 65, "sMin": 135, "sMax": 195, "soul": 0.13, "equip": 0.12},
    {"time": 70, "sMin": 175, "sMax": 250, "soul": 0.14, "equip": 0.13},
    {"time": 75, "sMin": 225, "sMax": 320, "soul": 0.15, "equip": 0.15},
]

# ---- 탐사 원정 (중간) ----
EXPLORE = [
    {"time": 45,  "sMin": 18,  "sMax": 26,  "soul": 0.10, "equip": 0.20},
    {"time": 52,  "sMin": 25,  "sMax": 36,  "soul": 0.12, "equip": 0.24},
    {"time": 59,  "sMin": 34,  "sMax": 49,  "soul": 0.14, "equip": 0.28},
    {"time": 66,  "sMin": 46,  "sMax": 66,  "soul": 0.16, "equip": 0.32},
    {"time": 73,  "sMin": 62,  "sMax": 88,  "soul": 0.18, "equip": 0.36},
    {"time": 80,  "sMin": 84,  "sMax": 120, "soul": 0.20, "equip": 0.40},
    {"time": 87,  "sMin": 115, "sMax": 165, "soul": 0.22, "equip": 0.44},
    {"time": 94,  "sMin": 155, "sMax": 225, "soul": 0.24, "equip": 0.50},
    {"time": 101, "sMin": 210, "sMax": 300, "soul": 0.25, "equip": 0.55},
    {"time": 108, "sMin": 280, "sMax": 400, "soul": 0.25, "equip": 0.60},
]

EXPLORE_INJURY = {"successBase": 0.02, "successPerTier": 0.01, "failBase": 0.08, "failPerTier": 0.02}
EXPLORE_MINION_LOSS = {"successBase": 0, "successPerTier": 0.005, "successMax": 1,
                       "failBase": 0.10, "failPerTier": 0.01, "failMax": 1}

# ---- 약탈 원정 (위험) ----
PLUNDER = [
    {"time": 60,  "sMin": 15,  "sMax": 25,  "soul": 0.07, "equip": 0.10,
     "land": [{"v":1,"p":60},{"v":0,"p":40}]},
    {"time": 70,  "sMin": 22,  "sMax": 35,  "soul": 0.08, "equip": 0.13,
     "land": [{"v":1,"p":70},{"v":2,"p":10},{"v":0,"p":20}]},
    {"time": 80,  "sMin": 32,  "sMax": 50,  "soul": 0.09, "equip": 0.16,
     "land": [{"v":1,"p":60},{"v":2,"p":20},{"v":0,"p":20}]},
    {"time": 90,  "sMin": 46,  "sMax": 72,  "soul": 0.10, "equip": 0.19,
     "land": [{"v":1,"p":50},{"v":2,"p":30},{"v":3,"p":5},{"v":0,"p":15}]},
    {"time": 100, "sMin": 66,  "sMax": 100, "soul": 0.11, "equip": 0.22,
     "land": [{"v":1,"p":40},{"v":2,"p":35},{"v":3,"p":10},{"v":0,"p":15}]},
    {"time": 110, "sMin": 95,  "sMax": 140, "soul": 0.12, "equip": 0.25,
     "land": [{"v":1,"p":30},{"v":2,"p":40},{"v":3,"p":15},{"v":4,"p":5},{"v":0,"p":10}]},
    {"time": 120, "sMin": 135, "sMax": 200, "soul": 0.13, "equip": 0.28,
     "land": [{"v":1,"p":20},{"v":2,"p":40},{"v":3,"p":25},{"v":4,"p":8},{"v":0,"p":7}]},
    {"time": 130, "sMin": 190, "sMax": 280, "soul": 0.14, "equip": 0.32,
     "land": [{"v":1,"p":10},{"v":2,"p":35},{"v":3,"p":30},{"v":4,"p":15},{"v":5,"p":5},{"v":0,"p":5}]},
    {"time": 140, "sMin": 260, "sMax": 380, "soul": 0.15, "equip": 0.38,
     "land": [{"v":1,"p":5},{"v":2,"p":30},{"v":3,"p":35},{"v":4,"p":20},{"v":5,"p":7},{"v":6,"p":3}]},
    {"time": 150, "sMin": 360, "sMax": 520, "soul": 0.17, "equip": 0.45,
     "land": [{"v":2,"p":25},{"v":3,"p":35},{"v":4,"p":25},{"v":5,"p":10},{"v":6,"p":4},{"v":7,"p":1}]},
]

PLUNDER_INJURY = {"successBase": 0.06, "successPerTier": 0.015, "failBase": 0.15, "failPerTier": 0.025}
PLUNDER_MINION_LOSS = {"successBase": 0.05, "successPerTier": 0.01, "successMax": 1,
                       "failBase": 0.20, "failPerTier": 0.02, "failMax": 2}

EXPEDITION_DATA = {"gather": GATHER, "explore": EXPLORE, "plunder": PLUNDER}

# ---- 장비 등급별 원정 드랍 분포 ----
EQUIP_GRADE_DIST = [
    {"C": 70, "U": 30},
    {"C": 60, "U": 35, "R": 5},
    {"C": 50, "U": 40, "R": 10},
    {"C": 40, "U": 45, "R": 15},
    {"C": 30, "U": 45, "R": 22, "E": 3},
    {"C": 20, "U": 45, "R": 30, "E": 5},
    {"C": 15, "U": 40, "R": 35, "E": 10},
    {"C": 10, "U": 35, "R": 38, "E": 15, "L": 2},
    {"C": 5,  "U": 30, "R": 40, "E": 22, "L": 3},
    {"C": 0,  "U": 25, "R": 42, "E": 28, "L": 5},
]

# ---- 시설 ----
FACILITY_LAND = {"farm": 1, "mine": 1, "outpost": 2, "forge": 2}
FACILITY_LABELS = {"farm": "농장", "mine": "광산", "outpost": "전초기지", "forge": "대장간"}

FARM = [
    {"cost": 40,   "time": 60,   "prodPerMin": 5},
    {"cost": 80,   "time": 120,  "prodPerMin": 9},
    {"cost": 160,  "time": 300,  "prodPerMin": 16},
    {"cost": 320,  "time": 720,  "prodPerMin": 28},
    {"cost": 640,  "time": 1500, "prodPerMin": 48},
]
MINE = [
    {"cost": 60,   "time": 90,   "prodPerMin": 7},
    {"cost": 120,  "time": 180,  "prodPerMin": 13},
    {"cost": 240,  "time": 420,  "prodPerMin": 23},
    {"cost": 480,  "time": 900,  "prodPerMin": 40},
    {"cost": 960,  "time": 1800, "prodPerMin": 70},
]
OUTPOST = [
    {"cost": 120,  "time": 180,  "effect": "원정 슬롯 +1"},
    {"cost": 240,  "time": 480,  "effect": "원정 시간 -5%"},
    {"cost": 480,  "time": 1080, "effect": "약탈 실패 시 하수인 손실 확률 -5%p"},
    {"cost": 960,  "time": 2400, "effect": "원정 슬롯 +1 (누적 +2)"},
    {"cost": 1920, "time": 5400, "effect": "원정 시간 -10%(누적 -15%), 성공확률 +3%p"},
]
FORGE = [
    {"cost": 100,  "time": 120,  "effect": "C/U 제작 + 합성 해금"},
    {"cost": 220,  "time": 360,  "effect": "합성 성공률 +3%p, 비용 -5%"},
    {"cost": 480,  "time": 900,  "effect": "R 확정 제작, 전승계수 +0.03"},
    {"cost": 1050, "time": 2100, "effect": "합성 성공률 +4%p, R제작 추가옵션 10%"},
    {"cost": 2300, "time": 4800, "effect": "E 제작 3%, 합성 대성공 +5%p"},
]

FACILITY_DATA = {"farm": FARM, "mine": MINE, "outpost": OUTPOST, "forge": FORGE}

# ---- 장비 ----
GRADES = ["C", "U", "R", "E", "L"]
GRADE_LABELS = {"C": "일반", "U": "고급", "R": "희귀", "E": "영웅", "L": "전설"}
GRADE_OPTION_COUNT = {"C": 0, "U": 1, "R": 2, "E": 3, "L": 4}

SLOTS = ["weapon", "armor", "charm"]
SLOT_LABELS = {"weapon": "무기", "armor": "방어구", "charm": "부적"}

WEAPON_BASE = {"C": (2,4), "U": (4,7), "R": (7,12), "E": (12,20), "L": (20,32)}
ARMOR_BASE_DEF = {"C": (1,3), "U": (3,5), "R": (5,8), "E": (8,13), "L": (13,20)}
ARMOR_BASE_HP = {"C": (5,12), "U": (12,22), "R": (22,38), "E": (38,60), "L": (60,95)}
CHARM_BASE_SPD = {"C": (0,1), "U": (1,2), "R": (2,3), "E": (3,5), "L": (5,7)}
CHARM_BASE_LUCK = {"C": (1,2), "U": (2,4), "R": (4,7), "E": (7,11), "L": (11,16)}

# 옵션 풀
PREFIX_OPTIONS = [
    {"id": "atk",  "label": "날카로운", "stat": "ATK"},
    {"id": "def",  "label": "강철의",   "stat": "DEF"},
    {"id": "hp",   "label": "생명의",   "stat": "HP"},
    {"id": "spd",  "label": "신속한",   "stat": "SPD"},
    {"id": "luck", "label": "행운의",   "stat": "LUCK"},
]
SUFFIX_OPTIONS = [
    {"id": "suppliesBonus",   "label": "탐욕",  "stat": "보급품 획득량",   "unit": "%"},
    {"id": "landBonus",       "label": "약탈",  "stat": "토지 획득 확률",  "unit": "%p"},
    {"id": "timeReduction",   "label": "정찰",  "stat": "원정 시간",       "unit": "%", "negative": True},
    {"id": "equipDropBonus",  "label": "수확",  "stat": "장비 드랍률",     "unit": "%p"},
    {"id": "injuryReduction", "label": "보호",  "stat": "부상 확률",       "unit": "%p", "negative": True},
]
ALL_OPTIONS = PREFIX_OPTIONS + SUFFIX_OPTIONS
OPTION_MAP = {o["id"]: o for o in ALL_OPTIONS}
PREFIX_IDS = {o["id"] for o in PREFIX_OPTIONS}

OPTION_RANGES = {
    "atk":  {"U": (1,2), "R": (2,4), "E": (4,7), "L": (7,12)},
    "def":  {"U": (1,2), "R": (2,4), "E": (4,7), "L": (7,12)},
    "hp":   {"U": (8,12), "R": (14,22), "E": (25,38), "L": (45,70)},
    "spd":  {"U": (1,1), "R": (1,2), "E": (2,3), "L": (3,5)},
    "luck": {"U": (1,2), "R": (2,4), "E": (4,6), "L": (6,10)},
    "suppliesBonus":  {"U": (2,4), "R": (4,7), "E": (7,11), "L": (11,16)},
    "landBonus":      {"U": (2,4), "R": (4,7), "E": (7,11), "L": (11,16)},
    "timeReduction":  {"U": (3,5), "R": (5,8), "E": (8,12), "L": (12,18)},
    "equipDropBonus": {"U": (2,3), "R": (3,5), "E": (5,8), "L": (8,12)},
    "injuryReduction":{"U": (3,5), "R": (5,8), "E": (8,12), "L": (12,18)},
}

CRAFT_COST = {
    "C": {"supplies": 20, "soulStones": 0, "time": 10},
    "U": {"supplies": 60, "soulStones": 0, "time": 20},
    "R": {"supplies": 180, "soulStones": 1, "time": 40},
    "E": {"supplies": 600, "soulStones": 2, "time": 90},
}
SELL_PRICE = {"C": 8, "U": 20, "R": 55, "E": 140, "L": 350}

SYNTHESIS = {
    "C>U": {"cost": 30, "rate": 0.70},
    "U>R": {"cost": 80, "rate": 0.55},
    "R>E": {"cost": 160, "rate": 0.40},
    "E>L": {"cost": 320, "rate": 0.25},
}
TRANSFER_COEFF = {"C>U": 1.00, "U>R": 0.95, "R>E": 0.90, "E>L": 0.85}
GREAT_SUCCESS_BASE = 0.10

# ---- 선물 ----
GIFT_LIMITS = {
    "dailySends": 3,
    "maxSupplies": 200,
    "maxSoulStones": 1,
    "cooldownSec": 600,
    "minCommanderLevel": 3,
}

MAX_OFFLINE_SECONDS = 28800  # 8시간

# ---- 영웅 이름 ----
HERO_FIRST_NAMES = [
    "카일","아렌","세라","리온","모건","칼라","에릭","미라","던컨","엘라",
    "토르","이나","하겐","루나","바론","피오나","가렌","비비안","오딘","제인",
    "레이","아리아","크로","실비아","다리우스","에밀리","헥터","로제","볼프","나디아",
    "아서","클레어","브루스","소피아","그레이","아이린","울릭","마야","로크","하나",
]
HERO_TITLES = [
    "용맹한","조용한","기민한","강인한","현명한","그림자","불꽃의","서리의",
    "바람의","번개의","고독한","충실한","광기의","축복받은","저주받은","무자비한",
]
