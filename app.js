const canvas = document.getElementById("board");
const ctx = canvas.getContext("2d");
const bgm = document.getElementById("bgm");
const tapHint = document.getElementById("tapHint");
const audioStatus = document.getElementById("audioStatus");
const voiceStatus = document.getElementById("voiceStatus");

const COLS = 10;
const ROWS = 20;
const DROP_TOTAL_MS = 60 * 60 * 1000;
const LOCK_DELAY_MS = 900;
const MAX_CELL = 24;

const palette = ["#d8c29d", "#c8d8b1", "#d5b9a8", "#b8d4df", "#d8cf8f", "#c7b3a2"];
const SHAPES = [
  [[1, 1, 1, 1]],
  [[1, 1], [1, 1]],
  [[0, 1, 0], [1, 1, 1]],
  [[1, 0, 0], [1, 1, 1]],
  [[0, 0, 1], [1, 1, 1]],
  [[1, 1, 0], [0, 1, 1]],
  [[0, 1, 1], [1, 1, 0]]
];

const board = Array.from({ length: ROWS }, () => Array(COLS).fill(null));

let currentPiece = null;
let landedAt = null;
let dropTimeout = null;
let currentDropIntervalMs = 0;
let lastStepTime = 0;
let cell = 24;
let dpr = window.devicePixelRatio || 1;
let gameFinished = false;

function resizeCanvas() {
  const rect = canvas.getBoundingClientRect();
  dpr = window.devicePixelRatio || 1;
  const nextCell = Math.floor(Math.min(rect.width / COLS, rect.height / ROWS, MAX_CELL));
  if (!nextCell) return;
  cell = nextCell;
  canvas.width = Math.floor(cell * COLS * dpr);
  canvas.height = Math.floor(cell * ROWS * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  draw();
}

function randomPiece() {
  const shape = SHAPES[Math.floor(Math.random() * SHAPES.length)];
  return {
    shape,
    color: palette[Math.floor(Math.random() * palette.length)],
    x: Math.floor((COLS - shape[0].length) / 2),
    y: 0
  };
}

function rotateMatrix(shape) {
  const rows = shape.length;
  const cols = shape[0].length;
  const rotated = Array.from({ length: cols }, () => Array(rows).fill(0));
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) {
      rotated[x][rows - 1 - y] = shape[y][x];
    }
  }
  return rotated;
}

function canMove(piece, dx, dy, shape = piece.shape) {
  for (let y = 0; y < shape.length; y += 1) {
    for (let x = 0; x < shape[y].length; x += 1) {
      if (!shape[y][x]) continue;
      const nextX = piece.x + x + dx;
      const nextY = piece.y + y + dy;
      if (nextX < 0 || nextX >= COLS || nextY >= ROWS) return false;
      if (nextY >= 0 && board[nextY][nextX]) return false;
    }
  }
  return true;
}

function distanceToLanding(piece) {
  let distance = 0;
  while (canMove(piece, 0, distance + 1)) distance += 1;
  return distance;
}

function refreshDropCadence() {
  if (!currentPiece) return;
  const remainingRows = Math.max(1, distanceToLanding(currentPiece));
  currentDropIntervalMs = Math.round(DROP_TOTAL_MS / remainingRows);
  lastStepTime = Date.now();
}

function queueNextDrop() {
  if (dropTimeout) clearTimeout(dropTimeout);
  dropTimeout = setTimeout(stepDown, currentDropIntervalMs);
}

function spawn() {
  if (gameFinished) return;
  currentPiece = randomPiece();
  landedAt = null;

  if (!canMove(currentPiece, 0, 0)) {
    gameFinished = true;
    currentPiece = null;
    if (dropTimeout) clearTimeout(dropTimeout);
    return;
  }

  refreshDropCadence();
  queueNextDrop();
}

function move(dx) {
  if (!currentPiece || gameFinished) return;
  if (canMove(currentPiece, dx, 0)) {
    currentPiece.x += dx;
    landedAt = null;
    refreshDropCadence();
    queueNextDrop();
  }
}

function rotatePiece() {
  if (!currentPiece || gameFinished) return;
  const nextShape = rotateMatrix(currentPiece.shape);
  if (canMove(currentPiece, 0, 0, nextShape)) {
    currentPiece.shape = nextShape;
    landedAt = null;
    refreshDropCadence();
    queueNextDrop();
  }
}

function lockPiece(piece) {
  for (let y = 0; y < piece.shape.length; y += 1) {
    for (let x = 0; x < piece.shape[y].length; x += 1) {
      if (!piece.shape[y][x]) continue;
      const boardY = piece.y + y;
      const boardX = piece.x + x;
      if (boardY >= 0) board[boardY][boardX] = piece.color;
    }
  }
}

function stepDown() {
  if (!currentPiece || gameFinished) return;
  if (canMove(currentPiece, 0, 1)) {
    currentPiece.y += 1;
    landedAt = null;
    lastStepTime = Date.now();
    queueNextDrop();
    return;
  }

  if (!landedAt) {
    landedAt = Date.now();
    if (dropTimeout) clearTimeout(dropTimeout);
    dropTimeout = setTimeout(stepDown, LOCK_DELAY_MS);
    return;
  }

  const elapsed = Date.now() - landedAt;
  if (elapsed < LOCK_DELAY_MS) {
    if (dropTimeout) clearTimeout(dropTimeout);
    dropTimeout = setTimeout(stepDown, LOCK_DELAY_MS - elapsed);
    return;
  }

  lockPiece(currentPiece);
  spawn();
}

function drawCell(x, y, color) {
  const px = x * cell + 1;
  const py = y * cell + 1;
  const size = cell - 2;
  const radius = Math.max(2, Math.floor(cell * 0.22));

  roundRectPath(px, py, size, size, radius);
  ctx.fillStyle = color;
  ctx.fill();

  ctx.strokeStyle = "rgba(88, 70, 52, 0.26)";
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.save();
  roundRectPath(px, py, size, size, radius);
  ctx.clip();

  const gloss = ctx.createLinearGradient(px, py, px, py + size * 0.7);
  gloss.addColorStop(0, "rgba(255, 255, 255, 0.25)");
  gloss.addColorStop(1, "rgba(255, 255, 255, 0)");
  ctx.fillStyle = gloss;
  ctx.fillRect(px, py, size, size);

  ctx.fillStyle = "rgba(255, 255, 255, 0.25)";
  ctx.beginPath();
  ctx.ellipse(px + size * 0.32, py + size * 0.28, size * 0.16, size * 0.11, -0.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function roundRectPath(x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawGrid() {
  ctx.strokeStyle = "rgba(122, 106, 88, 0.2)";
  ctx.lineWidth = 1;
  for (let x = 0; x <= COLS; x += 1) {
    ctx.beginPath();
    ctx.moveTo(x * cell + 0.5, 0);
    ctx.lineTo(x * cell + 0.5, ROWS * cell);
    ctx.stroke();
  }
  for (let y = 0; y <= ROWS; y += 1) {
    ctx.beginPath();
    ctx.moveTo(0, y * cell + 0.5);
    ctx.lineTo(COLS * cell, y * cell + 0.5);
    ctx.stroke();
  }
}

function draw() {
  ctx.clearRect(0, 0, COLS * cell, ROWS * cell);
  drawGrid();

  for (let y = 0; y < ROWS; y += 1) {
    for (let x = 0; x < COLS; x += 1) {
      if (board[y][x]) drawCell(x, y, board[y][x]);
    }
  }

  if (!currentPiece) return;
  const progressBase = currentDropIntervalMs || 1;
  const canStepFurther = canMove(currentPiece, 0, 1);
  const progress = canStepFurther
    ? Math.min(1, Math.max(0, (Date.now() - lastStepTime) / progressBase))
    : 0;
  const floatY = currentPiece.y + progress;

  currentPiece.shape.forEach((row, y) => {
    row.forEach((value, x) => {
      if (value) drawCell(currentPiece.x + x, floatY + y, currentPiece.color);
    });
  });
}

function startRenderLoop() {
  const loop = () => {
    draw();
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

function setupAudioAndVoice() {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  let recognition = null;
  let listening = false;
  let voiceSupported = false;

  bgm.volume = 0.42;
  bgm.addEventListener("playing", () => {
    audioStatus.textContent = "\u64ad\u653e\u4e2d";
  });
  bgm.addEventListener("waiting", () => {
    audioStatus.textContent = "\u7f13\u51b2\u4e2d";
  });
  bgm.addEventListener("stalled", () => {
    audioStatus.textContent = "\u7f51\u7edc\u6162";
  });
  bgm.addEventListener("error", () => {
    audioStatus.textContent = "\u97f3\u9891\u5f02\u5e38";
  });

  if (SpeechRecognition) {
    voiceSupported = true;
    recognition = new SpeechRecognition();
    recognition.continuous = true;
    recognition.interimResults = false;
    recognition.lang = "zh-CN";

    recognition.onstart = () => {
      voiceStatus.textContent = "\u76d1\u542c\u4e2d";
    };
    recognition.onerror = (event) => {
      if (event && event.error === "not-allowed") {
        voiceStatus.textContent = "\u9700\u6388\u6743";
        listening = false;
      } else if (event && event.error === "network") {
        voiceStatus.textContent = "\u7f51\u7edc\u5f02\u5e38";
      } else {
        voiceStatus.textContent = "\u5f02\u5e38";
      }
    };
    recognition.onend = () => {
      if (!listening) return;
      setTimeout(() => {
        try {
          recognition.start();
        } catch (error) {
          voiceStatus.textContent = "\u5f85\u91cd\u8bd5";
        }
      }, 600);
    };
    recognition.onresult = (event) => {
      const text = Array.from(event.results)
        .slice(event.resultIndex)
        .map((result) => result[0].transcript)
        .join("")
        .toLowerCase();

      if (text.includes("\u5de6") || text.includes("\u5411\u5de6") || text.includes("left")) move(-1);
      if (text.includes("\u53f3") || text.includes("\u5411\u53f3") || text.includes("right")) move(1);
      if (
        text.includes("\u8f6c") ||
        text.includes("\u65cb\u8f6c") ||
        text.includes("\u4e0a") ||
        text.includes("rotate")
      ) {
        rotatePiece();
      }
    };
  } else {
    voiceStatus.textContent = "\u4e0d\u652f\u6301";
  }

  function showHint() {
    tapHint.classList.add("show");
  }

  function hideHint() {
    tapHint.classList.remove("show");
  }

  function startAudio() {
    audioStatus.textContent = "\u542f\u52a8\u4e2d";
    return bgm.play();
  }

  function startVoice() {
    if (!voiceSupported || !recognition || listening) return;
    listening = true;
    try {
      recognition.start();
    } catch (error) {
      voiceStatus.textContent = "\u5f85\u91cd\u8bd5";
    }
  }

  function onUserGesture() {
    hideHint();
    startAudio()
      .then(() => {
        window.removeEventListener("pointerdown", onUserGesture);
      })
      .catch(() => {
        audioStatus.textContent = "\u9700\u70b9\u51fb";
        showHint();
      });
    startVoice();
  }

  startAudio()
    .then(() => {
      startVoice();
    })
    .catch(() => {
      audioStatus.textContent = "\u9700\u70b9\u51fb";
      showHint();
    });

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && bgm.paused) {
      bgm.play().catch(() => {
        audioStatus.textContent = "\u9700\u70b9\u51fb";
        showHint();
      });
    }
  });

  window.addEventListener("pointerdown", onUserGesture);
}

spawn();
startRenderLoop();
setupAudioAndVoice();
resizeCanvas();

window.addEventListener("resize", resizeCanvas);
