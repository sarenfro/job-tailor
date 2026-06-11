from pydantic import BaseModel
from typing import Optional
from datetime import datetime


class CoverLetterOut(BaseModel):
    id: int
    user_id: int
    job_id: int
    draft_text: str
    version: int
    created_at: Optional[datetime]
    updated_at: Optional[datetime]

    model_config = {"from_attributes": True}


class CoverLetterUpdate(BaseModel):
    draft_text: str
