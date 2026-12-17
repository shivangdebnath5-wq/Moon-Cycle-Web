/**
 * surface.js
 * Lunar Surface Explorer: pick a landmark, the 3D Moon turns to it, and a
 * short explanation appears.
 *
 * ACCURACY
 *  Positions are selenographic latitude/longitude (east and north positive)
 *  as published in the IAU Gazetteer of Planetary Nomenclature and standard
 *  references. Large features (the two maria) are given at their centres.
 *  The South Pole is the pole itself, where longitude is meaningless, so the
 *  longitude used for placing the marker (0) is only a drawing convention.
 *  Sizes and ages are the commonly published figures, hence "about".
 */

const Surface = (() => {
  const LANDMARKS = [
    {
      id: "tycho", name: "Tycho Crater", type: "Impact crater", lat: -43.31, lon: -11.36,
      facts: [["Size", "About 85 km across, about 4.7 km deep"], ["Age", "About 108 million years"]],
      about: "Tycho is one of the youngest large craters on the near side, and it is easy to spot at full moon because bright rays of crushed rock stream outward from it for as much as 1,500 km. It is named after the Danish astronomer Tycho Brahe.",
      more: ["Its youth keeps the rays bright; older craters have faded as micrometeorites and space weathering darken their ejecta.", "NASA's Surveyor 7 landed on the ejecta blanket north of Tycho in January 1968."],
    },
    {
      id: "copernicus", name: "Copernicus Crater", type: "Impact crater", lat: 9.62, lon: -20.08,
      facts: [["Size", "93 km across, 3.8 km deep"], ["Age", "About 800 million years"]],
      about: "Copernicus is a textbook large crater: terraced inner walls, a cluster of central peaks and a halo of bright rays across the surrounding dark plains. It is named after the astronomer Nicolaus Copernicus.",
      more: ["Its three central peaks rise as much as 1.2 km above the crater floor.", "Rays reach about 800 km across the Mare Imbrium region. The crater's name was also given to the most recent period of the Moon's geologic history."],
    },
    {
      id: "tranquillitatis", name: "Sea of Tranquility", latin: "Mare Tranquillitatis", type: "Lunar mare", lat: 8.5, lon: 31.4,
      facts: [["Size", "About 876 km across"], ["Apollo 11", "Landed 20 July 1969 at 0.67° N, 23.47° E"]],
      about: "A broad plain of dark basalt, formed when lava flooded a large impact basin billions of years ago. It is best known as the landing site of Apollo 11, the first crewed Moon landing.",
      more: ["The “seas” are not water: early astronomers named these dark plains maria, Latin for seas.", "The unmanned Surveyor 5 also landed here, in September 1967."],
    },
    {
      id: "procellarum", name: "Ocean of Storms", latin: "Oceanus Procellarum", type: "Lunar mare", lat: 18.4, lon: -57.4,
      facts: [["Size", "About 2,592 km across"], ["Share of Moon", "About 10.5% of the surface"]],
      about: "The largest dark plain on the Moon, and the only one called an “Oceanus”. It stretches across much of the western near side and contains several smaller maria.",
      more: ["Apollo 12 landed here in November 1969, about 165 m from the earlier Surveyor 3 probe.", "China's Chang'e 5 collected 1.73 kg of lunar samples from this region in December 2020."],
    },
    {
      id: "south-pole", name: "South Pole region", type: "Polar region", lat: -90, lon: 0,
      facts: [["Position", "The pole itself (90° S)"], ["Shackleton crater", "21 km across, 4.2 km deep, at 89.67° S"]],
      about: "Because the Moon's axis is tilted only about 1.5° from the plane of its orbit, the floors of some polar craters never see sunlight, while nearby rims are lit for most of each month. That makes the region of special interest for future exploration.",
      more: ["Shackleton crater sits almost exactly on the pole. Its interior lies in permanent darkness.", "Whether water ice exists inside Shackleton is still debated; different instruments have given different answers.", "From Earth the pole sits right at the edge of the disc, so it is always foreshortened and best studied from orbit."],
    },
  ];

  let host = {};
  let selectedId = null;
  let fraction = 0.5;
  let dateLabel = "";
  let lighting = "full";
  let active = false;

  const hasMap = () => typeof MOON_TEXTURE_URL !== "undefined";

  function formatCoord(lat, lon, { pole = false } = {}) {
    const ns = lat >= 0 ? "N" : "S";
    if (pole) return `${Math.abs(lat)}° ${ns}`;
    const ew = lon >= 0 ? "E" : "W";
    return `${Math.abs(lat).toFixed(2)}° ${ns}, ${Math.abs(lon).toFixed(2)}° ${ew}`;
  }

  function sunlightText(lm) {
    const elev = Astronomy.getSolarElevationAt(lm.lat, lm.lon, fraction);
    const dLon = ((lm.lon - Astronomy.getSubsolarLongitude(fraction) + 540) % 360) - 180;
    const climbing = dLon < 0; // before local noon the Sun is still climbing
    let state;
    if (Math.abs(lm.lat) > 88) state = "Near the pole the Sun stays close to the horizon all month, so lighting here is not well described by this simple model.";
    else if (elev > 8) state = `Daylight: the Sun is about ${Math.round(elev)}° above the horizon and ${climbing ? "climbing" : "sinking"}.`;
    else if (elev > 0) state = `Close to the terminator: the Sun is low (about ${Math.round(elev)}°) and ${climbing ? "just risen" : "about to set"}, so shadows are long.`;
    else if (elev > -8) state = "Close to the terminator, just on the night side.";
    else state = "Night: this spot is in darkness on the selected date.";
    return state;
  }

  /* ---------- rendering ---------- */

  function renderList() {
    host.list.innerHTML = LANDMARKS.map((lm) =>
      `<li><button type="button" class="landmark-btn" data-id="${lm.id}"${lm.id === selectedId ? ' aria-current="true"' : ""}>` +
      `<span class="landmark-btn__name">${lm.name}</span>` +
      `<span class="landmark-btn__meta">${lm.type} · ${formatCoord(lm.lat, lm.lon, { pole: lm.id === "south-pole" })}</span></button></li>`
    ).join("");
  }

  function renderDetail() {
    const lm = LANDMARKS.find((l) => l.id === selectedId);
    if (!lm) {
      host.detail.innerHTML =
        `<div class="empty-state"><p><strong>Choose a landmark</strong></p>` +
        `<p class="muted">Select a place from the list or the map and the Moon will turn to show it.</p></div>`;
      return;
    }
    const facts = lm.facts.map(([k, v]) => `<div class="fact"><dt>${k}</dt><dd>${v}</dd></div>`).join("");
    host.detail.innerHTML =
      `<p class="eyebrow">${lm.type}</p>` +
      `<h2 class="detail__title">${lm.name}</h2>` +
      (lm.latin ? `<p class="detail__latin">${lm.latin}</p>` : "") +
      `<dl class="facts"><div class="fact"><dt>${Glossary.term("selenographic", "Location")}</dt><dd>${formatCoord(lm.lat, lm.lon, { pole: lm.id === "south-pole" })}</dd></div>${facts}</dl>` +
      `<p>${lm.about}</p>` +
      `<ul class="bullets">${lm.more.map((m) => `<li>${m}</li>`).join("")}</ul>` +
      `<div class="sunlight"><p class="eyebrow">${Glossary.term("sunelev", "Sunlight")} on ${Fmt.esc(dateLabel)}</p><p>${sunlightText(lm)}</p></div>`;
  }

  function renderMap() {
    if (!host.map) return;
    if (!hasMap()) { host.map.parentElement.hidden = true; return; }
    const pins = LANDMARKS.map((lm) => {
      const x = ((lm.lon + 180) / 360) * 100;
      const y = ((90 - lm.lat) / 180) * 100;
      return `<button type="button" class="map-pin${lm.id === selectedId ? " is-selected" : ""}" data-id="${lm.id}" ` +
        `style="left:${x}%;top:${y}%" aria-label="${lm.name}" title="${lm.name}"></button>`;
    }).join("");
    if (!host.map.querySelector("img")) {
      host.map.innerHTML = `<img alt="Flat map of the Moon in equirectangular projection. The centre is the side facing Earth." src="${MOON_TEXTURE_URL}" decoding="async">` + `<div class="map-pins"></div>`;
    }
    host.map.querySelector(".map-pins").innerHTML = pins;
  }

  function renderLighting() {
    host.lighting?.querySelectorAll("[data-lighting]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.lighting === lighting)));
  }

  function renderAll() {
    renderList();
    renderDetail();
    renderMap();
    renderLighting();
  }

  /* ---------- behaviour ---------- */

  function applyToMoon() {
    if (!active) return;
    MoonScene.setSpinAllowed(false);
    MoonScene.setLightingMode(lighting);
    const lm = LANDMARKS.find((l) => l.id === selectedId);
    if (lm) { MoonScene.setMarker(lm.lat, lm.lon); MoonScene.focusOn(lm.lat, lm.lon); }
    else { MoonScene.setMarker(null); MoonScene.resetView(); }
  }

  function select(id, { updateHash = true } = {}) {
    if (id && !LANDMARKS.some((l) => l.id === id)) id = null;
    selectedId = id;
    renderAll();
    applyToMoon();
    if (updateHash && active) {
      history.replaceState(null, "", id ? `#/surface/${id}` : "#/surface");
    }
  }

  function setLighting(mode) {
    lighting = mode === "phase" ? "phase" : "full";
    renderLighting();
    MoonScene.setLightingMode(lighting);
  }

  /** Called by the controller whenever the selected date changes. */
  function setPhase(newFraction, label) {
    fraction = newFraction;
    dateLabel = label;
    if (host.detail) renderDetail();
  }

  function enter(id) {
    active = true;
    if (id !== undefined) selectedId = LANDMARKS.some((l) => l.id === id) ? id : selectedId;
    renderAll();
    applyToMoon();
  }

  function leave() {
    if (!active) return;
    active = false;
    MoonScene.setSpinAllowed(true);
    MoonScene.setLightingMode("phase");
    MoonScene.setMarker(null);
  }

  function init(elements) {
    host = elements;
    host.list.addEventListener("click", (e) => {
      const b = e.target.closest("[data-id]");
      if (b) select(b.dataset.id);
    });
    host.map?.addEventListener("click", (e) => {
      const b = e.target.closest("[data-id]");
      if (b) select(b.dataset.id);
    });
    host.lighting?.addEventListener("click", (e) => {
      const b = e.target.closest("[data-lighting]");
      if (b) setLighting(b.dataset.lighting);
    });
    renderAll();
  }

  return { init, enter, leave, select, setPhase, LANDMARKS };
})();
