import { getAccessToken, getCurrentUser, clearAuthState } from "./authStore.js";

export function requireRole(roles) {
  const user =
    getCurrentUser() ||
    JSON.parse(sessionStorage.getItem("hiretrackUser") || "null");
  if (!getAccessToken() || !user || !roles.includes(user.role)) {
    clearAuthState();
    window.location.replace("../../index.html");
    return null;
  }
  return user;
}
