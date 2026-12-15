import logging
from pathlib import Path

from sqlalchemy.ext.asyncio import AsyncSession

from app.core import UserRole
from app.exceptions import (
    JobProfileNotFoundException,
    JobSeekerProfileAlreadyExistsException,
    UserNotFoundException,
)
from app.models import JobSeeker, User
from app.repositories.protocols import (
    JobSeekersRepositoryProtocol,
    UserRepositoryProtocol,
)
from app.schemas import JobSeekerCreate, JobSeekerFilterParams, JobSeekerUpdate
from app.services.protocols import EmailServiceProtocol

logger = logging.getLogger(__name__)


class JobSeekerService:
    def __init__(
        self,
        db: AsyncSession,
        repository: JobSeekersRepositoryProtocol,
        user_repository: UserRepositoryProtocol,
        email_service: EmailServiceProtocol,
    ) -> None:
        self.db = db
        self.job_seeker_repository = repository
        self.user_repository = user_repository
        self.email_service = email_service

    async def create_job_seeker(
        self, user: User, job_seeker_data: JobSeekerCreate
    ) -> JobSeeker:
        existing_profile = await self.job_seeker_repository.get_by_user_id(user.id)
        if existing_profile is not None:
            raise JobSeekerProfileAlreadyExistsException(
                "You already have a job seeker profile."
            )

        job_seeker = JobSeeker(user_id=user.id, **job_seeker_data.model_dump())
        result = await self.job_seeker_repository.create(job_seeker)
        updated_user = await self.user_repository.update_role(
            user.id, UserRole.JOB_SEEKER
        )

        if updated_user is None:
            raise UserNotFoundException("User not found")
        user = updated_user

        await self.db.commit()
        await self.email_service.send_job_seeker_account_creation_email(
            recipient=user.email, username=user.username
        )
        return result

    async def get_all_job_seekers(
        self, filters: JobSeekerFilterParams, limit: int, offset: int
    ) -> list[JobSeeker]:
        return await self.job_seeker_repository.get_all(filters, limit, offset)

    async def get_job_seeker_by_id(self, job_seeker_id: int) -> JobSeeker:
        job_seeker = await self.job_seeker_repository.get_by_id(job_seeker_id)
        if job_seeker is None:
            raise JobProfileNotFoundException("Job seeker profile not found.")
        return job_seeker

    async def get_current_job_seeker(self, user: User) -> JobSeeker:
        current_job_seeker = await self.job_seeker_repository.get_by_user_id(user.id)

        if current_job_seeker is None:
            raise JobProfileNotFoundException("Your job seeker profile was not found.")
        return current_job_seeker

    async def update_current_job_seeker(
        self, user: User, job_seeker_data: JobSeekerUpdate
    ) -> JobSeeker:
        job_seeker = await self.job_seeker_repository.get_by_user_id(user.id)

        if job_seeker is None:
            raise JobProfileNotFoundException("Your job seeker profile was not found.")
        fields = job_seeker_data.model_dump(exclude_unset=True)

        updated_job_seeker = await self.job_seeker_repository.update_by_user_id(
            job_seeker, fields
        )
        await self.db.commit()
        return updated_job_seeker

    async def delete_current_job_seeker(self, user_id: int) -> None:
        job_seeker = await self.job_seeker_repository.get_by_user_id(user_id)

        if job_seeker is None:
            raise JobProfileNotFoundException("Your job seeker profile was not found.")

        user = await self.user_repository.get_by_id(user_id)
        if user is None:
            raise UserNotFoundException("User not found")

        try:
            resume_paths = await self.user_repository.anonymize_job_seeker(user)
            await self.db.commit()
        except Exception:
            await self.db.rollback()
            raise

        # Remove files only after the database commit so a failed transaction
        # does not leave application records pointing at missing resumes.
        for resume_path in resume_paths:
            try:
                Path(resume_path).unlink(missing_ok=True)
            except OSError:
                logger.exception(
                    "Failed to remove deleted job seeker resume: %s", resume_path
                )
