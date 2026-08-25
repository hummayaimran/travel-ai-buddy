/**
 * Shared API base + fetch helper so pages do not fail silently on non-JSON errors
 * or show misleading "start Django" when the issue is file://, CORS, or wrong port.
 */
(function (global) {
  "use strict";

  var STORAGE_KEY = "travelai_api_base";
  var DEFAULT_BASE = "http://127.0.0.1:8000";

  function normalizeBase(url) {
    if (!url || !String(url).trim()) {
      return DEFAULT_BASE;
    }
    return String(url).trim().replace(/\/+$/, "");
  }

  function getTravelAIApiBase() {
    try {
      var fromStore = localStorage.getItem(STORAGE_KEY);
      if (fromStore && fromStore.trim()) {
        return normalizeBase(fromStore);
      }
    } catch (ignore) {
      /* private mode */
    }
    return normalizeBase(DEFAULT_BASE);
  }

  function setTravelAIApiBase(url) {
    try {
      if (url && String(url).trim()) {
        localStorage.setItem(STORAGE_KEY, normalizeBase(url));
      } else {
        localStorage.removeItem(STORAGE_KEY);
      }
    } catch (ignore) {
      /* ignore */
    }
  }

  /**
   * @param {string} path e.g. "/api/nlp/parse/"
   * @param {RequestInit} options
   * @returns {Promise<{ ok: boolean, status: number, data: object, response: Response }>}
   */
  async function travelAIFetch(path, options) {
    options = options || {};
    var base = getTravelAIApiBase();
    var p = path.charAt(0) === "/" ? path : "/" + path;
    var url = base + p;

    var headers = {};
    if (options.headers) {
      Object.keys(options.headers).forEach(function (k) {
        headers[k] = options.headers[k];
      });
    }
    var method = options.method || "GET";
    var body = options.body;
    if (body != null && typeof body === "string") {
      if (!headers["Content-Type"] && !headers["content-type"]) {
        headers["Content-Type"] = "application/json";
      }
    }

    var res = await fetch(url, {
      method: method,
      headers: headers,
      body: body
    });
    var text = await res.text();
    var data = {};
    if (text) {
      try {
        data = JSON.parse(text);
      } catch (jsonErr) {
        data = {
          error:
            "Server returned non-JSON (HTTP " +
            res.status +
            "). Often MongoDB is down or Django crashed — check the terminal where runserver is running. API URL: " +
            base
        };
      }
    }
    return { ok: res.ok, status: res.status, data: data, response: res };
  }

  function explainTravelAIFetchError(err) {
    var base = getTravelAIApiBase();
    if (typeof global.location !== "undefined" && global.location.protocol === "file:") {
      return (
        "This page is opened as file:// — the browser blocks calls to " +
        base +
        ". Open the site with Live Server (or any http:// URL), then try again."
      );
    }
    if (err && err.name === "TypeError") {
      return (
        "Network error: could not reach " +
        base +
        ". Start: cd backend → python manage.py runserver (MongoDB running). " +
        "Wrong port? In the console run: localStorage.travelai_api_base = \"http://127.0.0.1:PORT\""
      );
    }
    return (err && err.message) || String(err);
  }

  global.getTravelAIApiBase = getTravelAIApiBase;
  global.setTravelAIApiBase = setTravelAIApiBase;
  global.travelAIFetch = travelAIFetch;
  global.explainTravelAIFetchError = explainTravelAIFetchError;

  if (typeof global.location !== "undefined" && global.location.search) {
    try {
      var qs = new URLSearchParams(global.location.search);
      var qapi = qs.get("api_base") || qs.get("api");
      if (qapi && qapi.trim()) {
        setTravelAIApiBase(qapi.trim());
      }
    } catch (ignore2) {
      /* ignore */
    }
  }
})(typeof window !== "undefined" ? window : globalThis);
