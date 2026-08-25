(function () {
  "use strict";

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

  if (navDrawer) {
    navDrawer.querySelectorAll("a").forEach(function (link) {
      link.addEventListener("click", closeNav);
    });
  }

  if (yearEl) yearEl.textContent = String(new Date().getFullYear());

  // ====================
  // DYNAMIC DESTINATION LOADING FROM API
  // ====================

  var container = document.getElementById("discoveryGrid");
  var countEl = document.getElementById("discoveryCount");
  var emptyEl = document.getElementById("discoveryEmpty");

  var budget = document.getElementById("filterBudget");
  var style = document.getElementById("filterStyle");
  var region = document.getElementById("filterRegion");
  var search = document.getElementById("filterSearch");

  var allDestinations = [];
  var cards = [];

  function createDestinationCard(dest) {
    var article = document.createElement("article");
    article.className = "discovery-card";
    
    var budgetsStr = (dest.budgets || []).join(" ");
    var stylesStr = (dest.styles || []).join(" ");
    var regionStr = dest.region || "";
    
    article.setAttribute("data-budget", budgetsStr);
    article.setAttribute("data-style", stylesStr);
    article.setAttribute("data-region", regionStr);
    article.setAttribute("data-title", (dest.title || "").toLowerCase());
    article.setAttribute("data-description", (dest.description || "").toLowerCase());
    article.setAttribute("data-slug", dest.slug || "");
    
    var chipsHtml = (dest.styles || [])
      .map(function (s) { return '<span class="discovery-chip">' + s + '</span>'; })
      .join("");

    article.innerHTML =
      '<div class="discovery-card-image" style="--img: url(\'' + dest.image + '\');"></div>' +
      '<div class="discovery-card-body">' +
      '  <h2 class="discovery-card-title">' + dest.title + '</h2>' +
      '  <p class="discovery-card-meta">' + dest.meta + '</p>' +
      '  <p class="discovery-card-text">' + dest.description + '</p>' +
      '  <div class="discovery-chip-row">' + chipsHtml + '</div>' +
      '  <div class="discovery-card-foot">' +
      '    <span class="discovery-price">' + dest.price + '</span>' +
      '    <span class="discovery-rating">' + dest.rating + '</span>' +
      '  </div>' +
      '</div>';

    return article;
  }

  function matches(card) {
    var b = card.getAttribute("data-budget") || "";
    var s = card.getAttribute("data-style") || "";
    var r = card.getAttribute("data-region") || "";
    var title = card.getAttribute("data-title") || "";
    var desc = card.getAttribute("data-description") || "";

    var okBudget = !budget.value || b.indexOf(budget.value) !== -1;
    var okStyle = !style.value || s.indexOf(style.value) !== -1;
    var okRegion = !region.value || r.indexOf(region.value) !== -1;
    var q = (search.value || "").trim().toLowerCase();
    var okSearch = !q || title.indexOf(q) !== -1 || desc.indexOf(q) !== -1;
    return okBudget && okStyle && okRegion && okSearch;
  }

  function applyFilters() {
    var shown = 0;
    cards.forEach(function (card) {
      var show = matches(card);
      card.hidden = !show;
      if (show) shown++;
    });
    if (countEl) countEl.textContent = shown + " destinations found";
    if (emptyEl) emptyEl.hidden = shown !== 0;
    if (container) container.setAttribute("data-visible", String(shown));
  }

function openDetail(card) {

    var slug = card.getAttribute("data-slug") || "";

    if (!slug) {
        console.error("Destination slug missing.");
        return;
    }

    window.location.href =
        "destination-detail.html?slug=" +
        encodeURIComponent(slug);
}

  function loadDestinations() {
    var apiUrl = "http://127.0.0.1:8000/api/destinations/";
    
    fetch(apiUrl)
      .then(function (resp) {
        if (!resp.ok) throw new Error("API error: " + resp.status);
        return resp.json();
      })
      .then(function (data) {
        allDestinations = data.destinations || [];
        
        if (container) container.innerHTML = "";
        cards = [];

        allDestinations.forEach(function (dest) {
          var card = createDestinationCard(dest);
          card.setAttribute("data-title-original", dest.title);
          card.classList.add("is-clickable");
          card.setAttribute("tabindex", "0");
          card.setAttribute("role", "link");
          card.setAttribute("aria-label", "Open details for " + dest.title);

          card.addEventListener("click", function () {
            openDetail(card);
          });
          card.addEventListener("keydown", function (event) {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              openDetail(card);
            }
          });

          container.appendChild(card);
          cards.push(card);
        });

        applyFilters();
      })
      .catch(function (err) {
        console.error("Failed to load destinations:", err);
        if (countEl) countEl.textContent = "0 destinations found";
        if (emptyEl) emptyEl.hidden = false;
      });
  }

  [budget, style, region, search].forEach(function (el) {
    if (!el) return;
    el.addEventListener("input", applyFilters);
    el.addEventListener("change", applyFilters);
  });

  // Load destinations on page load
  document.addEventListener("DOMContentLoaded", loadDestinations);
  if (document.readyState === "loading") {
    // If we add this script before DOM is ready
  } else {
    // If DOM is already loaded
    loadDestinations();
  }
})();
