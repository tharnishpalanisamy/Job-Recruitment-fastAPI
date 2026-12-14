import { apiRequest } from "../core/api.js";
import {
  getAccessToken,
  getCurrentUser,
  setCurrentUser,
  clearAuthState,
} from "../core/authStore.js";

const main = document.querySelector("#mainContent");
const $ = (selector, root = document) => root.querySelector(selector);
const esc = (value = "") =>
  String(value).replace(
    /[&<>"']/g,
    (char) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        char
      ],
  );
const pretty = (value = "") =>
  String(value)
    .toLowerCase()
    .replaceAll("_", " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
const date = (value) => (value ? new Date(value).toLocaleDateString() : "�");
const money = (value) =>
  value == null
    ? "Not listed"
    : new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: "INR",
        maximumFractionDigits: 0,
      }).format(value);
const params = (values) =>
  new URLSearchParams(
    Object.entries(values).filter(([, value]) => value !== "" && value != null),
  );
function message(error) {
  return error?.message || "Something went wrong. Please try again.";
}
const role = {
  USER: "user",
  SEEKER: "job_seeker",
  RECRUITER: "recruiter",
  ADMIN: "admin",
};
const menus = {
  user: [
    ["overview", "Overview", "bi-grid"],
    ["jobs", "Browse jobs", "bi-search"],
    ["profile", "Profile", "bi-person"],
  ],
  job_seeker: [
    ["overview", "Overview", "bi-grid"],
    ["jobs", "Browse jobs", "bi-search"],
    ["applications", "My applications", "bi-file-earmark-text"],
    ["profile", "Profile", "bi-person"],
  ],
  recruiter: [
    ["overview", "Overview", "bi-grid"],
    ["jobs", "Jobs", "bi-briefcase"],
    ["applicants", "Applicants", "bi-people"],
    ["profile", "profile", "bi-person"],
  ],
  admin: [
    ["overview", "Overview", "bi-grid"],
    ["jobs", "Job management", "bi-briefcase"],
    ["applications", "Application management", "bi-file-earmark-text"],
    ["users", "User management", "bi-people"],
    ["audit", "Audit history", "bi-clock-history"],
  ],
};
const allowedRoles = ["admin"];
let user = getCurrentUser();
let profile = null;
let jobs = [];
let applications = [];
let jobPage = 0;
let applicationPage = 0;
const PAGE_SIZE = 20;
function failRedirect() {
  clearAuthState();
  location.replace("../../index.html");
}
function go(view) {
  const paths = { overview: "dashboard", jobs: "jobs", applications: "applications", users: "users", audit: "audit-logs", profile: "profile" };
  location.href = `${paths[view] || "dashboard"}.html`;
}
async function request(path, options) {
  let response;
  try {
    response = await apiRequest(path, options);
  } catch {
    throw new Error(
      "Could not reach the server. Check your connection and try again.",
    );
  }
  if (!response.ok) {
    let body = {};
    try {
      body = await response.json();
    } catch {
      /* empty response */
    }
    if (response.status === 401) failRedirect();
    throw new Error(
      Array.isArray(body.detail)
        ? body.detail.map((item) => item.msg).join("; ")
        : body.detail || `Request failed (${response.status}).`,
    );
  }
  if (response.status === 204) return null;
  return response.json();
}
function setUser(current) {
  user = current;
  sessionStorage.setItem("hiretrackUser", JSON.stringify(current));
  const label = current?.username || current?.email || "Account";
  $("#sideName").textContent = label;
  $("#topName").textContent = label;
  $("#sideRole").textContent = pretty(current?.role || "user");
  $("#sideAvatar").textContent = $("#topAvatar").textContent = label
    .slice(0, 1)
    .toUpperCase();
  setCurrentUser(current);
}
function configureNav(view) {
  const nav = $("#sideNav");
  nav.innerHTML = (menus[user.role] || menus.user)
    .map(
      ([key, label, icon]) =>
        `<a class="side-link ${key === view ? "active" : ""}" href="../admin/${({ overview: "dashboard", jobs: "jobs", applications: "applications", users: "users", audit: "audit-logs", profile: "profile" })[key]}.html"><i class="bi ${icon}"></i><span>${label}</span></a>`,
    )
    .join("");
  nav.querySelectorAll("a").forEach((link) =>
    link.addEventListener("click", () => {
      $("#sidebar").classList.remove("open");
      $("#sidebarScrim").classList.remove("open");
    }),
  );
}
function heading(title, subtitle, action = "") {
  return `<div class="page-heading"><div><h1>${esc(title)}</h1><p>${esc(subtitle)}</p></div>${action}</div>`;
}
function stats(items) {
  return `<section class="stat-grid">${items.map(([label, value]) => `<article class="stat-card"><div class="stat-title">${esc(label)}</div><div class="stat-value">${esc(value)}</div></article>`).join("")}</section>`;
}
function statusBadge(value) {
  return `<span class="badge-status badge-${esc(String(value).toLowerCase())}">${esc(pretty(value))}</span>`;
}
function empty(icon, title, detail) {
  return `<div class="empty-state"><i class="bi ${icon}"></i><strong>${esc(title)}</strong><span>${esc(detail)}</span></div>`;
}
function setError(error) {
  main.innerHTML = `<div class="error-state"><i class="bi bi-exclamation-circle fs-3"></i><p>${esc(message(error))}</p><button class="btn btn-outline-primary" id="retryButton">Try again</button></div>`;
  $("#retryButton")?.addEventListener("click", () => location.reload());
}
function panel(title, body, action = "") {
  return `<section class="panel"><div class="panel-head"><h2>${esc(title)}</h2>${action}</div>${body}</section>`;
}
async function loadJobs(filters = {}) {
  const query = params({
    ...filters,
    limit: PAGE_SIZE,
    offset: jobPage * PAGE_SIZE,
  });
  jobs = await request(`/jobs/?${query}`);
  return jobs;
}
async function loadApplications() {
  applications = await request("/application/me");
  return applications;
}
async function loadOwnJobsApplications() {
  const urlFilters = new URLSearchParams(location.search);
  const query = params({
    limit: PAGE_SIZE,
    offset: applicationPage * PAGE_SIZE,
    job_id: $("#applicationJobFilter")?.value || urlFilters.get("job_id") || "",
    status: $("#applicationStatusFilter")?.value || urlFilters.get("status") || "",
    search: $("#applicationSearch")?.value.trim() || urlFilters.get("search") || "",
    applied_from: $("#applicationFromFilter")?.value || urlFilters.get("applied_from") || "",
    applied_to: $("#applicationToFilter")?.value || urlFilters.get("applied_to") || "",
  });
  applications = await request(`/application/?${query}`);
  return applications;
}
function jobCard(job, appliedIds = new Set()) {
  const applied = appliedIds.has(job.id);
  return `<article class="job-card"><div class="job-card-top"><div class="job-icon"><i class="bi bi-briefcase"></i></div><div><h3>${esc(job.title)}</h3><p>${esc(job.qualification)} · ${esc(job.location)}</p></div>${statusBadge(job.status)}</div><div class="job-meta"><span><i class="bi bi-clock"></i> ${esc(pretty(job.employment_type))}</span><span><i class="bi bi-cash"></i> ${esc(money(job.salary_min))}${job.salary_max != null ? ` – ${esc(money(job.salary_max))}` : ""}</span><span><i class="bi bi-calendar3"></i> ${date(job.created_at)}</span></div><div class="job-actions"><button class="btn btn-sm btn-outline-secondary" data-job-detail="${job.id}">View details</button>${user.role === role.SEEKER ? `<button class="btn btn-sm btn-primary" data-apply="${job.id}" ${applied || job.status !== "OPEN" ? "disabled" : ""}>${applied ? "Applied" : "Apply"}</button>` : ""}${user.role === role.RECRUITER || user.role === role.ADMIN ? `<button class="btn btn-sm btn-outline-primary" data-job-edit="${job.id}">Edit</button><button class="btn btn-sm btn-outline-danger" data-job-delete="${job.id}">Delete</button>` : ""}</div></article>`;
}
function bindJobActions() {
  main
    .querySelectorAll("[data-job-detail]")
    .forEach((button) =>
      button.addEventListener("click", () => showJob(button.dataset.jobDetail)),
    );
  main
    .querySelectorAll("[data-apply]")
    .forEach((button) =>
      button.addEventListener("click", () => showApply(button.dataset.apply)),
    );
  main
    .querySelectorAll("[data-job-edit]")
    .forEach((button) =>
      button.addEventListener("click", async () => {
        try {
          const job = await request(`/jobs/${button.dataset.jobEdit}`);
          await showJobForm(job);
        } catch (error) {
          setError(error);
        }
      }),
    );
  main.querySelectorAll("[data-job-delete]").forEach((button) =>
    button.addEventListener("click", async () => {
      if (
        !confirm(
          "Delete this job posting? Related applications will also be removed.",
        )
      )
        return;
      try {
        await request(`/jobs/${button.dataset.jobDelete}`, {
          method: "DELETE",
        });
        location.reload();
      } catch (error) {
        setError(error);
      }
    }),
  );
}
async function showJob(id) {
  try {
    const job = await request(`/jobs/${id}`);
    openModal(
      `<div class="d-flex justify-content-between gap-3"><div><h2>${esc(job.title)}</h2><p class="text-secondary">${esc(job.qualification)} · ${esc(job.location)}</p></div><button class="icon-button" data-close><i class="bi bi-x-lg"></i></button></div><div class="job-meta">${statusBadge(job.status)}<span>${esc(pretty(job.employment_type))}</span><span>${esc(money(job.salary_min))}${job.salary_max != null ? ` – ${esc(money(job.salary_max))}` : ""}</span><span>${job.experience_min}–${job.experience_max ?? "Any"} years</span></div><h3 class="fs-6 mt-4">About the role</h3><p>${esc(job.description).replaceAll("\n", "<br>")}</p><h3 class="fs-6 mt-4">Requirements</h3><p>${esc(job.requirements).replaceAll("\n", "<br>")}</p><p class="text-small">${job.vacancies} vacancy/vacancies · Posted ${date(job.created_at)}</p>`,
    );
  } catch (error) {
    setError(error);
  }
}
function openModal(content) {
  const modal = document.createElement("div");
  modal.className = "modal fade detail-modal";
  modal.tabIndex = -1;
  modal.setAttribute("aria-hidden", "true");
  modal.innerHTML = `<div class="modal-dialog modal-dialog-centered modal-dialog-scrollable"><div class="modal-content"><div class="modal-body detail-box">${content}</div></div></div>`;
  modal.querySelectorAll("[data-close]").forEach((button) => {
    button.removeAttribute("data-close");
    button.setAttribute("data-bs-dismiss", "modal");
    button.setAttribute("aria-label", "Close");
    button.setAttribute("type", "button");
  });
  document.body.append(modal);
  const instance = new bootstrap.Modal(modal);
  modal.addEventListener("hidden.bs.modal", () => {
    instance.dispose();
    modal.remove();
  });
  instance.show();
  return modal;
}
async function showApply(id) {
  if (user.role !== role.SEEKER) return;
  const job = await request(`/jobs/${id}`);
  openModal(
    `<button class="icon-button float-end" data-close><i class="bi bi-x-lg"></i></button><h2>Apply for ${esc(job.title)}</h2><p class="text-secondary">Choose a resume file. Accepted file types and size are checked by the server.</p><form id="applyForm"><label class="form-label" for="resumeFile">Resume</label><input class="form-control" id="resumeFile" type="file" required accept=".pdf,.doc,.docx"><div class="d-flex justify-content-end gap-2 mt-3"><button class="btn btn-outline-secondary" type="button" data-close>Cancel</button><button class="btn btn-primary">Submit application</button></div></form>`,
  );
  $("#applyForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    const data = new FormData();
    data.append("job_id", id);
    data.append("resume", $("#resumeFile").files[0]);
    const button = event.currentTarget.querySelector("button[type=submit]");
    button.disabled = true;
    try {
      await request("/application/apply", { method: "POST", body: data });
      bootstrap.Modal.getInstance(document.querySelector(".detail-modal"))?.hide();
      location.reload();
    } catch (error) {
      button.disabled = false;
      const info = document.createElement("p");
      info.className = "text-danger mt-3";
      info.textContent = message(error);
      event.currentTarget.append(info);
    }
  });
}
async function showJobForm(job = null) {
  const fields = [
    ["title", "Job title", "text"],
    ["qualification", "Qualification", "text"],
    ["location", "Location", "text"],
    ["description", "Description", "textarea"],
    ["requirements", "Requirements", "textarea"],
    ["experience_min", "Minimum experience (years)", "number"],
    ["experience_max", "Maximum experience (years)", "number"],
    ["salary_min", "Minimum salary", "number"],
    ["salary_max", "Maximum salary", "number"],
    ["employment_type", "Employment type", "select"],
    ["vacancies", "Vacancies", "number"],
  ];
  if (user.role === role.ADMIN) fields.push(["status", "Job status", "jobstatus"]);
  const input = ([name, label, type]) =>
    `<div class="form-group ${["description", "requirements"].includes(name) ? "full" : ""}"><label for="job-${name}">${label}</label>${type === "textarea" ? `<textarea class="form-control" id="job-${name}" name="${name}" ${name === "description" ? "minlength=10" : "minlength=5"} required>${esc(job?.[name] || "")}</textarea>` : type === "select" || type === "jobstatus" ? `<select class="form-select" id="job-${name}" name="${name}" required>${(type === "select" ? ["full_time", "part_time", "contract", "internship"] : ["OPEN", "CLOSED"]).map((value) => `<option value="${value}" ${(job?.[name] || (name === "status" ? "OPEN" : "")) === value ? "selected" : ""}>${pretty(value)}</option>`).join("")}</select>` : `<input class="form-control" id="job-${name}" name="${name}" type="${type}" ${type === "number" ? `min="0" step="${name.startsWith("experience") ? "0.1" : "1"}"` : ""} ${["experience_max", "salary_min", "salary_max"].includes(name) ? "" : "required"} value="${esc(job?.[name] ?? (name === "experience_min" ? "0" : name === "vacancies" ? "1" : ""))}">`}</div>`;
  openModal(
    `<button class="icon-button float-end" data-close><i class="bi bi-x-lg"></i></button><h2>${job ? "Edit job posting" : "Create a job posting"}</h2><form id="jobForm"><div class="form-grid">${fields.map(input).join("")}</div><div class="d-flex justify-content-end gap-2 mt-3"><button class="btn btn-outline-secondary" type="button" data-close>Cancel</button><button class="btn btn-primary">${job ? "Save changes" : "Create posting"}</button></div></form>`,
  );
  $("#jobForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const payload = Object.fromEntries(form.entries());
    [
      "experience_min",
      "experience_max",
      "salary_min",
      "salary_max",
      "vacancies",
    ].forEach((key) => {
      if (payload[key] !== "") payload[key] = Number(payload[key]);
      else delete payload[key];
    });
    try {
      await request(job ? `/jobs/${job.id}` : "/jobs/create", {
        method: job ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      bootstrap.Modal.getInstance(document.querySelector(".detail-modal"))?.hide();
      location.reload();
    } catch (error) {
      const alert = document.createElement("div");
      alert.className = "alert alert-danger mt-3";
      alert.textContent = message(error);
      event.currentTarget.prepend(alert);
    }
  });
}

async function overview() {
  const isSeeker = user.role === role.SEEKER;
  const isRecruiter = user.role === role.RECRUITER;
  const isAdmin = user.role === role.ADMIN;
  const jobsPromise = isAdmin ? Promise.resolve([]) : loadJobs();
  const userStatsPromise =
    user.role === role.USER
      ? request("/dashboard/user/stats")
      : Promise.resolve(null);
  const applicationsPromise = isAdmin
    ? Promise.resolve([])
    : isSeeker
    ? loadApplications()
    : isRecruiter || isAdmin
      ? loadOwnJobsApplications()
      : Promise.resolve([]);
  const [list, apps, userStats, adminStats] = await Promise.all([
    jobsPromise,
    applicationsPromise,
    userStatsPromise,
    isAdmin ? request("/dashboard/admin/stats") : Promise.resolve(null),
  ]);
  const title = isRecruiter
    ? "Recruitment overview"
    : isAdmin
      ? "Platform overview"
      : "Your dashboard";
  const sub = `Welcome back, ${user.username}. Here's what's happening today.`;
  let cards = [];
  if (isSeeker)
    cards = [
      ["Total applications", apps.length],
      ["Under review", apps.filter((a) => a.status === "UNDER_REVIEW").length],
      ["Shortlisted", apps.filter((a) => a.status === "SHORTLISTED").length],
      ["Rejected", apps.filter((a) => a.status === "REJECTED").length],
    ];
  else if (isRecruiter)
    cards = [
      ["Applications received", apps.length],
      [
        "Awaiting review",
        apps.filter(
          (a) => a.status === "APPLIED" || a.status === "UNDER_REVIEW",
        ).length,
      ],
      ["Shortlisted", apps.filter((a) => a.status === "SHORTLISTED").length],
      ["Selected", apps.filter((a) => a.status === "SELECTED").length],
    ];
  else if (isAdmin)
    cards = [
      ["Total users", adminStats.total_users],
      ["Job seekers", adminStats.job_seekers],
      ["Recruiters", adminStats.recruiters],
      ["Open jobs", adminStats.open_jobs],
      ["Closed jobs", adminStats.closed_jobs],
      ["Total applications", adminStats.total_applications],
      ["Awaiting review", adminStats.pending_review],
      ["Selected applications", adminStats.selected_applications],
    ];
  else
    cards = [
      ["Open jobs", userStats.job_count],
      ["Selected applications", userStats.selected_count],
      ["Recruiters", userStats.recruiter_count],
      ["Jobs created today", userStats.job_created_today_count],
    ];
  const jobsContent = isAdmin ? `<p class="text-secondary mb-0">Use the management pages to review jobs, applications, and accounts.</p>` : list.length
    ? `<div class="job-grid">${list
        .slice(0, 4)
        .map((job) =>
          jobCard(
            job,
            new Set(apps.filter((a) => isSeeker).map((a) => a.job_id)),
          ),
        )
        .join("")}</div>`
    : empty(
        "bi-briefcase",
        "No jobs found",
        "New job postings will appear here.",
      );
  let recentAdmin = "";
  if (isAdmin) {
    const recentJobs = await request("/jobs/?limit=5&offset=0");
    const recentApps = await request("/application/?limit=5&offset=0");
    recentAdmin = `${panel("Recent jobs", recentJobs.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>Job</th><th>Location</th><th>Status</th><th>Posted</th></tr></thead><tbody>${recentJobs.map((job) => `<tr><td>${esc(job.title)}</td><td>${esc(job.location)}</td><td>${statusBadge(job.status)}</td><td>${date(job.created_at)}</td></tr>`).join("")}</tbody></table></div>` : empty("bi-briefcase", "No jobs", "Job posts will appear here."))}${panel("Recent applications", applicationTable(recentApps, true))}`;
  }
  main.innerHTML = `${heading(title, sub)}${stats(cards)}${user.role === role.USER ? `<div class="alert-inline"><strong>Looking to apply?</strong> Create a job seeker profile to unlock applications and tracking. <button class="btn btn-sm btn-primary ms-2" data-create-profile>Create profile</button></div>` : ""}${isAdmin ? "" : panel("Recently posted jobs", jobsContent, `<button class="btn btn-sm btn-outline-primary" data-go-jobs>Browse all</button>`)}${isSeeker ? panel("Recent application activity", applicationTable(apps.slice(0, 5), false)) : ""}${recentAdmin}`;
  $("[data-create-profile]")?.addEventListener("click", () => go("profile"));
  $("[data-go-jobs]")?.addEventListener("click", () => go("jobs"));
  bindJobActions();
}
function applicationTable(items, recruiter) {
  if (!items.length)
    return empty(
      "bi-file-earmark-text",
      "No applications yet",
      "Applications will appear here when available.",
    );
  return `<div class="table-wrap"><table class="table"><thead><tr><th>Application</th>${recruiter ? "<th>Applicant</th>" : ""}<th>Job</th><th>Applied</th><th>Status</th>${recruiter ? "<th>Update status</th>" : ""}</tr></thead><tbody>${items.map((app) => `<tr class="application-row" data-application-detail="${app.id}" tabindex="0" role="button" aria-label="View application ${app.id} details"><td>#${app.id}</td>${recruiter ? `<td>${esc(app.applicant_name || `Applicant #${app.job_seeker_id}`)}</td>` : ""}<td>${esc(app.job_title || `Job #${app.job_id}`)}</td><td>${date(app.applied_at)}</td><td>${statusBadge(app.status)}</td>${recruiter ? `<td><span data-status-cell>${statusSelect(app)}</span></td>` : ""}</tr>`).join("")}</tbody></table></div>`;
}
function detailField(label, value) {
  return `<div><span class="field-label">${esc(label)}</span><div class="field-value">${esc(value == null || value === "" ? "Not provided" : value)}</div></div>`;
}
async function showApplicationDetail(app) {
  let job = null;
  try { job = await request(`/jobs/${app.job_id}`); } catch (error) {
    if (user.role === role.SEEKER) throw error;
  }
  const applicant = `<div class="profile-grid">${detailField("Name", app.applicant_name)}${detailField("Email", app.applicant_email)}${detailField("Phone", app.phone)}${detailField("Date of birth", date(app.date_of_birth))}${detailField("Qualification", app.qualification)}${detailField("Specialization", app.specialization)}${detailField("Experience", app.experience_years == null ? null : `${app.experience_years} years`)}${detailField("Current company", app.current_company)}${detailField("Current designation", app.current_designation)}${detailField("Current salary", app.current_salary == null ? null : money(app.current_salary))}</div>`;
  const jobDetails = job ? `<div class="profile-grid">${detailField("Title", job.title)}${detailField("Location", job.location)}${detailField("Qualification", job.qualification)}${detailField("Employment type", pretty(job.employment_type))}${detailField("Salary", `${money(job.salary_min)}${job.salary_max == null ? "" : ` – ${money(job.salary_max)}`}`)}${detailField("Experience", `${job.experience_min}–${job.experience_max ?? "Any"} years`)}${detailField("Vacancies", job.vacancies)}${detailField("Job status", pretty(job.status))}</div><h3 class="fs-6 mt-3">Description</h3><p>${esc(job.description).replaceAll("\n", "<br>")}</p><h3 class="fs-6 mt-3">Requirements</h3><p>${esc(job.requirements).replaceAll("\n", "<br>")}</p>` : `<p class="text-secondary">Job details could not be loaded.</p>`;
  openModal(`<div class="d-flex justify-content-between gap-3"><div><h2>Application #${app.id}</h2><p class="text-secondary mb-0">${statusBadge(app.status)} · Applied ${date(app.applied_at)}</p></div><button class="icon-button" data-close aria-label="Close"><i class="bi bi-x-lg"></i></button></div>${user.role === role.SEEKER ? "" : `<h3 class="fs-6 mt-4">Applicant details</h3>${applicant}`}<h3 class="fs-6 mt-4">Job details</h3>${jobDetails}<div class="mt-3">${detailField("Resume", app.resume_filename)}</div><button class="btn btn-outline-primary mt-3" data-resume="${app.id}"><i class="bi bi-file-earmark-arrow-down me-1"></i>View resume</button>`);
  $(`[data-resume="${app.id}"]`)?.addEventListener("click", async (event) => {
    try {
      const response = await apiRequest(`/application/${app.id}/resume`);
      if (!response.ok) throw new Error("Could not open this resume.");
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      window.open(url, "_blank", "noopener");
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (error) { alert(message(error)); }
  });
}
function statusSelect(app) {
  const transitions = {
    APPLIED: ["UNDER_REVIEW"],
    UNDER_REVIEW: ["SHORTLISTED", "REJECTED"],
    SHORTLISTED: ["SELECTED", "REJECTED"],
    SELECTED: [],
    REJECTED: [],
  };
  const allowed = transitions[app.status] || [];
  return allowed.length
    ? `<select class="form-select form-select-sm" data-status="${app.id}" aria-label="Update application ${app.id}"><option value="">Change…</option>${allowed.map((value) => `<option value="${value}">${pretty(value)}</option>`).join("")}</select>`
    : "—";
}
function bindStatusActions() {
  main.querySelectorAll("[data-application-detail]").forEach((row) => {
    const open = () => {
      const app = applications.find((item) => String(item.id) === row.dataset.applicationDetail);
      if (app) showApplicationDetail(app).catch((error) => setError(error));
    };
    row.addEventListener("click", (event) => {
      if (event.target.closest("select, option, button, a")) return;
      open();
    });
    row.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") { event.preventDefault(); open(); }
    });
  });
  main.querySelectorAll("[data-status]").forEach((select) =>
    select.addEventListener("change", async () => {
      if (!select.value) return;
      try {
        const query = params({ status: select.value });
        await request(`/application/${select.dataset.status}/status?${query}`, {
          method: "PATCH",
        });
        location.reload();
      } catch (error) {
        alert(message(error));
        select.value = "";
      }
    }),
  );
}

async function browseJobs() {
  const isManager = user.role === role.RECRUITER || user.role === role.ADMIN;
  const readFilters = () => ({
    title: $("#jobSearch")?.value.trim() || "",
    requirements: $("#requirementsFilter")?.value.trim() || "",
    qualification: $("#qualificationFilter")?.value.trim() || "",
    experience_min: $("#experienceMinFilter")?.value || "",
    experience_max: $("#experienceMaxFilter")?.value || "",
    salary_min: $("#salaryMinFilter")?.value || "",
    salary_max: $("#salaryMaxFilter")?.value || "",
    location: $("#locationFilter")?.value.trim() || "",
    employment_type: $("#typeFilter")?.value || "",
    created_at: $("#createdAtFilter")?.value || "",
  });
  const filters = readFilters();
  let [list, apps] = await Promise.all([
    loadJobs(filters),
    user.role === role.SEEKER ? loadApplications() : Promise.resolve([]),
  ]);
  const appliedIds = new Set(apps.map((app) => app.job_id));
  const field = (id, label, value, type = "text", step = "1") =>
    `<div class="filter-field"><label for="${id}">${label}</label><input class="form-control" id="${id}" type="${type}" value="${esc(value)}" ${type === "number" ? `min="0" step="${step}"` : ""}></div>`;
  main.innerHTML = `${heading(user.role === role.RECRUITER ? "Job postings" : user.role === role.ADMIN ? "Job management" : "Browse jobs", "Search current job postings and review the details.", isManager ? `<button class="btn btn-primary" id="createJob"><i class="bi bi-plus-lg me-1"></i>Create job</button>` : "")}<section class="panel"><form class="job-filters" id="searchForm"><div class="filter-primary"><div class="search-wrap"><i class="bi bi-search"></i><input class="form-control" id="jobSearch" placeholder="Search job titles" value="${esc(filters.title)}"></div>${field("locationFilter", "Location", filters.location)}<div class="filter-field"><label for="typeFilter">Employment type</label><select class="form-select" id="typeFilter"><option value="">Any type</option>${["full_time", "part_time", "contract", "internship"].map((value) => `<option value="${value}" ${filters.employment_type === value ? "selected" : ""}>${pretty(value)}</option>`).join("")}</select></div></div><details class="filter-more" ${Object.values(filters).some(Boolean) ? "open" : ""}><summary><i class="bi bi-sliders me-1"></i>More filters</summary><div class="filter-grid">${field("requirementsFilter", "Requirements keyword", filters.requirements)}${field("qualificationFilter", "Qualification", filters.qualification)}${field("experienceMinFilter", "Minimum experience (years)", filters.experience_min, "number", "0.1")}${field("experienceMaxFilter", "Maximum experience (years)", filters.experience_max, "number", "0.1")}${field("salaryMinFilter", "Minimum salary", filters.salary_min, "number")}${field("salaryMaxFilter", "Maximum salary", filters.salary_max, "number")}${field("createdAtFilter", "Posted on or after", filters.created_at, "date")}</div></details><div class="filter-actions"><button class="btn btn-primary"><i class="bi bi-search me-1"></i>Apply filters</button><button class="btn btn-outline-secondary" type="button" id="clearJobFilters">Clear all</button></div></form>${list.length ? `<div class="job-grid">${list.map((job) => jobCard(job, appliedIds)).join("")}</div>` : empty("bi-search", "No matching jobs", "Try changing your search or filters.")}<div class="pagination-row"><span>Page ${jobPage + 1} · ${list.length} results</span><div class="d-flex gap-2"><button class="btn btn-sm btn-outline-secondary" id="previousPage" ${jobPage === 0 ? "disabled" : ""}>Previous</button><button class="btn btn-sm btn-outline-secondary" id="nextPage" ${list.length < PAGE_SIZE ? "disabled" : ""}>Next</button></div></div></section>`;
  $("#searchForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    jobPage = 0;
    await browseJobs();
  });
  $("#clearJobFilters").addEventListener("click", async () => {
    jobPage = 0;
    main.querySelectorAll("#searchForm input").forEach((input) => {
      input.value = "";
    });
    $("#typeFilter").value = "";
    await browseJobs();
  });
  $("#previousPage").addEventListener("click", async () => {
    jobPage--;
    await browseJobs();
  });
  $("#nextPage").addEventListener("click", async () => {
    jobPage++;
    await browseJobs();
  });
  $("#createJob")?.addEventListener("click", () => showJobForm());
  bindJobActions();
}
async function applicationsPage() {
  const recruiter = user.role === role.RECRUITER;
  const manager = recruiter || user.role === role.ADMIN;
  applications = manager ? await loadOwnJobsApplications() : await loadApplications();
  const queryState = new URLSearchParams(location.search);
  const filterForm = manager ? `<form id="applicationFilters" class="job-filters mb-3"><div class="filter-primary"><input class="form-control" id="applicationSearch" placeholder="Applicant or job" value="${esc(queryState.get("search") || "")}"><input class="form-control" id="applicationJobFilter" type="number" min="1" placeholder="Job ID" value="${esc(queryState.get("job_id") || "")}"><select class="form-select" id="applicationStatusFilter"><option value="">All statuses</option>${["APPLIED", "UNDER_REVIEW", "SHORTLISTED", "REJECTED", "SELECTED"].map((value) => `<option value="${value}" ${queryState.get("status") === value ? "selected" : ""}>${pretty(value)}</option>`).join("")}</select><input class="form-control" id="applicationFromFilter" type="date" aria-label="Applied from" value="${esc(queryState.get("applied_from") || "")}"><input class="form-control" id="applicationToFilter" type="date" aria-label="Applied to" value="${esc(queryState.get("applied_to") || "")}"></div><div class="filter-actions"><button class="btn btn-primary">Filter applications</button><button class="btn btn-outline-secondary" type="button" id="clearApplicationFilters">Clear</button></div></form>` : "";
  const pager = manager ? `<div class="pagination-row"><span>Page ${applicationPage + 1} · ${applications.length} records</span><div class="d-flex gap-2"><button class="btn btn-sm btn-outline-secondary" id="prevApplications" ${applicationPage === 0 ? "disabled" : ""}>Previous</button><button class="btn btn-sm btn-outline-secondary" id="nextApplications" ${applications.length < PAGE_SIZE ? "disabled" : ""}>Next</button></div></div>` : "";
  main.innerHTML = `${heading(recruiter ? "Applications" : user.role === role.ADMIN ? "Application management" : "My applications", manager ? "Search, filter, review, and update application records across the platform." : "Review submitted applications and their current status.")}${panel("Application records", `${filterForm}${applicationTable(applications, manager)}${pager}`)}`;
  $("#applicationFilters")?.addEventListener("submit", async (event) => {
    event.preventDefault();
    applicationPage = 0;
    const searchParams = params({ view: "applications", search: $("#applicationSearch").value.trim(), job_id: $("#applicationJobFilter").value, status: $("#applicationStatusFilter").value, applied_from: $("#applicationFromFilter").value, applied_to: $("#applicationToFilter").value });
    const nextUrl = new URL(location.href);
    nextUrl.search = searchParams.toString();
    location.assign(nextUrl);
    await applicationsPage();
  });
  $("#clearApplicationFilters")?.addEventListener("click", async () => {
    applicationPage = 0;
    const nextUrl = new URL(location.href);
    nextUrl.search = "";
    location.assign(nextUrl);
    await applicationsPage();
  });
  $("#prevApplications")?.addEventListener("click", async () => { applicationPage--; await applicationsPage(); });
  $("#nextApplications")?.addEventListener("click", async () => { applicationPage++; await applicationsPage(); });
  bindStatusActions();
}

async function usersPage() {
  const pageView = document.body.dataset.view;
  const defaultRole = pageView === "recruiters" ? "recruiter" : pageView === "job-seekers" ? "job_seeker" : "";
  const selectedRole = $("#userRoleFilter")?.value || defaultRole;
  const query = params({ search: $("#userSearch")?.value.trim() || "", role: selectedRole, limit: PAGE_SIZE, offset: userPage * PAGE_SIZE });
  const users = await request(`/admin/users?${query}`);
  const headingText = pageView === "recruiters" ? "Recruiters" : pageView === "job-seekers" ? "Job seekers" : "User management";
  main.innerHTML = `${heading(headingText, "Create accounts, update roles, deactivate accounts, and remove accounts without linked recruitment data.", `<button class="btn btn-primary" id="createAdminUser"><i class="bi bi-person-plus me-1"></i>Add user</button>`)}<section class="panel"><form id="userFilters" class="job-filters mb-3"><div class="filter-primary"><input class="form-control" id="userSearch" placeholder="Search name or email" value="${esc($("#userSearch")?.value || "")}"><select class="form-select" id="userRoleFilter"><option value="">All roles</option>${["user", "job_seeker", "recruiter", "admin"].map((value) => `<option value="${value}" ${selectedRole === value ? "selected" : ""}>${pretty(value)}</option>`).join("")}</select><button class="btn btn-primary">Search</button></div></form>${users.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Account</th><th>Created</th><th>Actions</th></tr></thead><tbody>${users.map((person) => `<tr><td>${esc(person.username)}</td><td>${esc(person.email)}</td><td><select class="form-select form-select-sm" data-user-role="${person.id}">${["user", "job_seeker", "recruiter", "admin"].map((value) => `<option value="${value}" ${person.role === value ? "selected" : ""}>${pretty(value)}</option>`).join("")}</select></td><td><button class="btn btn-sm ${person.is_active ? "btn-outline-warning" : "btn-outline-success"}" data-user-active="${person.id}" data-active="${person.is_active}">${person.is_active ? "Deactivate" : "Reactivate"}</button></td><td>${date(person.created_at)}</td><td><button class="btn btn-sm btn-outline-danger" data-user-delete="${person.id}" ${person.id === user.id ? "disabled" : ""}>Delete</button></td></tr>`).join("")}</tbody></table></div>` : empty("bi-people", "No users found", "Try a different search or role filter.")}<div class="pagination-row"><span>Page ${userPage + 1} · ${users.length} records</span><div class="d-flex gap-2"><button class="btn btn-sm btn-outline-secondary" id="prevUsers" ${userPage === 0 ? "disabled" : ""}>Previous</button><button class="btn btn-sm btn-outline-secondary" id="nextUsers" ${users.length < PAGE_SIZE ? "disabled" : ""}>Next</button></div></div></section>`;
  $("#userFilters").addEventListener("submit", async (event) => { event.preventDefault(); userPage = 0; await usersPage(); });
  $("#createAdminUser").addEventListener("click", showUserForm);
  $("#prevUsers").addEventListener("click", async () => { userPage--; await usersPage(); });
  $("#nextUsers").addEventListener("click", async () => { userPage++; await usersPage(); });
  main.querySelectorAll("[data-user-role]").forEach((select) => select.addEventListener("change", async () => {
    try { await request(`/admin/users/${select.dataset.userRole}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ role: select.value }) }); await usersPage(); }
    catch (error) { alert(message(error)); await usersPage(); }
  }));
  main.querySelectorAll("[data-user-active]").forEach((button) => button.addEventListener("click", async () => {
    const active = button.dataset.active === "true";
    if (active && !confirm("Deactivate this account? The user will lose access immediately.")) return;
    try { await request(`/admin/users/${button.dataset.userActive}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ is_active: !active }) }); await usersPage(); }
    catch (error) { alert(message(error)); }
  }));
  main.querySelectorAll("[data-user-delete]").forEach((button) => button.addEventListener("click", async () => {
    if (!confirm("Delete this account? This cannot be undone.")) return;
    try { await request(`/admin/users/${button.dataset.userDelete}`, { method: "DELETE" }); await usersPage(); }
    catch (error) { alert(message(error)); }
  }));
}

let userPage = 0;
function showUserForm() {
  openModal(`<button class="icon-button float-end" data-close><i class="bi bi-x-lg"></i></button><h2>Create account</h2><form id="adminUserForm"><div class="form-grid"><div class="form-group"><label>Username</label><input class="form-control" name="username" minlength="3" maxlength="50" required></div><div class="form-group"><label>Email</label><input class="form-control" name="email" type="email" required></div><div class="form-group"><label>Temporary password</label><input class="form-control" name="password" type="password" minlength="8" maxlength="50" required></div><div class="form-group"><label>Role</label><select class="form-select" name="role">${["user", "job_seeker", "recruiter", "admin"].map((value) => `<option value="${value}">${pretty(value)}</option>`).join("")}</select></div></div><button class="btn btn-primary mt-3">Create account</button></form>`);
  $("#adminUserForm").addEventListener("submit", async (event) => { event.preventDefault(); const payload = Object.fromEntries(new FormData(event.currentTarget).entries()); try { await request("/admin/users", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) }); bootstrap.Modal.getInstance(document.querySelector(".detail-modal"))?.hide(); await usersPage(); } catch (error) { const alert = document.createElement("div"); alert.className = "alert alert-danger mt-3"; alert.textContent = message(error); event.currentTarget.prepend(alert); } });
}

async function auditPage() {
  const logs = await request("/admin/audit-logs?limit=50&offset=0");
  main.innerHTML = `${heading("Audit history", "Review administrative actions across user accounts, jobs, and applications.")}${panel("Recent admin actions", logs.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>When</th><th>Admin</th><th>Action</th><th>Record</th><th>Details</th></tr></thead><tbody>${logs.map((entry) => `<tr><td>${new Date(entry.created_at).toLocaleString()}</td><td>#${entry.admin_id ?? "Removed"}</td><td>${esc(entry.action)}</td><td>${esc(entry.entity_type)} #${entry.entity_id}</td><td><code>${esc(JSON.stringify(entry.details))}</code></td></tr>`).join("")}</tbody></table></div>` : empty("bi-clock-history", "No admin actions yet", "Changes made by admins will be recorded here."))}`;
}

async function profilePage() {
  if (user.role === role.USER) {
    main.innerHTML = `${heading("Become a job seeker", "Create your profile to apply for jobs and track applications.")}${panel(
      "Create job seeker profile",
      `<form id="profileForm"><div class="form-grid">${[
        ["full_name", "Full name", "text"],
        ["phone", "Phone (10 digits)", "tel"],
        ["date_of_birth", "Date of birth", "date"],
        ["qualification", "Qualification", "text"],
        ["specialization", "Specialization", "text"],
        ["experience_years", "Experience (years)", "number"],
        ["current_company", "Current company", "text"],
        ["current_designation", "Current designation", "text"],
        ["current_salary", "Current salary", "number"],
      ]
        .map(
          ([name, label, type]) =>
            `<div class="form-group"><label for="profile-${name}">${label}</label><input class="form-control" id="profile-${name}" name="${name}" type="${type}" ${["full_name", "phone", "date_of_birth", "qualification", "experience_years", "current_salary"].includes(name) ? "required" : ""} ${name === "phone" ? "pattern=\\d{10} maxlength=10" : ""} ${name.includes("experience") ? "min=0 step=0.1" : name.includes("salary") ? "min=0 step=1" : ""}></div>`,
        )
        .join(
          "",
        )}</div><button class="btn btn-primary mt-3">Create profile</button></form>`,
    )}<p class="text-small mt-3 mb-0">On success, the backend changes your account role to job_seeker; sign in again if your token has not picked up the new role.</p>`;
    $("#profileForm").addEventListener("submit", async (event) => {
      event.preventDefault();
      const payload = Object.fromEntries(
        new FormData(event.currentTarget).entries(),
      );
      payload.experience_years = Number(payload.experience_years);
      payload.current_salary = Number(payload.current_salary);
      ["specialization", "current_company", "current_designation"].forEach(
        (key) => {
          if (!payload[key]) payload[key] = null;
        },
      );
      try {
        profile = await request("/job-seekers/create", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        user.role = role.SEEKER;
        setUser(user);
        await renderPage();
      } catch (error) {
        const alert = document.createElement("div");
        alert.className = "alert alert-danger mt-3";
        alert.textContent = message(error);
        event.currentTarget.prepend(alert);
      }
    });
    return;
  }
  if (user.role !== role.SEEKER) {
    main.innerHTML = `${heading("Profile", "Manage your account details.")}${panel("Account", `<div class="profile-grid"><div><span class="field-label">Username</span><div class="field-value">${esc(user.username)}</div></div><div><span class="field-label">Email</span><div class="field-value">${esc(user.email)}</div></div><div><span class="field-label">Role</span><div class="field-value">${pretty(user.role)}</div></div></div>`)}`;
    return;
  }
  profile = await request("/job-seekers/me");
  const editable = [
    ["full_name", "Full name", "text"],
    ["phone", "Phone", "tel"],
    ["date_of_birth", "Date of birth", "date"],
    ["qualification", "Qualification", "text"],
    ["specialization", "Specialization", "text"],
    ["experience_years", "Experience years", "number"],
    ["current_company", "Current company", "text"],
    ["current_designation", "Current designation", "text"],
    ["current_salary", "Current salary", "number"],
  ];
  main.innerHTML = `${heading("Your profile", "Keep the details recruiters see up to date.")}${panel("Job seeker profile", `<form id="profileUpdate"><div class="form-grid">${editable.map(([name, label, type]) => `<div class="form-group"><label for="edit-${name}">${label}</label><input class="form-control" id="edit-${name}" name="${name}" type="${type}" value="${esc(profile[name] ?? "")}" ${name === "phone" ? "pattern=\\d{10}" : ""} ${name === "experience_years" ? "min=0 step=0.1" : name === "current_salary" ? "min=0 step=1" : ""}></div>`).join("")}</div><button class="btn btn-primary mt-3">Save profile</button></form>`)}`;
  $("#profileUpdate").addEventListener("submit", async (event) => {
    event.preventDefault();
    const payload = Object.fromEntries(
      new FormData(event.currentTarget).entries(),
    );
    Object.keys(payload).forEach((key) => {
      if (payload[key] === "") delete payload[key];
    });
    ["experience_years", "current_salary"].forEach((key) => {
      if (payload[key] != null) payload[key] = Number(payload[key]);
    });
    try {
      profile = await request("/job-seekers/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      await profilePage();
    } catch (error) {
      alert(message(error));
    }
  });
}
async function recruiterApplicants() {
  applications = await loadOwnJobsApplications();
  let seekers = [];
  try {
    seekers = await request("/job-seekers/?limit=100&offset=0");
  } catch {
    /* Application rows remain useful without optional profile lookup. */
  }
  const seekerById = new Map(seekers.map((person) => [person.id, person]));
  const rows = applications.length
    ? `<div class="table-wrap"><table class="table"><thead><tr><th>Applicant</th><th>Job seeker ID</th><th>Job ID</th><th>Resume</th><th>Applied</th><th>Status</th><th>Next step</th></tr></thead><tbody>${applications
        .map((app) => {
          const person = seekerById.get(app.job_seeker_id);
          return `<tr><td>${person ? esc(person.full_name) : "Applicant"}</td><td>#${app.job_seeker_id}</td><td>#${app.job_id}</td><td>${esc(app.resume_filename)}</td><td>${date(app.applied_at)}</td><td>${statusBadge(app.status)}</td><td>${statusSelect(app)}</td></tr>`;
        })
        .join("")}</tbody></table></div>`
    : empty(
        "bi-people",
        "No applicants yet",
        "Applications for your job postings will appear here.",
      );
  main.innerHTML = `${heading("Applicants", "Review applications for your job postings and update their status.")}${panel("Applicant pipeline", rows)}`;
  bindStatusActions();
}
async function renderPage() {
  document.querySelector("#pageCrumb").textContent = pretty("applications");
  main.innerHTML = `<div class="loading-state"><span class="spinner-border spinner-border-sm me-2"></span>Loading your workspace...</div>`;
  try { await applicationsPage(); } catch (error) { setError(error); }
}

async function start() {
  const storedUser = sessionStorage.getItem("hiretrackUser");
  if (!user && storedUser) {
    try {
      user = JSON.parse(storedUser);
      setCurrentUser(user);
    } catch {
      clearAuthState();
    }
  }
  if (
    !getAccessToken() ||
    !user ||
    !menus[user.role] ||
    !allowedRoles.includes(user.role)
  ) {
    failRedirect();
    return;
  }
  setUser(user);
  await renderPage();
}
window.hiretrackComponentsReady.then(start);












