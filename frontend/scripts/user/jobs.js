import { request } from "../core/api.js";
import { requireRole } from "../core/guards.js";
import { setCurrentUser } from "../core/authStore.js";

const pageSize = 20;
let currentPage = 0;
let currentFilters = {};

function showUser(user) {
  const name = user.username || "Account";
  document.querySelector("#sideName").textContent = name;
  document.querySelector("#topName").textContent = name;
  document.querySelector("#sideRole").textContent = "User";
  document.querySelector("#sideAvatar").textContent = name
    .slice(0, 1)
    .toUpperCase();
  document.querySelector("#topAvatar").textContent = name
    .slice(0, 1)
    .toUpperCase();
}

function readFilters() {
  const values = new FormData(document.querySelector("#jobFilters"));
  const filters = {};
  values.forEach((value, name) => {
    if (value !== "") filters[name] = value;
  });
  return filters;
}

function formatLabel(value) {
  return String(value || "Not listed")
    .toLowerCase()
    .replaceAll("_", " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function formatDate(value) {
  if (!value) return "Date not available";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Date not available"
    : date.toLocaleDateString();
}

const moneyFormat = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

function formatSalary(job) {
  if (job.salary_min == null && job.salary_max == null)
    return "Salary not listed";
  if (job.salary_min == null)
    return `Up to ${moneyFormat.format(job.salary_max)}`;
  if (job.salary_max == null)
    return `From ${moneyFormat.format(job.salary_min)}`;
  return `${moneyFormat.format(job.salary_min)} – ${moneyFormat.format(job.salary_max)}`;
}

function addMeta(container, iconName, value) {
  const item = document.createElement("span");
  const icon = document.createElement("i");
  icon.className = `bi ${iconName}`;
  icon.setAttribute("aria-hidden", "true");
  item.append(icon, document.createTextNode(` ${value}`));
  container.appendChild(item);
}

function renderEmptyResults() {
  const empty = document.createElement("div");
  empty.className = "empty-state";
  const icon = document.createElement("i");
  icon.className = "bi bi-search";
  icon.setAttribute("aria-hidden", "true");
  const title = document.createElement("strong");
  title.textContent = "No matching jobs";
  const detail = document.createElement("span");
  detail.textContent = "Try changing your search or filters.";
  empty.append(icon, title, detail);
  const results = document.querySelector("#jobResults");
  results.classList.add("has-empty-state");
  results.replaceChildren(empty);
}

function renderJobs(jobs) {
  const results = document.querySelector("#jobResults");
  results.replaceChildren();
  if (jobs.length === 0) {
    renderEmptyResults();
    return;
  }
  results.classList.remove("has-empty-state");

  jobs.forEach((job) => {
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

    const status = document.createElement("span");
    status.className = "badge-status";
    const statusName = String(job.status || "Unknown");
    if (["open", "closed"].includes(statusName.toLowerCase())) {
      status.classList.add(`badge-${statusName.toLowerCase()}`);
    }
    status.textContent = formatLabel(statusName);
    top.append(iconBox, summary, status);

    const meta = document.createElement("div");
    meta.className = "job-meta";
    addMeta(meta, "bi-clock", formatLabel(job.employment_type));
    addMeta(meta, "bi-cash", formatSalary(job));
    addMeta(meta, "bi-calendar3", formatDate(job.created_at));

    const actions = document.createElement("div");
    actions.className = "job-actions";
    const details = document.createElement("button");
    details.type = "button";
    details.className = "btn btn-sm btn-outline-secondary";
    details.textContent = "View details";
    details.addEventListener("click", () => showJobDetails(job.id));
    actions.appendChild(details);

    card.append(top, meta, actions);
    results.appendChild(card);
  });
}

async function showJobDetails(jobId) {
  const modalElement = document.querySelector("#jobDetailsModal");
  const modal = bootstrap.Modal.getOrCreateInstance(modalElement);
  const error = document.querySelector("#jobDetailsError");
  error.hidden = true;
  document.querySelector("#jobDetailsTitle").textContent =
    "Loading job details…";
  document.querySelector("#jobDetailsSummary").textContent = "";
  document.querySelector("#jobDetailsStatus").textContent = "";
  document.querySelector("#jobDetailsType").textContent = "";
  document.querySelector("#jobDetailsSalary").textContent = "";
  document.querySelector("#jobDetailsExperience").textContent = "";
  document.querySelector("#jobDetailsDescription").textContent = "";
  document.querySelector("#jobDetailsRequirements").textContent = "";
  document.querySelector("#jobDetailsVacancies").textContent = "";
  document.querySelector("#jobDetailsPosted").textContent = "";
  modal.show();

  try {
    const job = await request(`/jobs/${jobId}`);
    document.querySelector("#jobDetailsTitle").textContent =
      job.title || "Untitled job";
    document.querySelector("#jobDetailsSummary").textContent =
      `${job.qualification || "Qualification not listed"} · ${job.location || "Location not listed"}`;
    document.querySelector("#jobDetailsStatus").textContent = formatLabel(
      job.status,
    );
    document.querySelector("#jobDetailsType").textContent = formatLabel(
      job.employment_type,
    );
    document.querySelector("#jobDetailsSalary").textContent = formatSalary(job);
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
    error.textContent =
      requestError.message || "Could not load job details. Please try again.";
    error.hidden = false;
    document.querySelector("#jobDetailsTitle").textContent =
      "Job details unavailable";
  }
}

function updatePagination(resultCount) {
  document.querySelector("#pageSummary").textContent =
    `Page ${currentPage + 1} · ${resultCount} results`;
  document.querySelector("#previousPage").disabled = currentPage === 0;
  document.querySelector("#nextPage").disabled = resultCount < pageSize;
}

async function loadJobs() {
  const error = document.querySelector("#jobsError");
  const retryButton = document.querySelector("#retryJobs");
  const results = document.querySelector("#jobResults");
  error.hidden = true;
  retryButton.disabled = true;
  document.querySelector("#jobRetryRow").hidden = true;
  results.setAttribute("aria-busy", "true");

  const query = new URLSearchParams({
    ...currentFilters,
    limit: String(pageSize),
    offset: String(currentPage * pageSize),
  });

  try {
    const jobs = await request(`/jobs/?${query}`);
    renderJobs(Array.isArray(jobs) ? jobs : []);
    updatePagination(Array.isArray(jobs) ? jobs.length : 0);
  } catch (requestError) {
    error.textContent =
      requestError.message || "Could not load jobs. Please try again.";
    error.hidden = false;
    document.querySelector("#jobRetryRow").hidden = false;
  } finally {
    retryButton.disabled = false;
    results.setAttribute("aria-busy", "false");
  }
}

async function startPage() {
  await window.hiretrackComponentsReady;
  const user = requireRole(["user"]);
  if (!user) return;

  const currentUser = await request("/auth/me");
  if (currentUser.role !== "user") {
    location.replace("../../index.html");
    return;
  }
  setCurrentUser(currentUser);
  showUser(currentUser);
  const filterForm = document.querySelector("#jobFilters");
  filterForm.addEventListener("submit", (event) => {
    event.preventDefault();
    currentFilters = readFilters();
    currentPage = 0;
    loadJobs();
  });
  filterForm.addEventListener("reset", () => {
    currentPage = 0;
    currentFilters = {};
    setTimeout(loadJobs, 0);
  });
  document.querySelector("#retryJobs").addEventListener("click", loadJobs);
  document.querySelector("#previousPage").addEventListener("click", () => {
    if (currentPage > 0) {
      currentPage -= 1;
      loadJobs();
    }
  });
  document.querySelector("#nextPage").addEventListener("click", () => {
    currentPage += 1;
    loadJobs();
  });

  await loadJobs();
}

startPage().catch((error) => {
  const message = document.querySelector("#jobsError");
  if (message) {
    message.textContent =
      error.message || "Could not load jobs. Please try again.";
    message.hidden = false;
  }
});
