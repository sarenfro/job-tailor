import os
from typing import Generator

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker, Session
from dotenv import load_dotenv

load_dotenv()

DATABASE_URL = os.getenv("DATABASE_URL", "sqlite:///./db/job_tailor.db")

connect_args = {"check_same_thread": False} if DATABASE_URL.startswith("sqlite") else {}
engine = create_engine(DATABASE_URL, connect_args=connect_args)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def init_db() -> None:
    from models.base import Base
    import models.profile      # noqa: F401
    import models.resume       # noqa: F401
    import models.job          # noqa: F401
    import models.bullet       # noqa: F401
    import models.document     # noqa: F401
    import models.cover_letter # noqa: F401

    Base.metadata.create_all(bind=engine)
