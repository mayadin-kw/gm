const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d", { alpha: false });
const moveStick = document.getElementById("moveStick");
const moveKnob = document.getElementById("moveKnob");
const lookPad = document.getElementById("lookPad");
const jumpButton = document.getElementById("jumpButton");

const map = [
  "11111111111111",
  "10000000000001",
  "10111101111001",
  "10000100001001",
  "10100111101001",
  "10100000001001",
  "10111011101001",
  "10000010000001",
  "10101110111101",
  "10100000100001",
  "10001110101101",
  "10000000000001",
  "11111111111111",
];

const world = {
  width: map[0].length,
  height: map.length,
  wallHeight: 1.55,
};

const player = {
  x: 1.8,
  y: 1.8,
  z: 0,
  vz: 0,
  angle: 0.05,
  pitch: 0,
  radius: 0.22,
  grounded: true,
};

const coins = [
  { x: 3.2, y: 1.55, taken: false },
  { x: 8.55, y: 1.65, taken: false },
  { x: 9.5, y: 3.55, taken: false },
  { x: 5.45, y: 5.5, taken: false },
  { x: 1.65, y: 7.55, taken: false },
  { x: 7.6, y: 9.55, taken: false },
  { x: 12.15, y: 11.2, taken: false },
];

const hurdles = [
  { x: 5.1, y: 1.65, radius: 0.36, angle: Math.PI / 2 },
  { x: 5.35, y: 5.55, radius: 0.36, angle: 0 },
  { x: 3.55, y: 7.55, radius: 0.36, angle: Math.PI / 2 },
  { x: 9.45, y: 9.55, radius: 0.36, angle: 0 },
];

const exitGate = {
  x: 12.15,
  y: 1.55,
};

const input = {
  forward: 0,
  strafe: 0,
  keys: new Set(),
  draggingLook: false,
  lookPointerId: null,
  lastLookX: 0,
  lastLookY: 0,
  movePointerId: null,
  moveCenterX: 0,
  moveCenterY: 0,
  moveRadius: 1,
};

const game = {
  won: false,
  winTime: 0,
  messageTime: 3,
};

const settings = {
  fov: Math.PI / 3,
  depth: 15,
  moveSpeed: 2.75,
  turnSpeed: 2.45,
  touchLookX: 0.0062,
  touchLookY: 0.0048,
  mouseLookX: 0.0042,
  mouseLookY: 0.0032,
  gravity: 6.2,
  jumpVelocity: 2.75,
  jumpClearance: 0.26,
  cameraDistance: 1.55,
  cameraHeight: 0.82,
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

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function roundedRectPath(context, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  context.beginPath();
  context.moveTo(x + radius, y);
  context.lineTo(x + w - radius, y);
  context.quadraticCurveTo(x + w, y, x + w, y + radius);
  context.lineTo(x + w, y + h - radius);
  context.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  context.lineTo(x + radius, y + h);
  context.quadraticCurveTo(x, y + h, x, y + h - radius);
  context.lineTo(x, y + radius);
  context.quadraticCurveTo(x, y, x + radius, y);
  context.closePath();
}

function isWall(x, y) {
  const mx = Math.floor(x);
  const my = Math.floor(y);

  if (mx < 0 || my < 0 || mx >= world.width || my >= world.height) {
    return true;
  }

  return map[my][mx] === "1";
}

function isBlockedByHurdle(x, y, z) {
  if (z > settings.jumpClearance) {
    return false;
  }

  return hurdles.some((hurdle) => {
    const distance = Math.hypot(x - hurdle.x, y - hurdle.y);
    return distance < hurdle.radius + player.radius;
  });
}

function canOccupy(x, y, z) {
  const r = player.radius;
  const touchesWall =
    isWall(x - r, y - r) ||
    isWall(x + r, y - r) ||
    isWall(x - r, y + r) ||
    isWall(x + r, y + r);

  return !touchesWall && !isBlockedByHurdle(x, y, z);
}

function tryMove(dx, dy) {
  const nextX = player.x + dx;
  const nextY = player.y + dy;

  if (canOccupy(nextX, player.y, player.z)) {
    player.x = nextX;
  }

  if (canOccupy(player.x, nextY, player.z)) {
    player.y = nextY;
  }
}

function jump() {
  if (!player.grounded || game.won) {
    return;
  }

  player.vz = settings.jumpVelocity;
  player.grounded = false;
}

function getCollectedCount() {
  return coins.filter((coin) => coin.taken).length;
}

function getCamera() {
  const backX = Math.cos(player.angle);
  const backY = Math.sin(player.angle);
  let distance = settings.cameraDistance;

  for (let d = 0.35; d <= settings.cameraDistance; d += 0.05) {
    if (isWall(player.x - backX * d, player.y - backY * d)) {
      distance = Math.max(0.35, d - 0.08);
      break;
    }
  }

  return {
    x: player.x - backX * distance,
    y: player.y - backY * distance,
    z: settings.cameraHeight + player.z * 0.35,
    angle: player.angle,
    pitch: player.pitch,
    distance,
  };
}

function projectionScale() {
  return width / (2 * Math.tan(settings.fov / 2));
}

function getHorizon(camera) {
  return height * (0.48 + camera.pitch * 0.2);
}

function castRay(camera, angle) {
  const sin = Math.sin(angle);
  const cos = Math.cos(angle);
  let distance = 0;
  let hitX = camera.x;
  let hitY = camera.y;
  let hitVertical = false;

  while (distance < settings.depth) {
    distance += 0.025;
    hitX = camera.x + cos * distance;
    hitY = camera.y + sin * distance;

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

function projectPoint(camera, x, y, z) {
  const forwardX = Math.cos(camera.angle);
  const forwardY = Math.sin(camera.angle);
  const rightX = Math.cos(camera.angle + Math.PI / 2);
  const rightY = Math.sin(camera.angle + Math.PI / 2);
  const dx = x - camera.x;
  const dy = y - camera.y;
  const depth = dx * forwardX + dy * forwardY;
  const side = dx * rightX + dy * rightY;

  if (depth <= 0.08) {
    return null;
  }

  const scale = projectionScale();
  const horizon = getHorizon(camera);

  return {
    x: width / 2 + (side / depth) * scale,
    y: horizon + ((camera.z - z) / depth) * scale,
    depth,
    side,
    scale,
  };
}

function hasLineOfSight(camera, x, y, depth) {
  const angle = Math.atan2(y - camera.y, x - camera.x);
  const hit = castRay(camera, angle);
  return hit.distance > depth - 0.18;
}

function shadeWall(distance, hitVertical, rayRatio) {
  const fog = Math.max(0, 1 - distance / settings.depth);
  const side = hitVertical ? 0.78 : 1;
  const warmth = 0.9 + Math.sin(rayRatio * 18) * 0.035;
  const r = Math.floor((105 + 105 * fog) * side * warmth);
  const g = Math.floor((58 + 62 * fog) * side);
  const b = Math.floor((42 + 45 * fog) * side);
  return `rgb(${r}, ${g}, ${b})`;
}

function drawSkyAndFloor(camera) {
  const horizon = getHorizon(camera);
  const sky = ctx.createLinearGradient(0, 0, 0, Math.max(1, horizon));
  sky.addColorStop(0, "#7eb4df");
  sky.addColorStop(0.62, "#c5d9e6");
  sky.addColorStop(1, "#eef0df");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, Math.max(0, horizon));

  const floor = ctx.createLinearGradient(0, horizon, 0, height);
  floor.addColorStop(0, "#8d8a72");
  floor.addColorStop(0.55, "#5d604c");
  floor.addColorStop(1, "#2d332e");
  ctx.fillStyle = floor;
  ctx.fillRect(0, horizon, width, height - horizon);

  ctx.strokeStyle = "rgba(255, 255, 255, 0.08)";
  ctx.lineWidth = 1;
  for (let i = 1; i < 15; i += 1) {
    const t = i / 15;
    const y = horizon + t ** 1.75 * (height - horizon);
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }

  ctx.strokeStyle = "rgba(0, 0, 0, 0.18)";
  const center = width / 2;
  for (let i = -7; i <= 7; i += 1) {
    const x = center + i * width * 0.11;
    ctx.beginPath();
    ctx.moveTo(center, horizon);
    ctx.lineTo(x, height);
    ctx.stroke();
  }
}

function drawBrickMortar(x, topY, stripWidth, wallHeight, distance, rayIndex) {
  const rowCount = Math.max(4, Math.floor(wallHeight / 34));
  const alpha = clamp(0.24 - distance * 0.015, 0.05, 0.22);
  ctx.fillStyle = `rgba(42, 24, 20, ${alpha})`;

  for (let row = 1; row < rowCount; row += 1) {
    const y = topY + (wallHeight / rowCount) * row;
    ctx.fillRect(x, y, stripWidth, 1);
  }

  if (rayIndex % 10 === 0) {
    const offset = Math.floor(rayIndex / 10) % 2 === 0 ? 0 : wallHeight / (rowCount * 2);
    for (let row = 0; row < rowCount; row += 2) {
      const y = topY + (wallHeight / rowCount) * row + offset;
      ctx.fillRect(x, y, 1, wallHeight / rowCount);
    }
  }
}

function drawWalls(camera) {
  const rays = Math.ceil(width / 2);
  const stripWidth = width / rays + 1;
  const scale = projectionScale();
  const horizon = getHorizon(camera);

  for (let i = 0; i < rays; i += 1) {
    const rayRatio = i / rays;
    const rayAngle = camera.angle - settings.fov / 2 + rayRatio * settings.fov;
    const ray = castRay(camera, rayAngle);
    const correctedDistance = Math.max(
      0.08,
      ray.distance * Math.cos(rayAngle - camera.angle),
    );
    const wallHeight = Math.min(height * 2.1, (scale * world.wallHeight) / correctedDistance);
    const groundY = horizon + (camera.z / correctedDistance) * scale;
    const topY = groundY - wallHeight;
    const x = i * stripWidth;

    ctx.fillStyle = shadeWall(correctedDistance, ray.hitVertical, rayRatio);
    ctx.fillRect(x, topY, stripWidth + 0.5, wallHeight);
    drawBrickMortar(x, topY, stripWidth + 0.5, wallHeight, correctedDistance, i);
  }
}

function drawHurdle(camera, hurdle, time) {
  const base = projectPoint(camera, hurdle.x, hurdle.y, 0);
  const top = projectPoint(camera, hurdle.x, hurdle.y, 0.44);

  if (!base || !top || !hasLineOfSight(camera, hurdle.x, hurdle.y, base.depth)) {
    return;
  }

  const w = clamp((base.scale * 0.62) / base.depth, 22, width * 0.34);
  const h = Math.max(12, base.y - top.y);
  const pulse = Math.sin(time * 4 + hurdle.x) * 0.06 + 1;

  ctx.save();
  ctx.translate(base.x, base.y);
  ctx.scale(pulse, pulse);
  ctx.fillStyle = "rgba(0, 0, 0, 0.28)";
  ctx.beginPath();
  ctx.ellipse(0, 4, w * 0.46, Math.max(4, h * 0.12), 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#a73b35";
  ctx.fillRect(-w / 2, -h, w, h);
  ctx.fillStyle = "#f4d06f";
  for (let i = -2; i <= 2; i += 1) {
    ctx.save();
    ctx.translate(i * w * 0.23, -h * 0.5);
    ctx.rotate(-0.7);
    ctx.fillRect(-w * 0.035, -h * 0.62, w * 0.07, h * 1.24);
    ctx.restore();
  }
  ctx.fillStyle = "rgba(255, 255, 255, 0.2)";
  ctx.fillRect(-w / 2, -h, w, 3);
  ctx.restore();
}

function drawCoin(camera, coin, index, time) {
  if (coin.taken) {
    return;
  }

  const bob = Math.sin(time * 3 + index) * 0.08;
  const point = projectPoint(camera, coin.x, coin.y, 0.68 + bob);

  if (!point || Math.abs(point.side / point.depth) > Math.tan(settings.fov / 2) + 0.28) {
    return;
  }

  if (!hasLineOfSight(camera, coin.x, coin.y, point.depth)) {
    return;
  }

  const size = clamp((point.scale * 0.14) / point.depth, 9, 42);
  const squash = Math.abs(Math.sin(time * 5 + index)) * 0.56 + 0.44;
  const gradient = ctx.createRadialGradient(
    point.x - size * 0.22,
    point.y - size * 0.26,
    size * 0.12,
    point.x,
    point.y,
    size,
  );
  gradient.addColorStop(0, "#fff7ad");
  gradient.addColorStop(0.45, "#ffd447");
  gradient.addColorStop(1, "#b96e18");

  ctx.save();
  ctx.translate(point.x, point.y);
  ctx.scale(squash, 1);
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.arc(0, 0, size, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "rgba(255, 255, 255, 0.78)";
  ctx.lineWidth = Math.max(1, size * 0.08);
  ctx.stroke();
  ctx.restore();
}

function drawExitGate(camera, time) {
  const active = getCollectedCount() === coins.length;
  const point = projectPoint(camera, exitGate.x, exitGate.y, 0.75);

  if (!point || !hasLineOfSight(camera, exitGate.x, exitGate.y, point.depth)) {
    return;
  }

  const size = clamp((point.scale * 0.48) / point.depth, 36, 120);
  ctx.save();
  ctx.translate(point.x, point.y);
  ctx.globalAlpha = active ? 0.95 : 0.38;
  ctx.strokeStyle = active ? "#66f0c0" : "#b6c0c8";
  ctx.lineWidth = Math.max(4, size * 0.08);
  ctx.beginPath();
  ctx.ellipse(0, 0, size * 0.42, size * 0.72, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = active ? "rgba(83, 226, 181, 0.22)" : "rgba(220, 230, 235, 0.08)";
  ctx.beginPath();
  ctx.ellipse(0, 0, size * 0.3, size * 0.58, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = active ? 0.72 : 0.22;
  ctx.rotate(time * 0.8);
  ctx.strokeStyle = active ? "#eafff6" : "#ffffff";
  for (let i = 0; i < 3; i += 1) {
    ctx.rotate((Math.PI * 2) / 3);
    ctx.beginPath();
    ctx.moveTo(0, -size * 0.5);
    ctx.lineTo(0, size * 0.5);
    ctx.stroke();
  }
  ctx.restore();
}

function drawWorldObjects(camera, time) {
  const drawables = [];

  hurdles.forEach((hurdle) => {
    const point = projectPoint(camera, hurdle.x, hurdle.y, 0.2);
    if (point) {
      drawables.push({ depth: point.depth, draw: () => drawHurdle(camera, hurdle, time) });
    }
  });

  coins.forEach((coin, index) => {
    const point = projectPoint(camera, coin.x, coin.y, 0.68);
    if (point) {
      drawables.push({ depth: point.depth, draw: () => drawCoin(camera, coin, index, time) });
    }
  });

  const exitPoint = projectPoint(camera, exitGate.x, exitGate.y, 0.75);
  if (exitPoint) {
    drawables.push({ depth: exitPoint.depth, draw: () => drawExitGate(camera, time) });
  }

  drawables.sort((a, b) => b.depth - a.depth);
  drawables.forEach((item) => item.draw());
}

function drawPlayer(camera) {
  const feet = projectPoint(camera, player.x, player.y, player.z);
  const head = projectPoint(camera, player.x, player.y, player.z + 1.05);

  if (!feet || !head) {
    return;
  }

  const bodyHeight = clamp(feet.y - head.y, 82, height * 0.38);
  const bodyWidth = bodyHeight * 0.34;
  const x = feet.x;
  const y = feet.y;
  const lean = input.strafe * bodyWidth * 0.18;

  ctx.save();
  ctx.fillStyle = "rgba(0, 0, 0, 0.34)";
  ctx.beginPath();
  ctx.ellipse(x, y + bodyHeight * 0.03, bodyWidth * 0.75, bodyHeight * 0.09, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = "#17202b";
  ctx.lineWidth = Math.max(7, bodyWidth * 0.17);
  ctx.beginPath();
  ctx.moveTo(x - bodyWidth * 0.16, y - bodyHeight * 0.08);
  ctx.lineTo(x - bodyWidth * 0.34, y - bodyHeight * 0.34);
  ctx.moveTo(x + bodyWidth * 0.16, y - bodyHeight * 0.08);
  ctx.lineTo(x + bodyWidth * 0.34, y - bodyHeight * 0.34);
  ctx.stroke();

  const torsoGradient = ctx.createLinearGradient(0, y - bodyHeight * 0.76, 0, y - bodyHeight * 0.16);
  torsoGradient.addColorStop(0, "#426a86");
  torsoGradient.addColorStop(1, "#1d3345");
  ctx.fillStyle = torsoGradient;
  roundedRectPath(
    ctx,
    x - bodyWidth * 0.45 + lean,
    y - bodyHeight * 0.76,
    bodyWidth * 0.9,
    bodyHeight * 0.52,
    Math.max(6, bodyWidth * 0.16),
  );
  ctx.fill();

  ctx.fillStyle = "#d7b18f";
  ctx.beginPath();
  ctx.arc(x + lean, y - bodyHeight * 0.88, bodyWidth * 0.28, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#263342";
  ctx.beginPath();
  ctx.ellipse(x + lean, y - bodyHeight * 0.96, bodyWidth * 0.33, bodyWidth * 0.17, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = "#223043";
  ctx.lineWidth = Math.max(5, bodyWidth * 0.12);
  ctx.beginPath();
  ctx.moveTo(x - bodyWidth * 0.52 + lean, y - bodyHeight * 0.65);
  ctx.lineTo(x - bodyWidth * 0.78 + lean, y - bodyHeight * 0.43);
  ctx.moveTo(x + bodyWidth * 0.52 + lean, y - bodyHeight * 0.65);
  ctx.lineTo(x + bodyWidth * 0.78 + lean, y - bodyHeight * 0.43);
  ctx.stroke();
  ctx.restore();
}

function drawMinimap() {
  const size = Math.min(width, height) * 0.18;
  const pad = Math.max(12, Math.min(width, height) * 0.025);
  const x = width - size - pad;
  const y = pad + Math.max(0, window.visualViewport?.offsetTop || 0);
  const cell = size / world.width;

  ctx.save();
  ctx.globalAlpha = 0.78;
  ctx.fillStyle = "rgba(10, 14, 18, 0.48)";
  ctx.fillRect(x, y, size, (world.height / world.width) * size);

  for (let row = 0; row < world.height; row += 1) {
    for (let col = 0; col < world.width; col += 1) {
      if (map[row][col] === "1") {
        ctx.fillStyle = "rgba(223, 174, 134, 0.55)";
        ctx.fillRect(x + col * cell, y + row * cell, cell - 1, cell - 1);
      }
    }
  }

  hurdles.forEach((hurdle) => {
    ctx.fillStyle = "rgba(231, 72, 65, 0.8)";
    ctx.fillRect(x + hurdle.x * cell - 2, y + hurdle.y * cell - 2, 4, 4);
  });

  coins.forEach((coin) => {
    if (!coin.taken) {
      ctx.fillStyle = "#ffd447";
      ctx.beginPath();
      ctx.arc(x + coin.x * cell, y + coin.y * cell, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  });

  ctx.translate(x + player.x * cell, y + player.y * cell);
  ctx.rotate(player.angle);
  ctx.fillStyle = "#f6f8ff";
  ctx.beginPath();
  ctx.moveTo(cell * 0.75, 0);
  ctx.lineTo(-cell * 0.45, cell * 0.36);
  ctx.lineTo(-cell * 0.45, -cell * 0.36);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawHud() {
  const collected = getCollectedCount();
  const safeTop = Math.max(14, window.visualViewport?.offsetTop || 0);
  const pad = Math.max(14, Math.min(width, height) * 0.03);

  ctx.save();
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.font = `700 ${Math.max(16, Math.min(width, height) * 0.042)}px system-ui, sans-serif`;
  ctx.fillStyle = "rgba(8, 12, 18, 0.54)";
  ctx.fillRect(pad - 8, safeTop + pad - 7, 170, 58);
  ctx.fillStyle = "#f8fbff";
  ctx.fillText(`Points ${collected}/${coins.length}`, pad, safeTop + pad);
  ctx.font = `600 ${Math.max(12, Math.min(width, height) * 0.03)}px system-ui, sans-serif`;
  ctx.fillStyle = collected === coins.length ? "#8ff3cd" : "#f7d46f";
  ctx.fillText(collected === coins.length ? "Gate is open" : "Jump over red blocks", pad, safeTop + pad + 28);

  if (game.won) {
    ctx.fillStyle = "rgba(6, 10, 16, 0.62)";
    ctx.fillRect(0, 0, width, height);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#ffffff";
    ctx.font = `800 ${Math.max(34, Math.min(width, height) * 0.12)}px system-ui, sans-serif`;
    ctx.fillText("You Win", width / 2, height * 0.43);
    ctx.font = `700 ${Math.max(16, Math.min(width, height) * 0.042)}px system-ui, sans-serif`;
    ctx.fillStyle = "#9ff4d1";
    ctx.fillText("All points collected", width / 2, height * 0.5);
  }

  ctx.restore();
}

function collectCoinsAndCheckWin() {
  coins.forEach((coin) => {
    if (!coin.taken && Math.hypot(player.x - coin.x, player.y - coin.y) < 0.48) {
      coin.taken = true;
    }
  });

  if (
    !game.won &&
    getCollectedCount() === coins.length &&
    Math.hypot(player.x - exitGate.x, player.y - exitGate.y) < 0.58
  ) {
    game.won = true;
    game.winTime = performance.now();
  }
}

function update(dt) {
  if (game.won) {
    return;
  }

  const keyForward =
    (input.keys.has("KeyW") || input.keys.has("ArrowUp") ? 1 : 0) -
    (input.keys.has("KeyS") || input.keys.has("ArrowDown") ? 1 : 0);
  const keyStrafe =
    (input.keys.has("KeyD") ? 1 : 0) -
    (input.keys.has("KeyA") ? 1 : 0);
  const keyTurn =
    (input.keys.has("ArrowRight") ? 1 : 0) -
    (input.keys.has("ArrowLeft") ? 1 : 0);

  player.angle += keyTurn * settings.turnSpeed * dt;

  const forward = clamp(input.forward + keyForward, -1, 1);
  const strafe = clamp(input.strafe + keyStrafe, -1, 1);
  const speed = settings.moveSpeed * dt;
  const cos = Math.cos(player.angle);
  const sin = Math.sin(player.angle);
  const rightX = Math.cos(player.angle + Math.PI / 2);
  const rightY = Math.sin(player.angle + Math.PI / 2);
  const dx = (cos * forward + rightX * strafe) * speed;
  const dy = (sin * forward + rightY * strafe) * speed;

  if (dx || dy) {
    tryMove(dx, dy);
  }

  player.vz -= settings.gravity * dt;
  player.z += player.vz * dt;
  if (player.z <= 0) {
    player.z = 0;
    player.vz = 0;
    player.grounded = true;
  } else {
    player.grounded = false;
  }

  collectCoinsAndCheckWin();
}

function render(time) {
  const camera = getCamera();
  drawSkyAndFloor(camera);
  drawWalls(camera);
  drawWorldObjects(camera, time);
  drawPlayer(camera);
  drawMinimap();
  drawHud();
}

function loop(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  update(dt);
  render(now / 1000);
  requestAnimationFrame(loop);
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
  input.lastLookY = event.clientY;
});

lookPad.addEventListener("pointermove", (event) => {
  if (event.pointerId !== input.lookPointerId) {
    return;
  }

  event.preventDefault();
  const dx = event.clientX - input.lastLookX;
  const dy = event.clientY - input.lastLookY;
  input.lastLookX = event.clientX;
  input.lastLookY = event.clientY;
  player.angle += dx * settings.touchLookX;
  player.pitch = clamp(player.pitch - dy * settings.touchLookY, -0.72, 0.72);
});

for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
  lookPad.addEventListener(type, (event) => {
    if (event.pointerId === input.lookPointerId || type === "lostpointercapture") {
      input.lookPointerId = null;
    }
  });
}

jumpButton.addEventListener("pointerdown", (event) => {
  event.preventDefault();
  jump();
});

canvas.addEventListener("pointerdown", (event) => {
  if (event.pointerType !== "mouse") {
    return;
  }
  input.draggingLook = true;
  input.lastLookX = event.clientX;
  input.lastLookY = event.clientY;
  canvas.setPointerCapture(event.pointerId);
});

canvas.addEventListener("pointermove", (event) => {
  if (!input.draggingLook || event.pointerType !== "mouse") {
    return;
  }
  const dx = event.clientX - input.lastLookX;
  const dy = event.clientY - input.lastLookY;
  input.lastLookX = event.clientX;
  input.lastLookY = event.clientY;
  player.angle += dx * settings.mouseLookX;
  player.pitch = clamp(player.pitch - dy * settings.mouseLookY, -0.72, 0.72);
});

canvas.addEventListener("pointerup", () => {
  input.draggingLook = false;
});

window.addEventListener("keydown", (event) => {
  input.keys.add(event.code);
  if (event.code === "Space") {
    event.preventDefault();
    jump();
  }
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
