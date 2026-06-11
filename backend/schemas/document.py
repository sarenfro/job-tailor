from pydantic import BaseModel
from typing import Optional
from datetime import datetime


class DocumentOut(BaseModel):
    id: int
    user_id: int
    job_id: Optional[int]
    type: str
    file_path: str
    created_at: Optional[datetime]

    model_config = {"from_attributes": True}
