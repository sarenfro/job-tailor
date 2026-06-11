from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, UploadFile, File
from sqlalchemy.orm import Session

from services.db import get_db
from services import resume_service
from schemas.resume import BulletOut, ResumeConfirmRequest

router = APIRouter()


@router.get("", response_model=list[BulletOut])
def get_resume(db: Session = Depends(get_db)):
    return resume_service.get_base_resume(db)


@router.post("/parse")
async def parse_resume(file: UploadFile = File(...)):
    if not file.filename:
        raise HTTPException(status_code=400, detail="No file provided.")
    ext = Path(file.filename).suffix.lower()
    if ext not in (".pdf", ".doc", ".docx"):
        raise HTTPException(status_code=400, detail="Unsupported file type. Upload a PDF or Word document.")
    contents = await file.read()
    try:
        file_path = resume_service.save_upload(contents, file.filename)
        text = resume_service.extract_text(Path(file_path), file.filename)
        bullets = resume_service.parse_resume_text(text)
    except ValueError as e:
        raise HTTPException(status_code=422, detail=str(e))
    return {"bullets": [b.model_dump() for b in bullets], "temp_path": file_path}


@router.post("/confirm", response_model=list[BulletOut])
def confirm_resume(body: ResumeConfirmRequest, db: Session = Depends(get_db)):
    if not body.bullets:
        raise HTTPException(status_code=400, detail="No bullets to save.")
    return resume_service.confirm_base_resume(db, body.bullets, body.temp_path)


@router.delete("")
def clear_resume(db: Session = Depends(get_db)):
    resume_service.clear_base_resume(db)
    return {"ok": True}
