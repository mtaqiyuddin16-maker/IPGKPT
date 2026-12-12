"use strict";

/**
 * Space Shooter — permainan arcade Canvas 2D (muka baharu /game).
 * Semua grafik dilukis dengan Canvas (tiada aset luar), bunyi Web Audio API.
 * Kawalan: WASD/panah + Spasi (komputer), seret + butang FIRE/AUTO (sentuh).
 */
(() => {
  const stage = document.getElementById("game-stage");
  const canvas = document.getElementById("game-canvas");
  if (!stage || !canvas) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const scoreEl = document.getElementById("game-score");
  const levelEl = document.getElementById("game-level");
  const progressEl = document.getElementById("game-progress");
  const livesEl = document.getElementById("game-lives");
  const shieldFillEl = document.getElementById("game-shield-fill");
  const powerEl = document.getElementById("game-power");
  const muteBtn = document.getElementById("game-mute-btn");
  const bannerEl = document.getElementById("game-banner");
  const overlayEl = document.getElementById("game-overlay");
  const overlayEyebrowEl = document.getElementById("game-overlay-eyebrow");
  const overlayTitleEl = document.getElementById("game-overlay-title");
  const overlayTextEl = document.getElementById("game-overlay-text");
  const startBtn = document.getElementById("game-start-btn");
  const fireBtn = document.getElementById("game-fire-btn");
  const autoBtn = document.getElementById("game-auto-btn");

  const bossImg = new Image();
  bossImg.src = "/images/boss-mothership.webp";
  const BOSS_RATIO = 826 / 804;
  const boss5Img = new Image();
  boss5Img.src = "/images/kapal-boss5.webp";
  const BOSS5_RATIO = 249 / 560;
  const playerImg = new Image();
  playerImg.src = "/images/kapal-pemain.webp";
  const PLAYER_RATIO = 928 / 844;
  const BOSS_MODELS = {
    5: { img: boss5Img, w: 186, ratio: BOSS5_RATIO },
    10: { img: bossImg, w: 212, ratio: BOSS_RATIO },
  };
  const scoutImg = new Image();
  scoutImg.src = "/images/kapal-scout.webp";
  const SCOUT_RATIO = 464 / 513;
  const interceptorImg = new Image();
  interceptorImg.src = "/images/kapal-interceptor.webp";
  const INTERCEPTOR_RATIO = 580 / 797;
  const tankImg = new Image();
  tankImg.src = "/images/kapal-tank.webp";
  const TANK_RATIO = 917 / 854;

  const LEVELS = [
    null,
    { name: "Patroli Orbit", target: 15, spawnMs: 1500 },
    { name: "Serangan Zig-Zag", target: 25, spawnMs: 1350 },
    { name: "Badai Meteor & Armada", target: 30, spawnMs: 1250, asteroids: true },
    { name: "Serangan Kilat", target: 40, spawnMs: 950, asteroids: true, fast: true },
    { name: "Mini-Boss Saucer", boss: true, bossHp: 40 },
    { name: "Badai Meteor II", target: 50, spawnMs: 850, asteroids: true, fast: true },
    { name: "Kubu Tank", target: 55, spawnMs: 800, asteroids: true, fast: true },
    { name: "Serangan Kilat II", target: 60, spawnMs: 720, asteroids: true, fast: true },
    { name: "Armada Terakhir", target: 65, spawnMs: 680, asteroids: true, fast: true },
    { name: "Mothership", boss: true, bossHp: 80 },
  ];

  const ENEMY_CFG = {
    scout: { hp: 1, r: 19, score: 100, vy: 150, dropChance: 0.22 },
    interceptor: { hp: 2, r: 19, score: 200, vy: 135, dropChance: 0.34 },
    tank: { hp: 6, r: 36, score: 300, vy: 68, dropChance: 0.55 },
    drone: { hp: 1, r: 12, score: 50, vy: 210, dropChance: 0.12 },
  };

  const state = {
    mode: "menu", // menu | playing | transition | over | won
    level: 1,
    score: 0,
    kills: 0,
    lives: 3,
    weapon: 1,
    shieldUntil: 0,
    rapidUntil: 0,
    invulnUntil: 0,
    lastShotAt: -1000,
    muzzleUntil: 0,
    spawnIn: 0,
    asteroidIn: 0,
    transUntil: 0,
    transCb: null,
    shake: 0,
    autoFire: false,
  };

  const player = { x: 0, y: 0, r: 19, tilt: 0 };
  const keys = new Set();
  const pointer = { x: -1, y: -1, has: false, touch: false, down: false };
  const touchBtn = { fire: false };

  let W = 900;
  let H = 560;
  let dpr = 1;
  let bgGradient = null;
  let stars = [];
  let enemies = [];
  let asteroids = [];
  let pBullets = [];
  let eBullets = [];
  let particles = [];
  let powerups = [];
  let boss = null;
  let lastNow = 0;
  let elapsed = 0;

  /* ---------------- Audio (Web Audio API) ---------------- */
  let actx = null;
  let muted = false;
  let lastLaserAt = 0;

  function ensureAudio() {
    if (!actx) {
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) actx = new AC();
      } catch {
        actx = null;
      }
    }
    if (actx && actx.state === "suspended") actx.resume().catch(() => {});
  }

  function tone(f0, f1, dur, type, gain, delay) {
    if (!actx || muted) return;
    const t = actx.currentTime + (delay || 0);
    const osc = actx.createOscillator();
    const g = actx.createGain();
    osc.type = type || "square";
    osc.frequency.setValueAtTime(f0, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(gain || 0.045, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(actx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  function noiseBurst(dur, gain, cutoff) {
    if (!actx || muted) return;
    const t = actx.currentTime;
    const len = Math.max(1, Math.floor(actx.sampleRate * dur));
    const buf = actx.createBuffer(1, len, actx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = actx.createBufferSource();
    src.buffer = buf;
    const filter = actx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = cutoff || 900;
    const g = actx.createGain();
    g.gain.setValueAtTime(gain || 0.12, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter).connect(g).connect(actx.destination);
    src.start(t);
  }

  const sfx = {
    shoot() {
      const now = performance.now();
      if (now - lastLaserAt < 45) return;
      lastLaserAt = now;
      tone(880, 180, 0.09, "square", 0.035);
    },
    enemyShoot() {
      tone(320, 120, 0.12, "sawtooth", 0.03);
    },
    boom(big) {
      noiseBurst(big ? 0.55 : 0.28, big ? 0.22 : 0.13, big ? 600 : 1000);
      if (big) tone(160, 35, 0.5, "sine", 0.2);
    },
    power() {
      tone(660, 660, 0.08, "sine", 0.06);
      tone(990, 990, 0.1, "sine", 0.06, 0.08);
      tone(1320, 1320, 0.14, "sine", 0.05, 0.16);
    },
    hurt() {
      noiseBurst(0.22, 0.16, 1400);
      tone(220, 60, 0.25, "sawtooth", 0.1);
    },
    warn() {
      for (let i = 0; i < 3; i += 1) {
        tone(440, 440, 0.16, "square", 0.07, i * 0.36);
        tone(587, 587, 0.16, "square", 0.07, i * 0.36 + 0.18);
      }
    },
    clear() {
      [523, 659, 784, 1047].forEach((f, i) => tone(f, f, 0.14, "triangle", 0.07, i * 0.11));
    },
  };

  /* ---------------- Saiz / latar ---------------- */
  function resize() {
    const rect = stage.getBoundingClientRect();
    const nw = Math.max(280, Math.round(rect.width));
    const nh = Math.max(320, Math.round(rect.height));
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = nw;
    H = nh;
    canvas.width = Math.round(nw * dpr);
    canvas.height = Math.round(nh * dpr);
    bgGradient = ctx.createLinearGradient(0, 0, 0, H);
    bgGradient.addColorStop(0, "#02040d");
    bgGradient.addColorStop(0.55, "#040818");
    bgGradient.addColorStop(1, "#070d22");
    buildStars();
    player.x = Math.max(24, Math.min(W - 24, player.x || W / 2));
    player.y = Math.max(24, Math.min(H - 24, player.y || H - 90));
  }

  function buildStars() {
    stars = [];
    const layers = [
      { n: Math.round(W * H * 0.00016), speed: 22, size: 1 },
      { n: Math.round(W * H * 0.0001), speed: 55, size: 1.6 },
      { n: Math.round(W * H * 0.00006), speed: 120, size: 2.3 },
    ];
    layers.forEach((layer, li) => {
      for (let i = 0; i < layer.n; i += 1) {
        stars.push({
          x: Math.random() * W,
          y: Math.random() * H,
          speed: layer.speed,
          size: layer.size * (0.7 + Math.random() * 0.6),
          layer: li,
          phase: Math.random() * Math.PI * 2,
        });
      }
    });
  }

  /* ---------------- HUD ---------------- */
  let hudCache = "";
  function updateHud(now) {
    const shieldLeft = Math.max(0, state.shieldUntil - now);
    const rapidLeft = Math.max(0, state.rapidUntil - now);
    const parts = [];
    if (state.weapon > 1) parts.push(`Weapon x${state.weapon}`);
    else parts.push("Weapon x1");
    if (shieldLeft > 0) parts.push(`Shield ${Math.ceil(shieldLeft / 1000)}s`);
    if (rapidLeft > 0) parts.push(`Rapid ${Math.ceil(rapidLeft / 1000)}s`);
    const powerText = parts.join(" · ");
    const livesText = "\u2665".repeat(Math.max(0, state.lives)) + "\u2661".repeat(Math.max(0, 3 - state.lives));
    const cfg = LEVELS[state.level];
    const progressText = cfg && cfg.target ? `${state.kills}/${cfg.target}` : boss ? `Boss ${Math.max(0, boss.hp)} HP` : "";
    const signature = [state.score, state.level, livesText, powerText, progressText, Math.round(shieldLeft / 100)].join("|");
    if (scoreEl) scoreEl.textContent = String(state.score);
    if (levelEl) levelEl.textContent = String(state.level);
    if (progressEl) progressEl.textContent = progressText;
    if (livesEl) livesEl.textContent = livesText;
    if (shieldFillEl) shieldFillEl.style.width = `${(shieldLeft / 8000) * 100}%`;
    if (signature !== hudCache) {
      hudCache = signature;
      if (powerEl) powerEl.textContent = powerText;
    }
  }

  function setBanner(text, danger) {
    if (!bannerEl) return;
    bannerEl.textContent = text;
    bannerEl.classList.toggle("danger", Boolean(danger));
    bannerEl.hidden = !text;
  }

  function setTransition(text, ms, danger, cb) {
    state.mode = "transition";
    state.transUntil = performance.now() + ms;
    state.transCb = cb;
    setBanner(text, danger);
  }

  /* ---------------- Spawning ---------------- */
  function pickType() {
    const lv = state.level;
    const r = Math.random();
    if (lv === 1) return "scout";
    if (lv === 2) return r < 0.45 ? "scout" : "interceptor";
    if (lv === 3) return r < 0.4 ? "scout" : r < 0.7 ? "interceptor" : "tank";
    if (lv === 4) return r < 0.32 ? "scout" : r < 0.78 ? "interceptor" : "tank";
    if (lv <= 6) return r < 0.28 ? "scout" : r < 0.68 ? "interceptor" : "tank";
    return r < 0.22 ? "scout" : r < 0.6 ? "interceptor" : "tank";
  }

  function spawnEnemy(kind, x, y) {
    const cfg = ENEMY_CFG[kind];
    const fast = state.level >= 8 ? 1.55 : state.level >= 6 ? 1.4 : state.level >= 4 ? 1.3 : 1;
    const e = {
      kind,
      x: typeof x === "number" ? x : 40 + Math.random() * Math.max(10, W - 80),
      y: typeof y === "number" ? y : -30,
      baseX: 0,
      vy: cfg.vy * fast * (0.9 + Math.random() * 0.25),
      hp: cfg.hp,
      maxHp: cfg.hp,
      r: cfg.r,
      score: cfg.score,
      age: 0,
      phase: Math.random() * Math.PI * 2,
      shootIn: 1400 + Math.random() * 1600,
      flashUntil: 0,
    };
    e.baseX = e.x;
    enemies.push(e);
    return e;
  }

  function spawnFormation() {
    const roll = Math.random();
    const cx = 70 + Math.random() * Math.max(10, W - 140);
    if (roll < 0.42 && state.level <= 2) {
      // Barisan lurus (Level 1–2)
      const n = 3 + Math.floor(Math.random() * 3);
      for (let i = 0; i < n; i += 1) {
        spawnEnemy(pickType(), Math.max(30, Math.min(W - 30, cx + (i - (n - 1) / 2) * 56)), -30 - i * 4);
      }
    } else if (roll < 0.72 && state.level >= 3) {
      // Formasi V menyerang berkelompok (Level 3+)
      const kind = pickType();
      spawnEnemy(kind, cx, -30);
      spawnEnemy(kind, cx - 52, -78);
      spawnEnemy(kind, cx + 52, -78);
      if (state.level >= 4) {
        spawnEnemy(kind, cx - 104, -126);
        spawnEnemy(kind, cx + 104, -126);
      }
    } else {
      spawnEnemy(pickType());
      if (Math.random() < 0.35) spawnEnemy(pickType());
    }
  }

  function spawnAsteroid() {
    const r = 18 + Math.random() * 17;
    const verts = [];
    const sides = 8 + Math.floor(Math.random() * 4);
    for (let i = 0; i < sides; i += 1) {
      verts.push(0.72 + Math.random() * 0.45);
    }
    asteroids.push({
      x: 30 + Math.random() * Math.max(10, W - 60),
      y: -r - 6,
      r,
      vy: 135 + Math.random() * 90,
      rot: Math.random() * Math.PI * 2,
      vr: (Math.random() - 0.5) * 1.6,
      verts,
    });
  }

  function spawnBoss(level) {
    const cfg = LEVELS[level] || {};
    const model = BOSS_MODELS[level] || BOSS_MODELS[10];
    const hp = cfg.bossHp || 80;
    boss = {
      kind: "boss",
      bossLevel: level,
      img: model.img,
      x: W / 2,
      y: level === 5 ? 112 : 130,
      hp,
      maxHp: hp,
      r: 78,
      w: model.w,
      h: Math.round(model.w * model.ratio),
      age: 0,
      spreadIn: 1600,
      droneIn: 5000,
      flashUntil: 0,
    };
  }

  function pickPowerType() {
    if (state.weapon < 3 && Math.random() < 0.45) return "weapon";
    const r = Math.random();
    if (r < 0.3) return "shield";
    if (r < 0.58) return "rapid";
    if (r < 0.78) return "health";
    return state.weapon < 3 ? "weapon" : "rapid";
  }

  function maybeDropPowerup(x, y, chance) {
    if (Math.random() >= chance) return;
    powerups.push({ x, y, type: pickPowerType(), age: 0, r: 15 });
  }

  function explode(x, y, color, count, speedMax, big) {
    for (let i = 0; i < count; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const sp = (0.25 + Math.random() * 0.75) * speedMax;
      particles.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 30,
        life: 0,
        ttl: 0.45 + Math.random() * (big ? 0.9 : 0.5),
        size: 1.5 + Math.random() * (big ? 3.4 : 2.2),
        color,
      });
    }
  }

  /* ---------------- Tembakan ---------------- */
  function firePlayerBullets(now) {
    const rate = state.rapidUntil > now ? 110 : 170;
    if (now - state.lastShotAt < rate) return;
    state.lastShotAt = now;
    state.muzzleUntil = now + 50;
    const speed = 660;
    const offsets = state.weapon === 1 ? [[0, 0]] : state.weapon === 2 ? [[-13, 0], [13, 0]] : [[0, -0.14], [0, 0], [0, 0.14]];
    offsets.forEach(([ox, ang]) => {
      pBullets.push({
        x: player.x + ox,
        y: player.y - 30,
        vx: Math.sin(ang) * speed,
        vy: -Math.cos(ang) * speed,
        r: 5,
      });
    });
    sfx.shoot();
  }

  function enemyBullet(x, y, ang, speed, bossBullet) {
    eBullets.push({
      x,
      y,
      vx: Math.cos(ang) * speed,
      vy: Math.sin(ang) * speed,
      r: bossBullet ? 6 : 5,
      boss: Boolean(bossBullet),
    });
  }

  function enemyShoot(e, now) {
    const ang = Math.atan2(player.y - e.y, player.x - e.x);
    if (e.kind === "tank") {
      enemyBullet(e.x, e.y + e.r * 0.7, ang, 250, false);
      e.shootIn = Math.max(1900, 2800 - (state.level - 3) * 150) + Math.random() * 700;
    } else if (e.kind === "scout") {
      enemyBullet(e.x, e.y + e.r * 0.7, ang, 265, false);
      e.shootIn = (state.level >= 4 ? Math.max(1500, 2600 - (state.level - 4) * 180) : 3000) + Math.random() * 800;
    } else {
      enemyBullet(e.x, e.y + e.r * 0.7, ang, 285, false);
      e.shootIn = (state.level >= 4 ? Math.max(1300, 2000 - (state.level - 4) * 140) : 2400) + Math.random() * 700;
    }
    sfx.enemyShoot();
  }

  function bossShoot(now) {
    if (!boss) return;
    const phase = boss.hp > boss.maxHp * 0.66 ? 0 : boss.hp > boss.maxHp * 0.33 ? 1 : 2;
    const base = Math.atan2(player.y - boss.y, player.x - boss.x);
    const count = boss.bossLevel === 5 ? 3 : phase === 2 ? 7 : 5;
    for (let i = 0; i < count; i += 1) {
      const spread = (i / (count - 1) - 0.5) * (count === 3 ? 0.6 : 0.85);
      enemyBullet(boss.x, boss.y + boss.h * 0.38, base + spread, 275, true);
    }
    if (phase === 2 && boss.bossLevel === 10) {
      enemyBullet(boss.x - boss.w * 0.24, boss.y + boss.h * 0.3, base + 0.3, 300, true);
      enemyBullet(boss.x + boss.w * 0.24, boss.y + boss.h * 0.3, base - 0.3, 300, true);
    }
    boss.spreadIn = phase === 0 ? 1800 : phase === 1 ? 1500 : 1150;
    sfx.enemyShoot();
  }

  /* ---------------- Kerosakan & kematian ---------------- */
  function killEnemy(index) {
    const e = enemies[index];
    explode(e.x, e.y, e.kind === "tank" ? "#fb923c" : e.kind === "interceptor" ? "#4ade80" : "#f472b6", e.kind === "tank" ? 26 : 16, 260, false);
    state.score += e.score;
    state.kills += 1;
    maybeDropPowerup(e.x, e.y, ENEMY_CFG[e.kind].dropChance);
    sfx.boom(false);
    enemies.splice(index, 1);
    checkLevelComplete();
  }

  function checkLevelComplete() {
    const cfg = LEVELS[state.level];
    if (state.mode !== "playing" || !cfg || !cfg.target) return;
    if (state.kills >= cfg.target) completeLevel();
  }

  function completeLevel() {
    enemies.forEach((e) => explode(e.x, e.y, "#f472b6", 10, 220, false));
    enemies = [];
    asteroids = [];
    eBullets = [];
    sfx.clear();
    if (state.level === 4 || state.level === 9) {
      const warnText = state.level === 4 ? "WARNING: MINI-BOSS APPROACHING!" : "WARNING: BOSS APPROACHING!";
      const next = state.level + 1;
      setTransition(`LEVEL ${state.level} COMPLETED!`, 2100, false, () => {
        sfx.warn();
        setTransition(warnText, 2800, true, () => beginLevel(next));
      });
    } else {
      setTransition(`LEVEL ${state.level} COMPLETED!`, 2300, false, () => beginLevel(state.level + 1));
    }
  }

  function hurtPlayer(now) {
    if (now < state.invulnUntil) return;
    if (state.shieldUntil > now) {
      explode(player.x, player.y - 18, "#67e8f9", 8, 180, false);
      state.invulnUntil = now + 250;
      return;
    }
    state.lives -= 1;
    state.weapon = Math.max(1, state.weapon - 1);
    state.shake = Math.max(state.shake, 9);
    explode(player.x, player.y, "#38bdf8", 26, 300, false);
    sfx.hurt();
    if (state.lives <= 0) {
      gameOver();
      return;
    }
    state.invulnUntil = now + 1600;
  }

  function collectPowerup(p, now) {
    state.score += 50;
    if (p.type === "weapon") {
      state.weapon = Math.min(3, state.weapon + 1);
    } else if (p.type === "shield") {
      state.shieldUntil = now + 8000;
    } else if (p.type === "rapid") {
      state.rapidUntil = now + 10000;
    } else if (p.type === "health") {
      if (state.lives < 3) state.lives += 1;
      else state.score += 250;
    }
    explode(p.x, p.y, "#fde68a", 12, 170, false);
    sfx.power();
  }

  /* ---------------- Aliran permainan ---------------- */
  function clearEntities() {
    enemies = [];
    asteroids = [];
    pBullets = [];
    eBullets = [];
    powerups = [];
    boss = null;
  }

  function beginLevel(level) {
    state.level = level;
    state.kills = 0;
    state.spawnIn = 500;
    state.asteroidIn = 2600;
    state.shieldUntil = 0;
    state.rapidUntil = 0;
    clearEntities();
    player.x = W / 2;
    player.y = H - 92;
    state.mode = "playing";
    if (LEVELS[level] && LEVELS[level].boss) spawnBoss(level);
    updateHud(performance.now());
  }

  function startGame() {
    ensureAudio();
    state.score = 0;
    state.lives = 3;
    state.weapon = 1;
    state.level = 1;
    state.invulnUntil = 0;
    if (overlayEl) overlayEl.hidden = true;
    beginLevel(1);
  }

  function showOverlay(eyebrow, title, text, btn) {
    if (overlayEyebrowEl) overlayEyebrowEl.textContent = eyebrow;
    if (overlayTitleEl) overlayTitleEl.textContent = title;
    if (overlayTextEl) overlayTextEl.textContent = text;
    if (startBtn) startBtn.textContent = btn;
    if (overlayEl) overlayEl.hidden = false;
  }

  function gameOver() {
    state.mode = "over";
    explode(player.x, player.y, "#38bdf8", 44, 360, true);
    state.shake = 16;
    sfx.boom(true);
    setBanner("", false);
    showOverlay("Kapal Anda Hancur", "GAME OVER", `Skor akhir anda: ${state.score} · Mencapai Level ${state.level}. Tekan MAIN LAGI untuk mencuba semula dari Level 1.`, "MAIN LAGI");
    updateHud(performance.now());
  }

  function victory() {
    state.mode = "won";
    setBanner("", false);
    sfx.clear();
    showOverlay("Misi Selesai!", "VICTORY!", `Tahniah! Boss Mothership berjaya dimusnahkan dengan skor akhir ${state.score}. Anda telah menamatkan kesemua 10 level Space Shooter!`, "MAIN LAGI");
    updateHud(performance.now());
  }

  /* ---------------- Kemas kini ---------------- */
  function updatePlayer(now, dt) {
    const prevX = player.x;
    let moved = false;
    const kx = (keys.has("ArrowRight") || keys.has("KeyD") ? 1 : 0) - (keys.has("ArrowLeft") || keys.has("KeyA") ? 1 : 0);
    const ky = (keys.has("ArrowDown") || keys.has("KeyS") ? 1 : 0) - (keys.has("ArrowUp") || keys.has("KeyW") ? 1 : 0);
    if (kx || ky) {
      const len = Math.hypot(kx, ky) || 1;
      const sp = 430;
      player.x += (kx / len) * sp * dt;
      player.y += (ky / len) * sp * dt;
      pointer.x = player.x;
      pointer.y = player.y + (pointer.touch ? 72 : 0);
      moved = true;
    } else if (pointer.has) {
      const tx = pointer.x;
      const ty = pointer.touch ? pointer.y - 72 : pointer.y;
      const ease = pointer.touch ? 0.5 : 0.42;
      player.x += (tx - player.x) * ease;
      player.y += (ty - player.y) * ease;
      moved = true;
    }
    player.x = Math.max(24, Math.min(W - 24, player.x));
    player.y = Math.max(30, Math.min(H - 26, player.y));
    const targetTilt = moved ? Math.max(-0.32, Math.min(0.32, (player.x - prevX) * 0.012)) : 0;
    player.tilt += (targetTilt - player.tilt) * 0.18;
  }

  function wantsFire(now) {
    return state.autoFire || keys.has("Space") || pointer.down || touchBtn.fire;
  }

  function updateGame(now, dt) {
    elapsed += dt;
    updatePlayer(now, dt);
    if (wantsFire(now)) firePlayerBullets(now);

    const cfg = LEVELS[state.level];

    // Spawn musuh biasa
    if (cfg && !cfg.boss) {
      state.spawnIn -= dt * 1000;
      if (state.spawnIn <= 0) {
        spawnFormation();
        state.spawnIn = cfg.spawnMs * (0.8 + Math.random() * 0.45);
      }
      if (cfg.asteroids) {
        state.asteroidIn -= dt * 1000;
        if (state.asteroidIn <= 0) {
          spawnAsteroid();
          state.asteroidIn = 3200 + Math.random() * 1800;
        }
      }
    }

    // Musuh
    for (let i = enemies.length - 1; i >= 0; i -= 1) {
      const e = enemies[i];
      e.age += dt;
      e.y += e.vy * dt;
      if (e.kind === "interceptor") {
        e.x += Math.sin(e.age * 3.4 + e.phase) * 230 * dt;
        e.x = Math.max(e.r, Math.min(W - e.r, e.x));
      } else if (e.kind === "scout") {
        const amp = state.level >= 4 ? 20 : 0;
        e.x = Math.max(e.r, Math.min(W - e.r, e.baseX + Math.sin(e.age * 2.1 + e.phase) * amp));
      } else if (e.kind === "tank") {
        e.x += Math.sin(e.age * 1.4 + e.phase) * 36 * dt;
        e.x = Math.max(e.r + 4, Math.min(W - e.r - 4, e.x));
      }
      const canShoot = e.kind !== "scout" || state.level >= 4;
      if (canShoot && state.mode === "playing") {
        e.shootIn -= dt * 1000;
        if (e.shootIn <= 0 && e.y > 10 && e.y < H - 140) enemyShoot(e, now);
      }
      if (e.y > H + 46) {
        enemies.splice(i, 1);
        continue;
      }
      // Pelanggaran dengan pemain
      if (Math.hypot(e.x - player.x, e.y - player.y) < e.r + player.r - 6) {
        explode(e.x, e.y, "#f472b6", 18, 260, false);
        enemies.splice(i, 1);
        hurtPlayer(now);
        if (state.mode !== "playing") return;
      }
    }

    // Asteroid
    for (let i = asteroids.length - 1; i >= 0; i -= 1) {
      const a = asteroids[i];
      a.y += a.vy * dt;
      a.rot += a.vr * dt;
      if (a.y > H + a.r + 20) {
        asteroids.splice(i, 1);
        continue;
      }
      if (Math.hypot(a.x - player.x, a.y - player.y) < a.r * 0.85 + player.r - 4) {
        explode(a.x, a.y, "#d6c7a8", 22, 280, false);
        asteroids.splice(i, 1);
        state.shake = Math.max(state.shake, 7);
        hurtPlayer(now);
        if (state.mode !== "playing") return;
      }
    }

    // Boss
    if (boss) {
      boss.age += dt;
      boss.x = Math.max(boss.w / 2 + 8, Math.min(W - boss.w / 2 - 8, W / 2 + Math.sin(boss.age * (boss.bossLevel === 5 ? 0.95 : 0.65)) * W * 0.3));
      boss.y = (boss.bossLevel === 5 ? 112 : 130) + Math.sin(boss.age * 1.35) * 14;
      const phase = boss.hp > boss.maxHp * 0.66 ? 0 : boss.hp > boss.maxHp * 0.33 ? 1 : 2;
      boss.spreadIn -= dt * 1000;
      if (boss.spreadIn <= 0 && state.mode === "playing") bossShoot(now);
      if (phase >= 1 && boss.bossLevel === 10) {
        boss.droneIn -= dt * 1000;
        const drones = enemies.filter((e) => e.kind === "drone").length;
        if (boss.droneIn <= 0 && drones < 3) {
          const d = spawnEnemy("drone", boss.x - 80, boss.y + 30);
          d.baseX = d.x;
          const d2 = spawnEnemy("drone", boss.x + 80, boss.y + 30);
          d2.baseX = d2.x;
          boss.droneIn = 6500;
        }
      }
      if (((boss.x - player.x) / (boss.w * 0.48)) ** 2 + ((boss.y - player.y) / (boss.h * 0.48)) ** 2 < 1) {
        hurtPlayer(now);
        if (state.mode !== "playing") return;
      }
    }

    // Peluru pemain
    for (let i = pBullets.length - 1; i >= 0; i -= 1) {
      const b = pBullets[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      let remove = b.y < -16 || b.x < -16 || b.x > W + 16;
      if (!remove) {
        // Boss
        if (boss && ((b.x - boss.x) / (boss.w * 0.47)) ** 2 + ((b.y - boss.y) / (boss.h * 0.47)) ** 2 < 1) {
          remove = true;
          boss.hp -= 1;
          boss.flashUntil = now + 130;
          explode(b.x, b.y, "#f0abfc", 4, 170, false);
          if (boss.hp <= 0) {
            explode(boss.x, boss.y, "#f0abfc", 52, 420, true);
            explode(boss.x, boss.y, "#fb923c", 34, 320, true);
            const bossLevel = boss.bossLevel;
            state.score += bossLevel === 10 ? 5000 : 2500;
            state.shake = 16;
            sfx.boom(true);
            boss = null;
            if (bossLevel === 10) {
              setTransition("BOSS DESTROYED!", 1700, false, victory);
            } else {
              setTransition("MINI-BOSS DESTROYED!", 1700, false, () => beginLevel(6));
            }
            return;
          }
        }
      }
      if (!remove) {
        for (let j = enemies.length - 1; j >= 0; j -= 1) {
          const e = enemies[j];
          const hitEnemy =
            e.kind === "scout"
              ? ((b.x - e.x) / 26) ** 2 + ((b.y - e.y) / 20) ** 2 < 1
              : e.kind === "interceptor"
                ? ((b.x - e.x) / 31) ** 2 + ((b.y - e.y) / 22) ** 2 < 1
                : e.kind === "tank"
                  ? ((b.x - e.x) / 44) ** 2 + ((b.y - e.y) / 46) ** 2 < 1
                  : Math.hypot(b.x - e.x, b.y - e.y) < e.r + b.r;
          if (hitEnemy) {
            remove = true;
            e.hp -= 1;
            e.flashUntil = now + 130;
            explode(b.x, b.y, "#fde68a", 4, 160, false);
            if (e.hp <= 0) killEnemy(j);
            break;
          }
        }
      }
      if (!remove) {
        // Asteroid tidak boleh dimusnahkan — peluru musnah kena batu
        for (const a of asteroids) {
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          if (dx * dx + dy * dy < (a.r * 0.9 + b.r) ** 2) {
            remove = true;
            explode(b.x, b.y, "#d6c7a8", 3, 130, false);
            break;
          }
        }
      }
      if (remove) pBullets.splice(i, 1);
    }

    // Peluru musuh
    for (let i = eBullets.length - 1; i >= 0; i -= 1) {
      const b = eBullets[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      let remove = b.y > H + 18 || b.y < -18 || b.x < -18 || b.x > W + 18;
      if (!remove && Math.hypot(b.x - player.x, b.y - player.y) < b.r + player.r - 3) {
        remove = true;
        hurtPlayer(now);
        if (state.mode !== "playing") return;
      }
      if (remove) eBullets.splice(i, 1);
    }

    // Power-up jatuh
    for (let i = powerups.length - 1; i >= 0; i -= 1) {
      const p = powerups[i];
      p.age += dt;
      p.y += 132 * dt;
      let remove = p.y > H + 30;
      if (!remove && Math.hypot(p.x - player.x, p.y - player.y) < 42) {
        collectPowerup(p, now);
        remove = true;
      }
      if (remove) powerups.splice(i, 1);
    }

    updateHud(now);
  }

  function updateParticles(dt) {
    for (let i = particles.length - 1; i >= 0; i -= 1) {
      const p = particles[i];
      p.life += dt;
      if (p.life >= p.ttl) {
        particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 260 * dt;
      p.vx *= 0.985;
    }
  }

  function updateStars(dt) {
    stars.forEach((s) => {
      s.y += s.speed * dt;
      if (s.y > H + 3) {
        s.y = -3;
        s.x = Math.random() * W;
      }
    });
  }

  /* ---------------- Lukisan ---------------- */
  function drawPlayer(now) {
    if (state.mode === "over") return;
    const blink = state.invulnUntil > now && Math.floor(now / 130) % 2 === 0;
    const pw = 66;
    const ph = pw * PLAYER_RATIO;
    ctx.save();
    ctx.globalAlpha = blink ? 0.35 : 1;
    ctx.translate(player.x, player.y);
    ctx.rotate(player.tilt);
    if (playerImg.complete && playerImg.naturalWidth > 0) {
      ctx.drawImage(playerImg, -pw / 2, -ph / 2, pw, ph);
    } else {
      // Fallback vektor sementara imej dimuatkan
      const grad = ctx.createLinearGradient(0, -24, 0, 22);
      grad.addColorStop(0, "#a5f3fc");
      grad.addColorStop(0.45, "#22d3ee");
      grad.addColorStop(1, "#2563eb");
      ctx.beginPath();
      ctx.moveTo(0, -24);
      ctx.lineTo(7, -6);
      ctx.lineTo(21, 12);
      ctx.lineTo(21, 18);
      ctx.lineTo(8, 13);
      ctx.lineTo(6, 20);
      ctx.lineTo(-6, 20);
      ctx.lineTo(-8, 13);
      ctx.lineTo(-21, 18);
      ctx.lineTo(-21, 12);
      ctx.lineTo(-7, -6);
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.strokeStyle = "rgba(207, 250, 254, 0.9)";
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(0, -6, 4.5, 9, 0, 0, Math.PI * 2);
      ctx.fillStyle = "#0ea5e9";
      ctx.fill();
    }
    // Muzzle flash pada muncung kapal
    if (state.muzzleUntil > now) {
      ctx.fillStyle = "rgba(253, 224, 171, 0.95)";
      const guns = state.weapon === 2 ? [-13, 13] : [0];
      guns.forEach((gx) => {
        ctx.beginPath();
        ctx.moveTo(gx - 4, -ph / 2 + 6);
        ctx.lineTo(gx, -ph / 2 - 8);
        ctx.lineTo(gx + 4, -ph / 2 + 6);
        ctx.closePath();
        ctx.fill();
      });
    }
    ctx.restore();
    ctx.globalAlpha = 1;
    // Perisai
    if (state.shieldUntil > now) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(player.x, player.y, 34 + Math.sin(now / 160) * 2, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(103, 232, 249, 0.85)";
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(player.x, player.y, 34 + Math.sin(now / 160) * 2, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(103, 232, 249, 0.18)";
      ctx.lineWidth = 7;
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawEnemy(e, now) {
    ctx.save();
    ctx.translate(e.x, e.y);
    const flash = e.flashUntil > now;
    if (e.kind === "scout") {
      if (scoutImg.complete && scoutImg.naturalWidth > 0) {
        if (flash) {
          try {
            ctx.filter = "brightness(2.2) saturate(0.5)";
          } catch {
            // abaikan jika filter tidak disokong
          }
        }
        const sw = 54;
        const sh = sw * SCOUT_RATIO;
        ctx.drawImage(scoutImg, -sw / 2, -sh / 2, sw, sh);
      } else {
        ctx.beginPath();
        ctx.moveTo(0, 17);
        ctx.lineTo(15, -4);
        ctx.lineTo(7, -13);
        ctx.lineTo(-7, -13);
        ctx.lineTo(-15, -4);
        ctx.closePath();
        ctx.fillStyle = flash ? "#ffffff" : "#c026d3";
        ctx.fill();
        ctx.strokeStyle = "#f0abfc";
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 1, 5, 0, Math.PI * 2);
        ctx.fillStyle = flash ? "#ffffff" : "#4ade80";
        ctx.fill();
      }
    } else if (e.kind === "interceptor") {
      if (interceptorImg.complete && interceptorImg.naturalWidth > 0) {
        if (flash) {
          try {
            ctx.filter = "brightness(2.2) saturate(0.5)";
          } catch {
            // abaikan jika filter tidak disokong
          }
        }
        const iw = 66;
        const ih = iw * INTERCEPTOR_RATIO;
        ctx.drawImage(interceptorImg, -iw / 2, -ih / 2, iw, ih);
      } else {
      ctx.beginPath();
      ctx.moveTo(0, 19);
      ctx.lineTo(9, 2);
      ctx.lineTo(18, -10);
      ctx.lineTo(7, -8);
      ctx.lineTo(5, -16);
      ctx.lineTo(-5, -16);
      ctx.lineTo(-7, -8);
      ctx.lineTo(-18, -10);
      ctx.lineTo(-9, 2);
      ctx.closePath();
      ctx.fillStyle = flash ? "#ffffff" : "#16a34a";
      ctx.fill();
      ctx.strokeStyle = "#86efac";
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, 5.5, 0, Math.PI * 2);
      ctx.fillStyle = flash ? "#ffffff" : "#bbf7d0";
      ctx.fill();
      }
    } else if (e.kind === "tank") {
      if (tankImg.complete && tankImg.naturalWidth > 0) {
        if (flash) {
          try {
            ctx.filter = "brightness(2.2) saturate(0.5)";
          } catch {
            // abaikan jika filter tidak disokong
          }
        }
        const tw = 94;
        const th = tw * TANK_RATIO;
        ctx.drawImage(tankImg, -tw / 2, -th / 2, tw, th);
      } else {
      const dmg = e.hp / e.maxHp;
      ctx.beginPath();
      for (let i = 0; i < 6; i += 1) {
        const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
        const px = Math.cos(a) * e.r;
        const py = Math.sin(a) * e.r * 0.82;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = flash ? "#ffffff" : dmg < 0.4 ? "#7f1d1d" : "#b45309";
      ctx.fill();
      ctx.strokeStyle = "#fdba74";
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, 9, 0, Math.PI * 2);
      ctx.fillStyle = flash ? "#ffffff" : "#f97316";
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = "#ffedd5";
      ctx.fill();
      }
    } else {
      // Drone kecil
      ctx.beginPath();
      ctx.moveTo(0, 12);
      ctx.lineTo(11, -7);
      ctx.lineTo(-11, -7);
      ctx.closePath();
      ctx.fillStyle = flash ? "#ffffff" : "#15803d";
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, 0, 3.4, 0, Math.PI * 2);
      ctx.fillStyle = "#4ade80";
      ctx.fill();
    }
    ctx.restore();
    // Bar HP mini untuk musuh >1 HP
    if (e.maxHp > 1 && e.hp < e.maxHp) {
      const bw = e.r * 1.7;
      ctx.fillStyle = "rgba(255,255,255,0.16)";
      ctx.fillRect(e.x - bw / 2, e.y - e.r - 12, bw, 4);
      ctx.fillStyle = "#f87171";
      ctx.fillRect(e.x - bw / 2, e.y - e.r - 12, bw * Math.max(0, e.hp / e.maxHp), 4);
    }
  }

  function drawAsteroid(a) {
    ctx.save();
    ctx.translate(a.x, a.y);
    ctx.rotate(a.rot);
    ctx.beginPath();
    a.verts.forEach((m, i) => {
      const ang = (i / a.verts.length) * Math.PI * 2;
      const px = Math.cos(ang) * a.r * m;
      const py = Math.sin(ang) * a.r * m;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.closePath();
    ctx.fillStyle = "#78716c";
    ctx.fill();
    ctx.strokeStyle = "#d6d3d1";
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.fillStyle = "rgba(0,0,0,0.28)";
    [[-0.3, -0.2, 0.22], [0.25, 0.3, 0.16], [0.05, -0.45, 0.13]].forEach(([fx, fy, fr]) => {
      ctx.beginPath();
      ctx.arc(fx * a.r, fy * a.r, a.r * fr, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.restore();
  }

  function drawBoss(now) {
    if (!boss) return;
    const flash = boss.flashUntil > now;
    ctx.save();
    ctx.translate(boss.x, boss.y);
    if (flash) {
      try {
        ctx.filter = "brightness(2.3) saturate(0.5)";
      } catch {
        // ctx.filter tidak disokong — abaikan
      }
    }
    if (boss.img && boss.img.complete && boss.img.naturalWidth > 0) {
      ctx.drawImage(boss.img, -boss.w / 2, -boss.h / 2, boss.w, boss.h);
    } else {
      ctx.beginPath();
      ctx.ellipse(0, 0, boss.w / 2, boss.h / 2, 0, 0, Math.PI * 2);
      ctx.fillStyle = "#581c87";
      ctx.fill();
      ctx.strokeStyle = "#c084fc";
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.restore();
    // Bar HP Boss besar
    const bw = Math.min(520, W * 0.72);
    const bx = W / 2 - bw / 2;
    const by = 16;
    ctx.fillStyle = "rgba(255,255,255,0.14)";
    ctx.fillRect(bx, by, bw, 13);
    ctx.fillStyle = "#ef4444";
    ctx.fillRect(bx, by, bw * Math.max(0, boss.hp / boss.maxHp), 13);
    ctx.strokeStyle = "rgba(255,255,255,0.55)";
    ctx.lineWidth = 1;
    ctx.strokeRect(bx, by, bw, 13);
    ctx.fillStyle = "#fecaca";
    ctx.font = "700 11px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("MOTHERSHIP", W / 2, by + 26);
  }

  function drawPowerup(p, now) {
    ctx.save();
    ctx.translate(p.x, p.y + Math.sin(now / 220 + p.x) * 3);
    ctx.rotate(Math.sin(p.age * 2.4) * 0.35);
    const colors = { weapon: "#38bdf8", shield: "#67e8f9", rapid: "#facc15", health: "#f87171" };
    const color = colors[p.type];
    ctx.beginPath();
    ctx.arc(0, 0, 15, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(2, 8, 18, 0.85)";
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.strokeStyle = color;
    if (p.type === "weapon") {
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-7, 4);
      ctx.lineTo(0, -4);
      ctx.lineTo(7, 4);
      ctx.moveTo(-7, 10);
      ctx.lineTo(0, 2);
      ctx.lineTo(7, 10);
      ctx.stroke();
    } else if (p.type === "shield") {
      ctx.beginPath();
      for (let i = 0; i < 6; i += 1) {
        const a = (i / 6) * Math.PI * 2 - Math.PI / 2;
        const px = Math.cos(a) * 9;
        const py = Math.sin(a) * 9;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 3, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.type === "rapid") {
      ctx.beginPath();
      ctx.moveTo(2, -11);
      ctx.lineTo(-6, 1);
      ctx.lineTo(-1, 1);
      ctx.lineTo(-2, 11);
      ctx.lineTo(6, -1);
      ctx.lineTo(1, -1);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.fillRect(-2.5, -9, 5, 18);
      ctx.fillRect(-9, -2.5, 18, 5);
    }
    ctx.restore();
  }

  function drawBullets() {
    pBullets.forEach((b) => {
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(Math.atan2(b.vy, b.vx) + Math.PI / 2);
      ctx.fillStyle = "#bae6fd";
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(-2.5, -9, 5, 18, 2.5);
      else ctx.rect(-2.5, -9, 5, 18);
      ctx.fill();
      ctx.fillStyle = "rgba(56,189,248,0.55)";
      ctx.fillRect(-1.2, -13, 2.4, 6);
      ctx.restore();
    });
    eBullets.forEach((b) => {
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      ctx.fillStyle = b.boss ? "#f0abfc" : "#4ade80";
      ctx.fill();
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r * 0.45, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(255,255,255,0.9)";
      ctx.fill();
    });
  }

  function drawRender(now) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = bgGradient || "#01030a";
    ctx.fillRect(0, 0, W, H);
    if (state.shake > 0.2) {
      ctx.translate((Math.random() - 0.5) * state.shake, (Math.random() - 0.5) * state.shake);
    }
    // Bintang parallax
    stars.forEach((s) => {
      const tw = 0.55 + Math.sin(elapsed * 2 + s.phase) * 0.35;
      ctx.globalAlpha = Math.max(0.12, tw);
      ctx.fillStyle = s.layer === 2 ? "#e0f2fe" : "#cbd5e1";
      ctx.fillRect(s.x, s.y, s.size, s.size * (s.layer === 2 ? 3.2 : 1.6));
    });
    ctx.globalAlpha = 1;

    powerups.forEach((p) => drawPowerup(p, now));
    asteroids.forEach(drawAsteroid);
    enemies.forEach((e) => drawEnemy(e, now));
    drawBoss(now);
    drawBullets();
    if (state.mode === "playing" || state.mode === "transition") drawPlayer(now);
    else if (state.mode === "menu") drawPlayer(now);

    // Zarah letupan
    particles.forEach((p) => {
      const a = 1 - p.life / p.ttl;
      ctx.globalAlpha = Math.max(0, a);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * a + 0.4, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.globalAlpha = 1;
  }

  /* ---------------- Gelung utama ---------------- */
  function frame(now) {
    requestAnimationFrame(frame);
    // Arena mungkin tersembunyi semasa skrip dimuatkan — kesan saiz sebenar sebaik dipaparkan.
    if (stage.clientWidth && (stage.clientWidth !== W || stage.clientHeight !== H)) resize();
    const dt = Math.min(0.05, Math.max(0, (now - lastNow) / 1000 || 0));
    lastNow = now;
    updateStars(dt);
    updateParticles(dt);
    state.shake *= 0.88;

    if (state.mode === "transition") {
      updatePlayer(now, dt);
      if (now >= state.transUntil) {
        const cb = state.transCb;
        state.transCb = null;
        setBanner("", false);
        if (cb) cb();
      }
    } else if (state.mode === "playing") {
      updateGame(now, dt);
    } else if (state.mode === "menu") {
      // Kapal duduk di tengah bawah sebagai tarikan skrin mula
      player.x = W / 2 + Math.sin(now / 900) * 12;
      player.y = H - 96 + Math.sin(now / 700) * 4;
    }
    drawRender(now);
    updateHud(now);
  }

  /* ---------------- Input ---------------- */
  function pointerPos(event) {
    const rect = canvas.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }

  canvas.addEventListener("pointermove", (event) => {
    const p = pointerPos(event);
    pointer.x = p.x;
    pointer.y = p.y;
    pointer.has = true;
    pointer.touch = event.pointerType === "touch" || event.pointerType === "pen";
  }, { passive: true });

  canvas.addEventListener("pointerdown", (event) => {
    ensureAudio();
    const p = pointerPos(event);
    pointer.x = p.x;
    pointer.y = p.y;
    pointer.has = true;
    pointer.touch = event.pointerType === "touch" || event.pointerType === "pen";
    pointer.down = true;
    try {
      canvas.setPointerCapture(event.pointerId);
    } catch {
      // abaikan untuk penunjuk sintetik
    }
  });

  const releasePointer = () => {
    pointer.down = false;
  };
  canvas.addEventListener("pointerup", releasePointer);
  canvas.addEventListener("pointercancel", releasePointer);
  canvas.addEventListener("pointerleave", () => {
    pointer.down = false;
    if (pointer.touch) pointer.has = false;
  });

  window.addEventListener("keydown", (event) => {
    const gameKeys = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "KeyW", "KeyA", "KeyS", "KeyD", "Space"];
    if (gameKeys.includes(event.code) && (state.mode === "playing" || state.mode === "transition")) {
      event.preventDefault();
    }
    if (state.mode === "playing" || state.mode === "transition") keys.add(event.code);
    if (event.code.startsWith("Arrow") || event.code === "Space") ensureAudio();
  });
  window.addEventListener("keyup", (event) => {
    keys.delete(event.code);
  });
  window.addEventListener("blur", () => {
    keys.clear();
    pointer.down = false;
    touchBtn.fire = false;
  });

  function bindHoldButton(btn, onChange) {
    if (!btn) return;
    const set = (v, event) => {
      if (event) event.preventDefault();
      ensureAudio();
      onChange(v);
    };
    btn.addEventListener("pointerdown", (event) => {
      event.stopPropagation();
      set(true, event);
      try {
        btn.setPointerCapture(event.pointerId);
      } catch {
        // abaikan
      }
    });
    btn.addEventListener("pointerup", (event) => set(false, event));
    btn.addEventListener("pointercancel", (event) => set(false, event));
    btn.addEventListener("pointerleave", (event) => set(false, event));
    btn.addEventListener("click", (event) => event.preventDefault());
    btn.addEventListener("contextmenu", (event) => event.preventDefault());
  }

  bindHoldButton(fireBtn, (v) => {
    touchBtn.fire = v;
  });

  if (autoBtn) {
    autoBtn.addEventListener("pointerdown", (event) => {
      event.preventDefault();
      event.stopPropagation();
      ensureAudio();
      state.autoFire = !state.autoFire;
      autoBtn.classList.toggle("active", state.autoFire);
      autoBtn.setAttribute("aria-pressed", String(state.autoFire));
    });
    autoBtn.addEventListener("click", (event) => event.preventDefault());
    autoBtn.addEventListener("contextmenu", (event) => event.preventDefault());
  }

  if (muteBtn) {
    muteBtn.addEventListener("click", () => {
      ensureAudio();
      muted = !muted;
      muteBtn.innerHTML = muted ? "&#128263; Bunyi OFF" : "&#128266; Bunyi ON";
      muteBtn.setAttribute("aria-pressed", String(muted));
    });
  }

  if (startBtn) {
    startBtn.addEventListener("click", () => {
      ensureAudio();
      startGame();
    });
  }

  window.addEventListener("resize", resize);
  if ("ResizeObserver" in window) {
    new ResizeObserver(() => resize()).observe(stage);
  }
  resize();
  player.x = W / 2;
  player.y = H - 96;
  updateHud(performance.now());
  requestAnimationFrame(frame);

  // Hook kecil untuk ujian automatik (senarai keadaan langsung)
  window.__spaceShooterDebug = {
    getState: () => Object.assign(state, { player, boss, enemies, pBullets, eBullets, powerups, asteroids }),
    startLevel: (n) => {
      startGame();
      beginLevel(n);
    },
  };
})();
