from datetime import date
from typing import Annotated

from app.core import ApplicationStatus, UserRole
from app.dependencies import get_application_service, require_roles
from app.models import User
from app.schemas import ApplicationDetailedResponse, ApplicationResponse, CurrentUserApplicationResponse
from app.services.protocols import ApplicationServiceProtocol
from fastapi import APIRouter, Depends, File, Form, Query, UploadFile, status
from fastapi.responses import FileResponse

router = APIRouter(prefix="/application", tags=["Application"])


@router.post(
    "/apply",
    summary="Apply to job",
    response_model=ApplicationResponse,
    status_code=status.HTTP_201_CREATED,
)
async def apply(
    job_id: Annotated[int, Form(...)],
    resume: Annotated[UploadFile, File(...)],
    user: Annotated[User, Depends(require_roles(UserRole.JOB_SEEKER))],
    service: Annotated[ApplicationServiceProtocol, Depends(get_application_service)],
) -> ApplicationResponse:

    return await service.create_application(job_id, resume, user)


@router.get(
    "/me", summary="get users applications", response_model=list[CurrentUserApplicationResponse]
)
async def get_current_user_applications(
    user: Annotated[User, Depends(require_roles(UserRole.JOB_SEEKER))],
    service: Annotated[ApplicationServiceProtocol, Depends(get_application_service)],
) -> list[CurrentUserApplicationResponse]:
    return await service.get_current_user_applications(user)


@router.delete(
    "/{application_id}",
    summary="Delete job applications using id ",
    status_code=status.HTTP_204_NO_CONTENT,
)
async def delete_application(
    application_id: int,
    user: Annotated[
        User,
        Depends(require_roles(UserRole.JOB_SEEKER, UserRole.ADMIN, UserRole.RECRUITER)),
    ],
    service: Annotated[ApplicationServiceProtocol, Depends(get_application_service)],
) -> None:
    return await service.delete_application_by_id(user, application_id)


@router.patch("/{application_id}/update_resume", response_model=ApplicationResponse)
async def update_resume(
    application_id: int,
    resume: Annotated[UploadFile, File(...)],
    user: Annotated[User, Depends(require_roles(UserRole.JOB_SEEKER))],
    service: Annotated[ApplicationServiceProtocol, Depends(get_application_service)],
) -> ApplicationResponse:
    return await service.update_resume_by_id(user, application_id, resume)


@router.get(
    "/",
    summary="get all applications",
    response_model=list[ApplicationDetailedResponse],
)
async def get_all_applications(
    user: Annotated[
        User,
        Depends(require_roles(UserRole.ADMIN, UserRole.RECRUITER)),
    ],
    service: Annotated[ApplicationServiceProtocol, Depends(get_application_service)],
    job_id: int | None = Query(default=None),
    limit: int = Query(ge=1, le=100, default=20),
    offset: int = Query(ge=0, default=0),
    search: str | None = Query(default=None, max_length=150),
    application_status: ApplicationStatus | None = Query(default=None, alias="status"),
    qualification: str | None = Query(default=None, max_length=150),
    experience_min: float | None = Query(default=None, ge=0),
    experience_max: float | None = Query(default=None, ge=0),
    applied_from: date | None = Query(default=None),
    applied_to: date | None = Query(default=None),
) -> list[ApplicationDetailedResponse]:
    return await service.get_all_applications(user, job_id, limit, offset, search, application_status, qualification, experience_min, experience_max, applied_from, applied_to)


@router.get("/{application_id}/resume")
async def get_application_resume(application_id: int,
    user: Annotated[User, Depends(require_roles(UserRole.RECRUITER, UserRole.ADMIN, UserRole.JOB_SEEKER))],
    service: Annotated[ApplicationServiceProtocol, Depends(get_application_service)]):
    application, path = await service.get_resume(user, application_id)
    media_type = "application/pdf" if path.suffix.lower() == ".pdf" else "application/msword" if path.suffix.lower() == ".doc" else "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    return FileResponse(path, media_type=media_type, filename=application.resume_filename, content_disposition_type="inline" if path.suffix.lower() == ".pdf" else "attachment")


@router.get("/{application_id}", response_model=ApplicationResponse)
async def get_application_by_id(
    application_id: int,
    user: Annotated[
        User,
        Depends(require_roles(UserRole.JOB_SEEKER, UserRole.ADMIN, UserRole.RECRUITER)),
    ],
    service: Annotated[ApplicationServiceProtocol, Depends(get_application_service)],
) -> ApplicationResponse:
    return await service.get_application_by_id(user, application_id)


@router.patch("/{application_id}/status", response_model=ApplicationResponse)
async def update_application_status(
    application_id: int,
    status: ApplicationStatus,
    user: Annotated[
        User,
        Depends(require_roles(UserRole.RECRUITER, UserRole.ADMIN)),
    ],
    service: Annotated[ApplicationServiceProtocol, Depends(get_application_service)],
) -> ApplicationResponse:
    return await service.update_application_status_by_id(user, application_id, status)
