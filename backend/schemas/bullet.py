from pydantic import BaseModel
from typing import Optional
from datetime import datetime


class TailoredBulletOut(BaseModel):
    id: int
    user_id: int
    job_id: int
    base_bullet_id: int
    generated_text: str
    version: int
    created_at: Optional[datetime]

    model_config = {"from_attributes": True}


class RegenerateRequest(BaseModel):
    job_id: int
    base_bullet_id: int


class AcceptRequest(BaseModel):
    job_id: int
    base_bullet_id: int
    generated_text: str
