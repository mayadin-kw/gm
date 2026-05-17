const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d", { alpha: false });
const moveStick = document.getElementById("moveStick");
const moveKnob = document.getElementById("moveKnob");
const lookPad = document.getElementById("lookPad");

const map = [
  "111111111111",
  "100000000001",
  "101110011101",
  "100010000001",
  "101010111101",
  "100000100001",
  "101110101101",
  "100000000001",
  "101011101101",
  "100000000001",
  "100001000001",
  "111111111111",
];

const world = {
  width: map[0].length,
  height: map.length,
  cell: 1,
};

const player = {
  x: 1.8,
  y: 1.8,
  angle: 0.12,
  radius: 0.18,
};

const input = {
  forward: 0,
  strafe: 0,
  turn: 0,
  keys: new Set(),
  draggingLook: false,
  lookPointerId: null,
  lastLookX: 0,
  movePointerId: null,
  moveCenterX: 0,
  moveCenterY: 0,
  moveRadius: 1,
};

const settings = {
  fov: Math.PI / 3.05,
  depth: 14,
  moveSpeed: 2.65,
  turnSpeed: 2.35,
  touchLookSpeed: 0.006,
  mouseLookSpeed: 0.004,
};

let width = 0;
let height = 0;
let pixelRatio = 1;
let lastTime = performance.now();

function resize() {
  pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
  width = Math.max(1, Math.floor(window.innerWidth));
  height = Math.max(1, Math.floor(window.innerHeight));
  canvas.width = Math.floor(width * pixelRatio);
  canvas.height = Math.floor(height * pixelRatio);
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
  ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
}

function isWall(x, y) {
  const mx = Math.floor(x);
  const my = Math.floor(y);

  if (mx < 0 || my < 0 || mx >= world.width || my >= world.height) {
    return true;
  }

  return map[my][mx] === "1";
}

function tryMove(dx, dy) {
  const nextX = player.x + dx;
  const nextY = player.y + dy;
  const r = player.radius;

  if (
    !isWall(nextX + Math.sign(dx) * r, player.y - r) &&
    !isWall(nextX + Math.sign(dx) * r, player.y + r)
  ) {
    player.x = nextX;
  }

  if (
    !isWall(player.x - r, nextY + Math.sign(dy) * r) &&
    !isWall(player.x + r, nextY + Math.sign(dy) * r)
  ) {
    player.y = nextY;
  }
}

function castRay(angle) {
  const sin = Math.sin(angle);
  const cos = Math.cos(angle);
  let distance = 0;
  let hitVertical = false;
  let hitX = player.x;
  let hitY = player.y;

  while (distance < settings.depth) {
    distance += 0.025;
    hitX = player.x + cos * distance;
    hitY = player.y + sin * distance;

    if (isWall(hitX, hitY)) {
      const localX = hitX - Math.floor(hitX);
      const localY = hitY - Math.floor(hitY);
      hitVertical = localX < 0.055 || localX > 0.945;
      if (localY < 0.055 || localY > 0.945) {
        hitVertical = false;
      }
      break;
    }
  }

  return { distance, hitVertical, hitX, hitY };
}

function drawSkyAndFloor() {
  const horizon = height * 0.48;
  const sky = ctx.createLinearGradient(0, 0, 0, horizon);
  sky.addColorStop(0, "#6b9ecb");
  sky.addColorStop(0.58, "#b7c8d8");
  sky.addColorStop(1, "#dde1d6");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, horizon + 1);

  const floor = ctx.createLinearGradient(0, horizon, 0, height);
  floor.addColorStop(0, "#90836c");
  floor.addColorStop(0.5, "#5d574b");
  floor.addColorStop(1, "#32342f");
  ctx.fillStyle = floor;
  ctx.fillRect(0, horizon, width, height - horizon);

  ctx.fillStyle = "rgba(255,255,255,0.07)";
  for (let i = 0; i < 12; i += 1) {
    const y = horizon + (i / 12) ** 1.75 * (height - horizon);
    ctx.fillRect(0, y, width, 1);
  }
}

function shadeWall(distance, hitVertical, rayRatio) {
  const fog = Math.max(0, 1 - distance / settings.depth);
  const warmth = 0.56 + Math.sin(rayRatio * Math.PI * 2 + player.angle) * 0.06;
  const side = hitVertical ? 0.82 : 1;
  const r = Math.floor((96 + 72 * fog) * side * warmth);
  const g = Math.floor((106 + 82 * fog) * side);
  const b = Math.floor((116 + 94 * fog) * side);
  return `rgb(${r}, ${g}, ${b})`;
}

function drawWalls() {
  const rays = Math.ceil(width / 2);
  const stripWidth = width / rays + 1;
  const horizon = height * 0.48;

  for (let i = 0; i < rays; i += 1) {
    const rayRatio = i / rays;
    const rayAngle = player.angle - settings.fov / 2 + rayRatio * settings.fov;
    const ray = castRay(rayAngle);
    const correctedDistance = ray.distance * Math.cos(rayAngle - player.angle);
    const wallHeight = Math.min(height * 1.8, height / Math.max(correctedDistance, 0.08));
    const x = i * stripWidth;
    const y = horizon - wallHeight / 2;

    ctx.fillStyle = shadeWall(correctedDistance, ray.hitVertical, rayRatio);
    ctx.fillRect(x, y, stripWidth + 0.5, wallHeight);

    if (i % 3 === 0) {
      ctx.fillStyle = "rgba(255,255,255,0.045)";
      ctx.fillRect(x, y, 1, wallHeight);
    }
  }
}

function drawMapPulse() {
  const size = Math.min(width, height) * 0.17;
  const pad = Math.max(12, Math.min(width, height) * 0.025);
  const x = width - size - pad;
  const y = pad + Math.max(0, window.visualViewport?.offsetTop || 0);
  const cell = size / world.width;

  ctx.save();
  ctx.globalAlpha = 0.7;
  ctx.fillStyle = "rgba(10, 14, 20, 0.38)";
  ctx.fillRect(x, y, size, size);

  for (let row = 0; row < world.height; row += 1) {
    for (let col = 0; col < world.width; col += 1) {
      if (map[row][col] === "1") {
        ctx.fillStyle = "rgba(255, 255, 255, 0.24)";
        ctx.fillRect(x + col * cell, y + row * cell, cell - 1, cell - 1);
      }
    }
  }

  ctx.translate(x + player.x * cell, y + player.y * cell);
  ctx.rotate(player.angle);
  ctx.fillStyle = "#f1f4ff";
  ctx.beginPath();
  ctx.moveTo(cell * 0.75, 0);
  ctx.lineTo(-cell * 0.45, cell * 0.36);
  ctx.lineTo(-cell * 0.45, -cell * 0.36);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function update(dt) {
  const keyForward =
    (input.keys.has("KeyW") || input.keys.has("ArrowUp") ? 1 : 0) -
    (input.keys.has("KeyS") || input.keys.has("ArrowDown") ? 1 : 0);
  const keyStrafe =
    (input.keys.has("KeyD") ? 1 : 0) -
    (input.keys.has("KeyA") ? 1 : 0);
  const keyTurn =
    (input.keys.has("ArrowRight") ? 1 : 0) -
    (input.keys.has("ArrowLeft") ? 1 : 0);

  const forward = clamp(input.forward + keyForward, -1, 1);
  const strafe = clamp(input.strafe + keyStrafe, -1, 1);
  player.angle += (input.turn + keyTurn) * settings.turnSpeed * dt;

  const speed = settings.moveSpeed * dt;
  const cos = Math.cos(player.angle);
  const sin = Math.sin(player.angle);
  const dx = (cos * forward + Math.cos(player.angle + Math.PI / 2) * strafe) * speed;
  const dy = (sin * forward + Math.sin(player.angle + Math.PI / 2) * strafe) * speed;

  if (dx || dy) {
    tryMove(dx, dy);
  }
}

function render() {
  drawSkyAndFloor();
  drawWalls();
  drawMapPulse();
}

function loop(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  update(dt);
  render();
  requestAnimationFrame(loop);
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function updateJoystick(clientX, clientY) {
  const dx = clientX - input.moveCenterX;
  const dy = clientY - input.moveCenterY;
  const distance = Math.hypot(dx, dy);
  const limit = input.moveRadius;
  const scale = distance > limit ? limit / distance : 1;
  const knobX = dx * scale;
  const knobY = dy * scale;

  input.strafe = clamp(knobX / limit, -1, 1);
  input.forward = clamp(-knobY / limit, -1, 1);
  moveKnob.style.transform = `translate(calc(-50% + ${knobX}px), calc(-50% + ${knobY}px))`;
}

function resetJoystick() {
  input.forward = 0;
  input.strafe = 0;
  input.movePointerId = null;
  moveKnob.style.transform = "translate(-50%, -50%)";
}

moveStick.addEventListener("pointerdown", (event) => {
  event.preventDefault();
  moveStick.setPointerCapture(event.pointerId);
  const rect = moveStick.getBoundingClientRect();
  input.movePointerId = event.pointerId;
  input.moveCenterX = rect.left + rect.width / 2;
  input.moveCenterY = rect.top + rect.height / 2;
  input.moveRadius = rect.width * 0.34;
  updateJoystick(event.clientX, event.clientY);
});

moveStick.addEventListener("pointermove", (event) => {
  if (event.pointerId === input.movePointerId) {
    event.preventDefault();
    updateJoystick(event.clientX, event.clientY);
  }
});

for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
  moveStick.addEventListener(type, (event) => {
    if (event.pointerId === input.movePointerId || type === "lostpointercapture") {
      resetJoystick();
    }
  });
}

lookPad.addEventListener("pointerdown", (event) => {
  event.preventDefault();
  lookPad.setPointerCapture(event.pointerId);
  input.lookPointerId = event.pointerId;
  input.lastLookX = event.clientX;
});

lookPad.addEventListener("pointermove", (event) => {
  if (event.pointerId !== input.lookPointerId) {
    return;
  }

  event.preventDefault();
  const dx = event.clientX - input.lastLookX;
  input.lastLookX = event.clientX;
  player.angle += dx * settings.touchLookSpeed;
});

for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
  lookPad.addEventListener(type, (event) => {
    if (event.pointerId === input.lookPointerId || type === "lostpointercapture") {
      input.lookPointerId = null;
    }
  });
}

canvas.addEventListener("pointerdown", (event) => {
  if (event.pointerType !== "mouse") {
    return;
  }
  input.draggingLook = true;
  input.lastLookX = event.clientX;
  canvas.setPointerCapture(event.pointerId);
});

canvas.addEventListener("pointermove", (event) => {
  if (!input.draggingLook || event.pointerType !== "mouse") {
    return;
  }
  const dx = event.clientX - input.lastLookX;
  input.lastLookX = event.clientX;
  player.angle += dx * settings.mouseLookSpeed;
});

canvas.addEventListener("pointerup", () => {
  input.draggingLook = false;
});

window.addEventListener("keydown", (event) => {
  input.keys.add(event.code);
});

window.addEventListener("keyup", (event) => {
  input.keys.delete(event.code);
});

window.addEventListener("blur", () => {
  input.keys.clear();
  resetJoystick();
});

window.addEventListener("resize", resize);
window.addEventListener("orientationchange", () => setTimeout(resize, 120));
document.addEventListener("contextmenu", (event) => event.preventDefault());

resize();
requestAnimationFrame(loop);
