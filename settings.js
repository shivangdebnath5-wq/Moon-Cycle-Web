/**
 * settings.js
 * Preference store (persisted to localStorage) and the settings panel.
 *
 * The storage key and the autoRotate / liveMode keys are unchanged from the
 * original app, so existing visitors keep their saved preferences.
 *
 * Earlier versions kept a private copy of the settings inside the panel
 * and re-saved it on every change, which could overwrite a newer value
 * written elsewhere (for example liveMode switching itself off when you
 * browsed to another date). There is now a single source of truth.
 */

const Settings = (() => {
  const STORAGE_KEY = "mooncycle.settings.v1";

  const defaults = {
    autoRotate: true,
    liveMode: true,
    hemisphere: "north", // "north" | "south": which way up the Moon appears
    timeFormat: "auto", // "auto" | "24" | "12"
    weekStart: 0, // 0 Sunday, 1 Monday
    motion: "auto", // "auto" follows the OS; "reduce" forces reduced motion
    location: null, // { lat, lon, source } used only for eclipse visibility
  };

  const validators = {
    autoRotate: (v) => typeof v === "boolean",
    liveMode: (v) => typeof v === "boolean",
    hemisphere: (v) => v === "north" || v === "south",
    timeFormat: (v) => v === "auto" || v === "24" || v === "12",
    weekStart: (v) => v === 0 || v === 1,
    motion: (v) => v === "auto" || v === "reduce",
    location: (v) =>
      v === null ||
      (v && typeof v === "object" &&
        Number.isFinite(v.lat) && v.lat >= -90 && v.lat <= 90 &&
        Number.isFinite(v.lon) && v.lon >= -180 && v.lon <= 180),
  };

  let state = { ...defaults };
  let storageAvailable = true;
  const listeners = new Set();

  function sanitize(raw) {
    const out = { ...defaults };
    if (raw && typeof raw === "object") {
      for (const key of Object.keys(defaults)) {
        if (key in raw && validators[key](raw[key])) out[key] = raw[key];
      }
    }
    return out;
  }

  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      state = raw ? sanitize(JSON.parse(raw)) : { ...defaults };
    } catch (e) {
      storageAvailable = false;
      state = { ...defaults };
    }
    return { ...state };
  }

  function persist() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
      storageAvailable = false; // private mode / quota: preferences last for this visit only
    }
  }

  function get(key) {
    return key ? state[key] : { ...state };
  }

  function set(key, value) {
    if (!(key in defaults) || !validators[key](value)) return false;
    if (JSON.stringify(state[key]) === JSON.stringify(value)) return true;
    state[key] = value;
    persist();
    listeners.forEach((fn) => fn(key, value, { ...state }));
    return true;
  }

  function reset() {
    const old = state;
    state = { ...defaults };
    persist();
    Object.keys(defaults).forEach((k) => {
      if (JSON.stringify(old[k]) !== JSON.stringify(state[k])) {
        listeners.forEach((fn) => fn(k, state[k], { ...state }));
      }
    });
  }

  function onChange(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  }

  const prefersReducedMotion = () =>
    !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);

  /** True when motion should be minimised, by system or by user choice. */
  function reducedMotion() {
    return state.motion === "reduce" || prefersReducedMotion();
  }

  /* ---------- panel UI ---------- */

  function formatLocation(loc) {
    if (!loc) return "Not set";
    const ns = loc.lat >= 0 ? "N" : "S";
    const ew = loc.lon >= 0 ? "E" : "W";
    return `${Math.abs(loc.lat).toFixed(2)}° ${ns}, ${Math.abs(loc.lon).toFixed(2)}° ${ew}`;
  }

  /**
   * Wires the panel. Controls are found by data attributes so the markup
   * can change without touching this code:
   *   [data-setting="autoRotate"]  checkbox
   *   [data-setting="hemisphere"]  radio group (name per setting)
   *   [data-setting="timeFormat"]  select
   */
  function initPanel(panelEl, toggleEl) {
    const syncControls = () => {
      panelEl.querySelectorAll("[data-setting]").forEach((el) => {
        const key = el.dataset.setting;
        if (el.type === "checkbox") {
          el.checked = key === "motion" ? reducedMotion() : !!state[key];
          if (key === "motion") el.disabled = prefersReducedMotion();
        } else if (el.type === "radio") {
          el.checked = String(state[key]) === el.value;
        } else {
          el.value = String(state[key]);
        }
      });
      const locText = panelEl.querySelector("#setting-location-text");
      if (locText) locText.textContent = formatLocation(state.location);
      const clearBtn = panelEl.querySelector("#setting-location-clear");
      if (clearBtn) clearBtn.hidden = !state.location;
      const note = panelEl.querySelector("#setting-storage-note");
      if (note) note.hidden = storageAvailable;
    };

    panelEl.addEventListener("change", (e) => {
      const el = e.target.closest("[data-setting]");
      if (!el) return;
      const key = el.dataset.setting;
      let value;
      if (el.type === "checkbox") value = key === "motion" ? (el.checked ? "reduce" : "auto") : el.checked;
      else if (key === "weekStart") value = Number(el.value);
      else value = el.value;
      set(key, value);
    });

    panelEl.querySelector("#setting-location-clear")?.addEventListener("click", () => set("location", null));
    panelEl.querySelector("#setting-reset")?.addEventListener("click", () => {
      reset();
      syncControls();
    });

    onChange(syncControls);
    syncControls();

    // open / close
    let lastFocus = null;
    function open() {
      lastFocus = document.activeElement;
      panelEl.classList.add("is-open");
      toggleEl.setAttribute("aria-expanded", "true");
      const first = panelEl.querySelector("input, select, button");
      if (first) first.focus({ preventScroll: true });
    }
    function close({ restoreFocus = true } = {}) {
      if (!panelEl.classList.contains("is-open")) return;
      panelEl.classList.remove("is-open");
      toggleEl.setAttribute("aria-expanded", "false");
      if (restoreFocus) (lastFocus && document.contains(lastFocus) ? lastFocus : toggleEl).focus({ preventScroll: true });
    }
    toggleEl.addEventListener("click", () => (panelEl.classList.contains("is-open") ? close() : open()));
    document.addEventListener("click", (e) => {
      if (panelEl.classList.contains("is-open") && !panelEl.contains(e.target) && !toggleEl.contains(e.target)) {
        close({ restoreFocus: false });
      }
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") close();
    });
    window.addEventListener("hashchange", () => close({ restoreFocus: false }));

    return { open, close };
  }

  return { load, get, set, reset, onChange, initPanel, reducedMotion, formatLocation, defaults };
})();
