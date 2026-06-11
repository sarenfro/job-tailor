from sqlalchemy import Column, Integer, Text, DateTime, ForeignKey

from sqlalchemy.sql import func

from models.base import Base


class TailoredBullet(Base):
    __tablename__ = "tailored_bullets"

    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, default=1, nullable=False, index=True)
    job_id = Column(Integer, ForeignKey("jobs.id"), nullable=False)
    base_bullet_id = Column(Integer, ForeignKey("base_resume.id"), nullable=False)
    generated_text = Column(Text, nullable=False)
    version = Column(Integer, default=1)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
