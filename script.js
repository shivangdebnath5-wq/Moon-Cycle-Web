/**
 * script.js
 * Application controller. Owns the shared date state and live mode, routes
 * between views (hash-based, so it works on GitHub Pages with no server
 * config), and connects the modules:
 *
 *   astronomy.js  lunar maths           settings.js  preferences
 *   moon.js       3D Moon               calendar.js  strip / grid / cards
 *   events.js     eclipses              surface.js   landmark explorer
 *   journal.js    observation journal   ui.js, icons.js  shared helpers
 */

(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const VIEWS = ["observe", "calendar", "surface", "events", "journal"];
  const VIEW_TITLES = { observe: "Observe", calendar: "Calendar", surface: "Surface explorer", events: "Eclipses", journal: "Journal" };
  const MIN_YEAR = 1900, MAX_YEAR = 2100;

  const els = {
    stage: $("moon-stage"), canvas: $("moon-canvas"), fallback: $("moon-fallback"), status: $("moon-status"),
    slotObserve: $("slot-observe"), slotSurface: $("slot-surface"),
    livePill: $("live-pill"), clock: $("live-clock"),
    phaseName: $("phase-name"), phaseIcon: $("phase-icon"), dateLabel: $("selected-date-label"),
    illum: $("stat-illum"), illumBar: $("illum-bar"), age: $("stat-age"),
    trend: $("stat-trend"), trendSub: $("stat-trend-sub"),
    nextFull: $("stat-next-full"), nextFullSub: $("stat-next-full-sub"), nextEclipse: $("next-eclipse"),
    dateInput: $("date-input"), upcoming: $("upcoming-grid"), strip: $("timeline-strip"),
    calGrid: $("cal-grid"), calTitle: $("cal-title"), calMonth: $("cal-month"), calYear: $("cal-year"),
    dayPanel: $("day-panel"), monthPhases: $("month-phases"),
  };

  let selectedDate = Calendar.noonOf(new Date()); // local noon of the chosen day
  let calView = { year: selectedDate.getFullYear(), month: selectedDate.getMonth() };
  let currentView = null;
  let routeKey = "";
  let moonOk = false;
  let monthGrid;
  let announce;

  const isLive = () => Settings.get("liveMode");
  /** The instant the readout describes: right now in live mode, local noon of the chosen day otherwise. */
  const moment = () => (isLive() ? new Date() : selectedDate);
  const setText = (el, text) => { if (el.textContent !== text) el.textContent = text; };

  /** Run a render step; one failing section should not blank the whole page. */
  function safe(label, fn) {
    try { fn(); } catch (err) {
      console.error(`Moon Cycle: ${label} failed`, err);
      Toast.show("Something went wrong updating the display. Try reloading the page.", { type: "error" });
    }
  }

  /* ------------------------------------------------------------------ */
  /* Date state                                                          */
  /* ------------------------------------------------------------------ */

  function setDate(date, { silent = false } = {}) {
    if (!(date instanceof Date) || Number.isNaN(date.getTime())) return;
    if (date.getFullYear() < MIN_YEAR || date.getFullYear() > MAX_YEAR) {
      Toast.show(`Dates are limited to ${MIN_YEAR}–${MAX_YEAR}.`);
      render();
      return;
    }
    const next = Calendar.noonOf(date);
    const today = Calendar.isSameDay(next, new Date());
    // Picking today while live keeps you live; picking any other day means you are browsing.
    if (isLive() && !today) Settings.set("liveMode", false);
    selectedDate = next;
    calView = { year: next.getFullYear(), month: next.getMonth() };
    render();
    if (!silent) announce(`${Fmt.dateLong(next)}: ${describeDay(next)}`);
  }

  function goLive() {
    selectedDate = Calendar.noonOf(new Date());
    calView = { year: selectedDate.getFullYear(), month: selectedDate.getMonth() };
    if (!isLive()) Settings.set("liveMode", true); // its listener renders
    else render();
    announce("Showing the Moon right now.");
  }

  function describeDay(date) {
    const info = Astronomy.getPhaseInfo(date);
    return `${info.phaseName}, ${Math.round(info.illumination * 100)}% illuminated`;
  }

  function jumpPhase(direction) {
    const key = Fmt.dateKey(selectedDate);
    let target;
    if (direction > 0) {
      target = Astronomy.getUpcomingPrimaryPhases(selectedDate, 4).find((ev) => Fmt.dateKey(ev.date) > key);
    } else {
      const from = new Date(selectedDate.getTime() - 40 * 86400000);
      target = Astronomy.getPrimaryPhasesBetween(from, selectedDate).filter((ev) => Fmt.dateKey(ev.date) < key).pop();
    }
    if (target) setDate(target.date);
  }

  /* ------------------------------------------------------------------ */
  /* Rendering                                                           */
  /* ------------------------------------------------------------------ */

  function renderReadout() {
    const m = moment();
    const info = Astronomy.getPhaseInfo(m);
    const south = Settings.get("hemisphere") === "south";

    setText(els.phaseName, info.phaseName);
    els.phaseIcon.innerHTML = MoonIcon.svg(info.fraction, { size: 40, southern: south });
    setText(els.dateLabel, Fmt.dateLong(selectedDate));
    setText(els.illum, `${info.illuminationPct.toFixed(1)}%`);
    els.illumBar.style.width = `${info.illuminationPct}%`;
    setText(els.age, `${info.age.toFixed(1)} days`);
    els.trend.innerHTML = info.waxing ? Glossary.term("waxing", "Waxing") : Glossary.term("waning", "Waning");
    setText(els.trendSub, info.waxing ? "Lit part is growing" : "Lit part is shrinking");

    const nextFull = Astronomy.getUpcomingPrimaryPhases(m, 4).find((p) => p.key === "full");
    setText(els.nextFull, `${Fmt.dateShort(nextFull.date)}`);
    setText(els.nextFullSub, `${Fmt.time(nextFull.date)} · in ${Fmt.duration(nextFull.date - m)}`);

    const eclipse = Events.getNext(m);
    els.nextEclipse.innerHTML = eclipse
      ? `Next eclipse: <a href="#/events">${eclipse.title}</a> · ${Fmt.dateShort(eclipse.ut)}`
      : "";

    els.livePill.innerHTML = isLive()
      ? '<span class="pill pill--live"><span class="pill__dot" aria-hidden="true"></span>Live</span>'
      : '<button type="button" class="pill pill--browse" id="pill-live">Browsing · back to live</button>';

    if (moonOk) MoonScene.setPhase(info.fraction);
    else els.fallback.innerHTML = MoonIcon.svg(info.fraction, { size: 260, southern: south, label: `${info.phaseName}, ${Math.round(info.illumination * 100)}% illuminated` }) +
      "<p>3D view is not available on this device or browser, so the phase is shown as a picture.</p>";
    Surface.setPhase(info.fraction, Fmt.dateMedium(selectedDate));
    return info;
  }

  function renderBrowse() {
    const key = Fmt.dateKey(selectedDate);
    if (els.dateInput.value !== key) els.dateInput.value = key;
    Calendar.renderUpcoming(els.upcoming, selectedDate, (d) => setDate(d));
    Calendar.renderStrip(els.strip, selectedDate, selectedDate, (d) => setDate(d));
  }

  function renderDayPanel() {
    const key = Fmt.dateKey(selectedDate);
    const info = Astronomy.getPhaseInfo(selectedDate);
    const south = Settings.get("hemisphere") === "south";
    const phases = Calendar.phasesByDay(selectedDate, selectedDate).get(key) || [];
    const eclipses = Events.onDay(key);
    const notes = Journal.entriesOn(key);
    const isToday = Calendar.isSameDay(selectedDate, new Date());

    let html =
      `<p class="eyebrow">${isToday ? "Today" : "Selected date"}</p>` +
      `<h2 class="day-panel__date">${Fmt.dateLong(selectedDate)}</h2>` +
      `<div class="day-panel__phase">${MoonIcon.svg(info.fraction, { size: 56, southern: south })}` +
      `<div><p class="day-panel__name">${info.phaseName}</p><p class="muted">${info.waxing ? "Waxing" : "Waning"}</p></div></div>` +
      `<dl class="facts"><div class="fact"><dt>${Glossary.term("illumination", "Illumination")} <span class="muted">at noon</span></dt><dd>${info.illuminationPct.toFixed(1)}%</dd></div>` +
      `<div class="fact"><dt>${Glossary.term("age", "Moon age")} <span class="muted">at noon</span></dt><dd>${info.age.toFixed(1)} days</dd></div></dl>`;

    if (phases.length) {
      html += `<h3 class="day-panel__sub">Phase events</h3><ul class="plain-list">` +
        phases.map((p) => `<li><strong>${p.name}</strong> at ${Fmt.time(p.date)}</li>`).join("") + `</ul>`;
    }
    if (eclipses.length) {
      html += `<h3 class="day-panel__sub">Eclipse</h3><ul class="plain-list">` +
        eclipses.map((e) => `<li><a href="#/events">${e.title}</a>, greatest at ${Fmt.time(e.ut)}</li>`).join("") + `</ul>`;
    }
    if (notes.length) {
      html += `<h3 class="day-panel__sub">Your journal</h3><ul class="plain-list">` +
        notes.map((n) => `<li><a href="#/journal">${Fmt.esc(n.title || "Untitled entry")}</a></li>`).join("") + `</ul>`;
    }
    if (!phases.length && !eclipses.length && !notes.length) {
      html += `<p class="muted">No phase events, eclipses or journal entries on this day.</p>`;
    }
    html += `<div class="day-panel__actions">` +
      `<button type="button" class="btn btn--primary" data-day="view">View Moon</button>` +
      `<button type="button" class="btn btn--ghost" data-day="note"><span data-icon="plus" data-icon-size="16"></span>Journal entry</button>` +
      (isToday ? "" : `<button type="button" class="btn btn--ghost" data-day="today">Today</button>`) + `</div>`;
    els.dayPanel.innerHTML = html;
    Icons.hydrate(els.dayPanel);
  }

  function renderCalendarView() {
    const first = new Date(calView.year, calView.month, 1, 12);
    setText(els.calTitle, Fmt.monthYear(first));
    els.calMonth.value = String(calView.month);
    els.calYear.value = String(calView.year);
    const counts = Journal.countsByDate();
    monthGrid.render({
      year: calView.year,
      month: calView.month,
      selectedKey: Fmt.dateKey(selectedDate),
      extras: (key) => {
        const ecl = Events.onDay(key)[0];
        return { eclipse: ecl ? ecl.title : "", journal: counts.get(key) || 0 };
      },
    });
    Calendar.renderMonthPhases(els.monthPhases, calView.year, calView.month, (d) => setDate(d));
    renderDayPanel();
  }

  function render() {
    safe("readout", renderReadout);
    safe("timeline", renderBrowse);
    if (currentView === "calendar") safe("calendar", renderCalendarView);
  }

  /* ------------------------------------------------------------------ */
  /* Routing                                                             */
  /* ------------------------------------------------------------------ */

  function parseHash() {
    const parts = location.hash.replace(/^#\/?/, "").split("/");
    return { view: VIEWS.includes(parts[0]) ? parts[0] : "observe", param: parts[1] || "" };
  }

  function navigate(hash) {
    if (location.hash !== hash) location.hash = hash;
    route();
  }

  function route({ initial = false } = {}) {
    const { view, param } = parseHash();
    const key = `${view}/${param}`;
    if (key === routeKey) return;
    routeKey = key;

    const previous = currentView;
    currentView = view;

    if (previous === "surface" && view !== "surface") Surface.leave();

    document.querySelectorAll(".view").forEach((s) => { s.hidden = s.dataset.view !== view; });
    document.querySelectorAll("[data-nav]").forEach((a) => {
      if (a.dataset.nav === view) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
    });
    document.title = `${VIEW_TITLES[view]} · Moon Cycle`;

    // one Moon, shared by the Observe and Surface views, paused everywhere else
    if (view === "observe") els.slotObserve.appendChild(els.stage);
    if (view === "surface") els.slotSurface.appendChild(els.stage);
    if (moonOk) (view === "observe" || view === "surface") ? MoonScene.resume() : MoonScene.pause();

    if (view === "surface") Surface.enter(param || undefined);
    if (view === "calendar") safe("calendar", renderCalendarView);
    if (view === "events") safe("events", Events.render);
    if (view === "journal") safe("journal", Journal.render);

    if (!initial) {
      window.scrollTo(0, 0);
      const h = document.querySelector(`#view-${view} h1`);
      if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); }
    }
  }

  /* ------------------------------------------------------------------ */
  /* Setup                                                               */
  /* ------------------------------------------------------------------ */

  function applyMotionPreference() {
    document.documentElement.classList.toggle("reduce-motion", Settings.reducedMotion());
  }

  function initMoon() {
    const textureSource = typeof MOON_TEXTURE_URL !== "undefined" ? MOON_TEXTURE_URL : "assets/moon.jpg";
    moonOk = MoonScene.init(els.canvas, textureSource, {
      reliefUrl: "assets/moon-relief.jpg",
      onLoad: () => { els.status.hidden = true; },
      onTextureError: () => {
        els.status.hidden = true;
        Toast.show("The Moon texture could not be loaded, so a plain sphere is shown.", { type: "error" });
      },
      onContextLost: () => {
        els.status.hidden = false;
        els.status.querySelector("span:last-child").textContent = "Graphics were interrupted. Reload the page to restore the Moon.";
      },
    });
    if (!moonOk) {
      els.stage.classList.add("moon-stage--fallback");
      els.status.hidden = true;
      els.fallback.hidden = false;
      els.canvas.hidden = true;
      return;
    }
    MoonScene.setHemisphere(Settings.get("hemisphere"));
    MoonScene.setAutoRotate(Settings.get("autoRotate"));
  }

  function initCalendarView() {
    const names = Array.from({ length: 12 }, (_, m) => new Date(2026, m, 1).toLocaleDateString(undefined, { month: "long" }));
    els.calMonth.innerHTML = names.map((n, i) => `<option value="${i}">${n}</option>`).join("");

    monthGrid = Calendar.createMonth(els.calGrid, {
      onSelect: (d) => setDate(d),
      onMonthChange: (year, month) => { calView = { year, month }; renderCalendarView(); },
    });

    const shiftMonth = (n) => {
      const d = new Date(calView.year, calView.month + n, 1, 12);
      if (d.getFullYear() < MIN_YEAR || d.getFullYear() > MAX_YEAR) return;
      calView = { year: d.getFullYear(), month: d.getMonth() };
      renderCalendarView();
    };
    $("cal-prev").addEventListener("click", () => shiftMonth(-1));
    $("cal-next").addEventListener("click", () => shiftMonth(1));
    $("cal-today").addEventListener("click", goLive);
    els.calMonth.addEventListener("change", () => { calView.month = Number(els.calMonth.value); renderCalendarView(); });
    els.calYear.addEventListener("change", () => {
      const y = Math.round(Number(els.calYear.value));
      if (Number.isFinite(y) && y >= MIN_YEAR && y <= MAX_YEAR) calView.year = y;
      renderCalendarView();
    });

    els.dayPanel.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-day]");
      if (!btn) return;
      if (btn.dataset.day === "view") navigate("#/observe");
      if (btn.dataset.day === "today") goLive();
      if (btn.dataset.day === "note") {
        navigate("#/journal");
        Journal.startEntry({ date: Fmt.dateKey(selectedDate), kind: "observation" });
      }
    });
  }

  function bindControls() {
    $("btn-prev").addEventListener("click", () => setDate(Calendar.addDays(selectedDate, -1)));
    $("btn-next").addEventListener("click", () => setDate(Calendar.addDays(selectedDate, 1)));
    $("btn-today").addEventListener("click", goLive);
    $("btn-prev-phase").addEventListener("click", () => jumpPhase(-1));
    $("btn-next-phase").addEventListener("click", () => jumpPhase(1));
    els.livePill.addEventListener("click", (e) => { if (e.target.closest("#pill-live")) goLive(); });

    els.dateInput.addEventListener("change", () => {
      const d = Fmt.parseKey(els.dateInput.value);
      if (d) setDate(d); else els.dateInput.value = Fmt.dateKey(selectedDate); // cleared or partial: restore
    });

    $("btn-reset-view").addEventListener("click", () => moonOk && MoonScene.resetView());
    $("tool-autorotate").addEventListener("change", (e) => Settings.set("autoRotate", e.target.checked));

    // Left/Right step the day on the Observe view, unless the key belongs to a control
    document.addEventListener("keydown", (e) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      if (currentView !== "observe" || (e.key !== "ArrowLeft" && e.key !== "ArrowRight")) return;
      if (document.getElementById("settings-panel").classList.contains("is-open")) return;
      const t = e.target;
      if (t.closest && t.closest("input, textarea, select, [contenteditable], #moon-canvas")) return;
      e.preventDefault();
      setDate(Calendar.addDays(selectedDate, e.key === "ArrowRight" ? 1 : -1));
    });

    // arrow keys inside the timeline move the selection too, keeping focus on the new card
    els.strip.addEventListener("keydown", (e) => {
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      e.preventDefault();
      e.stopPropagation();
      setDate(Calendar.addDays(selectedDate, e.key === "ArrowRight" ? 1 : -1));
      requestAnimationFrame(() => els.strip.querySelector(".is-selected")?.focus({ preventScroll: true }));
    });
  }

  function bindSettings() {
    Settings.onChange((key, value) => {
      switch (key) {
        case "autoRotate": $("tool-autorotate").checked = value; moonOk && MoonScene.setAutoRotate(value); break;
        case "hemisphere": moonOk && MoonScene.setHemisphere(value); render(); Journal.render(); break;
        case "timeFormat": case "weekStart": render(); tick(true); Events.render(); break;
        case "motion": applyMotionPreference(); break;
        case "liveMode":
          if (value) { selectedDate = Calendar.noonOf(new Date()); calView = { year: selectedDate.getFullYear(), month: selectedDate.getMonth() }; }
          render();
          break;
      }
    });
    const mq = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)");
    if (mq && mq.addEventListener) mq.addEventListener("change", () => { applyMotionPreference(); });
    $("tool-autorotate").checked = Settings.get("autoRotate");
  }

  /* live clock */
  let lastDayKey = Fmt.dateKey(new Date());
  let lastMinute = -1;
  function tick(force = false) {
    const now = new Date();
    setText(els.clock, Fmt.time(now, { seconds: true }));
    if (!isLive()) return;
    const key = Fmt.dateKey(now);
    if (key !== lastDayKey) {
      lastDayKey = key;
      selectedDate = Calendar.noonOf(now);
      calView = { year: selectedDate.getFullYear(), month: selectedDate.getMonth() };
      render();
    } else if (force || now.getMinutes() !== lastMinute) {
      lastMinute = now.getMinutes();
      safe("readout", renderReadout);
    }
  }

  function init() {
    Settings.load();
    applyMotionPreference();
    Icons.hydrate();
    Glossary.init();

    const sr = document.createElement("div");
    sr.className = "visually-hidden";
    sr.setAttribute("role", "status");
    sr.setAttribute("aria-live", "polite");
    document.body.appendChild(sr);
    announce = (msg) => { sr.textContent = ""; setTimeout(() => { sr.textContent = msg; }, 50); };

    Settings.initPanel($("settings-panel"), $("settings-toggle"));
    initMoon();
    initCalendarView();
    bindControls();
    bindSettings();

    Surface.init({ list: $("landmark-list"), detail: $("landmark-detail"), map: $("flatmap"), lighting: $("lighting-toggle") });
    Events.init(
      { list: $("event-list"), filters: $("events-filters"), past: $("events-past"), location: $("location-panel") },
      {
        onGoToDate: (d) => { setDate(d); navigate("#/observe"); },
        onSaveToJournal: (entry) => { navigate("#/journal"); Journal.startEntry({ ...entry, kind: "event" }); },
      }
    );
    Journal.init(
      {
        form: $("journal-form"), formTitle: $("j-form-title"), date: $("j-date"), time: $("j-time"), title: $("j-title"),
        sky: $("j-sky"), gear: $("j-gear"), notes: $("j-notes"), error: $("j-error"), preview: $("j-moon-preview"),
        submit: $("j-submit"), cancel: $("j-cancel"), filters: $("j-filters"), search: $("j-search"), list: $("j-list"),
        count: $("j-count"), exportBtn: $("j-export"), importBtn: $("j-import"), importFile: $("j-import-file"), storageNote: $("j-storage-note"),
      },
      {
        getSelectedKey: () => Fmt.dateKey(selectedDate),
        onViewDate: (d) => { setDate(d); navigate("#/observe"); },
      }
    );
    Journal.onChange(() => { if (currentView === "calendar") safe("calendar", renderCalendarView); });

    window.addEventListener("hashchange", () => route());
    route({ initial: true });
    render();
    tick(true);
    setInterval(tick, 1000);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) tick(true); });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
