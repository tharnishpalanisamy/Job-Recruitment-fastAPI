import {
  getAccessToken,
  setAccessToken,
  setCurrentUser,
  clearAuthState,
} from "./auth-state.js";

export const BASE_URL = "http://127.0.0.1:8000/api/v1";

let refreshPromise = null;

async function refreshAccessToken(failedToken) {
  const currentToken = getAccessToken();

  if (currentToken && currentToken !== failedToken) {
    return currentToken;
  }

  // Share one refresh request across simultaneous 401 responses.
  if (!refreshPromise) {
    refreshPromise = (async () => {
      try {
        const response = await fetch(`${BASE_URL}/auth/refresh`, {
          method: "POST",
          credentials: "include",
        });

        if (response.status === 401 || response.status === 403) {
          clearAuthState();
          window.location.replace("/frontend/index.html");
          return null;
        }

        if (!response.ok) {
          throw new Error("Unable to refresh access token");
        }

        const data = await response.json();

        if (!data.access_token) {
          throw new Error("Access token missing from refresh response");
        }

        setAccessToken(data.access_token);

        if (data.user) {
          setCurrentUser(data.user);
        }

        return data.access_token;
      } finally {
        refreshPromise = null;
      }
    })();
  }

  return refreshPromise;
}

// Centralized API request function
export async function apiRequest(endpoint, options = {}) {
  const token = getAccessToken();

  const makeRequest = (accessToken) => {
    const headers = new Headers(options.headers || {});

    if (accessToken) {
      headers.set("Authorization", `Bearer ${accessToken}`);
    }

    return fetch(`${BASE_URL}${endpoint}`, {
      ...options,
      headers,
      credentials: "include",
    });
  };

  // First request
  const response = await makeRequest(token);

  const isAuthEndpoint = [
    "/auth/login",
    "/auth/signup",
    "/auth/refresh",
  ].includes(endpoint);

  if (response.status !== 401 || isAuthEndpoint) {
    return response;
  }

  const newToken = await refreshAccessToken(token);

  if (!newToken) {
    return response;
  }

  return makeRequest(newToken);
}
