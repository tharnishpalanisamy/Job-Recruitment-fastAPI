import { request } from "../core/api.js";
import { requireRole } from "../core/guards.js";
import { setCurrentUser } from "../core/authStore.js";

function showUser(user) {
  const name = user.username || user.email || "Account";
  document.querySelector("#sideName").textContent = name;
  document.querySelector("#topName").textContent = name;
  document.querySelector("#sideRole").textContent = "Admin";
  document.querySelector("#sideAvatar").textContent = name
    .slice(0, 1)
    .toUpperCase();
  document.querySelector("#topAvatar").textContent = name
    .slice(0, 1)
    .toUpperCase();
  document.querySelector("#welcomeMessage").textContent =
    `Welcome back, ${name}. Here's the platform overview.`;
}

function formatDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString();
}

function addCell(row, value) {
  const cell = document.createElement("td");
  cell.textContent = value ?? "—";
  row.appendChild(cell);
}

function statusBadge(value) {
  const badge = document.createElement("span");
  badge.className = "badge-status";
  const status = String(value || "Unknown");
  const cssStatus = status.toLowerCase();
  if (
    [
      "open",
      "closed",
      "applied",
      "under_review",
      "shortlisted",
      "selected",
      "rejected",
    ].includes(cssStatus)
  ) {
    badge.classList.add(
      `badge-${cssStatus === "under_review" ? "review" : cssStatus}`,
    );
  }
  badge.textContent = status
    .toLowerCase()
    .replaceAll("_", " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
  return badge;
}

function renderJobs(jobs) {
  const body = document.querySelector("#recentJobRows");
  body.replaceChildren();
  if (!jobs.length) {
    document.querySelector("#recentJobsEmpty").hidden = false;
    return;
  }
  document.querySelector("#recentJobsEmpty").hidden = true;
  jobs.forEach((job) => {
    const row = document.createElement("tr");
    addCell(row, job.title);
    addCell(row, job.location);
    const status = document.createElement("td");
    status.appendChild(statusBadge(job.status));
    row.appendChild(status);
    addCell(row, formatDate(job.created_at));
    body.appendChild(row);
  });
}

function renderApplications(applications) {
  const body = document.querySelector("#recentApplicationRows");
  body.replaceChildren();
  if (!applications.length) {
    document.querySelector("#recentApplicationsEmpty").hidden = false;
    return;
  }
  document.querySelector("#recentApplicationsEmpty").hidden = true;
  applications.forEach((application) => {
    const row = document.createElement("tr");
    addCell(
      row,
      application.applicant_name || `Applicant #${application.job_seeker_id}`,
    );
    addCell(row, application.job_title || `Job #${application.job_id}`);
    addCell(row, formatDate(application.applied_at));
    const status = document.createElement("td");
    status.appendChild(statusBadge(application.status));
    row.appendChild(status);
    body.appendChild(row);
  });
}

function setStats(stats) {
  document.querySelector("#totalUsers").textContent = stats.total_users;
  document.querySelector("#jobSeekers").textContent = stats.job_seekers;
  document.querySelector("#recruiters").textContent = stats.recruiters;
  document.querySelector("#openJobs").textContent = stats.open_jobs;
  document.querySelector("#closedJobs").textContent = stats.closed_jobs;
  document.querySelector("#totalApplications").textContent =
    stats.total_applications;
  document.querySelector("#pendingReview").textContent = stats.pending_review;
  document.querySelector("#selectedApplications").textContent =
    stats.selected_applications;
}

async function loadDashboard() {
  const error = document.querySelector("#dashboardError");
  error.hidden = true;
  document.querySelector("#retryDashboard").disabled = true;
  try {
    const [stats, jobs, applications] = await Promise.all([
      request("/dashboard/admin/stats"),
      request("/jobs/?limit=5&offset=0"),
      request("/application/?limit=5&offset=0"),
    ]);
    setStats(stats);
    renderJobs(Array.isArray(jobs) ? jobs : []);
    renderApplications(Array.isArray(applications) ? applications : []);
    document.querySelector("#dashboardContent").hidden = false;
  } catch (requestError) {
    document.querySelector("#dashboardErrorText").textContent =
      requestError.message || "Could not load the admin dashboard.";
    error.hidden = false;
    document.querySelector("#dashboardContent").hidden = true;
  } finally {
    document.querySelector("#retryDashboard").disabled = false;
  }
}

async function startPage() {
  await window.hiretrackComponentsReady;
  const storedUser = requireRole(["admin"]);
  if (!storedUser) return;
  const user = await request("/auth/me");
  if (user.role !== "admin") {
    location.replace("../../index.html");
    return;
  }
  setCurrentUser(user);
  showUser(user);
  document
    .querySelector("#retryDashboard")
    .addEventListener("click", loadDashboard);
  await loadDashboard();
}

startPage().catch((error) => {
  const message = document.querySelector("#dashboardErrorText");
  if (message) {
    message.textContent =
      error.message || "Could not load the admin dashboard.";
    document.querySelector("#dashboardError").hidden = false;
  }
});
