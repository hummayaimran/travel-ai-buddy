const plannerForm = document.getElementById("plannerForm");
const planResult = document.getElementById("planResult");
const savePlanBtn = document.getElementById("savePlanBtn");
const planMessage = document.getElementById("planMessage");
const PLANS_KEY = "travelai_saved_plans";
const TOKEN_KEY = "travelai_token";
let latestPlan = null;
let tripMapInstance = null;

const urlParams = new URLSearchParams(window.location.search);
const destinationParam = urlParams.get("destination");
const daysParam = urlParams.get("days");
const budgetParam = urlParams.get("budget");
const styleParam = urlParams.get("style");

const destinationInput = document.getElementById("destination");
const daysInput = document.getElementById("days");
const budgetInput = document.getElementById("budget");
const styleInput = document.getElementById("style");

if (destinationParam && destinationInput) {
  destinationInput.value = destinationParam;
}

if (daysParam && daysInput) {
  daysInput.value = daysParam;
}

if (budgetParam && budgetInput) {
  const budgetValue = budgetParam.trim().toLowerCase();
  const existingBudget = Array.from(budgetInput.options || []).find(
    option => option.value.toLowerCase() === budgetValue
  );

  if (existingBudget) {
    budgetInput.value = existingBudget.value;
  }
}

if (styleParam && styleInput) {
  const styleValue = styleParam.trim().toLowerCase();
  const existingStyle = Array.from(styleInput.options || []).find(
    option => option.value.toLowerCase() === styleValue
  );

  if (existingStyle) {
    styleInput.value = existingStyle.value;
  }
}

function renderPlanFromServer(plan) {
  const rows = plan.itinerary || [];

  const items = rows.map(row => {
    const distanceInfo = row.distance_km > 0
      ? `<div class="day-distance">🚗 ~${row.distance_km} km · ~${row.estimated_travel_time_mins} mins travel between stops</div>`
      : "";
    return `
      <li data-day="${row.day}">
        <strong>Day ${row.day}:</strong>
        <span class="itinerary-text" contenteditable="false">${row.text}</span>
        ${distanceInfo}
      </li>
    `;
  });

  const costs = plan.cost_estimate || {};
  const total = Number(costs.total || 0);

  const budgetLabel = (plan.budget || "standard")
    .charAt(0).toUpperCase() + (plan.budget || "standard").slice(1);

  const costSection = total
    ? `
      <div class="cost-estimate">
        <h3>Estimated Trip Cost (${budgetLabel} tier)</h3>
        <p>Transport: ${Number(costs.transport || 0).toLocaleString("en-PK")} PKR</p>
        <p>Accommodation: ${Number(costs.accommodation || 0).toLocaleString("en-PK")} PKR</p>
        <p>Meals: ${Number(costs.meals || 0).toLocaleString("en-PK")} PKR</p>
        <p>Activities: ${Number(costs.activities || 0).toLocaleString("en-PK")} PKR</p>
        <strong>Estimated Total: ${total.toLocaleString("en-PK")} PKR</strong>
      </div>
    `
    : "";

  const totalDistance = Number(plan.total_distance_km || 0);
  const tripDistanceSection = totalDistance > 0
    ? `<p class="trip-distance-summary">🗺️ Estimated total travel: ${totalDistance} km (~${plan.total_travel_time_mins || 0} mins) across the trip</p>`
    : "";

  const budgetWarningSection = plan.budget_warning_message
    ? `
      <div class="budget-warning">
        <h3>💰 Budget Adjustment Notice</h3>
        <p>${plan.budget_warning_message}</p>
      </div>
    `
    : "";

  const weatherAdvisory = plan.weather_advisory;
  const weatherSection = weatherAdvisory
    ? `
      <div class="weather-advisory">
        <h3>⚠️ Weather Advisory</h3>
        <p>${weatherAdvisory.message}</p>
      </div>
    `
    : "";

  planResult.innerHTML = `
    <p><strong>${plan.destination}</strong> · ${plan.days} days · ${budgetLabel} budget · ${plan.style} style</p>
    ${costSection}
    ${tripDistanceSection}
    ${budgetWarningSection}
    ${weatherSection}
    <h3>Itinerary</h3>
    <ul id="itineraryList">${items.join("")}</ul>
    <button type="button" class="btn btn-ghost btn-small" id="editItineraryBtn">Edit Itinerary</button>
  `;

  setupItineraryEditing();
  renderTripMap(plan);
}

function renderTripMap(plan) {
  const mapContainer = document.getElementById("tripMap");
  if (!mapContainer || typeof L === "undefined") return;

  const dayColors = ["#e74c3c", "#3498db", "#2ecc71", "#f39c12", "#9b59b6", "#1abc9c", "#e67e22"];

  const allMarkers = [];
  (plan.itinerary || []).forEach(day => {
    (day.coordinates || []).forEach(coord => {
      if (coord.lat != null && coord.lng != null) {
        allMarkers.push({ ...coord, day: day.day });
      }
    });
  });

  const center = plan.map_center;

  if (!center && allMarkers.length === 0) {
    mapContainer.style.display = "none";
    return;
  }

  mapContainer.style.display = "block";
  mapContainer.innerHTML = "";

  const startLat = center ? center.lat : allMarkers[0].lat;
  const startLng = center ? center.lng : allMarkers[0].lng;

  if (tripMapInstance) {
    tripMapInstance.remove();
    tripMapInstance = null;
  }

  tripMapInstance = L.map("tripMap").setView([startLat, startLng], 12);

  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    attribution: "&copy; OpenStreetMap contributors",
    maxZoom: 18,
  }).addTo(tripMapInstance);

  if (center) {
    L.marker([center.lat, center.lng])
      .addTo(tripMapInstance)
      .bindPopup(`<strong>${plan.destination}</strong>`);
  }

  allMarkers.forEach(m => {
    const color = dayColors[(m.day - 1) % dayColors.length];
    L.circleMarker([m.lat, m.lng], {
      radius: 8,
      fillColor: color,
      color: "#fff",
      weight: 2,
      fillOpacity: 0.9,
    })
      .addTo(tripMapInstance)
      .bindPopup(`<strong>Day ${m.day}</strong><br>${m.name}`);
  });

  if (allMarkers.length > 0) {
    const bounds = allMarkers.map(m => [m.lat, m.lng]);
    if (center) bounds.push([center.lat, center.lng]);
    tripMapInstance.fitBounds(bounds, { padding: [30, 30] });
  }
}

function setupItineraryEditing() {
  const editBtn = document.getElementById("editItineraryBtn");
  const list = document.getElementById("itineraryList");
  if (!editBtn || !list) return;

  let isEditing = false;

  editBtn.addEventListener("click", () => {
    isEditing = !isEditing;

    const spans = list.querySelectorAll(".itinerary-text");
    spans.forEach(span => {
      span.contentEditable = isEditing ? "true" : "false";
      span.classList.toggle("editing", isEditing);
    });

    if (isEditing) {
      editBtn.textContent = "Save Changes";
    } else {
      editBtn.textContent = "Edit Itinerary";

      if (latestPlan) {
        const items = list.querySelectorAll("li[data-day]");
        const updatedItinerary = Array.from(items).map(li => ({
          day: Number(li.getAttribute("data-day")),
          text: li.querySelector(".itinerary-text").textContent.trim(),
          places: [],
          coordinates: []
        }));
        latestPlan.itinerary = updatedItinerary;

        if (planMessage) {
          planMessage.textContent = "Itinerary updated. Click Save Plan to keep these changes.";
        }
      }
    }
  });
}

if (plannerForm && planResult) {
  plannerForm.addEventListener("submit", async event => {
    event.preventDefault();

    const destination = destinationInput.value.trim();
    const days = Number(daysInput.value);
    const budget = budgetInput.value;
    const style = styleInput.value;

    if (!destination || !days) {
      planResult.innerHTML = "<p>Please enter destination and days.</p>";
      return;
    }

    planResult.innerHTML = "<p>Generating itinerary…</p>";
    if (savePlanBtn) savePlanBtn.disabled = true;
    if (planMessage) planMessage.textContent = "";

    try {
      const wrap = await travelAIFetch("/planner/generate/", {
        method: "POST",
        body: JSON.stringify({ destination, days, budget, style })
      });

      const data = wrap.data || {};

      if (!wrap.ok) {
        planResult.innerHTML =
          `<p>${data.error || "Could not generate plan (HTTP " + wrap.status + ")."}</p>`;
        latestPlan = null;
        return;
      }

      const plan = data.plan;

      if (!plan) {
        planResult.innerHTML = "<p>Invalid response from server.</p>";
        latestPlan = null;
        return;
      }

      latestPlan = {
        id: Date.now(),
        title: plan.title,
        meta: plan.meta,
        destination: plan.destination,
        days: plan.days,
        budget: plan.budget,
        style: plan.style,
        itinerary: plan.itinerary,
        createdAt: plan.createdAt || plan.created_at
      };

      renderPlanFromServer(plan);

      if (savePlanBtn) savePlanBtn.disabled = false;
    } catch (error) {
      planResult.innerHTML =
        "<p>" + explainTravelAIFetchError(error) + "</p>";
      latestPlan = null;
    }
  });
}

function renderSavedPlans() {
  let plans = [];

  try {
    const raw = localStorage.getItem(PLANS_KEY);
    plans = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(plans)) plans = [];
  } catch (error) {
    plans = [];
  }

  const listEl = document.getElementById("savedPlansList");
  if (!listEl) return;

  if (!plans.length) {
    listEl.innerHTML =
      "<p>No saved plans yet. Generate and save your first plan above.</p>";
    return;
  }

  let html = "<ul class='saved-plans-ul'>";

  plans.forEach((p, i) => {
    const planId = encodeURIComponent(String(p.id || ""));

    html += `
      <li class="saved-plan-item">
        <div class="saved-plan-info">
          <div class="saved-plan-title">${p.title || "Plan " + (i + 1)}</div>
          <div class="saved-plan-meta">${p.destination} · ${p.days} days · ${p.budget}</div>
        </div>
        <a href="plan-detail-saved.html?id=${planId}" class="btn btn-ghost btn-small">View</a>
      </li>
    `;
  });

  html += "</ul>";
  listEl.innerHTML = html;
}

if (savePlanBtn) {
  savePlanBtn.addEventListener("click", async () => {
    if (!latestPlan) return;

    let plans = [];

    try {
      const raw = localStorage.getItem(PLANS_KEY);
      plans = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(plans)) plans = [];
    } catch (error) {
      plans = [];
    }

    plans.unshift(latestPlan);
    localStorage.setItem(PLANS_KEY, JSON.stringify(plans));
    renderSavedPlans();

    const token = localStorage.getItem(TOKEN_KEY) || "";

    if (token) {
      try {
        const wrap = await travelAIFetch("/plans/", {
          method: "POST",
          headers: { Authorization: `Bearer ${token}` },
          body: JSON.stringify(latestPlan)
        });

        const data = wrap.data || {};

        if (wrap.ok && data.id) {
          latestPlan.id = data.id;
        }
      } catch (error) {}
    }

    if (planMessage) {
      planMessage.innerHTML =
        `Plan saved. <a href="plan-detail-saved.html?id=${latestPlan.id}">Open saved detail</a>`;
    }
  });
}

renderSavedPlans();