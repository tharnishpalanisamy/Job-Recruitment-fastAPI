import { BASE_URL } from "./api.js";
import { setCurrentUser, setAccessToken } from "./authStore.js";
import { restoreSession } from "./authGuard.js";
const loginButton = document.getElementById("loginSubmit");
const signupButton = document.getElementById("signupSubmit");
const loginForm = document.getElementById("loginForm");
const signupForm = document.getElementById("signupForm");

function showAuthToast(type, message) {
  if (typeof toastr !== "undefined") {
    toastr[type](message);
  }
}

//try restoring the existing session
const hasSession = localStorage.getItem("hasSession") === "true";
if (hasSession) {
  restoreSession(); 
  console.log('hi');
  
}

//toastr
toastr.options = {
  closeButton: true,
  progressBar: true,
  positionClass: "toast-bottom-right",
  timeOut: 3000,
  preventDuplicates: true,
};

//regex
const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
const passwordRegex =
  /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,}$/;
const usernameRegex = /^[a-zA-Z0-9_]{3,20}$/;
// login
const loginEmail = document.getElementById("loginEmail");
const loginPassword = document.getElementById("loginPassword");
async function login(event) {
  event.preventDefault();
  const email = loginEmail.value.trim();
  const password = loginPassword.value;

  if (!emailRegex.test(email)) {
    showAuthToast("error", "Enter a valid email address.");
    return;
  }
  if (!passwordRegex.test(password)) {
    showAuthToast(
      "error",
      "Password must be at least 8 characters and include uppercase, lowercase, number, and special character.",
    );
    return;
  }

  loginButton.disabled = true;
  try {
    const response = await fetch(`${BASE_URL}/auth/login`, {
      method: "POST",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        email: email,
        password: password,
      }),
    });

    const data = await response.json();
    if (!response.ok) {
      showAuthToast(
        "error",
        data.detail || "Login failed. Check your email and password.",
      );
      return;
    } else {
      showAuthToast("success", "Login successful.");
    }
    console.log(data);
    setAccessToken(data.access_token);
    setCurrentUser(data.user);
    localStorage.setItem("hasSession", "true");
    return data;
  } catch (error) {
    showAuthToast("error", "Could not reach the server. Please try again.");
  } finally {
    loginButton.disabled = false;
  }
}

loginForm.addEventListener("submit", async (event) => {
  await login(event);
});

//signup
const signupUsername = document.getElementById("signupUsername");
const signupEmail = document.getElementById("signupEmail");
const signupPassword = document.getElementById("signupPassword");
const signupConfirmPassword = document.getElementById("signupConfirmPassword");

async function signup(event) {
  event.preventDefault();

  const username = signupUsername.value.trim();
  const email = signupEmail.value.trim();
  const password = signupPassword.value;
  const confirmPassword = signupConfirmPassword.value;

  if (!usernameRegex.test(username)) {
    showAuthToast(
      "error",
      "Username must be 3-20 characters and contain only letters, numbers, or underscores.",
    );
    return;
  }

  if (!emailRegex.test(email)) {
    showAuthToast("error", "Enter a valid email address.");
    return;
  }

  if (!passwordRegex.test(password)) {
    showAuthToast(
      "error",
      "Password must be at least 8 characters and include uppercase, lowercase, number, and special character.",
    );
    return;
  }

  if (password !== confirmPassword) {
    showAuthToast("error", "Passwords do not match.");
    return;
  }

  try {
    signupButton.disabled = true;

    const response = await fetch(`${BASE_URL}/auth/signup`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        username,
        email,
        password,
      }),
    });

    const data = await response.json();

    if (!response.ok) {
      showAuthToast(
        "error",
        data.detail || "Account creation failed. Please try again.",
      );
      return;
    }

    showAuthToast(
      "success",
      "Account created successfully. You can now log in.",
    );

    signupForm.reset();
  } catch (error) {
    showAuthToast("error", "Could not reach the server. Please try again.");
  } finally {
    signupButton.disabled = false;
  }
}

signupForm.addEventListener("submit", signup);
