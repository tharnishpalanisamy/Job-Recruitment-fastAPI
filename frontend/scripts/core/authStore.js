let accessToken = sessionStorage.getItem("hiretrackAccessToken");
let currentUser = null;

// Access token
export function setAccessToken(token) {
  accessToken = token;
  if (token) sessionStorage.setItem("hiretrackAccessToken", token);
  else sessionStorage.removeItem("hiretrackAccessToken");
}

export function getAccessToken() {
  return accessToken;
}

// User information
export function setCurrentUser(user) {
  currentUser = user;
  if (user) sessionStorage.setItem("hiretrackUser", JSON.stringify(user));
}

export function getCurrentUser() {
  return currentUser;
}

// Clear authentication state
export function clearAuthState() {
  accessToken = null;
  currentUser = null;

  sessionStorage.removeItem("hiretrackAccessToken");
  sessionStorage.removeItem("hiretrackUser");
}
