import { apiRequest, request } from "../core/api.js";
import { requireRole } from "../core/guards.js";
import { setCurrentUser } from "../core/authStore.js";

function showUser(user) {
  const name = user.username || user.email || "Account";
  document.querySelector("#sideName").textContent = name;
  document.querySelector("#topName").textContent = name;
  document.querySelector("#sideRole").textContent = "Job Seeker";
  document.querySelector("#sideAvatar").textContent = name[0].toUpperCase();
  document.querySelector("#topAvatar").textContent = name[0].toUpperCase();
}

function formatDate(value) {
  if (!value) return "Date not available";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Date not available"
    : date.toLocaleDateString();
}

function statusBadge(value) {
  const status = String(value || "Unknown");
  const badge = document.createElement("span");
  badge.className = "badge-status";
  const normalized = status.toLowerCase();
  if (
    ["applied", "under_review", "shortlisted", "selected", "rejected"].includes(
      normalized,
    )
  ) {
    badge.classList.add(
      `badge-${normalized === "under_review" ? "review" : normalized}`,
    );
  }
  badge.textContent = status
    .toLowerCase()
    .replaceAll("_", " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
  return badge;
}

function renderApplications(applications) {
  const body = document.querySelector("#applicationRows");
  body.replaceChildren();
  const hasApplications = applications.length > 0;
  document.querySelector("#applicationsEmpty").hidden = hasApplications;
  document.querySelector("#applicationsTable").hidden = !hasApplications;
  applications.forEach((application) => {
    const row = document.createElement("tr");
    const jobCell = document.createElement("td");
    const jobTitle = document.createElement("strong");
    jobTitle.textContent = application.job_title || `Job #${application.job_id}`;
    const jobId = document.createElement("div");
    jobId.className = "text-small";
    jobId.textContent = `Job #${application.job_id}`;
    jobCell.append(jobTitle, jobId);
    const idCell = document.createElement("td");
    idCell.textContent = `#${application.id}`;
    row.append(idCell, jobCell);
    for (const value of [formatDate(application.applied_at)]) {
      const cell = document.createElement("td");
      cell.textContent = value;
      row.appendChild(cell);
    }
    const status = document.createElement("td");
    status.appendChild(statusBadge(application.status));
    row.appendChild(status);
    const detailsCell = document.createElement("td");
    const detailsButton = document.createElement("button");
    detailsButton.type = "button";
    detailsButton.className = "btn btn-sm btn-outline-primary";
    detailsButton.textContent = "View details";
    detailsButton.setAttribute("aria-label", `View details for application ${application.id}`);
    detailsButton.addEventListener("click", () => showApplicationDetails(application));
    detailsCell.appendChild(detailsButton);
    row.appendChild(detailsCell);
    body.appendChild(row);
  });
}

function showApplicationDetails(application) {
  document.querySelector("#applicationDetailsTitle").textContent = `Application #${application.id}`;
  document.querySelector("#applicationDetailsJob").textContent = application.job_title || `Job #${application.job_id}`;
  document.querySelector("#detailApplicationId").textContent = `#${application.id}`;
  document.querySelector("#detailJobId").textContent = `#${application.job_id}`;
  document.querySelector("#detailAppliedAt").textContent = formatDate(application.applied_at);
  document.querySelector("#detailStatus").replaceChildren(statusBadge(application.status));
  document.querySelector("#detailResume").textContent = application.resume_filename || "Resume not available";
  document.querySelector("#openApplicationResume").onclick = () => openResume(application.id);
  bootstrap.Modal.getOrCreateInstance(document.querySelector("#applicationDetailsModal")).show();
}

async function openResume(id) {
  try {
    const response = await apiRequest(`/application/${id}/resume`);
    if (!response.ok) throw new Error("Could not open this resume.");
    const url = URL.createObjectURL(await response.blob());
    window.open(url, "_blank", "noopener");
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  } catch (error) {
    Swal.fire({ icon: "error", text: error.message || "Could not open this resume." });
  }
}

async function loadApplications() {
  const error = document.querySelector("#applicationsError");
  const retry = document.querySelector("#retryApplications");
  const retryRow = document.querySelector("#retryApplicationsRow");
  error.hidden = true;
  retryRow.hidden = true;
  retry.disabled = true;
  document.querySelector("#applicationsLoading").hidden = false;
  document.querySelector("#applicationsTable").hidden = true;
  document.querySelector("#applicationsEmpty").hidden = true;
  try {
    const result = await request("/application/me");
    renderApplications(Array.isArray(result) ? result : []);
  } catch (requestError) {
    error.textContent =
      requestError.message || "Could not load your applications.";
    error.hidden = false;
    retryRow.hidden = false;
  } finally {
    document.querySelector("#applicationsLoading").hidden = true;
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
    .querySelector("#retryApplications")
    .addEventListener("click", loadApplications);
  await loadApplications();
}

startPage().catch((error) => {
  const message = document.querySelector("#applicationsError");
  if (message) {
    message.textContent = error.message || "Could not load your applications.";
    message.hidden = false;
    document.querySelector("#applicationsLoading").hidden = true;
  }
});
