import logging
from pathlib import Path

from app.core import ApplicationStatus, JobStatus, UserRole
from app.exceptions import (
    ApplicationAlreadyExistsException,
    ApplicationNotEditableException,
    ApplicationNotFoundException,
    InvalidApplicationStatusException,
    InvalidApplicationStatusTransitionException,
    JobNotAcceptingApplicationsException,
    JobNotFoundException,
    JobProfileNotFoundException,
    NotAuthorizedException,
)
from app.models import AdminAuditLog, Application, User
from app.repositories.protocols import (
    ApplicationRepositoryProtocol,
    JobRepositoryProtocol,
    JobSeekersRepositoryProtocol,
    UserRepositoryProtocol,
)
from app.services.protocols import EmailServiceProtocol
from app.utilities import ALLOWED_TRANSITIONS, save_resume
from fastapi import UploadFile
from sqlalchemy.ext.asyncio import AsyncSession

logger = logging.getLogger(__name__)


class ApplicationService:
    def __init__(
        self,
        db: AsyncSession,
        repository: ApplicationRepositoryProtocol,
        job_seeker_repository: JobSeekersRepositoryProtocol,
        job_repository: JobRepositoryProtocol,
        user_repository: UserRepositoryProtocol,
        email_service: EmailServiceProtocol,
    ) -> None:
        self.db = db
        self.application_repository = repository
        self.job_seeker_repository = job_seeker_repository
        self.job_repository = job_repository
        self.user_repository = user_repository
        self.email_service = email_service

    def _validate_status_transition(
        self,
        current_status: ApplicationStatus,
        new_status: ApplicationStatus,
    ) -> None:

        allowed_statuses = ALLOWED_TRANSITIONS[current_status]

        if new_status not in allowed_statuses:
            raise InvalidApplicationStatusTransitionException(
                f"Cannot change application status from "
                f"{current_status.value} to {new_status.value}"
            )

    async def create_application(
        self, job_id: int, resume: UploadFile, user: User
    ) -> Application:
        job_seeker = await self.job_seeker_repository.get_by_user_id(user.id)

        if job_seeker is None:
            raise JobProfileNotFoundException("User do not have a job seeker profile ")
        job = await self.job_repository.get_by_id(job_id)

        if job is None:
            raise JobNotFoundException(f"Job with job id {job_id} not found ")

        if float(job.experience_min or 0) > float(job_seeker.experience_years or 0):
            raise JobNotAcceptingApplicationsException(
                f"This job requires at least {float(job.experience_min):g} years of experience. "
                f"Your profile lists {float(job_seeker.experience_years):g} years."
            )

        if job.vacancies == 0 or job.status == JobStatus.CLOSED:
            raise JobNotAcceptingApplicationsException(
                "Job no longer accepts applications"
            )

        existing_application = (
            await self.application_repository.get_existing_application(
                job_seeker.id, job.id
            )
        )

        if existing_application is not None:
            raise ApplicationAlreadyExistsException(
                f"You have already applied to the job with id {job_id}"
            )
        file_name = resume.filename
        file_path = await save_resume(resume)

        application = Application(
            job_seeker_id=job_seeker.id,
            job_id=job_id,
            resume_filename=file_name,
            resume_path=file_path,
        )
        try:
            result = await self.application_repository.create(application)
            await self.db.commit()
        except Exception:
            await self.db.rollback()
            Path(file_path).unlink(missing_ok=True)
            raise
        job_seeker = await self.job_seeker_repository.get_by_id(
            application.job_seeker_id
        )
        if job_seeker is not None:
            applicant = await self.user_repository.get_by_id(job_seeker.user_id)

        if applicant is not None:
            await self.email_service.send_application_confirmation(
                recipient=applicant.email,
                username=applicant.username,
                job_title=job.title,
            )
            recruiter = await self.user_repository.get_by_id(job.created_by)
            if recruiter is not None:
                await self.email_service.send_new_application_notification(
                    recipient=recruiter.email,
                    recruiter_name=recruiter.username,
                    applicant_name=applicant.username,
                    job_title=job.title,
                )
        return result

    async def get_current_user_applications(self, user: User) -> list[dict]:
        job_seeker = await self.job_seeker_repository.get_by_user_id(user.id)
        if job_seeker is None:
            raise JobProfileNotFoundException("User do not have a job seeker profile ")
        result = await self.application_repository.get_detailed_by_job_seeker_id(
            job_seeker.id
        )
        return [
            {
                "id": app.id, "job_id": app.job_id, "job_seeker_id": app.job_seeker_id,
                "resume_filename": app.resume_filename, "status": app.status,
                "applied_at": app.applied_at,
                "applicant_name": seeker.full_name if seeker and not seeker.is_anonymized else "Applicant",
                "applicant_email": person.email if person and not person.is_deleted else None,
                "phone": seeker.phone if seeker and not seeker.is_anonymized else None,
                "date_of_birth": seeker.date_of_birth if seeker and not seeker.is_anonymized else None,
                "qualification": seeker.qualification if seeker and not seeker.is_anonymized else None,
                "specialization": seeker.specialization if seeker and not seeker.is_anonymized else None,
                "experience_years": float(seeker.experience_years) if seeker and not seeker.is_anonymized else None,
                "current_company": seeker.current_company if seeker and not seeker.is_anonymized else None,
                "current_designation": seeker.current_designation if seeker and not seeker.is_anonymized else None,
                "current_salary": seeker.current_salary if seeker and not seeker.is_anonymized else None,
                "job_title": job.title,
            }
            for app, job, seeker, person in result
        ]

    async def get_all_applications(
        self, user: User, job_id: int | None, limit: int, offset: int,
        search=None, status=None, qualification=None, experience_min=None,
        experience_max=None, applied_from=None, applied_to=None,
    ):
        recruiter_id = None

        if user.role == UserRole.RECRUITER:
            recruiter_id = user.id

        result = await self.application_repository.get_all(
            recruiter_id, job_id, limit, offset, search, status, qualification,
            experience_min, experience_max, applied_from, applied_to
        )
        return [
            {
                "id": app.id, "job_id": app.job_id, "job_seeker_id": app.job_seeker_id,
                "resume_filename": app.resume_filename, "status": app.status,
                "applied_at": app.applied_at,
                "applicant_name": seeker.full_name if seeker and not seeker.is_anonymized else "Applicant",
                "applicant_email": person.email if person and not person.is_deleted else None,
                "phone": seeker.phone if seeker and not seeker.is_anonymized else None,
                "date_of_birth": seeker.date_of_birth if seeker and not seeker.is_anonymized else None,
                "qualification": seeker.qualification if seeker and not seeker.is_anonymized else None,
                "specialization": seeker.specialization if seeker and not seeker.is_anonymized else None,
                "experience_years": float(seeker.experience_years) if seeker and not seeker.is_anonymized else None,
                "current_company": seeker.current_company if seeker and not seeker.is_anonymized else None,
                "current_designation": seeker.current_designation if seeker and not seeker.is_anonymized else None,
                "current_salary": seeker.current_salary if seeker and not seeker.is_anonymized else None,
                "job_title": job.title,
            }
            for app, job, seeker, person in result
        ]
    async def get_resume(self, user: User, application_id: int):
        app = await self.get_application_by_id(user, application_id)
        if not app.resume_path:
            raise ApplicationNotFoundException("Resume has been removed")
        path = Path(app.resume_path)
        if not path.is_file():
            raise ApplicationNotFoundException("Resume not found")
        return app, path

    async def update_application_status_by_id(
        self, user: User, application_id: int, status: ApplicationStatus
    ) -> Application:
        application = await self.application_repository.get_by_application_id(
            application_id
        )
        if application is None:
            raise ApplicationNotFoundException(
                f"Application with id {application_id} not found "
            )

        if status == ApplicationStatus.SELECTED:
            job = await self.job_repository.get_by_id_for_update(application.job_id)
        else:
            job = await self.job_repository.get_by_id(application.job_id)

        if job is None:
            raise JobNotFoundException(f"Job with id {application.job_id} not found !")
        if user.role == UserRole.RECRUITER and job.created_by != user.id:
            raise NotAuthorizedException(
                "You are not allowed to perform this operation "
            )
        title = job.title
        previous_status = ApplicationStatus(application.status)

        self._validate_status_transition(
            ApplicationStatus(application.status),
            status,
        )
        if status == ApplicationStatus.SELECTED:
            if job.status != JobStatus.OPEN or job.vacancies <= 0:
                raise JobNotAcceptingApplicationsException(
                    "No vacancies available for this job"
                )

            await self.job_repository.reduce_vacancy(job)

        result = await self.application_repository.update_status(application, status)

        if user.role == UserRole.ADMIN:
            self.db.add(AdminAuditLog(admin_id=user.id, action="application.status_changed", entity_type="application", entity_id=application_id, details={"from": previous_status.value, "to": status.value, "job_id": job.id}))

        await self.db.commit()

        job_seeker = await self.job_seeker_repository.get_by_id(
            application.job_seeker_id
        )

        if job_seeker is not None:
            applicant = await self.user_repository.get_by_id(job_seeker.user_id)

        if applicant is not None:
            await self.email_service.send_application_status_update(
                recipient=applicant.email,
                username=applicant.username,
                job_title=title,
                status=status.value.replace("_", " ").title(),
            )

        return result

    async def delete_application_by_id(self, user: User, id: int) -> None:
        application = await self.application_repository.get_by_application_id(id)

        if application is None:
            raise ApplicationNotFoundException(f"Job application with {id} not found")
        job = await self.job_repository.get_by_id(application.job_id)

        if user.role == UserRole.JOB_SEEKER:
            if application.status != ApplicationStatus.APPLIED:
                raise ApplicationNotEditableException(
                    f"Application has been moved to {application.status.replace('_', ' ').title()} , so it cannot be deleted"
                )

            job_seeker = await self.job_seeker_repository.get_by_user_id(user.id)

            if job_seeker is None:
                raise JobProfileNotFoundException(
                    "Cannot find job profile associated with user"
                )
            if application.job_seeker_id != job_seeker.id:
                raise NotAuthorizedException("Not Authorized to perform this action")
        elif user.role == UserRole.RECRUITER:
            if job.created_by != user.id:
                raise NotAuthorizedException("Not Authorized to perform this action")

        resume_path = Path(application.resume_path)

        await self.application_repository.delete_by_id(id)
        await self.db.commit()

        try:
            if resume_path.exists():
                resume_path.unlink()
        except OSError:
            logger.exception("Failed to delete resume file: %s", resume_path)

    async def update_resume_by_id(
        self, user: User, application_id: int, resume: UploadFile
    ) -> Application:
        application = await self.application_repository.get_by_application_id(
            application_id
        )

        if application is None:
            raise ApplicationNotFoundException(
                f"Application with id {application_id} not found"
            )

        if application.status != ApplicationStatus.APPLIED:
            raise InvalidApplicationStatusException(
                f"Application has been already moved to {application.status.replace('_', ' ').title()} , cannot change the resume now!"
            )
        job_seeker = await self.job_seeker_repository.get_by_user_id(user.id)

        if job_seeker is None:
            raise JobProfileNotFoundException(
                "Job file corresponding to the user is not found !"
            )

        if application.job_seeker_id != job_seeker.id:
            raise NotAuthorizedException("You are not allowed to edit this resouce")

        old_path = Path(application.resume_path)

        filename = resume.filename
        file_path = await save_resume(resume)

        try:
            result = await self.application_repository.update_resume(
                application, filename, file_path
            )

            await self.db.commit()

        except Exception:
            await self.db.rollback()

            new_path = Path(file_path)
            if new_path.exists():
                new_path.unlink()

            raise

        try:
            if old_path.exists():
                old_path.unlink()
        except OSError:
            logger.exception("Failed to delete old resume: %s", old_path)

        return result

    async def get_application_by_id(
        self, user: User, application_id: int
    ) -> Application:
        application = await self.application_repository.get_by_application_id(
            application_id
        )

        if application is None:
            raise ApplicationNotFoundException(
                f"Application with id {application_id} not found !"
            )

        if user.role == UserRole.JOB_SEEKER:
            job_seeker = await self.job_seeker_repository.get_by_user_id(user.id)

            if job_seeker is None:
                raise JobProfileNotFoundException(
                    "The job profile linked with the user is not found"
                )

            if application.job_seeker_id != job_seeker.id:
                raise NotAuthorizedException(
                    "You are not allowed to access this resouce"
                )
        if user.role == UserRole.RECRUITER:
            job = await self.job_repository.get_by_id(application.job_id)

            if job is None:
                raise JobNotFoundException(
                    "job linked with the application is not found"
                )

            if job.created_by != user.id:
                raise NotAuthorizedException(
                    "You are not allowed to access this resouce"
                )
        if user.role == UserRole.ADMIN:
            pass

        return application
