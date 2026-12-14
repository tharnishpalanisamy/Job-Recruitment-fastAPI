from .application_dependency import get_application_repository, get_application_service
from .auth_dependency import get_auth_service, get_current_user, require_roles
from .dashboard_dependencies import get_dashboard_service
from .email_dependency import get_email_service
from .health_dependency import get_health_service
from .job_dependency import get_job_repository, get_job_service
from .job_seekers_dependency import (
    get_job_seeker_repository,
    get_job_seeker_service,
    get_user_repository,
)

__all__ = [
    "get_application_repository",
    "get_application_service",
    "get_auth_service",
    "get_current_user",
    "get_dashboard_service",
    "get_email_service",
    "get_health_service",
    "get_job_repository",
    "get_job_seeker_repository",
    "get_job_seeker_service",
    "get_user_repository",
    "get_job_service",
    "require_roles",
]
