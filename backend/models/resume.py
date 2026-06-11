from sqlalchemy import Column, Integer, String, Text, DateTime

from sqlalchemy.sql import func

from models.base import Base


class BaseResumeBullet(Base):
    __tablename__ = "base_resume"

    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, default=1, nullable=False, index=True)
    section = Column(String, nullable=False)
    bullet_text = Column(Text, nullable=False)
    business_outcome = Column(Text, nullable=False)  # PROTECTED: preserved exactly during tailoring
    order_index = Column(Integer, nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
