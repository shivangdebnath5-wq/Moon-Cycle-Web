/**
 * astronomy.js
 * All lunar maths for the app lives here; every other module asks this one.
 *
 * Method
 *  - Primary phase times (new, first quarter, full, last quarter) use the
 *    algorithm in Jean Meeus, "Astronomical Algorithms" (2nd ed.), ch. 49.
 *    Typical error is a minute or two.
 *  - The continuous phase (how far round the cycle the Moon is) comes from
 *    the true Sun-Moon elongation, using a truncated version of the Meeus
 *    ch. 47 lunar longitude series and a low-precision solar longitude
 *    (ch. 25). Error is well under 0.05 degrees (a few minutes of time).
 *  - Illumination is (1 - cos(elongation)) / 2. It ignores the Moon's
 *    ecliptic latitude (at most about 5 degrees), so it can read up to
 *    roughly 0.4 percentage points high at full moon and 0.4 low at new.
 *
 * Times are UT. Terrestrial-time results are converted with a small
 * Delta-T approximation (Espenak & Meeus polynomials).
 *
 * This is a visual/educational tool, not an ephemeris.
 */

const Astronomy = (() => {
  const SYNODIC_MONTH = 29.530588861; // mean length of a lunar cycle, in days
  const DAY_MS = 86400000;
  const RAD = Math.PI / 180;

  const PHASES = [
    { max: 0.033, name: "New Moon", key: "new" },
    { max: 0.2331, name: "Waxing Crescent", key: "waxing-crescent" },
    { max: 0.2669, name: "First Quarter", key: "first-quarter" },
    { max: 0.47, name: "Waxing Gibbous", key: "waxing-gibbous" },
    { max: 0.53, name: "Full Moon", key: "full" },
    { max: 0.7331, name: "Waning Gibbous", key: "waning-gibbous" },
    { max: 0.7669, name: "Last Quarter", key: "last-quarter" },
    { max: 0.967, name: "Waning Crescent", key: "waning-crescent" },
    { max: 1.001, name: "New Moon", key: "new" },
  ];

  /** Primary phases in cycle order, keyed by the fractional part of Meeus's k. */
  const PRIMARY = [
    { quarter: 0, frac: 0.0, name: "New Moon", key: "new" },
    { quarter: 1, frac: 0.25, name: "First Quarter", key: "first-quarter" },
    { quarter: 2, frac: 0.5, name: "Full Moon", key: "full" },
    { quarter: 3, frac: 0.75, name: "Last Quarter", key: "last-quarter" },
  ];

  /* ---------- time scales ---------- */

  function toJD(date) {
    return date.getTime() / DAY_MS + 2440587.5;
  }

  function fromJD(jd) {
    return new Date((jd - 2440587.5) * DAY_MS);
  }

  /** Delta-T (TT - UT) in seconds for a decimal year. */
  function deltaT(year) {
    if (year >= 2005 && year < 2050) {
      const t = year - 2000;
      return 62.92 + 0.32217 * t + 0.005589 * t * t;
    }
    if (year >= 1986 && year < 2005) {
      const t = year - 2000;
      return (
        63.86 + 0.3345 * t - 0.060374 * t ** 2 + 0.0017275 * t ** 3 +
        0.000651814 * t ** 4 + 0.00002373599 * t ** 5
      );
    }
    const u = (year - 1820) / 100; // long-term parabola, fine for our purposes
    return -20 + 32 * u * u;
  }

  function decimalYear(date) {
    return date.getUTCFullYear() + (date.getUTCMonth() + 0.5) / 12;
  }

  /** Julian centuries from J2000 in dynamical time for a UT date. */
  function centuries(date) {
    const jde = toJD(date) + deltaT(decimalYear(date)) / 86400;
    return (jde - 2451545.0) / 36525;
  }

  const norm360 = (x) => ((x % 360) + 360) % 360;

  /* ---------- Sun and Moon longitude ---------- */

  /** Geometric ecliptic longitude of the Sun in degrees (Meeus ch. 25). */
  function sunLongitudeT(T) {
    const L0 = 280.46646 + 36000.76983 * T + 0.0003032 * T * T;
    const M = (357.52911 + 35999.05029 * T - 0.0001537 * T * T) * RAD;
    const C =
      (1.914602 - 0.004817 * T - 0.000014 * T * T) * Math.sin(M) +
      (0.019993 - 0.000101 * T) * Math.sin(2 * M) +
      0.000289 * Math.sin(3 * M);
    return norm360(L0 + C);
  }

  // Meeus table 47.A (longitude), truncated below ~500e-6 degrees.
  // columns: D, M, M', F, coefficient (1e-6 degrees)
  const MOON_LON_TERMS = [
    [0, 0, 1, 0, 6288774], [2, 0, -1, 0, 1274027], [2, 0, 0, 0, 658314],
    [0, 0, 2, 0, 213618], [0, 1, 0, 0, -185116], [0, 0, 0, 2, -114332],
    [2, 0, -2, 0, 58793], [2, -1, -1, 0, 57066], [2, 0, 1, 0, 53322],
    [2, -1, 0, 0, 45758], [0, 1, -1, 0, -40923], [1, 0, 0, 0, -34720],
    [0, 1, 1, 0, -30383], [2, 0, 0, -2, 15327], [0, 0, 1, 2, -12528],
    [0, 0, 1, -2, 10980], [4, 0, -1, 0, 10675], [0, 0, 3, 0, 10034],
    [4, 0, -2, 0, 8548], [2, 1, -1, 0, -7888], [2, 1, 0, 0, -6766],
    [1, 0, -1, 0, -5163], [1, 1, 0, 0, 4987], [2, -1, 1, 0, 4036],
    [2, 0, 2, 0, 3994], [4, 0, 0, 0, 3861], [2, 0, -3, 0, 3665],
    [0, 1, -2, 0, -2689], [2, 0, -1, 2, -2602], [2, -1, -2, 0, 2390],
    [1, 0, 1, 0, -2348], [2, -2, 0, 0, 2236], [0, 1, 2, 0, -2120],
    [0, 2, 0, 0, -2069], [2, -2, -1, 0, 2048], [2, 0, 1, -2, -1773],
    [2, 0, 0, 2, -1595], [4, -1, -1, 0, 1215], [0, 0, 2, 2, -1110],
    [3, 0, -1, 0, -892], [2, 1, 1, 0, -810], [4, -1, -2, 0, 759],
    [0, 2, -1, 0, -713], [2, 2, -1, 0, -700], [2, 1, -2, 0, 691],
    [2, -1, 0, -2, 596], [4, 0, 1, 0, 549], [0, 0, 4, 0, 537],
    [4, -1, 0, 0, 520],
  ];

  /** Geometric ecliptic longitude of the Moon in degrees (Meeus ch. 47, truncated). */
  function moonLongitudeT(T) {
    const T2 = T * T, T3 = T2 * T, T4 = T3 * T;
    const Lp = 218.3164477 + 481267.88123421 * T - 0.0015786 * T2 + T3 / 538841 - T4 / 65194000;
    const D = (297.8501921 + 445267.1114034 * T - 0.0018819 * T2 + T3 / 545868 - T4 / 113065000) * RAD;
    const M = (357.5291092 + 35999.0502909 * T - 0.0001536 * T2 + T3 / 24490000) * RAD;
    const Mp = (134.9633964 + 477198.8675055 * T + 0.0087414 * T2 + T3 / 69699 - T4 / 14712000) * RAD;
    const F = (93.272095 + 483202.0175233 * T - 0.0036539 * T2 - T3 / 3526000 + T4 / 863310000) * RAD;
    const A1 = (119.75 + 131.849 * T) * RAD;
    const A2 = (53.09 + 479264.29 * T) * RAD;
    const E = 1 - 0.002516 * T - 0.0000074 * T2;

    let sum = 0;
    for (const [d, m, mp, f, c] of MOON_LON_TERMS) {
      const e = m === 0 ? 1 : Math.abs(m) === 1 ? E : E * E;
      sum += c * e * Math.sin(d * D + m * M + mp * Mp + f * F);
    }
    sum += 3958 * Math.sin(A1) + 1962 * Math.sin(Lp * RAD - F) + 318 * Math.sin(A2);
    return norm360(Lp + sum / 1e6);
  }

  /** Sun-Moon elongation in degrees, 0-360 (0 = new, 180 = full). */
  function getElongation(date) {
    const T = centuries(date);
    return norm360(moonLongitudeT(T) - sunLongitudeT(T));
  }

  /* ---------- Meeus ch. 49: times of the primary phases ---------- */

  /**
   * Time of the lunation-quarter numbered k (k integer = new moon,
   * +0.25 first quarter, +0.5 full, +0.75 last quarter). k = 0 is the
   * new moon of 6 Jan 2000. Returns a Date (UT).
   */
  function phaseTimeForK(k) {
    const T = k / 1236.85;
    const T2 = T * T, T3 = T2 * T, T4 = T3 * T;
    let jde =
      2451550.09766 + 29.530588861 * k + 0.00015437 * T2 - 0.00000015 * T3 + 0.00000000073 * T4;
    const E = 1 - 0.002516 * T - 0.0000074 * T2;
    const M = (2.5534 + 29.1053567 * k - 0.0000014 * T2 - 0.00000011 * T3) * RAD;
    const Mp = (201.5643 + 385.81693528 * k + 0.0107582 * T2 + 0.00001238 * T3 - 0.000000058 * T4) * RAD;
    const F = (160.7108 + 390.67050284 * k - 0.0016118 * T2 - 0.00000227 * T3 + 0.000000011 * T4) * RAD;
    const Om = (124.7746 - 1.56375588 * k + 0.0020672 * T2 + 0.00000215 * T3) * RAD;

    const quarter = Math.round((k - Math.floor(k)) * 4) % 4;
    const s = Math.sin, c = Math.cos;
    let corr;

    if (quarter === 0 || quarter === 2) {
      const nm = quarter === 0;
      corr =
        (nm ? -0.4072 : -0.40614) * s(Mp) +
        (nm ? 0.17241 : 0.17302) * E * s(M) +
        (nm ? 0.01608 : 0.01614) * s(2 * Mp) +
        (nm ? 0.01039 : 0.01043) * s(2 * F) +
        (nm ? 0.00739 : 0.00734) * E * s(Mp - M) +
        (nm ? -0.00514 : -0.00515) * E * s(Mp + M) +
        (nm ? 0.00208 : 0.00209) * E * E * s(2 * M) -
        0.00111 * s(Mp - 2 * F) -
        0.00057 * s(Mp + 2 * F) +
        0.00056 * E * s(2 * Mp + M) -
        0.00042 * s(3 * Mp) +
        0.00042 * E * s(M + 2 * F) +
        0.00038 * E * s(M - 2 * F) -
        0.00024 * E * s(2 * Mp - M) -
        0.00017 * s(Om) -
        0.00007 * s(Mp + 2 * M) +
        0.00004 * s(2 * Mp - 2 * F) +
        0.00004 * s(3 * M) +
        0.00003 * s(Mp + M - 2 * F) +
        0.00003 * s(2 * Mp + 2 * F) -
        0.00003 * s(Mp + M + 2 * F) +
        0.00003 * s(Mp - M + 2 * F) -
        0.00002 * s(Mp - M - 2 * F) -
        0.00002 * s(3 * Mp + M) +
        0.00002 * s(4 * Mp);
    } else {
      corr =
        -0.62801 * s(Mp) +
        0.17172 * E * s(M) -
        0.01183 * E * s(Mp + M) +
        0.00862 * s(2 * Mp) +
        0.00804 * s(2 * F) +
        0.00454 * E * s(Mp - M) +
        0.00204 * E * E * s(2 * M) -
        0.0018 * s(Mp - 2 * F) -
        0.0007 * s(Mp + 2 * F) -
        0.0004 * s(3 * Mp) -
        0.00034 * E * s(2 * Mp - M) +
        0.00032 * E * s(M + 2 * F) +
        0.00032 * E * s(M - 2 * F) -
        0.00028 * E * E * s(Mp + 2 * M) +
        0.00027 * E * s(2 * Mp + M) -
        0.00017 * s(Om) -
        0.00005 * s(Mp - M - 2 * F) +
        0.00004 * s(2 * Mp + 2 * F) -
        0.00004 * s(Mp + M + 2 * F) +
        0.00004 * s(Mp - 2 * M) +
        0.00003 * s(Mp + M - 2 * F) +
        0.00003 * s(3 * M) +
        0.00002 * s(2 * Mp - 2 * F) +
        0.00002 * s(Mp - M + 2 * F) -
        0.00002 * s(3 * Mp + M);
      const W =
        0.00306 - 0.00038 * E * c(M) + 0.00026 * c(Mp) - 0.00002 * c(Mp - M) +
        0.00002 * c(Mp + M) + 0.00002 * c(2 * F);
      corr += quarter === 1 ? W : -W;
    }

    // Planetary arguments, common to all four phases
    const A = [
      [299.77 + 0.107408 * k - 0.009173 * T2, 0.000325],
      [251.88 + 0.016321 * k, 0.000165],
      [251.83 + 26.651886 * k, 0.000164],
      [349.42 + 36.412478 * k, 0.000126],
      [84.66 + 18.206239 * k, 0.00011],
      [141.74 + 53.303771 * k, 0.000062],
      [207.14 + 2.453732 * k, 0.00006],
      [154.84 + 7.30686 * k, 0.000056],
      [34.52 + 27.261239 * k, 0.000047],
      [207.19 + 0.121824 * k, 0.000042],
      [291.34 + 1.844379 * k, 0.00004],
      [161.72 + 24.198154 * k, 0.000037],
      [239.56 + 25.513099 * k, 0.000035],
      [331.55 + 3.592518 * k, 0.000023],
    ];
    let planetary = 0;
    for (const [arg, coef] of A) planetary += coef * s(arg * RAD);

    jde += corr + planetary;
    // JDE is in TT: convert to UT
    const year = 2000 + k / 12.3685;
    return fromJD(jde - deltaT(year) / 86400);
  }

  /** Approximate k for a date (k = 0 at the new moon of 6 Jan 2000). */
  function kForDate(date) {
    return (date.getTime() - Date.UTC(2000, 0, 6, 18, 14, 0)) / DAY_MS / SYNODIC_MONTH;
  }

  /**
   * Every primary phase with a time in [start, end], in order.
   * Each item: { date, name, key, quarter, k }.
   */
  function getPrimaryPhasesBetween(start, end) {
    const out = [];
    const k0 = Math.floor(kForDate(start) * 4) / 4 - 0.5;
    const k1 = kForDate(end) + 0.5;
    for (let k = k0; k <= k1; k += 0.25) {
      const kk = Math.round(k * 4) / 4;
      const date = phaseTimeForK(kk);
      if (date >= start && date <= end) {
        const q = ((Math.round(kk * 4) % 4) + 4) % 4;
        out.push({ date, name: PRIMARY[q].name, key: PRIMARY[q].key, quarter: q, k: kk });
      }
    }
    return out;
  }

  /**
   * The next `count` primary phases at or after `fromDate`
   * (callers usually pass the start of the selected day).
   */
  function getUpcomingPrimaryPhases(fromDate, count = 4) {
    const out = [];
    let end = new Date(fromDate.getTime() + 20 * DAY_MS);
    while (out.length < count) {
      out.length = 0;
      out.push(...getPrimaryPhasesBetween(fromDate, end));
      end = new Date(end.getTime() + 20 * DAY_MS);
    }
    return out.slice(0, count);
  }

  /** The most recent new moon at or before `date`. */
  function getLastNewMoon(date) {
    let k = Math.floor(kForDate(date));
    let t = phaseTimeForK(k);
    while (t > date) t = phaseTimeForK(--k);
    // the estimate can be a cycle short near the boundary
    const next = phaseTimeForK(k + 1);
    return next <= date ? next : t;
  }

  /* ---------- Phase snapshot ---------- */

  /** Fraction of the synodic month elapsed, 0-1 (0 and 1 are both new moon). */
  function getPhaseFraction(date) {
    return getElongation(date) / 360;
  }

  /** Age in days since the most recent new moon. */
  function getAge(date) {
    return (date - getLastNewMoon(date)) / DAY_MS;
  }

  /** Fraction of the visible disc illuminated, 0-1. */
  function getIllumination(phaseFraction) {
    return (1 - Math.cos(2 * Math.PI * phaseFraction)) / 2;
  }

  function getPhaseName(phaseFraction) {
    for (const p of PHASES) {
      if (phaseFraction <= p.max) return { name: p.name, key: p.key };
    }
    return { name: "New Moon", key: "new" };
  }

  /** True while the illuminated fraction is growing night over night. */
  function isWaxing(phaseFraction) {
    return phaseFraction < 0.5;
  }

  /** Full snapshot for a given moment. */
  function getPhaseInfo(date) {
    const frac = getPhaseFraction(date);
    const illum = getIllumination(frac);
    const { name, key } = getPhaseName(frac);
    return {
      date,
      fraction: frac,
      age: getAge(date),
      illumination: illum,
      illuminationPct: Math.round(illum * 1000) / 10,
      phaseName: name,
      phaseKey: key,
      waxing: isWaxing(frac),
    };
  }

  /** Snapshots for consecutive days around `centerDate` (same time of day). */
  function getDayRange(centerDate, daysBefore, daysAfter) {
    const days = [];
    for (let i = -daysBefore; i <= daysAfter; i++) {
      const d = new Date(centerDate);
      d.setDate(d.getDate() + i); // calendar arithmetic, safe across DST changes
      days.push({ offset: i, ...getPhaseInfo(d) });
    }
    return days;
  }

  /* ---------- Geometry helpers for the surface and eclipse views ---------- */

  /**
   * Approximate sub-solar selenographic longitude, degrees east, -180..180.
   * Ignores optical libration (up to about 8 degrees), so it is a guide only.
   */
  function getSubsolarLongitude(phaseFraction) {
    let lon = 180 - 360 * phaseFraction;
    if (lon <= -180) lon += 360;
    return lon;
  }

  /**
   * Approximate solar elevation, in degrees, at a lunar surface point.
   * Ignores libration and the sub-solar latitude (never more than 1.5 degrees).
   */
  function getSolarElevationAt(latDeg, lonDeg, phaseFraction) {
    const dLon = (lonDeg - getSubsolarLongitude(phaseFraction)) * RAD;
    const s = Math.cos(latDeg * RAD) * Math.cos(dLon);
    return Math.asin(Math.max(-1, Math.min(1, s))) / RAD;
  }

  /** Sun's apparent right ascension / declination in degrees (low precision). */
  function getSunEquatorial(date) {
    const T = centuries(date);
    const lon = sunLongitudeT(T) * RAD;
    const eps = (23.439291 - 0.0130042 * T) * RAD;
    return {
      ra: norm360(Math.atan2(Math.cos(eps) * Math.sin(lon), Math.cos(lon)) / RAD),
      dec: Math.asin(Math.sin(eps) * Math.sin(lon)) / RAD,
    };
  }

  /** Greenwich mean sidereal time in degrees. */
  function getGMST(date) {
    const d = toJD(date) - 2451545.0;
    return norm360(280.46061837 + 360.98564736629 * d);
  }

  /**
   * Altitude in degrees of the point opposite the Sun for an observer.
   * At a lunar eclipse the Moon is within a degree or so of that point,
   * so this tells you whether the Moon is up. Checked against the `ephem`
   * library for every eclipse in the catalogue in six cities, the altitude
   * differs by up to about 2 degrees (the Moon is not exactly opposite the Sun,
   * and parallax is ignored), so treat anything within 2 degrees of zero as
   * "on the horizon".
   */
  function getAntisolarAltitude(date, latDeg, lonDeg) {
    const sun = getSunEquatorial(date);
    const ra = norm360(sun.ra + 180);
    const dec = -sun.dec;
    const H = (getGMST(date) + lonDeg - ra) * RAD;
    const lat = latDeg * RAD;
    const sinAlt =
      Math.sin(lat) * Math.sin(dec * RAD) + Math.cos(lat) * Math.cos(dec * RAD) * Math.cos(H);
    return Math.asin(Math.max(-1, Math.min(1, sinAlt))) / RAD;
  }

  return {
    SYNODIC_MONTH,
    PRIMARY,
    deltaT,
    getElongation,
    getPhaseFraction,
    getAge,
    getIllumination,
    getPhaseName,
    isWaxing,
    getPhaseInfo,
    getPrimaryPhasesBetween,
    getUpcomingPrimaryPhases,
    getLastNewMoon,
    getDayRange,
    getSubsolarLongitude,
    getSolarElevationAt,
    getAntisolarAltitude,
    phaseTimeForK,
  };
})();

if (typeof module !== "undefined" && module.exports) module.exports = Astronomy;
