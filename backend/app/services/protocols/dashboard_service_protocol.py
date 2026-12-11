from typing import Protocol

from app.models import User


class DashboardServiceProtocol(Protocol): 

    async def get_user_stats(self): ...

    async def get_job_seeker_stats(self, user: User): ...

    async def get_recruiter_stats(self, user: User): ...

    async def get_admin_stats(self): ...
