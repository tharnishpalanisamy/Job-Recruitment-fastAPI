from app.core import ApplicationStatus, JobStatus, UserRole, hash_password
from app.models import Application, Job, JobSeeker, User

BASE = "/api/v1/dashboard"


async def _create_job(db_session, recruiter_id: int, status=JobStatus.OPEN):
    job = Job(
        title="Dashboard job",
        description="Dashboard job description",
        requirements="Python experience",
        qualification="BSc",
        employment_type="full_time",
        location="Remote",
        vacancies=2,
        status=status,
        created_by=recruiter_id,
    )
    db_session.add(job)
    await db_session.flush()
    return job


async def _create_application(db_session, job_id: int, seeker_id: int, status):
    application = Application(
        job_id=job_id,
        job_seeker_id=seeker_id,
        resume_filename="resume.pdf",
        resume_path="/tmp/resume.pdf",
        status=status,
    )
    db_session.add(application)
    await db_session.flush()
    return application


async def _create_user(db_session, name: str, role: UserRole):
    user = User(
        username=name,
        email=f"{name}@dashboardexample.com",
        password_hash=hash_password("Dashboard@123"),
        role=role,
    )
    db_session.add(user)
    await db_session.flush()
    return user


async def _token(client, user):
    response = await client.post(
        "/api/v1/auth/login",
        json={"email": user.email, "password": "Dashboard@123"},
    )
    assert response.status_code == 200, response.text
    return response.json()["access_token"]


async def _create_seeker_profile(db_session, user):
    profile = JobSeeker(
        user_id=user.id,
        full_name=user.username,
        phone="1234567890",
        qualification="BSc",
        experience_years=0,
        current_salary=0,
    )
    db_session.add(profile)
    await db_session.flush()
    return profile


async def test_shared_stats_accessible_to_user_and_job_seeker(
    client, user, job_seeker, admin_user, db_session, job_seeker_payload
):
    seeker_login = await client.post(
        "/api/v1/auth/login",
        json={"email": job_seeker.email, "password": "job_seeker@123"},
    )
    assert seeker_login.status_code == 200
    seeker_token = seeker_login.json()["access_token"]
    seeker_headers = {"Authorization": f"Bearer {seeker_token}"}
    profile_response = await client.post(
        "/api/v1/job-seekers/create",
        json=job_seeker_payload,
        headers=seeker_headers,
    )
    assert profile_response.status_code == 201
    db_session.add(
        Job(
            title="Open job",
            description="Job description",
            requirements="Requirements",
            qualification="BSc",
            employment_type="full_time",
            location="Remote",
            vacancies=1,
            status=JobStatus.OPEN,
            created_by=admin_user.id,
        )
    )
    await db_session.flush()
    user_login = await client.post(
        "/api/v1/auth/login",
        json={"email": user.email, "password": "user@123"},
    )
    assert user_login.status_code == 200
    for token in (user_login.json()["access_token"], seeker_token):
        response = await client.get(
            f"{BASE}/user/stats",
            headers={"Authorization": f"Bearer {token}"},
        )
        assert response.status_code == 200
        assert response.json()["job_count"] == 1
        assert response.json()["recruiter_count"] == 0


async def test_job_seeker_stats_are_scoped_and_count_statuses(
    client, db_session
):
    seeker_user = await _create_user(db_session, "seeker1", UserRole.JOB_SEEKER)
    other_user = await _create_user(db_session, "seeker2", UserRole.JOB_SEEKER)
    recruiter = await _create_user(db_session, "recruiter1", UserRole.RECRUITER)
    seeker = await _create_seeker_profile(db_session, seeker_user)
    other_seeker = await _create_seeker_profile(db_session, other_user)
    job = await _create_job(db_session, recruiter.id)
    other_jobs = [await _create_job(db_session, recruiter.id) for _ in range(3)]
    await _create_application(db_session, job.id, seeker.id, ApplicationStatus.APPLIED)
    await _create_application(
        db_session, other_jobs[0].id, seeker.id, ApplicationStatus.UNDER_REVIEW
    )
    await _create_application(
        db_session, other_jobs[1].id, seeker.id, ApplicationStatus.SHORTLISTED
    )
    await _create_application(
        db_session, other_jobs[2].id, seeker.id, ApplicationStatus.SELECTED
    )
    unrelated_job = await _create_job(db_session, recruiter.id)
    await _create_application(
        db_session, unrelated_job.id, other_seeker.id, ApplicationStatus.SELECTED
    )
    response = await client.get(
        f"{BASE}/job-seeker/stats",
        headers={"Authorization": f"Bearer {await _token(client, seeker_user)}"},
    )
    assert response.status_code == 200
    assert response.json() == {
        "total_applications": 4,
        "under_review": 2,
        "shortlisted": 1,
        "selected": 1,
    }


async def test_job_seeker_stats_zero_applications(client, db_session):
    user = await _create_user(db_session, "emptyseeker", UserRole.JOB_SEEKER)
    await _create_seeker_profile(db_session, user)
    response = await client.get(
        f"{BASE}/job-seeker/stats",
        headers={"Authorization": f"Bearer {await _token(client, user)}"},
    )
    assert response.status_code == 200
    assert response.json() == {
        "total_applications": 0,
        "under_review": 0,
        "shortlisted": 0,
        "selected": 0,
    }


async def test_recruiter_stats_are_scoped_and_count_pending(client, db_session):
    recruiter = await _create_user(db_session, "recruiter2", UserRole.RECRUITER)
    other_recruiter = await _create_user(db_session, "recruiter3", UserRole.RECRUITER)
    seeker_user = await _create_user(db_session, "applicant", UserRole.JOB_SEEKER)
    seeker = await _create_seeker_profile(db_session, seeker_user)
    before = await client.get(
        f"{BASE}/recruiter/stats",
        headers={"Authorization": f"Bearer {await _token(client, recruiter)}"},
    )
    before_stats = before.json()
    own_open = await _create_job(db_session, recruiter.id)
    await _create_job(db_session, recruiter.id, JobStatus.CLOSED)
    other_job = await _create_job(db_session, other_recruiter.id)
    await _create_application(db_session, own_open.id, seeker.id, ApplicationStatus.APPLIED)
    own_other = await _create_job(db_session, recruiter.id)
    await _create_application(
        db_session, own_other.id, seeker.id, ApplicationStatus.UNDER_REVIEW
    )
    await _create_application(
        db_session, other_job.id, seeker.id, ApplicationStatus.SELECTED
    )
    response = await client.get(
        f"{BASE}/recruiter/stats",
        headers={"Authorization": f"Bearer {await _token(client, recruiter)}"},
    )
    assert response.status_code == 200
    assert response.json() == {
        "total_jobs": before_stats["total_jobs"] + 3,
        "open_jobs": before_stats["open_jobs"] + 2,
        "total_applicants": before_stats["total_applicants"] + 2,
        "pending_review": before_stats["pending_review"] + 2,
    }


async def test_recruiter_stats_zero_data(client, recuiter_user, recruiter_token):
    response = await client.get(
        f"{BASE}/recruiter/stats",
        headers={"Authorization": f"Bearer {recruiter_token}"},
    )
    assert response.status_code == 200
    assert response.json() == {
        "total_jobs": 0,
        "open_jobs": 0,
        "total_applicants": 0,
        "pending_review": 0,
    }


async def test_admin_stats_are_platform_wide(client, db_session):
    from sqlalchemy import func, select

    admin = await _create_user(db_session, "dashboardadmin", UserRole.ADMIN)
    recruiter = await _create_user(db_session, "dashboardrec", UserRole.RECRUITER)
    seeker_user = await _create_user(db_session, "dashboardseeker", UserRole.JOB_SEEKER)
    seeker = await _create_seeker_profile(db_session, seeker_user)
    open_job = await _create_job(db_session, recruiter.id)
    closed_job = await _create_job(db_session, recruiter.id, JobStatus.CLOSED)
    await _create_application(db_session, open_job.id, seeker.id, ApplicationStatus.APPLIED)
    second_open_job = await _create_job(db_session, recruiter.id)
    await _create_application(
        db_session, second_open_job.id, seeker.id, ApplicationStatus.UNDER_REVIEW
    )
    await _create_application(
        db_session, closed_job.id, seeker.id, ApplicationStatus.SELECTED
    )
    response = await client.get(
        f"{BASE}/admin/stats",
        headers={"Authorization": f"Bearer {await _token(client, admin)}"},
    )
    assert response.status_code == 200
    stats = response.json()
    expected = {
        "total_users": await db_session.scalar(select(func.count(User.id))),
        "job_seekers": await db_session.scalar(
            select(func.count(User.id)).where(User.role == UserRole.JOB_SEEKER)
        ),
        "recruiters": await db_session.scalar(
            select(func.count(User.id)).where(User.role == UserRole.RECRUITER)
        ),
        "open_jobs": await db_session.scalar(
            select(func.count(Job.id)).where(Job.status == JobStatus.OPEN)
        ),
        "closed_jobs": await db_session.scalar(
            select(func.count(Job.id)).where(Job.status == JobStatus.CLOSED)
        ),
        "total_applications": await db_session.scalar(
            select(func.count(Application.id))
        ),
        "pending_review": await db_session.scalar(
            select(func.count(Application.id)).where(
                Application.status.in_(
                    [ApplicationStatus.APPLIED, ApplicationStatus.UNDER_REVIEW]
                )
            )
        ),
        "selected_applications": await db_session.scalar(
            select(func.count(Application.id)).where(
                Application.status == ApplicationStatus.SELECTED
            )
        ),
    }
    assert stats == expected


async def test_role_specific_stats_reject_other_roles(
    client, user_token, recruiter_token, job_seeker_token, admin_token
):
    for endpoint, token in (
        ("job-seeker", user_token),
        ("recruiter", user_token),
        ("admin", user_token),
        ("job-seeker", recruiter_token),
        ("recruiter", job_seeker_token),
        ("admin", recruiter_token),
        ("recruiter", admin_token),
        ("admin", job_seeker_token),
    ):
        response = await client.get(
            f"{BASE}/{endpoint}/stats",
            headers={"Authorization": f"Bearer {token}"},
        )
        assert response.status_code == 403


async def test_shared_stats_rejects_recruiter(client, recruiter_token):
    response = await client.get(
        f"{BASE}/user/stats",
        headers={"Authorization": f"Bearer {recruiter_token}"},
    )
    assert response.status_code == 403

