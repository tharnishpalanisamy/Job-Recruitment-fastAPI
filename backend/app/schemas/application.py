from datetime import datetime

from pydantic import BaseModel

from app.core import ApplicationStatus


class ApplicationResponse(BaseModel):
    id: int
    job_id: int
    job_seeker_id: int | None
    resume_filename: str
    status: ApplicationStatus
    applied_at: datetime


class ApplicationDetailedResponse(BaseModel):
    id: int
    job_id: int
    job_seeker_id: int | None
    resume_filename: str
    status: ApplicationStatus
    applied_at: datetime
    applicant_name: str = "Applicant"
    applicant_email: str | None = None
    phone: str | None = None
    date_of_birth: object | None = None
    qualification: str | None = None
    specialization: str | None = None
    experience_years: float | None = None
    current_company: str | None = None
    current_designation: str | None = None
    current_salary: int | None = None
    job_title: str


class CurrentUserApplicationResponse(ApplicationDetailedResponse):
    pass
