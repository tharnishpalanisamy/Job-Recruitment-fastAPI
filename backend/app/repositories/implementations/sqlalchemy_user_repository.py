from sqlalchemy import delete, or_, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core import UserRole
from app.models import RefreshToken, User


class UserRepository:
    def __init__(self, db: AsyncSession) -> None:
        self.db = db

    async def create(self, user: User) -> User:
        self.db.add(user)
        await self.db.flush()
        await self.db.refresh(user)

        return user

    async def get_by_email(self, email: str) -> User | None:
        query = select(User).where(User.email == email)
        user = await self.db.scalar(query)
        return user

    async def get_by_id(self, id: int) -> User | None:
        query = select(User).where(User.id == id)
        user = await self.db.scalar(query)
        return user

    async def update_role(self, id: int, role: UserRole) -> User | None:
        query = update(User).where(User.id == id).values(role=role).returning(User)
        result = await self.db.execute(query)
        return result.scalar_one_or_none()

    async def list_users(self, limit: int, offset: int, search: str | None = None, role: UserRole | None = None, is_active: bool | None = None) -> list[User]:
        query = select(User)
        if role is not None:
            query = query.where(User.role == role)
        if is_active is not None:
            query = query.where(User.is_active.is_(is_active))
        if search:
            term = f"%{search.strip()}%"
            query = query.where(or_(User.username.ilike(term), User.email.ilike(term)))
        result = await self.db.execute(query.order_by(User.id.desc()).limit(limit).offset(offset))
        return list(result.scalars().all())

    async def update_user(self, user: User, fields: dict[str, object]) -> User:
        for field, value in fields.items():
            setattr(user, field, value)
        await self.db.flush()
        await self.db.refresh(user)
        return user

    async def delete_user(self, user: User) -> None:
        await self.db.execute(
            update(RefreshToken)
            .where(RefreshToken.user_id == user.id)
            .values(replaced_by_id=None)
        )
        await self.db.execute(delete(User).where(User.id == user.id))
        await self.db.flush()
