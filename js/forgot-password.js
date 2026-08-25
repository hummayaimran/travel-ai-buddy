(function () {
  "use strict";

  var yearEl = document.getElementById("year");
  var form = document.getElementById("forgotForm");
  var messageEl = document.getElementById("forgotMessage");
  var submitBtn = document.getElementById("forgotSubmitBtn");

  if (yearEl) {
    yearEl.textContent = String(new Date().getFullYear());
  }

  if (form) {
    form.addEventListener("submit", async function (e) {
      e.preventDefault();

      if (!form.checkValidity()) {
        form.reportValidity();
        return;
      }

      var email = document.getElementById("forgotEmail").value.trim();

      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = "Sending…";
      }
      if (messageEl) messageEl.textContent = "";

      try {
        var res = await travelAIFetch("/auth/forgot-password/", {
          method: "POST",
          body: JSON.stringify({ email: email })
        });

        // Backend always returns a generic success message (doesn't reveal
        // whether the email exists) — this is intentional for security.
        if (messageEl) {
          messageEl.textContent =
            "If an account exists for " + email + ", a reset link has been sent. Check your inbox (and spam folder).";
        }
        form.reset();
      } catch (err) {
        if (messageEl) {
          messageEl.textContent = explainTravelAIFetchError(err);
        }
      } finally {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = "Send reset link";
        }
      }
    });
  }
})();