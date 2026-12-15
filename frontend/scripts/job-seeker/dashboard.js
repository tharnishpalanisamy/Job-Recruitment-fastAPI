import { request } from "../core/api.js";
import { requireRole } from "../core/guards.js";
import { setCurrentUser } from "../core/authStore.js";

const currency = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

function showUser(user) {
  const name = user.username || user.email || "Account";
  document.querySelector("#sideName").textContent = name;
  document.querySelector("#topName").textContent = name;
  document.querySelector("#sideRole").textContent = "Job Seeker";
  document.querySelector("#sideAvatar").textContent = name[0].toUpperCase();
  document.querySelector("#topAvatar").textContent = name[0].toUpperCase();
  document.querySelector("#welcomeMessage").textContent =
    `Welcome back, ${name}. Here's your application activity.`;
}

function formatDate(value) {
  if (!value) return "Date not available";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Date not available"
    : date.toLocaleDateString();
}

function label(value) {
  return String(value || "Not listed")
    .toLowerCase()
    .replaceAll("_", " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function salary(job) {
  if (job.salary_min == null && job.salary_max == null)
    return "Salary not listed";
  if (job.salary_min == null) return `Up to ${currency.format(job.salary_max)}`;
  if (job.salary_max == null) return `From ${currency.format(job.salary_min)}`;
  return `${currency.format(job.salary_min)} – ${currency.format(job.salary_max)}`;
}

function badge(value) {
  const status = String(value || "Unknown");
  const element = document.createElement("span");
  element.className = "badge-status";
  const normalized = status.toLowerCase();
  if (
    [
      "open",
      "closed",
      "applied",
      "under_review",
      "shortlisted",
      "selected",
      "rejected",
    ].includes(normalized)
  ) {
    element.classList.add(
      `badge-${normalized === "under_review" ? "review" : normalized}`,
    );
  }
  element.textContent = label(status);
  return element;
}

function addMeta(container, iconName, value) {
  const item = document.createElement("span");
  const icon = document.createElement("i");
  icon.className = `bi ${iconName}`;
  icon.setAttribute("aria-hidden", "true");
  item.append(icon, document.createTextNode(` ${value}`));
  container.appendChild(item);
}

function makeJobCard(job, appliedIds) {
  const card = document.createElement("article");
  card.className = "job-card";
  const top = document.createElement("div");
  top.className = "job-card-top";
  const iconBox = document.createElement("div");
  iconBox.className = "job-icon";
  const icon = document.createElement("i");
  icon.className = "bi bi-briefcase";
  icon.setAttribute("aria-hidden", "true");
  iconBox.appendChild(icon);
  const summary = document.createElement("div");
  const title = document.createElement("h3");
  title.textContent = job.title || "Untitled job";
  const subtitle = document.createElement("p");
  subtitle.textContent = `${job.qualification || "Qualification not listed"} · ${job.location || "Location not listed"}`;
  summary.append(title, subtitle);
  top.append(iconBox, summary, badge(job.status));
  const meta = document.createElement("div");
  meta.className = "job-meta";
  addMeta(meta, "bi-clock", label(job.employment_type));
  addMeta(meta, "bi-cash", salary(job));
  addMeta(meta, "bi-calendar3", formatDate(job.created_at));
  const actions = document.createElement("div");
  actions.className = "job-actions";
  const details = document.createElement("button");
  details.type = "button";
  details.className = "btn btn-sm btn-outline-secondary";
  details.textContent = "View details";
  details.addEventListener("click", () => showJobDetails(job.id));
  const apply = document.createElement("button");
  apply.type = "button";
  apply.className = "btn btn-sm btn-primary";
  const hasApplied = appliedIds.has(String(job.id));
  apply.textContent = hasApplied ? "Applied" : "Apply";
  apply.disabled = hasApplied || job.status !== "OPEN";
  apply.addEventListener("click", () => showApply(job));
  actions.append(details, apply);
  card.append(top, meta, actions);
  return card;
}

function renderJobs(jobs, applications) {
  const list = document.querySelector("#recentJobs");
  list.replaceChildren();
  if (!jobs.length) {
    list.classList.add("has-empty-state");
    const empty = document.createElement("div");
    empty.className = "empty-state";
    empty.textContent = "No jobs found. New job postings will appear here.";
    list.appendChild(empty);
    return;
  }
  list.classList.remove("has-empty-state");
  const appliedIds = new Set(
    applications.map((application) => String(application.job_id)),
  );
  jobs
    .slice(0, 4)
    .forEach((job) => list.appendChild(makeJobCard(job, appliedIds)));
}

function renderApplications(applications) {
  const body = document.querySelector("#applicationRows");
  body.replaceChildren();
  document.querySelector("#applicationsEmpty").hidden = applications.length > 0;
  document.querySelector("#applicationsTable").hidden =
    applications.length === 0;
  applications.slice(0, 5).forEach((application) => {
    const row = document.createElement("tr");
    for (const value of [
      `#${application.id}`,
      `#${application.job_id}`,
      formatDate(application.applied_at),
    ]) {
      const cell = document.createElement("td");
      cell.textContent = value;
      row.appendChild(cell);
    }
    const status = document.createElement("td");
    status.appendChild(badge(application.status));
    row.appendChild(status);
    body.appendChild(row);
  });
}

async function showJobDetails(jobId) {
  const modalElement = document.querySelector("#jobDetailsModal");
  const modal = bootstrap.Modal.getOrCreateInstance(modalElement);
  const error = document.querySelector("#jobDetailsError");
  error.hidden = true;
  document.querySelector("#jobDetailsTitle").textContent =
    "Loading job details…";
  for (const name of [
    "Summary",
    "Type",
    "Salary",
    "Experience",
    "Description",
    "Requirements",
    "Vacancies",
    "Posted",
  ]) {
    document.querySelector(`#jobDetails${name}`).textContent = "";
  }
  document.querySelector("#jobDetailsStatus").replaceChildren();
  modal.show();
  try {
    const job = await request(`/jobs/${jobId}`);
    document.querySelector("#jobDetailsTitle").textContent =
      job.title || "Untitled job";
    document.querySelector("#jobDetailsSummary").textContent =
      `${job.qualification || "Qualification not listed"} · ${job.location || "Location not listed"}`;
    document
      .querySelector("#jobDetailsStatus")
      .replaceChildren(badge(job.status));
    document.querySelector("#jobDetailsType").textContent = label(
      job.employment_type,
    );
    document.querySelector("#jobDetailsSalary").textContent = salary(job);
    document.querySelector("#jobDetailsExperience").textContent =
      `${job.experience_min ?? 0}–${job.experience_max ?? "Any"} years`;
    document.querySelector("#jobDetailsDescription").textContent =
      job.description || "No description provided.";
    document.querySelector("#jobDetailsRequirements").textContent =
      job.requirements || "No requirements listed.";
    document.querySelector("#jobDetailsVacancies").textContent =
      `${job.vacancies ?? 0} vacancy/vacancies`;
    document.querySelector("#jobDetailsPosted").textContent =
      `Posted ${formatDate(job.created_at)}`;
  } catch (requestError) {
    error.textContent = requestError.message || "Could not load job details.";
    error.hidden = false;
    document.querySelector("#jobDetailsTitle").textContent =
      "Job details unavailable";
  }
}

function showApply(job) {
  const form = document.querySelector("#applyForm");
  form.reset();
  form.dataset.jobId = String(job.id);
  document.querySelector("#applyModalTitle").textContent =
    `Apply for ${job.title || "this job"}`;
  document.querySelector("#applyError").hidden = true;
  bootstrap.Modal.getOrCreateInstance(
    document.querySelector("#applyModal"),
  ).show();
}

async function applyToJob(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const button = document.querySelector("#applySubmit");
  const payload = new FormData();
  payload.append("job_id", form.dataset.jobId);
  payload.append("resume", document.querySelector("#resumeFile").files[0]);
  button.disabled = true;
  document.querySelector("#applyError").hidden = true;
  try {
    await request("/application/apply", { method: "POST", body: payload });
    bootstrap.Modal.getInstance(document.querySelector("#applyModal")).hide();
    location.reload();
  } catch (error) {
    document.querySelector("#applyError").textContent =
      error.message || "Could not submit this application.";
    document.querySelector("#applyError").hidden = false;
  } finally {
    button.disabled = false;
  }
}

function setStats(stats) {
  document.querySelector("#totalApplications").textContent =
    stats.total_applications ?? 0;
  document.querySelector("#underReview").textContent = stats.under_review ?? 0;
  document.querySelector("#shortlisted").textContent = stats.shortlisted ?? 0;
  document.querySelector("#selected").textContent = stats.selected ?? 0;
}

async function loadDashboard() {
  const error = document.querySelector("#dashboardError");
  const retry = document.querySelector("#retryDashboard");
  error.hidden = true;
  retry.disabled = true;
  try {
    const [stats, jobs, applications] = await Promise.all([
      request("/dashboard/job-seeker/stats"),
      request("/jobs/?limit=20&offset=0"),
      request("/application/me"),
    ]);
    const jobList = Array.isArray(jobs) ? jobs : [];
    const applicationList = Array.isArray(applications) ? applications : [];
    setStats(stats);
    renderJobs(jobList, applicationList);
    renderApplications(applicationList);
    document.querySelector("#dashboardContent").hidden = false;
  } catch (requestError) {
    document.querySelector("#dashboardErrorText").textContent =
      requestError.message || "Could not load your dashboard.";
    error.hidden = false;
    document.querySelector("#dashboardContent").hidden = true;
  } finally {
    retry.disabled = false;
  }
}

async function startPage() {
  await window.hiretrackComponentsReady;
  const storedUser = requireRole(["job_seeker"]);
  if (!storedUser) return;
  const user = await request("/auth/me");
  if (user.role !== "job_seeker") {
    location.replace("../../index.html");
    return;
  }
  setCurrentUser(user);
  showUser(user);
  document
    .querySelector("#retryDashboard")
    .addEventListener("click", loadDashboard);
  document.querySelector("#applyForm").addEventListener("submit", applyToJob);
  await loadDashboard();
}

startPage().catch((error) => {
  const message = document.querySelector("#dashboardErrorText");
  if (message) {
    message.textContent = error.message || "Could not load your dashboard.";
    document.querySelector("#dashboardError").hidden = false;
  }
});
