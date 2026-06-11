import os

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from services.db import get_db
from services import document_service

router = APIRouter()


@router.get("/{job_id}/status")
def doc_status(job_id: int, db: Session = Depends(get_db)):
    return document_service.get_export_status(db, job_id)


# ── Generate + download (triggers export) ────────────────────────────────────

@router.get("/{job_id}/resume")
def export_resume(job_id: int, db: Session = Depends(get_db)):
    try:
        file_path = document_service.export_resume_pdf(db, job_id)
    except ValueError as e:
        raise HTTPException(422, str(e))
    return FileResponse(
        file_path,
        media_type="application/pdf",
        filename=os.path.basename(file_path),
        headers={"Content-Disposition": f'attachment; filename="{os.path.basename(file_path)}"'},
    )


@router.get("/{job_id}/cover-letter")
def export_cover_letter(job_id: int, db: Session = Depends(get_db)):
    try:
        file_path = document_service.export_cover_letter_pdf(db, job_id)
    except ValueError as e:
        raise HTTPException(422, str(e))
    return FileResponse(
        file_path,
        media_type="application/pdf",
        filename=os.path.basename(file_path),
        headers={"Content-Disposition": f'attachment; filename="{os.path.basename(file_path)}"'},
    )


# ── Preview (serve existing, no regeneration) ─────────────────────────────────

@router.get("/{job_id}/resume/preview")
def preview_resume(job_id: int, db: Session = Depends(get_db)):
    status = document_service.get_export_status(db, job_id)
    if not status["resume"]:
        raise HTTPException(404, "No exported resume found. Export first.")
    return FileResponse(
        status["resume_path"],
        media_type="application/pdf",
        headers={"Content-Disposition": "inline"},
    )


@router.get("/{job_id}/cover-letter/preview")
def preview_cover_letter(job_id: int, db: Session = Depends(get_db)):
    status = document_service.get_export_status(db, job_id)
    if not status["cover_letter"]:
        raise HTTPException(404, "No exported cover letter found. Export first.")
    return FileResponse(
        status["cover_letter_path"],
        media_type="application/pdf",
        headers={"Content-Disposition": "inline"},
    )
