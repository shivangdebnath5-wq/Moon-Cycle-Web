/**
 * events.js
 * Eclipse catalogue and the Eclipses view.
 *
 * DATA SOURCE
 *  Dates, types, magnitudes, durations and visibility regions are copied from
 *  NASA GSFC's eclipse decade tables (Fred Espenak; eclipse.gsfc.nasa.gov),
 *  2026-2030. Region abbreviations are spelled out ("e Asia" -> "eastern
 *  Asia"); nothing else is paraphrased. Times in NASA's tables are Terrestrial
 *  Dynamical Time (TD), so they are stored as TD and converted to UT here.
 *
 * "GLOBAL" vs "YOUR LOCATION"
 *  Global visibility is NASA's published region list. Local visibility is only
 *  claimed where it can be computed honestly:
 *   - Lunar eclipses: whether the Moon is above the horizon during the eclipse
 *     at the observer's latitude/longitude (the Moon sits opposite the Sun).
 *   - Solar eclipses: NOT computed. Local circumstances need the Moon's
 *     shadow path, so we send people to NASA's path maps instead.
 *
 * To extend the catalogue, add rows to CATALOG below in the same shape.
 */

const Events = (() => {
  const CATALOG = [
    // ---- lunar eclipses ----
    { id: "L-2026-03-03", kind: "lunar", type: "total", td: "2026-03-03T11:34:52Z", magnitude: 1.151, partial: "3 h 27 min", total: "58 min", partialMin: 207, regions: "eastern Asia, Australia, Pacific, Americas" },
    { id: "L-2026-08-28", kind: "lunar", type: "partial", td: "2026-08-28T04:14:04Z", magnitude: 0.93, partial: "3 h 18 min", partialMin: 198, regions: "eastern Pacific, Americas, Europe, Africa" },
    { id: "L-2027-02-20", kind: "lunar", type: "penumbral", td: "2027-02-20T23:14:06Z", magnitude: -0.057, regions: "Americas, Europe, Africa, Asia" },
    { id: "L-2027-07-18", kind: "lunar", type: "penumbral", td: "2027-07-18T16:04:09Z", magnitude: -1.068, regions: "eastern Africa, Asia, Australia, Pacific" },
    { id: "L-2027-08-17", kind: "lunar", type: "penumbral", td: "2027-08-17T07:14:59Z", magnitude: -0.525, regions: "Pacific, Americas" },
    { id: "L-2028-01-12", kind: "lunar", type: "partial", td: "2028-01-12T04:14:13Z", magnitude: 0.066, partial: "56 min", partialMin: 56, regions: "Americas, Europe, Africa" },
    { id: "L-2028-07-06", kind: "lunar", type: "partial", td: "2028-07-06T18:20:57Z", magnitude: 0.389, partial: "2 h 21 min", partialMin: 141, regions: "Europe, Africa, Asia, Australia" },
    { id: "L-2028-12-31", kind: "lunar", type: "total", td: "2028-12-31T16:53:15Z", magnitude: 1.246, partial: "3 h 29 min", total: "1 h 11 min", partialMin: 209, regions: "Europe, Africa, Asia, Australia, Pacific" },
    { id: "L-2029-06-26", kind: "lunar", type: "total", td: "2029-06-26T03:23:22Z", magnitude: 1.844, partial: "3 h 40 min", total: "1 h 42 min", partialMin: 220, regions: "Americas, Europe, Africa, Middle East" },
    { id: "L-2029-12-20", kind: "lunar", type: "total", td: "2029-12-20T22:43:12Z", magnitude: 1.117, partial: "3 h 33 min", total: "54 min", partialMin: 213, regions: "Americas, Europe, Africa, Asia" },
    { id: "L-2030-06-15", kind: "lunar", type: "partial", td: "2030-06-15T18:34:34Z", magnitude: 0.502, partial: "2 h 24 min", partialMin: 144, regions: "Europe, Africa, Asia, Australia" },
    { id: "L-2030-12-09", kind: "lunar", type: "penumbral", td: "2030-12-09T22:28:51Z", magnitude: -0.163, regions: "Americas, Europe, Africa, Asia" },
    // ---- solar eclipses ----
    { id: "S-2026-02-17", kind: "solar", type: "annular", td: "2026-02-17T12:13:05Z", magnitude: 0.963, central: "2 min 20 s", regions: "southern Argentina and Chile, southern Africa, Antarctica", path: "Antarctica" },
    { id: "S-2026-08-12", kind: "solar", type: "total", td: "2026-08-12T17:47:05Z", magnitude: 1.039, central: "2 min 18 s", regions: "northern North America, western Africa, Europe", path: "Arctic, Greenland, Iceland, Spain" },
    { id: "S-2027-02-06", kind: "solar", type: "annular", td: "2027-02-06T16:00:47Z", magnitude: 0.928, central: "7 min 51 s", regions: "South America, Antarctica, western and southern Africa", path: "Chile, Argentina, Atlantic" },
    { id: "S-2027-08-02", kind: "solar", type: "total", td: "2027-08-02T10:07:49Z", magnitude: 1.079, central: "6 min 23 s", regions: "Africa, Europe, Middle East, western and southern Asia", path: "Morocco, Spain, Algeria, Libya, Egypt, Saudi Arabia, Yemen, Somalia" },
    { id: "S-2028-01-26", kind: "solar", type: "annular", td: "2028-01-26T15:08:58Z", magnitude: 0.921, central: "10 min 27 s", regions: "eastern North America, Central and South America, western Europe, northwestern Africa", path: "Ecuador, Peru, Brazil, Suriname, Spain, Portugal" },
    { id: "S-2028-07-22", kind: "solar", type: "total", td: "2028-07-22T02:56:39Z", magnitude: 1.056, central: "5 min 10 s", regions: "Southeast Asia, East Indies, Australia, New Zealand", path: "Australia, New Zealand" },
    { id: "S-2029-01-14", kind: "solar", type: "partial", td: "2029-01-14T17:13:47Z", magnitude: 0.871, regions: "North America, Central America" },
    { id: "S-2029-06-12", kind: "solar", type: "partial", td: "2029-06-12T04:06:13Z", magnitude: 0.458, regions: "Arctic, Scandinavia, Alaska, northern Asia, northern Canada" },
    { id: "S-2029-07-11", kind: "solar", type: "partial", td: "2029-07-11T15:37:18Z", magnitude: 0.23, regions: "southern Chile, southern Argentina" },
    { id: "S-2029-12-05", kind: "solar", type: "partial", td: "2029-12-05T15:03:57Z", magnitude: 0.891, regions: "southern Argentina, southern Chile, Antarctica" },
    { id: "S-2030-06-01", kind: "solar", type: "annular", td: "2030-06-01T06:29:13Z", magnitude: 0.944, central: "5 min 21 s", regions: "Europe, northern Africa, Middle East, Asia, Arctic, Alaska", path: "Algeria, Tunisia, Greece, Turkey, Russia, northern China, Japan" },
    { id: "S-2030-11-25", kind: "solar", type: "total", td: "2030-11-25T06:51:37Z", magnitude: 1.047, central: "3 min 44 s", regions: "southern Africa, southern Indian Ocean, East Indies, Australia, Antarctica", path: "Botswana, South Africa, Australia" },
  ];

  const EXPLAIN = {
    "lunar-total": "The Moon passes completely into Earth's umbra, the dark core of its shadow, and usually turns a dim coppery red. Only sunlight bent through Earth's atmosphere reaches it. It is safe to watch with the naked eye.",
    "lunar-partial": "Part of the Moon enters Earth's umbra, so a dark bite appears on one side while the rest stays in the lighter penumbra. It is safe to watch with the naked eye.",
    "lunar-penumbral": "The Moon passes only through Earth's faint outer shadow. The dimming is subtle and many people cannot notice it by eye, so it is mainly of interest to careful observers and photographers.",
    "solar-total": "The Moon completely covers the Sun for people inside a narrow path, the path of totality. Everywhere else the eclipse is partial. Use certified eclipse glasses at all times except during the brief totality itself.",
    "solar-annular": "The Moon is too far from Earth to cover the Sun fully, leaving a bright ring around it. The Sun is never completely covered, so a certified solar filter is needed throughout.",
    "solar-partial": "From anywhere on Earth the Moon covers only part of the Sun. Always use certified eclipse glasses or a solar filter; ordinary sunglasses are not safe.",
  };

  const TITLES = {
    "lunar-total": "Total lunar eclipse", "lunar-partial": "Partial lunar eclipse", "lunar-penumbral": "Penumbral lunar eclipse",
    "solar-total": "Total solar eclipse", "solar-annular": "Annular solar eclipse", "solar-partial": "Partial solar eclipse",
  };

  const LINKS = {
    lunar: "https://eclipse.gsfc.nasa.gov/LEdecade/LEdecade2021.html",
    solar: "https://eclipse.gsfc.nasa.gov/SEgoogle/SEgoogle2021.html",
  };

  const events = CATALOG.map((ev) => {
    const year = Number(ev.td.slice(0, 4)) + 0.5;
    const ut = new Date(Date.parse(ev.td) - Astronomy.deltaT(year) * 1000); // NASA lists TD
    return { ...ev, ut, title: TITLES[`${ev.kind}-${ev.type}`], explain: EXPLAIN[`${ev.kind}-${ev.type}`] };
  }).sort((a, b) => a.ut - b.ut);

  const state = { filter: "all", showPast: false, geoBusy: false, geoMessage: "" };
  let host = {}, callbacks = {};

  /* ---------- queries ---------- */

  const all = () => events.slice();
  const coverageEnd = () => events[events.length - 1].ut;

  /** Next eclipse (optionally of one kind) after `from`. */
  function getNext(from = new Date(), kind) {
    return events.find((e) => e.ut > from && (!kind || e.kind === kind)) || null;
  }

  /** Eclipses whose greatest-eclipse moment falls on a local calendar day (YYYY-MM-DD). */
  function onDay(key) {
    return events.filter((e) => Fmt.dateKey(e.ut) === key);
  }

  /* ---------- local visibility ---------- */

  /**
   * For lunar eclipses only. Returns { level, text, altitude }.
   * level: "yes" | "part" | "no" | "unknown"
   */
  function lunarVisibility(ev, loc) {
    if (!loc) return { level: "unknown", text: "Set your location above to see whether the Moon is up during this eclipse." };
    const alt = (t) => Astronomy.getAntisolarAltitude(t, loc.lat, loc.lon);
    const altG = alt(ev.ut);
    // accurate to about 2 degrees (see Astronomy.getAntisolarAltitude), so say "about"
    const altText = `about ${Math.round(Math.abs(altG))}° ${altG >= 0 ? "above" : "below"} the horizon`;

    if (ev.partialMin) {
      const half = (ev.partialMin / 2) * 60000;
      const steps = 24;
      let up = 0;
      for (let i = 0; i <= steps; i++) if (alt(new Date(ev.ut.getTime() - half + (i * 2 * half) / steps)) > 0) up++;
      const share = up / (steps + 1);
      if (share > 0.97) return { level: "yes", text: `The Moon is above your horizon for the whole partial phase (${altText} at greatest eclipse).`, altitude: altG };
      if (share < 0.03) return { level: "no", text: `The Moon stays below your horizon during the partial phase (${altText} at greatest eclipse).`, altitude: altG };
      return { level: "part", text: `The Moon is above your horizon for part of the partial phase only (${altText} at greatest eclipse).`, altitude: altG };
    }
    if (altG > 2) return { level: "yes", text: `The Moon is above your horizon at greatest eclipse (${altText}).`, altitude: altG };
    if (altG < -2) return { level: "no", text: `The Moon is below your horizon at greatest eclipse (${altText}). It may rise or set during the eclipse, which lasts several hours.`, altitude: altG };
    return { level: "part", text: "The Moon is near your horizon at greatest eclipse, so it may be visible only for part of the eclipse.", altitude: altG };
  }

  /* ---------- rendering ---------- */

  const LEVEL_LABEL = { yes: "Visible", part: "Partly visible", no: "Not visible", unknown: "Location not set" };

  function typeBadge(ev) {
    const termKey = { penumbral: "penumbral", annular: "annular", total: "totality" }[ev.type];
    return `<span class="badge badge--${ev.kind}">${ev.kind === "lunar" ? "Lunar" : "Solar"}</span>` +
      `<span class="badge">${termKey ? Glossary.term(termKey, ev.type[0].toUpperCase() + ev.type.slice(1)) : "Partial"}</span>`;
  }

  function localRow(ev) {
    const loc = Settings.get("location");
    if (ev.kind === "solar") {
      return `<div class="event-row event-row--local"><dt>At your location</dt><dd>` +
        `<span class="chip chip--muted">Not computed</span> ` +
        `Whether you see this eclipse, and how much of the Sun is covered, depends on exactly where you stand relative to the Moon's shadow. ` +
        `Check NASA's <a href="${LINKS.solar}" target="_blank" rel="noopener noreferrer">eclipse path maps</a> or the region list above.` +
        `</dd></div>`;
    }
    const v = lunarVisibility(ev, loc);
    return `<div class="event-row event-row--local"><dt>At your location</dt><dd>` +
      `<span class="chip chip--${v.level}">${LEVEL_LABEL[v.level]}</span> ${Fmt.esc(v.text)}</dd></div>`;
  }

  function cardHtml(ev) {
    const past = ev.ut < new Date();
    const magLabel = ev.kind === "lunar" ? Glossary.term("umbral", "Umbral magnitude") : Glossary.term("sunmag", "Magnitude");
    const rows = [
      `<div class="event-row"><dt>${Glossary.term("greatest", "Greatest eclipse")}</dt><dd>${Fmt.dateTime(ev.ut, { tz: true })}<span class="muted"> · ${Fmt.utcStamp(ev.ut)}</span></dd></div>`,
      `<div class="event-row"><dt>${magLabel}</dt><dd>${ev.magnitude.toFixed(3)}</dd></div>`,
    ];
    if (ev.kind === "lunar" && ev.partial) rows.push(`<div class="event-row"><dt>Partial phase</dt><dd>${ev.partial}${ev.total ? `<span class="muted"> · ${Glossary.term("totality", "totality")} ${ev.total}</span>` : ""}</dd></div>`);
    if (ev.kind === "solar" && ev.central) rows.push(`<div class="event-row"><dt>${Glossary.term("central", "Central duration")}</dt><dd>${ev.central}</dd></div>`);
    rows.push(`<div class="event-row"><dt>Where on Earth <span class="chip chip--global">Global</span></dt><dd>Visible from ${Fmt.esc(ev.regions)}.` +
      (ev.path ? `<span class="muted"> Central path: ${Fmt.esc(ev.path)}.</span>` : "") + `</dd></div>`);
    rows.push(localRow(ev));

    return `<li class="event-card${past ? " is-past" : ""}" data-id="${ev.id}">` +
      `<div class="event-card__top"><div class="badges">${typeBadge(ev)}</div>` +
      `<span class="event-card__rel">${past ? "Past" : Fmt.relativeDay(ev.ut)}</span></div>` +
      `<h3 class="event-card__title">${ev.title}</h3>` +
      `<dl class="event-rows">${rows.join("")}</dl>` +
      `<p class="event-card__explain">${ev.explain}</p>` +
      `<div class="event-card__actions">` +
      `<button type="button" class="btn btn--ghost" data-action="goto" data-id="${ev.id}">View Moon on this date</button>` +
      `<button type="button" class="btn btn--ghost" data-action="save" data-id="${ev.id}"><span data-icon="bookmark" data-icon-size="16"></span>Save to journal</button>` +
      `</div></li>`;
  }

  function renderLocationPanel() {
    const loc = Settings.get("location");
    const panel = host.location;
    if (!panel) return;
    const status = loc
      ? `<p class="loc__status"><span data-icon="pin" data-icon-size="16"></span> Using <strong>${Settings.formatLocation(loc)}</strong> <span class="muted">(${loc.source === "device" ? "from your device" : "entered by you"})</span></p>`
      : `<p class="loc__status muted">No location set. Lunar-eclipse visibility below is shown for the whole globe only.</p>`;
    panel.innerHTML =
      `<h2 class="panel__title">Your location</h2>${status}` +
      `<div class="loc__controls">` +
      `<button type="button" class="btn" id="loc-use"${state.geoBusy ? " disabled" : ""}>${state.geoBusy ? "Locating…" : "Use my device location"}</button>` +
      (loc ? `<button type="button" class="btn btn--ghost" id="loc-clear">Clear</button>` : "") +
      `</div>` +
      `<form class="loc__form" id="loc-form" novalidate>` +
      `<label>Latitude<input type="text" id="loc-lat" inputmode="decimal" placeholder="e.g. 28.61" autocomplete="off" value="${loc && loc.source === "manual" ? loc.lat : ""}"></label>` +
      `<label>Longitude<input type="text" id="loc-lon" inputmode="decimal" placeholder="e.g. 77.21" autocomplete="off" value="${loc && loc.source === "manual" ? loc.lon : ""}"></label>` +
      `<button type="submit" class="btn">Set</button></form>` +
      `<p class="loc__msg" id="loc-msg" role="status">${Fmt.esc(state.geoMessage)}</p>` +
      `<p class="muted small">Latitude is positive north, longitude positive east. Your location stays in this browser and is used only for the calculation on this page.</p>`;
    Icons.hydrate(panel);
  }

  function render() {
    if (!host.list) return;
    renderLocationPanel();
    const now = new Date();
    let list = events.filter((e) => (state.filter === "all" || e.kind === state.filter) && (state.showPast || e.ut >= now));
    host.list.innerHTML = list.length
      ? list.map(cardHtml).join("")
      : `<li class="empty-state"><p><strong>No ${state.filter === "all" ? "" : state.filter + " "}eclipses to show.</strong></p>` +
        `<p class="muted">The built-in catalogue covers eclipses through ${Fmt.dateMedium(coverageEnd())}. ` +
        `${state.showPast ? "" : "Turn on “Show past eclipses” to see earlier ones, or "}see NASA's ` +
        `<a href="${LINKS.lunar}" target="_blank" rel="noopener noreferrer">lunar</a> and ` +
        `<a href="${LINKS.solar}" target="_blank" rel="noopener noreferrer">solar</a> eclipse tables for later years.</p></li>`;
    Icons.hydrate(host.list);

    host.filters?.querySelectorAll("[data-filter]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.filter === state.filter)));
    if (host.past) host.past.checked = state.showPast;
  }

  /* ---------- location input ---------- */

  function useDeviceLocation() {
    if (!navigator.geolocation) {
      state.geoMessage = "Your browser does not support location lookup. Enter coordinates instead.";
      return renderLocationPanel();
    }
    state.geoBusy = true;
    state.geoMessage = "";
    renderLocationPanel();
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        state.geoBusy = false;
        const lat = Math.round(pos.coords.latitude * 1000) / 1000;
        const lon = Math.round(pos.coords.longitude * 1000) / 1000;
        state.geoMessage = "";
        Settings.set("location", { lat, lon, source: "device" });
      },
      (err) => {
        state.geoBusy = false;
        state.geoMessage = err.code === 1 ? "Location permission was denied. You can enter coordinates instead."
          : err.code === 3 ? "Finding your location timed out. Try again or enter coordinates."
          : "Your location could not be determined. You can enter coordinates instead.";
        renderLocationPanel();
      },
      { enableHighAccuracy: false, timeout: 12000, maximumAge: 600000 }
    );
  }

  function submitManual(form) {
    const lat = Number(form.querySelector("#loc-lat").value.trim());
    const lon = Number(form.querySelector("#loc-lon").value.trim());
    const empty = !form.querySelector("#loc-lat").value.trim() || !form.querySelector("#loc-lon").value.trim();
    if (empty || !Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
      state.geoMessage = "Enter a latitude between −90 and 90 and a longitude between −180 and 180.";
      return renderLocationPanel();
    }
    state.geoMessage = "";
    Settings.set("location", { lat, lon, source: "manual" });
  }

  /* ---------- setup ---------- */

  /**
   * host: { list, filters, past, location } elements.
   * callbacks: { onGoToDate(date), onSaveToJournal({ date, title, notes }) }
   */
  function init(elements, cb) {
    host = elements;
    callbacks = cb;

    host.filters?.addEventListener("click", (e) => {
      const b = e.target.closest("[data-filter]");
      if (b) { state.filter = b.dataset.filter; render(); }
    });
    host.past?.addEventListener("change", () => { state.showPast = host.past.checked; render(); });

    host.list.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-action]");
      if (!btn) return;
      const ev = events.find((x) => x.id === btn.dataset.id);
      if (!ev) return;
      if (btn.dataset.action === "goto") callbacks.onGoToDate(Calendar.noonOf(ev.ut));
      if (btn.dataset.action === "save") {
        callbacks.onSaveToJournal({
          date: Fmt.dateKey(ev.ut),
          title: ev.title,
          notes: `${ev.title}. Greatest eclipse ${Fmt.dateTime(ev.ut, { tz: true })} (${Fmt.utcStamp(ev.ut)}).`,
        });
      }
    });

    host.location.addEventListener("click", (e) => {
      if (e.target.closest("#loc-use")) useDeviceLocation();
      if (e.target.closest("#loc-clear")) { state.geoMessage = ""; Settings.set("location", null); }
    });
    host.location.addEventListener("submit", (e) => { e.preventDefault(); submitManual(e.target); });

    Settings.onChange((key) => { if (key === "location" || key === "timeFormat") render(); });
    render();
  }

  return { init, render, all, getNext, onDay, lunarVisibility, coverageEnd, TITLES };
})();
