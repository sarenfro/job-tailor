from sqlalchemy import Column, Integer, String, DateTime, ForeignKey

from sqlalchemy.sql import func

from models.base import Base


class Document(Base):
    __tablename__ = "documents"

    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, default=1, nullable=False, index=True)
    job_id = Column(Integer, ForeignKey("jobs.id"), nullable=True)  # null for base_resume type
    type = Column(String, nullable=False)  # base_resume | resume_bullets | cover_letter
    file_path = Column(String, nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
