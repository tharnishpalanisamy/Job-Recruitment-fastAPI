import { request } from "../core/api.js";
import { requireRole } from "../core/guards.js";
import { setCurrentUser } from "../core/authStore.js";

function displayAccount(user) {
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
  document.querySelector("#accountUsername").textContent = user.username || "—";
  document.querySelector("#accountEmail").textContent = user.email || "—";
  document.querySelector("#accountRole").textContent = "Admin";
}

async function startPage() {
  await window.hiretrackComponentsReady;
  const storedUser = requireRole(["admin"]);
  if (!storedUser) return;
  const user = await request("/auth/me");
  if (user.role !== "admin") {
    location.replace("../../index.html");
    return;
  }
  setCurrentUser(user);
  displayAccount(user);
}

startPage().catch((error) => {
  const alert = document.querySelector("#profileError");
  if (alert) {
    alert.textContent = error.message || "Could not load your profile.";
    alert.hidden = false;
  }
});
