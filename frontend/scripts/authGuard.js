import { BASE_URL } from "./api.js";

import {
  setAccessToken,
  setCurrentUser,
  clearAuthState,
} from "./authStore.js";

export async function restoreSession() {
  if (!sessionStorage.getItem("hiretrackAccessToken")) {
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

    return true;
  } catch (error) {
    console.error(error);
    throw error;
  }
}
