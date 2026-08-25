(function () {
  "use strict";

  var STORAGE_NAME = "travelai_display_name";
  var TOKEN_KEY = "travelai_token";

  var menuToggle = document.getElementById("menuToggle");
  var navClose = document.getElementById("navClose");
  var navDrawer = document.getElementById("navDrawer");
  var navOverlay = document.getElementById("navOverlay");
  var yearEl = document.getElementById("year");
  var registerForm = document.getElementById("registerForm");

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

  if (registerForm) {
    registerForm.addEventListener("submit", async function (e) {
      e.preventDefault();
      if (!registerForm.checkValidity()) {
        registerForm.reportValidity();
        return;
      }
      var p1 = document.getElementById("regPassword");
      var p2 = document.getElementById("regPassword2");
      if (p1 && p2 && p1.value !== p2.value) {
        p2.setCustomValidity("Passwords do not match.");
        registerForm.reportValidity();
        p2.setCustomValidity("");
        return;
      }
      var nameInput = document.getElementById("regName");
      var payload = {
        name: nameInput ? nameInput.value.trim() : "",
        email: document.getElementById("regEmail").value.trim(),
        password: p1.value
      };

      try {
          var res = await travelAIFetch("/auth/register/", {
          method: "POST",
          body: JSON.stringify(payload)
        });
        var data = res.data;
        if (!res.ok) {
          alert((data && data.error) || "Registration failed (HTTP " + res.status + ").");
          return;
        }
        localStorage.setItem(STORAGE_NAME, data.user.name || payload.name);
        localStorage.setItem(TOKEN_KEY, data.token);
        window.location.href = "travel-profile.html";
      } catch (err) {
        alert(explainTravelAIFetchError(err));
      }
    });
  }

    if (typeof initGoogleButton === "function") {
    initGoogleButton("googleButtonContainer", "travel-profile.html");
  }
})();
