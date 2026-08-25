(function () {
    "use strict";

    var params = new URLSearchParams(window.location.search);
    var slug = params.get("slug") || "";

    var titleEl = document.getElementById("detailTitle");
    var metaEl = document.getElementById("detailMeta");
    var descriptionEl = document.getElementById("detailDescription");
    var imageEl = document.getElementById("detailImage");
    var priceEl = document.getElementById("detailPrice");
    var ratingEl = document.getElementById("detailRating");
    var planBtn = document.getElementById("planBtn");

    if (!slug) {
        if (titleEl) {
            titleEl.textContent = "Destination not found";
        }

        if (descriptionEl) {
            descriptionEl.textContent =
                "No destination was selected.";
        }

        return;
    }

    console.log("Loading destination:", slug);

    travelAIFetch(
        "/destinations/" + encodeURIComponent(slug) + "/",
        {}
    )
        .then(function (wrap) {

            console.log("DESTINATION API RESPONSE:", wrap);
            console.log("DESTINATION API JSON:", JSON.stringify(wrap, null, 2));

            if (!wrap.ok) {
                throw new Error(
                    "Destination API failed: HTTP " + wrap.status
                );
            }

            if (!wrap.data || !wrap.data.destination) {
                throw new Error("Destination data not found.");
            }

            var d = wrap.data.destination;

            console.log("DESTINATION DATA:", d);

            if (titleEl) {
                titleEl.textContent = d.title || "Destination";
            }

            if (metaEl) {
                metaEl.textContent = d.meta || "City · Year-round";
            }

            if (descriptionEl) {
                descriptionEl.textContent =
                    d.description || "No description available.";
            }

            if (priceEl) {
                priceEl.textContent = d.price || "~ -- PKR";
            }

            if (ratingEl) {
                ratingEl.textContent = d.rating || "★ --";
            }

            if (imageEl && d.image) {
                imageEl.style.backgroundImage =
                    "url('" + d.image + "')";
            }

            if (planBtn && d.title) {
                planBtn.href =
                    "itinerary-planner.html?destination=" +
                    encodeURIComponent(d.title);

                console.log(
                    "Plan button destination:",
                    d.title
                );
            }
        })
        .catch(function (error) {

            console.error(
                "DESTINATION DETAIL ERROR:",
                error
            );

            if (titleEl) {
                titleEl.textContent =
                    "Unable to load destination";
            }

            if (descriptionEl) {
                descriptionEl.textContent =
                    "Could not load destination details. Please go back and try again.";
            }
        });

})();