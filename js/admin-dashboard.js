(function () {
  "use strict";

  var PLANS_KEY = "travelai_saved_plans";
  var FEEDBACK_KEY = "travelai_feedback";
  var NAME_KEY = "travelai_display_name";
  var TOKEN_KEY = "travelai_token";

  function safeArray(key) {
    try {
      var raw = localStorage.getItem(key);
      var parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (err) {
      return [];
    }
  }

  var plans = safeArray(PLANS_KEY);
  var feedback = safeArray(FEEDBACK_KEY);
  var users = [];

  try {
    var name = localStorage.getItem(NAME_KEY);
    if (name && name.trim()) users.push(name.trim());
  } catch (err) {
    users = [];
  }

  var usersEl = document.getElementById("adminUsers");
  var plansEl = document.getElementById("adminPlans");
  var feedbackEl = document.getElementById("adminFeedback");
  if (usersEl) usersEl.textContent = String(users.length);
  if (plansEl) plansEl.textContent = String(plans.length);
  if (feedbackEl) feedbackEl.textContent = String(feedback.length);

  var feedbackList = document.getElementById("feedbackList");
  if (feedbackList) {
    if (!feedback.length) {
      feedbackList.innerHTML = "<p>No feedback submitted yet.</p>";
    } else {
      feedbackList.innerHTML = "";
      feedback.slice(0, 5).forEach(function (item) {
        var div = document.createElement("div");
        div.className = "list-item";
        div.innerHTML =
          "<strong>" + (item.type || "General") + "</strong>" +
          "<span>" + (item.message || "No message") + "</span>";
        feedbackList.appendChild(div);
      });
    }
  }

  var planList = document.getElementById("planList");
  if (planList) {
    if (!plans.length) {
      planList.innerHTML = "<p>No plans saved yet.</p>";
    } else {
      planList.innerHTML = "";
      plans.slice(0, 5).forEach(function (item) {
        var div = document.createElement("div");
        div.className = "list-item";
        div.innerHTML =
          "<strong>" + (item.title || "Untitled plan") + "</strong>" +
          "<span>" + (item.meta || "") + "</span>";
        planList.appendChild(div);
      });
    }
  }

  (async function hydrateAdmin() {
    var token = localStorage.getItem(TOKEN_KEY) || "";
    if (!token) return;
    try {
      var sumRes = await travelAIFetch("/admin/summary/", {
        headers: { Authorization: "Bearer " + token }
      });
      if (sumRes.ok) {
        var sum = sumRes.data;
        if (usersEl) usersEl.textContent = String(sum.summary.users || 0);
        if (plansEl) plansEl.textContent = String(sum.summary.plans || 0);
        if (feedbackEl) feedbackEl.textContent = String(sum.summary.feedback || 0);
      }

      var fbRes = await travelAIFetch("/admin/feedback/", {
        headers: { Authorization: "Bearer " + token }
      });
      if (fbRes.ok && feedbackList) {
        var fb = fbRes.data;
        feedbackList.innerHTML = "";
        (fb.feedback || []).forEach(function (item) {
          var div = document.createElement("div");
          div.className = "list-item";
          div.innerHTML = "<strong>" + (item.type || "General") + "</strong><span>" + (item.message || "") + "</span>";
          feedbackList.appendChild(div);
        });
      }

      var pRes = await travelAIFetch("/admin/plans/", {
        headers: { Authorization: "Bearer " + token }
      });
      if (pRes.ok && planList) {
        var pp = pRes.data;
        planList.innerHTML = "";
        (pp.plans || []).forEach(function (item) {
          var div = document.createElement("div");
          div.className = "list-item";
          div.innerHTML = "<strong>" + (item.title || "Untitled plan") + "</strong><span>" + (item.meta || "") + "</span>";
          planList.appendChild(div);
        });
      }
    } catch (err) {
      /* local fallback already rendered */
    }
  })();

  // ---------- Destination Management (FR22) ----------

  var destForm = document.getElementById("destinationForm");
  var destSlugInput = document.getElementById("destSlug");
  var destTitleInput = document.getElementById("destTitle");
  var destMetaInput = document.getElementById("destMeta");
  var destDescriptionInput = document.getElementById("destDescription");
  var destPriceInput = document.getElementById("destPrice");
  var destRatingInput = document.getElementById("destRating");
  var destRegionInput = document.getElementById("destRegion");
  var destImageInput = document.getElementById("destImage");
  var destEditingSlugInput = document.getElementById("destEditingSlug");
  var destSubmitBtn = document.getElementById("destSubmitBtn");
  var destCancelBtn = document.getElementById("destCancelBtn");
  var destFormMessage = document.getElementById("destFormMessage");
  var destinationsListEl = document.getElementById("destinationsList");
  var destAuthNotice = document.getElementById("destAuthNotice");

  var token = localStorage.getItem(TOKEN_KEY) || "";
  if (!token && destAuthNotice) {
    destAuthNotice.style.display = "block";
  }

  function getCheckedValues(selector) {
    return Array.from(document.querySelectorAll(selector))
      .filter(function (cb) { return cb.checked; })
      .map(function (cb) { return cb.value; });
  }

  function setCheckedValues(selector, values) {
    values = values || [];
    document.querySelectorAll(selector).forEach(function (cb) {
      cb.checked = values.indexOf(cb.value) !== -1;
    });
  }

  function resetDestForm() {
    destForm.reset();
    destEditingSlugInput.value = "";
    destSlugInput.disabled = false;
    destSubmitBtn.textContent = "Add Destination";
    destCancelBtn.style.display = "none";
    destFormMessage.textContent = "";
  }

  async function loadDestinations() {
    if (!destinationsListEl) return;
    try {
      var res = await travelAIFetch("/destinations/", { method: "GET" });
      if (!res.ok) {
        destinationsListEl.innerHTML = "<p>Could not load destinations.</p>";
        return;
      }
      var items = (res.data && res.data.destinations) || [];
      if (!items.length) {
        destinationsListEl.innerHTML = "<p>No destinations yet.</p>";
        return;
      }
      destinationsListEl.innerHTML = "";
      items.forEach(function (dest) {
        var row = document.createElement("div");
        row.className = "list-item destination-row";
        row.innerHTML =
          "<div>" +
          "<strong>" + (dest.title || dest.slug) + "</strong>" +
          "<span>" + (dest.region || "") + " · " + (dest.price || "") + " · " + ((dest.budgets || []).join(", ")) + "</span>" +
          "</div>" +
          "<div class='destination-actions'>" +
          "<button type='button' class='btn btn-ghost btn-small dest-edit-btn' data-slug='" + dest.slug + "'>Edit</button>" +
          "<button type='button' class='btn btn-ghost btn-small dest-delete-btn' data-slug='" + dest.slug + "'>Delete</button>" +
          "</div>";
        destinationsListEl.appendChild(row);
      });

      document.querySelectorAll(".dest-edit-btn").forEach(function (btn) {
        btn.addEventListener("click", function () {
          var slug = btn.getAttribute("data-slug");
          var dest = items.find(function (d) { return d.slug === slug; });
          if (dest) fillFormForEdit(dest);
        });
      });

      document.querySelectorAll(".dest-delete-btn").forEach(function (btn) {
        btn.addEventListener("click", async function () {
          var slug = btn.getAttribute("data-slug");
          if (!confirm("Delete destination '" + slug + "'? This cannot be undone.")) return;
          if (!token) {
            alert("Admin login required.");
            return;
          }
          try {
            var delRes = await travelAIFetch("/destinations/" + encodeURIComponent(slug) + "/", {
              method: "DELETE",
              headers: { Authorization: "Bearer " + token }
            });
            if (delRes.ok) {
              loadDestinations();
            } else {
              alert((delRes.data && delRes.data.error) || "Could not delete destination.");
            }
          } catch (err) {
            alert(explainTravelAIFetchError(err));
          }
        });
      });
    } catch (err) {
      destinationsListEl.innerHTML = "<p>" + explainTravelAIFetchError(err) + "</p>";
    }
  }

  function fillFormForEdit(dest) {
    destEditingSlugInput.value = dest.slug;
    destSlugInput.value = dest.slug;
    destSlugInput.disabled = true;
    destTitleInput.value = dest.title || "";
    destMetaInput.value = dest.meta || "";
    destDescriptionInput.value = dest.description || "";
    destPriceInput.value = dest.price || "";
    destRatingInput.value = dest.rating || "";
    destRegionInput.value = dest.region || "";
    destImageInput.value = dest.image || "";
    setCheckedValues(".destStyleCheck", dest.styles);
    setCheckedValues(".destBudgetCheck", dest.budgets);
    destSubmitBtn.textContent = "Update Destination";
    destCancelBtn.style.display = "inline-block";
    destFormMessage.textContent = "Editing '" + dest.slug + "'.";
    destForm.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  if (destCancelBtn) {
    destCancelBtn.addEventListener("click", resetDestForm);
  }

  if (destForm) {
    destForm.addEventListener("submit", async function (e) {
      e.preventDefault();

      if (!token) {
        destFormMessage.textContent = "Admin login required to add or edit destinations.";
        return;
      }

      var editingSlug = destEditingSlugInput.value;
      var payload = {
        slug: destSlugInput.value.trim(),
        title: destTitleInput.value.trim(),
        meta: destMetaInput.value.trim(),
        description: destDescriptionInput.value.trim(),
        price: destPriceInput.value.trim(),
        rating: destRatingInput.value.trim(),
        region: destRegionInput.value,
        image: destImageInput.value.trim(),
        styles: getCheckedValues(".destStyleCheck"),
        budgets: getCheckedValues(".destBudgetCheck")
      };

      if (!payload.slug || !payload.title || !payload.description || !payload.region) {
        destFormMessage.textContent = "Slug, title, description, and region are required.";
        return;
      }
      if (!payload.styles.length || !payload.budgets.length) {
        destFormMessage.textContent = "Select at least one style and one budget tier.";
        return;
      }

      destFormMessage.textContent = editingSlug ? "Updating…" : "Adding…";

      try {
        var res;
        if (editingSlug) {
          res = await travelAIFetch("/destinations/" + encodeURIComponent(editingSlug) + "/", {
            method: "PUT",
            headers: { Authorization: "Bearer " + token },
            body: JSON.stringify(payload)
          });
        } else {
          res = await travelAIFetch("/destinations/", {
            method: "POST",
            headers: { Authorization: "Bearer " + token },
            body: JSON.stringify(payload)
          });
        }

        var data = res.data || {};

        if (!res.ok) {
          destFormMessage.textContent = data.error || "Could not save destination.";
          return;
        }

        destFormMessage.textContent = editingSlug ? "Destination updated." : "Destination added.";
        resetDestForm();
        loadDestinations();
      } catch (err) {
        destFormMessage.textContent = explainTravelAIFetchError(err);
      }
    });
  }

  loadDestinations();
})();