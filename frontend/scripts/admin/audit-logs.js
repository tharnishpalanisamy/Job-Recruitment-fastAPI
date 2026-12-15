import { request } from "../core/api.js";
import { requireRole } from "../core/guards.js";
import { setCurrentUser } from "../core/authStore.js";

function showUser(user) {
  const name = user.username || user.email || "Account";
  document.querySelector("#sideName").textContent = name;
  document.querySelector("#topName").textContent = name;
  document.querySelector("#sideRole").textContent = "Admin";
  document.querySelector("#sideAvatar").textContent = name.slice(0, 1).toUpperCase();
  document.querySelector("#topAvatar").textContent = name.slice(0, 1).toUpperCase();
}

function addCell(row, value) {
  const cell = document.createElement("td");
  cell.textContent = value ?? "—";
  row.appendChild(cell);
}

function humanize(value) {
  return String(value ?? "")
    .split(/[._-]+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

function describeDetails(details) {
  if (!details || typeof details !== "object" || Array.isArray(details)) {
    return "No additional details";
  }
  const { before, after } = details;
  if (before && after && typeof before === "object" && typeof after === "object") {
    const changes = Object.keys(after)
      .filter((key) => before[key] !== after[key])
      .map((key) => `${humanize(key)}: ${humanize(before[key])} → ${humanize(after[key])}`);
    return changes.join(" · ") || "Account updated; submitted values match the existing details.";
  }
  if ("from" in details && "to" in details) {
    return `${humanize(details.from)} → ${humanize(details.to)}`;
  }
  const entries = Object.entries(details).map(([key, value]) => {
    const readable = typeof value === "boolean" ? (value ? "Yes" : "No") : humanize(value);
    return `${humanize(key)}: ${readable}`;
  });
  return entries.join(" · ") || "No extra information was saved for this action.";
}

function actionSummary(entry, affected) {
  const who = affected ? userLabel(affected) : `${humanize(entry.entity_type || "Record")} #${entry.entity_id ?? "—"}`;
  const details = entry.details && typeof entry.details === "object" ? entry.details : {};
  switch (entry.action) {
    case "user.created": return `Created account for ${details.email || who} with the ${humanize(details.role || "user")} role.`;
    case "user.updated": return `Updated account details for ${who}.`;
    case "user.deleted": return `Deleted account ${details.email || who} (${humanize(details.role || "user")}).`;
    case "job_seeker.deactivated": return `Deactivated job seeker account ${who}.`;
    case "job_seeker.restored": return `Restored job seeker account ${who}.`;
    case "job_seeker.deleted": return `Deleted job seeker account ${who}; related applications were anonymized and resumes removed.`;
    case "job.created": return `Created job posting “${details.title || who}”.`;
    case "job.updated": return `Updated job posting “${details.title || who}”.`;
    case "job.deleted": return `Deleted job posting “${details.title || who}”.`;
    case "application.status_changed": return `Changed application status from ${humanize(details.from)} to ${humanize(details.to)}.`;
    default: return `${humanize(entry.action)} for ${who}.`;
  }
}

function userLabel(user) {
  return user?.username || user?.email || (user?.id != null ? `#${user.id}` : null);
}

async function loadUsers() {
  const users = [];
  const pageSize = 100;
  for (let offset = 0; ; offset += pageSize) {
    const page = await request(`/admin/users?limit=${pageSize}&offset=${offset}`);
    users.push(...page);
    if (page.length < pageSize) return users;
  }
}

async function loadAuditLogs() {
  const error = document.querySelector("#auditError");
  error.hidden = true;
  try {
    const [logs, users] = await Promise.all([
      request("/admin/audit-logs?limit=50&offset=0"),
      loadUsers().catch(() => []),
    ]);
    const usersById = new Map(users.map((user) => [user.id, user]));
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
      const admin = entry.admin_id == null ? null : usersById.get(entry.admin_id);
      addCell(
        row,
        admin
          ? userLabel(admin)
          : entry.admin_id == null
            ? "Removed"
            : `#${entry.admin_id}`,
      );
      addCell(row, humanize(entry.action));
      const affected = entry.entity_type === "user" ? usersById.get(entry.entity_id) : null;
      addCell(
        row,
        affected
          ? `${userLabel(affected)} (User)`
          : `${humanize(entry.entity_type || "Record")} #${entry.entity_id ?? "—"}`,
      );
      const details = document.createElement("td");
      const summary = document.createElement("div");
      summary.textContent = actionSummary(entry, affected);
      details.appendChild(summary);
      const detailText = describeDetails(entry.details);
      if (detailText !== "No extra information was saved for this action.") {
        const extra = document.createElement("small");
        extra.textContent = detailText;
        details.appendChild(extra);
      }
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
  document.querySelector("#retryAudit").addEventListener("click", loadAuditLogs);
  await loadAuditLogs();
}

startPage().catch((error) => {
  const alert = document.querySelector("#auditError");
  if (alert) {
    alert.textContent = error.message || "Could not load audit history.";
    alert.hidden = false;
  }
});
