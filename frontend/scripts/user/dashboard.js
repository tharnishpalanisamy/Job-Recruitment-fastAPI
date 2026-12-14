import { request } from "../core/api.js";
import { requireRole } from "../core/guards.js";

const numberFormat = new Intl.NumberFormat("en-IN");
const moneyFormat = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

function showUser(user) {
  const name = user.username || user.email || "Account";
  document.querySelector("#sideName").textContent = name;
  document.querySelector("#topName").textContent = name;
  document.querySelector("#sideRole").textContent = "User";
  document.querySelector("#welcomeMessage").textContent =
    `Welcome back, ${name}. Here's what's happening today.`;
  document.querySelector("#sideAvatar").textContent = name
    .slice(0, 1)
    .toUpperCase();
  document.querySelector("#topAvatar").textContent = name
    .slice(0, 1)
    .toUpperCase();
}

function setStats(stats) {
  document.querySelector("#jobCount").textContent = numberFormat.format(
    stats.job_count ?? 0,
  );
  document.querySelector("#selectedCount").textContent = numberFormat.format(
    stats.selected_count ?? 0,
  );
  document.querySelector("#recruiterCount").textContent = numberFormat.format(
    stats.recruiter_count ?? 0,
  );
  document.querySelector("#jobsCreatedTodayCount").textContent =
    numberFormat.format(stats.job_created_today_count ?? 0);
}

function formatDate(value) {
  return value ? new Date(value).toLocaleDateString() : "Date not available";
}

function formatSalary(job) {
  if (job.salary_min == null && job.salary_max == null)
    return "Salary not listed";
  if (job.salary_min == null)
    return `Up to ${moneyFormat.format(job.salary_max)}`;
  if (job.salary_max == null)
    return `From ${moneyFormat.format(job.salary_min)}`;
  return `${moneyFormat.format(job.salary_min)} – ${moneyFormat.format(job.salary_max)}`;
}

function addJobMeta(container, icon, label) {
  const item = document.createElement("span");
  const symbol = document.createElement("i");
  symbol.className = `bi ${icon}`;
  symbol.setAttribute("aria-hidden", "true");
  item.append(symbol, document.createTextNode(` ${label}`));
  container.appendChild(item);
}

function showEmptyJobs() {
  const empty = document.createElement("div");
  empty.className = "empty-state";

  const icon = document.createElement("i");
  icon.className = "bi bi-briefcase";
  icon.setAttribute("aria-hidden", "true");

  const title = document.createElement("strong");
  title.textContent = "No jobs found";

  const detail = document.createElement("span");
  detail.textContent = "New job postings will appear here.";

  empty.append(icon, title, detail);
  document.querySelector("#recentJobs").replaceChildren(empty);
}

function renderJobs(jobs) {
  const jobList = document.querySelector("#recentJobs");
  jobList.replaceChildren();

  if (!jobs.length) {
    showEmptyJobs();
    return;
  }

  jobs.slice(0, 4).forEach((job) => {
    const card = document.createElement("article");
    card.className = "job-card";

    const top = document.createElement("div");
    top.className = "job-card-top";

    const icon = document.createElement("div");
    icon.className = "job-icon";
    const briefcase = document.createElement("i");
    briefcase.className = "bi bi-briefcase";
    briefcase.setAttribute("aria-hidden", "true");
    icon.appendChild(briefcase);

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
    status.textContent = statusName
      .toLowerCase()
      .replaceAll("_", " ")
      .replace(/\b\w/g, (letter) => letter.toUpperCase());
    top.append(icon, summary, status);

    const meta = document.createElement("div");
    meta.className = "job-meta";
    addJobMeta(
      meta,
      "bi-clock",
      String(job.employment_type || "Employment type not listed").replaceAll(
        "_",
        " ",
      ),
    );
    addJobMeta(meta, "bi-cash", formatSalary(job));
    addJobMeta(meta, "bi-calendar3", formatDate(job.created_at));

    const actions = document.createElement("div");
    actions.className = "job-actions";
    const detailsButton = document.createElement("button");
    detailsButton.type = "button";
    detailsButton.className = "btn btn-sm btn-outline-secondary";
    detailsButton.textContent = "View details";
    detailsButton.addEventListener("click", () => showJobDetails(job.id));
    actions.appendChild(detailsButton);

    card.append(top, meta, actions);
    jobList.appendChild(card);
  });
}

async function showJobDetails(jobId) {
  const modalElement = document.querySelector("#jobDetailsModal");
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

  const modal = bootstrap.Modal.getOrCreateInstance(modalElement);
  modal.show();

  try {
    const job = await request(`/jobs/${jobId}`);
    document.querySelector("#jobDetailsTitle").textContent =
      job.title || "Untitled job";
    document.querySelector("#jobDetailsSummary").textContent =
      `${job.qualification || "Qualification not listed"} · ${job.location || "Location not listed"}`;
    document.querySelector("#jobDetailsStatus").textContent =
      job.status || "Status not listed";
    document.querySelector("#jobDetailsType").textContent = String(
      job.employment_type || "Employment type not listed",
    ).replaceAll("_", " ");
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

function showDashboardError(error) {
  const message = document.querySelector("#dashboardErrorText");
  if (message) {
    message.textContent =
      error.message || "Could not load your dashboard. Please try again.";
    document.querySelector("#dashboardError").hidden = false;
  }
  const content = document.querySelector("#dashboardContent");
  if (content) content.hidden = true;
}

async function loadDashboard() {
  const error = document.querySelector("#dashboardError");
  const retryButton = document.querySelector("#retryDashboard");
  error.hidden = true;
  retryButton.disabled = true;

  try {
    const [stats, jobs] = await Promise.all([
      request("/dashboard/user/stats"),
      request("/jobs/?limit=20&offset=0"),
    ]);
    setStats(stats);
    renderJobs(Array.isArray(jobs) ? jobs : []);
    document.querySelector("#dashboardContent").hidden = false;
  } catch (requestError) {
    showDashboardError(requestError);
  } finally {
    retryButton.disabled = false;
  }
}

async function startDashboard() {
  await window.hiretrackComponentsReady;

  const user = requireRole(["user"]);
  if (!user) return;

  showUser(user);
  document
    .querySelector("#retryDashboard")
    .addEventListener("click", loadDashboard);
  await loadDashboard();
}

startDashboard().catch(showDashboardError);
