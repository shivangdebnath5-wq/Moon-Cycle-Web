/**
 * journal.js
 * Personal observation journal. Everything stays in this browser
 * (localStorage); nothing is sent anywhere.
 *
 * An entry records the date (and optionally time), notes, observing
 * conditions, and a snapshot of the Moon's phase for that moment, taken
 * when the entry is saved. "Saved events" are entries created from the
 * calendar or the eclipse list.
 *
 * Because localStorage can be cleared by the browser, the journal can be
 * exported to and imported from a JSON file.
 */

const Journal = (() => {
  const STORAGE_KEY = "mooncycle.journal.v1";
  const SKY = ["", "clear", "hazy", "partly cloudy", "cloudy"];
  const GEAR = ["", "naked eye", "binoculars", "telescope", "camera"];
  const LIMITS = { title: 120, notes: 5000 };

  let entries = [];
  let storageOk = true;
  let host = {};
  let callbacks = {};
  const listeners = new Set();
  const ui = { filter: "all", query: "", editingId: null, confirmId: null };

  /* ---------- storage ---------- */

  const newId = () =>
    (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

  function sanitize(raw) {
    if (!raw || typeof raw !== "object") return null;
    const date = typeof raw.date === "string" && Fmt.parseKey(raw.date) ? raw.date : null;
    if (!date) return null;
    const str = (v, max) => (typeof v === "string" ? v.slice(0, max) : "");
    const title = str(raw.title, LIMITS.title).trim();
    const notes = str(raw.notes, LIMITS.notes);
    if (!title && !notes.trim()) return null;
    const phase = raw.phase && typeof raw.phase === "object" ? raw.phase : null;
    return {
      id: typeof raw.id === "string" && raw.id ? raw.id.slice(0, 80) : newId(),
      date,
      time: /^([01]\d|2[0-3]):[0-5]\d$/.test(raw.time || "") ? raw.time : "",
      kind: raw.kind === "event" ? "event" : "observation",
      title,
      notes,
      sky: SKY.includes(raw.sky) ? raw.sky : "",
      gear: GEAR.includes(raw.gear) ? raw.gear : "",
      phase: phase && Number.isFinite(phase.fraction)
        ? { name: str(phase.name, 40), fraction: Math.min(Math.max(phase.fraction, 0), 1), illumination: Number(phase.illumination) || 0 }
        : null,
      createdAt: Number.isFinite(raw.createdAt) ? raw.createdAt : Date.now(),
      updatedAt: Number.isFinite(raw.updatedAt) ? raw.updatedAt : Date.now(),
    };
  }

  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      entries = Array.isArray(parsed) ? parsed.map(sanitize).filter(Boolean) : [];
    } catch (e) {
      storageOk = false;
      entries = [];
    }
  }

  function persist() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
      return true;
    } catch (e) {
      storageOk = false;
      Toast.show("Could not save to this browser's storage. Entries will be lost when you close the page; use Export to keep a copy.", { type: "error", ms: 8000 });
      return false;
    }
  }

  const emit = () => listeners.forEach((fn) => fn());
  const onChange = (fn) => listeners.add(fn);

  /* ---------- queries used by other views ---------- */

  const entriesOn = (key) => entries.filter((e) => e.date === key);
  function countsByDate() {
    const map = new Map();
    entries.forEach((e) => map.set(e.date, (map.get(e.date) || 0) + 1));
    return map;
  }

  function momentFor(date, time) {
    const d = Fmt.parseKey(date);
    if (!d) return new Date();
    if (time) { const [h, m] = time.split(":").map(Number); d.setHours(h, m, 0, 0); }
    return d; // local noon when no time was given
  }

  function snapshot(date, time) {
    const info = Astronomy.getPhaseInfo(momentFor(date, time));
    return { name: info.phaseName, fraction: info.fraction, illumination: info.illuminationPct };
  }

  /* ---------- rendering ---------- */

  function filtered() {
    const q = ui.query.trim().toLowerCase();
    return entries
      .filter((e) => (ui.filter === "all" || (ui.filter === "event" ? e.kind === "event" : e.kind === "observation")))
      .filter((e) => !q || `${e.title} ${e.notes} ${e.sky} ${e.gear} ${e.phase ? e.phase.name : ""}`.toLowerCase().includes(q))
      .sort((a, b) => (a.date === b.date ? b.createdAt - a.createdAt : a.date < b.date ? 1 : -1));
  }

  function entryHtml(e) {
    const south = Settings.get("hemisphere") === "south";
    const when = Fmt.dateLong(Fmt.parseKey(e.date)) + (e.time ? `, ${Fmt.time(momentFor(e.date, e.time))}` : "");
    const tags = [e.sky, e.gear].filter(Boolean).map((t) => `<span class="tag">${Fmt.esc(t)}</span>`).join("");
    const confirming = ui.confirmId === e.id;
    return `<li class="entry" data-id="${e.id}">` +
      `<div class="entry__head"><div><p class="entry__date">${Fmt.esc(when)}</p>` +
      `<span class="badge ${e.kind === "event" ? "badge--event" : ""}">${e.kind === "event" ? "Saved event" : "Observation"}</span></div>` +
      (e.phase ? `<div class="entry__phase">${MoonIcon.svg(e.phase.fraction, { size: 30, southern: south })}<span>${Fmt.esc(e.phase.name)}<br><span class="muted">${e.phase.illumination.toFixed(1)}% lit</span></span></div>` : "") +
      `</div>` +
      (e.title ? `<h3 class="entry__title">${Fmt.esc(e.title)}</h3>` : "") +
      (e.notes ? `<p class="entry__notes">${Fmt.esc(e.notes)}</p>` : "") +
      (tags ? `<div class="tags">${tags}</div>` : "") +
      `<div class="entry__actions">` +
      `<button type="button" class="btn btn--ghost" data-action="view"><span data-icon="observe" data-icon-size="16"></span>View Moon</button>` +
      `<button type="button" class="btn btn--ghost" data-action="edit"><span data-icon="edit" data-icon-size="16"></span>Edit</button>` +
      (confirming
        ? `<span class="confirm">Delete this entry? <button type="button" class="btn btn--danger" data-action="delete-yes">Delete</button><button type="button" class="btn btn--ghost" data-action="delete-no">Keep</button></span>`
        : `<button type="button" class="btn btn--ghost" data-action="delete"><span data-icon="trash" data-icon-size="16"></span>Delete</button>`) +
      `</div></li>`;
  }

  function render() {
    if (!host.list) return;
    const list = filtered();
    if (!entries.length) {
      host.list.innerHTML =
        `<li class="empty-state"><p><strong>Your journal is empty</strong></p>` +
        `<p class="muted">Record what you see in the sky, or save a lunar event from the calendar or the eclipse list. Entries stay in this browser.</p>` +
        `<button type="button" class="btn" id="j-start">Write the first entry</button></li>`;
    } else if (!list.length) {
      host.list.innerHTML = `<li class="empty-state"><p><strong>No matching entries</strong></p><p class="muted">Try a different search or filter.</p></li>`;
    } else {
      host.list.innerHTML = list.map(entryHtml).join("");
    }
    Icons.hydrate(host.list);
    host.count.textContent = entries.length ? `${list.length} of ${entries.length} ${entries.length === 1 ? "entry" : "entries"}` : "";
    host.filters.querySelectorAll("[data-filter]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.filter === ui.filter)));
    host.storageNote.hidden = storageOk;
    host.exportBtn.disabled = !entries.length;
  }

  function updateMoonPreview() {
    const date = host.date.value;
    if (!Fmt.parseKey(date)) { host.preview.innerHTML = '<span class="muted">Choose a valid date to see the Moon\'s phase.</span>'; return; }
    const s = snapshot(date, host.time.value);
    host.preview.innerHTML = MoonIcon.svg(s.fraction, { size: 26, southern: Settings.get("hemisphere") === "south" }) +
      `<span>Moon that ${host.time.value ? "moment" : "day (at noon)"}: <strong>${s.name}</strong>, ${s.illumination.toFixed(1)}% lit</span>`;
  }

  /* ---------- form ---------- */

  function fillForm(data) {
    host.date.value = data.date;
    host.time.value = data.time || "";
    host.form.elements["j-kind"].value = data.kind || "observation";
    host.title.value = data.title || "";
    host.sky.value = data.sky || "";
    host.gear.value = data.gear || "";
    host.notes.value = data.notes || "";
    host.error.textContent = "";
    updateMoonPreview();
  }

  function setEditing(id) {
    ui.editingId = id;
    host.formTitle.textContent = id ? "Edit entry" : "New entry";
    host.submit.textContent = id ? "Save changes" : "Save entry";
    host.cancel.hidden = !id;
  }

  /** Open the form with some fields filled in (used by the calendar and eclipse list). */
  function startEntry({ date, title = "", notes = "", kind = "event" } = {}) {
    setEditing(null);
    fillForm({ date: date || Fmt.dateKey(new Date()), title, notes, kind });
    host.title.focus({ preventScroll: false });
  }

  function resetForm() {
    setEditing(null);
    fillForm({ date: callbacks.getSelectedKey ? callbacks.getSelectedKey() : Fmt.dateKey(new Date()), kind: "observation" });
  }

  function submit(e) {
    e.preventDefault();
    const date = host.date.value;
    const title = host.title.value.trim();
    const notes = host.notes.value;
    if (!Fmt.parseKey(date)) { host.error.textContent = "Enter a valid date."; host.date.focus(); return; }
    if (!title && !notes.trim()) { host.error.textContent = "Add a title or some notes before saving."; host.title.focus(); return; }
    host.error.textContent = "";

    const base = {
      date, time: host.time.value, kind: host.form.elements["j-kind"].value,
      title, notes, sky: host.sky.value, gear: host.gear.value,
    };
    const phase = snapshot(date, base.time);
    const now = Date.now();
    if (ui.editingId) {
      const i = entries.findIndex((x) => x.id === ui.editingId);
      if (i >= 0) entries[i] = sanitize({ ...entries[i], ...base, phase, updatedAt: now });
    } else {
      entries.push(sanitize({ ...base, id: newId(), phase, createdAt: now, updatedAt: now }));
    }
    if (persist()) Toast.show(ui.editingId ? "Entry updated." : "Entry saved.");
    resetForm();
    render();
    emit();
  }

  /* ---------- import / export ---------- */

  function exportJson() {
    const payload = { app: "moon-cycle", version: 1, exportedAt: new Date().toISOString(), entries };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `moon-cycle-journal-${Fmt.dateKey(new Date())}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function importFile(file) {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) { Toast.show("That file is too large to be a Moon Cycle journal.", { type: "error" }); return; }
    const reader = new FileReader();
    reader.onerror = () => Toast.show("Could not read that file.", { type: "error" });
    reader.onload = () => {
      try {
        const data = JSON.parse(reader.result);
        const incoming = (Array.isArray(data) ? data : data && data.entries);
        if (!Array.isArray(incoming)) throw new Error("no entries");
        let added = 0, updated = 0, skipped = 0;
        incoming.forEach((raw) => {
          const clean = sanitize(raw);
          if (!clean) { skipped++; return; }
          const i = entries.findIndex((x) => x.id === clean.id);
          if (i < 0) { entries.push(clean); added++; }
          else if (clean.updatedAt > entries[i].updatedAt) { entries[i] = clean; updated++; }
        });
        persist();
        render();
        emit();
        Toast.show(`Imported ${added} new ${added === 1 ? "entry" : "entries"}${updated ? `, updated ${updated}` : ""}${skipped ? `, skipped ${skipped} invalid` : ""}.`);
      } catch (err) {
        Toast.show("That file is not a valid Moon Cycle journal export.", { type: "error" });
      }
    };
    reader.readAsText(file);
  }

  /* ---------- setup ---------- */

  /**
   * host: elements (see index.html). callbacks: { getSelectedKey(), onViewDate(date) }
   */
  function init(elements, cb) {
    host = elements;
    callbacks = cb;
    load();

    host.form.addEventListener("submit", submit);
    host.date.addEventListener("input", updateMoonPreview);
    host.time.addEventListener("input", updateMoonPreview);
    host.cancel.addEventListener("click", resetForm);

    host.filters.addEventListener("click", (e) => {
      const b = e.target.closest("[data-filter]");
      if (b) { ui.filter = b.dataset.filter; render(); }
    });
    host.search.addEventListener("input", () => { ui.query = host.search.value; render(); });

    host.list.addEventListener("click", (e) => {
      if (e.target.closest("#j-start")) { host.title.focus(); return; }
      const btn = e.target.closest("[data-action]");
      const li = e.target.closest(".entry");
      if (!btn || !li) return;
      const entry = entries.find((x) => x.id === li.dataset.id);
      if (!entry) return;
      switch (btn.dataset.action) {
        case "view": callbacks.onViewDate(Fmt.parseKey(entry.date)); break;
        case "edit":
          setEditing(entry.id);
          fillForm(entry);
          host.form.scrollIntoView({ behavior: Settings.reducedMotion() ? "auto" : "smooth", block: "start" });
          host.title.focus({ preventScroll: true });
          break;
        case "delete": ui.confirmId = entry.id; render(); host.list.querySelector(`[data-id="${entry.id}"] [data-action="delete-no"]`)?.focus(); break;
        case "delete-no": ui.confirmId = null; render(); break;
        case "delete-yes":
          entries = entries.filter((x) => x.id !== entry.id);
          ui.confirmId = null;
          if (ui.editingId === entry.id) resetForm();
          persist();
          render();
          emit();
          Toast.show("Entry deleted.");
          break;
      }
    });

    host.exportBtn.addEventListener("click", exportJson);
    host.importBtn.addEventListener("click", () => host.importFile.click());
    host.importFile.addEventListener("change", () => { importFile(host.importFile.files[0]); host.importFile.value = ""; });

    // another tab changed the journal
    window.addEventListener("storage", (e) => {
      if (e.key === STORAGE_KEY) { load(); render(); emit(); }
    });
    Settings.onChange((key) => { if (key === "hemisphere" || key === "timeFormat") { render(); updateMoonPreview(); } });

    resetForm();
    render();
  }

  return { init, startEntry, entriesOn, countsByDate, onChange, render };
})();
