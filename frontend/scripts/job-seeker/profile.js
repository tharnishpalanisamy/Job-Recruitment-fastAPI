import { request } from "../core/api.js";
import { requireRole } from "../core/guards.js";
import { setCurrentUser } from "../core/authStore.js";

const fields = [
  "full_name",
  "phone",
  "date_of_birth",
  "qualification",
  "specialization",
  "experience_years",
  "current_company",
  "current_designation",
  "current_salary",
];

function showUser(user) {
  const name = user.username || user.email || "Account";
  document.querySelector("#sideName").textContent = name;
  document.querySelector("#topName").textContent = name;
  document.querySelector("#sideRole").textContent = "Job Seeker";
  document.querySelector("#sideAvatar").textContent = name[0].toUpperCase();
  document.querySelector("#topAvatar").textContent = name[0].toUpperCase();
}

function showMessage(text, type = "danger") {
  const message = document.querySelector("#profileMessage");
  message.textContent = text;
  message.className = `alert alert-${type}`;
  message.hidden = false;
}

function populateProfile(profile) {
  for (const name of fields) {
    const value = profile[name] ?? "";
    document.querySelector(`#profileForm [name="${name}"]`).value =
      name === "date_of_birth" && value ? String(value).slice(0, 10) : value;
  }
}

async function loadProfile() {
  const retry = document.querySelector("#retryProfile");
  const error = document.querySelector("#profileError");
  const form = document.querySelector("#profileForm");
  retry.disabled = true;
  error.hidden = true;
  form.hidden = true;
  document.querySelector("#profileLoading").hidden = false;
  try {
    const profile = await request("/job-seekers/me");
    populateProfile(profile);
    form.hidden = false;
  } catch (requestError) {
    error.textContent = requestError.message || "Could not load your profile.";
    error.hidden = false;
  } finally {
    document.querySelector("#profileLoading").hidden = true;
    retry.disabled = false;
  }
}

async function saveProfile(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const submit = document.querySelector("#saveProfile");
  const payload = Object.fromEntries(new FormData(form).entries());
  Object.keys(payload).forEach((name) => {
    if (payload[name] === "") delete payload[name];
  });
  for (const name of ["experience_years", "current_salary"]) {
    if (payload[name] != null) payload[name] = Number(payload[name]);
  }
  submit.disabled = true;
  document.querySelector("#profileMessage").hidden = true;
  try {
    const updated = await request("/job-seekers/me", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    populateProfile(updated);
    showMessage("Your profile has been updated.", "success");
  } catch (error) {
    showMessage(
      error.message || "Could not save your profile. Please try again.",
    );
  } finally {
    submit.disabled = false;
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
    .querySelector("#retryProfile")
    .addEventListener("click", loadProfile);
  document
    .querySelector("#profileForm")
    .addEventListener("submit", saveProfile);
  await loadProfile();
}

startPage().catch((error) => {
  const message = document.querySelector("#profileError");
  if (message) {
    message.textContent = error.message || "Could not load your profile.";
    message.hidden = false;
    document.querySelector("#profileLoading").hidden = true;
  }
});
