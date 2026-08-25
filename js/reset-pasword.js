(function () {
  "use strict";

  var yearEl = document.getElementById("year");
  var form = document.getElementById("resetForm");
  var messageEl = document.getElementById("resetMessage");
  var subEl = document.getElementById("resetSub");
  var submitBtn = document.getElementById("resetSubmitBtn");

  if (yearEl) {
    yearEl.textContent = String(new Date().getFullYear());
  }

  var params = new URLSearchParams(window.location.search);
  var token = params.get("token") || "";

  if (!token) {
    if (form) form.hidden = true;
    if (subEl) subEl.textContent = "";
    if (messageEl) {
      messageEl.textContent =
        "This reset link is missing a token. Please use the link from your email, or request a new one.";
    }
  }

  if (form) {
    form.addEventListener("submit", async function (e) {
      e.preventDefault();

      if (!form.checkValidity()) {
        form.reportValidity();
        return;
      }

      var p1 = document.getElementById("newPassword");
      var p2 = document.getElementById("newPassword2");

      if (p1.value !== p2.value) {
        p2.setCustomValidity("Passwords do not match.");
        form.reportValidity();
        p2.setCustomValidity("");
        return;
      }

      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = "Resetting…";
      }
      if (messageEl) messageEl.textContent = "";

      try {
        var res = await travelAIFetch("/auth/reset-password/", {
          method: "POST",
          body: JSON.stringify({ token: token, new_password: p1.value })
        });

        var data = res.data || {};

        if (!res.ok) {
          if (messageEl) {
            messageEl.textContent = data.error || "Could not reset password. The link may have expired — request a new one.";
          }
          return;
        }

        if (messageEl) {
          messageEl.textContent = "Password reset successfully! Redirecting to login…";
        }
        form.hidden = true;
        setTimeout(function () {
          window.location.href = "login.html";
        }, 2000);
      } catch (err) {
        if (messageEl) {
          messageEl.textContent = explainTravelAIFetchError(err);
        }
      } finally {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = "Reset password";
        }
      }
    });
  }
})();