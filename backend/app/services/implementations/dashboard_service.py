from app.models import User
from app.repositories.protocols import DashboardRepositoryProtocol
from sqlalchemy.ext.asyncio import AsyncSession


class DashboardService:
    def __init__(self, db: AsyncSession, repository: DashboardRepositoryProtocol):
        self.db = db
        self.repository = repository

    async def get_user_stats(self):
        return await self.repository.get_user_stats()

    async def get_job_seeker_stats(self, user: User):
        return await self.repository.get_job_seeker_stats(user.id)

    async def get_recruiter_stats(self, user: User):
        return await self.repository.get_recruiter_stats(user.id)

    async def get_admin_stats(self):
        return await self.repository.get_admin_stats()
