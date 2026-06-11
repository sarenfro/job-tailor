from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from services.db import get_db
from services import job_service
from schemas.job import JobCreate, JobUpdate, JobOut

router = APIRouter()


@router.get("", response_model=list[JobOut])
def list_jobs(db: Session = Depends(get_db)):
    return job_service.get_jobs(db)


@router.post("")
def create_job(data: JobCreate, db: Session = Depends(get_db)):
    if data.url and not data.raw_jd:
        try:
            result = job_service.create_job_from_url(db, data.url)
        except ValueError as e:
            raise HTTPException(status_code=422, detail=str(e))
        if result.get("thin"):
            raise HTTPException(
                status_code=422,
                detail={"thin": True,
                        "message": "Page content looks thin — paste the job description text instead.",
                        "text": result.get("text", "")},
            )
        return result["job"]
    if data.raw_jd:
        try:
            return job_service.create_job_from_paste(db, data.raw_jd, url=data.url)
        except ValueError as e:
            raise HTTPException(status_code=422, detail=str(e))
    raise HTTPException(status_code=400, detail="Provide either a URL or job description text.")


@router.get("/{job_id}", response_model=JobOut)
def get_job(job_id: int, db: Session = Depends(get_db)):
    job = job_service.get_job(db, job_id)
    if not job:
        raise HTTPException(404, "Job not found.")
    return job


@router.patch("/{job_id}", response_model=JobOut)
def update_job(job_id: int, data: JobUpdate, db: Session = Depends(get_db)):
    job = job_service.update_job(db, job_id, data)
    if not job:
        raise HTTPException(404, "Job not found.")
    return job


@router.delete("/{job_id}")
def delete_job(job_id: int, db: Session = Depends(get_db)):
    if not job_service.delete_job(db, job_id):
        raise HTTPException(404, "Job not found.")
    return {"ok": True}


@router.get("/{job_id}/fit-gap")
def fit_gap(job_id: int, db: Session = Depends(get_db)):
    try:
        return job_service.compute_fit_gap(db, job_id)
    except ValueError as e:
        raise HTTPException(422, str(e))
