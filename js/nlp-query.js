(function () {
  "use strict";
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

  function labelIntent(i) {
    var m = {
      travel_planning: "Travel planning",
      destination_search: "Destination search",
      budget_check: "Budget / cost check",
      general_travel: "General travel",
    };
    return m[i] || i;
  }

  function fmtVal(v) {
    if (v == null || v === "") return "— (not detected)";
    return String(v);
  }

  var ta = document.getElementById("nlpQueryText");
  var btnRun = document.getElementById("nlpRunBtn");
  var resultsEl = document.getElementById("nlpResults");
  var recWrap = document.createElement("div");
  recWrap.className = "nlp-entity-grid";
  recWrap.style.marginTop = "1rem";
  if (resultsEl) resultsEl.appendChild(recWrap);

  function renderResults(data) {
    if (!resultsEl) return;
    resultsEl.hidden = false;
    var grid = resultsEl.querySelector(".nlp-entity-grid");
    if (!grid) return;
    grid.innerHTML = "";

    function row(label, value) {
      var wrap = document.createElement("div");
      wrap.className = "nlp-entity";
      var dt = document.createElement("dt");
      dt.textContent = label;
      var dd = document.createElement("dd");
      var strong = document.createElement("strong");
      strong.textContent = fmtVal(value);
      dd.appendChild(strong);
      wrap.appendChild(dt);
      wrap.appendChild(dd);
      grid.appendChild(wrap);
    }

    row("Intent", labelIntent(data.intent));
    row("Duration (days)", data.duration_days != null ? data.duration_days : null);
    row("Budget (PKR)", data.budget_pkr != null ? data.budget_pkr.toLocaleString("en-PK") : null);
    row("Region / place", data.region);
    row("Activity type", data.activity_type);
    row("Parser", data.parser || "—");
    var ent = data.entities;
    row(
      "spaCy entities",
      Array.isArray(ent) && ent.length
        ? ent.length + " detected (" + ent.slice(0, 4).map(function (e) {
          return e.text + "/" + e.label;
        }).join(", ") + (ent.length > 4 ? "…" : "") + ")"
        : null
    );
  }

  function renderRecommendations(list) {
    if (!recWrap) return;
    recWrap.innerHTML = "";
    if (!list || !list.length) {
      var p = document.createElement("p");
      p.textContent = "No recommendations found.";
      recWrap.appendChild(p);
      return;
    }
    list.forEach(function (item) {
      var card = document.createElement("div");
      card.className = "nlp-entity";
      var title = document.createElement("dt");
      title.textContent = item.title + " (" + (item.score || 0) + ")";
      var meta = document.createElement("dd");
      meta.innerHTML =
        "<strong>" + (item.meta || "") + "</strong><br>" +
        (item.description || "") +
        (item.ranker_notes ? "<br><small>Ranker: " + item.ranker_notes + "</small>" : "") +
        "<br><a href=\"destination-detail.html?slug=" + encodeURIComponent(item.slug || "") + "\">Open detail</a>";
      card.appendChild(title);
      card.appendChild(meta);
      recWrap.appendChild(card);
    });
  }

  if (btnRun && ta) {
    btnRun.addEventListener("click", async function () {
      var t = ta.value.trim();
      if (!t) {
        ta.focus();
        return;
      }
      var token = localStorage.getItem(TOKEN_KEY) || "";
      try {
        var parseWrap = await travelAIFetch("/api/nlp/parse/", {
          method: "POST",
          body: JSON.stringify({ query: t })
        });
        if (!parseWrap.ok) {
          alert((parseWrap.data && parseWrap.data.error) || "NLP parse failed (HTTP " + parseWrap.status + ").");
          return;
        }
        var parseData = parseWrap.data;
        renderResults(parseData.parsed);
        var recWrap = await travelAIFetch("/api/recommendations/", {
          method: "POST",
          headers: { Authorization: token ? "Bearer " + token : "" },
          body: JSON.stringify({ query: t, parsed: parseData.parsed })
        });
        if (!recWrap.ok) {
          alert((recWrap.data && recWrap.data.error) || "Recommendations failed (HTTP " + recWrap.status + ").");
          return;
        }
        renderRecommendations((recWrap.data && recWrap.data.recommendations) || []);
      } catch (err) {
        alert(explainTravelAIFetchError(err));
      }
    });
  }

  document.querySelectorAll(".nlp-chip-row .chip[data-prompt]").forEach(function (chip) {
    chip.addEventListener("click", function () {
      var p = chip.getAttribute("data-prompt");
      if (ta && p) {
        ta.value = p;
        ta.focus();
      }
    });
  });
})();
