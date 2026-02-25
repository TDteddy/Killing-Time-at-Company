"""
auth.py — JWT 토큰 + 비밀번호 해싱 (100% stdlib, 외부 라이브러리 불필요)
"""
import os
import hashlib
import hmac
import secrets
import time
import json
import base64
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy.orm import Session
from models import User, get_db

SECRET_KEY = os.environ.get("JWT_SECRET", "expedition-manager-secret-key-change-in-production")
ACCESS_TOKEN_EXPIRE_SECONDS = 72 * 3600  # 72시간

security = HTTPBearer()


# ══════════════════════════════════════════════
#  비밀번호 해싱 (PBKDF2-SHA256, stdlib)
# ══════════════════════════════════════════════
def hash_password(password: str) -> str:
    salt = secrets.token_hex(16)
    h = hashlib.pbkdf2_hmac("sha256", password.encode(), salt.encode(), 100000)
    return salt + ":" + h.hex()


def verify_password(plain: str, hashed: str) -> bool:
    parts = hashed.split(":", 1)
    if len(parts) != 2:
        return False
    salt, expected = parts
    h = hashlib.pbkdf2_hmac("sha256", plain.encode(), salt.encode(), 100000)
    return hmac.compare_digest(h.hex(), expected)


# ══════════════════════════════════════════════
#  JWT (순수 stdlib — HMAC-SHA256 only)
# ══════════════════════════════════════════════
def _b64url_encode(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode()


def _b64url_decode(s: str) -> bytes:
    padding = 4 - len(s) % 4
    if padding != 4:
        s += "=" * padding
    return base64.urlsafe_b64decode(s)


def create_access_token(user_id: int) -> str:
    header = {"alg": "HS256", "typ": "JWT"}
    payload = {
        "sub": str(user_id),
        "exp": int(time.time()) + ACCESS_TOKEN_EXPIRE_SECONDS,
    }
    h_enc = _b64url_encode(json.dumps(header, separators=(",", ":")).encode())
    p_enc = _b64url_encode(json.dumps(payload, separators=(",", ":")).encode())
    msg = f"{h_enc}.{p_enc}"
    sig = hmac.new(SECRET_KEY.encode(), msg.encode(), hashlib.sha256).digest()
    return f"{msg}.{_b64url_encode(sig)}"


def _decode_token(token: str) -> dict:
    parts = token.split(".")
    if len(parts) != 3:
        raise HTTPException(401, "유효하지 않은 토큰입니다.")
    h_enc, p_enc, s_enc = parts
    # 서명 검증
    msg = f"{h_enc}.{p_enc}"
    expected_sig = hmac.new(SECRET_KEY.encode(), msg.encode(), hashlib.sha256).digest()
    actual_sig = _b64url_decode(s_enc)
    if not hmac.compare_digest(expected_sig, actual_sig):
        raise HTTPException(401, "유효하지 않은 토큰입니다.")
    # 페이로드 파싱
    try:
        payload = json.loads(_b64url_decode(p_enc))
    except Exception:
        raise HTTPException(401, "유효하지 않은 토큰입니다.")
    # 만료 확인
    if payload.get("exp", 0) < time.time():
        raise HTTPException(401, "토큰이 만료되었습니다.")
    return payload


# ══════════════════════════════════════════════
#  FastAPI 인증 의존성
# ══════════════════════════════════════════════
def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(security),
    db: Session = Depends(get_db),
) -> User:
    payload = _decode_token(credentials.credentials)
    try:
        user_id = int(payload.get("sub"))
    except (ValueError, TypeError):
        raise HTTPException(401, "유효하지 않은 토큰입니다.")
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(401, "유저를 찾을 수 없습니다.")
    return user
