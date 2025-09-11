// Game state variables
let level = 1;
let trashCount = 3;
let recycled = 0;
let allTrash = [];

// DOM element references
const playfield = document.getElementById("playfield");
const bin = document.getElementById("bin");
const message = document.getElementById("message");
const levelEl = document.getElementById("level");
const recycledEl = document.getElementById("recycled");
const leftEl = document.getElementById("left");
const paw = document.getElementById("paw");
const catchSound = document.getElementById("catchSound");
const bgm = document.getElementById("bgm");
const container = document.getElementById("container");
const pauseBtn = document.getElementById("pauseBtn");
const soundBtn = document.getElementById("soundBtn");
const playHint = document.getElementById("playHint");

// Trash emojis
const trashTypes = ["🍌", "🍕", "💩", "🥑", "🤡"];

// More game state flags
let playing = false;
let gamePaused = false;
let soundOn = true;
let dragTarget = null; // The trash item currently being dragged
let offsetX = 0,
  offsetY = 0;
let mouseX = 0,
  mouseY = 0;
let speedBase = 0.2;
let lastChaos = performance.now();
let animationId = null;

// Utility functions
function rand(min, max) {
  return Math.random() * (max - min) + min;
}

function clamp(v, a, b) {
  return Math.min(b, Math.max(a, v));
}

// Update score, level, and trash left in UI
function updateHUD() {
  levelEl.textContent = level;
  recycledEl.textContent = recycled;
  leftEl.textContent = allTrash.length;
}

// Show a temporary message on screen
function showMessage(text) {
  message.textContent = text;
  message.style.opacity = 1;
  setTimeout(() => {
    message.style.opacity = 0.95;
  }, 0);
}

// Place a trash element randomly inside the playfield
function spawnAtRandomPosition(el, size) {
  const bounds = playfield.getBoundingClientRect();
  const padding = 20 + size;
  const x = rand(padding, bounds.width - padding);
  const y = rand(80 + padding, bounds.height - padding - 80);
  el.style.left = x + "px";
  el.style.top = y + "px";
}

// Create a number of trash items
function createTrash(num) {
  const maxSize = Math.max(28, 64 - level * 3); // Trash gets smaller each level

  for (let i = 0; i < num; i++) {
    const t = document.createElement("div");
    t.className = "trash";
    t.textContent = trashTypes[Math.floor(Math.random() * trashTypes.length)];
    const size = rand(maxSize * 0.7, maxSize);
    t.style.fontSize = size + "px";

    // Store movement and animation data in dataset
    t.dataset.size = size;
    t.dataset.vx = rand(-0.4, 0.4);
    t.dataset.vy = rand(-0.4, 0.4);
    t.dataset.phase = rand(0, Math.PI * 2);

    // Place randomly
    spawnAtRandomPosition(t, size);
    playfield.appendChild(t);
    allTrash.push(t);

    // Start dragging
    t.addEventListener("pointerdown", (e) => {
      if (gamePaused) return;
      t.setPointerCapture(e.pointerId);
      dragTarget = t;
      t.classList.add("caught");
      const rect = t.getBoundingClientRect();
      offsetX = e.clientX - rect.left;
      offsetY = e.clientY - rect.top;
    });

    // End dragging, then try to drop into bin
    t.addEventListener("pointerup", (e) => {
      if (gamePaused) return;
      t.releasePointerCapture(e.pointerId);

      // Wait one frame to let the trash position update before checking for collision
      requestAnimationFrame(() => {
        attemptDrop(t);
        dragTarget = null;
        t.classList.remove("caught");
      });
    });
  }

  updateHUD();
}

// Check if a trash item is inside the bin, and remove it if so
function attemptDrop(t) {
  const binRect = bin.getBoundingClientRect();
  const trashRect = t.getBoundingClientRect();

  const centerX = trashRect.left + trashRect.width / 2;
  const centerY = trashRect.top + trashRect.height / 2;

  const isInsideBin =
    centerX >= binRect.left &&
    centerX <= binRect.right &&
    centerY >= binRect.top &&
    centerY <= binRect.bottom;

  if (isInsideBin) {
    if (soundOn) {
      catchSound.currentTime = 0;
      catchSound.play().catch(() => {});
    }

    // Visual effect
    bin.classList.add("bump");
    setTimeout(() => bin.classList.remove("bump"), 200);

    // Remove trash visually and from DOM
    t.style.opacity = 0;
    setTimeout(() => {
      if (t.parentNode) t.parentNode.removeChild(t);
    }, 200);

    // Update state
    allTrash = allTrash.filter((item) => item !== t);
    recycled++;
    updateHUD();

    // If all trash is gone, level up
    if (allTrash.length === 0) {
      level++;
      trashCount++;
      speedBase += 0.05;
      showMessage("Well done! Next level...");
      setTimeout(() => {
        createTrash(trashCount);
        showMessage("Drag trash into the bin!");
      }, 1000);
    }
  }
}

// Main animation loop
function tick(now) {
  if (gamePaused) {
    animationId = requestAnimationFrame(tick);
    return;
  }

  const bounds = playfield.getBoundingClientRect();
  const mx = mouseX - bounds.left;
  const my = mouseY - bounds.top;

  for (const t of allTrash) {
    if (t === dragTarget) continue;

    const size = parseFloat(t.dataset.size || "40");
    let x = parseFloat(t.style.left || "0");
    let y = parseFloat(t.style.top || "0");

    // Trash center and distance from mouse
    const cx = x + size * 0.5;
    const cy = y + size * 0.5;
    const dx = cx - mx;
    const dy = cy - my;
    const dist = Math.hypot(dx, dy);

    // Escape from mouse when close
    const influence = dist < 140 ? (140 - dist) / 140 : 0;
    const speed = speedBase + level * 0.01;

    if (influence > 0) {
      x += (dx / (dist || 1)) * speed * 8 * influence;
      y += (dy / (dist || 1)) * speed * 8 * influence;
    }

    // Wiggle animation
    const ph = parseFloat(t.dataset.phase || "0");
    x += Math.sin(now * 0.003 + ph) * 0.4;
    y += Math.cos(now * 0.002 + ph) * 0.4;

    // Gentle drifting
    let vx = parseFloat(t.dataset.vx || "0");
    let vy = parseFloat(t.dataset.vy || "0");
    x += vx;
    y += vy;

    // Bounce off screen edges
    if (x < 4) {
      x = 4;
      vx = Math.abs(vx);
    }
    if (y < 80) {
      y = 80;
      vy = Math.abs(vy);
    }
    if (x > bounds.width - size - 4) {
      x = bounds.width - size - 4;
      vx = -Math.abs(vx);
    }
    if (y > bounds.height - size - 4) {
      y = bounds.height - size - 4;
      vy = -Math.abs(vy);
    }

    // Apply updates
    t.dataset.vx = vx;
    t.dataset.vy = vy;
    t.style.left = x + "px";
    t.style.top = y + "px";
  }

  // Occasionally show a paw and reshuffle trash
  if (now - lastChaos > 6000 + Math.random() * 4000) {
    lastChaos = now;
    const px = rand(40, bounds.width - 40);
    const py = rand(100, bounds.height - 40);
    paw.style.left = px + "px";
    paw.style.top = py + "px";
    paw.classList.add("show");
    setTimeout(() => paw.classList.remove("show"), 600);

    for (const t of allTrash) {
      const size = parseFloat(t.dataset.size || "40");
      spawnAtRandomPosition(t, size);
    }

    showMessage("🐾 A cat paw shuffled the trash!");
    setTimeout(() => showMessage("Drag trash into the bin!"), 1000);
  }

  animationId = requestAnimationFrame(tick);
}

// Track mouse position and move the dragged trash
container.addEventListener("pointermove", (e) => {
  if (gamePaused) return;
  mouseX = e.clientX;
  mouseY = e.clientY;

  if (dragTarget) {
    const bounds = playfield.getBoundingClientRect();
    let x = clamp(
      e.clientX - bounds.left - offsetX,
      0,
      bounds.width - dragTarget.offsetWidth
    );
    let y = clamp(
      e.clientY - bounds.top - offsetY,
      0,
      bounds.height - dragTarget.offsetHeight
    );
    dragTarget.style.left = x + "px";
    dragTarget.style.top = y + "px";
  }
});

// Pause and resume button logic
pauseBtn.addEventListener("click", () => {
  gamePaused = !gamePaused;
  pauseBtn.textContent = gamePaused ? "Resume Game" : "Pause Game";
  showMessage(gamePaused ? "Game Paused" : "Game Resumed");

  if (soundOn) {
    gamePaused ? bgm.pause() : bgm.play().catch(() => {});
  }

  if (!gamePaused) {
    lastChaos = performance.now() - 5000;
    animationId = requestAnimationFrame(tick);
  }
});

// Sound toggle button logic
soundBtn.addEventListener("click", () => {
  soundOn = !soundOn;
  soundBtn.textContent = soundOn ? "Sound: On" : "Sound: Off";

  if (soundOn && playing && !gamePaused) {
    bgm.play().catch(() => {});
  } else {
    bgm.pause();
  }
});

// Start the game on first interaction
function startGame() {
  if (playing) return;
  playing = true;
  playHint.style.display = "none";

  if (soundOn) {
    bgm.volume = 0.35;
    bgm.play().catch(() => {});
  }

  // Reset game state
  recycled = 0;
  level = 1;
  trashCount = 3;

  // Remove any old trash
  allTrash.forEach((t) => {
    if (t.parentNode) t.parentNode.removeChild(t);
  });
  allTrash = [];

  createTrash(trashCount);
  updateHUD();
  showMessage("Drag trash into the bin!");
  animationId = requestAnimationFrame(tick);
}

// Start game only once when player first clicks
container.addEventListener("pointerdown", startGame, { once: true });