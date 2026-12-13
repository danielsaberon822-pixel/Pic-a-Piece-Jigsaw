/* =====================================================================
   The code is grouped by game feature:

     1. Settings and colors
     2. Game state            (what the game remembers)
     3. Page elements
     4. Picture               (sample picture, upload)
     5. Piece shapes          (jigsaw tabs and notches)
     6. Collisions            (red tabs)
     7. Game rules            (start, place, return, shuffle, win)
     8. Score                 (timer, moves, progress)
     9. Pieces and tray
    10. Small board           (3x3 and 6x6, made of HTML)
    11. Big board             (10x10 and 20x20, drawn on a canvas)
    12. Effects               (landing, shine, confetti)
    13. Reference picture
    14. Buttons and start
   ===================================================================== */


/* =====================================================================
   1. SETTINGS AND COLORS
   ===================================================================== */
const PICTURE_SIZE = 1600;   // the picture is stored at 1600 x 1600 pixels
const BIG_FROM = 9;          // this many pieces per row (or more) uses the big canvas board
const REDUCE_MOTION = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const PURPLE = "rgb(124, 77, 255)";
const PINK = "rgb(255, 92, 138)";
const YELLOW = "rgb(255, 183, 3)";
const TEAL = "rgb(18, 181, 166)";
const NAVY = "rgb(43, 35, 80)";
const WHITE = "rgb(255, 255, 255)";
const SKY = "rgb(94, 200, 255)";
const PEACH = "rgb(255, 217, 160)";
const ROSE = "rgb(255, 179, 199)";
const SUN = "rgb(255, 225, 77)";

function red(alpha) { return "rgba(255, 40, 60, " + alpha + ")"; }


/* =====================================================================
   2. GAME STATE
   A piece "id" is the number of the square where it belongs
   (0 = top-left, then left to right, row by row).
   ===================================================================== */
let size = 6;               // pieces per row and per column
let isBig = false;          // true when the big canvas board is used

let slots = [];             // slots[position] = id of the piece there, or -1 if empty
let tray = [];              // ids of the pieces that are still in the tray
let selected = null;        // id of the selected piece (or null)

let moves = 0;
let seconds = 0;
let timer = null;
let finished = false;

let pieceElements = [];     // one HTML element per piece (used by the tray and the small board)
let tabsBelow = [];         // jigsaw cuts: 1 = tab sticks out, -1 = notch, 0 = flat border
let tabsRight = [];
let svgCache = [];

// one-time animation flags (cleared after each draw)
let movedId = -1;           // the piece that was just placed or returned
let animateTrayIn = false;  // pieces fly into the tray
let celebrating = false;    // pieces hop after winning


/* =====================================================================
   3. PAGE ELEMENTS
   ===================================================================== */
const $ = id => document.getElementById(id);

const gameEl = $("game");
const boardEl = $("board");        // small board
const trayEl = $("tray");
const canvas = $("view");         // big board
const ctx = canvas.getContext("2d");
const fxCanvas = $("fx");           // transparent canvas on top of the big board
const fctx = fxCanvas.getContext("2d");
const levelSelect = $("size");


/* =====================================================================
   4. PICTURE
   ===================================================================== */
let fullPicture = null;     // canvas with the whole picture
let thumbUrl = "";          // small copy, used for the reference picture
let pieceUrl = "";          // address of the picture that every piece draws from

function makeSamplePicture() {
  const c = document.createElement("canvas");
  c.width = c.height = PICTURE_SIZE;
  const g = c.getContext("2d");
  g.scale(PICTURE_SIZE / 600, PICTURE_SIZE / 600);   // draw as if it was 600 x 600

  const sky = g.createLinearGradient(0, 0, 0, 600);
  sky.addColorStop(0, SKY);
  sky.addColorStop(0.6, PEACH);
  sky.addColorStop(1, ROSE);
  g.fillStyle = sky;
  g.fillRect(0, 0, 600, 600);

  g.fillStyle = SUN;                                  // sun
  g.beginPath(); g.arc(450, 150, 70, 0, 7); g.fill();

  g.fillStyle = WHITE;                                // clouds
  [[120, 110], [260, 70], [330, 160]].forEach(([x, y]) => {
    g.beginPath();
    g.arc(x, y, 34, 0, 7); g.arc(x + 36, y + 8, 28, 0, 7); g.arc(x - 34, y + 10, 26, 0, 7);
    g.fill();
  });

  g.fillStyle = PURPLE;                               // far hills
  g.beginPath(); g.moveTo(0, 420);
  g.quadraticCurveTo(150, 250, 320, 400); g.quadraticCurveTo(450, 300, 600, 420);
  g.lineTo(600, 600); g.lineTo(0, 600); g.fill();

  g.fillStyle = TEAL;                                 // near hills
  g.beginPath(); g.moveTo(0, 490);
  g.quadraticCurveTo(200, 380, 380, 480); g.quadraticCurveTo(500, 430, 600, 480);
  g.lineTo(600, 600); g.lineTo(0, 600); g.fill();

  g.fillStyle = PINK;                                 // house
  g.fillRect(90, 420, 90, 80);
  g.beginPath(); g.moveTo(80, 420); g.lineTo(135, 365); g.lineTo(190, 420); g.fill();
  g.fillStyle = YELLOW;
  g.fillRect(120, 455, 30, 45);

  g.fillStyle = NAVY;                                 // dots in the grass
  for (let i = 0; i < 5; i++) {
    g.beginPath(); g.arc(300 + i * 55, 540 + (i % 2) * 14, 12, 0, 7); g.fill();
  }
  return c;
}

// Remember a new picture, then call whenReady()
function usePicture(pictureCanvas, whenReady) {
  fullPicture = pictureCanvas;

  const small = document.createElement("canvas");
  small.width = small.height = 600;
  small.getContext("2d").drawImage(pictureCanvas, 0, 0, 600, 600);
  thumbUrl = small.toDataURL("image/jpeg", 0.9);

  pictureCanvas.toBlob(blob => {
    if (pieceUrl) URL.revokeObjectURL(pieceUrl);
    pieceUrl = URL.createObjectURL(blob);
    whenReady();
  }, "image/jpeg", 0.9);
}

// The uploaded photo is cropped to a centered square
function loadPictureFile(file) {
  const photo = new Image();
  photo.onload = () => {
    const side = Math.min(photo.width, photo.height);
    const c = document.createElement("canvas");
    c.width = c.height = PICTURE_SIZE;
    c.getContext("2d").drawImage(
      photo, (photo.width - side) / 2, (photo.height - side) / 2, side, side,
      0, 0, PICTURE_SIZE, PICTURE_SIZE);
    URL.revokeObjectURL(photo.src);
    usePicture(c, startGame);
  };
  photo.src = URL.createObjectURL(file);
}


/* =====================================================================
   5. PIECE SHAPES  (jigsaw tabs and notches)
   Every piece is drawn in a 1 x 1 square; tabs stick out up to 0.3 further.
   ===================================================================== */
function randomSign() { return Math.random() < 0.5 ? 1 : -1; }

// Decide, for every edge between two pieces, which piece has the tab
function makeTabs() {
  tabsBelow = [];
  tabsRight = [];
  for (let row = 0; row < size; row++) {
    tabsBelow[row] = [];
    tabsRight[row] = [];
    for (let col = 0; col < size; col++) {
      tabsBelow[row][col] = row < size - 1 ? randomSign() : 0;
      tabsRight[row][col] = col < size - 1 ? randomSign() : 0;
    }
  }
}

// The four sides of a piece as [top, right, bottom, left]:  1 = tab,  -1 = notch,  0 = flat
function pieceSides(id) {
  const row = Math.floor(id / size);
  const col = id % size;
  return [
    row > 0 ? -tabsBelow[row - 1][col] : 0,
    tabsRight[row][col],
    tabsBelow[row][col],
    col > 0 ? -tabsRight[row][col - 1] : 0,
  ];
}

// Shape of one tab as bezier curves (position along the edge, height of the bump)
const TAB_CURVES = [
  [0.42, 0.00, 0.40, 0.06, 0.38, 0.10],
  [0.34, 0.20, 0.42, 0.26, 0.50, 0.26],
  [0.58, 0.26, 0.66, 0.20, 0.62, 0.10],
  [0.60, 0.06, 0.58, 0.00, 0.64, 0.00],
];

// Path of one edge, starting at (x, y) and going one step in direction (dx, dy)
function edgePath(x, y, dx, dy, sign) {
  if (sign === 0) return "L" + (x + dx) + " " + (y + dy) + " ";    // flat edge

  const point = (along, out) =>
    (x + along * dx + out * sign * dy).toFixed(3) + " " + (y + along * dy - out * sign * dx).toFixed(3);

  let path = "L" + point(0.36, 0) + " ";
  TAB_CURVES.forEach(c => {
    path += "C" + point(c[0], c[1]) + " " + point(c[2], c[3]) + " " + point(c[4], c[5]) + " ";
  });
  return path + "L" + point(1, 0) + " ";
}

// Outline of a piece: top, right, bottom, then left edge
function piecePath(id) {
  const [top, right, bottom, left] = pieceSides(id);
  return "M0 0 " + edgePath(0, 0, 1, 0, top) + edgePath(1, 0, 0, 1, right)
    + edgePath(1, 1, -1, 0, bottom) + edgePath(0, 1, 0, -1, left) + "Z";
}

// The piece as an SVG picture: its part of the photo, cut to the outline
function pieceSvg(id) {
  if (svgCache[id]) return svgCache[id];
  const row = Math.floor(id / size);
  const col = id % size;
  const path = piecePath(id);
  const clip = "clip" + id;

  svgCache[id] =
    '<svg viewBox="-0.3 -0.3 1.6 1.6">' +
    '<defs><clipPath id="' + clip + '"><path d="' + path + '"/></clipPath></defs>' +
    '<image href="' + pieceUrl + '" x="' + (-col) + '" y="' + (-row) + '" width="' + size + '" height="' + size +
    '" preserveAspectRatio="none" clip-path="url(#' + clip + ')"/>' +
    '<path d="' + path + '" fill="none" stroke="rgba(255, 255, 255, 0.8)" stroke-width="0.02"/>' +
    '<path d="' + path + '" fill="none" stroke="rgba(0, 0, 0, 0.3)" stroke-width="0.008"/>' +
    '</svg>';
  return svgCache[id];
}


/* =====================================================================
   6. COLLISIONS  (a tab that pokes into a neighbor turns red)
   ===================================================================== */
// For each side: where the neighbor is, which side of the neighbor faces us,
// and the box (in piece units) that covers the tab, used for the red color.
const SIDES = [
  { dx: 0, dy: -1, opposite: 2, redBox: [-0.3, -0.4, 1.6, 0.39] },   // top
  { dx: 1, dy: 0, opposite: 3, redBox: [1.01, -0.3, 0.39, 1.6] },   // right
  { dx: 0, dy: 1, opposite: 0, redBox: [-0.3, 1.01, 1.6, 0.39] },   // bottom
  { dx: -1, dy: 0, opposite: 1, redBox: [-0.4, -0.3, 0.39, 1.6] },   // left
];

// Which sides of the piece at this position have a colliding tab? (list of side numbers)
function collidingSides(position) {
  const x = position % size;
  const y = Math.floor(position / size);
  const sides = pieceSides(slots[position]);
  const result = [];

  SIDES.forEach((side, index) => {
    if (sides[index] !== 1) return;                      // only tabs can collide

    const nx = x + side.dx;
    const ny = y + side.dy;
    if (nx < 0 || ny < 0 || nx >= size || ny >= size) {  // sticks out of the board
      result.push(index);
      return;
    }
    const neighbor = slots[ny * size + nx];
    if (neighbor >= 0 && pieceSides(neighbor)[side.opposite] !== -1) {   // neighbor has no matching notch
      result.push(index);
    }
  });
  return result;
}

// Does this piece, or one of its neighbors, have a red tab?
function hasCollisionNear(position) {
  const x = position % size;
  const y = Math.floor(position / size);
  const near = [position];
  if (y > 0) near.push(position - size);
  if (y < size - 1) near.push(position + size);
  if (x > 0) near.push(position - 1);
  if (x < size - 1) near.push(position + 1);
  return near.some(p => slots[p] >= 0 && collidingSides(p).length > 0);
}


/* =====================================================================
   7. GAME RULES
   ===================================================================== */
function range(count) {
  const list = [];
  for (let i = 0; i < count; i++) list.push(i);
  return list;
}

function shuffle(list) {
  const copy = list.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

// Start (or restart) a puzzle
function startGame() {
  size = Number(levelSelect.value);
  isBig = size >= BIG_FROM;

  moves = 0;
  seconds = 0;
  finished = false;
  selected = null;
  hoverCell = -1;
  showHint = false;
  landings = [];
  collidingPositions = [];
  shineStart = 0;
  clearInterval(timer);
  timer = null;

  // page: show the right board
  $("hint").classList.remove("on");
  $("win").classList.remove("show");
  gameEl.classList.remove("solved");
  gameEl.classList.toggle("big", isBig);
  document.body.classList.toggle("big", isBig);
  boardEl.hidden = isBig;
  $("viewwrap").hidden = !isBig;
  $("zoom").hidden = !isBig;
  $("bigtip").hidden = !isBig;
  trayEl.style.setProperty("--ts", (isBig ? (size <= 10 ? 46 : 34) : (size <= 3 ? 72 : 60)) + "px");

  // reference picture
  $("thumb").src = thumbUrl;
  $("refbig").src = thumbUrl;
  showReference(false);
  if (!REDUCE_MOTION) startAnimation($("thumb"), "back");

  // pieces: all of them start in the tray, in random order
  makeTabs();
  svgCache = [];
  const ids = range(size * size);
  slots = ids.map(() => -1);
  tray = shuffle(ids);
  if (tray.every((id, index) => id === index)) tray = shuffle(ids);   // never start solved
  pieceElements = ids.map(createPieceElement);

  if (isBig) setupBigBoard();
  animateTrayIn = true;
  renderAll();
}

// Move a piece (from the tray or from another square) onto a square.
// If the square is taken, the two pieces swap places.
function placePiece(id, target) {
  if (finished) return;

  const from = slots.indexOf(id);
  if (from === target) {            // dropped on its own square: just deselect
    selected = null;
    renderAll();
    return;
  }

  const previous = slots[target];
  if (from >= 0) slots[from] = -1;
  else tray.splice(tray.indexOf(id), 1);

  if (previous >= 0) {
    if (from >= 0) slots[from] = previous;   // swap
    else tray.push(previous);                // the old piece goes back to the tray
  }
  slots[target] = id;

  selected = null;
  countMove();
  movedId = id;
  if (isBig && !REDUCE_MOTION) {
    landings.push({ position: target, id: id, start: performance.now(), bad: hasCollisionNear(target) });
  }
  if (slots.every((pieceId, position) => pieceId === position)) finishGame();
  renderAll();
}

// Send a piece from the board back to the tray
function returnToTray(id) {
  if (finished) return;

  const from = slots.indexOf(id);
  if (from >= 0) {
    slots[from] = -1;
    tray.push(id);
    countMove();
    movedId = id;
  }
  selected = null;
  renderAll();
}

// Put every piece back in the tray, in a new random order
function shufflePieces() {
  if (finished) return;
  slots = slots.map(() => -1);
  tray = shuffle(range(size * size));
  selected = null;
  animateTrayIn = true;
  renderAll();
}

function selectPiece(id) {
  selected = (selected === id) ? null : id;
  renderAll();
}

function finishGame() {
  finished = true;
  clearInterval(timer);
  timer = null;

  $("winMsg").textContent = "You finished in " + formatTime(seconds) + " with " + moves.toLocaleString() + " moves.";
  $("win").classList.add("show");
  gameEl.classList.add("solved");
  celebrating = true;
  throwConfetti();
  if (isBig && !REDUCE_MOTION) shineStart = performance.now();
  if (!REDUCE_MOTION) $("win").scrollIntoView({ behavior: "smooth", block: "nearest" });
}

// Draw everything that depends on the game state
function renderAll() {
  gameEl.classList.toggle("armed", selected !== null);   // a piece is selected
  if (selected === null) hoverCell = -1;

  pieceElements.forEach((el, id) => {
    el.classList.toggle("sel", id === selected);
    el.classList.remove("dragging", "enter", "pop", "shake", "cheer");   // old animations stop here
  });

  if (isBig) renderBigBoard();
  else renderSmallBoard();
  renderTray();
  updateScore();

  movedId = -1;
  animateTrayIn = false;
  celebrating = false;
}


/* =====================================================================
   8. SCORE  (timer, moves, progress)
   ===================================================================== */
function formatTime(totalSeconds) {
  const minutes = Math.floor(totalSeconds / 60);
  const rest = totalSeconds % 60;
  return minutes + ":" + (rest < 10 ? "0" : "") + rest;
}

// Every move counts, and the first move starts the timer
function countMove() {
  moves++;
  if (!timer && !finished) {
    timer = setInterval(() => {
      seconds++;
      $("time").textContent = formatTime(seconds);
    }, 1000);
  }
}

// Change a number on screen, with a little bump when it changes
function showNumber(id, text) {
  const el = $(id);
  text = String(text);
  if (el.textContent === text) return;
  el.textContent = text;
  if (!REDUCE_MOTION) startAnimation(el, "bump");
}

function updateScore() {
  const correct = slots.filter((id, position) => id === position).length;
  const percent = correct / (size * size) * 100;

  showNumber("moves", moves);
  $("time").textContent = formatTime(seconds);
  showNumber("prog", Math.round(percent) + "%");
  $("progbar").style.width = percent + "%";
}


/* =====================================================================
   9. PIECES AND TRAY
   ===================================================================== */
// Restart a CSS animation on an element
function startAnimation(el, className) {
  el.classList.remove(className);
  void el.offsetWidth;            // makes the browser forget the old animation
  el.classList.add(className);
}

// Id of the piece that is being dragged (or null)
function draggedId(event) {
  const id = parseInt(event.dataTransfer.getData("text/plain"), 10);
  return isNaN(id) ? null : id;
}

// One HTML element per piece. It is moved between the tray and the small board.
function createPieceElement(id) {
  const el = document.createElement("div");
  el.className = "piece";
  el.draggable = true;
  el.innerHTML = pieceSvg(id);

  el.addEventListener("click", event => {
    event.stopPropagation();
    if (!finished) selectPiece(id);
  });
  el.addEventListener("dragstart", event => {
    if (finished) { event.preventDefault(); return; }
    event.dataTransfer.setData("text/plain", String(id));
    selected = id;
    setTimeout(() => el.classList.add("dragging"), 0);
  });
  el.addEventListener("dragend", () => el.classList.remove("dragging"));
  el.addEventListener("animationend", event => {
    if (event.target === el) el.classList.remove("enter", "pop", "shake", "cheer");
  });
  return el;
}

function renderTray() {
  trayEl.innerHTML = "";
  tray.forEach((id, index) => {
    const el = pieceElements[id];
    if (!REDUCE_MOTION) {
      if (animateTrayIn) {
        el.style.setProperty("--i", Math.min(index, 40));   // pieces arrive one after another
        startAnimation(el, "enter");
      } else if (id === movedId) {
        startAnimation(el, "pop");
      }
    }
    trayEl.appendChild(el);
  });
  $("left").textContent = tray.length + " left";
}

// Tray: drop a piece here to send it back; tap here to send the selected piece back
trayEl.addEventListener("dragover", event => { event.preventDefault(); trayEl.classList.add("over"); });
trayEl.addEventListener("dragleave", () => trayEl.classList.remove("over"));
trayEl.addEventListener("drop", event => {
  event.preventDefault();
  trayEl.classList.remove("over");
  const id = draggedId(event);
  if (id !== null) returnToTray(id);
});
trayEl.addEventListener("click", () => {
  if (selected !== null) returnToTray(selected);
});


/* =====================================================================
   10. SMALL BOARD  (3x3 and 6x6, made of HTML)
   ===================================================================== */
function renderSmallBoard() {
  boardEl.style.gridTemplateColumns = "repeat(" + size + ", 1fr)";
  boardEl.innerHTML = "";

  slots.forEach((id, position) => {
    const slot = document.createElement("div");
    slot.className = "slot";
    slot.addEventListener("dragover", event => { event.preventDefault(); slot.classList.add("over"); });
    slot.addEventListener("dragleave", () => slot.classList.remove("over"));
    slot.addEventListener("drop", event => {
      event.preventDefault();
      slot.classList.remove("over");
      const dragged = draggedId(event);
      if (dragged !== null) placePiece(dragged, position);
    });
    slot.addEventListener("click", () => {
      if (selected !== null) placePiece(selected, position);
    });

    if (id >= 0) {
      slot.appendChild(pieceElements[id]);
      animatePlacedPiece(pieceElements[id], id, position);
    }
    boardEl.appendChild(slot);
  });

  pieceElements.forEach((el, id) => showRedTabs(el, id, slots.indexOf(id)));
}

// Pop when placed well, shake when it collides, hop when the puzzle is solved
function animatePlacedPiece(el, id, position) {
  if (REDUCE_MOTION) return;
  if (celebrating) {
    el.style.setProperty("--i", position);
    startAnimation(el, "cheer");
  } else if (id === movedId) {
    startAnimation(el, hasCollisionNear(position) ? "shake" : "pop");
  }
}

// Add (or remove) the red color on the tabs that collide
function showRedTabs(el, id, position) {
  const svg = el.firstChild;
  svg.querySelectorAll(".clash").forEach(rect => rect.remove());
  if (position < 0) return;

  collidingSides(position).forEach(index => {
    const box = SIDES[index].redBox;
    svg.insertAdjacentHTML("beforeend",
      '<rect class="clash" x="' + box[0] + '" y="' + box[1] + '" width="' + box[2] + '" height="' + box[3] +
      '" fill="' + red(0.78) + '" clip-path="url(#clip' + id + ')"/>');
  });
}


/* =====================================================================
   11. BIG BOARD  (10x10 and 20x20, drawn on a canvas with zoom and pan)
   ===================================================================== */
const dpr = Math.min(window.devicePixelRatio || 1, 2);   // sharper drawing on phones
let cw = 1, ch = 1;               // canvas size in pixels
let zoom = 1, zoomMin = 1;        // size of one square in pixels
let offX = 0, offY = 0;           // where the board starts inside the canvas

let bigPicture = null;            // the picture, cut to an exact multiple of the grid size
let pathObjects = [];             // outline of every piece, ready to draw
let hoverCell = -1;               // square under the mouse while a piece is selected
let showHint = false;             // "Show correct" button

function setupBigBoard() {
  pathObjects = range(size * size).map(id => new Path2D(piecePath(id)));
  const cell = Math.floor(PICTURE_SIZE / size);
  bigPicture = document.createElement("canvas");
  bigPicture.width = bigPicture.height = size * cell;
  bigPicture.getContext("2d").drawImage(fullPicture, 0, 0, size * cell, size * cell);
  fitView();
}

function renderBigBoard() {
  if (finished) { zoom = zoomMin; limitView(); }    // show the whole picture at the end
  collidingPositions = [];
  slots.forEach((id, position) => {
    if (id >= 0 && collidingSides(position).length > 0) collidingPositions.push(position);
  });
  drawBigBoard();
  startEffects();
}

/* ----- view: fit, zoom, limits ----- */
function fitView() {
  const box = canvas.getBoundingClientRect();
  cw = Math.max(1, Math.round(box.width * dpr));
  ch = Math.max(1, Math.round(box.height * dpr));
  canvas.width = fxCanvas.width = cw;
  canvas.height = fxCanvas.height = ch;

  zoomMin = Math.min(cw, ch) / size;
  zoom = zoomMin;
  offX = (cw - size * zoom) / 2;
  offY = (ch - size * zoom) / 2;
}

function zoomMax() { return Math.max(zoomMin, 90 * dpr); }

// Keep the board inside the canvas (centered when it is smaller than the canvas)
function limitView() {
  zoom = Math.max(zoomMin, Math.min(zoom, zoomMax()));
  const boardSize = size * zoom;
  offX = boardSize <= cw ? (cw - boardSize) / 2 : Math.min(0, Math.max(cw - boardSize, offX));
  offY = boardSize <= ch ? (ch - boardSize) / 2 : Math.min(0, Math.max(ch - boardSize, offY));
}

// Zoom by a factor, keeping the point (px, py) where it is
function zoomAt(px, py, factor) {
  const newZoom = Math.max(zoomMin, Math.min(zoom * factor, zoomMax()));
  const boardX = (px - offX) / zoom;
  const boardY = (py - offY) / zoom;
  zoom = newZoom;
  offX = px - boardX * zoom;
  offY = py - boardY * zoom;
  limitView();
  drawBigBoard();
}

/* ----- drawing ----- */
// Draw one piece with its top-left corner on square (x, y)
function drawPiece(c, id, x, y, highlight, scale) {
  const unit = bigPicture.width / size;
  const col = id % size;
  const row = Math.floor(id / size);
  const margin = 0.3;                                   // room for the tabs
  const left = Math.max(-margin, -col);
  const top = Math.max(-margin, -row);
  const right = Math.min(1 + margin, size - col);
  const bottom = Math.min(1 + margin, size - row);
  const px = offX + x * zoom;
  const py = offY + y * zoom;

  c.save();
  if (scale && scale !== 1) {                           // grow or shrink around the center of the square
    c.translate(px + zoom / 2, py + zoom / 2);
    c.scale(scale, scale);
    c.translate(-(px + zoom / 2), -(py + zoom / 2));
  }
  c.translate(px, py);
  c.scale(zoom, zoom);

  c.save();
  c.clip(pathObjects[id]);                              // only draw inside the piece outline
  c.drawImage(bigPicture,
    (col + left) * unit, (row + top) * unit, (right - left) * unit, (bottom - top) * unit,
    left, top, right - left, bottom - top);
  if (highlight) { c.fillStyle = "rgba(255, 92, 138, 0.35)"; c.fill(pathObjects[id]); }
  c.restore();

  c.lineJoin = "round";
  c.strokeStyle = highlight ? PINK : "rgba(255, 255, 255, 0.75)";
  c.lineWidth = highlight ? 0.07 : 0.03;
  c.stroke(pathObjects[id]);
  if (!highlight) {
    c.strokeStyle = "rgba(0, 0, 0, 0.3)";
    c.lineWidth = 0.012;
    c.stroke(pathObjects[id]);
  }
  c.restore();
}

// Paint the red color on the colliding tabs of one piece
function drawRedTabs(c, x, y, id, alpha) {
  const sides = collidingSides(y * size + x);
  if (sides.length === 0) return;
  c.save();
  c.translate(offX + x * zoom, offY + y * zoom);
  c.scale(zoom, zoom);
  c.clip(pathObjects[id]);
  c.fillStyle = red(alpha);
  sides.forEach(index => {
    const box = SIDES[index].redBox;
    c.fillRect(box[0], box[1], box[2], box[3]);
  });
  c.restore();
}

// Squares that can be seen on the canvas right now
function visibleCells() {
  return {
    x0: Math.max(0, Math.floor(-offX / zoom) - 1),
    y0: Math.max(0, Math.floor(-offY / zoom) - 1),
    x1: Math.min(size - 1, Math.floor((cw - offX) / zoom) + 1),
    y1: Math.min(size - 1, Math.floor((ch - offY) / zoom) + 1),
  };
}

function drawBigBoard() {
  drawBoardLayer();
  drawEffects(performance.now());
}

function drawBoardLayer() {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, cw, ch);
  const v = visibleCells();

  // dashed grid
  ctx.beginPath();
  for (let x = v.x0; x <= v.x1 + 1; x++) {
    const lineX = Math.floor(offX + x * zoom) + 0.5;
    ctx.moveTo(lineX, Math.floor(offY + v.y0 * zoom));
    ctx.lineTo(lineX, Math.floor(offY + (v.y1 + 1) * zoom));
  }
  for (let y = v.y0; y <= v.y1 + 1; y++) {
    const lineY = Math.floor(offY + y * zoom) + 0.5;
    ctx.moveTo(Math.floor(offX + v.x0 * zoom), lineY);
    ctx.lineTo(Math.floor(offX + (v.x1 + 1) * zoom), lineY);
  }
  ctx.strokeStyle = "rgba(124, 77, 255, 0.35)";
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 3]);
  ctx.stroke();
  ctx.setLineDash([]);

  // square under the mouse
  if (hoverCell >= 0 && !finished) {
    ctx.fillStyle = "rgba(18, 181, 166, 0.4)";
    ctx.fillRect(offX + (hoverCell % size) * zoom, offY + Math.floor(hoverCell / size) * zoom, zoom, zoom);
  }

  // placed pieces
  for (let y = v.y0; y <= v.y1; y++) {
    for (let x = v.x0; x <= v.x1; x++) {
      const id = slots[y * size + x];
      if (id >= 0) drawPiece(ctx, id, x, y, false);
    }
  }
  if (finished) return;

  // "Show correct": teal color on pieces that are in the right place
  if (showHint) {
    ctx.fillStyle = "rgba(18, 181, 166, 0.5)";
    for (let y = v.y0; y <= v.y1; y++) {
      for (let x = v.x0; x <= v.x1; x++) {
        if (slots[y * size + x] !== y * size + x) continue;
        ctx.setTransform(zoom, 0, 0, zoom, offX + x * zoom, offY + y * zoom);
        ctx.fill(pathObjects[y * size + x]);
      }
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  // the selected piece, if it is on the board
  const selectedPosition = slots.indexOf(selected);
  if (selected !== null && selectedPosition >= 0) {
    drawPiece(ctx, selected, selectedPosition % size, Math.floor(selectedPosition / size), true);
  }
}

/* ----- clicking, dropping, hovering ----- */
// Which square is under the mouse or finger? (-1 if none)
function cellAt(event) {
  const box = canvas.getBoundingClientRect();
  const x = Math.floor(((event.clientX - box.left) * dpr - offX) / zoom);
  const y = Math.floor(((event.clientY - box.top) * dpr - offY) / zoom);
  return (x < 0 || y < 0 || x >= size || y >= size) ? -1 : y * size + x;
}

// Tap on the board: place the selected piece, or select the piece that was tapped
function handleBoardTap(event) {
  if (finished) return;
  const position = cellAt(event);
  if (position < 0) return;

  if (selected !== null) placePiece(selected, position);
  else if (slots[position] >= 0) selectPiece(slots[position]);
}

canvas.addEventListener("dragover", event => {
  event.preventDefault();
  const position = cellAt(event);
  if (position !== hoverCell) { hoverCell = position; drawBigBoard(); }
});
canvas.addEventListener("dragleave", () => { hoverCell = -1; drawBigBoard(); });
canvas.addEventListener("drop", event => {
  event.preventDefault();
  hoverCell = -1;
  const id = draggedId(event);
  const position = cellAt(event);
  if (id !== null && position >= 0) placePiece(id, position);
  else drawBigBoard();
});
canvas.addEventListener("mousemove", event => {
  const position = (!finished && selected !== null) ? cellAt(event) : -1;
  if (position !== hoverCell) { hoverCell = position; drawBigBoard(); }
});
canvas.addEventListener("mouseleave", () => {
  if (hoverCell >= 0) { hoverCell = -1; drawBigBoard(); }
});

/* ----- moving the view: drag to pan, two fingers to pinch, wheel to zoom ----- */
const pointers = {};              // the fingers (or mouse) that are down right now
let moved = false;                // did the pointer move far enough to count as a drag?
let wasPinch = false;
let pinchGap = 0;
let startX = 0, startY = 0;

function pointerCount() { return Object.keys(pointers).length; }
function pointerGap() {
  const [a, b] = Object.values(pointers);
  return Math.hypot(a.x - b.x, a.y - b.y);
}

canvas.addEventListener("pointerdown", event => {
  canvas.setPointerCapture(event.pointerId);
  pointers[event.pointerId] = { x: event.clientX, y: event.clientY };
  if (pointerCount() === 1) {
    moved = false;
    wasPinch = false;
    startX = event.clientX;
    startY = event.clientY;
  } else {
    wasPinch = true;
    moved = true;
    pinchGap = pointerGap();
  }
});

canvas.addEventListener("pointermove", event => {
  const p = pointers[event.pointerId];
  if (!p) return;
  const dx = event.clientX - p.x;
  const dy = event.clientY - p.y;
  p.x = event.clientX;
  p.y = event.clientY;

  if (pointerCount() === 1) {                           // one finger: pan
    if (!moved && Math.hypot(event.clientX - startX, event.clientY - startY) > 6) moved = true;
    if (moved) {
      offX += dx * dpr;
      offY += dy * dpr;
      limitView();
      drawBigBoard();
    }
  } else {                                              // two fingers: pinch to zoom
    const [a, b] = Object.values(pointers);
    const box = canvas.getBoundingClientRect();
    const gap = pointerGap();
    if (pinchGap > 0) {
      zoomAt(((a.x + b.x) / 2 - box.left) * dpr, ((a.y + b.y) / 2 - box.top) * dpr, gap / pinchGap);
    }
    pinchGap = gap;
  }
});

function pointerEnd(event) {
  if (!pointers[event.pointerId]) return;
  delete pointers[event.pointerId];
  if (pointerCount() === 0) {
    if (event.type === "pointerup" && !moved && !wasPinch) handleBoardTap(event);   // it was a tap
    wasPinch = false;
  } else {
    pinchGap = 0;
  }
}
canvas.addEventListener("pointerup", pointerEnd);
canvas.addEventListener("pointercancel", pointerEnd);

canvas.addEventListener("wheel", event => {
  event.preventDefault();
  const box = canvas.getBoundingClientRect();
  zoomAt((event.clientX - box.left) * dpr, (event.clientY - box.top) * dpr, Math.exp(-event.deltaY * 0.0015));
}, { passive: false });

/* ----- zoom buttons ----- */
$("zin").addEventListener("click", () => zoomAt(cw / 2, ch / 2, 1.6));
$("zout").addEventListener("click", () => zoomAt(cw / 2, ch / 2, 1 / 1.6));
$("zfit").addEventListener("click", () => { zoom = zoomMin; limitView(); drawBigBoard(); });
$("hint").addEventListener("click", () => {
  showHint = !showHint;
  $("hint").classList.toggle("on", showHint);
  drawBigBoard();
});

let resizeTimer = null;
window.addEventListener("resize", () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => { if (isBig) { fitView(); drawBigBoard(); } }, 150);
});


/* =====================================================================
   12. EFFECTS  (big board: landing, pulsing red, win shine)  +  confetti
   They are drawn on the transparent "fx" canvas above the big board.
   ===================================================================== */
let landings = [];                // pieces that were just placed, while they animate
let collidingPositions = [];      // squares whose piece has a red tab
let shineStart = 0;               // time when the win shine began (0 = not running)
let effectsFrame = 0;

function drawEffects(now) {
  fctx.setTransform(1, 0, 0, 1, 0, 0);
  fctx.clearRect(0, 0, fxCanvas.width, fxCanvas.height);
  if (!isBig || !bigPicture) return;

  // 1. a piece landing: it grows, and a ring spreads out (red and shaking if it collides)
  landings = landings.filter(l => now - l.start < 340);
  landings.forEach(l => {
    if (slots[l.position] !== l.id) return;
    const x = l.position % size;
    const y = Math.floor(l.position / size);
    if (!isVisible(x, y)) return;

    const progress = Math.max(0, (now - l.start) / 340);   // 0 -> 1
    const left = 1 - progress;                              // 1 -> 0
    const shakeX = l.bad ? Math.sin(progress * 22) * left * zoom * 0.09 : 0;

    fctx.save();
    fctx.translate(shakeX, 0);
    drawPiece(fctx, l.id, x, y, false, l.bad ? 1 : 1 + 0.28 * left * left);
    fctx.restore();

    fctx.beginPath();
    fctx.arc(offX + (x + 0.5) * zoom, offY + (y + 0.5) * zoom, zoom * (0.5 + 0.7 * progress), 0, 6.2832);
    fctx.strokeStyle = (l.bad ? "rgba(255, 40, 60, " : "rgba(18, 181, 166, ") + 0.7 * left + ")";
    fctx.lineWidth = Math.max(2, 2 * dpr);
    fctx.stroke();
  });

  // 2. win: a band of light sweeps over the picture
  if (shineStart) {
    const progress = (now - shineStart) / 1500;
    if (progress >= 1) {
      shineStart = 0;
    } else {
      const bandX = -130 * dpr + progress * (fxCanvas.width + 260 * dpr);
      const band = fctx.createLinearGradient(bandX - 130 * dpr, 0, bandX + 130 * dpr, 0);
      band.addColorStop(0, "rgba(255, 255, 255, 0)");
      band.addColorStop(0.5, "rgba(255, 255, 255, 0.6)");
      band.addColorStop(1, "rgba(255, 255, 255, 0)");
      fctx.fillStyle = band;
      fctx.fillRect(0, 0, fxCanvas.width, fxCanvas.height);
    }
  }

  // 3. colliding tabs pulse
  if (collidingPositions.length > 0 && !finished) {
    const alpha = REDUCE_MOTION ? 0.75 : 0.6 + 0.25 * Math.sin(now / 230);
    collidingPositions.forEach(position => {
      const x = position % size;
      const y = Math.floor(position / size);
      if (isVisible(x, y)) drawRedTabs(fctx, x, y, slots[position], alpha);
    });
  }
}

function isVisible(x, y) {
  const px = offX + x * zoom;
  const py = offY + y * zoom;
  return px + 1.4 * zoom > 0 && py + 1.4 * zoom > 0 && px - 0.4 * zoom < cw && py - 0.4 * zoom < ch;
}

// The animation loop only runs while something is moving
function effectsNeeded() {
  return (collidingPositions.length > 0 && !finished && !REDUCE_MOTION) || landings.length > 0 || shineStart > 0;
}
function effectsLoop(time) {
  effectsFrame = 0;
  drawEffects(time);
  if (effectsNeeded()) effectsFrame = requestAnimationFrame(effectsLoop);
}
function startEffects() {
  if (!effectsFrame) effectsFrame = requestAnimationFrame(effectsLoop);
}

// Confetti falls over the whole page after winning
function throwConfetti() {
  if (REDUCE_MOTION) return;

  const confettiCanvas = $("confetti");
  const g = confettiCanvas.getContext("2d");
  const colors = [PURPLE, PINK, YELLOW, TEAL, SKY];
  confettiCanvas.width = window.innerWidth;
  confettiCanvas.height = window.innerHeight;

  const pieces = [];
  for (let i = 0; i < 170; i++) {
    pieces.push({
      x: Math.random() * confettiCanvas.width,
      y: -Math.random() * confettiCanvas.height * 0.6,
      vx: (Math.random() - 0.5) * 2.4,         // sideways speed
      vy: 2.2 + Math.random() * 3.6,           // falling speed
      size: 6 + Math.random() * 7,
      angle: Math.random() * 6,
      spin: (Math.random() - 0.5) * 0.3,
      wave: Math.random() * 6,
      color: colors[i % colors.length],
    });
  }

  const startTime = performance.now();
  function frame(time) {
    g.clearRect(0, 0, confettiCanvas.width, confettiCanvas.height);
    pieces.forEach(p => {
      p.y += p.vy;
      p.wave += 0.06;
      p.x += p.vx + Math.sin(p.wave) * 0.8;
      p.angle += p.spin;
      g.save();
      g.translate(p.x, p.y);
      g.rotate(p.angle);
      g.fillStyle = p.color;
      g.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.6);
      g.restore();
    });
    if (time - startTime < 4500) requestAnimationFrame(frame);
    else g.clearRect(0, 0, confettiCanvas.width, confettiCanvas.height);
  }
  frame(startTime);
}


/* =====================================================================
   13. REFERENCE PICTURE  (tap the small picture to enlarge it in the tray panel)
   ===================================================================== */
let referenceOpen = false;
let savedTrayScroll = 0;

function showReference(open) {
  if (open === referenceOpen) return;
  if (open) savedTrayScroll = trayEl.scrollTop;     // remember where the tray was scrolled
  referenceOpen = open;

  $("refbig").hidden = !open;
  $("trayPanel").classList.toggle("ref", open);
  $("thumb").classList.toggle("away", open);
  $("trayTitle").textContent = open ? "Reference picture" : "Scrambled pieces";
  if (!open) trayEl.scrollTop = savedTrayScroll;

  if (!REDUCE_MOTION) {
    if (open) startAnimation($("refbig"), "in");
    else startAnimation($("thumb"), "back");
  }
}

$("thumb").addEventListener("click", () => showReference(true));
$("refbig").addEventListener("click", () => showReference(false));


/* =====================================================================
   14. BUTTONS AND START
   ===================================================================== */
$("file").addEventListener("change", event => {
  const file = event.target.files[0];
  if (file) loadPictureFile(file);
  event.target.value = "";
});
levelSelect.addEventListener("change", startGame);
$("restart").addEventListener("click", startGame);
$("shuffle").addEventListener("click", shufflePieces);

// the two big buttons wobble when pressed
["shuffle", "restart"].forEach(id => {
  $(id).addEventListener("click", () => {
    if (!REDUCE_MOTION) startAnimation($(id), "go");
  });
});

// start with the sample picture
usePicture(makeSamplePicture(), startGame);
