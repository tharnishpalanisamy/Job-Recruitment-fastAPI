(() => {
  // Override this when the API is hosted separately, e.g. window.HIRETRACK_API_URL.
  const apiBase = (
    window.HIRETRACK_API_URL || "http://127.0.0.1:8000/api/v1"
  ).replace(/\/$/, "");

  const showMessage = (element, message, type) => {
    element.textContent = message;
    element.className = `alert alert-${type}`;
  };

  const responseMessage = async (response) => {
    const data = await response.json().catch(() => ({}));
    if (Array.isArray(data.detail)) {
      return data.detail.map((item) => item.msg).join(" ");
    }
    return (
      data.detail || data.message || "Something went wrong. Please try again."
    );
  };

  const handleSubmit = (
    form,
    endpoint,
    submitButton,
    messageBox,
    onSuccess,
  ) => {
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      messageBox.classList.add("d-none");
      if (!form.reportValidity()) return;

      const payload = Object.fromEntries(new FormData(form).entries());
      submitButton.disabled = true;
      const originalText = submitButton.textContent;
      submitButton.textContent = "Please wait…";

      try {
        const response = await fetch(`${apiBase}/auth/${endpoint}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });

        if (!response.ok) {
          showMessage(messageBox, await responseMessage(response), "danger");
          return;
        }

        const result = await response.json().catch(() => ({}));
        onSuccess(result);
      } catch (error) {
        showMessage(
          messageBox,
          "Unable to reach the server. Check your connection and try again.",
          "danger",
        );
      } finally {
        submitButton.disabled = false;
        submitButton.textContent = originalText;
      }
    });
  };

  const loginForm = document.getElementById("loginForm");
  const signupForm = document.getElementById("signupForm");
  if (!loginForm || !signupForm) return;

  handleSubmit(
    loginForm,
    "login",
    document.getElementById("loginSubmit"),
    document.getElementById("loginMessage"),
    (result) => {
      if (result.access_token)
        localStorage.setItem("access_token", result.access_token);
      if (result.refresh_token)
        localStorage.setItem("refresh_token", result.refresh_token);
      if (result.user)
        localStorage.setItem("user", JSON.stringify(result.user));
      showMessage(
        document.getElementById("loginMessage"),
        "Login successful.",
        "success",
      );
      window.setTimeout(
        () =>
          bootstrap.Modal.getOrCreateInstance(
            document.getElementById("loginModal"),
          ).hide(),
        800,
      );
    },
  );

  const signupPassword = document.getElementById("signupPassword");
  const signupConfirmPassword = document.getElementById("signupConfirmPassword");
  signupForm.addEventListener(
    "submit",
    (event) => {
      if (signupPassword.value !== signupConfirmPassword.value) {
        event.preventDefault();
        event.stopImmediatePropagation();
        showMessage(
          document.getElementById("signupMessage"),
          "Passwords do not match. Please check them and try again.",
          "danger",
        );
        signupConfirmPassword.focus();
      }
    },
    true,
  );

  handleSubmit(
    signupForm,
    "signup",
    document.getElementById("signupSubmit"),
    document.getElementById("signupMessage"),
    () => {
      showMessage(
        document.getElementById("signupMessage"),
        "Account created. You can now log in.",
        "success",
      );
      signupForm.reset();
      window.setTimeout(() => {
        bootstrap.Modal.getOrCreateInstance(
          document.getElementById("signupModal"),
        ).hide();
        bootstrap.Modal.getOrCreateInstance(
          document.getElementById("loginModal"),
        ).show();
      }, 1000);
    },
  );
})();
