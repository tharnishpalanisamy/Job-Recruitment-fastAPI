from .application_repository_protocol import ApplicationRepositoryProtocol
from .dashboard_repository_protocol import DashboardRepositoryProtocol
from .health_repository_protocol import HealthRepositoryProtocol
from .job_repository_protocol import JobRepositoryProtocol
from .job_seekers_repository_protocol import JobSeekersRepositoryProtocol
from .refresh_token_repository_protocol import RefreshTokenRepositoryProtocol
from .user_repository_protocol import UserRepositoryProtocol

__all__ = [
    "ApplicationRepositoryProtocol",
    "DashboardRepositoryProtocol",
    "HealthRepositoryProtocol",
    "JobRepositoryProtocol",
    "JobSeekersRepositoryProtocol",
    "JobServiceProtocol",
    "RefreshTokenRepositoryProtocol",
    "UserRepositoryProtocol",
]
