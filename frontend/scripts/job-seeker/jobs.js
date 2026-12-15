import { request } from "../core/api.js";
import { requireRole } from "../core/guards.js";
import { setCurrentUser } from "../core/authStore.js";

const pageSize = 20;
let currentPage = 0;
let currentFilters = {};
let appliedJobIds = new Set();
let hasNextPage = false;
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

function formatSalary(job) {
  if (job.salary_min == null && job.salary_max == null)
    return "Salary not listed";
  if (job.salary_min == null) return `Up to ${currency.format(job.salary_max)}`;
  if (job.salary_max == null) return `From ${currency.format(job.salary_min)}`;
  return `${currency.format(job.salary_min)} – ${currency.format(job.salary_max)}`;
}

function statusBadge(value) {
  const status = String(value || "Unknown");
  const element = document.createElement("span");
  element.className = "badge-status";
  if (["open", "closed"].includes(status.toLowerCase()))
    element.classList.add(`badge-${status.toLowerCase()}`);
  element.textContent = formatLabel(status);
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

function showApply(job) {
  const form = document.querySelector("#applyForm");
  form.reset();
  form.dataset.jobId = String(job.id);
  document.querySelector("#applyModalTitle").textContent =
    `Apply for ${job.title || "this job"}`;
  document.querySelector("#applyError").hidden = true;
  bootstrap.Modal.getOrCreateInstance(document.querySelector("#applyModal")).show();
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
    await loadJobs();
  } catch (error) {
    const message = error.message || "Could not submit this application.";
    bootstrap.Modal.getInstance(document.querySelector("#applyModal"))?.hide();
    await Swal.fire({
      icon: "warning",
      title: "Unable to apply",
      text: message,
      confirmButtonText: "OK",
    });
  } finally {
    button.disabled = false;
  }
}

function renderJobs(jobs) {
  const results = document.querySelector("#jobResults");
  if (!jobs.length) {
    results.classList.add("has-empty-state");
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
    results.replaceChildren(empty);
    return;
  }
  results.classList.remove("has-empty-state");
  results.replaceChildren(
    ...jobs.map((job) => {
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
      top.append(iconBox, summary, statusBadge(job.status));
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
      const apply = document.createElement("button");
      apply.type = "button";
      apply.className = "btn btn-sm btn-primary";
      const hasApplied = appliedJobIds.has(String(job.id));
      apply.textContent = hasApplied ? "Applied" : "Apply";
      apply.disabled = hasApplied || job.status !== "OPEN";
      apply.addEventListener("click", () => showApply(job));
      actions.appendChild(apply);
      card.append(top, meta, actions);
      return card;
    }),
  );
}

async function showJobDetails(jobId) {
  const modalElement = document.querySelector("#jobDetailsModal");
  const error = document.querySelector("#jobDetailsError");
  error.hidden = true;
  document.querySelector("#jobDetailsTitle").textContent =
    "Loading job details…";
  document.querySelector("#jobDetailsSummary").textContent = "";
  document.querySelector("#jobDetailsStatus").replaceChildren();
  for (const name of [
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
  bootstrap.Modal.getOrCreateInstance(modalElement).show();
  try {
    const job = await request(`/jobs/${jobId}`);
    document.querySelector("#jobDetailsTitle").textContent =
      job.title || "Untitled job";
    document.querySelector("#jobDetailsSummary").textContent =
      `${job.qualification || "Qualification not listed"} · ${job.location || "Location not listed"}`;
    document
      .querySelector("#jobDetailsStatus")
      .replaceChildren(statusBadge(job.status));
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

function readFilters() {
  const filters = {};
  new FormData(document.querySelector("#jobFilters")).forEach((value, name) => {
    if (value !== "") filters[name] = value;
  });
  return filters;
}

function updatePagination(count) {
  document.querySelector("#pageSummary").textContent =
    `Page ${currentPage + 1} · ${count} results`;
  document.querySelector("#previousPage").disabled = currentPage === 0;
  document.querySelector("#nextPage").disabled = !hasNextPage;
}

async function loadJobs() {
  const error = document.querySelector("#jobsError");
  const retry = document.querySelector("#retryJobs");
  const results = document.querySelector("#jobResults");
  error.hidden = true;
  retry.disabled = true;
  document.querySelector("#jobRetryRow").hidden = true;
  results.setAttribute("aria-busy", "true");
  const query = new URLSearchParams({
    ...currentFilters,
    limit: String(pageSize + 1),
    offset: String(currentPage * pageSize),
  });
  try {
    const jobs = await request(`/jobs/?${query}`);
    const list = Array.isArray(jobs) ? jobs : [];
    hasNextPage = list.length > pageSize;
    const pageJobs = list.slice(0, pageSize);
    renderJobs(pageJobs);
    updatePagination(pageJobs.length);
  } catch (requestError) {
    error.textContent =
      requestError.message || "Could not load jobs. Please try again.";
    error.hidden = false;
    document.querySelector("#jobRetryRow").hidden = false;
  } finally {
    retry.disabled = false;
    results.setAttribute("aria-busy", "false");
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
  document.querySelector("#applyForm").addEventListener("submit", applyToJob);
  const form = document.querySelector("#jobFilters");
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    currentFilters = readFilters();
    currentPage = 0;
    loadJobs();
  });
  form.addEventListener("reset", () => {
    currentFilters = {};
    currentPage = 0;
    setTimeout(loadJobs, 0);
  });
  document.querySelector("#retryJobs").addEventListener("click", loadJobs);
  try {
    const applications = await request("/application/me");
    appliedJobIds = new Set(
      (Array.isArray(applications) ? applications : []).map((application) =>
        String(application.job_id),
      ),
    );
  } catch {
    // Applying remains available if the application history request fails.
  }
  document.querySelector("#previousPage").addEventListener("click", () => {
    if (currentPage > 0) {
      currentPage -= 1;
      loadJobs();
    }
  });
  document.querySelector("#nextPage").addEventListener("click", () => {
    if (hasNextPage) {
      currentPage += 1;
      loadJobs();
    }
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
