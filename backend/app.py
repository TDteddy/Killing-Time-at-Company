"""
app.py — FastAPI 메인 앱 (라우트 + 정적 파일 서빙)
모든 게임 로직은 서버에서 실행됩니다.
"""
import json
import time
import os
from datetime import datetime

from fastapi import FastAPI, Depends, HTTPException, status
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from models import init_db, get_db, User, GameState, Gift
from auth import hash_password, verify_password, create_access_token, get_current_user
from game_engine import (
    create_new_game, game_tick, process_offline, add_log,
    create_hero, recruit_minion, start_expedition,
    build_facility, upgrade_facility, harvest_all,
    craft_equipment, start_synthesis, sell_equipment,
    equip_item, unequip_item, delete_hero,
    get_facility_production, get_total_expedition_slots,
    get_hero_power, calc_total_power, calc_success_rate,
    get_hero_luck, get_outpost_effects, get_hero_equip_bonuses,
    format_time,
)
from game_data import GIFT_LIMITS, MINIONS

# ── 앱 생성 ──
app = FastAPI(title="원정대 매니저: 텍스트 프론티어")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

STATIC_DIR = os.path.join(os.path.dirname(os.path.dirname(__file__)))


# ── DB 초기화 ──
@app.on_event("startup")
def on_startup():
    init_db()


# ── 헬퍼: 상태 로드 + 틱 처리 ──
def load_and_tick(user: User, db: Session) -> dict:
    gs = db.query(GameState).filter(GameState.user_id == user.id).first()
    if not gs:
        raise HTTPException(404, "게임 상태가 없습니다.")
    state = json.loads(gs.state_json)
    last_ts = gs.last_tick.timestamp() if gs.last_tick else time.time()
    now = time.time()
    elapsed = now - last_ts
    if elapsed > 1:
        game_tick(state, min(elapsed, 28800))
    gs.state_json = json.dumps(state, ensure_ascii=False)
    gs.last_tick = datetime.utcnow()
    db.commit()
    return state


def save_state(user: User, state: dict, db: Session):
    gs = db.query(GameState).filter(GameState.user_id == user.id).first()
    gs.state_json = json.dumps(state, ensure_ascii=False)
    gs.last_tick = datetime.utcnow()
    db.commit()


# ══════════════════════════════════════════════
#  인증 API
# ══════════════════════════════════════════════
class RegisterReq(BaseModel):
    username: str = Field(min_length=2, max_length=20)
    password: str = Field(min_length=4, max_length=100)


class LoginReq(BaseModel):
    username: str
    password: str


def _generate_code(db: Session) -> str:
    chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
    import random
    for _ in range(100):
        code = "".join(random.choices(chars, k=6))
        if not db.query(User).filter(User.user_code == code).first():
            return code
    raise HTTPException(500, "코드 생성 실패")


@app.post("/api/register")
def register(req: RegisterReq, db: Session = Depends(get_db)):
    if db.query(User).filter(User.username == req.username).first():
        raise HTTPException(400, "이미 존재하는 아이디입니다.")
    user = User(
        username=req.username,
        password_hash=hash_password(req.password),
        user_code=_generate_code(db),
    )
    db.add(user)
    db.flush()
    new_state = create_new_game()
    add_log(new_state, "═══ 원정대 매니저: 텍스트 프론티어 ═══")
    add_log(new_state, "환영합니다, 지휘관! 영웅을 모집하고 원정을 보내 토지를 확보하세요.")
    add_log(new_state, "시작 지급: 보급품 120, 영혼석 1")
    add_log(new_state, "먼저 [영웅단] 탭에서 영웅을 모집하세요!")
    new_state["tutorialDone"] = True
    gs = GameState(
        user_id=user.id,
        state_json=json.dumps(new_state, ensure_ascii=False),
        last_tick=datetime.utcnow(),
    )
    db.add(gs)
    db.commit()
    token = create_access_token(user.id)
    return {"token": token, "username": user.username, "userCode": user.user_code}


@app.post("/api/login")
def login(req: LoginReq, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.username == req.username).first()
    if not user or not verify_password(req.password, user.password_hash):
        raise HTTPException(401, "아이디 또는 비밀번호가 올바르지 않습니다.")
    token = create_access_token(user.id)
    return {"token": token, "username": user.username, "userCode": user.user_code}


# ══════════════════════════════════════════════
#  게임 상태 API
# ══════════════════════════════════════════════
@app.get("/api/state")
def get_state(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    state = load_and_tick(user, db)
    return {"state": state, "userCode": user.user_code, "username": user.username}


# ══════════════════════════════════════════════
#  영웅 API
# ══════════════════════════════════════════════
@app.post("/api/hero/create")
def api_create_hero(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    state = load_and_tick(user, db)
    err = create_hero(state)
    if err:
        raise HTTPException(400, err)
    save_state(user, state, db)
    return {"state": state}


class DeleteHeroReq(BaseModel):
    heroId: str


@app.post("/api/hero/delete")
def api_delete_hero(req: DeleteHeroReq, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    state = load_and_tick(user, db)
    err = delete_hero(state, req.heroId)
    if err:
        raise HTTPException(400, err)
    save_state(user, state, db)
    return {"state": state}


# ══════════════════════════════════════════════
#  하수인 API
# ══════════════════════════════════════════════
class RecruitReq(BaseModel):
    minionType: str


@app.post("/api/minion/recruit")
def api_recruit(req: RecruitReq, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    state = load_and_tick(user, db)
    err = recruit_minion(state, req.minionType)
    if err:
        raise HTTPException(400, err)
    save_state(user, state, db)
    return {"state": state}


# ══════════════════════════════════════════════
#  원정 API
# ══════════════════════════════════════════════
class ExpeditionReq(BaseModel):
    type: str
    tier: int
    heroId: str
    minions: dict = Field(default_factory=lambda: {"attacker": 0, "defender": 0, "scout": 0})


@app.post("/api/expedition/start")
def api_start_expedition(req: ExpeditionReq, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    state = load_and_tick(user, db)
    err = start_expedition(state, req.type, req.tier, req.heroId, req.minions)
    if err:
        raise HTTPException(400, err)
    save_state(user, state, db)
    return {"state": state}


# ══════════════════════════════════════════════
#  시설 API
# ══════════════════════════════════════════════
class BuildReq(BaseModel):
    facilityType: str


@app.post("/api/facility/build")
def api_build(req: BuildReq, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    state = load_and_tick(user, db)
    err = build_facility(state, req.facilityType)
    if err:
        raise HTTPException(400, err)
    save_state(user, state, db)
    return {"state": state}


class UpgradeReq(BaseModel):
    facilityId: str


@app.post("/api/facility/upgrade")
def api_upgrade(req: UpgradeReq, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    state = load_and_tick(user, db)
    err = upgrade_facility(state, req.facilityId)
    if err:
        raise HTTPException(400, err)
    save_state(user, state, db)
    return {"state": state}


@app.post("/api/facility/harvest")
def api_harvest(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    state = load_and_tick(user, db)
    amount = harvest_all(state)
    save_state(user, state, db)
    return {"state": state, "harvested": amount}


# ══════════════════════════════════════════════
#  장비 API
# ══════════════════════════════════════════════
class CraftReq(BaseModel):
    grade: str
    slot: str


@app.post("/api/equipment/craft")
def api_craft(req: CraftReq, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    state = load_and_tick(user, db)
    err = craft_equipment(state, req.grade, req.slot)
    if err:
        raise HTTPException(400, err)
    save_state(user, state, db)
    return {"state": state}


class SynthReq(BaseModel):
    eqId1: str
    eqId2: str


@app.post("/api/equipment/synthesize")
def api_synth(req: SynthReq, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    state = load_and_tick(user, db)
    err = start_synthesis(state, req.eqId1, req.eqId2)
    if err:
        raise HTTPException(400, err)
    save_state(user, state, db)
    return {"state": state}


class SellReq(BaseModel):
    equipmentId: str


@app.post("/api/equipment/sell")
def api_sell(req: SellReq, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    state = load_and_tick(user, db)
    err = sell_equipment(state, req.equipmentId)
    if err:
        raise HTTPException(400, err)
    save_state(user, state, db)
    return {"state": state}


class EquipReq(BaseModel):
    heroId: str
    equipmentId: str
    slot: str


@app.post("/api/equipment/equip")
def api_equip(req: EquipReq, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    state = load_and_tick(user, db)
    err = equip_item(state, req.heroId, req.equipmentId, req.slot)
    if err:
        raise HTTPException(400, err)
    save_state(user, state, db)
    return {"state": state}


class UnequipReq(BaseModel):
    heroId: str
    slot: str


@app.post("/api/equipment/unequip")
def api_unequip(req: UnequipReq, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    state = load_and_tick(user, db)
    unequip_item(state, req.heroId, req.slot)
    save_state(user, state, db)
    return {"state": state}


# ══════════════════════════════════════════════
#  선물 API (DB 기반 진짜 유저간 전송)
# ══════════════════════════════════════════════
class SendGiftReq(BaseModel):
    targetCode: str
    giftType: str  # 'supplies' or 'soulStones'
    amount: int = 1


@app.post("/api/gift/send")
def api_send_gift(req: SendGiftReq, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    state = load_and_tick(user, db)

    if state["commanderLevel"] < GIFT_LIMITS["minCommanderLevel"]:
        raise HTTPException(400, f"지휘관 Lv.{GIFT_LIMITS['minCommanderLevel']} 이상이어야 합니다.")

    now = time.time()
    if now - state.get("giftLastDailyReset", 0) > 86400:
        state["giftSentToday"] = 0
        state["giftLastDailyReset"] = now
    if state["giftSentToday"] >= GIFT_LIMITS["dailySends"]:
        raise HTTPException(400, "오늘 전송 횟수를 초과했습니다. (3회/일)")

    target_code = req.targetCode.upper().strip()
    if target_code == user.user_code:
        raise HTTPException(400, "자신에게 보낼 수 없습니다.")

    target_user = db.query(User).filter(User.user_code == target_code).first()
    if not target_user:
        raise HTTPException(400, "존재하지 않는 유저 코드입니다.")

    last_send = state.get("giftLastSendTimes", {}).get(target_code, 0)
    if now - last_send < GIFT_LIMITS["cooldownSec"]:
        remain = int(GIFT_LIMITS["cooldownSec"] - (now - last_send))
        raise HTTPException(400, f"같은 유저에게 {format_time(remain)} 후 재전송 가능합니다.")

    if req.giftType == "supplies":
        amount = min(req.amount, GIFT_LIMITS["maxSupplies"])
        if state["resources"]["supplies"] < amount:
            raise HTTPException(400, "보급품이 부족합니다.")
        state["resources"]["supplies"] -= amount
    else:
        amount = 1
        if state["resources"]["soulStones"] < 1:
            raise HTTPException(400, "영혼석이 부족합니다.")
        state["resources"]["soulStones"] -= 1

    state["giftSentToday"] += 1
    if "giftLastSendTimes" not in state:
        state["giftLastSendTimes"] = {}
    state["giftLastSendTimes"][target_code] = now

    gift = Gift(
        from_user_id=user.id,
        from_user_code=user.user_code,
        to_user_code=target_code,
        gift_type=req.giftType,
        amount=amount,
    )
    db.add(gift)
    save_state(user, state, db)
    add_log(state, f"{target_code}에게 {'보급품 ' + str(amount) if req.giftType == 'supplies' else '영혼석 1'} 전송!")
    save_state(user, state, db)
    return {"state": state}


@app.get("/api/gift/inbox")
def api_gift_inbox(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    gifts = db.query(Gift).filter(
        Gift.to_user_code == user.user_code,
        Gift.claimed == False,
    ).order_by(Gift.created_at.desc()).all()
    return {"gifts": [
        {"id": g.id, "fromCode": g.from_user_code, "type": g.gift_type, "amount": g.amount}
        for g in gifts
    ]}


class ClaimGiftReq(BaseModel):
    giftId: int


@app.post("/api/gift/claim")
def api_claim_gift(req: ClaimGiftReq, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    state = load_and_tick(user, db)
    gift = db.query(Gift).filter(
        Gift.id == req.giftId,
        Gift.to_user_code == user.user_code,
        Gift.claimed == False,
    ).first()
    if not gift:
        raise HTTPException(400, "선물을 찾을 수 없습니다.")

    if gift.gift_type == "supplies":
        state["resources"]["supplies"] += gift.amount
        add_log(state, f"{gift.from_user_code}로부터 보급품 {gift.amount} 수령!")
    else:
        state["resources"]["soulStones"] += gift.amount
        add_log(state, f"{gift.from_user_code}로부터 영혼석 {gift.amount} 수령!")

    gift.claimed = True
    save_state(user, state, db)
    return {"state": state}


# ══════════════════════════════════════════════
#  정적 파일 + SPA 라우팅
# ══════════════════════════════════════════════
app.mount("/js", StaticFiles(directory=os.path.join(STATIC_DIR, "js")), name="js")
app.mount("/css", StaticFiles(directory=STATIC_DIR), name="css-root")


@app.get("/style.css")
def serve_css():
    return FileResponse(os.path.join(STATIC_DIR, "style.css"))


@app.get("/")
@app.get("/{path:path}")
def serve_spa(path: str = ""):
    if path.startswith("api/"):
        raise HTTPException(404)
    html_path = os.path.join(STATIC_DIR, "index.html")
    if os.path.exists(html_path):
        return FileResponse(html_path)
    raise HTTPException(404)


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("app:app", host="0.0.0.0", port=8000, reload=True)
