/**
 * ui.js
 * Small shared helpers: date/time formatting that respects the user's
 * preferences, HTML escaping, accessible glossary tooltips, and toasts.
 */

const Fmt = (() => {
  const pad = (n) => String(n).padStart(2, "0");

  function esc(value) {
    return String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  /** Local calendar date as YYYY-MM-DD (the format used by <input type="date"> and journal entries). */
  function dateKey(d) {
    return `${String(d.getFullYear()).padStart(4, "0")}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }

  /** Local noon on a YYYY-MM-DD key. Noon keeps day arithmetic clear of DST edges. */
  function parseKey(key) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key || "");
    if (!m) return null;
    const d = new Date(2000, 0, 1, 12);
    d.setFullYear(Number(m[1]), Number(m[2]) - 1, Number(m[3])); // setFullYear avoids the 0-99 -> 1900s quirk
    return Number.isNaN(d.getTime()) || d.getMonth() !== Number(m[2]) - 1 ? null : d;
  }

  function timeOptions(seconds) {
    const t = typeof Settings !== "undefined" ? Settings.get("timeFormat") : "auto";
    const o = { hour: t === "24" ? "2-digit" : "numeric", minute: "2-digit" };
    if (seconds) o.second = "2-digit";
    if (t === "24") o.hourCycle = "h23";
    else if (t === "12") o.hour12 = true;
    return o;
  }

  const time = (d, { seconds = false } = {}) => d.toLocaleTimeString(undefined, timeOptions(seconds));
  const dateShort = (d) => d.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
  const dateMedium = (d) => d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
  const dateLong = (d) => d.toLocaleDateString(undefined, { weekday: "long", year: "numeric", month: "long", day: "numeric" });
  const monthYear = (d) => d.toLocaleDateString(undefined, { month: "long", year: "numeric" });
  const dateTime = (d, { tz = false } = {}) =>
    `${dateMedium(d)}, ${time(d)}${tz ? " " + (new Intl.DateTimeFormat(undefined, { timeZoneName: "short" }).formatToParts(d).find((p) => p.type === "timeZoneName") || {}).value : ""}`;

  const utcStamp = (d) =>
    `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())} UTC`;

  /** "in 3 days", "tomorrow", "today", "2 days ago" for whole local calendar days. */
  function relativeDay(target, from = new Date()) {
    const a = new Date(target.getFullYear(), target.getMonth(), target.getDate());
    const b = new Date(from.getFullYear(), from.getMonth(), from.getDate());
    const diff = Math.round((a - b) / 86400000);
    if (diff === 0) return "Today";
    if (diff === 1) return "Tomorrow";
    if (diff === -1) return "Yesterday";
    return diff > 0 ? `In ${diff} days` : `${-diff} days ago`;
  }

  /** "5 d 3 h", "3 h 12 min" */
  function duration(ms) {
    const abs = Math.abs(ms);
    const d = Math.floor(abs / 86400000);
    const h = Math.floor((abs % 86400000) / 3600000);
    const m = Math.floor((abs % 3600000) / 60000);
    if (d >= 2) return `${d} d ${h} h`;
    if (d === 1) return `1 d ${h} h`;
    if (h >= 1) return `${h} h ${m} min`;
    return `${m} min`;
  }

  return { pad, esc, dateKey, parseKey, time, dateShort, dateMedium, dateLong, monthYear, dateTime, utcStamp, relativeDay, duration };
})();

/* ------------------------------------------------------------------ */

/**
 * Glossary tooltips. Any <button class="term" data-term="key"> shows the
 * definition on hover, keyboard focus or tap, and Escape dismisses it.
 */
const Glossary = (() => {
  const TERMS = {
    illumination: "The share of the Moon's visible disc that is lit by the Sun, as seen from Earth.",
    age: "Days since the most recent new moon. The average cycle is about 29.5 days.",
    waxing: "Waxing means the lit part is growing from night to night, on the way from new moon to full moon.",
    waning: "Waning means the lit part is shrinking from night to night, on the way from full moon to new moon.",
    terminator: "The line between day and night on the Moon. Shadows are longest there, so craters near it look most dramatic.",
    synodic: "The time from one new moon to the next: 29.53 days on average, though any single cycle can differ by several hours.",
    selenographic: "Latitude and longitude on the Moon. Longitude 0° is the centre of the side that faces Earth; east is positive, west is negative.",
    libration: "A slow wobble in the Moon's orientation that lets us see about 59% of its surface over time instead of exactly half.",
    mare: "A dark, smooth plain made of ancient lava flows. 'Maria' is the plural; the word is Latin for 'seas'.",
    sunelev: "How high the Sun stands above the local horizon, in degrees. Zero or less means night. This is approximate because it ignores libration.",
    umbral: "How deeply the Moon sinks into Earth's dark inner shadow. 1.0 means it is just entirely inside; larger means total. Below 0 means it only grazes the faint outer shadow.",
    penumbral: "The Moon passes only through Earth's faint outer shadow. The dimming is slight and often hard to notice.",
    totality: "The phase when the Moon is entirely inside Earth's umbra (lunar eclipse), or when it entirely covers the Sun (solar eclipse).",
    annular: "The Moon is too far from Earth to cover the Sun completely, leaving a bright ring of sunlight around it.",
    greatest: "The moment when the eclipse is at its deepest, with the Moon, Earth and Sun most nearly aligned.",
    sunmag: "The fraction of the Sun's diameter covered by the Moon at greatest eclipse. Values above 1 are total eclipses.",
    central: "How long the eclipse is total or annular at the point on Earth where it lasts longest.",
    altitude: "Height above the horizon, in degrees. 0° is the horizon and 90° is straight overhead.",
  };

  let tip, activeEl, hideTimer;

  function ensureTip() {
    if (tip) return tip;
    tip = document.createElement("div");
    tip.className = "tooltip";
    tip.id = "tooltip";
    tip.setAttribute("role", "tooltip");
    tip.hidden = true;
    document.body.appendChild(tip);
    return tip;
  }

  function place(el) {
    const r = el.getBoundingClientRect();
    const t = ensureTip();
    const tw = t.offsetWidth, th = t.offsetHeight;
    const vw = document.documentElement.clientWidth;
    let left = Math.min(Math.max(8, r.left + r.width / 2 - tw / 2), vw - tw - 8);
    let top = r.bottom + 8;
    if (top + th > window.innerHeight - 8 && r.top - th - 8 > 8) top = r.top - th - 8;
    t.style.left = `${left + window.scrollX}px`;
    t.style.top = `${top + window.scrollY}px`;
  }

  function show(el) {
    const text = TERMS[el.dataset.term];
    if (!text) return;
    clearTimeout(hideTimer);
    const t = ensureTip();
    t.textContent = text;
    t.hidden = false;
    activeEl = el;
    el.setAttribute("aria-describedby", "tooltip");
    place(el);
  }

  function hide() {
    if (!tip || tip.hidden) return;
    tip.hidden = true;
    if (activeEl) activeEl.removeAttribute("aria-describedby");
    activeEl = null;
  }

  function init() {
    const isTerm = (e) => e.target.closest && e.target.closest(".term");
    document.addEventListener("mouseover", (e) => { const el = isTerm(e); if (el) show(el); });
    document.addEventListener("mouseout", (e) => { if (isTerm(e)) hideTimer = setTimeout(hide, 80); });
    document.addEventListener("focusin", (e) => { const el = isTerm(e); if (el) show(el); });
    document.addEventListener("focusout", (e) => { if (isTerm(e)) hide(); });
    document.addEventListener("click", (e) => {
      const el = isTerm(e);
      if (el) { activeEl === el && !tip.hidden ? hide() : show(el); }
      else hide();
    });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") hide(); });
    window.addEventListener("scroll", hide, { passive: true });
    window.addEventListener("resize", hide);
  }

  /** Markup for a glossary term, for use inside template strings. */
  function term(key, label) {
    return `<button type="button" class="term" data-term="${key}">${Fmt.esc(label)}</button>`;
  }

  return { init, term, TERMS };
})();

/* ------------------------------------------------------------------ */

const Toast = (() => {
  let host;
  function show(message, { type = "info", ms = 4500 } = {}) {
    if (!host) {
      host = document.createElement("div");
      host.className = "toasts";
      host.setAttribute("role", "status");
      host.setAttribute("aria-live", "polite");
      document.body.appendChild(host);
    }
    const item = document.createElement("div");
    item.className = `toast toast--${type}`;
    item.textContent = message;
    host.appendChild(item);
    setTimeout(() => item.remove(), ms);
  }
  return { show };
})();
