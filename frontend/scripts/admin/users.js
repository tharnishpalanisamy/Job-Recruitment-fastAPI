import { request } from "../core/api.js";
import { requireRole } from "../core/guards.js";
import { setCurrentUser } from "../core/authStore.js";

const pageSize = 20;
let page = 0;
let search = "";
let roleFilter = "";
let statusFilter = "";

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

function formatRole(value) {
  return String(value)
    .replaceAll("_", " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function makeRoleSelect(person) {
  const select = document.createElement("select");
  select.className = "form-select form-select-sm";
  select.setAttribute("aria-label", `Change role for ${person.username}`);
  ["user", "job_seeker", "recruiter", "admin"].forEach((role) => {
    const option = document.createElement("option");
    option.value = role;
    option.textContent = formatRole(role);
    option.selected = role === person.role;
    select.appendChild(option);
  });
  select.addEventListener("change", async () => {
    select.disabled = true;
    try {
      await request(`/admin/users/${person.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role: select.value }),
      });
      await loadUsers();
    } catch (error) {
      showError(error);
      select.value = person.role;
      select.disabled = false;
    }
  });
  return select;
}

function makeUserRow(person, currentAdminId) {
  const row = document.createElement("tr");
  const name = document.createElement("td");
  name.textContent = person.is_deleted ? "Deleted applicant" : person.username;
  row.appendChild(name);
  const email = document.createElement("td");
  email.textContent = person.is_deleted ? "Removed" : person.email;
  row.appendChild(email);
  const role = document.createElement("td");
  role.textContent = person.is_deleted ? "Job seeker (deleted)" : "";
  if (!person.is_deleted) role.appendChild(makeRoleSelect(person));
  row.appendChild(role);

  const account = document.createElement("td");
  const active = document.createElement("button");
  active.type = "button";
  active.className = `btn btn-sm ${person.is_active ? "btn-outline-warning" : "btn-outline-success"}`;
  active.textContent = person.is_active ? "Deactivate" : "Restore";
  const isCurrentAdmin = person.id === currentAdminId;
  if ((isCurrentAdmin && person.is_active) || person.is_deleted) {
    active.disabled = true;
    active.title = "You cannot deactivate your own account";
    active.setAttribute("aria-label", "You cannot deactivate your own account");
  }
  active.addEventListener("click", async () => {
    if (person.is_active) {
      const result = await Swal.fire({
        title: "Deactivate this account?",
        text: "This account will be deactivated and the user will lose access until it is restored.",
        icon: "warning",
        showCancelButton: true,
        confirmButtonText: "Deactivate",
        cancelButtonText: "Cancel",
        confirmButtonColor: "#dc3545",
        reverseButtons: true,
      });
      if (!result.isConfirmed) return;
    }
    active.disabled = true;
    try {
      if (person.role === "job_seeker") {
        await request(`/admin/job-seekers/${person.id}/${person.is_active ? "deactivate" : "restore"}`, { method: "POST" });
      } else {
        await request(`/admin/users/${person.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ is_active: !person.is_active }),
        });
      }
      await Swal.fire({
        title: person.is_active ? "Account deactivated" : "Account restored",
        icon: "success",
        timer: 1600,
        showConfirmButton: false,
      });
      await loadUsers();
    } catch (error) {
      showError(error);
      active.disabled = false;
    }
  });
  const status = document.createElement("span");
  status.className = `badge ${person.is_deleted ? "text-bg-secondary" : person.is_active ? "text-bg-success" : "text-bg-warning"} ms-2`;
  status.textContent = person.is_deleted ? "Deleted" : person.is_active ? "Active" : "Deactivated";
  account.append(active, status);
  row.appendChild(account);

  const created = document.createElement("td");
  created.textContent = formatDate(person.created_at);
  row.appendChild(created);
  const actions = document.createElement("td");
  const remove = document.createElement("button");
  remove.type = "button";
  remove.className = "btn btn-sm btn-outline-danger";
  remove.textContent = "Delete";
  remove.disabled = person.id === currentAdminId || person.role !== "job_seeker" || person.is_deleted;
  if (remove.disabled) {
    remove.classList.add("restricted-action");
    remove.title = person.is_deleted
      ? "Deleted accounts cannot be deleted again"
      : person.id === currentAdminId
        ? "You cannot delete your own account"
        : "Only job seeker accounts can be deleted here";
    remove.setAttribute("aria-label", remove.title);
  }
  remove.addEventListener("click", async () => {
    const result = await Swal.fire({
      title: "Anonymize and delete this job seeker?",
      text: "This permanently deletes the job seeker's account. Their personal details and saved resumes will be removed. Their applications will remain, but won't show who submitted them. This cannot be undone.",
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: "Delete account",
      cancelButtonText: "Cancel",
      confirmButtonColor: "#dc3545",
      reverseButtons: true,
    });
    if (!result.isConfirmed) return;
    remove.disabled = true;
    try {
      await request(`/admin/job-seekers/${person.id}`, { method: "DELETE" });
      await Swal.fire({
        title: "Account deleted",
        icon: "success",
        timer: 1600,
        showConfirmButton: false,
      });
      await loadUsers();
    } catch (error) {
      await Swal.fire({
        title: "Could not delete account",
        text: error.message || "Please try again.",
        icon: "error",
      });
      remove.disabled = false;
    }
  });
  actions.appendChild(remove);
  row.appendChild(actions);
  return row;
}

function showError(error) {
  const alert = document.querySelector("#usersError");
  alert.textContent = error.message || "Could not load user accounts.";
  alert.hidden = false;
}

function renderUsers(users, adminId) {
  const body = document.querySelector("#userRows");
  body.replaceChildren();
  document.querySelector("#usersEmpty").hidden = users.length > 0;
  document.querySelector("#usersTable").hidden = users.length === 0;
  users.forEach((person) => body.appendChild(makeUserRow(person, adminId)));
  document.querySelector("#userPageSummary").textContent =
    `Page ${page + 1} · ${users.length} records`;
  document.querySelector("#previousUsers").disabled = page === 0;
  document.querySelector("#nextUsers").disabled = users.length < pageSize;
}

async function loadUsers() {
  const alert = document.querySelector("#usersError");
  alert.hidden = true;
  const query = new URLSearchParams({
    limit: String(pageSize),
    offset: String(page * pageSize),
  });
  if (search) query.set("search", search);
  if (roleFilter) query.set("role", roleFilter);
  if (statusFilter) query.set("is_active", statusFilter);
  try {
    const users = await request(`/admin/users?${query}`);
    renderUsers(
      Array.isArray(users) ? users : [],
      Number(document.body.dataset.currentAdminId),
    );
  } catch (error) {
    showError(error);
  }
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
  document.body.dataset.currentAdminId = String(user.id);
  showUser(user);

  const searchField = document.querySelector("#userSearch");
  const roleField = document.querySelector("#userRoleFilter");
  const statusField = document.querySelector("#userStatusFilter");
  roleField.addEventListener("change", () => {
    roleFilter = roleField.value;
    page = 0;
    loadUsers();
  });
  statusField.addEventListener("change", () => {
    statusFilter = statusField.value;
    page = 0;
    loadUsers();
  });
  document.querySelector("#userFilters").addEventListener("submit", (event) => {
    event.preventDefault();
    search = searchField.value.trim();
    roleFilter = roleField.value;
    statusFilter = statusField.value;
    page = 0;
    loadUsers();
  });
  document.querySelector("#previousUsers").addEventListener("click", () => {
    if (page > 0) {
      page -= 1;
      loadUsers();
    }
  });
  document.querySelector("#nextUsers").addEventListener("click", () => {
    page += 1;
    loadUsers();
  });
  document.querySelector("#createAdminUser").addEventListener("click", () => {
    document.querySelector("#newUserForm").reset();
    document.querySelector("#newUserError").hidden = true;
    bootstrap.Modal.getOrCreateInstance(
      document.querySelector("#newUserModal"),
    ).show();
  });
  document
    .querySelector("#newUserForm")
    .addEventListener("submit", async (event) => {
      event.preventDefault();
      const button = document.querySelector("#newUserSubmit");
      button.disabled = true;
      document.querySelector("#newUserError").hidden = true;
      const payload = Object.fromEntries(
        new FormData(event.currentTarget).entries(),
      );
      try {
        await request("/admin/users", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        bootstrap.Modal.getInstance(
          document.querySelector("#newUserModal"),
        ).hide();
        await loadUsers();
      } catch (error) {
        document.querySelector("#newUserError").textContent =
          error.message || "Could not create this account.";
        document.querySelector("#newUserError").hidden = false;
      } finally {
        button.disabled = false;
      }
    });
  await loadUsers();
}

startPage().catch(showError);
