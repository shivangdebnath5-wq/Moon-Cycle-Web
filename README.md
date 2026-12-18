# Moon Cycle

A live Moon-phase observatory: an interactive 3D Moon, a lunar calendar, a surface explorer, eclipse dates and a personal observation journal. Plain HTML, CSS and JavaScript with Three.js. There is no build step and no backend, so it runs on GitHub Pages as is.

Live site: https://shivangdebnath5-wq.github.io/Moon-Cycle-Web/

## What's in it

| View | What it does |
| --- | --- |
| **Observe** | Live phase, illumination, Moon age, waxing/waning, the next full moon, and the next eclipse. A draggable 3D Moon, date controls (previous/next day, date picker, jump to previous/next phase, back to live), the next four primary phases, and a timeline of surrounding days. |
| **Calendar** | Monthly grid with a phase icon for every day, exact times for New Moon, First Quarter, Full Moon and Last Quarter, eclipse and journal markers, month/year jump, and a selected-day panel. Fully keyboard navigable. |
| **Surface** | Pick Tycho, Copernicus, the Sea of Tranquility, the Ocean of Storms or the South Pole region. The Moon turns to it, with a marker, coordinates, a short explanation, and whether the spot is in daylight on the selected date. A flat map doubles as a selector. |
| **Eclipses** | Lunar and solar eclipses 2026-2030 from NASA. Global visibility is kept separate from visibility at your location, which is computed for lunar eclipses only. |
| **Journal** | Dated observation notes with conditions and a snapshot of the Moon's phase, saved events, search and filters, JSON export and import. Stored only in your browser. |

Settings: live mode, auto-rotate, reduced motion, northern/southern hemisphere view, 12/24-hour clock, week start, and your location for eclipse visibility.

## Accuracy

* **Phase times** use the algorithms in Jean Meeus, *Astronomical Algorithms* (ch. 49). Checked against the independent PyEphem library on 346 phases from 2024 to 2030, the largest difference was 11 seconds.
* **Illumination and phase angle** come from the true Sun-Moon elongation (Meeus ch. 25 and 47, truncated): within 0.011° of PyEphem, and illumination within 0.21 percentage points. It ignores the Moon's ecliptic latitude.
* The original app used a fixed 29.53-day mean cycle, which put phase times off by 8.6 hours on average (up to 23 hours) compared with the true times.
* **Eclipses**: dates, types, magnitudes, durations and regions are copied from the NASA GSFC eclipse tables (Fred Espenak). Every NASA greatest-eclipse time falls within 12 minutes of the new or full moon computed here.
* **Lunar-eclipse visibility at your location** is whether the Moon is above your horizon, using the point opposite the Sun. It agrees with PyEphem's above/below-horizon verdict in 72 of 72 test cases, with altitudes within about 2°. **Solar-eclipse local visibility is not computed**; the page says so and links to NASA's path maps.
* **Landmark positions** are selenographic latitude/longitude from the IAU Gazetteer of Planetary Nomenclature and standard references. The sunlight indicator is approximate because it ignores libration.

## Running locally

```bash
python3 -m http.server 8000   # or any static server
# open http://localhost:8000
```

Run the astronomy tests (no dependencies):

```bash
node tests/astronomy.test.js
```

## Structure

```
index.html          markup for all views
style.css           all styling
script.js           controller: shared date state, live mode, routing
astronomy.js        all lunar maths (the only place phases are calculated)
moon.js             3D Moon (Three.js)
calendar.js         day strip, upcoming cards, month grid
surface.js          landmark data and explorer
events.js           eclipse catalogue and visibility
journal.js          observation journal
settings.js         preferences store and settings panel
icons.js, ui.js     icons, phase discs, formatting, tooltips, toasts
moon-texture.js     NASA Moon texture (embedded)
vendor/three.min.js Three.js r128, self-hosted
assets/stars.jpg    background star field
assets/moon-relief.jpg  NASA LOLA elevation map, used as a bump map for crater relief
tests/              astronomy tests
```

To add eclipses beyond 2030, append rows to `CATALOG` in `events.js`.

## Data and privacy

Preferences and journal entries are kept in `localStorage` and never leave the browser. Your location, if you set it, is used only for the eclipse calculation. The only external request is for the web fonts (Google Fonts); the page falls back to system fonts without them.

## Credits

Moon image: NASA. Crater relief: NASA LRO/LOLA elevation (CGI Moon Kit, SVS 4720). Eclipse data: NASA GSFC / Fred Espenak. Algorithms: Jean Meeus. 3D: [Three.js](https://threejs.org/) (MIT).
