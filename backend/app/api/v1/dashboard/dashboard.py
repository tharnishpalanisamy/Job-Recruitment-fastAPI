from typing import Annotated

from app.core import UserRole
from app.dependencies import get_dashboard_service, require_roles
from app.models import User
from app.schemas import (
    AdminDashboardStats,
    JobSeekerDashboardStats,
    RecruiterDashboardStats,
    UserDashboardStats,
)
from app.services.protocols import DashboardServiceProtocol
from fastapi import APIRouter, Depends

router = APIRouter(prefix="/dashboard", tags=["dashboard stats"])


@router.get("/user/stats", response_model=UserDashboardStats)
async def get_user_stats(
    user: Annotated[User, Depends(require_roles(UserRole.USER, UserRole.JOB_SEEKER))],
    service: Annotated[DashboardServiceProtocol, Depends(get_dashboard_service)],
):
    return await service.get_user_stats()


@router.get("/job-seeker/stats", response_model=JobSeekerDashboardStats)
async def get_job_seeker_stats(
    user: Annotated[User, Depends(require_roles(UserRole.JOB_SEEKER))],
    service: Annotated[DashboardServiceProtocol, Depends(get_dashboard_service)],
):
    return await service.get_job_seeker_stats(user)


@router.get("/recruiter/stats", response_model=RecruiterDashboardStats)
async def get_recruiter_stats(
    user: Annotated[User, Depends(require_roles(UserRole.RECRUITER))],
    service: Annotated[DashboardServiceProtocol, Depends(get_dashboard_service)],
):
    return await service.get_recruiter_stats(user)


@router.get("/admin/stats", response_model=AdminDashboardStats)
async def get_admin_stats(
    user: Annotated[User, Depends(require_roles(UserRole.ADMIN))],
    service: Annotated[DashboardServiceProtocol, Depends(get_dashboard_service)],
):
    return await service.get_admin_stats()
