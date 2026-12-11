let accessToken = null;
let currentUser = null;

// Access token
export function setAccessToken(token) {
  accessToken = token;
}

export function getAccessToken() {
  return accessToken;
}

// User information
export function setCurrentUser(user) {
  currentUser = user;
}

export function getCurrentUser() {
  return currentUser;
}

// Clear authentication state
export function clearAuthState() {
  accessToken = null;
  currentUser = null;

  localStorage.removeItem("has_session");
}
