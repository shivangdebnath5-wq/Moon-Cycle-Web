/**
 * calendar.js
 * DOM rendering for the day strip, the "upcoming phases" cards and the
 * monthly calendar grid. All lunar maths lives in astronomy.js.
 */

const Calendar = (() => {
  const TAGS = { new: "New", "first-quarter": "1st Q", full: "Full", "last-quarter": "Last Q" };
  const PRIMARY_FRAC = { new: 0, "first-quarter": 0.25, full: 0.5, "last-quarter": 0.75 };

  const isSouth = () => Settings.get("hemisphere") === "south";
  const noonOf = (d) => { const c = new Date(d); c.setHours(12, 0, 0, 0); return c; };
  const addDays = (d, n) => { const c = new Date(d); c.setDate(c.getDate() + n); return c; };

  function isSameDay(a, b) {
    return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  }

  /** Primary phases between two local dates, as a Map of local dateKey -> [events]. */
  function phasesByDay(fromDate, toDate) {
    const start = new Date(fromDate); start.setHours(0, 0, 0, 0);
    const end = new Date(toDate); end.setHours(23, 59, 59, 999);
    const map = new Map();
    Astronomy.getPrimaryPhasesBetween(start, end).forEach((ev) => {
      const key = Fmt.dateKey(ev.date);
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(ev);
    });
    return map;
  }

  function describe(info, events) {
    let text = `${info.phaseName}, ${Math.round(info.illumination * 100)}% illuminated`;
    (events || []).forEach((ev) => { text += `. ${ev.name} at ${Fmt.time(ev.date)}`; });
    return text;
  }

  /* ---------- day strip ---------- */

  /** A scrollable run of days around the selected date. onSelect(date) fires on click. */
  function renderStrip(el, centerDate, selectedDate, onSelect) {
    const center = noonOf(centerDate);
    const days = Astronomy.getDayRange(center, 6, 14);
    const events = phasesByDay(days[0].date, days[days.length - 1].date);
    const todayKey = Fmt.dateKey(new Date());
    const selKey = Fmt.dateKey(selectedDate);
    const south = isSouth();

    el.innerHTML = "";
    days.forEach((d) => {
      const key = Fmt.dateKey(d.date);
      const evs = events.get(key);
      const card = document.createElement("button");
      card.type = "button";
      card.className = "day-card";
      card.dataset.key = key;
      card.tabIndex = key === selKey ? 0 : -1;
      if (key === selKey) { card.classList.add("is-selected"); card.setAttribute("aria-current", "date"); }
      if (key === todayKey) card.classList.add("is-today");
      if (evs) card.classList.add("has-phase");
      card.setAttribute("aria-label", `${Fmt.dateLong(d.date)}: ${describe(d, evs)}`);
      card.innerHTML =
        `<span class="day-card__date">${Fmt.dateShort(d.date)}</span>` +
        MoonIcon.svg(d.fraction, { size: 30, southern: south }) +
        `<span class="day-card__pct">${Math.round(d.illumination * 100)}%</span>` +
        `<span class="day-card__tag">${evs ? TAGS[evs[0].key] : ""}</span>`;
      card.addEventListener("click", () => onSelect(new Date(d.date)));
      el.appendChild(card);
    });

    // centre the selected card without scrolling the page itself
    requestAnimationFrame(() => {
      const active = el.querySelector(".is-selected");
      if (!active) return;
      const left = active.offsetLeft - (el.clientWidth - active.offsetWidth) / 2;
      el.scrollTo({ left: Math.max(0, left), behavior: Settings.reducedMotion() ? "auto" : "smooth" });
    });
  }

  /* ---------- upcoming phases ---------- */

  /** The next four primary phases from the start of the selected day. */
  function renderUpcoming(el, fromDate, onSelect) {
    const dayStart = new Date(fromDate); dayStart.setHours(0, 0, 0, 0);
    const events = Astronomy.getUpcomingPrimaryPhases(dayStart, 4);
    const south = isSouth();
    el.innerHTML = "";

    events.forEach((ev) => {
      const card = document.createElement("button");
      card.type = "button";
      card.className = "phase-card";
      card.setAttribute("aria-label", `${ev.name}, ${Fmt.dateLong(ev.date)} at ${Fmt.time(ev.date)}. Go to this date.`);
      card.innerHTML =
        MoonIcon.svg(PRIMARY_FRAC[ev.key], { size: 34, southern: south }) +
        `<span class="phase-card__name">${ev.name}</span>` +
        `<span class="phase-card__date">${Fmt.dateShort(ev.date)}</span>` +
        `<span class="phase-card__time">${Fmt.time(ev.date)}</span>` +
        `<span class="phase-card__away">${Fmt.relativeDay(ev.date, fromDate)}</span>`;
      card.addEventListener("click", () => onSelect(new Date(ev.date)));
      el.appendChild(card);
    });
    return events;
  }

  /* ---------- month grid ---------- */

  /**
   * Monthly calendar. `api.render(state)` redraws; keyboard handling follows the
   * ARIA date-grid pattern: arrows move focus, Enter/Space select, PageUp/PageDown
   * change month.
   *
   * state: { year, month (0-11), selectedKey, extras(key) -> {eclipse, journal} }
   * handlers: { onSelect(date), onMonthChange(year, month) }
   */
  function createMonth(el, handlers) {
    let current = null;
    let pendingFocusKey = null;

    function render(state) {
      current = state;
      const { year, month, selectedKey } = state;
      const weekStart = Settings.get("weekStart");
      const south = isSouth();
      const first = new Date(year, month, 1, 12);
      const lead = (first.getDay() - weekStart + 7) % 7;
      const gridStart = addDays(first, -lead);
      const cells = 42;
      const gridEnd = addDays(gridStart, cells - 1);
      const events = phasesByDay(gridStart, gridEnd);
      const todayKey = Fmt.dateKey(new Date());

      // roving tabindex: the selected day if visible, else the 1st of the month
      const monthKeys = [];
      for (let i = 0; i < cells; i++) monthKeys.push(Fmt.dateKey(addDays(gridStart, i)));
      const tabKey = pendingFocusKey && monthKeys.includes(pendingFocusKey) ? pendingFocusKey
        : monthKeys.includes(selectedKey) ? selectedKey : Fmt.dateKey(first);

      let html = '<div class="cal-row cal-row--head" role="row">';
      for (let i = 0; i < 7; i++) {
        const d = new Date(2026, 0, 4 + ((weekStart + i) % 7)); // 4 Jan 2026 is a Sunday
        html += `<div class="cal-head" role="columnheader" aria-label="${d.toLocaleDateString(undefined, { weekday: "long" })}">` +
          `${d.toLocaleDateString(undefined, { weekday: "short" })}</div>`;
      }
      html += "</div>";

      for (let r = 0; r < 6; r++) {
        html += '<div class="cal-row" role="row">';
        for (let c = 0; c < 7; c++) {
          const date = addDays(gridStart, r * 7 + c);
          const key = Fmt.dateKey(date);
          const info = Astronomy.getPhaseInfo(date); // date is local noon
          const evs = events.get(key);
          const extra = (state.extras && state.extras(key)) || {};
          const cls = ["cal-cell"];
          if (date.getMonth() !== month) cls.push("is-outside");
          if (key === todayKey) cls.push("is-today");
          if (key === selectedKey) cls.push("is-selected");
          if (evs) cls.push("has-phase");
          let label = `${Fmt.dateLong(date)}: ${describe(info, evs)}`;
          if (extra.eclipse) label += `. ${extra.eclipse}`;
          if (extra.journal) label += `. ${extra.journal} journal ${extra.journal === 1 ? "entry" : "entries"}`;
          html +=
            `<div role="gridcell" aria-selected="${key === selectedKey}">` +
            `<button type="button" class="${cls.join(" ")}" data-key="${key}" tabindex="${key === tabKey ? 0 : -1}"` +
            `${key === todayKey ? ' aria-current="date"' : ""} aria-label="${Fmt.esc(label)}">` +
            `<span class="cal-cell__num">${date.getDate()}</span>` +
            MoonIcon.svg(info.fraction, { size: 26, southern: south }) +
            `<span class="cal-cell__tag">${evs ? TAGS[evs[0].key] : ""}</span>` +
            `<span class="cal-cell__marks">` +
            (extra.eclipse ? '<span class="mark mark--eclipse" title="Eclipse"></span>' : "") +
            (extra.journal ? '<span class="mark mark--journal" title="Journal entry"></span>' : "") +
            `</span></button></div>`;
        }
        html += "</div>";
      }
      el.innerHTML = html;

      if (pendingFocusKey) {
        const target = el.querySelector(`[data-key="${pendingFocusKey}"]`);
        if (target) target.focus({ preventScroll: true });
        pendingFocusKey = null;
      }
    }

    el.addEventListener("click", (e) => {
      const btn = e.target.closest(".cal-cell");
      if (!btn) return;
      handlers.onSelect(Fmt.parseKey(btn.dataset.key));
    });

    el.addEventListener("keydown", (e) => {
      const btn = e.target.closest(".cal-cell");
      if (!btn || !current) return;
      const date = Fmt.parseKey(btn.dataset.key);
      let next = null;
      switch (e.key) {
        case "ArrowLeft": next = addDays(date, -1); break;
        case "ArrowRight": next = addDays(date, 1); break;
        case "ArrowUp": next = addDays(date, -7); break;
        case "ArrowDown": next = addDays(date, 7); break;
        case "PageUp": next = new Date(date.getFullYear(), date.getMonth() - 1, Math.min(date.getDate(), 28), 12); break;
        case "PageDown": next = new Date(date.getFullYear(), date.getMonth() + 1, Math.min(date.getDate(), 28), 12); break;
        case "Home": next = addDays(date, -((date.getDay() - Settings.get("weekStart") + 7) % 7)); break;
        case "End": next = addDays(date, 6 - ((date.getDay() - Settings.get("weekStart") + 7) % 7)); break;
        default: return;
      }
      e.preventDefault();
      e.stopPropagation();
      const key = Fmt.dateKey(next);
      if (next.getFullYear() < 1900 || next.getFullYear() > 2100) return;
      if (next.getMonth() !== current.month || next.getFullYear() !== current.year) {
        pendingFocusKey = key;
        handlers.onMonthChange(next.getFullYear(), next.getMonth());
      } else {
        const target = el.querySelector(`[data-key="${key}"]`);
        if (target) {
          el.querySelectorAll(".cal-cell[tabindex='0']").forEach((b) => (b.tabIndex = -1));
          target.tabIndex = 0;
          target.focus({ preventScroll: true });
        }
      }
    });

    return { render };
  }

  /** The list of primary phases for a month (also a text alternative to the grid). */
  function renderMonthPhases(el, year, month, onSelect) {
    const start = new Date(year, month, 1, 0, 0, 0);
    const end = new Date(year, month + 1, 0, 23, 59, 59);
    const events = Astronomy.getPrimaryPhasesBetween(start, end);
    const south = isSouth();
    el.innerHTML = "";
    if (!events.length) {
      el.innerHTML = '<li class="empty">No primary phases fall in this month.</li>';
      return;
    }
    events.forEach((ev) => {
      const li = document.createElement("li");
      li.innerHTML =
        `<button type="button" class="phase-row">` +
        MoonIcon.svg(PRIMARY_FRAC[ev.key], { size: 26, southern: south }) +
        `<span class="phase-row__name">${ev.name}</span>` +
        `<span class="phase-row__when">${Fmt.dateShort(ev.date)}, ${Fmt.time(ev.date)}</span></button>`;
      li.firstChild.addEventListener("click", () => onSelect(new Date(ev.date)));
      el.appendChild(li);
    });
  }

  return {
    formatShort: Fmt.dateShort,
    formatLong: Fmt.dateLong,
    isSameDay,
    noonOf,
    addDays,
    phasesByDay,
    renderStrip,
    renderUpcoming,
    createMonth,
    renderMonthPhases,
  };
})();
