import { apiRequest, request } from "../core/api.js";
import { requireRole } from "../core/guards.js";
import { setCurrentUser } from "../core/authStore.js";

const pageSize = 20;
const filterNames = [
  "search",
  "job_id",
  "status",
  "applied_from",
  "applied_to",
];
let applications = [];

function showUser(user) {
  const name = user.username || user.email || "Account";
  document.querySelector("#sideName").textContent = name;
  document.querySelector("#topName").textContent = name;
  document.querySelector("#sideRole").textContent = "Admin";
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

function makeBadge(value) {
  const badge = document.createElement("span");
  badge.className = "badge-status";
  const status = String(value || "unknown").toLowerCase();
  if (
    ["applied", "under_review", "shortlisted", "selected", "rejected"].includes(
      status,
    )
  ) {
    badge.classList.add(
      `badge-${status === "under_review" ? "review" : status}`,
    );
  }
  badge.textContent = formatStatus(value);
  return badge;
}

function makeStatusSelect(application) {
  const next =
    {
      APPLIED: ["UNDER_REVIEW"],
      UNDER_REVIEW: ["SHORTLISTED", "REJECTED"],
      SHORTLISTED: ["SELECTED", "REJECTED"],
      SELECTED: [],
      REJECTED: [],
    }[application.status] || [];
  if (!next.length) return document.createTextNode("—");
  const select = document.createElement("select");
  select.className = "form-select form-select-sm";
  select.setAttribute("aria-label", `Update application ${application.id}`);
  const placeholder = document.createElement("option");
  placeholder.value = "";
  placeholder.textContent = "Change status";
  select.appendChild(placeholder);
  next.forEach((status) => {
    const option = document.createElement("option");
    option.value = status;
    option.textContent = formatStatus(status);
    select.appendChild(option);
  });
  select.addEventListener("change", async () => {
    if (!select.value) return;
    select.disabled = true;
    try {
      const query = new URLSearchParams({ status: select.value });
      await request(`/application/${application.id}/status?${query}`, {
        method: "PATCH",
      });
      await loadApplications();
    } catch (error) {
      showError(error);
      select.value = "";
      select.disabled = false;
    }
  });
  return select;
}

function addCell(row, value) {
  const cell = document.createElement("td");
  cell.textContent = value ?? "—";
  row.appendChild(cell);
  return cell;
}

function renderApplications() {
  const body = document.querySelector("#applicationRows");
  body.replaceChildren();
  document.querySelector("#applicationsEmpty").hidden = applications.length > 0;
  document.querySelector("#applicationsTable").hidden =
    applications.length === 0;
  document.querySelector("#applicationPagination").hidden =
    applications.length === 0;

  applications.forEach((application) => {
    const row = document.createElement("tr");
    addCell(row, `#${application.id}`);
    const applicant = addCell(
      row,
      application.applicant_name || `Applicant #${application.job_seeker_id}`,
    );
    applicant.classList.add("fw-semibold");
    addCell(row, application.job_title || `Job #${application.job_id}`);
    addCell(row, formatDate(application.applied_at));
    const status = document.createElement("td");
    status.append(makeBadge(application.status), makeStatusSelect(application));
    row.appendChild(status);
    const actions = document.createElement("td");
    const details = document.createElement("button");
    details.type = "button";
    details.className = "btn btn-sm btn-outline-secondary me-1";
    details.textContent = "Details";
    details.addEventListener("click", () => showDetails(application));
    const resume = document.createElement("button");
    resume.type = "button";
    resume.className = "btn btn-sm btn-outline-primary";
    resume.textContent = "Resume";
    resume.addEventListener("click", () => openResume(application.id));
    actions.append(details, resume);
    row.appendChild(actions);
    body.appendChild(row);
  });

  const page = Number(
    new URLSearchParams(location.search).get("applicationPage") || 0,
  );
  document.querySelector("#applicationPageSummary").textContent =
    `Page ${page + 1} · ${applications.length} records`;
  document.querySelector("#previousApplications").disabled = page === 0;
  document.querySelector("#nextApplications").disabled =
    applications.length < pageSize;
}

function showError(error) {
  const alert = document.querySelector("#applicationsError");
  alert.textContent = error.message || "Could not load applications.";
  alert.hidden = false;
}

async function openResume(id) {
  try {
    const response = await apiRequest(`/application/${id}/resume`);
    if (!response.ok) throw new Error("Could not open this resume.");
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

function detailField(id, value) {
  document.querySelector(`#${id}`).textContent =
    value == null || value === "" ? "Not provided" : value;
}

async function showDetails(application) {
  const modalElement = document.querySelector("#applicationDetailsModal");
  const modal = bootstrap.Modal.getOrCreateInstance(modalElement);
  document.querySelector("#applicationDetailsTitle").textContent =
    `Application #${application.id}`;
  document.querySelector("#applicationDetailsError").hidden = true;
  detailField("applicationApplicant", application.applicant_name);
  detailField("applicationEmail", application.applicant_email);
  detailField("applicationPhone", application.phone);
  detailField("applicationDob", formatDate(application.date_of_birth));
  detailField("applicationQualification", application.qualification);
  detailField("applicationSpecialization", application.specialization);
  detailField(
    "applicationExperience",
    application.experience_years == null
      ? null
      : `${application.experience_years} years`,
  );
  detailField("applicationCompany", application.current_company);
  detailField("applicationDesignation", application.current_designation);
  detailField(
    "applicationSalary",
    application.current_salary == null
      ? null
      : new Intl.NumberFormat("en-IN", {
          style: "currency",
          currency: "INR",
          maximumFractionDigits: 0,
        }).format(application.current_salary),
  );
  detailField("applicationApplied", formatDate(application.applied_at));
  detailField("applicationResumeName", application.resume_filename);
  document
    .querySelector("#applicationDetailStatus")
    .replaceChildren(makeBadge(application.status));
  document.querySelector("#applicationJobTitle").textContent =
    application.job_title || `Job #${application.job_id}`;
  modal.show();

  try {
    const job = await request(`/jobs/${application.job_id}`);
    detailField("applicationJobLocation", job.location);
    detailField("applicationJobQualification", job.qualification);
    detailField(
      "applicationJobType",
      String(job.employment_type || "").replaceAll("_", " "),
    );
    const currency = new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 0,
    });
    const jobSalary =
      job.salary_min == null && job.salary_max == null
        ? "Salary not listed"
        : `${job.salary_min == null ? "" : currency.format(job.salary_min)}${job.salary_min != null && job.salary_max != null ? " – " : ""}${job.salary_max == null ? "" : currency.format(job.salary_max)}`;
    detailField("applicationJobSalary", jobSalary);
    detailField(
      "applicationJobExperience",
      `${job.experience_min ?? 0}–${job.experience_max ?? "Any"} years`,
    );
    detailField("applicationJobVacancies", job.vacancies);
    detailField("applicationJobStatus", job.status);
    detailField("applicationJobDescription", job.description);
    detailField("applicationJobRequirements", job.requirements);
  } catch (error) {
    document.querySelector("#applicationDetailsError").textContent =
      error.message || "Could not load job details.";
    document.querySelector("#applicationDetailsError").hidden = false;
  }
  document.querySelector("#applicationDetailsResume").onclick = () =>
    openResume(application.id);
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
  url.searchParams.set("applicationPage", String(nextPage));
  location.assign(url);
}

async function loadApplications() {
  const error = document.querySelector("#applicationsError");
  error.hidden = true;
  document.querySelector("#retryApplicationsRow").hidden = true;
  const page = Number(
    new URLSearchParams(location.search).get("applicationPage") || 0,
  );
  const query = new URLSearchParams({
    limit: String(pageSize),
    offset: String(page * pageSize),
  });
  const url = new URLSearchParams(location.search);
  filterNames.forEach((name) => {
    const value = url.get(name);
    if (value) query.set(name, value);
  });
  try {
    const data = await request(`/application/?${query}`);
    applications = Array.isArray(data) ? data : [];
    renderApplications();
  } catch (requestError) {
    showError(requestError);
    document.querySelector("#retryApplicationsRow").hidden = false;
  }
}

async function startPage() {
  await window.hiretrackComponentsReady;
  document.querySelector("#retryApplicationsRow").hidden = true;
  const storedUser = requireRole(["admin"]);
  if (!storedUser) return;
  const user = await request("/auth/me");
  if (user.role !== "admin") {
    location.replace("../../index.html");
    return;
  }
  setCurrentUser(user);
  showUser(user);
  restoreFilters();
  document
    .querySelector("#applicationFilters")
    .addEventListener("submit", (event) => {
      event.preventDefault();
      const url = new URL(location.href);
      filterNames.forEach((name) => {
        const value = document.querySelector(`[name="${name}"]`).value;
        if (value) url.searchParams.set(name, value);
        else url.searchParams.delete(name);
      });
      url.searchParams.set("applicationPage", "0");
      location.assign(url);
    });
  document
    .querySelector("#clearApplicationFilters")
    .addEventListener("click", () => location.assign("applications.html"));
  document
    .querySelector("#previousApplications")
    .addEventListener("click", () => {
      const page = Number(
        new URLSearchParams(location.search).get("applicationPage") || 0,
      );
      if (page > 0) changePage(page - 1);
    });
  document.querySelector("#nextApplications").addEventListener("click", () => {
    const page = Number(
      new URLSearchParams(location.search).get("applicationPage") || 0,
    );
    changePage(page + 1);
  });
  document
    .querySelector("#retryApplications")
    .addEventListener("click", loadApplications);
  await loadApplications();
}

startPage().catch((error) => {
  const alert = document.querySelector("#applicationsError");
  if (alert) {
    alert.textContent = error.message || "Could not load applications.";
    alert.hidden = false;
    document.querySelector("#retryApplicationsRow").hidden = false;
  }
});
