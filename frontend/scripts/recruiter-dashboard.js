import { apiRequest } from "./api.js";
import {
  getAccessToken,
  getCurrentUser,
  setCurrentUser,
  clearAuthState,
} from "./authStore.js";

const main = document.querySelector("#mainContent");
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
    ["profile", "Profile", "bi-person"],
  ],
  admin: [
    ["overview", "Overview", "bi-grid"],
    ["jobs", "Job management", "bi-briefcase"],
    ["applications", "Application management", "bi-file-earmark-text"],
  ],
};
const allowedRoles = ["recruiter"];
let user = getCurrentUser();
let profile = null;
let jobs = [];
let applications = [];
let jobPage = 0;
const PAGE_SIZE = 20;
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
const date = (value) => (value ? new Date(value).toLocaleDateString() : "—");
const money = (value) =>
  value == null
    ? "Not listed"
    : new Intl.NumberFormat(undefined, {
        style: "currency",
        currency: "USD",
        maximumFractionDigits: 0,
      }).format(value);
const params = (values) =>
  new URLSearchParams(
    Object.entries(values).filter(([, value]) => value !== "" && value != null),
  );

function failRedirect() {
  clearAuthState();
  location.replace("../index.html");
}
function go(view) {
  const destination =
    view === "overview"
      ? "../pages/recruiter-dashboard.html"
      : `../pages/recruiter-dashboard.html?view=${encodeURIComponent(view)}`;
  history.pushState({ view }, "", destination);
  renderRoute();
}
function message(error) {
  return error?.message || "Something went wrong. Please try again.";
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
        `<button class="side-link ${key === view ? "active" : ""}" data-view="${key}"><i class="bi ${icon}"></i><span>${label}</span></button>`,
    )
    .join("");
  nav.querySelectorAll("[data-view]").forEach((button) =>
    button.addEventListener("click", () => {
      go(button.dataset.view);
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
  $("#retryButton")?.addEventListener("click", renderRoute);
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
  applications = await request("/application/?limit=100&offset=0");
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
        await renderRoute();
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
  modal.className = "detail-modal";
  modal.innerHTML = `<section class="detail-box">${content}</section>`;
  document.body.append(modal);
  modal.addEventListener("click", (event) => {
    if (event.target === modal || event.target.closest("[data-close]"))
      modal.remove();
  });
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
      document.querySelector(".detail-modal")?.remove();
      await renderRoute();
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
  const input = ([name, label, type]) =>
    `<div class="form-group ${["description", "requirements"].includes(name) ? "full" : ""}"><label for="job-${name}">${label}</label>${type === "textarea" ? `<textarea class="form-control" id="job-${name}" name="${name}" ${name === "description" ? "minlength=10" : "minlength=5"} required>${esc(job?.[name] || "")}</textarea>` : type === "select" ? `<select class="form-select" id="job-${name}" name="${name}" required>${["full_time", "part_time", "contract", "internship"].map((value) => `<option value="${value}" ${job?.employment_type === value ? "selected" : ""}>${pretty(value)}</option>`).join("")}</select>` : `<input class="form-control" id="job-${name}" name="${name}" type="${type}" ${type === "number" ? `min="0" step="${name.startsWith("experience") ? "0.1" : name === "vacancies" ? "1" : "1"}"` : ""} ${["experience_max", "salary_min", "salary_max"].includes(name) ? "" : "required"} value="${esc(job?.[name] ?? (name === "experience_min" ? "0" : name === "vacancies" ? "1" : ""))}">`}</div>`;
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
      document.querySelector(".detail-modal")?.remove();
      await renderRoute();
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
  const jobsPromise = loadJobs();
  const userStatsPromise =
    user.role === role.USER
      ? request("/dashboard/user/stats")
      : Promise.resolve(null);
  const applicationsPromise = isSeeker
    ? loadApplications()
    : isRecruiter || isAdmin
      ? loadOwnJobsApplications()
      : Promise.resolve([]);
  const [list, apps, userStats] = await Promise.all([
    jobsPromise,
    applicationsPromise,
    userStatsPromise,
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
      ["Total jobs", list.length],
      ["Total applications", apps.length],
      ["Open jobs", list.filter((j) => j.status === "OPEN").length],
      [
        "Applications awaiting review",
        apps.filter(
          (a) => a.status === "APPLIED" || a.status === "UNDER_REVIEW",
        ).length,
      ],
    ];
  else
    cards = [
      ["Open jobs", userStats.job_count],
      ["Selected applications", userStats.selected_count],
      ["Recruiters", userStats.recruiter_count],
      ["Jobs created today", userStats.job_created_today_count],
    ];
  const jobsContent = list.length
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
  main.innerHTML = `${heading(title, sub)}${stats(cards)}${user.role === role.USER ? `<div class="alert-inline"><strong>Looking to apply?</strong> Create a job seeker profile to unlock applications and tracking. <button class="btn btn-sm btn-primary ms-2" data-create-profile>Create profile</button></div>` : ""}${panel("Recently posted jobs", jobsContent, `<button class="btn btn-sm btn-outline-primary" data-go-jobs>Browse all</button>`)}${isSeeker ? panel("Recent application activity", applicationTable(apps.slice(0, 5), false)) : ""}`;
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
  return `<div class="table-wrap"><table class="table"><thead><tr><th>Application</th>${recruiter ? "<th>Job seeker ID</th>" : "<th>Job ID</th>"}<th>Applied</th><th>Status</th>${recruiter ? "<th>Update status</th>" : ""}</tr></thead><tbody>${items.map((app) => `<tr><td>#${app.id}</td><td>${recruiter ? `#${app.job_seeker_id}` : `#${app.job_id}`}</td><td>${date(app.applied_at)}</td><td>${statusBadge(app.status)}</td>${recruiter ? `<td>${statusSelect(app)}</td>` : ""}</tr>`).join("")}</tbody></table></div>`;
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
    : "";
}
function bindStatusActions() {
  main.querySelectorAll("[data-status]").forEach((select) =>
    select.addEventListener("change", async () => {
      if (!select.value) return;
      try {
        const query = params({ status: select.value });
        await request(`/application/${select.dataset.status}/status?${query}`, {
          method: "PATCH",
        });
        await renderRoute();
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
    location:
      user.role === role.RECRUITER
        ? ""
        : $("#locationFilter")?.value.trim() || "",
    status: $("#jobStatusFilter")?.value || "",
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
  main.innerHTML = `${heading(user.role === role.RECRUITER ? "Job postings" : user.role === role.ADMIN ? "Job management" : "Browse jobs", "Search current job postings and review the details.", isManager ? `<button class="btn btn-primary" id="createJob"><i class="bi bi-plus-lg me-1"></i>Create job</button>` : "")}<section class="panel"><form class="job-filters" id="searchForm"><div class="filter-primary"><div class="search-wrap"><i class="bi bi-search"></i><input class="form-control" id="jobSearch" placeholder="Search job titles" value="${esc(filters.title)}"></div>${user.role === role.RECRUITER ? `<div class="filter-field"><label for="jobStatusFilter">Job status</label><select class="form-select" id="jobStatusFilter"><option value="">All jobs</option><option value="OPEN" ${filters.status === "OPEN" ? "selected" : ""}>Open</option><option value="CLOSED" ${filters.status === "CLOSED" ? "selected" : ""}>Closed</option></select></div><div class="filter-field"><label for="typeFilter">Employment type</label><select class="form-select" id="typeFilter"><option value="">Any type</option>${["full_time", "part_time", "contract", "internship"].map((value) => `<option value="${value}" ${filters.employment_type === value ? "selected" : ""}>${pretty(value)}</option>`).join("")}</select></div>` : `${field("locationFilter", "Location", filters.location)}<div class="filter-field"><label for="typeFilter">Employment type</label><select class="form-select" id="typeFilter"><option value="">Any type</option>${["full_time", "part_time", "contract", "internship"].map((value) => `<option value="${value}" ${filters.employment_type === value ? "selected" : ""}>${pretty(value)}</option>`).join("")}</select></div>`}</div>${user.role === role.RECRUITER ? "" : `<details class="filter-more" ${Object.values(filters).some(Boolean) ? "open" : ""}><summary><i class="bi bi-sliders me-1"></i>More filters</summary><div class="filter-grid">${field("requirementsFilter", "Requirements keyword", filters.requirements)}${field("qualificationFilter", "Qualification", filters.qualification)}${field("experienceMinFilter", "Minimum experience (years)", filters.experience_min, "number", "0.1")}${field("experienceMaxFilter", "Maximum experience (years)", filters.experience_max, "number", "0.1")}${field("salaryMinFilter", "Minimum salary", filters.salary_min, "number")}${field("salaryMaxFilter", "Maximum salary", filters.salary_max, "number")}${field("createdAtFilter", "Posted on or after", filters.created_at, "date")}</div></details>`}<div class="filter-actions"><button class="btn btn-primary"><i class="bi bi-search me-1"></i>Apply filters</button><button class="btn btn-outline-secondary" type="button" id="clearJobFilters">Clear all</button></div></form>${list.length ? `<div class="job-grid">${list.map((job) => jobCard(job, appliedIds)).join("")}</div>` : empty("bi-search", "No matching jobs", "Try changing your search or filters.")}<div class="pagination-row"><span>Page ${jobPage + 1} · ${list.length} results</span><div class="d-flex gap-2"><button class="btn btn-sm btn-outline-secondary" id="previousPage" ${jobPage === 0 ? "disabled" : ""}>Previous</button><button class="btn btn-sm btn-outline-secondary" id="nextPage" ${list.length < PAGE_SIZE ? "disabled" : ""}>Next</button></div></div></section>`;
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
  applications =
    recruiter || user.role === role.ADMIN
      ? await loadOwnJobsApplications()
      : await loadApplications();
  main.innerHTML = `${heading(recruiter ? "Applications" : "My applications", recruiter ? "Applications for jobs you are authorized to manage." : "Review submitted applications and their current status.")}${panel("Application records", applicationTable(applications, recruiter))}`;
  bindStatusActions();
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
        await renderRoute();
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
  const page = Number(
    new URLSearchParams(location.search).get("applicantPage") || 0,
  );
  const filters = new URLSearchParams({
    limit: String(PAGE_SIZE),
    offset: String(page * PAGE_SIZE),
  });
  [
    "search",
    "status",
    "qualification",
    "experience_min",
    "experience_max",
    "applied_from",
    "applied_to",
  ].forEach((k) => {
    const el = $("#app-" + k);
    if (el?.value) filters.set(k, el.value);
  });
  applications = await request(`/application/?${filters}`);
  const rows = applications.length
    ? `<div class="table-wrap"><table class="table"><thead><tr><th>Applicant</th><th>Job</th><th>Qualification / experience</th><th>Applied</th><th>Status</th><th>Resume</th><th>Actions</th></tr></thead><tbody>${applications.map((app) => `<tr><td><strong>${esc(app.applicant_name)}</strong><div>${esc(app.applicant_email || "—")}</div></td><td>${esc(app.job_title)}</td><td>${esc(app.qualification || "—")} · ${app.experience_years == null ? "—" : esc(app.experience_years + " yrs")}</td><td>${date(app.applied_at)}</td><td>${statusBadge(app.status)}<div class="mt-2">${statusSelect(app)}</div></td><td><a class="btn btn-sm btn-outline-primary" href="#" data-resume="${app.id}">${esc((app.resume_filename || "").replaceAll("_", " "))}</a></td><td><button class="btn btn-sm btn-outline-secondary" data-app-detail="${app.id}">Details</button></td></tr>`).join("")}</tbody></table></div>`
    : empty(
        "bi-people",
        "No applicants found",
        "Try adjusting your search or filters.",
      );
  main.innerHTML = `${heading("Applicants", "Review applications for your job postings and update their status.")}<section class="panel"><form id="appFilters" class="filter-grid"><input class="form-control" id="app-search" placeholder="Name, email or job"><select class="form-select" id="app-status"><option value="">Any status</option>${["APPLIED", "UNDER_REVIEW", "SHORTLISTED", "SELECTED", "REJECTED"].map((s) => `<option>${s}</option>`).join("")}</select><input class="form-control" id="app-qualification" placeholder="Qualification"><input class="form-control" id="app-experience_min" type="number" min="0" placeholder="Min years"><input class="form-control" id="app-experience_max" type="number" min="0" placeholder="Max years"><input class="form-control" id="app-applied_from" type="date"><input class="form-control" id="app-applied_to" type="date"><button class="btn btn-primary">Search</button></form>${rows}<div class="pagination-row"><span>${applications.length} results · page ${page + 1}</span><div><button class="btn btn-sm btn-outline-secondary" id="appPrev" ${page === 0 ? "disabled" : ""}>Previous</button> <button class="btn btn-sm btn-outline-secondary" id="appNext" ${applications.length < PAGE_SIZE ? "disabled" : ""}>Next</button></div></div></section>`;
  main.querySelectorAll("[data-resume]").forEach((a) =>
    a.addEventListener("click", async (e) => {
      e.preventDefault();
      try {
        const response = await apiRequest(
          `/application/${a.dataset.resume}/resume`,
        );
        if (!response.ok) throw new Error("Resume access failed");
        const blob = await response.blob();
        const url = URL.createObjectURL(blob);
        window.open(url, "_blank");
      } catch (err) {
        Swal.fire({ icon: "error", text: message(err) });
      }
    }),
  );
  main.querySelector("#appFilters").addEventListener("submit", (e) => {
    e.preventDefault();
    history.replaceState({}, "", "?view=applicants&applicantPage=0");
    recruiterApplicants().catch(setError);
  });
  $("#appPrev").onclick = () => {
    if (page > 0) {
      history.replaceState(
        {},
        "",
        `?view=applicants&applicantPage=${page - 1}`,
      );
      recruiterApplicants();
    }
  };
  $("#appNext").onclick = () => {
    history.replaceState({}, "", `?view=applicants&applicantPage=${page + 1}`);
    recruiterApplicants();
  };
  main.querySelectorAll("[data-app-detail]").forEach(
    (b) =>
      (b.onclick = async () => {
        const a = applications.find(
          (x) => x.id === Number(b.dataset.appDetail),
        );
        await Swal.fire({
          title: esc(a.applicant_name),
          html: `<p>${esc(a.applicant_email || "—")} · ${esc(a.phone || "—")}</p><p>${esc(a.qualification || "—")} · ${esc(a.specialization || "—")}</p><p>${esc(a.experience_years ?? "—")} yrs · ${esc(a.current_company || "—")} · ${esc(a.current_designation || "—")}</p><p>${esc(a.job_title)} · ${date(a.applied_at)}</p><a href="#" data-modal-resume="${a.id}">Preview / download resume</a>`,
        });
      }),
  );
  bindStatusActions();
}
async function renderRoute() {
  const view = new URLSearchParams(location.search).get("view") || "overview";
  const allowed = (menus[user.role] || menus.user).map(([key]) => key);
  if (!allowed.includes(view)) {
    go("overview");
    return;
  }
  configureNav(view);
  $("#pageCrumb").textContent = pretty(view);
  main.innerHTML = `<div class="loading-state"><span class="spinner-border spinner-border-sm me-2"></span>Loading your workspace…</div>`;
  try {
    if (view === "overview") await overview();
    else if (view === "jobs") await browseJobs();
    else if (view === "applications" && user.role === role.SEEKER)
      await applicationsPage();
    else if (view === "applicants" && user.role === role.RECRUITER)
      await recruiterApplicants();
    else if (view === "applications" && user.role === role.ADMIN)
      await applicationsPage();
    else await profilePage();
  } catch (error) {
    setError(error);
  }
  main.focus({ preventScroll: true });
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
  await renderRoute();
}
window.addEventListener("popstate", renderRoute);
$("#menuToggle").addEventListener("click", () => {
  $("#sidebar").classList.add("open");
  $("#sidebarScrim").classList.add("open");
});
$("#sidebarScrim").addEventListener("click", () => {
  $("#sidebar").classList.remove("open");
  $("#sidebarScrim").classList.remove("open");
});
$("#logoutButton").addEventListener("click", async () => {
  const result = await Swal.fire({
    title: "Sign out?",
    text: "Are you sure you want to sign out of your account?",
    icon: "question",
    showCancelButton: true,
    confirmButtonText: "Sign out",
    cancelButtonText: "Stay signed in",
    confirmButtonColor: "#dc3545",
    reverseButtons: true,
  });

  if (!result.isConfirmed) return;

  clearAuthState();
  location.replace("../index.html");
});
start();
