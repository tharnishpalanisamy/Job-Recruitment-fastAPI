import { request } from "../core/api.js";
import { requireRole } from "../core/guards.js";
import { setCurrentUser } from "../core/authStore.js";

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

function addCell(row, value) {
  const cell = document.createElement("td");
  cell.textContent = value ?? "—";
  row.appendChild(cell);
}

async function loadAuditLogs() {
  const error = document.querySelector("#auditError");
  error.hidden = true;
  try {
    const logs = await request("/admin/audit-logs?limit=50&offset=0");
    const body = document.querySelector("#auditRows");
    body.replaceChildren();
    document.querySelector("#auditEmpty").hidden = logs.length > 0;
    document.querySelector("#auditTable").hidden = logs.length === 0;
    logs.forEach((entry) => {
      const row = document.createElement("tr");
      const date = entry.created_at
        ? new Date(entry.created_at).toLocaleString()
        : "—";
      addCell(row, date);
      addCell(row, entry.admin_id == null ? "Removed" : `#${entry.admin_id}`);
      addCell(row, entry.action);
      addCell(
        row,
        `${entry.entity_type || "Record"} #${entry.entity_id ?? "—"}`,
      );
      const details = document.createElement("td");
      const code = document.createElement("code");
      code.textContent = JSON.stringify(entry.details ?? {});
      details.appendChild(code);
      row.appendChild(details);
      body.appendChild(row);
    });
  } catch (requestError) {
    error.textContent = requestError.message || "Could not load audit history.";
    error.hidden = false;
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
  showUser(user);
  document
    .querySelector("#retryAudit")
    .addEventListener("click", loadAuditLogs);
  await loadAuditLogs();
}

startPage().catch((error) => {
  const alert = document.querySelector("#auditError");
  if (alert) {
    alert.textContent = error.message || "Could not load audit history.";
    alert.hidden = false;
  }
});
