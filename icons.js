/**
 * icons.js
 * One consistent icon set (24px grid, 1.6px stroke) plus a generator for
 * moon-phase discs. Replaces the emoji used previously, which look
 * different on every platform.
 */

const Icons = (() => {
  const PATHS = {
    logo: '<path d="M20 14.6A8.6 8.6 0 1 1 9.4 4a7.2 7.2 0 0 0 10.6 10.6z"/>',
    observe:
      '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    calendar:
      '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
    surface:
      '<circle cx="12" cy="12" r="9"/><circle cx="9" cy="10" r="1.6"/><circle cx="15" cy="14.5" r="2.2"/><circle cx="14.5" cy="8.5" r="0.9"/>',
    eclipse: '<circle cx="9.5" cy="12" r="6"/><circle cx="14.5" cy="12" r="6"/>',
    journal:
      '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 8h6M9 12h6M9 16h3"/>',
    sliders:
      '<path d="M4 6h16M4 12h16M4 18h16"/><circle cx="9" cy="6" r="2" class="knob"/><circle cx="15.5" cy="12" r="2" class="knob"/><circle cx="8" cy="18" r="2" class="knob"/>',
    "chevron-left": '<path d="m15 6-6 6 6 6"/>',
    "chevron-right": '<path d="m9 6 6 6-6 6"/>',
    "chevron-down": '<path d="m6 9 6 6 6-6"/>',
    "skip-back": '<path d="m11 17-5-5 5-5M18 17l-5-5 5-5"/>',
    "skip-forward": '<path d="m6 17 5-5-5-5M13 17l5-5-5-5"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    trash:
      '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16v4z"/>',
    download: '<path d="M12 4v11m0 0-4-4m4 4 4-4M5 20h14"/>',
    upload: '<path d="M12 16V5m0 0-4 4m4-4 4 4M5 20h14"/>',
    pin: '<path d="M12 21s-7-6.2-7-11a7 7 0 1 1 14 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
    bookmark: '<path d="M6 4h12v17l-6-4-6 4z"/>',
    reset: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5"/>',
    search: '<circle cx="11" cy="11" r="6"/><path d="m20 20-4.5-4.5"/>',
    check: '<path d="m5 12 5 5 10-10"/>',
    external: '<path d="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6"/>',
    today: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.5" class="fill"/>',
  };

  /** Inline SVG string for a named icon. */
  function svg(name, { size = 20, cls = "" } = {}) {
    const body = PATHS[name];
    if (!body) return "";
    return (
      `<svg class="icon ${cls}" width="${size}" height="${size}" viewBox="0 0 24 24" ` +
      `fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" ` +
      `stroke-linejoin="round" aria-hidden="true" focusable="false">${body}</svg>`
    );
  }

  /** Fill every [data-icon] element under `root` with its icon. */
  function hydrate(root = document) {
    root.querySelectorAll("[data-icon]").forEach((el) => {
      if (el.dataset.iconDone) return;
      el.innerHTML = svg(el.dataset.icon, { size: Number(el.dataset.iconSize) || 20 });
      el.dataset.iconDone = "1";
    });
  }

  return { svg, hydrate };
})();

/**
 * Moon-phase discs drawn as SVG. `fraction` is the 0-1 cycle fraction
 * (0 new, 0.5 full). `southern` mirrors the disc, which is how the Moon
 * appears from the southern hemisphere.
 */
const MoonIcon = (() => {
  const R = 46;
  const C = 50;

  function litPath(fraction) {
    const waxing = fraction < 0.5;
    const g = waxing ? fraction : 1 - fraction; // 0 new .. 0.5 full
    if (g < 0.004) return ""; // new
    if (g > 0.496) return `M${C} ${C - R}A${R} ${R} 0 1 1 ${C} ${C + R}A${R} ${R} 0 1 1 ${C} ${C - R}Z`;
    const rx = (R * Math.abs(Math.cos(2 * Math.PI * g))).toFixed(2);
    const sweep = g < 0.25 ? 0 : 1; // crescent bulges toward the lit limb, gibbous away
    return `M${C} ${C - R}A${R} ${R} 0 0 1 ${C} ${C + R}A${rx} ${R} 0 0 ${sweep} ${C} ${C - R}Z`;
  }

  function svg(fraction, { size = 28, southern = false, label = "" } = {}) {
    const waxing = fraction < 0.5;
    const d = litPath(fraction);
    // lit limb is on the right for a waxing moon in the northern hemisphere
    const mirror = waxing === southern; // waning XOR southern mirrors the path
    const transform = mirror ? ` transform="translate(100 0) scale(-1 1)"` : "";
    const a11y = label ? `role="img" aria-label="${label}"` : `aria-hidden="true"`;
    return (
      `<svg class="moon-icon" width="${size}" height="${size}" viewBox="0 0 100 100" ${a11y} focusable="false">` +
      `<circle class="moon-icon__dark" cx="${C}" cy="${C}" r="${R}"/>` +
      (d ? `<path class="moon-icon__lit" d="${d}"${transform}/>` : "") +
      `<circle class="moon-icon__edge" cx="${C}" cy="${C}" r="${R}"/></svg>`
    );
  }

  return { svg };
})();
