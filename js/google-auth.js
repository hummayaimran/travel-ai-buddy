(function (global) {
  "use strict";

  var GOOGLE_CLIENT_ID = "345231865260-4133ph3064fbllnrc042q42ljb5uubjp.apps.googleusercontent.com";
  var TOKEN_KEY = "travelai_token";
  var NAME_KEY = "travelai_display_name";

  async function handleGoogleCredential(response, redirectTo) {
    try {
      var wrap = await travelAIFetch("auth/google/", {
        method: "POST",
        body: JSON.stringify({ credential: response.credential })
      });
      var data = wrap.data || {};
      if (!wrap.ok) {
        alert((data && data.error) || "Google sign-in failed.");
        return;
      }
      localStorage.setItem(TOKEN_KEY, data.token);
      if (data.user && data.user.name) {
        localStorage.setItem(NAME_KEY, data.user.name);
      }
      window.location.href = redirectTo || "user-dashboard.html";
    } catch (err) {
      alert(typeof explainTravelAIFetchError === "function" ? explainTravelAIFetchError(err) : String(err));
    }
  }

  function initGoogleButton(containerId, redirectTo) {
    if (typeof google === "undefined" || !google.accounts || !google.accounts.id) {
      console.error("Google Identity Services script did not load.");
      return;
    }

    google.accounts.id.initialize({
      client_id: GOOGLE_CLIENT_ID,
      callback: function (response) {
        handleGoogleCredential(response, redirectTo);
      }
    });

    var container = document.getElementById(containerId);
    if (!container) return;

    google.accounts.id.renderButton(container, {
      theme: "outline",
      size: "large",
      shape: "pill",
      text: "continue_with",
      width: 320
    });
  }

  global.initGoogleButton = initGoogleButton;
})(typeof window !== "undefined" ? window : globalThis);