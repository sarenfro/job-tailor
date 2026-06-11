from sqlalchemy.orm import Session

from models.profile import Profile
from schemas.profile import ProfileCreate, ProfileUpdate

LOCAL_USER_ID = 1


def get_profile(db: Session) -> Profile | None:
    return db.query(Profile).filter(Profile.user_id == LOCAL_USER_ID).first()


def upsert_profile(db: Session, data: ProfileCreate) -> Profile:
    profile = get_profile(db)
    if profile:
        profile.first_name = data.first_name
        profile.last_name = data.last_name
        profile.background_blurb = data.background_blurb
    else:
        profile = Profile(user_id=LOCAL_USER_ID, **data.model_dump())
        db.add(profile)
    db.commit()
    db.refresh(profile)
    return profile


def update_profile(db: Session, data: ProfileUpdate) -> Profile | None:
    profile = get_profile(db)
    if not profile:
        return None
    for field, value in data.model_dump(exclude_none=True).items():
        setattr(profile, field, value)
    db.commit()
    db.refresh(profile)
    return profile
