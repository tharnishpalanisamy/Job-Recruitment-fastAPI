import { request } from "../core/api.js";
import { requireRole } from "../core/guards.js";
import { setCurrentUser } from "../core/authStore.js";

function showUser(user) {
  const name = user.username || user.email || "Account";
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

function showMessage(text, type) {
  const message = document.querySelector("#profileMessage");
  message.textContent = text;
  message.className = `alert alert-${type}`;
  message.hidden = false;
}

async function createJobSeekerProfile(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const submitButton = form.querySelector("button[type='submit']");
  const fields = new FormData(form);
  const payload = Object.fromEntries(fields.entries());
  payload.experience_years = Number(payload.experience_years);
  payload.current_salary = Number(payload.current_salary);

  ["specialization", "current_company", "current_designation"].forEach(
    (name) => {
      if (!payload[name]) payload[name] = null;
    },
  );

  const originalButtonContent = submitButton.innerHTML;
  submitButton.disabled = true;
  submitButton.setAttribute("aria-busy", "true");
  submitButton.innerHTML =
    '<span class="spinner-border spinner-border-sm me-2" aria-hidden="true"></span>Creating profile…';
  document.querySelector("#profileMessage").hidden = true;

  try {
    await request("/job-seekers/create", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    // The dashboard role guard reads the cached account. Reflect the role
    // promotion completed by the successful profile creation request.
    const currentUser = JSON.parse(
      sessionStorage.getItem("hiretrackUser") || "null",
    );
    if (currentUser) setCurrentUser({ ...currentUser, role: "job_seeker" });
    form.hidden = true;
    document.querySelector("#profileNextStep").hidden = false;
    showMessage("Your job seeker profile was created successfully.", "success");
  } catch (error) {
    showMessage(
      error.message || "Could not create your profile. Please try again.",
      "danger",
    );
    submitButton.disabled = false;
    submitButton.removeAttribute("aria-busy");
    submitButton.innerHTML = originalButtonContent;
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
  document
    .querySelector("#profileForm")
    .addEventListener("submit", createJobSeekerProfile);
}

startPage().catch((error) => {
  const message = document.querySelector("#profileMessage");
  if (message) {
    message.textContent = error.message || "Could not load your profile page.";
    message.className = "alert alert-danger";
    message.hidden = false;
  }
});
