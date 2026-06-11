import json
import re
from sqlalchemy.orm import Session
from sqlalchemy import desc

import httpx
from readability import Document as ReadabilityDoc

from llm.client import generate
from models.job import Job
from models.resume import BaseResumeBullet
from schemas.job import ParsedJD, JobUpdate

LOCAL_USER_ID = 1

_PARSE_JD_SYSTEM = """\
You are a job description parser. Extract structured information from the job description text provided.

Return a JSON object with exactly these keys:
  company           — company name (string)
  title             — job title (string)
  seniority         — seniority level, e.g. "Senior", "Mid-level", "Entry-level", "Director" (string)
  must_have_skills  — required or clearly central technical and functional skills (array of strings)
  keywords          — important keywords and phrases relevant to resume matching (array of strings)
  responsibilities  — key responsibilities, one per item, one sentence each (array of strings)

Rules:
- Extract only what is explicitly stated. Do not infer or add skills not mentioned.
- must_have_skills: focus on qualifications listed as "required" or clearly central to the role.
- keywords: include both technical terms and domain-specific language from the JD.
- Never use em dashes in any output field.\
"""

_FIT_GAP_SYSTEM = """\
You are a resume-to-job fit analyzer. Given a list of required skills and a set of resume bullets, determine which skills are clearly represented and which are not.

Return a JSON object with exactly these keys:
  covered     — skills from must_have_skills clearly represented in the resume bullets
  not_covered — skills from must_have_skills with no clear representation in the resume bullets

Rules:
- Match semantically, not literally. "Python" matches "Python programming". "ML" matches "machine learning".
- Only mark a skill covered if there is genuine evidence in the bullets.
- When in doubt, put the skill in not_covered.
- This is an approximation to guide where to apply, NOT an ATS score.
- Never use em dashes in any output.\
"""


def _fetch_url(url: str) -> tuple[str, bool]:
    try:
        resp = httpx.get(url, timeout=10, follow_redirects=True,
                         headers={"User-Agent": "Mozilla/5.0 (compatible; job-tailor/1.0)"})
        resp.raise_for_status()
    except httpx.HTTPError as e:
        raise ValueError(f"Could not fetch URL: {e}") from e

    doc = ReadabilityDoc(resp.text)
    clean = re.sub(r"<[^>]+>", " ", doc.summary())
    clean = re.sub(r"\s+", " ", clean).strip()
    return clean, len(clean) < 500


def parse_jd_text(raw_jd: str) -> ParsedJD:
    raw = generate(
        system=_PARSE_JD_SYSTEM,
        user=f"<job_description>\n{raw_jd}\n</job_description>",
        json_mode=True,
        fast=True,
    )
    try:
        data = json.loads(raw)
    except json.JSONDecodeError as e:
        raise ValueError(f"LLM returned invalid JSON: {e}") from e
    return ParsedJD(
        company=data.get("company", ""),
        title=data.get("title", ""),
        seniority=data.get("seniority", ""),
        must_have_skills=data.get("must_have_skills", []),
        keywords=data.get("keywords", []),
        responsibilities=data.get("responsibilities", []),
    )


def create_job_from_paste(db: Session, raw_jd: str, url: str | None = None) -> Job:
    parsed = parse_jd_text(raw_jd)
    job = Job(
        user_id=LOCAL_USER_ID,
        company=parsed.company,
        title=parsed.title,
        url=url,
        raw_jd=raw_jd,
        parsed_jd_json=parsed.model_dump_json(),
        status="saved",
    )
    db.add(job)
    db.commit()
    db.refresh(job)
    return job


def create_job_from_url(db: Session, url: str) -> dict:
    text, is_thin = _fetch_url(url)
    if is_thin:
        return {"thin": True, "text": text, "url": url}
    job = create_job_from_paste(db, text, url=url)
    return {"thin": False, "job": job}


def get_jobs(db: Session) -> list[Job]:
    return (
        db.query(Job)
        .filter(Job.user_id == LOCAL_USER_ID)
        .order_by(desc(Job.date_added))
        .all()
    )


def get_job(db: Session, job_id: int) -> Job | None:
    return db.query(Job).filter(Job.id == job_id, Job.user_id == LOCAL_USER_ID).first()


def update_job(db: Session, job_id: int, data: JobUpdate) -> Job | None:
    job = get_job(db, job_id)
    if not job:
        return None
    for field, value in data.model_dump(exclude_none=True).items():
        setattr(job, field, value)
    db.commit()
    db.refresh(job)
    return job


def delete_job(db: Session, job_id: int) -> bool:
    job = get_job(db, job_id)
    if not job:
        return False
    db.delete(job)
    db.commit()
    return True


def compute_fit_gap(db: Session, job_id: int) -> dict:
    job = get_job(db, job_id)
    if not job or not job.parsed_jd_json:
        raise ValueError("Job not found or not yet parsed.")

    parsed = json.loads(job.parsed_jd_json)
    must_have = parsed.get("must_have_skills", [])
    if not must_have:
        return {"covered": [], "not_covered": [], "using_tailored": False, "note": _FIT_GAP_NOTE}

    # Use tailored bullets when available — they reflect what will actually be submitted.
    # Fall back to base resume if the workshop hasn't run yet.
    from services.bullet_service import get_latest_by_base
    latest = get_latest_by_base(db, job_id)
    using_tailored = bool(latest)

    if using_tailored:
        bullet_texts = [t.generated_text for t in latest.values()]
        source_label = "tailored resume bullets"
    else:
        base = (
            db.query(BaseResumeBullet)
            .filter(BaseResumeBullet.user_id == LOCAL_USER_ID)
            .order_by(BaseResumeBullet.order_index)
            .all()
        )
        bullet_texts = [b.bullet_text for b in base]
        source_label = "base resume bullets"

    # Stable context (bullets) first, variable content (JD skills) last.
    user_msg = (
        f"<{source_label}>\n"
        + "\n".join(f"- {t}" for t in bullet_texts)
        + f"\n</{source_label}>\n\n"
        "<must_have_skills>\n"
        + "\n".join(f"- {s}" for s in must_have)
        + "\n</must_have_skills>"
    )

    try:
        raw = generate(system=_FIT_GAP_SYSTEM, user=user_msg, json_mode=True, fast=True)
        data = json.loads(raw)
    except (json.JSONDecodeError, Exception) as e:
        raise ValueError(f"Fit/gap analysis failed: {e}") from e

    return {
        "covered": data.get("covered", []),
        "not_covered": data.get("not_covered", []),
        "using_tailored": using_tailored,
        "note": _FIT_GAP_NOTE,
    }


_FIT_GAP_NOTE = (
    "This is an approximation of fit to guide where to apply. "
    "It is not an ATS score. Real ATS platforms (Greenhouse, Workday, iCIMS, etc.) "
    "compute proprietary, recruiter-facing scores that applicants cannot see or query."
)
