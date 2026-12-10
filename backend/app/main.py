from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.v1.router import router as v1_router
from app.core import setup_logging
from app.exception_handlers import register_exception_handlers
from app.middleware import logging_middleware

setup_logging()

app = FastAPI(
    title="Job Recruitment System",
    description="API for job recruitment and applicant tracking",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://127.0.0.1:5500"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.middleware("http")(logging_middleware)
register_exception_handlers(app)
app.include_router(v1_router)
