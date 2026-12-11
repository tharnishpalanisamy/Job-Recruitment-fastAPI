from datetime import UTC, datetime

from app.core import ApplicationStatus, JobStatus, UserRole
from app.models import Application, Job, User
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession


class DashboardRepository:
    def __init__(self, db: AsyncSession):
        self.db = db

    async def get_user_stats(self):
        today_start = datetime.now(UTC).replace(
            hour=0, minute=0, second=0, microsecond=0
        )
        query = select(
            select(func.count(Job.id))
            .where(Job.status == JobStatus.OPEN)
            .scalar_subquery()
            .label("job_count"),
            select(func.count(Application.id))
            .where(Application.status == ApplicationStatus.SELECTED)
            .scalar_subquery()
            .label("selected_count"),
            select(func.count(User.id))
            .where(User.role == UserRole.RECRUITER)
            .scalar_subquery()
            .label("recruiter_count"),
            select(func.count(Job.id))
            .where(Job.created_at >= today_start)
            .scalar_subquery()
            .label("job_created_today_count"),
        )

        result = await self.db.execute(query)
        return result.mappings().one()

    async def get_job_seeker_stats(self, user_id: int):
        from app.models import JobSeeker

        query = (
            select(
                func.count(Application.id).label("total_applications"),
                func.count(Application.id)
                .filter(
                    Application.status.in_(
                        [ApplicationStatus.APPLIED, ApplicationStatus.UNDER_REVIEW]
                    )
                )
                .label("under_review"),
                func.count(Application.id)
                .filter(Application.status == ApplicationStatus.SHORTLISTED)
                .label("shortlisted"),
                func.count(Application.id)
                .filter(Application.status == ApplicationStatus.SELECTED)
                .label("selected"),
            )
            .select_from(JobSeeker)
            .outerjoin(Application, Application.job_seeker_id == JobSeeker.id)
            .where(JobSeeker.user_id == user_id)
        )
        result = await self.db.execute(query)
        return result.mappings().one()

    async def get_recruiter_stats(self, recruiter_id: int):
        query = select(
            select(func.count(Job.id))
            .where(Job.created_by == recruiter_id)
            .scalar_subquery()
            .label("total_jobs"),
            select(func.count(Job.id))
            .where(Job.created_by == recruiter_id, Job.status == JobStatus.OPEN)
            .scalar_subquery()
            .label("open_jobs"),
            select(func.count(Application.id))
            .select_from(Application)
            .join(Job, Application.job_id == Job.id)
            .where(Job.created_by == recruiter_id)
            .scalar_subquery()
            .label("total_applicants"),
            select(func.count(Application.id))
            .select_from(Application)
            .join(Job, Application.job_id == Job.id)
            .where(
                Job.created_by == recruiter_id,
                Application.status.in_(
                    [ApplicationStatus.APPLIED, ApplicationStatus.UNDER_REVIEW]
                ),
            )
            .scalar_subquery()
            .label("pending_review"),
        )
        result = await self.db.execute(query)
        return result.mappings().one()

    async def get_admin_stats(self):
        query = select(
            select(func.count(User.id))
            .scalar_subquery()
            .label("total_users"),
            select(func.count(User.id))
            .where(User.role == UserRole.JOB_SEEKER)
            .scalar_subquery()
            .label("job_seekers"),
            select(func.count(User.id))
            .where(User.role == UserRole.RECRUITER)
            .scalar_subquery()
            .label("recruiters"),
            select(func.count(Job.id))
            .where(Job.status == JobStatus.OPEN)
            .scalar_subquery()
            .label("open_jobs"),
            select(func.count(Job.id))
            .where(Job.status == JobStatus.CLOSED)
            .scalar_subquery()
            .label("closed_jobs"),
            select(func.count(Application.id))
            .scalar_subquery()
            .label("total_applications"),
            select(func.count(Application.id))
            .where(
                Application.status.in_(
                    [ApplicationStatus.APPLIED, ApplicationStatus.UNDER_REVIEW]
                )
            )
            .scalar_subquery()
            .label("pending_review"),
            select(func.count(Application.id))
            .where(Application.status == ApplicationStatus.SELECTED)
            .scalar_subquery()
            .label("selected_applications"),
        )
        result = await self.db.execute(query)
        return result.mappings().one()
