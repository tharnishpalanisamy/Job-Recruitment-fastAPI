from typing import Annotated

from app.core import clear_refresh_cookie, set_refresh_cookie
from app.dependencies import get_auth_service, get_current_user
from app.models import User
from app.exceptions import InvalidRefreshTokenException
from app.schemas import (
    LoginResponse,
    RefreshTokenRequest,
    UserCreate,
    UserLogin,
    UserResponse,
)
from app.services.protocols import AuthServiceProtocol
from fastapi import APIRouter, Body, Depends, Request, Response, status
from app.core.config import setting

router = APIRouter(prefix="/auth", tags=["Authentication"])


@router.get("/me", response_model=UserResponse, summary="Get current account")
async def get_current_account(
    user: Annotated[User, Depends(get_current_user)],
) -> User:
    return user


@router.post(
    "/login",
    summary="Login",
    status_code=status.HTTP_200_OK,
    response_model=LoginResponse,
)
async def login_user(
    login_data: UserLogin,
    service: Annotated[AuthServiceProtocol, Depends(get_auth_service)],
    response: Response,
) -> LoginResponse:

    result = await service.authenticate_user(login_data)
    set_refresh_cookie(
        response,
        result["refresh_token"],
    )
    return result


@router.post(
    "/signup",
    summary="Create Account",
    response_model=UserResponse,
    status_code=status.HTTP_201_CREATED,
)
async def signup_user(
    user_data: UserCreate,
    service: Annotated[AuthServiceProtocol, Depends(get_auth_service)],
) -> UserResponse:
    return await service.create_user(user_data)


@router.post("/refresh")
async def refresh_token(
    request: Request,
    response: Response,
    service: Annotated[AuthServiceProtocol, Depends(get_auth_service)],
    payload: RefreshTokenRequest | None = Body(default=None),
) -> dict[str, str]:
    # Refresh tokens are held in an HttpOnly cookie. Accept the old request
    # body too so existing API clients can continue to refresh during migration.
    token = (payload.refresh_token if payload else None) or request.cookies.get(
        setting.REFRESH_COOKIE_NAME
    )
    if not token:
        raise InvalidRefreshTokenException("This refresh token is not valid.")

    try:
        result = await service.refresh_tokens(token)
    except InvalidRefreshTokenException:
        clear_refresh_cookie(response)
        raise

    set_refresh_cookie(response, result["refresh_token"])
    return {key: value for key, value in result.items() if key != "refresh_token"}


@router.post("/logout", summary="Logout", status_code=status.HTTP_200_OK)
async def logout_user(
    request: Request,
    response: Response,
    service: Annotated[AuthServiceProtocol, Depends(get_auth_service)],
    payload: RefreshTokenRequest | None = Body(default=None),
) -> dict[str, str]:
    token = (payload.refresh_token if payload else None) or request.cookies.get(
        setting.REFRESH_COOKIE_NAME
    )
    if token:
        await service.logout(token)
    clear_refresh_cookie(response)
    return {"message": "Logged out successfully."}
