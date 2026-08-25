(function () {
  "use strict";

  var FEEDBACK_KEY = "travelai_feedback";
  var TOKEN_KEY = "travelai_token";
  var form = document.getElementById("feedbackForm");
  var status = document.getElementById("feedbackStatus");

  if (!form || !status) return;

  form.addEventListener("submit", async function (event) {
    event.preventDefault();

    var payload = {
      id: Date.now(),
      name: document.getElementById("fbName").value.trim(),
      email: document.getElementById("fbEmail").value.trim(),
      type: document.getElementById("fbType").value,
      message: document.getElementById("fbMessage").value.trim(),
      createdAt: new Date().toISOString()
    };

    var feedback = [];
    try {
      var raw = localStorage.getItem(FEEDBACK_KEY);
      feedback = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(feedback)) feedback = [];
    } catch (err) {
      feedback = [];
    }

    feedback.unshift(payload);
    localStorage.setItem(FEEDBACK_KEY, JSON.stringify(feedback));
    try {
      var token = localStorage.getItem(TOKEN_KEY) || "";
      await travelAIFetch("/api/feedback/", {
        method: "POST",
        headers: { Authorization: token ? "Bearer " + token : "" },
        body: JSON.stringify(payload)
      });
    } catch (err) {
      /* local fallback exists */
    }
    form.reset();
    status.textContent = "Thanks! Your feedback has been submitted.";
  });
})();
