import json
from sqlalchemy.orm import Session
from sqlalchemy import desc

from llm.client import generate
from models.resume import BaseResumeBullet
from models.bullet import TailoredBullet
from models.job import Job

LOCAL_USER_ID = 1

# Stable system prompts — same across all calls, prefix-cached by DeepSeek.

_TAILOR_ALL_SYSTEM = """\
You are a resume tailoring assistant. Rewrite each bullet in the provided list to better align with the job description language.

HARD CONSTRAINTS — absolute, non-negotiable:
1. NEVER change the business outcome, result, metric, or objective. If a bullet states a number, a result, or an achievement, it must appear in your output exactly as-is.
2. NEVER fabricate achievements, employers, dates, skills, or numbers not present in the original.
3. NEVER add a skill the original work did not involve.
4. NEVER use em dashes in any output.
5. If the JD requires a skill absent from this bullet, do not add it — only adjust language that is already there.
6. ONE-PAGE RULE (absolute): All bullets combined must fit on a single-page resume.
   - Maximum 1-2 lines per bullet — aim for 100-130 characters each.
   - Cut every redundant clause. No padding, no elaboration.
   - If the original is already long, make it shorter, not longer.

What you MAY do:
- Swap keywords and phrasing to mirror the JD language
- Reorder clauses for emphasis
- Use stronger, more specific action verbs that still accurately describe the work
- Adjust framing to foreground relevance to this role

Output: JSON with a single key "bullets" — an array of objects, each with:
  base_bullet_id  — integer id from the input (must match exactly)
  tailored_text   — the rewritten bullet as a plain string, tight and results-first\
"""

_TAILOR_ONE_SYSTEM = """\
You are a resume tailoring assistant. Rewrite a single resume bullet to better align with the job description.

HARD CONSTRAINTS — absolute, non-negotiable:
1. NEVER change the business outcome, result, metric, or objective. Any number or result must appear verbatim.
2. NEVER fabricate anything not in the original bullet.
3. NEVER add a skill the original work did not involve.
4. NEVER use em dashes in output.
5. If the JD requires a skill absent from this bullet, do not add it.
6. ONE-PAGE RULE (absolute): Keep this bullet to 1-2 lines maximum (aim for 100-130 characters).
   Cut redundant clauses. Do not add length — if anything, make it tighter.

What you MAY do:
- Swap keywords and phrasing to mirror JD language
- Reorder clauses, use stronger action verbs that still accurately describe the work
- Adjust framing for relevance

Output: JSON with a single key "tailored_text" — the rewritten bullet as a plain string.\
"""


def _jd_context(job: Job) -> str:
    if not job.parsed_jd_json:
        return ""
    data = json.loads(job.parsed_jd_json)
    lines = [
        f"Role: {data.get('title', '')} at {data.get('company', '')}",
        f"Must-have skills: {', '.join(data.get('must_have_skills', []))}",
        f"Keywords: {', '.join(data.get('keywords', []))}",
        "Responsibilities:",
    ] + [f"- {r}" for r in data.get("responsibilities", [])]
    return "\n".join(lines)


def get_latest_by_base(db: Session, job_id: int) -> dict[int, TailoredBullet]:
    rows = (
        db.query(TailoredBullet)
        .filter(TailoredBullet.job_id == job_id, TailoredBullet.user_id == LOCAL_USER_ID)
        .all()
    )
    latest: dict[int, TailoredBullet] = {}
    for t in rows:
        if t.base_bullet_id not in latest or t.version > latest[t.base_bullet_id].version:
            latest[t.base_bullet_id] = t
    return latest


def get_tailored_bullets(db: Session, job_id: int) -> list[dict]:
    base_bullets = (
        db.query(BaseResumeBullet)
        .filter(BaseResumeBullet.user_id == LOCAL_USER_ID)
        .order_by(BaseResumeBullet.order_index)
        .all()
    )
    latest = get_latest_by_base(db, job_id)

    return [
        {
            "base_bullet_id": b.id,
            "section": b.section,
            "order_index": b.order_index,
            "original_text": b.bullet_text,
            "business_outcome": b.business_outcome,
            "tailored_id": latest[b.id].id if b.id in latest else None,
            "tailored_text": latest[b.id].generated_text if b.id in latest else None,
            "version": latest[b.id].version if b.id in latest else 0,
        }
        for b in base_bullets
    ]


def generate_all_bullets(db: Session, job_id: int) -> None:
    job = db.query(Job).filter(Job.id == job_id, Job.user_id == LOCAL_USER_ID).first()
    if not job:
        raise ValueError(f"Job {job_id} not found.")

    base_bullets = (
        db.query(BaseResumeBullet)
        .filter(BaseResumeBullet.user_id == LOCAL_USER_ID)
        .order_by(BaseResumeBullet.order_index)
        .all()
    )
    if not base_bullets:
        raise ValueError("No base resume found. Upload your resume first.")

    bullets_data = [
        {"id": b.id, "section": b.section,
         "bullet_text": b.bullet_text, "business_outcome": b.business_outcome}
        for b in base_bullets
    ]
    # Stable context (base resume) first, variable content (JD) last for prefix caching.
    user_msg = (
        "<base_resume_bullets>\n"
        + json.dumps(bullets_data, indent=2)
        + "\n</base_resume_bullets>\n\n"
        "<job_description>\n"
        + _jd_context(job)
        + "\n</job_description>"
    )

    try:
        raw = generate(system=_TAILOR_ALL_SYSTEM, user=user_msg, json_mode=True, fast=False)
        data = json.loads(raw)
    except json.JSONDecodeError as e:
        raise ValueError(f"LLM returned invalid JSON: {e}") from e

    db.query(TailoredBullet).filter(
        TailoredBullet.job_id == job_id, TailoredBullet.user_id == LOCAL_USER_ID
    ).delete()
    db.commit()

    rows = []
    for item in data.get("bullets", []):
        rows.append(TailoredBullet(
            user_id=LOCAL_USER_ID,
            job_id=job_id,
            base_bullet_id=int(item["base_bullet_id"]),
            generated_text=item["tailored_text"],
            version=1,
        ))
    db.add_all(rows)
    db.commit()


def regenerate_bullet(db: Session, job_id: int, base_bullet_id: int) -> TailoredBullet:
    job = db.query(Job).filter(Job.id == job_id, Job.user_id == LOCAL_USER_ID).first()
    if not job:
        raise ValueError(f"Job {job_id} not found.")

    base = db.query(BaseResumeBullet).filter(
        BaseResumeBullet.id == base_bullet_id, BaseResumeBullet.user_id == LOCAL_USER_ID
    ).first()
    if not base:
        raise ValueError(f"Base bullet {base_bullet_id} not found.")

    # Base bullet (stable for this call) first, JD (variable) last.
    user_msg = (
        "<original_bullet>\n"
        f"section: {base.section}\n"
        f"bullet_text: {base.bullet_text}\n"
        f"business_outcome (PROTECTED — must be preserved in meaning): {base.business_outcome}\n"
        "</original_bullet>\n\n"
        "<job_description>\n"
        + _jd_context(job)
        + "\n</job_description>"
    )

    try:
        raw = generate(system=_TAILOR_ONE_SYSTEM, user=user_msg, json_mode=True, fast=False)
        data = json.loads(raw)
        tailored_text = data["tailored_text"]
    except (json.JSONDecodeError, KeyError) as e:
        raise ValueError(f"LLM returned invalid response: {e}") from e

    existing = get_latest_by_base(db, job_id).get(base_bullet_id)
    new_version = (existing.version + 1) if existing else 1

    bullet = TailoredBullet(
        user_id=LOCAL_USER_ID,
        job_id=job_id,
        base_bullet_id=base_bullet_id,
        generated_text=tailored_text,
        version=new_version,
    )
    db.add(bullet)
    db.commit()
    db.refresh(bullet)
    return bullet


def accept_edit(db: Session, job_id: int, base_bullet_id: int, text: str) -> TailoredBullet:
    existing = get_latest_by_base(db, job_id).get(base_bullet_id)
    new_version = (existing.version + 1) if existing else 1
    bullet = TailoredBullet(
        user_id=LOCAL_USER_ID,
        job_id=job_id,
        base_bullet_id=base_bullet_id,
        generated_text=text,
        version=new_version,
    )
    db.add(bullet)
    db.commit()
    db.refresh(bullet)
    return bullet
