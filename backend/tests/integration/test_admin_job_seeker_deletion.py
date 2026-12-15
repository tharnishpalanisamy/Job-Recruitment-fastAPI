from datetime import UTC, datetime, timedelta
from pathlib import Path

import pytest
from sqlalchemy import select

from app.core import EmploymentType, JobStatus, UserRole, hash_password
from app.models import Application, Job, JobSeeker, RefreshToken, User


async def make_seeker(db_session, job_payload):
    user = User(username="candidate", email="candidate@test.com", password_hash=hash_password("Candidate@123"), role=UserRole.JOB_SEEKER)
    recruiter = User(username="recruiter", email="recruiter2@test.com", password_hash=hash_password("Recruiter@123"), role=UserRole.RECRUITER)
    db_session.add_all([user, recruiter])
    await db_session.flush()
    seeker = JobSeeker(user_id=user.id, full_name="Private Person", phone="1234567890", qualification="BSc", current_salary=1000)
    job = Job(**job_payload, employment_type=EmploymentType.FULL_TIME, status=JobStatus.OPEN, created_by=recruiter.id)
    db_session.add_all([seeker, job])
    await db_session.flush()
    application = Application(job_seeker_id=seeker.id, job_id=job.id, resume_filename="resume.pdf", resume_path="/tmp/not-created-resume.pdf")
    token = RefreshToken(user_id=user.id, token_hash=f"hash-{user.id}", expires_at=datetime.now(UTC) + timedelta(days=1))
    db_session.add_all([application, token])
    await db_session.commit()
    await db_session.refresh(user)
    await db_session.refresh(application)
    return user, seeker, job, application, token


@pytest.mark.asyncio
async def test_admin_deactivate_revokes_tokens_and_restore(client, db_session, admin_token, job_payload):
    user, seeker, _, _, token = await make_seeker(db_session, job_payload)
    headers = {"Authorization": f"Bearer {admin_token}"}
    response = await client.post(f"/api/v1/admin/job-seekers/{user.id}/deactivate", headers=headers)
    assert response.status_code == 200
    await db_session.refresh(user)
    await db_session.refresh(token)
    assert not user.is_active and token.revoked_at is not None
    assert (await client.post("/api/v1/auth/login", json={"email": user.email, "password": "Candidate@123"})).status_code == 401
    assert (await client.post(f"/api/v1/admin/job-seekers/{user.id}/restore", headers=headers)).status_code == 200


@pytest.mark.asyncio
async def test_delete_anonymizes_and_preserves_historical_application(client, db_session, admin_token, job_payload, monkeypatch):
    user, seeker, job, application, token = await make_seeker(db_session, job_payload)
    removed = []
    monkeypatch.setattr(Path, "unlink", lambda self, missing_ok=False: removed.append(str(self)))
    headers = {"Authorization": f"Bearer {admin_token}"}
    response = await client.delete(f"/api/v1/admin/job-seekers/{user.id}", headers=headers)
    assert response.status_code == 204
    await db_session.refresh(user)
    await db_session.refresh(seeker)
    await db_session.refresh(application)
    await db_session.refresh(token)
    await db_session.refresh(job)
    assert user.is_deleted and not user.is_active and user.email.endswith("@invalid.local")
    assert seeker.user_id is None and seeker.is_anonymized
    assert application.id is not None and application.job_seeker_id is None and application.resume_path == ""
    assert job.id is not None and token.revoked_at is not None and removed == ["/tmp/not-created-resume.pdf"]


@pytest.mark.asyncio
async def test_non_admin_cannot_delete_job_seeker(client, user_token, job_seeker):
    response = await client.delete(f"/api/v1/admin/job-seekers/{job_seeker.id}", headers={"Authorization": f"Bearer {user_token}"})
    assert response.status_code == 403


@pytest.mark.asyncio
async def test_deletion_transaction_rolls_back(client, db_session, admin_token, job_payload, monkeypatch):
    user, seeker, _, application, token = await make_seeker(db_session, job_payload)
    original = db_session.commit
    async def fail_commit():
        raise RuntimeError("simulated transaction failure")
    monkeypatch.setattr(db_session, "commit", fail_commit)
    response = await client.delete(f"/api/v1/admin/job-seekers/{user.id}", headers={"Authorization": f"Bearer {admin_token}"})
    assert response.status_code == 500
    monkeypatch.setattr(db_session, "commit", original)
    await db_session.refresh(user)
    await db_session.refresh(seeker)
    await db_session.refresh(application)
    await db_session.refresh(token)
    assert not user.is_deleted and seeker.user_id == user.id and application.job_seeker_id == seeker.id and token.revoked_at is None


@pytest.mark.asyncio
async def test_resume_removal_failure_does_not_restore_pii(client, db_session, admin_token, job_payload, monkeypatch):
    user, seeker, _, application, _ = await make_seeker(db_session, job_payload)
    def fail_unlink(self, missing_ok=False):
        raise OSError("simulated file failure")
    monkeypatch.setattr(Path, "unlink", fail_unlink)
    response = await client.delete(f"/api/v1/admin/job-seekers/{user.id}", headers={"Authorization": f"Bearer {admin_token}"})
    assert response.status_code == 204
    await db_session.refresh(user)
    await db_session.refresh(application)
    assert user.is_deleted and application.resume_path == ""
