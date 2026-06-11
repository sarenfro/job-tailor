from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from services.db import get_db
from services import profile_service
from schemas.profile import ProfileCreate, ProfileUpdate, ProfileOut

router = APIRouter()


@router.get("", response_model=ProfileOut | None)
def get_profile(db: Session = Depends(get_db)):
    return profile_service.get_profile(db)


@router.post("", response_model=ProfileOut)
def upsert_profile(data: ProfileCreate, db: Session = Depends(get_db)):
    return profile_service.upsert_profile(db, data)


@router.patch("", response_model=ProfileOut)
def update_profile(data: ProfileUpdate, db: Session = Depends(get_db)):
    profile = profile_service.update_profile(db, data)
    if not profile:
        raise HTTPException(status_code=404, detail="Profile not found")
    return profile
