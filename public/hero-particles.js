"use strict";

/**
 * Latar belakang zarah untuk laman utama.
 *
 * - Kanvas 2D penuh skrin dengan ribuan zarah halus
 * - Aliran gelombang lembut, kedalaman 3D dan kelipan
 * - Semua gerakan menggunakan harmonik integer atas tempoh 15 saat,
 *   jadi corak kembali tepat ke titik permulaan setiap 15 saat (gelung sempurna)
 * - Berhenti automatik apabila tab tersembunyi atau kanvas keluar skrin
 */
(() => {
  const canvas = document.getElementById("particle-canvas");
  if (!canvas) return;
  if (document.body.dataset.view && document.body.dataset.view !== "home") return;

  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) return;

  const PERIOD = 15; // saat — satu gelung penuh
  const TAU = Math.PI * 2;
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  let width = 0;
  let height = 0;
  let dpr = 1;
  let particles = [];
  let running = false;
  let visible = true;
  let rafId = 0;
  let startTime = performance.now();

  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  const ship = document.getElementById("hero-ship");
  const shipPos = { x: -1, y: -1, tx: -1, ty: -1, face: 1 };
  const silverSprite = makeSprite("255, 255, 255");
  const warmSprite = makeSprite("231, 211, 163");

  function makeSprite(rgb) {
    const size = 64;
    const sprite = document.createElement("canvas");
    sprite.width = size;
    sprite.height = size;
    const sctx = sprite.getContext("2d");
    if (!sctx) return sprite;

    const gradient = sctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    gradient.addColorStop(0, `rgba(${rgb}, 1)`);
    gradient.addColorStop(0.25, `rgba(${rgb}, 0.6)`);
    gradient.addColorStop(0.55, `rgba(${rgb}, 0.14)`);
    gradient.addColorStop(1, `rgba(${rgb}, 0)`);
    sctx.fillStyle = gradient;
    sctx.fillRect(0, 0, size, size);
    return sprite;
  }

  function createParticles() {
    const area = width * height;
    const dense = width < 760 ? 1700 : 1050;
    const count = Math.max(380, Math.min(2600, Math.round(area / dense)));

    particles = Array.from({ length: count }, () => {
      const depth = Math.pow(Math.random(), 0.8); // lebih banyak zarah jauh
      return {
        x: Math.random(),
        y: Math.random(),
        depth,
        size: 0.35 + depth * 1.7,
        phase: Math.random() * TAU,
        twinkleFreq: 1 + Math.floor(Math.random() * 3),
        twinkleAmp: 0.25 + Math.random() * 0.45,
        flowFreq: 1 + Math.floor(Math.random() * 2),
        flowAmp: 0.004 + Math.random() * 0.012,
        driftFreq: 1 + Math.floor(Math.random() * 2),
        driftAmp: 0.01 + Math.random() * 0.03,
        warm: Math.random() < 0.14,
        glow: Math.random() < 0.05,
        alpha: 0.16 + depth * 0.74,
      };
    });
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const nextWidth = Math.max(1, Math.round(rect.width || window.innerWidth));
    const nextHeight = Math.max(1, Math.round(rect.height || window.innerHeight));
    const nextDpr = Math.min(window.devicePixelRatio || 1, 2);

    if (nextWidth === width && nextHeight === height && nextDpr === dpr) return;

    width = nextWidth;
    height = nextHeight;
    dpr = nextDpr;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    createParticles();

    if (!running) draw(0);
  }

  function draw(time) {
    const t = (time % (PERIOD * 1000)) / 1000;
    const theta = (TAU * t) / PERIOD;

    // Latar belakang hitam tulen dengan sedikit kedalaman sinematik.
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = "#000000";
    ctx.fillRect(0, 0, width, height);

    const glow = ctx.createRadialGradient(
      width * 0.5,
      height * 0.42,
      0,
      width * 0.5,
      height * 0.42,
      Math.max(width, height) * 0.62
    );
    glow.addColorStop(0, "rgba(28, 34, 30, 0.55)");
    glow.addColorStop(0.55, "rgba(8, 10, 9, 0.35)");
    glow.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, height);

    pointer.x += (pointer.tx - pointer.x) * 0.045;
    pointer.y += (pointer.ty - pointer.y) * 0.045;

    if (ship) {
      const sw = ship.offsetWidth || 118;
      const sh = ship.offsetHeight || 42;
      if (shipPos.x < 0) {
        shipPos.tx = width * 0.72 - sw / 2;
        shipPos.ty = height * 0.3 - sh / 2;
        shipPos.x = shipPos.tx;
        shipPos.y = shipPos.ty;
        ship.style.left = "0px";
        ship.style.top = "0px";
      }
      const vx = (shipPos.tx - shipPos.x) * 0.085;
      const vy = (shipPos.ty - shipPos.y) * 0.085;
      shipPos.x += vx;
      shipPos.y += vy;
      if (vx > 0.6) shipPos.face = -1;
      else if (vx < -0.6) shipPos.face = 1;
      const tilt = Math.max(-12, Math.min(12, vy * 1.2));
      ship.style.transform = `translate(${shipPos.x}px, ${shipPos.y}px) rotate(${tilt}deg) scaleX(${shipPos.face})`;
    }

    for (const p of particles) {
      const flow =
        Math.sin(theta * p.flowFreq + p.y * 7.2 + p.phase) * p.flowAmp * (0.35 + p.depth);
      const drift =
        Math.sin(theta * p.driftFreq + p.phase * 0.6) * p.driftAmp * (0.4 + p.depth);
      const nx = p.x + flow + drift;
      const ny =
        p.y +
        Math.cos(theta * p.flowFreq + p.x * 6.1 + p.phase) * p.flowAmp * 0.85 * (0.35 + p.depth);

      const px = nx * width + pointer.x * (6 + p.depth * 22);
      const py = ny * height + pointer.y * (6 + p.depth * 22);

      const twinkle =
        1 - p.twinkleAmp + p.twinkleAmp * (0.5 + 0.5 * Math.sin(theta * p.twinkleFreq + p.phase));
      const alpha = Math.min(1, p.alpha * twinkle);
      if (alpha <= 0.01) continue;

      const radius = p.size * (0.7 + p.depth * 0.8) * (p.glow ? 3.4 : 1.9);
      const size = radius * 2;

      ctx.globalAlpha = alpha * (p.glow ? 0.32 : 0.9);
      ctx.drawImage(p.warm ? warmSprite : silverSprite, px - radius, py - radius, size, size);

      if (!p.glow && p.depth > 0.55) {
        ctx.globalAlpha = Math.min(1, alpha * 0.55);
        ctx.fillStyle = "rgba(255, 255, 255, 0.9)";
        ctx.fillRect(px - 0.5, py - 0.5, 1.1, 1.1);
      }
    }

    ctx.globalAlpha = 1;

    // Jalur gelombang halus untuk memberi rasa aliran.
    ctx.lineWidth = 1;
    for (let band = 0; band < 3; band += 1) {
      const baseY = height * (0.34 + band * 0.18);
      const amp = 26 + band * 12;
      const freq = 1.4 + band * 0.5;

      ctx.beginPath();
      for (let x = 0; x <= width; x += 14) {
        const y =
          baseY +
          Math.sin((x / width) * TAU * freq + theta * (band + 1)) * amp +
          Math.sin((x / width) * TAU * 0.6 - theta * (band + 2)) * amp * 0.4;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = `rgba(216, 222, 217, ${0.035 - band * 0.008})`;
      ctx.stroke();
    }

  }

  function frame(now) {
    rafId = 0;
    if (!running) return;
    draw(now - startTime);
    rafId = window.requestAnimationFrame(frame);
  }

  function start() {
    if (running || reduceMotion) return;
    running = true;
    startTime = performance.now();
    rafId = window.requestAnimationFrame(frame);
  }

  function stop() {
    running = false;
    if (rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  function sync() {
    if (document.hidden || !visible) stop();
    else start();
  }

  canvas.style.background = "#000";
  resize();

  if (reduceMotion) {
    draw(0);
    return;
  }

  start();


  window.addEventListener("resize", () => {
    resize();
    draw(performance.now() - startTime);
  });

  window.addEventListener("pointermove", (event) => {
    pointer.tx = (event.clientX / window.innerWidth) * 2 - 1;
    pointer.ty = (event.clientY / window.innerHeight) * 2 - 1;
    if (ship) {
      const rect = canvas.getBoundingClientRect();
      const sw = ship.offsetWidth || 118;
      const sh = ship.offsetHeight || 42;
      shipPos.tx = Math.max(0, Math.min(Math.max(0, rect.width - sw), event.clientX - rect.left - sw / 2));
      shipPos.ty = Math.max(0, Math.min(Math.max(0, rect.height - sh), event.clientY - rect.top - sh / 2));
    }
  }, { passive: true });

  window.addEventListener("pointerleave", () => {
    pointer.tx = 0;
    pointer.ty = 0;
    if (ship && shipPos.x >= 0) {
      const sw = ship.offsetWidth || 118;
      const sh = ship.offsetHeight || 42;
      shipPos.tx = width * 0.72 - sw / 2;
      shipPos.ty = height * 0.3 - sh / 2;
    }
  });

  document.addEventListener("visibilitychange", sync);

  if ("IntersectionObserver" in window) {
    const observer = new IntersectionObserver(
      (entries) => {
        visible = entries.some((entry) => entry.isIntersecting);
        sync();
      },
      { threshold: 0 }
    );
    observer.observe(canvas);
  }
})();
