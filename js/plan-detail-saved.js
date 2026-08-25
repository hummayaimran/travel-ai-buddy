(function () {
  "use strict";

  var PLANS_KEY = "travelai_saved_plans";
  var TOKEN_KEY = "travelai_token";
  var params = new URLSearchParams(window.location.search);
  var id = Number(params.get("id"));
  var sharedParam = params.get("shared");
  var titleEl = document.getElementById("planTitle");
  var metaEl = document.getElementById("planMeta");
  var dateEl = document.getElementById("planDate");
  var listEl = document.getElementById("planDays");
  var emptyEl = document.getElementById("emptyState");
  var allPlansListEl = document.getElementById("allPlansList");
  var noPlansListEl = document.getElementById("noPlansList");
  var deleteBtn = document.getElementById("deletePlanBtn");
  var deleteMessageEl = document.getElementById("deleteMessage");
  var shareBtn = document.getElementById("sharePlanBtn");
  var shareMessageEl = document.getElementById("shareMessage");
  var sharedBanner = document.getElementById("sharedBanner");
  var otherPlansSection = document.getElementById("otherPlansSection");

  var isSharedView = false;
  var plans = [];
  try {
    var raw = localStorage.getItem(PLANS_KEY);
    var parsed = raw ? JSON.parse(raw) : [];
    plans = Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    plans = [];
  }

  var plan = null;

  // --- FR21: decode a shared plan link (works without login, read-only) ---
  function decodeSharedPlan(encoded) {
    try {
      var json = decodeURIComponent(escape(atob(decodeURIComponent(encoded))));
      var data = JSON.parse(json);
      if (data && data.destination) return data;
      return null;
    } catch (err) {
      return null;
    }
  }

  function encodePlanForSharing(p) {
    var minimal = {
      title: p.title,
      meta: p.meta,
      destination: p.destination,
      days: p.days,
      budget: p.budget,
      style: p.style,
      itinerary: (p.itinerary || []).map(function (item) {
        return { day: item.day, text: item.text };
      })
    };
    var json = JSON.stringify(minimal);
    return encodeURIComponent(btoa(unescape(encodeURIComponent(json))));
  }

  if (sharedParam) {
    var decoded = decodeSharedPlan(sharedParam);
    if (decoded) {
      isSharedView = true;
      plan = decoded;
    }
  }

  if (!isSharedView) {
    if (id) {
      plan = plans.find(function (p) { return Number(p.id) === id; }) || null;
    }
    if (!plan && plans.length) {
      plan = plans[0];
    }
  }

  function renderPlan(p) {
    if (!p) return;
    if (titleEl) titleEl.textContent = p.title || "Saved plan";
    if (metaEl) metaEl.textContent = p.meta || "";
    var dateRaw = p.createdAt || p.created_at;
    if (dateEl && dateRaw) {
      var dt = new Date(dateRaw);
      dateEl.textContent = "Saved on: " + dt.toLocaleString();
    } else if (dateEl) {
      dateEl.textContent = "";
    }
    var items = Array.isArray(p.itinerary) ? p.itinerary : [];
    if (!items.length) items = [{ day: 1, text: "Itinerary items were not saved for this plan." }];
    if (listEl) {
      listEl.innerHTML = "";
      items.forEach(function (item) {
        var li = document.createElement("li");
        li.textContent = "Day " + item.day + ": " + item.text;
        listEl.appendChild(li);
      });
    }
    if (deleteBtn) deleteBtn.hidden = isSharedView;
    if (shareBtn) shareBtn.hidden = isSharedView;
    if (sharedBanner) sharedBanner.hidden = !isSharedView;
    if (otherPlansSection) otherPlansSection.hidden = isSharedView;
  }

  function renderAllPlans() {
    if (!allPlansListEl || isSharedView) return;

    var otherPlans = plans.filter(function(p) { return Number(p.id) !== Number(plan && plan.id); });

    if (!otherPlans.length) {
      if (allPlansListEl) allPlansListEl.hidden = true;
      if (noPlansListEl) noPlansListEl.hidden = false;
      return;
    }

    if (allPlansListEl) allPlansListEl.hidden = false;
    if (noPlansListEl) noPlansListEl.hidden = true;

    allPlansListEl.innerHTML = "";
    otherPlans.forEach(function(p, i) {
      var li = document.createElement("li");
      li.className = "plans-list-item";
      var link = document.createElement("a");
      link.href = "plan-detail-saved.html?id=" + encodeURIComponent(String(p.id || ""));
      link.innerHTML = "<strong>" + (p.title || "Plan " + (i + 1)) + "</strong><br>" + p.destination + " · " + p.days + " days";
      li.appendChild(link);
      allPlansListEl.appendChild(li);
    });
  }

  function showEmptyState() {
    if (titleEl) titleEl.textContent = "Plan detail";
    if (metaEl) metaEl.textContent = "No plan available";
    if (dateEl) dateEl.textContent = "";
    if (listEl) listEl.innerHTML = "";
    if (emptyEl) emptyEl.hidden = false;
    if (deleteBtn) deleteBtn.hidden = true;
    if (shareBtn) shareBtn.hidden = true;
    if (allPlansListEl) allPlansListEl.hidden = true;
    if (noPlansListEl) noPlansListEl.hidden = true;
  }

  async function deleteCurrentPlan() {
    if (!plan || isSharedView) return;

    var confirmed = window.confirm(
      "Delete \"" + (plan.title || "this plan") + "\"? This cannot be undone."
    );
    if (!confirmed) return;

    var planId = plan.id;
    var token = localStorage.getItem(TOKEN_KEY) || "";

    if (deleteBtn) {
      deleteBtn.disabled = true;
      deleteBtn.textContent = "Deleting…";
    }

    if (token) {
      try {
        await travelAIFetch("/plans/" + encodeURIComponent(String(planId)) + "/", {
          method: "DELETE",
          headers: { Authorization: "Bearer " + token }
        });
      } catch (err) {
        /* backend delete failed (e.g. plan only existed locally) — still remove locally below */
      }
    }

    plans = plans.filter(function (p) { return Number(p.id) !== Number(planId); });
    localStorage.setItem(PLANS_KEY, JSON.stringify(plans));

    if (deleteMessageEl) deleteMessageEl.textContent = "Plan deleted.";

    if (plans.length) {
      plan = plans[0];
      window.location.href = "plan-detail-saved.html?id=" + encodeURIComponent(String(plan.id || ""));
    } else {
      plan = null;
      showEmptyState();
    }
  }

  // --- FR21: share button ---
  async function shareCurrentPlan() {
    if (!plan) return;

    var encoded = encodePlanForSharing(plan);
    var shareUrl = window.location.origin + window.location.pathname + "?shared=" + encoded;

    var shareText = "Check out my trip plan: " + (plan.title || plan.destination) +
      " (" + plan.days + " days, " + plan.budget + " budget)";

    if (navigator.share) {
      try {
        await navigator.share({
          title: plan.title || "My trip plan",
          text: shareText,
          url: shareUrl
        });
        return;
      } catch (err) {
        // user cancelled the native share sheet — fall through to clipboard copy
        if (err && err.name === "AbortError") return;
      }
    }

    try {
      await navigator.clipboard.writeText(shareUrl);
      if (shareMessageEl) {
        shareMessageEl.textContent = "Share link copied to clipboard!";
        setTimeout(function () {
          if (shareMessageEl) shareMessageEl.textContent = "";
        }, 4000);
      }
    } catch (err) {
      window.prompt("Copy this link to share your plan:", shareUrl);
    }
  }

  if (deleteBtn) {
    deleteBtn.hidden = true;
    deleteBtn.addEventListener("click", deleteCurrentPlan);
  }

  if (shareBtn) {
    shareBtn.addEventListener("click", shareCurrentPlan);
  }

  if (plan) {
    renderPlan(plan);
    renderAllPlans();
  } else {
    showEmptyState();
  }

  (async function hydrate() {
    if (isSharedView) return; // shared plans are self-contained, no backend fetch needed

    var token = localStorage.getItem(TOKEN_KEY) || "";
    if (!token) {
      if (!plan) showEmptyState();
      return;
    }
    try {
      var path = id
        ? "/plans/" + encodeURIComponent(String(id)) + "/"
        : "/plans/";
      var res = await travelAIFetch(path, { headers: { Authorization: "Bearer " + token } });
      var data = res.data || {};
      if (res.ok) {
        if (id) {
          var p = data.plan || null;
          if (p) {
            plan = p;
            for (var i = 0; i < plans.length; i++) {
              if (Number(plans[i].id) === Number(id)) {
                plans[i] = p;
                break;
              }
            }
            localStorage.setItem(PLANS_KEY, JSON.stringify(plans));
            renderPlan(p);
            renderAllPlans();
            return;
          }
        } else {
          var apiPlans = Array.isArray(data.plans) ? data.plans : [];
          if (apiPlans.length) {
            var merged = {};
            plans.forEach(function(p) {
              merged[String(p.id)] = p;
            });
            apiPlans.forEach(function(p) {
              merged[String(p.id)] = p;
            });
            plans = Object.values(merged);
            localStorage.setItem(PLANS_KEY, JSON.stringify(plans));
            plan = plans[0] || null;
            if (plan) {
              renderPlan(plan);
              renderAllPlans();
            }
            return;
          }
        }
      }
    } catch (err) {
      /* fallback local */
    }
    if (!plan) showEmptyState();
  })();
})();