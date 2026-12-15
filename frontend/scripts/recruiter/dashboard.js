import { request } from "../core/api.js";
import { requireRole } from "../core/guards.js";
import { setCurrentUser } from "../core/authStore.js";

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
  document.querySelector("#welcomeMessage").textContent =
    `Welcome back, ${name}. Here's your hiring activity.`;
}

function showError(error) {
  document.querySelector("#dashboardErrorText").textContent =
    error.message || "Could not load the recruiter dashboard.";
  document.querySelector("#dashboardError").hidden = false;
  document.querySelector("#dashboardContent").hidden = true;
}

function formatDate(value) {
  if (!value) return "Date not available";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Date not available"
    : date.toLocaleDateString();
}

function formatLabel(value) {
  return String(value || "Not listed")
    .toLowerCase()
    .replaceAll("_", " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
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
  const statusValue = String(job.status || "Unknown");
  if (["open", "closed"].includes(statusValue.toLowerCase()))
    status.classList.add(`badge-${statusValue.toLowerCase()}`);
  status.textContent = formatLabel(statusValue);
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
  const list = document.querySelector("#recentJobs");
  list.replaceChildren();
  if (!jobs.length) {
    list.classList.add("has-empty-state");
    const empty = document.createElement("div");
    empty.className = "empty-state";
    empty.textContent =
      "No job postings yet. Create your first job from My jobs.";
    list.appendChild(empty);
    return;
  }
  list.classList.remove("has-empty-state");
  jobs.slice(0, 4).forEach((job) => list.appendChild(makeJobCard(job)));
}

function setStats(applications) {
  document.querySelector("#applicationsReceived").textContent =
    applications.length;
  document.querySelector("#awaitingReview").textContent = applications.filter(
    (app) => ["APPLIED", "UNDER_REVIEW"].includes(app.status),
  ).length;
  document.querySelector("#shortlistedApplications").textContent =
    applications.filter((app) => app.status === "SHORTLISTED").length;
  document.querySelector("#selectedApplications").textContent =
    applications.filter((app) => app.status === "SELECTED").length;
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
  } catch (error) {
    document.querySelector("#jobDetailsError").textContent =
      error.message || "Could not load job details.";
    document.querySelector("#jobDetailsError").hidden = false;
    document.querySelector("#jobDetailsTitle").textContent =
      "Job details unavailable";
  }
}

async function showJobForm(job) {
  const modalElement = document.querySelector("#jobFormModal");
  const modal = bootstrap.Modal.getOrCreateInstance(modalElement);
  modal.show();
  const form = document.querySelector("#jobForm");
  form.reset();
  form.dataset.jobId = "";
  document.querySelector("#jobFormTitle").textContent = "Edit job posting";
  document.querySelector("#jobSubmit").textContent = "Save changes";
  document.querySelector("#jobFormError").hidden = true;
  try {
    job = await request(`/jobs/${job.id}`);
  } catch (error) {
    document.querySelector("#jobFormError").textContent =
      error.message || "Could not load this job.";
    document.querySelector("#jobFormError").hidden = false;
    return;
  }
  form.dataset.jobId = job.id;
  [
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
  ].forEach((name) => {
    form.elements[name].value = job[name] ?? "";
  });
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
    await loadDashboard();
  } catch (error) {
    await Swal.fire({ title: "Could not delete job", text: error.message || "Please try again.", icon: "error" });
  }
}

async function loadDashboard() {
  const error = document.querySelector("#dashboardError");
  error.hidden = true;
  document.querySelector("#retryDashboard").disabled = true;
  try {
    const [jobs, applications] = await Promise.all([
      request("/jobs/?limit=20&offset=0"),
      request("/application/?limit=100&offset=0"),
    ]);
    setStats(applications);
    renderJobs(jobs);
    document.querySelector("#dashboardContent").hidden = false;
  } catch (requestError) {
    showError(requestError);
  } finally {
    document.querySelector("#retryDashboard").disabled = false;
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
  document
    .querySelector("#retryDashboard")
    .addEventListener("click", loadDashboard);
  document
    .querySelector("#jobForm")
    .addEventListener("submit", async (event) => {
      event.preventDefault();
      const payload = Object.fromEntries(
        new FormData(event.currentTarget).entries(),
      );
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
      const jobId = event.currentTarget.dataset.jobId;
      const button = document.querySelector("#jobSubmit");
      button.disabled = true;
      document.querySelector("#jobFormError").hidden = true;
      try {
        await request(`/jobs/${jobId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        bootstrap.Modal.getInstance(
          document.querySelector("#jobFormModal"),
        ).hide();
        await loadDashboard();
      } catch (error) {
        document.querySelector("#jobFormError").textContent =
          error.message || "Could not update this job.";
        document.querySelector("#jobFormError").hidden = false;
      } finally {
        button.disabled = false;
      }
    });
  await loadDashboard();
}

startPage().catch(showError);
