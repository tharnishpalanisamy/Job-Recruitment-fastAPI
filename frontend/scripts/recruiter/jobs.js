import { request } from "../core/api.js";
import { requireRole } from "../core/guards.js";
import { setCurrentUser } from "../core/authStore.js";

const pageSize = 20;
let page = 0;
let filters = {};
const money = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

function showUser(user) {
  const name = user.username || user.email || "Account";
  document.querySelector("#sideName").textContent = name;
  document.querySelector("#topName").textContent = name;
  document.querySelector("#sideRole").textContent = "Recruiter";
  document.querySelector("#sideAvatar").textContent = name
    .slice(0, 1)
    .toUpperCase();
  document.querySelector("#topAvatar").textContent = name
    .slice(0, 1)
    .toUpperCase();
}

function label(value) {
  return String(value || "Not listed")
    .toLowerCase()
    .replaceAll("_", " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function date(value) {
  if (!value) return "Date not available";
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime())
    ? "Date not available"
    : parsed.toLocaleDateString();
}

function salary(job) {
  if (job.salary_min == null && job.salary_max == null)
    return "Salary not listed";
  if (job.salary_min == null) return `Up to ${money.format(job.salary_max)}`;
  if (job.salary_max == null) return `From ${money.format(job.salary_min)}`;
  return `${money.format(job.salary_min)} – ${money.format(job.salary_max)}`;
}

function addMeta(container, iconName, value) {
  const item = document.createElement("span");
  const icon = document.createElement("i");
  icon.className = `bi ${iconName}`;
  icon.setAttribute("aria-hidden", "true");
  item.append(icon, document.createTextNode(` ${value}`));
  container.appendChild(item);
}

function makeJobCard(job) {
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
  if (["open", "closed"].includes(String(job.status).toLowerCase()))
    status.classList.add(`badge-${String(job.status).toLowerCase()}`);
  status.textContent = label(job.status);
  top.append(iconBox, summary, status);
  const meta = document.createElement("div");
  meta.className = "job-meta";
  addMeta(meta, "bi-clock", label(job.employment_type));
  addMeta(meta, "bi-cash", salary(job));
  addMeta(meta, "bi-calendar3", date(job.created_at));
  const actions = document.createElement("div");
  actions.className = "job-actions";
  const details = document.createElement("button");
  details.type = "button";
  details.className = "btn btn-sm btn-outline-secondary";
  details.textContent = "View details";
  details.addEventListener("click", () => showJobDetails(job.id));
  const edit = document.createElement("button");
  edit.type = "button";
  edit.className = "btn btn-sm btn-outline-primary";
  edit.textContent = "Edit";
  edit.addEventListener("click", () => showJobForm(job));
  const remove = document.createElement("button");
  remove.type = "button";
  remove.className = "btn btn-sm btn-outline-danger";
  remove.textContent = "Delete";
  remove.addEventListener("click", () => deleteJob(job.id));
  actions.append(details, edit, remove);
  card.append(top, meta, actions);
  return card;
}

function renderJobs(jobs) {
  const list = document.querySelector("#jobResults");
  list.replaceChildren();
  if (!jobs.length) {
    list.classList.add("has-empty-state");
    const empty = document.createElement("div");
    empty.className = "empty-state";
    const icon = document.createElement("i");
    icon.className = "bi bi-briefcase";
    icon.setAttribute("aria-hidden", "true");
    const title = document.createElement("strong");
    title.textContent = "No matching jobs";
    const detail = document.createElement("span");
    detail.textContent = "Try changing your filters or create a job posting.";
    empty.append(icon, title, detail);
    list.appendChild(empty);
    return;
  }
  list.classList.remove("has-empty-state");
  jobs.forEach((job) => list.appendChild(makeJobCard(job)));
}

async function showJobDetails(jobId) {
  const modal = bootstrap.Modal.getOrCreateInstance(
    document.querySelector("#jobDetailsModal"),
  );
  const error = document.querySelector("#jobDetailsError");
  error.hidden = true;
  document.querySelector("#jobDetailsTitle").textContent =
    "Loading job details…";
  for (const name of [
    "Summary",
    "Status",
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
  modal.show();
  try {
    const job = await request(`/jobs/${jobId}`);
    document.querySelector("#jobDetailsTitle").textContent =
      job.title || "Untitled job";
    document.querySelector("#jobDetailsSummary").textContent =
      `${job.qualification || "Qualification not listed"} · ${job.location || "Location not listed"}`;
    document.querySelector("#jobDetailsStatus").textContent = label(job.status);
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
      `Posted ${date(job.created_at)}`;
  } catch (requestError) {
    error.textContent = requestError.message || "Could not load job details.";
    error.hidden = false;
    document.querySelector("#jobDetailsTitle").textContent =
      "Job details unavailable";
  }
}

async function showJobForm(job = null) {
  const form = document.querySelector("#jobForm");
  form.reset();
  form.dataset.jobId = "";
  document.querySelector("#jobFormTitle").textContent = job
    ? "Edit job posting"
    : "Create a job posting";
  document.querySelector("#jobSubmit").textContent = job
    ? "Save changes"
    : "Create posting";
  document.querySelector("#jobFormError").hidden = true;
  const modal = bootstrap.Modal.getOrCreateInstance(
    document.querySelector("#jobFormModal"),
  );
  modal.show();
  if (job) {
    try {
      job = await request(`/jobs/${job.id}`);
    } catch (error) {
      document.querySelector("#jobFormError").textContent =
        error.message || "Could not load this job.";
      document.querySelector("#jobFormError").hidden = false;
      return;
    }
    form.dataset.jobId = String(job.id);
  }
  for (const name of [
    "title",
    "qualification",
    "location",
    "description",
    "requirements",
    "experience_min",
    "experience_max",
    "salary_min",
    "salary_max",
    "employment_type",
    "vacancies",
  ]) {
    form.elements[name].value =
      job?.[name] ??
      (name === "experience_min" ? "0" : name === "vacancies" ? "1" : "");
  }
}

async function deleteJob(jobId) {
  const result = await Swal.fire({
    title: "Delete this job posting?",
    text: "Related applications will also be removed.",
    icon: "warning",
    showCancelButton: true,
    confirmButtonText: "Delete job",
    cancelButtonText: "Cancel",
    confirmButtonColor: "#dc3545",
    reverseButtons: true,
  });
  if (!result.isConfirmed) return;
  try {
    await request(`/jobs/${jobId}`, { method: "DELETE" });
    await Swal.fire({ title: "Job deleted", icon: "success", timer: 1600, showConfirmButton: false });
    await loadJobs();
  } catch (error) {
    await Swal.fire({ title: "Could not delete job", text: error.message || "Please try again.", icon: "error" });
  }
}

function showError(error) {
  const alert = document.querySelector("#jobsError");
  alert.textContent = error.message || "Could not load jobs. Please try again.";
  alert.hidden = false;
}

function readFilters() {
  const values = new FormData(document.querySelector("#jobFilters"));
  const result = {};
  values.forEach((value, name) => {
    if (value !== "") result[name] = value;
  });
  return result;
}

async function loadJobs() {
  const alert = document.querySelector("#jobsError");
  const retry = document.querySelector("#retryJobs");
  alert.hidden = true;
  retry.disabled = true;
  document.querySelector("#jobRetryRow").hidden = true;
  const query = new URLSearchParams({
    ...filters,
    limit: String(pageSize),
    offset: String(page * pageSize),
  });
  try {
    const jobs = await request(`/jobs/?${query}`);
    renderJobs(Array.isArray(jobs) ? jobs : []);
    document.querySelector("#pageSummary").textContent =
      `Page ${page + 1} · ${jobs.length} results`;
    document.querySelector("#previousPage").disabled = page === 0;
    document.querySelector("#nextPage").disabled = jobs.length < pageSize;
  } catch (error) {
    showError(error);
    document.querySelector("#jobRetryRow").hidden = false;
  } finally {
    retry.disabled = false;
  }
}

async function startPage() {
  await window.hiretrackComponentsReady;
  const storedUser = requireRole(["recruiter"]);
  if (!storedUser) return;
  const user = await request("/auth/me");
  if (user.role !== "recruiter") {
    location.replace("../../index.html");
    return;
  }
  setCurrentUser(user);
  showUser(user);

  const filterForm = document.querySelector("#jobFilters");
  filterForm.addEventListener("submit", (event) => {
    event.preventDefault();
    filters = readFilters();
    page = 0;
    loadJobs();
  });
  filterForm.addEventListener("reset", () => {
    filters = {};
    page = 0;
    setTimeout(loadJobs, 0);
  });
  document.querySelector("#retryJobs").addEventListener("click", loadJobs);
  document.querySelector("#previousPage").addEventListener("click", () => {
    if (page > 0) {
      page -= 1;
      loadJobs();
    }
  });
  document.querySelector("#nextPage").addEventListener("click", () => {
    page += 1;
    loadJobs();
  });
  document
    .querySelector("#createJob")
    .addEventListener("click", () => showJobForm());
  document
    .querySelector("#jobForm")
    .addEventListener("submit", async (event) => {
      event.preventDefault();
      const form = event.currentTarget;
      const payload = Object.fromEntries(new FormData(form).entries());
      [
        "experience_min",
        "experience_max",
        "salary_min",
        "salary_max",
        "vacancies",
      ].forEach((name) => {
        if (payload[name] !== "") payload[name] = Number(payload[name]);
        else delete payload[name];
      });
      const jobId = form.dataset.jobId;
      const button = document.querySelector("#jobSubmit");
      button.disabled = true;
      document.querySelector("#jobFormError").hidden = true;
      try {
        await request(jobId ? `/jobs/${jobId}` : "/jobs/create", {
          method: jobId ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        bootstrap.Modal.getInstance(
          document.querySelector("#jobFormModal"),
        ).hide();
        await loadJobs();
      } catch (error) {
        document.querySelector("#jobFormError").textContent =
          error.message || "Could not save this job.";
        document.querySelector("#jobFormError").hidden = false;
      } finally {
        button.disabled = false;
      }
    });
  await loadJobs();
}

startPage().catch(showError);
