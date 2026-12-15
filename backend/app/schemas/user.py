from datetime import datetime

from pydantic import BaseModel, ConfigDict, EmailStr, Field
from app.core import UserRole
from .auth import UserCreate


class UserResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    username: str
    email: str
    role: str
    is_active: bool = True
    is_deleted: bool = False
    created_at: datetime | None = None


class AdminUserUpdate(BaseModel):
    username: str | None = Field(default=None, min_length=3, max_length=50)
    email: EmailStr | None = None
    role: UserRole | None = None
    is_active: bool | None = None


class AdminUserCreate(UserCreate):
    role: UserRole


class AdminAuditLogResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    admin_id: int | None
    action: str
    entity_type: str
    entity_id: int
    details: dict
    created_at: datetime


class LoginResponse(BaseModel):
    access_token: str
    user: UserResponse
from datetime import datetime

