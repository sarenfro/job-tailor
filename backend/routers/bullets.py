from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from pydantic import BaseModel

from services.db import get_db
from services import bullet_service, keyword_service
from schemas.bullet import TailoredBulletOut

router = APIRouter()


class AcceptEditBody(BaseModel):
    text: str


@router.get("/{job_id}")
def get_bullets(job_id: int, db: Session = Depends(get_db)):
    return bullet_service.get_tailored_bullets(db, job_id)


@router.post("/{job_id}/generate")
def generate_bullets(job_id: int, db: Session = Depends(get_db)):
    try:
        bullet_service.generate_all_bullets(db, job_id)
        return bullet_service.get_tailored_bullets(db, job_id)
    except ValueError as e:
        raise HTTPException(422, str(e))


@router.post("/{job_id}/regenerate/{base_bullet_id}", response_model=TailoredBulletOut)
def regenerate_bullet(job_id: int, base_bullet_id: int, db: Session = Depends(get_db)):
    try:
        return bullet_service.regenerate_bullet(db, job_id, base_bullet_id)
    except ValueError as e:
        raise HTTPException(422, str(e))


@router.post("/{job_id}/accept/{base_bullet_id}", response_model=TailoredBulletOut)
def accept_edit(job_id: int, base_bullet_id: int, body: AcceptEditBody,
                db: Session = Depends(get_db)):
    return bullet_service.accept_edit(db, job_id, base_bullet_id, body.text)


@router.get("/{job_id}/keyword-coverage")
def keyword_coverage(job_id: int, db: Session = Depends(get_db)):
    try:
        return keyword_service.compute_keyword_coverage(db, job_id)
    except ValueError as e:
        raise HTTPException(422, str(e))


@router.get("/{job_id}/keyword-suggestions")
def keyword_suggestions(job_id: int, db: Session = Depends(get_db)):
    try:
        return keyword_service.suggest_keyword_additions(db, job_id)
    except ValueError as e:
        raise HTTPException(422, str(e))
