from fastapi import APIRouter, Depends, HTTPException, UploadFile, File
from sqlalchemy.orm import Session
from pydantic import BaseModel

from services.db import get_db
from services import cover_letter_service
from schemas.cover_letter import CoverLetterOut

router = APIRouter()


class UpdateBody(BaseModel):
    draft_text: str


# ── Template management ────────────────────────────────────────────────────────

@router.get("/template/status")
def template_status(db: Session = Depends(get_db)):
    return cover_letter_service.get_template_status(db)


@router.post("/template")
async def upload_template(file: UploadFile = File(...), db: Session = Depends(get_db)):
    if not file.filename:
        raise HTTPException(400, "No file provided.")
    contents = await file.read()
    try:
        cover_letter_service.save_template(db, contents, file.filename)
    except ValueError as e:
        raise HTTPException(422, str(e))
    return {"ok": True, "filename": file.filename}


@router.delete("/template")
def delete_template(db: Session = Depends(get_db)):
    from models.document import Document
    db.query(Document).filter(
        Document.user_id == cover_letter_service.LOCAL_USER_ID,
        Document.type == cover_letter_service.TEMPLATE_TYPE,
    ).delete()
    db.commit()
    return {"ok": True}


# ── Cover letter CRUD ──────────────────────────────────────────────────────────

@router.get("/{job_id}", response_model=CoverLetterOut | None)
def get_cover_letter(job_id: int, db: Session = Depends(get_db)):
    return cover_letter_service.get_cover_letter(db, job_id)


@router.post("/{job_id}/generate", response_model=CoverLetterOut)
def generate_cover_letter(job_id: int, db: Session = Depends(get_db)):
    try:
        return cover_letter_service.generate_cover_letter(db, job_id)
    except ValueError as e:
        raise HTTPException(422, str(e))


@router.put("/{job_id}", response_model=CoverLetterOut)
def update_cover_letter(job_id: int, body: UpdateBody, db: Session = Depends(get_db)):
    return cover_letter_service.update_cover_letter(db, job_id, body.draft_text)
