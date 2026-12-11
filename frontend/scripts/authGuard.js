import { BASE_URL } from "./api.js";

import {
  setAccessToken,
  setCurrentUser,
  clearAuthState,
} from "./auth-state.js";

export async function restoreSession() {
  if (localStorage.getItem("has_session") !== "true") {
    return false;
  }

  try {
    const response = await fetch(`${BASE_URL}/auth/refresh`, {
      method: "POST",
      credentials: "include",
    });

    if (response.status === 401 || response.status === 403) {
      clearAuthState();
      return false;
    }

    if (!response.ok) {
      throw new Error("Session restoration failed");
    }

    const data = await response.json();

    if (!data.access_token) {
      throw new Error("Missing access token");
    }

    setAccessToken(data.access_token);

    if (data.user) {
      setCurrentUser(data.user);
    }

    return true;
  } catch (error) {
    console.error(error);
    throw error;
  }
}
