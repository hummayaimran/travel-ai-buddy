(function () {
  "use strict";

  var NAME_KEY = "travelai_display_name";
  var PROFILE_KEY = "travelai_profile";
  var PLANS_KEY = "travelai_saved_plans";
  var TOKEN_KEY = "travelai_token";

  var menuToggle = document.getElementById("menuToggle");
  var navClose = document.getElementById("navClose");
  var navDrawer = document.getElementById("navDrawer");
  var navOverlay = document.getElementById("navOverlay");
  var yearEl = document.getElementById("year");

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

  if (menuToggle) {
    menuToggle.addEventListener("click", function () {
      if (menuToggle.getAttribute("aria-expanded") === "true") closeNav();
      else openNav();
    });
  }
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

  function labelBudget(b) {
    var map = { economy: "Economy", standard: "Standard", premium: "Premium" };
    return map[b] || b || "—";
  }

  function labelDuration(d) {
    var map = {
      weekend: "Weekend",
      long_weekend: "Long weekend",
      one_week: "~1 week",
      two_weeks: "~2 weeks",
      extended: "Extended",
    };
    return map[d] || d || "—";
  }

  var greetEl = document.getElementById("dashGreeting");
  var statPlans = document.getElementById("statPlans");
  var statProfile = document.getElementById("statProfile");
  var statDuration = document.getElementById("statDuration");
  var profileList = document.getElementById("profileSummaryList");
  var profileEmpty = document.getElementById("profileSummaryEmpty");
  var plansSection = document.getElementById("plansSection");

  var name = null;
  var profile = null;
  var plans = [];
  var token = null;

  try {
    name = localStorage.getItem(NAME_KEY);
  } catch (err) {
    name = null;
  }
  try {
    token = localStorage.getItem(TOKEN_KEY);
  } catch (err) {
    token = null;
  }

  try {
    var raw = localStorage.getItem(PROFILE_KEY);
    if (raw) profile = JSON.parse(raw);
  } catch (err) {
    profile = null;
  }

  try {
    var pr = localStorage.getItem(PLANS_KEY);
    if (pr) {
      var parsed = JSON.parse(pr);
      plans = Array.isArray(parsed) ? parsed : [];
    }
  } catch (err) {
    plans = [];
  }

  function render() {
    if (greetEl) {
      if (name && name.trim()) {
        greetEl.textContent = "Welcome back, " + name.trim() + ".";
      } else {
        greetEl.textContent = "Sign in to view your personalized dashboard.";
      }
    }
    if (statPlans) statPlans.textContent = String(plans.length);
    if (statProfile) {
      if (profile && profile.styles && profile.styles.length) {
        statProfile.textContent = "Complete";
        statProfile.style.color = "var(--color-teal)";
      } else {
        statProfile.textContent = "Incomplete";
        statProfile.style.color = "var(--color-sand)";
      }
    }
    if (statDuration) statDuration.textContent = profile && profile.duration ? labelDuration(profile.duration) : "—";

    if (profile && profile.styles && profile.styles.length && profileList) {
      if (profileEmpty) profileEmpty.hidden = true;
      profileList.hidden = false;
      profileList.innerHTML = "";
      var items = [
        ["Styles", (profile.styles || []).join(", ")],
        ["Budget", labelBudget(profile.budget)],
        ["Regions", (profile.regions || []).join(", ") || "—"],
        ["Duration", labelDuration(profile.duration)],
      ];
      items.forEach(function (pair) {
        var li = document.createElement("li");
        var s = document.createElement("strong");
        s.textContent = pair[0];
        li.appendChild(s);
        li.appendChild(document.createTextNode(" " + pair[1]));
        profileList.appendChild(li);
      });
    } else {
      if (profileList) profileList.hidden = true;
      if (profileEmpty) profileEmpty.hidden = false;
    }

    if (plansSection) {
      if (plans.length === 0) {
        plansSection.innerHTML =
          '<div class="dash-plans-empty">' +
          "<p>No saved itineraries yet.</p>" +
          '<a href="itenerary-planner.html" class="btn btn-primary">Plan My Trip</a>' +
          "</div>";
      } else {
        var ul = document.createElement("ul");
        ul.className = "dash-plan-list";
        plans.forEach(function (p, i) {
          var li = document.createElement("li");
          li.className = "dash-plan-item";
          var left = document.createElement("div");
          var title = document.createElement("div");
          title.className = "dash-plan-title";
          title.textContent = p.title || "Trip " + (i + 1);
          var meta = document.createElement("div");
          meta.className = "dash-plan-meta";
          meta.textContent = p.meta || "";
          var open = document.createElement("a");
          open.className = "btn btn-ghost";
          open.href = "plan-detail-saved.html?id=" + encodeURIComponent(String(p.id || ""));
          open.textContent = "Open saved detail";
          left.appendChild(title);
          if (p.meta) left.appendChild(meta);
          li.appendChild(left);
          li.appendChild(open);
          ul.appendChild(li);
        });
        plansSection.innerHTML = "";
        plansSection.appendChild(ul);
      }
    }
  }

  async function hydrateFromApi() {
    if (!token) return;
    try {
      var meRes = await travelAIFetch("/api/auth/me/", {
        headers: { Authorization: "Bearer " + token }
      });
      if (meRes.ok) {
        var meData = meRes.data;
        if (meData.user && meData.user.name) {
          name = meData.user.name;
          localStorage.setItem(NAME_KEY, name);
        }
      }
      var profileRes = await travelAIFetch("/api/profile/", {
        headers: { Authorization: "Bearer " + token }
      });
      if (profileRes.ok) {
        var pData = profileRes.data;
        if (pData.profile) {
          profile = pData.profile;
          localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
        }
      }
      var plansRes = await travelAIFetch("/api/plans/", {
        headers: { Authorization: "Bearer " + token }
      });
      if (plansRes.ok) {
        var plansData = plansRes.data;
        var backendPlans = Array.isArray(plansData.plans) ? plansData.plans : [];
        
        // Merge backend plans with local plans (prefer backend IDs when available)
        var localPlans = [];
        try {
          var localRaw = localStorage.getItem(PLANS_KEY);
          if (localRaw) {
            var parsed = JSON.parse(localRaw);
            localPlans = Array.isArray(parsed) ? parsed : [];
          }
        } catch (err) {
          localPlans = [];
        }
        
        // Create merged list: backend plans first, then any local-only plans
        var merged = {};
        backendPlans.forEach(function(p) {
          merged[String(p.id)] = p;
        });
        localPlans.forEach(function(p) {
          if (!merged[String(p.id)]) {
            merged[String(p.id)] = p;
          }
        });
        
        plans = Object.values(merged);
        localStorage.setItem(PLANS_KEY, JSON.stringify(plans));
      }
    } catch (err) {
      /* fallback local */
    }
  }

  (async function init() {
    await hydrateFromApi();
    render();
  })();

})();
