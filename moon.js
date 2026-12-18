/**
 * moon.js
 * A draggable, lit 3D Moon rendered with Three.js. The key light is placed
 * from the phase fraction supplied by astronomy.js, so the terminator on the
 * sphere matches the real phase for the selected moment.
 *
 * Orientation notes (so the numbers below are not magic):
 *  - The texture is equirectangular with longitude 0 at the image centre.
 *  - With mesh.rotation.y = -PI/2 - lon, the given longitude faces the camera.
 *  - With mesh.rotation.x = lat (radians), that latitude is brought to centre.
 */

const MoonScene = (() => {
  const RADIUS = 1.6;
  const RELIEF_SCALE = 0.12; // bump strength, tuned by eye: higher looks noisy and hides markers
  const NEAR_SIDE_Y = -Math.PI / 2; // lon 0 faces the camera
  const DEFAULT_TILT = 0.05;
  const MAX_TILT = 1.4;
  const SPIN_SPEED = 0.1; // radians per second
  const SPIN_RESUME_MS = 2500; // idle time after a drag before auto-rotate resumes

  let scene, camera, renderer, moon, light, ambient, rim, material, geometry, texture, reliefTexture;
  let marker = null;
  let container, canvas, resizeObserver;
  let rotationY = NEAR_SIDE_Y, rotationX = DEFAULT_TILT;
  let dragging = false, prevX = 0, prevY = 0, lastInteraction = -Infinity;
  let autoRotate = true, spinAllowed = true;
  let phaseFraction = 0.5, lightingMode = "phase", southern = false;
  let animFrame = null, anim = null, lastTime = 0, needsRender = true;
  let running = false, paused = false, ready = false, hooks = {};
  const listeners = [];

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const reduced = () => typeof Settings !== "undefined" && Settings.reducedMotion();

  function webglAvailable() {
    try {
      const c = document.createElement("canvas");
      return !!(window.WebGLRenderingContext && (c.getContext("webgl") || c.getContext("experimental-webgl")));
    } catch (e) {
      return false;
    }
  }

  function on(target, type, fn, opts) {
    target.addEventListener(type, fn, opts);
    listeners.push(() => target.removeEventListener(type, fn, opts));
  }

  /**
   * @returns {boolean} false when 3D is unavailable (no Three.js or no WebGL),
   * so the caller can show its fallback.
   */
  function init(containerEl, textureUrl, callbacks = {}) {
    hooks = callbacks;
    container = containerEl;

    if (typeof THREE === "undefined" || !webglAvailable()) return false;

    try {
      scene = new THREE.Scene();
      const w = Math.max(container.clientWidth, 1), h = Math.max(container.clientHeight, 1);

      camera = new THREE.PerspectiveCamera(35, w / h, 0.1, 100);
      camera.position.set(0, 0, 6.3); // far enough that the whole disc, with a margin, fits the canvas

      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(w, h);
      // r128 colour pipeline (newer builds use .outputColorSpace instead)
      if ("outputEncoding" in renderer) renderer.outputEncoding = THREE.sRGBEncoding;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.15;
      container.appendChild(renderer.domElement);
      canvas = renderer.domElement;

      // Low ambient so the night side reads as dark but not crushed black
      ambient = new THREE.AmbientLight(0x30354a, 0.22);
      scene.add(ambient);
      light = new THREE.DirectionalLight(0xfff6e6, 2.4);
      scene.add(light);
      rim = new THREE.DirectionalLight(0x7f9fff, 0.15);
      rim.position.set(-2, 1, -1);
      scene.add(rim);

      geometry = new THREE.SphereGeometry(RADIUS, 96, 96);
      material = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 });
      moon = new THREE.Mesh(geometry, material);
      scene.add(moon);
      applyRotation();
      updateLight();
      updateCameraUp();

      new THREE.TextureLoader().load(
        textureUrl,
        (tex) => {
          texture = tex;
          if ("encoding" in tex) tex.encoding = THREE.sRGBEncoding;
          tex.anisotropy = renderer.capabilities.getMaxAnisotropy ? renderer.capabilities.getMaxAnisotropy() : 1;
          material.map = tex;
          material.needsUpdate = true;
          ready = true;
          needsRender = true;
          hooks.onLoad && hooks.onLoad();
        },
        undefined,
        (err) => {
          material.color.set(0xb9b4ab); // plain grey sphere: still fully usable
          ready = true;
          needsRender = true;
          console.warn("Moon texture failed to load:", err);
          hooks.onTextureError && hooks.onTextureError(err);
        }
      );

      // Optional crater relief (NASA LOLA elevation). It loads after the colour map and
      // only changes how light catches the surface, so phase lighting is untouched.
      if (hooks.reliefUrl) {
        new THREE.TextureLoader().load(
          hooks.reliefUrl,
          (tex) => {
            if (!renderer) { tex.dispose(); return; } // scene was disposed while loading
            reliefTexture = tex;
            tex.anisotropy = renderer.capabilities.getMaxAnisotropy ? renderer.capabilities.getMaxAnisotropy() : 1;
            material.bumpMap = tex;
            material.bumpScale = hooks.reliefScale || RELIEF_SCALE;
            material.needsUpdate = true;
            needsRender = true;
          },
          undefined,
          (err) => console.warn("Moon relief map failed to load (colour map still used):", err)
        );
      }

      attachHandlers();
      resizeObserver = new ResizeObserver(() => onResize());
      resizeObserver.observe(container);
      start();
      return true;
    } catch (err) {
      console.error("3D Moon failed to start:", err);
      dispose();
      return false;
    }
  }

  /* ---------- interaction ---------- */

  function touch() {
    lastInteraction = performance.now();
    anim = null;
    needsRender = true;
  }

  function attachHandlers() {
    on(canvas, "pointerdown", (e) => {
      dragging = true;
      prevX = e.clientX;
      prevY = e.clientY;
      touch();
      try { canvas.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
    });
    on(canvas, "pointermove", (e) => {
      if (!dragging) return;
      const flip = southern ? -1 : 1; // the southern-hemisphere view is turned upside down
      const dx = (e.clientX - prevX) * flip;
      const dy = (e.clientY - prevY) * flip;
      prevX = e.clientX;
      prevY = e.clientY;
      rotationY += dx * 0.006;
      rotationX = clamp(rotationX + dy * 0.006, -MAX_TILT, MAX_TILT);
      touch();
      applyRotation();
    });
    const endDrag = () => { if (dragging) { dragging = false; touch(); } };
    on(canvas, "pointerup", endDrag);
    on(canvas, "pointercancel", endDrag);
    on(canvas, "lostpointercapture", endDrag);

    // keyboard: arrows rotate, Home resets (the container is focusable)
    on(container, "keydown", (e) => {
      const step = 0.14 * (southern ? -1 : 1);
      let handled = true;
      if (e.key === "ArrowLeft") rotationY -= step;
      else if (e.key === "ArrowRight") rotationY += step;
      else if (e.key === "ArrowUp") rotationX = clamp(rotationX - step, -MAX_TILT, MAX_TILT);
      else if (e.key === "ArrowDown") rotationX = clamp(rotationX + step, -MAX_TILT, MAX_TILT);
      else if (e.key === "Home") resetView();
      else handled = false;
      if (handled) {
        e.preventDefault();
        e.stopPropagation();
        touch();
        applyRotation();
      }
    });

    on(canvas, "webglcontextlost", (e) => {
      e.preventDefault();
      stop();
      hooks.onContextLost && hooks.onContextLost();
    });
    on(canvas, "webglcontextrestored", () => {
      needsRender = true;
      if (!paused) start();
    });
    on(document, "visibilitychange", () => (document.hidden ? stop() : !paused && start()));
  }

  function onResize() {
    if (!container || !renderer) return;
    const w = container.clientWidth, h = container.clientHeight;
    if (!w || !h) return; // hidden view: nothing to size
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    needsRender = true;
  }

  function applyRotation() {
    if (!moon) return;
    moon.rotation.y = rotationY;
    moon.rotation.x = rotationX;
    needsRender = true;
  }

  /* ---------- lighting and orientation ---------- */

  function updateLight() {
    if (!light) return;
    if (lightingMode === "full") {
      light.position.set(0.4, 0.3, 1); // slightly oblique so relief stays readable
    } else {
      // 0 = new (sun behind the Moon), 0.25 = first quarter (sun to the right),
      // 0.5 = full (sun behind the camera). Southern view is handled by the camera.
      const a = phaseFraction * Math.PI * 2;
      light.position.set(Math.sin(a), 0.12, -Math.cos(a));
    }
    needsRender = true;
  }

  function updateCameraUp() {
    if (!camera) return;
    camera.up.set(0, southern ? -1 : 1, 0);
    camera.lookAt(0, 0, 0);
    needsRender = true;
  }

  /** Set the phase (0-1 cycle fraction). Safe to call before init completes. */
  function setPhase(fraction) {
    phaseFraction = fraction;
    updateLight();
  }

  /** "phase" follows the date; "full" lights the near side for studying surface features. */
  function setLightingMode(mode) {
    lightingMode = mode === "full" ? "full" : "phase";
    updateLight();
  }

  function setHemisphere(hemisphere) {
    southern = hemisphere === "south";
    updateCameraUp();
  }

  function setAutoRotate(value) {
    autoRotate = !!value;
    needsRender = true;
  }

  /** Views that need the Moon to stay put (surface explorer) switch spinning off. */
  function setSpinAllowed(value) {
    spinAllowed = !!value;
  }

  /* ---------- camera moves ---------- */

  function animateTo(y, x, duration = 900) {
    x = clamp(x, -MAX_TILT, MAX_TILT);
    if (reduced() || !ready || duration <= 0) {
      rotationY = y;
      rotationX = x;
      anim = null;
      applyRotation();
      return;
    }
    // take the short way round
    let dy = (y - rotationY) % (Math.PI * 2);
    if (dy > Math.PI) dy -= Math.PI * 2;
    if (dy < -Math.PI) dy += Math.PI * 2;
    anim = { fromY: rotationY, toY: rotationY + dy, fromX: rotationX, toX: x, start: performance.now(), duration };
    needsRender = true;
  }

  /** Bring a selenographic position (degrees; east and north positive) to the centre. */
  function focusOn(latDeg, lonDeg) {
    lastInteraction = performance.now();
    animateTo(NEAR_SIDE_Y - (lonDeg * Math.PI) / 180, (latDeg * Math.PI) / 180);
  }

  /** Back to the side that faces Earth. */
  function resetView() {
    lastInteraction = performance.now();
    animateTo(NEAR_SIDE_Y, DEFAULT_TILT, 700);
  }

  /** Show (or with null, remove) a ring marking a lunar position. */
  function setMarker(latDeg, lonDeg) {
    if (!moon) return;
    if (marker) {
      moon.remove(marker);
      marker.traverse((o) => { o.geometry && o.geometry.dispose(); o.material && o.material.dispose(); });
      marker = null;
    }
    if (latDeg == null || lonDeg == null) { needsRender = true; return; }
    const lat = (latDeg * Math.PI) / 180;
    const P = ((lonDeg + 180) * Math.PI) / 180; // matches the sphere's UV layout
    const normal = new THREE.Vector3(-Math.cos(P) * Math.cos(lat), Math.sin(lat), Math.sin(P) * Math.cos(lat)).normalize();
    const mat = () => new THREE.MeshBasicMaterial({ color: 0x9dbcf2, side: THREE.DoubleSide, transparent: true, opacity: 0.95 });
    marker = new THREE.Group();
    marker.add(new THREE.Mesh(new THREE.RingGeometry(0.07, 0.085, 48), mat()));
    marker.add(new THREE.Mesh(new THREE.CircleGeometry(0.014, 16), mat()));
    marker.position.copy(normal).multiplyScalar(RADIUS * 1.004);
    marker.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);
    moon.add(marker);
    needsRender = true;
  }

  /* ---------- loop ---------- */

  function frame(now) {
    animFrame = requestAnimationFrame(frame);
    const dt = Math.min((now - (lastTime || now)) / 1000, 0.1);
    lastTime = now;

    let spinning = false;
    if (anim) {
      const t = Math.min((now - anim.start) / anim.duration, 1);
      const e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; // ease in-out cubic
      rotationY = anim.fromY + (anim.toY - anim.fromY) * e;
      rotationX = anim.fromX + (anim.toX - anim.fromX) * e;
      if (t >= 1) anim = null;
      applyRotation();
    } else if (autoRotate && spinAllowed && !dragging && !reduced() && now - lastInteraction > SPIN_RESUME_MS) {
      rotationY += SPIN_SPEED * dt;
      spinning = true;
      applyRotation();
    }
    if (spinning || needsRender || dragging) {
      renderer.render(scene, camera);
      needsRender = false;
    }
  }

  function start() {
    if (running || !renderer) return;
    running = true;
    lastTime = 0;
    needsRender = true;
    animFrame = requestAnimationFrame(frame);
  }

  function stop() {
    running = false;
    if (animFrame) cancelAnimationFrame(animFrame);
    animFrame = null;
  }

  /** Called when the Moon is not on screen (other views) to save battery. */
  function pause() { paused = true; stop(); }
  function resume() { paused = false; if (!document.hidden) { start(); onResize(); } }

  function dispose() {
    stop();
    listeners.splice(0).forEach((off) => off());
    if (resizeObserver) resizeObserver.disconnect();
    if (marker) setMarker(null);
    if (geometry) geometry.dispose();
    if (material) material.dispose();
    if (texture) texture.dispose();
    if (reliefTexture) reliefTexture.dispose();
    if (renderer) {
      renderer.dispose();
      if (canvas && canvas.parentNode) canvas.parentNode.removeChild(canvas);
    }
    renderer = scene = camera = moon = null;
    ready = false;
  }

  return {
    init, setPhase, setLightingMode, setHemisphere, setAutoRotate, setSpinAllowed,
    focusOn, resetView, setMarker, resize: onResize, pause, resume, dispose,
    get ready() { return ready; },
  };
})();
