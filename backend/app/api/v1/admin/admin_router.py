import logging
from pathlib import Path
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core import UserRole, hash_password
from app.database import get_db
from app.dependencies import get_user_repository, require_roles
from app.models import AdminAuditLog, Job, JobSeeker, RefreshToken, User
from app.repositories.protocols import UserRepositoryProtocol
from app.schemas import AdminAuditLogResponse, AdminUserCreate, AdminUserUpdate, UserResponse

router = APIRouter(prefix="/admin", tags=["Admin"])
logger = logging.getLogger(__name__)


async def record(db: AsyncSession, admin: User, action: str, entity_type: str, entity_id: int, details: dict | None = None) -> None:
    db.add(AdminAuditLog(admin_id=admin.id, action=action, entity_type=entity_type, entity_id=entity_id, details=details or {}))


@router.get("/users", response_model=list[UserResponse])
async def list_users(
    admin: Annotated[User, Depends(require_roles(UserRole.ADMIN))],
    repository: Annotated[UserRepositoryProtocol, Depends(get_user_repository)],
    search: str | None = Query(default=None, max_length=150),
    role: UserRole | None = None,
    is_active: bool | None = None,
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
):
    return await repository.list_users(limit, offset, search, role, is_active)


@router.post("/users", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
async def create_user(
    data: AdminUserCreate,
    admin: Annotated[User, Depends(require_roles(UserRole.ADMIN))],
    repository: Annotated[UserRepositoryProtocol, Depends(get_user_repository)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    if data.role == UserRole.JOB_SEEKER:
        raise HTTPException(status_code=409, detail="Job seeker accounts must create their profile through the job seeker onboarding flow")
    if await repository.get_by_email(str(data.email)):
        raise HTTPException(status_code=409, detail="An account with this email already exists")
    user = User(username=data.username, email=str(data.email), password_hash=hash_password(data.password), role=data.role)
    created = await repository.create(user)
    await record(db, admin, "user.created", "user", created.id, {"role": created.role.value})
    await db.commit()
    await db.refresh(created)
    return created


@router.patch("/users/{user_id}", response_model=UserResponse)
async def update_user(
    user_id: int,
    data: AdminUserUpdate,
    admin: Annotated[User, Depends(require_roles(UserRole.ADMIN))],
    repository: Annotated[UserRepositoryProtocol, Depends(get_user_repository)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    target = await repository.get_by_id(user_id)
    if target is None:
        raise HTTPException(status_code=404, detail="User not found")
    if target.is_deleted:
        raise HTTPException(status_code=409, detail="Deleted accounts cannot be changed")
    fields = data.model_dump(exclude_unset=True)
    if target.id == admin.id and fields.get("role") not in (None, UserRole.ADMIN):
        raise HTTPException(status_code=409, detail="You cannot change your own admin role")
    if target.id == admin.id and fields.get("is_active") is False:
        raise HTTPException(status_code=409, detail="You cannot deactivate your own account")
    if target.role == UserRole.ADMIN and fields.get("is_active") is False:
        active_admins = (await db.scalars(select(User.id).where(User.role == UserRole.ADMIN, User.is_active.is_(True)))).all()
        if len(active_admins) <= 1:
            raise HTTPException(status_code=409, detail="The last active admin account cannot be deactivated")
    if fields.get("is_active") is not None and fields["is_active"] != target.is_active:
        target.is_active = fields.pop("is_active")
        if target.role == UserRole.JOB_SEEKER and not target.is_active:
            from datetime import UTC, datetime
            from sqlalchemy import update
            await db.execute(update(RefreshToken).where(RefreshToken.user_id == target.id, RefreshToken.revoked_at.is_(None)).values(revoked_at=datetime.now(UTC)))
    if "email" in fields:
        existing = await repository.get_by_email(str(fields["email"]))
        if existing and existing.id != target.id:
            raise HTTPException(status_code=409, detail="An account with this email already exists")
        fields["email"] = str(fields["email"])
    if fields.get("role") == UserRole.USER and target.role == UserRole.JOB_SEEKER:
        profile = await db.scalar(select(JobSeeker).where(JobSeeker.user_id == target.id))
        if profile:
            raise HTTPException(status_code=409, detail="Remove the job seeker profile before changing this role")
    if fields.get("role") == UserRole.JOB_SEEKER and target.role != UserRole.JOB_SEEKER:
        profile = await db.scalar(select(JobSeeker).where(JobSeeker.user_id == target.id))
        if profile is None:
            raise HTTPException(status_code=409, detail="The user must complete job seeker onboarding before receiving this role")
    before = {key: getattr(target, key).value if isinstance(getattr(target, key), UserRole) else getattr(target, key) for key in fields}
    updated = await repository.update_user(target, fields)
    await record(db, admin, "user.updated", "user", target.id, {"before": before, "after": {key: value.value if isinstance(value, UserRole) else value for key, value in fields.items()}})
    await db.commit()
    return updated


@router.delete("/users/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_user(
    user_id: int,
    admin: Annotated[User, Depends(require_roles(UserRole.ADMIN))],
    repository: Annotated[UserRepositoryProtocol, Depends(get_user_repository)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    if user_id == admin.id:
        raise HTTPException(status_code=409, detail="You cannot delete your own account")
    target = await repository.get_by_id(user_id)
    if target is None:
        raise HTTPException(status_code=404, detail="User not found")
    if target.role == UserRole.JOB_SEEKER:
        raise HTTPException(status_code=409, detail="Use the job seeker deletion workflow")
    if target.role == UserRole.ADMIN:
        admin_ids = (await db.scalars(select(User.id).where(User.role == UserRole.ADMIN))).all()
        if len(admin_ids) <= 1:
            raise HTTPException(status_code=409, detail="The last admin account cannot be deleted")
    has_jobs = await db.scalar(select(Job.id).where(Job.created_by == target.id).limit(1))
    has_profile = await db.scalar(select(JobSeeker.id).where(JobSeeker.user_id == target.id).limit(1))
    if has_jobs or has_profile:
        raise HTTPException(status_code=409, detail="This account has related recruitment data; change its role instead")
    await record(db, admin, "user.deleted", "user", target.id, {"email": target.email, "role": target.role.value})
    await repository.delete_user(target)
    await db.commit()


@router.get("/job-seekers/{user_id}/status", response_model=UserResponse)
async def job_seeker_status(
    user_id: int,
    admin: Annotated[User, Depends(require_roles(UserRole.ADMIN))],
    repository: Annotated[UserRepositoryProtocol, Depends(get_user_repository)],
):
    target = await repository.get_by_id(user_id)
    if target is None or target.role != UserRole.JOB_SEEKER or target.is_deleted:
        raise HTTPException(status_code=404, detail="Job seeker account not found")
    return target


@router.post("/job-seekers/{user_id}/deactivate", response_model=UserResponse)
async def deactivate_job_seeker(
    user_id: int,
    admin: Annotated[User, Depends(require_roles(UserRole.ADMIN))],
    repository: Annotated[UserRepositoryProtocol, Depends(get_user_repository)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    target = await repository.get_by_id(user_id)
    if target is None or target.role != UserRole.JOB_SEEKER or target.is_deleted:
        raise HTTPException(status_code=404, detail="Active job seeker account not found")
    await repository.deactivate(target)
    await record(db, admin, "job_seeker.deactivated", "user", target.id)
    await db.commit()
    await db.refresh(target)
    return target


@router.post("/job-seekers/{user_id}/restore", response_model=UserResponse)
async def restore_job_seeker(
    user_id: int,
    admin: Annotated[User, Depends(require_roles(UserRole.ADMIN))],
    repository: Annotated[UserRepositoryProtocol, Depends(get_user_repository)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    target = await repository.get_by_id(user_id)
    if target is None or target.role != UserRole.JOB_SEEKER or target.is_deleted:
        raise HTTPException(status_code=404, detail="Restorable job seeker account not found")
    if not target.is_active:
        target.is_active = True
        await record(db, admin, "job_seeker.restored", "user", target.id)
        await db.commit()
        await db.refresh(target)
    return target


@router.delete("/job-seekers/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_job_seeker(
    user_id: int,
    admin: Annotated[User, Depends(require_roles(UserRole.ADMIN))],
    repository: Annotated[UserRepositoryProtocol, Depends(get_user_repository)],
    db: Annotated[AsyncSession, Depends(get_db)],
):
    target = await repository.get_by_id(user_id)
    if target is None or target.role != UserRole.JOB_SEEKER or target.is_deleted:
        raise HTTPException(status_code=404, detail="Job seeker account not found")
    try:
        paths = await repository.anonymize_job_seeker(target)
        await record(db, admin, "job_seeker.deleted", "user", target.id, {"applications_anonymized": True, "resumes_removed": True})
        await db.commit()
    except Exception:
        await db.rollback()
        raise
    for path in paths:
        try:
            Path(path).unlink(missing_ok=True)
        except OSError:
            logger.exception("Failed to remove anonymized applicant resume: %s", path)


@router.get("/audit-logs", response_model=list[AdminAuditLogResponse])
async def list_audit_logs(
    admin: Annotated[User, Depends(require_roles(UserRole.ADMIN))],
    db: Annotated[AsyncSession, Depends(get_db)],
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
):
    result = await db.scalars(select(AdminAuditLog).order_by(AdminAuditLog.created_at.desc()).limit(limit).offset(offset))
    return result.all()
