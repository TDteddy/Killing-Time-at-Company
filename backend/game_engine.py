"""
game_engine.py — 서버 사이드 게임 엔진 (engine.js 포팅)
모든 게임 로직이 여기서 실행됩니다. 클라이언트는 결과만 수신합니다.
"""
import random
import math
import time
import uuid as _uuid
from game_data import *


# ============================================================
#  유틸
# ============================================================
def uid():
    return _uuid.uuid4().hex[:8]


def clamp(lo, hi, v):
    return max(lo, min(hi, v))


def rand_int(a, b):
    return random.randint(a, b)


def weighted_pick(items):
    r = random.random() * 100
    cum = 0
    for it in items:
        cum += it["p"]
        if r < cum:
            return it["v"]
    return items[-1]["v"]


def grade_pick(dist):
    r = random.random() * 100
    cum = 0
    for grade, pct in dist.items():
        cum += pct
        if r < cum:
            return grade
    return list(dist.keys())[-1]


def format_time(sec):
    sec = math.ceil(sec)
    if sec < 60:
        return f"{sec}초"
    if sec < 3600:
        return f"{sec // 60}분 {sec % 60}초"
    h = sec // 3600
    m = (sec % 3600) // 60
    return f"{h}시간 {m}분"


TYPE_LABEL = {"gather": "채집", "explore": "탐사", "plunder": "약탈"}


# ============================================================
#  새 게임 상태 생성
# ============================================================
def create_new_game():
    return {
        "commanderLevel": 1,
        "commanderXP": 0,
        "resources": {"supplies": 120, "soulStones": 1, "land": 0, "usedLand": 0},
        "heroes": [],
        "minions": {"attacker": 0, "defender": 0, "scout": 0},
        "expeditions": [],
        "facilities": [],
        "equipment": [],
        "forgeQueue": None,
        "logs": [],
        "tutorialDone": False,
        "totalExpeditions": 0,
        "giftSentToday": 0,
        "giftLastSendTimes": {},
        "giftLastDailyReset": time.time(),
    }


# ============================================================
#  로그
# ============================================================
def add_log(state, msg):
    state["logs"].insert(0, {"text": msg, "time": time.time()})
    if len(state["logs"]) > 100:
        state["logs"] = state["logs"][:100]


# ============================================================
#  지휘관 레벨
# ============================================================
def get_commander_xp_needed(level):
    return 50 + level * 30


def add_commander_xp(state, amount):
    state["commanderXP"] += amount
    needed = get_commander_xp_needed(state["commanderLevel"])
    while state["commanderXP"] >= needed:
        state["commanderXP"] -= needed
        state["commanderLevel"] += 1
        add_log(state, f"⬆ 지휘관 레벨 {state['commanderLevel']} 달성!")
        needed = get_commander_xp_needed(state["commanderLevel"])


def get_hero_max(state):
    return HERO_MAX_BASE + state["commanderLevel"] // HERO_MAX_PER_LEVEL


# ============================================================
#  전초기지 / 대장간 효과
# ============================================================
def get_outpost_effects(state):
    eff = {"extraSlots": 0, "timeReduction": 0.0, "minionLossReduction": 0.0, "successBonus": 0.0}
    for f in state["facilities"]:
        if f["type"] != "outpost" or f["building"]:
            continue
        lv = f["level"]
        if lv >= 1: eff["extraSlots"] += 1
        if lv >= 2: eff["timeReduction"] += 0.05
        if lv >= 3: eff["minionLossReduction"] += 0.05
        if lv >= 4: eff["extraSlots"] += 1
        if lv >= 5:
            eff["timeReduction"] += 0.10
            eff["successBonus"] += 0.03
    return eff


def get_total_expedition_slots(state):
    return 1 + get_outpost_effects(state)["extraSlots"]


def get_forge_effects(state):
    eff = {"level": 0, "synthRateBonus": 0.0, "costDiscount": 0.0, "transferBonus": 0.0,
           "canCraftR": False, "canCraftE": False, "rExtraOption": 0.0, "greatSuccessBonus": 0.0}
    for f in state["facilities"]:
        if f["type"] != "forge" or f["building"]:
            continue
        eff["level"] = max(eff["level"], f["level"])
    lv = eff["level"]
    if lv >= 2: eff["synthRateBonus"] += 0.03; eff["costDiscount"] += 0.05
    if lv >= 3: eff["canCraftR"] = True; eff["transferBonus"] += 0.03
    if lv >= 4: eff["synthRateBonus"] += 0.04; eff["rExtraOption"] = 0.10
    if lv >= 5: eff["canCraftE"] = True; eff["greatSuccessBonus"] += 0.05
    return eff


# ============================================================
#  영웅 시스템
# ============================================================
def generate_hero_name():
    return random.choice(HERO_TITLES) + " " + random.choice(HERO_FIRST_NAMES)


def create_hero(state):
    cost = HERO_CREATION_COST
    r = state["resources"]
    if r["supplies"] < cost["supplies"] or r["soulStones"] < cost["soulStones"]:
        return "자원이 부족합니다."
    if len(state["heroes"]) >= get_hero_max(state):
        return "영웅 보유 한도에 도달했습니다."
    r["supplies"] -= cost["supplies"]
    r["soulStones"] -= cost["soulStones"]
    hero = {
        "id": uid(),
        "name": generate_hero_name(),
        "level": 1, "xp": 0,
        "stats": dict(HERO_BASE_STATS),
        "equipment": {"weapon": None, "armor": None, "charm": None},
        "state": "idle",
        "injuryType": None, "injuryTimer": 0,
    }
    state["heroes"].append(hero)
    add_log(state, f"새 영웅 [{hero['name']}] 영입!")
    return None


def _find_equip(state, eq_id):
    for eq in state["equipment"]:
        if eq["id"] == eq_id:
            return eq
    return None


def get_hero_power(state, hero):
    atk = hero["stats"]["atk"]
    def_ = hero["stats"]["def"]
    hp = hero["stats"]["hp"]
    spd = hero["stats"]["spd"]
    luck = hero["stats"]["luck"]
    for slot_key in SLOTS:
        eq_id = hero["equipment"].get(slot_key)
        if not eq_id:
            continue
        eq = _find_equip(state, eq_id)
        if not eq:
            hero["equipment"][slot_key] = None
            continue
        bs = eq.get("baseStats", {})
        atk += bs.get("atk", 0)
        def_ += bs.get("def", 0)
        hp += bs.get("hp", 0)
        spd += bs.get("spd", 0)
        luck += bs.get("luck", 0)
        for opt in eq.get("options", []):
            oid = opt["id"]
            if oid == "atk": atk += opt["value"]
            elif oid == "def": def_ += opt["value"]
            elif oid == "hp": hp += opt["value"]
            elif oid == "spd": spd += opt["value"]
            elif oid == "luck": luck += opt["value"]
    return atk * 2 + def_ * 2 + hp * 0.2 + spd * 1 + luck * 0.5


def get_hero_equip_bonuses(state, hero):
    bonuses = {"suppliesBonus": 0, "landBonus": 0, "timeReduction": 0, "equipDropBonus": 0, "injuryReduction": 0}
    for slot_key in SLOTS:
        eq_id = hero["equipment"].get(slot_key)
        if not eq_id:
            continue
        eq = _find_equip(state, eq_id)
        if not eq:
            continue
        for opt in eq.get("options", []):
            if opt["id"] in bonuses:
                bonuses[opt["id"]] += opt["value"]
    return bonuses


def get_hero_luck(state, hero):
    luck = hero["stats"]["luck"]
    for slot_key in SLOTS:
        eq_id = hero["equipment"].get(slot_key)
        if not eq_id:
            continue
        eq = _find_equip(state, eq_id)
        if not eq:
            continue
        luck += eq.get("baseStats", {}).get("luck", 0)
        for opt in eq.get("options", []):
            if opt["id"] == "luck":
                luck += opt["value"]
    return luck


def hero_gain_xp(state, hero, amount):
    hero["xp"] += amount
    while hero["level"] < 20:
        needed = XP_TABLE[hero["level"] - 1] if hero["level"] - 1 < len(XP_TABLE) else 999999
        if hero["xp"] < needed:
            break
        hero["xp"] -= needed
        hero["level"] += 1
        hero["stats"]["atk"] += LEVEL_UP_PER_LEVEL["atk"]
        hero["stats"]["def"] += LEVEL_UP_PER_LEVEL["def"]
        hero["stats"]["hp"] += LEVEL_UP_PER_LEVEL["hp"]
        if hero["level"] in SPD_LEVELS:
            hero["stats"]["spd"] += 1
        if hero["level"] in LUCK_LEVELS:
            hero["stats"]["luck"] += 1
        add_log(state, f"{hero['name']} 레벨 {hero['level']} 달성! (ATK {hero['stats']['atk']} DEF {hero['stats']['def']} HP {hero['stats']['hp']})")


# ============================================================
#  전투력 / 성공확률
# ============================================================
def calc_total_power(state, hero, minion_counts):
    power = get_hero_power(state, hero)
    power += minion_counts.get("attacker", 0) * MINIONS["attacker"]["power"]
    power += minion_counts.get("defender", 0) * MINIONS["defender"]["power"]
    power += minion_counts.get("scout", 0) * MINIONS["scout"]["power"]
    return power


def calc_success_rate(total_power, required_power, luck, outpost_bonus):
    rate = 0.50 + 0.50 * (total_power - required_power) / required_power
    rate += luck * 0.002
    rate += outpost_bonus
    return clamp(0.05, 0.95, rate)


# ============================================================
#  원정 시스템
# ============================================================
def can_start_expedition(state):
    active = sum(1 for e in state["expeditions"] if e["active"])
    return active < get_total_expedition_slots(state)


def start_expedition(state, exp_type, tier, hero_id, minion_counts):
    if exp_type not in ("gather", "explore", "plunder"):
        return "잘못된 원정 타입입니다."
    if tier < 0 or tier > 9:
        return "잘못된 티어입니다."
    if not can_start_expedition(state):
        return "원정 슬롯이 부족합니다."

    hero = next((h for h in state["heroes"] if h["id"] == hero_id), None)
    if not hero:
        return "영웅을 찾을 수 없습니다."
    if hero["state"] != "idle":
        return "이 영웅은 현재 사용할 수 없습니다."

    mc = {k: max(0, int(minion_counts.get(k, 0))) for k in ("attacker", "defender", "scout")}
    total = sum(mc.values())
    if total > MAX_MINIONS_PER_EXPEDITION:
        return "하수인이 너무 많습니다. (최대 6명)"
    if mc["attacker"] > state["minions"]["attacker"]:
        return "공격병이 부족합니다."
    if mc["defender"] > state["minions"]["defender"]:
        return "수비병이 부족합니다."
    if mc["scout"] > state["minions"]["scout"]:
        return "정찰병이 부족합니다."

    state["minions"]["attacker"] -= mc["attacker"]
    state["minions"]["defender"] -= mc["defender"]
    state["minions"]["scout"] -= mc["scout"]

    tier_data = EXPEDITION_DATA[exp_type][tier]
    duration = tier_data["time"]
    scout_count = mc.get("scout", 0)
    scout_reduction = min(scout_count * MINIONS["scout"]["spdReduction"], MINIONS["scout"]["maxReduction"])
    duration *= (1 - scout_reduction)
    outpost = get_outpost_effects(state)
    duration *= (1 - outpost["timeReduction"])
    eq_bonuses = get_hero_equip_bonuses(state, hero)
    duration *= (1 - eq_bonuses["timeReduction"] / 100)
    duration = max(5, round(duration))

    hero["state"] = "expedition"

    exp = {
        "id": uid(), "type": exp_type, "tier": tier,
        "heroId": hero_id, "minions": mc,
        "duration": duration, "elapsed": 0, "active": True,
    }
    state["expeditions"].append(exp)
    add_log(state, f"{hero['name']}이(가) {TYPE_LABEL[exp_type]} 원정(T{tier+1})에 출발! ({format_time(duration)})")
    return None


def _apply_injury(hero, severity):
    hero["state"] = "injured"
    hero["injuryType"] = severity
    hero["injuryTimer"] = INJURY_DURATION[severity]


def _return_minions(state, mc):
    state["minions"]["attacker"] += mc.get("attacker", 0)
    state["minions"]["defender"] += mc.get("defender", 0)
    state["minions"]["scout"] += mc.get("scout", 0)
    mc["attacker"] = 0
    mc["defender"] = 0
    mc["scout"] = 0


def _lose_minions(state, mc, count):
    to_return = dict(mc)
    lost = 0
    types = ["attacker", "defender", "scout"]
    while lost < count:
        available = [t for t in types if to_return[t] > 0]
        if not available:
            break
        t = random.choice(available)
        to_return[t] -= 1
        lost += 1
    state["minions"]["attacker"] += to_return["attacker"]
    state["minions"]["defender"] += to_return["defender"]
    state["minions"]["scout"] += to_return["scout"]
    mc["attacker"] = 0
    mc["defender"] = 0
    mc["scout"] = 0


def complete_expedition(state, exp):
    exp["active"] = False
    hero = next((h for h in state["heroes"] if h["id"] == exp["heroId"]), None)
    if not hero:
        return

    tier_data = EXPEDITION_DATA[exp["type"]][exp["tier"]]
    req_power = TIER_POWER[exp["tier"]]
    total_power = calc_total_power(state, hero, exp["minions"])
    luck = get_hero_luck(state, hero)
    outpost = get_outpost_effects(state)
    eq_bonuses = get_hero_equip_bonuses(state, hero)
    success_rate = calc_success_rate(total_power, req_power, luck, outpost["successBonus"])
    success = random.random() < success_rate

    total_minions = sum(exp["minions"].values())

    # XP
    base_xp = EXPEDITION_XP[exp["type"]]
    hero_gain_xp(state, hero, base_xp if success else base_xp // 2)
    add_commander_xp(state, (10 + exp["tier"] * 2) if success else (5 + exp["tier"]))
    state["totalExpeditions"] += 1

    if success:
        add_log(state, f"✓ {TYPE_LABEL[exp['type']]} 원정(T{exp['tier']+1}) 성공!")

        # 보급품
        supplies = rand_int(tier_data["sMin"], tier_data["sMax"])
        supplies = round(supplies * (1 + eq_bonuses["suppliesBonus"] / 100))
        state["resources"]["supplies"] += supplies
        add_log(state, f"  보급품 +{supplies}")

        # 영혼석
        soul_chance = tier_data["soul"] + luck * 0.004
        if random.random() < soul_chance:
            state["resources"]["soulStones"] += 1
            add_log(state, "  영혼석 +1")

        # 토지
        if exp["type"] == "plunder" and "land" in tier_data:
            land_gain = weighted_pick(tier_data["land"])
            if eq_bonuses["landBonus"] > 0 and land_gain == 0:
                if random.random() < eq_bonuses["landBonus"] / 100:
                    land_gain = 1
            if land_gain > 0:
                state["resources"]["land"] += land_gain
                add_log(state, f"  토지 +{land_gain}")

        # 장비
        drop_chance = tier_data["equip"] + luck * 0.004 + eq_bonuses["equipDropBonus"] / 100
        if random.random() < drop_chance:
            eq = generate_equipment(exp["tier"])
            state["equipment"].append(eq)
            add_log(state, f"  장비 획득: {equipment_name(eq)}")

        # 부상 + 하수인 (탐사/약탈)
        if exp["type"] in ("explore", "plunder"):
            inj_conf = EXPLORE_INJURY if exp["type"] == "explore" else PLUNDER_INJURY
            inj_chance = inj_conf["successBase"] + exp["tier"] * inj_conf["successPerTier"]
            inj_chance = max(0, inj_chance - eq_bonuses["injuryReduction"] / 100)
            if random.random() < inj_chance:
                _apply_injury(hero, "minor")
                add_log(state, f"  {hero['name']} 경상!")
            else:
                hero["state"] = "idle"

            ml_conf = EXPLORE_MINION_LOSS if exp["type"] == "explore" else PLUNDER_MINION_LOSS
            loss_chance = ml_conf["successBase"] + exp["tier"] * ml_conf["successPerTier"]
            loss_chance = max(0, loss_chance - outpost["minionLossReduction"])
            if total_minions > 0 and random.random() < loss_chance:
                lost = min(ml_conf["successMax"], total_minions)
                _lose_minions(state, exp["minions"], lost)
                add_log(state, f"  하수인 {lost}명 손실")
            else:
                _return_minions(state, exp["minions"])
        else:
            hero["state"] = "idle"
            _return_minions(state, exp["minions"])
    else:
        add_log(state, f"✗ {TYPE_LABEL[exp['type']]} 원정(T{exp['tier']+1}) 실패...")

        if exp["type"] in ("explore", "plunder"):
            inj_conf = EXPLORE_INJURY if exp["type"] == "explore" else PLUNDER_INJURY
            inj_chance = inj_conf["failBase"] + exp["tier"] * inj_conf["failPerTier"]
            inj_chance = max(0, inj_chance - eq_bonuses["injuryReduction"] / 100)
            if random.random() < inj_chance:
                severity = "critical" if random.random() < 0.3 else ("major" if random.random() < 0.5 else "minor")
                _apply_injury(hero, severity)
                labels = {"minor": "경상", "major": "중상", "critical": "치명상"}
                add_log(state, f"  {hero['name']} {labels[severity]}!")
            else:
                hero["state"] = "idle"

            ml_conf = EXPLORE_MINION_LOSS if exp["type"] == "explore" else PLUNDER_MINION_LOSS
            loss_chance = ml_conf["failBase"] + exp["tier"] * ml_conf["failPerTier"]
            loss_chance = max(0, loss_chance - outpost["minionLossReduction"])
            if total_minions > 0 and random.random() < loss_chance:
                lost = min(ml_conf["failMax"], total_minions)
                _lose_minions(state, exp["minions"], lost)
                add_log(state, f"  하수인 {lost}명 손실")
            else:
                _return_minions(state, exp["minions"])
        else:
            hero["state"] = "idle"
            _return_minions(state, exp["minions"])


# ============================================================
#  시설 시스템
# ============================================================
def can_build_facility(state, fac_type):
    land_cost = FACILITY_LAND[fac_type]
    free_land = state["resources"]["land"] - state["resources"]["usedLand"]
    if free_land < land_cost:
        return "토지가 부족합니다."
    existing = [f for f in state["facilities"] if f["type"] == fac_type]
    if fac_type in ("outpost", "forge") and len(existing) > 0:
        return f"{FACILITY_LABELS[fac_type]}은(는) 1개만 건설할 수 있습니다."
    level_data = FACILITY_DATA[fac_type][0]
    if state["resources"]["supplies"] < level_data["cost"]:
        return "보급품이 부족합니다."
    return None


def build_facility(state, fac_type):
    if fac_type not in FACILITY_DATA:
        return "잘못된 시설 타입입니다."
    err = can_build_facility(state, fac_type)
    if err:
        return err
    level_data = FACILITY_DATA[fac_type][0]
    state["resources"]["supplies"] -= level_data["cost"]
    state["resources"]["usedLand"] += FACILITY_LAND[fac_type]
    facility = {
        "id": uid(), "type": fac_type, "level": 1,
        "building": True, "isUpgrade": False,
        "buildTimer": 0, "buildDuration": level_data["time"],
        "accumulated": 0,
    }
    state["facilities"].append(facility)
    add_log(state, f"{FACILITY_LABELS[fac_type]} 건설 시작! ({format_time(level_data['time'])})")
    return None


def upgrade_facility(state, facility_id):
    f = next((x for x in state["facilities"] if x["id"] == facility_id), None)
    if not f:
        return "시설을 찾을 수 없습니다."
    if f["building"]:
        return "건설 중입니다."
    if f["level"] >= 5:
        return "최대 레벨입니다."
    next_data = FACILITY_DATA[f["type"]][f["level"]]
    if not next_data:
        return "최대 레벨입니다."
    if state["resources"]["supplies"] < next_data["cost"]:
        return "보급품이 부족합니다."
    state["resources"]["supplies"] -= next_data["cost"]
    f["building"] = True
    f["isUpgrade"] = True
    f["buildTimer"] = 0
    f["buildDuration"] = next_data["time"]
    add_log(state, f"{FACILITY_LABELS[f['type']]} Lv.{f['level']+1} 업그레이드 시작!")
    return None


def complete_facility_build(state, facility):
    facility["building"] = False
    if facility["isUpgrade"]:
        facility["level"] += 1
    facility["isUpgrade"] = False
    facility["buildTimer"] = 0
    facility["buildDuration"] = 0
    add_log(state, f"{FACILITY_LABELS[facility['type']]} Lv.{facility['level']} 완성!")


def get_facility_production(state):
    per_min = 0
    for f in state["facilities"]:
        if f["building"]:
            continue
        if f["type"] in ("farm", "mine"):
            data = FACILITY_DATA[f["type"]][f["level"] - 1]
            per_min += data.get("prodPerMin", 0)
    return per_min


def harvest_all(state):
    total = 0
    for f in state["facilities"]:
        if f["building"]:
            continue
        if f["type"] in ("farm", "mine") and f["accumulated"] > 0:
            amount = int(f["accumulated"])
            total += amount
            f["accumulated"] -= amount
    if total > 0:
        state["resources"]["supplies"] += total
        add_log(state, f"보급품 {total} 수확!")
    return total


# ============================================================
#  장비 시스템
# ============================================================
def generate_equipment(tier, force_grade=None, force_slot=None):
    grade = force_grade or grade_pick(EQUIP_GRADE_DIST[tier])
    slot = force_slot or random.choice(SLOTS)
    eq = {"id": uid(), "slot": slot, "grade": grade, "baseStats": {}, "options": []}

    if slot == "weapon":
        eq["baseStats"]["atk"] = rand_int(*WEAPON_BASE[grade])
    elif slot == "armor":
        eq["baseStats"]["def"] = rand_int(*ARMOR_BASE_DEF[grade])
        eq["baseStats"]["hp"] = rand_int(*ARMOR_BASE_HP[grade])
    else:
        if random.random() < 0.5:
            eq["baseStats"]["spd"] = rand_int(*CHARM_BASE_SPD[grade])
        else:
            eq["baseStats"]["luck"] = rand_int(*CHARM_BASE_LUCK[grade])

    opt_count = GRADE_OPTION_COUNT[grade]
    used = set()
    for _ in range(opt_count):
        available = [o for o in ALL_OPTIONS if o["id"] not in used]
        if not available:
            break
        opt_def = random.choice(available)
        used.add(opt_def["id"])
        rng = OPTION_RANGES.get(opt_def["id"], {}).get(grade)
        if not rng:
            continue
        eq["options"].append({"id": opt_def["id"], "value": rand_int(*rng)})

    return eq


def equipment_name(eq):
    grade_tag = f"[{eq['grade']}]"
    slot_name = SLOT_LABELS[eq["slot"]]
    prefix_str = ""
    suffix_str = ""
    for opt in eq.get("options", []):
        od = OPTION_MAP.get(opt["id"])
        if not od:
            continue
        if opt["id"] in PREFIX_IDS:
            if not prefix_str:
                prefix_str = od["label"] + " "
        else:
            if not suffix_str:
                suffix_str = " " + od["label"]
    return f"{grade_tag} {prefix_str}{slot_name}{suffix_str}"


def sell_equipment(state, eq_id):
    idx = next((i for i, e in enumerate(state["equipment"]) if e["id"] == eq_id), None)
    if idx is None:
        return "장비를 찾을 수 없습니다."
    eq = state["equipment"][idx]
    for hero in state["heroes"]:
        for s in SLOTS:
            if hero["equipment"].get(s) == eq_id:
                return "착용 중인 장비는 판매할 수 없습니다."
    price = SELL_PRICE[eq["grade"]]
    state["resources"]["supplies"] += price
    state["equipment"].pop(idx)
    add_log(state, f"{equipment_name(eq)} 판매 → 보급품 +{price}")
    return None


def equip_item(state, hero_id, eq_id, slot):
    hero = next((h for h in state["heroes"] if h["id"] == hero_id), None)
    if not hero:
        return "영웅을 찾을 수 없습니다."
    eq = _find_equip(state, eq_id)
    if not eq:
        return "장비를 찾을 수 없습니다."
    if eq["slot"] != slot:
        return "장비 슬롯이 맞지 않습니다."
    for h in state["heroes"]:
        if h["equipment"].get(slot) == eq_id:
            h["equipment"][slot] = None
    hero["equipment"][slot] = eq_id
    return None


def unequip_item(state, hero_id, slot):
    hero = next((h for h in state["heroes"] if h["id"] == hero_id), None)
    if hero:
        hero["equipment"][slot] = None


def delete_hero(state, hero_id):
    hero = next((h for h in state["heroes"] if h["id"] == hero_id), None)
    if not hero:
        return "영웅을 찾을 수 없습니다."
    if hero["state"] == "expedition":
        return "원정 중인 영웅은 해고할 수 없습니다."
    for s in SLOTS:
        hero["equipment"][s] = None
    state["heroes"] = [h for h in state["heroes"] if h["id"] != hero_id]
    add_log(state, f"{hero['name']} 해고됨.")
    return None


# ============================================================
#  장비 제작 / 합성
# ============================================================
def craft_equipment(state, grade, slot):
    if grade not in CRAFT_COST:
        return "제작할 수 없는 등급입니다."
    if slot not in SLOTS:
        return "잘못된 슬롯입니다."
    forge = get_forge_effects(state)
    if forge["level"] < 1:
        return "대장간이 필요합니다."
    if grade == "R" and not forge["canCraftR"]:
        return "대장간 Lv.3이 필요합니다."
    if grade == "E" and not forge["canCraftE"]:
        return "대장간 Lv.5가 필요합니다."
    if grade == "L":
        return "전설 등급은 제작할 수 없습니다."
    cost = CRAFT_COST[grade]
    if state["resources"]["supplies"] < cost["supplies"]:
        return "보급품이 부족합니다."
    if state["resources"]["soulStones"] < cost["soulStones"]:
        return "영혼석이 부족합니다."
    if state["forgeQueue"]:
        return "대장간이 사용 중입니다."

    state["resources"]["supplies"] -= cost["supplies"]
    state["resources"]["soulStones"] -= cost["soulStones"]
    state["forgeQueue"] = {
        "action": "craft", "grade": grade, "slot": slot,
        "timer": 0, "duration": cost["time"],
    }
    add_log(state, f"{GRADE_LABELS[grade]} {SLOT_LABELS[slot]} 제작 시작!")
    return None


def start_synthesis(state, eq_id1, eq_id2):
    forge = get_forge_effects(state)
    if forge["level"] < 1:
        return "대장간이 필요합니다."
    if state["forgeQueue"]:
        return "대장간이 사용 중입니다."
    eq1 = _find_equip(state, eq_id1)
    eq2 = _find_equip(state, eq_id2)
    if not eq1 or not eq2:
        return "장비를 찾을 수 없습니다."
    if eq1["grade"] != eq2["grade"]:
        return "같은 등급의 장비만 합성할 수 있습니다."
    if eq1["slot"] != eq2["slot"]:
        return "같은 슬롯의 장비만 합성할 수 있습니다."
    if eq1["grade"] == "L":
        return "전설 등급은 합성할 수 없습니다."
    for hero in state["heroes"]:
        for s in SLOTS:
            if hero["equipment"].get(s) in (eq_id1, eq_id2):
                return "착용 중인 장비는 합성할 수 없습니다."
    gi = GRADES.index(eq1["grade"])
    next_grade = GRADES[gi + 1]
    key = f"{eq1['grade']}>{next_grade}"
    synth = SYNTHESIS.get(key)
    if not synth:
        return "합성할 수 없습니다."
    cost = round(synth["cost"] * (1 - forge["costDiscount"]))
    if state["resources"]["supplies"] < cost:
        return "보급품이 부족합니다."

    state["resources"]["supplies"] -= cost
    state["forgeQueue"] = {
        "action": "synthesis", "eqId1": eq_id1, "eqId2": eq_id2,
        "fromGrade": eq1["grade"], "toGrade": next_grade, "slot": eq1["slot"],
        "timer": 0, "duration": 15,
    }
    add_log(state, f"{GRADE_LABELS[eq1['grade']]} → {GRADE_LABELS[next_grade]} 합성 시작!")
    return None


def _complete_forge(state):
    q = state["forgeQueue"]
    if not q:
        return
    if q["action"] == "craft":
        forge = get_forge_effects(state)
        eq = generate_equipment(0, force_grade=q["grade"], force_slot=q["slot"])
        if q["grade"] == "R" and forge["rExtraOption"] > 0 and random.random() < forge["rExtraOption"]:
            used = {o["id"] for o in eq["options"]}
            available = [o for o in ALL_OPTIONS if o["id"] not in used]
            if available:
                opt_def = random.choice(available)
                rng = OPTION_RANGES.get(opt_def["id"], {}).get(q["grade"])
                if rng:
                    eq["options"].append({"id": opt_def["id"], "value": rand_int(*rng)})
        state["equipment"].append(eq)
        add_log(state, f"제작 완료: {equipment_name(eq)}")
    elif q["action"] == "synthesis":
        _complete_synthesis(state, q)
    state["forgeQueue"] = None


def _complete_synthesis(state, q):
    eq1 = _find_equip(state, q["eqId1"])
    eq2 = _find_equip(state, q["eqId2"])
    if not eq1 or not eq2:
        add_log(state, "합성 오류: 장비를 찾을 수 없습니다.")
        return

    forge = get_forge_effects(state)
    key = f"{q['fromGrade']}>{q['toGrade']}"
    synth = SYNTHESIS[key]
    rate = synth["rate"] + forge["synthRateBonus"]

    if random.random() < rate:
        transfer = TRANSFER_COEFF[key] + forge["transferBonus"]
        option_map = {}
        for opt in eq1.get("options", []) + eq2.get("options", []):
            if opt["id"] in option_map:
                option_map[opt["id"]] += opt["value"]
            else:
                option_map[opt["id"]] = opt["value"]

        merged = [{"id": oid, "value": max(1, int(val * transfer))} for oid, val in option_map.items() if int(val * transfer) > 0]

        min_opts = GRADE_OPTION_COUNT[q["toGrade"]]
        used_types = {o["id"] for o in merged}
        while len(merged) < min_opts:
            available = [o for o in ALL_OPTIONS if o["id"] not in used_types]
            if not available:
                break
            opt_def = random.choice(available)
            used_types.add(opt_def["id"])
            rng = OPTION_RANGES.get(opt_def["id"], {}).get(q["toGrade"])
            if rng:
                merged.append({"id": opt_def["id"], "value": max(1, round(rand_int(*rng) * 0.6))})

        result = generate_equipment(0, force_grade=q["toGrade"], force_slot=q["slot"])
        result["options"] = merged

        great_rate = GREAT_SUCCESS_BASE + forge["greatSuccessBonus"]
        is_great = random.random() < great_rate
        if is_great:
            if random.random() < 0.5:
                for k in result["baseStats"]:
                    result["baseStats"][k] = round(result["baseStats"][k] * 1.1)
            else:
                avail = [o for o in ALL_OPTIONS if o["id"] not in used_types]
                if avail:
                    opt_def = random.choice(avail)
                    rng = OPTION_RANGES.get(opt_def["id"], {}).get(q["toGrade"])
                    if rng:
                        result["options"].append({"id": opt_def["id"], "value": max(1, round(rand_int(*rng) * 0.5))})

        state["equipment"] = [e for e in state["equipment"] if e["id"] not in (q["eqId1"], q["eqId2"])]
        state["equipment"].append(result)
        add_log(state, f"합성 성공! → {equipment_name(result)}{'  ★대성공★' if is_great else ''}")
    else:
        destroyed = eq1 if random.random() < 0.5 else eq2
        state["equipment"] = [e for e in state["equipment"] if e["id"] != destroyed["id"]]
        refund = round(SYNTHESIS[key]["cost"] * 0.2)
        state["resources"]["supplies"] += refund
        add_log(state, f"합성 실패... {equipment_name(destroyed)} 파괴. 보급품 {refund} 환급.")


# ============================================================
#  하수인 모집
# ============================================================
def recruit_minion(state, minion_type):
    if minion_type not in MINIONS:
        return "잘못된 하수인 타입입니다."
    cost = MINIONS[minion_type]["cost"]
    if state["resources"]["supplies"] < cost:
        return "보급품이 부족합니다."
    state["resources"]["supplies"] -= cost
    state["minions"][minion_type] += 1
    add_log(state, f"{MINIONS[minion_type]['label']} 1명 모집!")
    return None


# ============================================================
#  게임 틱 (서버에서 실행)
# ============================================================
def game_tick(state, delta_sec):
    if delta_sec <= 0:
        return

    # 원정 진행
    completed = []
    for exp in state["expeditions"]:
        if not exp["active"]:
            continue
        exp["elapsed"] += delta_sec
        if exp["elapsed"] >= exp["duration"]:
            completed.append(exp)

    for exp in completed:
        complete_expedition(state, exp)

    state["expeditions"] = [e for e in state["expeditions"] if e["active"]]

    # 부상 회복
    for hero in state["heroes"]:
        if hero["state"] == "injured":
            hero["injuryTimer"] -= delta_sec
            if hero["injuryTimer"] <= 0:
                hero["state"] = "idle"
                hero["injuryType"] = None
                hero["injuryTimer"] = 0
                add_log(state, f"{hero['name']} 부상 회복!")

    # 시설 건설
    for f in state["facilities"]:
        if f["building"]:
            f["buildTimer"] += delta_sec
            if f["buildTimer"] >= f["buildDuration"]:
                complete_facility_build(state, f)

    # 시설 생산
    for f in state["facilities"]:
        if f["building"]:
            continue
        if f["type"] in ("farm", "mine"):
            data = FACILITY_DATA[f["type"]][f["level"] - 1]
            prod = data.get("prodPerMin", 0)
            if prod > 0:
                f["accumulated"] += (prod / 60) * delta_sec

    # 대장간 큐
    if state["forgeQueue"]:
        state["forgeQueue"]["timer"] += delta_sec
        if state["forgeQueue"]["timer"] >= state["forgeQueue"]["duration"]:
            _complete_forge(state)

    # 일일 선물 리셋
    now = time.time()
    if now - state.get("giftLastDailyReset", 0) > 86400:
        state["giftSentToday"] = 0
        state["giftLastDailyReset"] = now


def process_offline(state, last_tick_ts):
    """서버에서 저장된 last_tick 타임스탬프로 오프라인 진행"""
    now = time.time()
    elapsed = now - last_tick_ts
    if elapsed <= 1:
        return 0
    elapsed = min(elapsed, MAX_OFFLINE_SECONDS)
    game_tick(state, elapsed)
    if elapsed > 60:
        add_log(state, f"{format_time(elapsed)} 동안 오프라인 생산이 진행되었습니다.")
    return elapsed
