from pydantic import BaseModel
from typing import Optional
from datetime import datetime


class BulletIn(BaseModel):
    section: str
    bullet_text: str
    business_outcome: str
    order_index: int


class BulletOut(BaseModel):
    id: int
    user_id: int
    section: str
    bullet_text: str
    business_outcome: str
    order_index: int
    created_at: Optional[datetime]

    model_config = {"from_attributes": True}


class ParsedBullet(BaseModel):
    """Returned by the parse endpoint before the user confirms storage."""
    section: str
    bullet_text: str
    business_outcome: str
    order_index: int


class ResumeConfirmRequest(BaseModel):
    bullets: list[ParsedBullet]
    temp_path: str
