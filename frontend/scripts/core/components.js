const ROLE_PAGES = {
  user: [
    ["overview", "dashboard.html", "Overview", "grid"],
    ["jobs", "jobs.html", "Browse jobs", "search"],
    ["profile", "profile.html", "Profile", "person"],
  ],
  job_seeker: [
    ["overview", "dashboard.html", "Overview", "grid"],
    ["jobs", "jobs.html", "Browse jobs", "search"],
    [
      "applications",
      "applications.html",
      "My applications",
      "file-earmark-text",
    ],
    ["profile", "profile.html", "Profile", "person"],
  ],
  recruiter: [
    ["overview", "dashboard.html", "Overview", "grid"],
    ["jobs", "jobs.html", "Jobs", "briefcase"],
    ["applicants", "applicants.html", "Applicants", "people"],
    ["profile", "profile.html", "Profile", "person"],
  ],
  admin: [
    ["overview", "dashboard.html", "Overview", "grid"],
    ["jobs", "jobs.html", "Job management", "briefcase"],
    [
      "applications",
      "applications.html",
      "Application management",
      "file-earmark-text",
    ],
    ["users", "users.html", "User management", "people"],
    ["audit", "audit-logs.html", "Audit history", "clock-history"],
  ],
};

async function loadComponent(selector, path) {
  const target = document.querySelector(selector);
  if (!target) throw new Error(`Missing component mount point: ${selector}`);
  const response = await fetch(path);
  if (!response.ok) throw new Error(`Could not load ${path}`);
  target.outerHTML = await response.text();
}

const role = document.body.dataset.role;
import { clearAuthState } from "./authStore.js";
import { request } from "./api.js";
let resolveComponentsReady;
window.hiretrackComponentsReady = new Promise((resolve) => {
  resolveComponentsReady = resolve;
});
try {
  await Promise.all([
    loadComponent(
      "[data-component='sidebar']",
      new URL("../../components/sidebar.html", document.baseURI),
    ),
    loadComponent(
      "[data-component='navbar']",
      new URL("../../components/navbar.html", document.baseURI),
    ),
  ]);
} catch (error) {
  const main = document.querySelector("#mainContent");
  if (main) {
    main.innerHTML = `<div class="error-state"><i class="bi bi-exclamation-circle fs-3"></i><p>Could not load the workspace navigation. Refresh the page to try again.</p><button class="btn btn-outline-primary" onclick="location.reload()">Try again</button></div>`;
  }
  console.error("Workspace component loading failed:", error);
  throw error;
}
const nav = document.querySelector("#sideNav");
const currentView = document.body.dataset.view;
const pageDirectory = new URL(".", window.location.href);
document.querySelector("[data-home-link]").href = new URL(
  "dashboard.html",
  pageDirectory,
).href;
const pageFiles = {
  user: {
    overview: "dashboard.html",
    jobs: "jobs.html",
    profile: "profile.html",
  },
  job_seeker: {
    overview: "dashboard.html",
    jobs: "jobs.html",
    applications: "applications.html",
    profile: "profile.html",
  },
  recruiter: {
    overview: "dashboard.html",
    jobs: "jobs.html",
    applicants: "applicants.html",
    profile: "profile.html",
  },
  admin: {
    overview: "dashboard.html",
    jobs: "jobs.html",
    applications: "applications.html",
    users: "users.html",
    audit: "audit-logs.html",
  },
};
nav.innerHTML = (ROLE_PAGES[role] || ROLE_PAGES.user)
  .map(
    ([key, file, label, icon]) =>
      `<a class="side-link ${key === currentView ? "active" : ""}" href="${new URL(pageFiles[role]?.[key] || file, pageDirectory).href}" ${key === currentView ? 'aria-current="page"' : ""}><i class="bi bi-${icon}"></i><span>${label}</span></a>`,
  )
  .join("");
document.querySelector("#pageCrumb").textContent =
  nav.querySelector("[aria-current='page'] span")?.textContent || "Overview";
document.querySelector("#menuToggle").addEventListener("click", () => {
  document.querySelector("#sidebar").classList.add("open");
  document.querySelector("#sidebarScrim").classList.add("open");
});
document.querySelector("#sidebarScrim").addEventListener("click", () => {
  document.querySelector("#sidebar").classList.remove("open");
  document.querySelector("#sidebarScrim").classList.remove("open");
});
nav.querySelectorAll("a").forEach((link) =>
  link.addEventListener("click", () => {
    document.querySelector("#sidebar").classList.remove("open");
    document.querySelector("#sidebarScrim").classList.remove("open");
  }),
);
document.querySelector("#logoutButton").addEventListener("click", async () => {
  const result = await Swal.fire({
    title: "Sign out?",
    text: "Are you sure you want to sign out of your account?",
    icon: "question",
    showCancelButton: true,
    confirmButtonText: "Sign out",
    cancelButtonText: "Stay signed in",
    confirmButtonColor: "#dc3545",
    reverseButtons: true,
  });
  if (result.isConfirmed) {
    try {
      await request("/auth/logout", { method: "POST" });
    } catch (error) {
      // Always clear local credentials. If the API is unavailable, the
      // server-side refresh token will expire according to its normal TTL.
      console.error("Could not revoke the server refresh token:", error);
    }
    clearAuthState();
    location.replace("../../index.html");
  }
});
resolveComponentsReady();
