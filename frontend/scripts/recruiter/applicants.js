import { apiRequest, request } from "../core/api.js";
import { requireRole } from "../core/guards.js";
import { setCurrentUser } from "../core/authStore.js";

const pageSize = 20;
const filterNames = [
  "search",
  "status",
  "qualification",
  "experience_min",
  "experience_max",
  "applied_from",
  "applied_to",
];
let applications = [];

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

function formatDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString();
}

function formatStatus(value) {
  return String(value || "Unknown")
    .toLowerCase()
    .replaceAll("_", " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function makeStatusBadge(status) {
  const badge = document.createElement("span");
  badge.className = "badge-status";
  if (
    ["applied", "under_review", "shortlisted", "selected", "rejected"].includes(
      String(status).toLowerCase(),
    )
  ) {
    badge.classList.add(`badge-${String(status).toLowerCase()}`);
  }
  badge.textContent = formatStatus(status);
  return badge;
}

function makeStatusSelect(application) {
  const transitions = {
    APPLIED: ["UNDER_REVIEW"],
    UNDER_REVIEW: ["SHORTLISTED", "REJECTED"],
    SHORTLISTED: ["SELECTED", "REJECTED"],
    SELECTED: [],
    REJECTED: [],
  };
  const nextStatuses = transitions[application.status] || [];
  if (!nextStatuses.length) return document.createTextNode("—");

  const select = document.createElement("select");
  select.className = "form-select form-select-sm mt-2";
  select.setAttribute("aria-label", `Update application ${application.id}`);
  select.dataset.applicationId = application.id;
  const placeholder = document.createElement("option");
  placeholder.value = "";
  placeholder.textContent = "Change…";
  select.appendChild(placeholder);
  nextStatuses.forEach((status) => {
    const option = document.createElement("option");
    option.value = status;
    option.textContent = formatStatus(status);
    select.appendChild(option);
  });
  select.addEventListener("change", () => updateStatus(select));
  return select;
}

function addCell(row, value) {
  const cell = document.createElement("td");
  cell.textContent = value ?? "—";
  row.appendChild(cell);
  return cell;
}

function renderApplications() {
  const body = document.querySelector("#applicantRows");
  const emptyState = document.querySelector("#applicantsEmpty");
  body.replaceChildren();
  emptyState.hidden = applications.length > 0;
  document.querySelector("#applicantTable").hidden = applications.length === 0;
  document.querySelector("#applicantPagination").hidden = applications.length === 0;

  applications.forEach((application) => {
    const row = document.createElement("tr");
    const applicantCell = document.createElement("td");
    const name = document.createElement("strong");
    name.textContent = application.applicant_name || "Applicant";
    const email = document.createElement("div");
    email.textContent = application.applicant_email || "—";
    applicantCell.append(name, email);
    row.appendChild(applicantCell);
    addCell(row, application.job_title);
    addCell(
      row,
      `${application.qualification || "—"} · ${application.experience_years == null ? "—" : `${application.experience_years} yrs`}`,
    );
    addCell(row, formatDate(application.applied_at));

    const statusCell = document.createElement("td");
    statusCell.append(
      makeStatusBadge(application.status),
      makeStatusSelect(application),
    );
    row.appendChild(statusCell);

    const resumeCell = document.createElement("td");
    const resume = document.createElement("button");
    resume.type = "button";
    resume.className = "btn btn-sm btn-outline-primary";
    resume.textContent = (application.resume_filename || "Resume").replaceAll(
      "_",
      " ",
    );
    resume.addEventListener("click", () => openResume(application.id));
    resumeCell.appendChild(resume);
    row.appendChild(resumeCell);

    const actionsCell = document.createElement("td");
    const details = document.createElement("button");
    details.type = "button";
    details.className = "btn btn-sm btn-outline-secondary";
    details.textContent = "Details";
    details.addEventListener("click", () => showApplicantDetails(application));
    actionsCell.appendChild(details);
    row.appendChild(actionsCell);
    body.appendChild(row);
  });

  const page = Number(
    new URLSearchParams(location.search).get("applicantPage") || 0,
  );
  document.querySelector("#applicantPageSummary").textContent =
    `${applications.length} results · page ${page + 1}`;
  document.querySelector("#applicantPrevious").disabled = page === 0;
  document.querySelector("#applicantNext").disabled =
    applications.length < pageSize;
}

async function updateStatus(select) {
  const applicationId = select.dataset.applicationId;
  const nextStatus = select.value;
  select.disabled = true;
  try {
    const query = new URLSearchParams({ status: nextStatus });
    await request(`/application/${applicationId}/status?${query}`, {
      method: "PATCH",
    });
    await loadApplicants();
  } catch (error) {
    select.value = "";
    select.disabled = false;
    Swal.fire({
      icon: "error",
      text: error.message || "Could not update the application status.",
    });
  }
}

async function openResume(applicationId) {
  try {
    const response = await apiRequest(`/application/${applicationId}/resume`);
    if (!response.ok) throw new Error("Resume access failed.");
    const url = URL.createObjectURL(await response.blob());
    window.open(url, "_blank", "noopener");
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  } catch (error) {
    Swal.fire({
      icon: "error",
      text: error.message || "Could not open this resume.",
    });
  }
}

function showApplicantDetails(application) {
  document.querySelector("#applicantName").textContent =
    application.applicant_name || "Applicant";
  document.querySelector("#applicantEmail").textContent =
    application.applicant_email || "—";
  document.querySelector("#applicantPhone").textContent =
    application.phone || "—";
  document.querySelector("#applicantQualification").textContent =
    application.qualification || "—";
  document.querySelector("#applicantSpecialization").textContent =
    application.specialization || "—";
  document.querySelector("#applicantExperience").textContent =
    application.experience_years == null
      ? "—"
      : `${application.experience_years} years`;
  document.querySelector("#applicantCompany").textContent =
    application.current_company || "—";
  document.querySelector("#applicantDesignation").textContent =
    application.current_designation || "—";
  document.querySelector("#applicantJob").textContent =
    application.job_title || "—";
  document.querySelector("#applicantApplied").textContent = formatDate(
    application.applied_at,
  );
  document
    .querySelector("#applicantDetailStatus")
    .replaceChildren(makeStatusBadge(application.status));
  document.querySelector("#applicantResume").onclick = () =>
    openResume(application.id);
  bootstrap.Modal.getOrCreateInstance(
    document.querySelector("#applicantDetailsModal"),
  ).show();
}

function restoreFilters() {
  const params = new URLSearchParams(location.search);
  filterNames.forEach((name) => {
    const field = document.querySelector(`[name="${name}"]`);
    if (field) field.value = params.get(name) || "";
  });
}

function changePage(nextPage) {
  const url = new URL(location.href);
  url.searchParams.set("applicantPage", String(nextPage));
  location.assign(url);
}

async function loadApplicants() {
  const error = document.querySelector("#applicantsError");
  error.hidden = true;
  document.querySelector("#retryApplicantsRow").hidden = true;
  document.querySelector("#applicantResults").setAttribute("aria-busy", "true");
  const page = Number(
    new URLSearchParams(location.search).get("applicantPage") || 0,
  );
  const query = new URLSearchParams({
    limit: String(pageSize),
    offset: String(page * pageSize),
  });
  const urlParams = new URLSearchParams(location.search);
  filterNames.forEach((name) => {
    const value = urlParams.get(name);
    if (value) query.set(name, value);
  });

  try {
    const data = await request(`/application/?${query}`);
    applications = Array.isArray(data) ? data : [];
    renderApplications();
  } catch (requestError) {
    error.textContent = requestError.message || "Could not load applicants.";
    error.hidden = false;
    document.querySelector("#retryApplicantsRow").hidden = false;
  } finally {
    document
      .querySelector("#applicantResults")
      .setAttribute("aria-busy", "false");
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
  restoreFilters();

  document
    .querySelector("#applicantFilters")
    .addEventListener("submit", (event) => {
      event.preventDefault();
      const url = new URL(location.href);
      filterNames.forEach((name) => {
        const value = document.querySelector(`[name="${name}"]`).value;
        if (value) url.searchParams.set(name, value);
        else url.searchParams.delete(name);
      });
      url.searchParams.set("applicantPage", "0");
      location.assign(url);
    });
  document.querySelector("#applicantPrevious").addEventListener("click", () => {
    const page = Number(
      new URLSearchParams(location.search).get("applicantPage") || 0,
    );
    if (page > 0) changePage(page - 1);
  });
  document.querySelector("#applicantNext").addEventListener("click", () => {
    const page = Number(
      new URLSearchParams(location.search).get("applicantPage") || 0,
    );
    changePage(page + 1);
  });
  document
    .querySelector("#retryApplicants")
    .addEventListener("click", loadApplicants);
  await loadApplicants();
}

startPage().catch((error) => {
  const alert = document.querySelector("#applicantsError");
  if (alert) {
    alert.textContent = error.message || "Could not load applicants.";
    alert.hidden = false;
  }
});
