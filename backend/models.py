"""
models.py — SQLAlchemy 모델 + DB 설정
"""
import os
from datetime import datetime
from sqlalchemy import create_engine, Column, Integer, String, Text, Boolean, DateTime, ForeignKey
from sqlalchemy.orm import sessionmaker, declarative_base, relationship

DB_PATH = os.path.join(os.path.dirname(__file__), "game.db")
DATABASE_URL = f"sqlite:///{DB_PATH}"

engine = create_engine(DATABASE_URL, connect_args={"check_same_thread": False})
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    username = Column(String(50), unique=True, nullable=False, index=True)
    password_hash = Column(String(255), nullable=False)
    user_code = Column(String(6), unique=True, nullable=False, index=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    game_state = relationship("GameState", back_populates="user", uselist=False)


class GameState(Base):
    __tablename__ = "game_states"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), unique=True, nullable=False)
    state_json = Column(Text, nullable=False)
    last_tick = Column(DateTime, default=datetime.utcnow)

    user = relationship("User", back_populates="game_state")


class Gift(Base):
    __tablename__ = "gifts"

    id = Column(Integer, primary_key=True, index=True)
    from_user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    from_user_code = Column(String(6), nullable=False)
    to_user_code = Column(String(6), nullable=False, index=True)
    gift_type = Column(String(20), nullable=False)  # 'supplies' or 'soulStones'
    amount = Column(Integer, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)
    claimed = Column(Boolean, default=False)


def init_db():
    Base.metadata.create_all(bind=engine)


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
