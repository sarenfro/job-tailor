from pydantic import BaseModel
from typing import Optional
from datetime import datetime, date


class JobCreate(BaseModel):
    raw_jd: Optional[str] = None
    url: Optional[str] = None


class JobUpdate(BaseModel):
    company: Optional[str] = None
    title: Optional[str] = None
    status: Optional[str] = None
    date_applied: Optional[date] = None
    follow_up_date: Optional[date] = None
    notes: Optional[str] = None


class ParsedJD(BaseModel):
    company: str
    title: str
    seniority: str
    must_have_skills: list[str]
    keywords: list[str]
    responsibilities: list[str]


class JobOut(BaseModel):
    id: int
    user_id: int
    company: Optional[str]
    title: Optional[str]
    url: Optional[str]
    raw_jd: Optional[str]
    parsed_jd_json: Optional[str]
    status: str
    date_added: Optional[datetime]
    date_applied: Optional[date]
    follow_up_date: Optional[date]
    notes: Optional[str]

    model_config = {"from_attributes": True}
