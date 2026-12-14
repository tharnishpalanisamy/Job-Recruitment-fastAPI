from app.core import ApplicationStatus
from app.models import Application, Job, JobSeeker, User
from sqlalchemy import delete, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession


class ApplicationRepository:
    def __init__(self, db: AsyncSession) -> None:
        self.db = db

    async def create(self, application: Application) -> Application:
        self.db.add(application)
        await self.db.flush()
        await self.db.refresh(application)
        return application

    async def get_all_by_job_seeker_id(self, id: int) -> list[Application]:
        query = select(Application).where(Application.job_seeker_id == id)
        result = await self.db.scalars(query)
        return result.all()

    async def get_detailed_by_job_seeker_id(self, id: int):
        query = (
            select(Application, Job, JobSeeker, User)
            .join(Job, Application.job_id == Job.id)
            .join(JobSeeker, Application.job_seeker_id == JobSeeker.id, isouter=True)
            .join(User, JobSeeker.user_id == User.id, isouter=True)
            .where(Application.job_seeker_id == id)
            .order_by(Application.applied_at.desc())
        )
        result = await self.db.execute(query)
        return result.all()

    async def get_existing_application(
        self, job_seeker_id: int, job_id: int
    ) -> Application | None:
        query = select(Application).where(
            Application.job_seeker_id == job_seeker_id, Application.job_id == job_id
        )

        return await self.db.scalar(query)

    async def get_by_application_id(self, id: int) -> Application | None:
        query = select(Application).where(Application.id == id)
        return await self.db.scalar(query)

    async def get_all(
        self, recruiter_id: int | None, job_id: int | None, limit: int, offset: int,
        search: str | None = None, status: ApplicationStatus | None = None,
        qualification: str | None = None, experience_min: float | None = None,
        experience_max: float | None = None, applied_from=None, applied_to=None,
    ):
        query = select(Application, Job, JobSeeker, User).join(Job, Application.job_id == Job.id).join(JobSeeker, Application.job_seeker_id == JobSeeker.id, isouter=True).join(User, JobSeeker.user_id == User.id, isouter=True)

        if recruiter_id is not None:
            query = query.where(Job.created_by == recruiter_id)

        if job_id is not None:
            query = query.where(Application.job_id == job_id)
        if search:
            term = f"%{search.strip()}%"
            query = query.where(or_(JobSeeker.full_name.ilike(term), User.email.ilike(term), Job.title.ilike(term)))
        if status is not None: query = query.where(Application.status == status)
        if qualification: query = query.where(JobSeeker.qualification.ilike(f"%{qualification}%"))
        if experience_min is not None: query = query.where(JobSeeker.experience_years >= experience_min)
        if experience_max is not None: query = query.where(JobSeeker.experience_years <= experience_max)
        if applied_from is not None: query = query.where(func.date(Application.applied_at) >= applied_from)
        if applied_to is not None: query = query.where(func.date(Application.applied_at) <= applied_to)
        query = query.order_by(Application.applied_at.desc()).limit(limit).offset(offset)
        result = await self.db.execute(query)
        return result.all()

    async def update_status(
        self, application: Application, status: ApplicationStatus
    ) -> Application:
        application.status = status
        await self.db.flush()
        await self.db.refresh(application)

        return application

    async def delete_by_id(self, id: int) -> None:
        query = delete(Application).where(Application.id == id)

        await self.db.execute(query)
        await self.db.flush()

    async def update_resume(
        self, application: Application, filename: str, file_path: str
    ) -> Application:
        application.resume_filename = filename
        application.resume_path = file_path

        await self.db.flush()
        await self.db.refresh(application)

        return application
