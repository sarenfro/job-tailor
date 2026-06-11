from sqlalchemy import Column, Integer, String, Text, DateTime, Date

from sqlalchemy.sql import func

from models.base import Base


class Job(Base):
    __tablename__ = "jobs"

    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, default=1, nullable=False, index=True)
    company = Column(String)
    title = Column(String)
    url = Column(String)
    raw_jd = Column(Text)
    parsed_jd_json = Column(Text)  # JSON string: company, title, seniority, must_have_skills, keywords, responsibilities
    status = Column(String, default="saved")  # saved | applied | interviewing | offer_reject | offer_accept | reject
    date_added = Column(DateTime(timezone=True), server_default=func.now())
    date_applied = Column(Date)
    follow_up_date = Column(Date)
    notes = Column(Text, default="")
