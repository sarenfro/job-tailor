from pydantic import BaseModel
from typing import Optional
from datetime import datetime


class ProfileCreate(BaseModel):
    first_name: str
    last_name: str
    background_blurb: str = ""


class ProfileUpdate(BaseModel):
    first_name: Optional[str] = None
    last_name: Optional[str] = None
    background_blurb: Optional[str] = None


class ProfileOut(BaseModel):
    id: int
    user_id: int
    first_name: str
    last_name: str
    background_blurb: str
    created_at: Optional[datetime]

    model_config = {"from_attributes": True}
