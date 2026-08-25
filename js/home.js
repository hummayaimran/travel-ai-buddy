(function () {
  "use strict";

  var STORAGE_NAME = "travelai_display_name";
  var TOKEN_KEY = "travelai_token";

  var menuToggle = document.getElementById("menuToggle");
  var navClose = document.getElementById("navClose");
  var navDrawer = document.getElementById("navDrawer");
  var navOverlay = document.getElementById("navOverlay");
  var greetingEl = document.getElementById("greeting");
  var yearEl = document.getElementById("year");
  var nlQuery = document.getElementById("nlQuery");
  var nlForm = document.getElementById("nlSearchForm");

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

  if (menuToggle) {
    menuToggle.addEventListener("click", toggleNav);
  }
  if (navClose) {
    navClose.addEventListener("click", closeNav);
  }
  if (navOverlay) {
    navOverlay.addEventListener("click", closeNav);
  }

  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && menuToggle && menuToggle.getAttribute("aria-expanded") === "true") {
      closeNav();
      menuToggle.focus();
    }
  });

  var drawerLinks = navDrawer ? navDrawer.querySelectorAll("a") : [];
  drawerLinks.forEach(function (link) {
    link.addEventListener("click", function () {
      closeNav();
    });
  });

  if (yearEl) {
    yearEl.textContent = String(new Date().getFullYear());
  }

  function setGreeting() {
    if (!greetingEl) return;
    var name = null;
    try {
      name = localStorage.getItem(STORAGE_NAME);
    } catch (err) {
      name = null;
    }
    if (name && name.trim()) {
      greetingEl.textContent = "Welcome back, " + name.trim() + " — ready for your next adventure?";
    } else {
      greetingEl.textContent = "Hey explorer — where to next?";
    }
  }

  setGreeting();

console.log("WEATHER JS STARTED");

// ---------- FR6b: dynamic travel advisories, generated from live weather ----------

var BAD_WEATHER_CODES = [51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 71, 73, 75, 77, 80, 81, 82, 85, 86, 95, 96, 99];
var BAD_WEATHER_KEYWORDS = ["rain", "storm", "thunderstorm", "snow", "drizzle", "hail"];

function interpretWeatherForAdvisory(weather) {
  if (!weather) return { isBad: false, label: "" };
  var code = weather.weather_code;
  var description = (weather.description || "").toLowerCase();

  if (code != null && BAD_WEATHER_CODES.indexOf(code) !== -1) {
    return { isBad: true, label: "rain or storm expected" };
  }
  for (var i = 0; i < BAD_WEATHER_KEYWORDS.length; i++) {
    if (description.indexOf(BAD_WEATHER_KEYWORDS[i]) !== -1) {
      return { isBad: true, label: description };
    }
  }
  return { isBad: false, label: description };
}

function buildAdvisoryItemHTML(badgeClass, badgeText, title, message) {
  return (
    '<li class="advisory-item ' + badgeClass + '">' +
      '<span class="advisory-badge">' + badgeText + "</span>" +
      "<div><strong>" + title + "</strong> — " + message + "</div>" +
    "</li>"
  );
}

function renderAdvisories(cityWeatherResults) {
  var listEl = document.getElementById("advisoryList");
  if (!listEl) return;

  var items = [];

  cityWeatherResults.forEach(function (entry) {
    if (!entry.weather) return;
    var verdict = interpretWeatherForAdvisory(entry.weather);
    if (verdict.isBad) {
      items.push(
        buildAdvisoryItemHTML(
          "advisory-med",
          "Alert",
          entry.city,
          "Current conditions show " + (verdict.label || "poor weather") +
          " (" + Math.round(entry.weather.temperature_c) + "°C). Consider indoor alternatives or reschedule outdoor plans."
        )
      );
    } else if (entry.weather.temperature_c != null && entry.weather.temperature_c <= 2) {
      items.push(
        buildAdvisoryItemHTML(
          "advisory-low",
          "Info",
          entry.city,
          "Near-freezing temperatures (" + Math.round(entry.weather.temperature_c) + "°C). Mountain roads may be icy — check local updates before road trips."
        )
      );
    } else if (entry.weather.temperature_c != null && entry.weather.temperature_c >= 40) {
      items.push(
        buildAdvisoryItemHTML(
          "advisory-low",
          "Info",
          entry.city,
          "High heat (" + Math.round(entry.weather.temperature_c) + "°C) expected. Stay hydrated and plan outdoor activities for early morning or evening."
        )
      );
    }
  });

  if (!items.length) {
    items.push(
      buildAdvisoryItemHTML(
        "advisory-low",
        "Tip",
        "All clear",
        "No severe weather alerts across Islamabad, Lahore, Karachi, or Skardu right now. Good conditions for travel — always verify locally before you book."
      )
    );
  }

  listEl.innerHTML = items.join("");
}

async function loadWeather() {

    var cities = [
        "Islamabad",
        "Lahore",
        "Karachi",
        "Skardu"
    ];

    var advisoryResults = [];

    async function getCityWeather(city) {

        console.log("REQUESTING WEATHER:", city);

        var tempEl = document.querySelector(
            '[data-city="' + city + '"]'
        );

        var descEl = document.querySelector(
            '[data-city-desc="' + city + '"]'
        );

        if (!tempEl || !descEl) {
            console.error("Weather HTML elements not found for:", city);
            return;
        }

        try {

            var response = await fetch(
                "http://127.0.0.1:8000/api/integrations/weather/",
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({
                        city: city
                    })
                }
            );

            console.log(
                "WEATHER RESPONSE:",
                city,
                response.status
            );

            var result = await response.json();

            console.log(
                "WEATHER DATA:",
                city,
                result
            );

            if (!response.ok || !result.ok) {
                throw new Error(
                    result.message || "Weather request failed"
                );
            }

            var weather = result.data;

            tempEl.textContent =
                Math.round(weather.temperature_c) + "°C";

            descEl.textContent =
                weather.description || "Current conditions";

            advisoryResults.push({ city: city, weather: weather });

        } catch (error) {

            console.error(
                "WEATHER ERROR:",
                city,
                error
            );

            tempEl.textContent = "--°C";
            descEl.textContent = "Weather unavailable";
        }
    }

    await Promise.all(
        cities.map(function (city) {
            return getCityWeather(city);
        })
    );

    renderAdvisories(advisoryResults);
}

loadWeather();

  // ---------- FR5: AI-based featured destination cards (dynamic) ----------

  function capitalizeWord(word) {
    if (!word) return "";
    return word.charAt(0).toUpperCase() + word.slice(1);
  }

  function buildDestCardHTML(dest) {
    var styles = Array.isArray(dest.styles) ? dest.styles.slice(0, 2) : [];
    var tag = styles.map(capitalizeWord).join(" · ") || "Recommended";
    var image = dest.image || "https://images.unsplash.com/photo-1506905925346-21bda4d32df4?w=800&q=80";
    var title = dest.title || dest.slug || "Destination";
    var meta = dest.meta || "";
    var description = dest.description || "";
    var priceHTML = dest.price
      ? '<span class="price-pill">From ' + dest.price + "</span>"
      : "";
    var ratingHTML = dest.rating
      ? '<span class="rating">' + dest.rating + "</span>"
      : "";

    return (
      '<article class="dest-card">' +
        '<div class="dest-card-image" style="--img: url(\'' + image + '\');"></div>' +
        '<div class="dest-card-body">' +
          '<span class="dest-tag">' + tag + "</span>" +
          '<h3 class="dest-card-title">' + title + "</h3>" +
          '<p class="dest-card-meta">' + meta + "</p>" +
          '<p class="dest-card-text">' + description + "</p>" +
          '<div class="dest-card-foot">' + priceHTML + ratingHTML + "</div>" +
        "</div>" +
      "</article>"
    );
  }

  async function loadFeaturedDestinations() {
    var grid = document.getElementById("featuredGrid");
    if (!grid) return;

    try {
      var token = "";
      try {
        token = localStorage.getItem(TOKEN_KEY) || "";
      } catch (err) {
        token = "";
      }

      var headers = {};
      if (token) {
        headers.Authorization = "Bearer " + token;
      }

      // Uses the ML-ranked recommendation engine (sklearn TF-IDF + rule scoring,
      // personalized with the user's travel profile when logged in) so the
      // homepage cards reflect real AI-based ranking, not a hardcoded list.
      var wrap = await travelAIFetch("/recommendations/", {
        method: "POST",
        headers: headers,
        body: JSON.stringify({ query: "trending popular destinations in Pakistan" })
      });

      if (!wrap.ok) {
        console.error("FEATURED DESTINATIONS: request failed", wrap.status);
        return; // keep the static fallback cards already in the HTML
      }

      var recs = (wrap.data && wrap.data.recommendations) || [];
      if (!recs.length) {
        console.warn("FEATURED DESTINATIONS: no recommendations returned, keeping fallback");
        return;
      }

      var top = recs.slice(0, 3);
      grid.innerHTML = top.map(buildDestCardHTML).join("");

      console.log("FEATURED DESTINATIONS LOADED:", top.length);
    } catch (error) {
      console.error("FEATURED DESTINATIONS ERROR:", error);
      // keep the static fallback cards already in the HTML
    }
  }

  loadFeaturedDestinations();

  window.travelAISetUserName = function (name) {
    try {
      if (name && String(name).trim()) {
        localStorage.setItem(STORAGE_NAME, String(name).trim());
      } else {
        localStorage.removeItem(STORAGE_NAME);
      }
    } catch (err) {
      /* ignore */
    }
    setGreeting();
  };

  document.querySelectorAll(".chip[data-prompt]").forEach(function (chip) {
    chip.addEventListener("click", function () {
      var prompt = chip.getAttribute("data-prompt");
      if (nlQuery && prompt) {
        nlQuery.value = prompt;
        nlQuery.focus();
      }
    });
  });

  if (nlForm) {
  nlForm.addEventListener("submit", async function (e) {
    e.preventDefault();

    var q = nlQuery && nlQuery.value.trim();

    if (!q) return;

    try {
      var parseWrap = await travelAIFetch("/nlp/parse/", {
        method: "POST",
        body: JSON.stringify({
          query: q
        })
      });

      if (!parseWrap.ok) {
        alert(
          (parseWrap.data && parseWrap.data.error) ||
          "Could not understand your trip request."
        );
        return;
      }

      var parsed = parseWrap.data.parsed || {};

      console.log("Parsed trip request:", parsed);

      var destination = parsed.destination || "";
      var days = parsed.days || "";
      var budget = parsed.budget || "";
      var style = parsed.style || "";

      // Fallback: the query didn't name a specific place (e.g. "best weekend
      // getaway near me"). Ask the ML recommendation engine for its top pick
      // instead of sending the user to the planner with a blank destination.
      if (!destination) {
        try {
          var token = "";
          try {
            token = localStorage.getItem(TOKEN_KEY) || "";
          } catch (err) {
            token = "";
          }
          var recHeaders = {};
          if (token) recHeaders.Authorization = "Bearer " + token;

          var recWrap = await travelAIFetch("/recommendations/", {
            method: "POST",
            headers: recHeaders,
            body: JSON.stringify({ query: q, parsed: parsed })
          });

          var recs = (recWrap.ok && recWrap.data && recWrap.data.recommendations) || [];
          if (recs.length) {
            destination = recs[0].title || recs[0].slug || "";
            console.log("No destination in query — using top AI recommendation:", destination);
          }
        } catch (recErr) {
          console.error("FALLBACK RECOMMENDATION ERROR:", recErr);
        }
      }

      if (!destination) {
        alert(
          "We couldn't find a specific destination for that request. " +
          "Try mentioning a place name, or fill it in on the next page."
        );
      }

      var plannerUrl =
        "itinerary-planner.html" +
        "?destination=" + encodeURIComponent(destination) +
        "&days=" + encodeURIComponent(days) +
        "&budget=" + encodeURIComponent(budget) +
        "&style=" + encodeURIComponent(style);

      window.location.href = plannerUrl;

    } catch (err) {
      alert(explainTravelAIFetchError(err));
    }
  });
}

  var profileCta = document.getElementById("profileCta");
  if (profileCta) {
    try {
      if (localStorage.getItem("travelai_profile")) {
        profileCta.innerHTML =
          '<a href="travel-profile.html">Edit your travel profile</a> — keep preferences fresh · <a href="user-dashboard.html">User Dashboard</a>';
      }
    } catch (err) {
      /* ignore */
    }
  }
})();