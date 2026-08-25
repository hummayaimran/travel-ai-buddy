(function () {
  "use strict";

  var TOKEN_KEY = "travelai_token";
  var NAME_KEY = "travelai_display_name";

  var menuToggle = document.getElementById("menuToggle");
  var navClose = document.getElementById("navClose");
  var navDrawer = document.getElementById("navDrawer");
  var navOverlay = document.getElementById("navOverlay");
  var yearEl = document.getElementById("year");
  var loginForm = document.getElementById("loginForm");

  function openNav() {
    if (!navDrawer || !navOverlay || !menuToggle) return;
    navDrawer.hidden = false;
    navOverlay.hidden = false;
    requestAnimationFrame(function () {
      navDrawer.classList.add("is-open");
      navOverlay.classList.add("is-open");
    });
    menuToggle.setAttribute("aria-expanded", "true");
    document.body.classList.add("nav-open");
  }

  function closeNav() {
    if (!navDrawer || !navOverlay || !menuToggle) return;
    navDrawer.classList.remove("is-open");
    navOverlay.classList.remove("is-open");
    menuToggle.setAttribute("aria-expanded", "false");
    document.body.classList.remove("nav-open");
    function onEnd() {
      navDrawer.hidden = true;
      navOverlay.hidden = true;
      navDrawer.removeEventListener("transitionend", onEnd);
    }
    navDrawer.addEventListener("transitionend", onEnd);
    setTimeout(function () {
      if (!navDrawer.classList.contains("is-open")) {
        navDrawer.hidden = true;
        navOverlay.hidden = true;
      }
    }, 350);
  }

  function toggleNav() {
    if (menuToggle.getAttribute("aria-expanded") === "true") {
      closeNav();
    } else {
      openNav();
    }
  }

  if (menuToggle) menuToggle.addEventListener("click", toggleNav);
  if (navClose) navClose.addEventListener("click", closeNav);
  if (navOverlay) navOverlay.addEventListener("click", closeNav);

  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && menuToggle && menuToggle.getAttribute("aria-expanded") === "true") {
      closeNav();
      menuToggle.focus();
    }
  });

  if (navDrawer) {
    navDrawer.querySelectorAll("a").forEach(function (link) {
      link.addEventListener("click", closeNav);
    });
  }

  if (yearEl) {
    yearEl.textContent = String(new Date().getFullYear());
  }

  if (loginForm) {
    loginForm.addEventListener("submit", async function (e) {
      e.preventDefault();
      if (!loginForm.checkValidity()) {
        loginForm.reportValidity();
        return;
      }
      var payload = {
        email: document.getElementById("loginEmail").value.trim(),
        password: document.getElementById("loginPassword").value
      };
      try {
        var res = await travelAIFetch("/auth/login/", {
          method: "POST",
          body: JSON.stringify(payload)
        });
        var data = res.data;
        if (!res.ok) {
          alert((data && data.error) || "Login failed (HTTP " + res.status + ").");
          return;
        }
        localStorage.setItem(TOKEN_KEY, data.token);
        if (data.user && data.user.name) {
          localStorage.setItem(NAME_KEY, data.user.name);
        }
        window.location.href = "user-dashboard.html";
      } catch (err) {
        alert(explainTravelAIFetchError(err));
      }
    });
  }

    if (typeof initGoogleButton === "function") {
    initGoogleButton("googleButtonContainer", "user-dashboard.html");
  }
})();
