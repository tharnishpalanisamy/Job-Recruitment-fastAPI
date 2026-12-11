from pydantic import BaseModel


class UserDashboardStats(BaseModel):
    job_count: int
    selected_count: int
    recruiter_count: int
    job_created_today_count: int


class JobSeekerDashboardStats(BaseModel):
    total_applications: int
    under_review: int
    shortlisted: int
    selected: int


class RecruiterDashboardStats(BaseModel):
    total_jobs: int
    open_jobs: int
    total_applicants: int
    pending_review: int


class AdminDashboardStats(BaseModel):
    total_users: int
    job_seekers: int
    recruiters: int
    open_jobs: int
    closed_jobs: int
    total_applications: int
    pending_review: int
    selected_applications: int
