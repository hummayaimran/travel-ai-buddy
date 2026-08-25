(function () {
  "use strict";

  var STORAGE_KEY = "travelai_profile";
  var TOKEN_KEY = "travelai_token";

  var menuToggle = document.getElementById("menuToggle");
  var navClose = document.getElementById("navClose");
  var navDrawer = document.getElementById("navDrawer");
  var navOverlay = document.getElementById("navOverlay");
  var yearEl = document.getElementById("year");

  var currentStep = 1;
  var state = {
    styles: [],
    budget: "",
    regions: [],
    duration: "",
  };

  var stepLabel = document.getElementById("stepLabel");
  var progressBar = document.getElementById("progressBar");
  var panels = document.querySelectorAll(".profile-step-panel");
  var btnBack = document.getElementById("btnBack");
  var btnNext = document.getElementById("btnNext");
  var formError = document.getElementById("formError");
  var summaryBody = document.getElementById("summaryBody");
  var regionInput = document.getElementById("regionCustomInput");
  var btnAddRegion = document.getElementById("btnAddRegion");
  var regionListEl = document.getElementById("regionList");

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

  if (menuToggle) menuToggle.addEventListener("click", function () {
    if (menuToggle.getAttribute("aria-expanded") === "true") closeNav();
    else openNav();
  });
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

  if (yearEl) yearEl.textContent = String(new Date().getFullYear());

  async function loadProfile() {
    var token = localStorage.getItem(TOKEN_KEY) || "";
    if (token) {
      try {
        var res = await travelAIFetch("/profile/", {
          headers: { Authorization: "Bearer " + token }
        });
        if (res.ok) {
          var apiData = res.data;
          if (apiData.profile) {
            state.styles = Array.isArray(apiData.profile.styles) ? apiData.profile.styles.slice() : [];
            state.budget = apiData.profile.budget || "";
            state.regions = Array.isArray(apiData.profile.regions) ? apiData.profile.regions.slice() : [];
            state.duration = apiData.profile.duration || "";
            return;
          }
        }
      } catch (err) {
        /* fallback local */
      }
    }
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      var data = JSON.parse(raw);
      if (Array.isArray(data.styles)) state.styles = data.styles.slice();
      if (typeof data.budget === "string") state.budget = data.budget;
      if (Array.isArray(data.regions)) state.regions = data.regions.slice();
      if (typeof data.duration === "string") state.duration = data.duration;
    } catch (err) {
      /* ignore */
    }
  }

  function hideError() {
    if (formError) {
      formError.hidden = true;
      formError.textContent = "";
    }
  }

  function showError(msg) {
    if (!formError) return;
    formError.textContent = msg;
    formError.hidden = false;
  }

  function syncStyleToggles() {
    document.querySelectorAll(".style-toggle").forEach(function (btn) {
      var v = btn.getAttribute("data-value");
      btn.classList.toggle("is-selected", state.styles.indexOf(v) !== -1);
      btn.setAttribute("aria-pressed", state.styles.indexOf(v) !== -1 ? "true" : "false");
    });
  }

  function syncBudgetRadios() {
    document.querySelectorAll('input[name="budget"]').forEach(function (r) {
      r.checked = r.value === state.budget;
    });
  }

  function syncDurationRadios() {
    document.querySelectorAll('input[name="duration"]').forEach(function (r) {
      r.checked = r.value === state.duration;
    });
    syncDurationVisual();
  }

  function syncDurationVisual() {
    document.querySelectorAll(".duration-option").forEach(function (lab) {
      var inp = lab.querySelector('input[name="duration"]');
      if (inp) lab.classList.toggle("is-selected", inp.checked);
    });
  }

  document.querySelectorAll('input[name="duration"]').forEach(function (inp) {
    inp.addEventListener("change", syncDurationVisual);
  });

  function syncRegionPresets() {
    document.querySelectorAll(".region-preset").forEach(function (btn) {
      var v = btn.getAttribute("data-value");
      btn.classList.toggle("is-selected", state.regions.indexOf(v) !== -1);
    });
  }

  function renderRegionTags() {
    if (!regionListEl) return;
    regionListEl.innerHTML = "";
    state.regions.forEach(function (tag) {
      var span = document.createElement("span");
      span.className = "region-tag";
      span.appendChild(document.createTextNode(tag));
      var rm = document.createElement("button");
      rm.type = "button";
      rm.setAttribute("aria-label", "Remove " + tag);
      rm.appendChild(document.createTextNode("×"));
      rm.addEventListener("click", function () {
        state.regions = state.regions.filter(function (x) {
          return x !== tag;
        });
        syncRegionPresets();
        renderRegionTags();
      });
      span.appendChild(rm);
      regionListEl.appendChild(span);
    });
  }

  function collectStep1FromUI() {
    state.budget = "";
    document.querySelectorAll('input[name="budget"]').forEach(function (r) {
      if (r.checked) state.budget = r.value;
    });
  }

  function collectStep2FromUI() {
    state.duration = "";
    document.querySelectorAll('input[name="duration"]').forEach(function (r) {
      if (r.checked) state.duration = r.value;
    });
  }

  function validateStep1() {
    collectStep1FromUI();
    if (state.styles.length === 0) {
      showError("Choose at least one travel style.");
      return false;
    }
    if (!state.budget) {
      showError("Select a budget range.");
      return false;
    }
    return true;
  }

  function validateStep2() {
    collectStep2FromUI();
    if (state.regions.length === 0) {
      showError("Add at least one region or tap “Open to anywhere”.");
      return false;
    }
    if (!state.duration) {
      showError("Select how long you usually travel.");
      return false;
    }
    return true;
  }

  function setStep(n) {
    currentStep = n;
    hideError();
    panels.forEach(function (p) {
      var s = parseInt(p.getAttribute("data-step"), 10);
      p.hidden = s !== n;
    });
    if (stepLabel) {
      var titles = ["", "Style & budget", "Regions & duration", "Review & save"];
      stepLabel.textContent = "Step " + n + " of 3 — " + titles[n];
    }
    if (progressBar) {
      progressBar.style.width = n === 1 ? "33.33%" : n === 2 ? "66.66%" : "100%";
    }
    if (btnBack) {
      btnBack.classList.toggle("btn-back-hidden", n === 1);
    }
    if (btnNext) {
      btnNext.textContent = n === 3 ? "Save profile" : "Continue";
    }
    if (n === 3) renderSummary();
  }

  function labelBudget(b) {
    var map = { economy: "Economy", standard: "Standard", premium: "Premium" };
    return map[b] || b;
  }

  function labelDuration(d) {
    var map = {
      weekend: "Weekend (2–3 days)",
      long_weekend: "Long weekend (3–4 days)",
      one_week: "About one week",
      two_weeks: "Two weeks",
      extended: "More than two weeks",
    };
    return map[d] || d;
  }

  function renderSummary() {
    if (!summaryBody) return;
    var lines = [];
    lines.push("<div><strong>Styles</strong> " + (state.styles.length ? state.styles.join(", ") : "—") + "</div>");
    lines.push("<div><strong>Budget</strong> " + labelBudget(state.budget) + "</div>");
    lines.push("<div><strong>Regions</strong> " + state.regions.join(", ") + "</div>");
    lines.push("<div><strong>Duration</strong> " + labelDuration(state.duration) + "</div>");
    summaryBody.innerHTML = lines.join("");
  }

  document.querySelectorAll(".style-toggle").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var v = btn.getAttribute("data-value");
      var i = state.styles.indexOf(v);
      if (i === -1) state.styles.push(v);
      else state.styles.splice(i, 1);
      syncStyleToggles();
      hideError();
    });
  });

  document.querySelectorAll(".region-preset").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var v = btn.getAttribute("data-value");
      var i = state.regions.indexOf(v);
      if (i === -1) state.regions.push(v);
      else state.regions.splice(i, 1);
      syncRegionPresets();
      renderRegionTags();
      hideError();
    });
  });

  function addCustomRegion() {
    if (!regionInput) return;
    var t = regionInput.value.trim();
    if (!t) return;
    if (state.regions.indexOf(t) === -1) state.regions.push(t);
    regionInput.value = "";
    syncRegionPresets();
    renderRegionTags();
    hideError();
  }

  if (btnAddRegion) btnAddRegion.addEventListener("click", addCustomRegion);
  if (regionInput) {
    regionInput.addEventListener("keydown", function (e) {
      if (e.key === "Enter") {
        e.preventDefault();
        addCustomRegion();
      }
    });
  }

  if (btnBack) {
    btnBack.addEventListener("click", function () {
      if (currentStep > 1) setStep(currentStep - 1);
    });
  }

    if (btnNext) {
    btnNext.addEventListener("click", async function () {
      if (currentStep === 1) {
        if (!validateStep1()) return;
        setStep(2);
        return;
      }
      if (currentStep === 2) {
        if (!validateStep2()) return;
        setStep(3);
        return;
      }
      if (currentStep === 3) {
        var payload = {
          styles: state.styles,
          budget: state.budget,
          regions: state.regions,
          duration: state.duration
        };
        try {
          localStorage.setItem(
            STORAGE_KEY,
            JSON.stringify({
              styles: state.styles,
              budget: state.budget,
              regions: state.regions,
              duration: state.duration,
              updatedAt: new Date().toISOString(),
            })
          );
      var token = localStorage.getItem(TOKEN_KEY) || "";
      if (token) {
      var profileSaveRes = await travelAIFetch("/profile/", {
        method: "PUT",
        headers: { Authorization: "Bearer " + token },
        body: JSON.stringify(payload)
      });
      if (!profileSaveRes.ok) {
        showError("Saved locally, but could not sync to your account (HTTP " + profileSaveRes.status + ").");
        return;
      }
    }
        } 
        catch (err) {
          showError("Could not save locally. Check storage permissions.");
          return;
        }
        alert("Profile saved.");
        window.location.href = "home.html";
      }
    });
  }

  (async function init() {
    await loadProfile();
    syncStyleToggles();
    syncBudgetRadios();
    syncDurationRadios();
    syncRegionPresets();
    renderRegionTags();
    setStep(1);
  })();
})();
