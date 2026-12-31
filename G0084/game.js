(() => {
  "use strict";

  const WIDTH = 960;
  const HEIGHT = 540;
  const SWITCH_ENTRIES = { J1: "a1", J2: "x1", J3: "b1" };
  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  const instruction = document.getElementById("instruction");
  const stageReadout = document.getElementById("stage-readout");
  const timeLabel = document.getElementById("time-label");
  const timeReadout = document.getElementById("time-readout");
  const progressReadout = document.getElementById("progress-readout");
  const resultAnnouncement = document.getElementById("result-announcement");
  const mainMenu = document.getElementById("main-menu");
  const menuStartTab = document.getElementById("menu-start-tab");
  const menuLevelsTab = document.getElementById("menu-levels-tab");
  const menuSettingsTab = document.getElementById("menu-settings-tab");
  const menuSoundTab = document.getElementById("menu-sound-tab");
  const menuHowToTab = document.getElementById("menu-howto-tab");
  const menuStartPanel = document.getElementById("menu-start-panel");
  const menuLevelsPanel = document.getElementById("menu-levels-panel");
  const menuSettingsPanel = document.getElementById("menu-settings-panel");
  const menuSoundPanel = document.getElementById("menu-sound-panel");
  const menuHowToPanel = document.getElementById("menu-howto-panel");
  const menuPlayButton = document.getElementById("menu-play-button");
  const levelsPlayButton = document.getElementById("levels-play-button");
  const homeSelectLevelButton = document.getElementById("home-select-level");
  const levelChoiceButtons = document.querySelectorAll(".menu-level-choice");
  const selectedLevelLabel = document.getElementById("selected-level-label");
  const menuSoundButton = document.getElementById("menu-sound-button");
  const menuMotionButton = document.getElementById("menu-motion-button");
  const gamePanels = document.querySelectorAll(".topbar, .board-wrap, .hint-row, .instruction-bar");
  const hintButton = document.getElementById("hint-button");
  const hintText = document.getElementById("hint-text");
  const hintLabel = hintButton.querySelector(".hint-label");
  const hintChevron = hintButton.querySelector(".hint-chevron");
  const levelTag = document.getElementById("level-tag");
  const startButton = document.getElementById("start-button");
  const pauseButton = document.getElementById("pause-button");
  const nextButton = document.getElementById("next-button");
  const retryButton = document.getElementById("retry-button");
  const playAgainButton = document.getElementById("play-again-button");
  const muteButton = document.getElementById("mute-button");
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  const COLORS = {
    background: "#1a2a2e",
    grid: "rgba(151, 175, 159, .055)",
    rail: "#627a76",
    railEdge: "#253b3c",
    inactive: "#526764",
    amber: "#f0bf61",
    teal: "#68d0bd",
    cream: "#e9e9d8",
    red: "#f17868",
    green: "#a7d488",
    text: "#e9eee4",
    muted: "#819894"
  };

  function makeNetwork(level) {
    const nodes = {
      A: { x: 130, y: 295, kind: "start", label: "DEPOT A" },
      a1: { x: 245, y: 295 },
      J1: { x: 355, y: 295, kind: "switch", label: "A" },
      t1: { x: 355, y: 190 },
      t2: { x: 475, y: 190 },
      GA: { x: 595, y: 190, kind: "goal", label: level === 1 ? "NORTH" : "EAST" },
      x1: { x: 475, y: 295 },
      J2: { x: 595, y: 295, kind: "switch", label: "CROSSING" },
      GB: { x: 805, y: 295, kind: "goal", label: "EAST" },
      d1: { x: 595, y: 415 },
      J3: { x: 475, y: 415, kind: "switch", label: "B" },
      b1: { x: 690, y: 415 },
      B: { x: 805, y: 415, kind: "start", label: "DEPOT B" },
      m1: { x: 355, y: 415 },
      J4: { x: 245, y: 415 },
      GC: { x: 130, y: 415, kind: "goal", label: level === 1 ? "WEST" : "WEST" }
    };
    const edges = [
      ["A", "a1"], ["a1", "J1"], ["J1", "t1"], ["t1", "t2"], ["t2", "GA"],
      ["J1", "x1"], ["x1", "J2"], ["J2", "GB"], ["J2", "d1"],
      ["d1", "J3"], ["J3", "b1"], ["b1", "B"], ["J3", "m1"],
      ["m1", "J4"], ["J4", "GC"]
    ];
    const links = Object.create(null);
    for (const id of Object.keys(nodes)) links[id] = [];
    for (const [a, b] of edges) {
      links[a].push(b);
      links[b].push(a);
    }

    if (level === 2) {
      nodes.d1.shift = { axis: "x", amount: 25, period: 7, phase: 1 };
      nodes.x1.shift = { axis: "y", amount: 12, period: 6, phase: 3 };
    }
    return { nodes, links, edges };
  }

  const LEVELS = {
    1: {
      name: "ROUTE TRAINING",
      timeLimit: null,
      switches: { J1: 1, J2: 0, J3: 0 },
      initialSwitches: { J1: 1, J2: 0, J3: 0 },
      trains: [
        { id: "A", start: "A", goal: "GA", color: COLORS.amber, label: "01" },
        { id: "B", start: "B", goal: "GC", color: COLORS.teal, label: "02" }
      ],
      hazard: null
    },
    2: {
      name: "SHIFTING CORRIDOR",
      timeLimit: 30,
      switches: { J1: 1, J2: 0, J3: 0 },
      initialSwitches: { J1: 1, J2: 0, J3: 0 },
      trains: [
        { id: "A", start: "A", goal: "GB", color: COLORS.amber, label: "01" },
        { id: "B", start: "B", goal: "GC", color: COLORS.teal, label: "02" }
      ],
      hazard: { node: "J2", warning: 2.5, active: 3.5, recovery: 11, phase: 0 }
    }
  };

  const state = {
    level: 1,
    status: "ready",
    network: null,
    switches: {},
    trains: [],
    elapsed: 0,
    timeLeft: null,
    selectedSwitch: "J1",
    hintVisible: true,
    message: "",
    messageTimer: 0,
    invalidTimer: 0,
    result: null,
    muted: false,
    reduceMotion: reducedMotion.matches,
    audio: null,
    lastFrame: 0,
    heldKeys: new Set(),
    hazardPhase: "recovery",
    hazardRemaining: 0
  };

  function makeTrains(level) {
    return LEVELS[level].trains.map((spec) => ({
      ...spec,
      previous: null,
      from: spec.start,
      to: spec.start,
      progress: 0,
      distance: 0,
      arrived: false,
      waiting: false,
      trail: []
    }));
  }

  function reset(level) {
    state.level = level;
    state.status = "ready";
    state.network = makeNetwork(level);
    state.switches = { ...LEVELS[level].initialSwitches };
    state.trains = makeTrains(level);
    state.elapsed = 0;
    state.timeLeft = LEVELS[level].timeLimit;
    state.selectedSwitch = level === 1 ? "J1" : "J1";
    state.hintVisible = level === 1;
    state.message = "";
    state.messageTimer = 0;
    state.invalidTimer = 0;
    state.result = null;
    resultAnnouncement.textContent = "";
    state.hazardPhase = level === 2 ? "warning" : "recovery";
    state.hazardRemaining = 0;
    state.lastFrame = 0;
    updateMenuLevel();
    updateSettingsButtons();
    hintText.hidden = true;
    hintButton.setAttribute("aria-expanded", "false");
    hintLabel.textContent = "Show route tip";
    hintChevron.textContent = "+";
    updateHint();
    setInstruction(level === 1
      ? "Set the amber switch to the upper line and the teal switch to the west line. Then start dispatch."
      : "Route amber east through the shifting crossing. Set teal west, then dispatch before the 30-second limit.");
    syncControls();
    updateHud();
    draw();
  }

  function setInstruction(text) {
    instruction.textContent = text;
  }

  function updateHint() {
    hintText.textContent = state.level === 1
      ? "Click junction A once to send amber north, then click junction B once to route teal west. The highlighted lever shows the selected branch."
      : "Amber is already routed east. Click junction B once to send teal west. The crossing warns before closing; trains hold safely until it reopens.";
  }

  function showMenuPanel(panelName) {
    const panels = {
      start: [menuStartTab, menuStartPanel],
      levels: [menuLevelsTab, menuLevelsPanel],
      settings: [menuSettingsTab, menuSettingsPanel],
      sound: [menuSoundTab, menuSoundPanel],
      howto: [menuHowToTab, menuHowToPanel]
    };
    for (const [name, [tab, panel]] of Object.entries(panels)) {
      const active = name === panelName;
      tab.setAttribute("aria-selected", String(active));
      panel.hidden = !active;
    }
  }

  function updateMenuLevel() {
    const name = state.level === 1 ? "ROUTE TRAINING" : "SHIFTING CORRIDOR";
    selectedLevelLabel.textContent = `LEVEL 0${state.level} · ${name}`;
    for (const button of levelChoiceButtons) {
      button.setAttribute("aria-pressed", String(Number(button.dataset.level) === state.level));
    }
  }

  function selectMenuLevel(level) {
    reset(level);
    showMenuPanel("levels");
  }

  function enterGame() {
    reset(state.level);
    mainMenu.hidden = true;
    for (const panel of gamePanels) panel.removeAttribute("inert");
    startButton.focus();
  }

  function updateSettingsButtons() {
    menuSoundButton.textContent = state.muted ? "Muted" : "Sound on";
    menuSoundButton.setAttribute("aria-pressed", String(state.muted));
    menuMotionButton.textContent = state.reduceMotion ? "On" : "Off";
    menuMotionButton.setAttribute("aria-pressed", String(state.reduceMotion));
  }

  function toggleHint() {
    const expanded = hintButton.getAttribute("aria-expanded") === "true";
    hintButton.setAttribute("aria-expanded", String(!expanded));
    hintText.hidden = expanded;
    hintLabel.textContent = expanded ? "Show route tip" : "Hide route tip";
    hintChevron.textContent = expanded ? "+" : "−";
  }

  function syncControls() {
    startButton.hidden = !(state.status === "ready" || state.status === "paused");
    pauseButton.hidden = state.status !== "running";
    nextButton.hidden = !(state.status === "won" && state.level === 1);
    playAgainButton.hidden = !(state.status === "won" && state.level === 2);
    startButton.textContent = state.status === "paused" ? "Resume dispatch" : "Start dispatch";
    levelTag.textContent = `LEVEL 0${state.level} · ${LEVELS[state.level].name}`;
  }

  function formatTime(seconds) {
    const safeSeconds = Math.max(0, Math.floor(seconds));
    return `${String(Math.floor(safeSeconds / 60)).padStart(2, "0")}:${String(safeSeconds % 60).padStart(2, "0")}`;
  }

  function updateHud() {
    stageReadout.textContent = `0${state.level} / 02`;
    timeLabel.textContent = state.timeLeft === null ? "ELAPSED" : "TIME LEFT";
    timeReadout.textContent = state.timeLeft === null ? formatTime(state.elapsed) : formatTime(state.timeLeft);
    progressReadout.textContent = `${state.trains.filter((train) => train.arrived).length} / ${state.trains.length}`;
  }

  function start() {
    if (state.status !== "ready" && state.status !== "paused") return;
    const resuming = state.status === "paused";
    unlockAudio();
    state.status = "running";
    state.lastFrame = 0;
    if (resuming) {
      setInstruction("Dispatch resumed. Watch the switches and keep both trains moving safely.");
    } else if (state.level === 1) {
      setInstruction("Watch both trains. Click a junction or use ← → and Space to change the selected route.");
    } else {
      setInstruction("The crossing gives a warning before it closes. Keep both trains clear and reach both stations before time runs out.");
      playTone(330, 0.1, "square");
    }
    syncControls();
  }

  function pause() {
    if (state.status !== "running") return;
    state.status = "paused";
    setInstruction("Dispatch paused. Resume when you are ready; the clock and trains are holding.");
    syncControls();
    draw();
  }

  function retry() {
    reset(state.level);
  }

  function cycleSwitch(nodeId = state.selectedSwitch) {
    if (!Object.prototype.hasOwnProperty.call(state.switches, nodeId)) return;
    const degree = state.network.links[nodeId].length;
    const nextOptions = Math.max(1, degree - 1);
    state.switches[nodeId] = (state.switches[nodeId] + 1) % nextOptions;
    state.selectedSwitch = nodeId;
    state.hintVisible = false;
    state.message = `Junction ${state.network.nodes[nodeId].label} route changed`;
    state.messageTimer = 1.4;
    playTone(480, 0.045, "sine");
    if (state.level === 1 && state.status === "ready" && state.switches.J1 === 0 && state.switches.J3 === 1) {
      setInstruction("Routes are set. Start dispatch to send both trains to their stations.");
    }
    draw();
  }

  function selectNextSwitch(direction) {
    const ids = Object.keys(state.switches);
    let index = ids.indexOf(state.selectedSwitch);
    if (index < 0) index = 0;
    index = (index + direction + ids.length) % ids.length;
    state.selectedSwitch = ids[index];
    state.hintVisible = false;
    draw();
  }

  function neighborsExcept(nodeId, previous) {
    return state.network.links[nodeId].filter((neighbor) => neighbor !== previous);
  }

  function chooseNext(train, nodeId) {
    const choices = neighborsExcept(nodeId, train.previous);
    if (choices.length === 0) return null;
    if (choices.length === 1) return choices[0];
    const index = state.switches[nodeId] % choices.length;
    return choices[index];
  }

  function beginTrain(train) {
    const next = chooseNext(train, train.from);
    if (!next) {
      finish("lost", `Train ${train.label} has no connected rail ahead.`);
      return;
    }
    train.to = next;
    train.progress = 0;
    train.distance = edgeLength(train.from, train.to);
    train.trail.push(train.from);
  }

  function edgeLength(a, b) {
    const pa = position(a);
    const pb = position(b);
    return Math.hypot(pb.x - pa.x, pb.y - pa.y);
  }

  function basePosition(id) {
    return state.network.nodes[id];
  }

  function position(id) {
    const node = basePosition(id);
    if (!node.shift || state.level !== 2) return { x: node.x, y: node.y };
    const shift = node.shift;
    const amount = Math.sin((state.elapsed / shift.period) * Math.PI * 2 + shift.phase) * shift.amount;
    return shift.axis === "x" ? { x: node.x + amount, y: node.y } : { x: node.x, y: node.y + amount };
  }

  function hazardState() {
    const hazard = LEVELS[state.level].hazard;
    if (!hazard) return { phase: "clear", remaining: 0, cycle: 0 };
    const cycleLength = hazard.warning + hazard.active + hazard.recovery;
    const phaseTime = (state.elapsed + hazard.phase) % cycleLength;
    if (phaseTime < hazard.warning) return { phase: "warning", remaining: hazard.warning - phaseTime, cycle: phaseTime };
    if (phaseTime < hazard.warning + hazard.active) {
      return { phase: "active", remaining: hazard.warning + hazard.active - phaseTime, cycle: phaseTime };
    }
    return { phase: "recovery", remaining: cycleLength - phaseTime, cycle: phaseTime };
  }

  function update(delta) {
    let remaining = Math.min(Math.max(delta, 0), 0.5);
    if (state.status !== "running") {
      state.messageTimer = Math.max(0, state.messageTimer - remaining);
      state.invalidTimer = Math.max(0, state.invalidTimer - remaining);
      return;
    }
    while (remaining > 0 && state.status === "running") {
      const step = Math.min(remaining, 0.05);
      updateStep(step);
      remaining -= step;
    }
    updateHud();
  }

  function updateStep(dt) {
    state.messageTimer = Math.max(0, state.messageTimer - dt);
    state.invalidTimer = Math.max(0, state.invalidTimer - dt);
    state.elapsed += dt;
    if (state.timeLeft !== null) {
      state.timeLeft = Math.max(0, state.timeLeft - dt);
      if (state.timeLeft <= 0) {
        finish("lost", "Dispatch window expired before both trains reached their stations.");
        return;
      }
    }
    const hazard = hazardState();
    if (state.level === 2 && hazard.phase === "warning" && state.hazardPhase !== "warning") {
      playTone(330, 0.1, "square");
    }
    state.hazardPhase = hazard.phase;
    state.hazardRemaining = hazard.remaining;

    for (const train of state.trains) {
      if (train.arrived) continue;
      if (train.from === train.to) {
        beginTrain(train);
        if (state.status !== "running") return;
      }
      if (state.level === 2 && (train.to === "J2" || train.from === "J2") && hazard.phase === "active") {
        train.waiting = true;
        continue;
      }
      train.waiting = false;
      train.progress += (100 * dt) / train.distance;
      if (train.progress >= 1) {
        train.previous = train.from;
        train.from = train.to;
        train.progress = 0;
        if (train.from === train.goal) {
          train.arrived = true;
          train.to = train.from;
          train.trail.push(train.from);
          playTone(660, 0.12, "triangle");
        } else {
          beginTrain(train);
          if (state.status !== "running") return;
        }
      }
    }
    if (checkCollision()) {
      finish("lost", "Two trains entered the same section too closely. Retry and reroute the junctions.");
      return;
    }
    if (state.trains.every((train) => train.arrived)) finish("won", "Both trains arrived safely. Network clear.");
  }

  function trainPosition(train) {
    if (train.arrived || train.from === train.to) return position(train.from);
    const a = position(train.from);
    const b = position(train.to);
    return { x: a.x + (b.x - a.x) * train.progress, y: a.y + (b.y - a.y) * train.progress };
  }

  function checkCollision() {
    const [first, second] = state.trains;
    if (!first || !second || first.arrived && second.arrived) return false;
    const a = trainBounds(first);
    const b = trainBounds(second);
    return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
  }

  function trainBounds(train) {
    const p = trainPosition(train);
    const from = position(train.from);
    const to = position(train.to);
    const angle = train.from === train.to ? 0 : Math.atan2(to.y - from.y, to.x - from.x);
    const halfWidth = 19;
    const halfHeight = 13;
    const extentX = Math.abs(Math.cos(angle)) * halfWidth + Math.abs(Math.sin(angle)) * halfHeight;
    const extentY = Math.abs(Math.sin(angle)) * halfWidth + Math.abs(Math.cos(angle)) * halfHeight;
    return { left: p.x - extentX, right: p.x + extentX, top: p.y - extentY, bottom: p.y + extentY };
  }

  function finish(result, reason) {
    if (state.status === "won" || state.status === "lost") return;
    state.status = result;
    state.result = { result, reason };
    state.message = reason;
    state.messageTimer = 0;
    if (result === "won") {
      setInstruction(reason);
      playTone(820, 0.2, "triangle");
    } else {
      setInstruction(`Dispatch failed: ${reason}`);
      playTone(170, 0.24, "sawtooth");
    }
    resultAnnouncement.textContent = reason;
    syncControls();
    updateHud();
  }

  function loop(timestamp) {
    if (!state.lastFrame) state.lastFrame = timestamp;
    const delta = (timestamp - state.lastFrame) / 1000;
    state.lastFrame = timestamp;
    update(delta);
    draw();
    requestAnimationFrame(loop);
  }

  function draw() {
    ctx.clearRect(0, 0, WIDTH, HEIGHT);
    drawBackground();
    drawNetwork();
    drawHazard();
    drawStations();
    drawSwitches();
    drawTrains();
    drawStatus();
  }

  function drawBackground() {
    const backdrop = ctx.createLinearGradient(0, 0, WIDTH, HEIGHT);
    backdrop.addColorStop(0, "#122126");
    backdrop.addColorStop(0.55, "#1c3032");
    backdrop.addColorStop(1, "#142326");
    ctx.fillStyle = backdrop;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    ctx.strokeStyle = "rgba(151, 175, 159, .045)";
    ctx.lineWidth = 1;
    for (let x = 30; x < WIDTH; x += 36) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, HEIGHT); ctx.stroke();
    }
    for (let y = 18; y < HEIGHT; y += 36) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(WIDTH, y); ctx.stroke();
    }
    const mapSurface = ctx.createLinearGradient(30, 60, 930, 500);
    mapSurface.addColorStop(0, "rgba(18, 31, 33, .77)");
    mapSurface.addColorStop(1, "rgba(12, 24, 27, .7)");
    ctx.fillStyle = mapSurface;
    ctx.fillRect(28, 62, WIDTH - 56, HEIGHT - 92);
    drawDistrictBlocks();
    ctx.strokeStyle = "rgba(130, 165, 147, .28)";
    ctx.lineWidth = 1;
    ctx.strokeRect(28.5, 62.5, WIDTH - 57, HEIGHT - 93);
    drawText("NORTH TERMINAL  /  SIGNAL DISTRICT", 48, 88, 11, "#9ab0a5", "left", "600");
    drawText("ROUTE CONTROL  ·  LIVE RAIL MAP", 48, 505, 10, "#7f9990", "left", "500");
  }

  function drawDistrictBlocks() {
    const blocks = [
      [76, 112, 82, 44], [176, 108, 116, 50], [680, 108, 92, 48], [792, 112, 98, 42],
      [71, 351, 40, 43], [745, 345, 126, 40], [279, 458, 93, 26], [514, 458, 124, 26],
      [700, 458, 105, 26]
    ];
    for (const [x, y, width, height] of blocks) {
      ctx.fillStyle = "rgba(68, 91, 79, .16)";
      ctx.fillRect(x, y, width, height);
      ctx.strokeStyle = "rgba(146, 174, 151, .2)";
      ctx.lineWidth = 1;
      ctx.strokeRect(x + .5, y + .5, width - 1, height - 1);
      ctx.fillStyle = "rgba(177, 196, 163, .19)";
      const columns = Math.max(2, Math.floor(width / 18));
      const rows = Math.max(1, Math.floor(height / 16));
      for (let row = 0; row < rows; row++) {
        for (let column = 0; column < columns; column++) {
          ctx.fillRect(x + 7 + column * 16, y + 7 + row * 13, 4, 3);
        }
      }
    }
    ctx.strokeStyle = "rgba(112, 146, 130, .12)";
    ctx.setLineDash([4, 7]);
    ctx.beginPath(); ctx.moveTo(53, 166); ctx.lineTo(907, 166); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(53, 448); ctx.lineTo(907, 448); ctx.stroke();
    ctx.setLineDash([]);
  }

  function drawNetwork() {
    const { nodes, edges } = state.network;
    for (const [from, to] of edges) {
      const a = position(from);
      const b = position(to);
      ctx.lineCap = "round";
      ctx.strokeStyle = COLORS.railEdge;
      ctx.lineWidth = 20;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      drawSleepers(a, b);
      if (state.status === "running") drawRouteGlow(from, to, a, b);
      drawRail(a, b, -5);
      drawRail(a, b, 5);
    }
    for (const id of Object.keys(nodes)) {
      const node = position(id);
      ctx.fillStyle = "rgba(11, 20, 22, .9)";
      ctx.beginPath(); ctx.arc(node.x, node.y, 9, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "#748b7f";
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(node.x, node.y, 6, 0, Math.PI * 2); ctx.stroke();
    }
  }

  function drawRail(a, b, offset) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const length = Math.hypot(dx, dy) || 1;
    const nx = -dy / length * offset;
    const ny = dx / length * offset;
    ctx.lineCap = "round";
    ctx.strokeStyle = "#152124";
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(a.x + nx, a.y + ny); ctx.lineTo(b.x + nx, b.y + ny); ctx.stroke();
    const rail = ctx.createLinearGradient(a.x + nx, a.y + ny - 1, b.x + nx, b.y + ny + 1);
    rail.addColorStop(0, "#657d77");
    rail.addColorStop(.5, "#a9b8a8");
    rail.addColorStop(1, "#617970");
    ctx.strokeStyle = rail;
    ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.moveTo(a.x + nx, a.y + ny); ctx.lineTo(b.x + nx, b.y + ny); ctx.stroke();
    ctx.strokeStyle = "rgba(232, 236, 214, .42)";
    ctx.lineWidth = .7;
    ctx.beginPath(); ctx.moveTo(a.x + nx, a.y + ny - .7); ctx.lineTo(b.x + nx, b.y + ny - .7); ctx.stroke();
  }

  function drawSleepers(a, b) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const length = Math.hypot(dx, dy) || 1;
    const nx = -dy / length;
    const ny = dx / length;
    ctx.lineCap = "round";
    for (let distance = 10; distance < length - 8; distance += 19) {
      const t = distance / length;
      const x = a.x + dx * t;
      const y = a.y + dy * t;
      ctx.beginPath();
      ctx.strokeStyle = "#171f1e";
      ctx.lineWidth = 9;
      ctx.moveTo(x - nx * 9, y - ny * 9); ctx.lineTo(x + nx * 9, y + ny * 9); ctx.stroke();
      ctx.beginPath();
      ctx.strokeStyle = "#615744";
      ctx.lineWidth = 6;
      ctx.moveTo(x - nx * 8, y - ny * 8); ctx.lineTo(x + nx * 8, y + ny * 8); ctx.stroke();
      ctx.beginPath();
      ctx.strokeStyle = "rgba(213, 194, 143, .38)";
      ctx.lineWidth = 1;
      ctx.moveTo(x - nx * 6, y - ny * 6); ctx.lineTo(x + nx * 6, y + ny * 6); ctx.stroke();
    }
  }

  function drawRouteGlow(from, to, a, b) {
    const active = state.trains.some((train) => train.from === from && train.to === to || train.from === to && train.to === from);
    if (!active) return;
    ctx.strokeStyle = "rgba(243, 197, 104, .18)";
    ctx.lineWidth = 14;
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  }

  function drawStations() {
    for (const [id, node] of Object.entries(state.network.nodes)) {
      if (node.kind !== "start" && node.kind !== "goal") continue;
      const p = position(id);
      const isStart = node.kind === "start";
      const train = state.trains.find((candidate) => isStart ? candidate.start === id : candidate.goal === id);
      const arrived = Boolean(train && train.arrived);
      const platformY = p.y < 350 ? p.y + 27 : p.y - 27;
      ctx.fillStyle = "rgba(10, 20, 22, .88)";
      ctx.strokeStyle = "rgba(184, 197, 171, .42)";
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.roundRect(p.x - 26, platformY - 5, 52, 10, 3); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = "rgba(215, 215, 186, .4)";
      ctx.lineWidth = 1;
      for (let mark = -17; mark <= 17; mark += 8) {
        ctx.beginPath(); ctx.moveTo(p.x + mark, platformY - 2); ctx.lineTo(p.x + mark, platformY + 2); ctx.stroke();
      }
      ctx.fillStyle = arrived ? "rgba(167, 212, 136, .22)" : "rgba(13, 23, 26, .96)";
      ctx.strokeStyle = arrived ? COLORS.green : isStart ? "#a4b4a8" : "#e0d9b3";
      ctx.lineWidth = arrived ? 2.4 : 1.6;
      ctx.beginPath(); ctx.arc(p.x, p.y, isStart ? 18 : 19, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = arrived ? COLORS.green : "rgba(226, 232, 210, .78)";
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(p.x, p.y, 13, 0, Math.PI * 2); ctx.stroke();
      if (isStart) {
        drawText("IN", p.x, p.y + 1, 9, "#e8eee1", "center", "700");
      } else {
        ctx.fillStyle = arrived ? COLORS.green : "#e2d9b2";
        ctx.fillRect(p.x - 7, p.y - 2, 14, 4);
        ctx.fillStyle = "#263739";
        ctx.fillRect(p.x - 4, p.y - 1, 8, 2);
      }
      const labelY = isStart ? p.y + 45 : p.y - 42;
      drawPillLabel(node.label, p.x, labelY, 10, arrived ? COLORS.green : "#d0dace");
    }
  }

  function drawPillLabel(text, x, y, size, color) {
    ctx.save();
    ctx.font = `700 ${size}px Consolas, monospace`;
    const width = ctx.measureText(text).width + 16;
    const height = size + 10;
    ctx.fillStyle = "rgba(14, 25, 27, .92)";
    ctx.strokeStyle = "rgba(157, 181, 164, .22)";
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.roundRect(x - width / 2, y - height / 2, width, height, 4); ctx.fill(); ctx.stroke();
    ctx.restore();
    drawText(text, x, y, size, color, "center", "700");
  }

  function drawSwitches() {
    for (const nodeId of Object.keys(state.switches)) {
      const p = position(nodeId);
      const selected = nodeId === state.selectedSwitch;
      const invalid = state.invalidTimer > 0 && selected;
      const hazardActive = state.level === 2 && nodeId === "J2" && hazardState().phase === "active";
      const color = invalid || hazardActive ? COLORS.red : selected ? COLORS.amber : "#9cafa3";
      const routeChoices = state.network.links[nodeId].filter((neighbor) => neighbor !== SWITCH_ENTRIES[nodeId]);
      const route = position(routeChoices[state.switches[nodeId] % routeChoices.length]);
      ctx.strokeStyle = selected ? "rgba(240, 191, 97, .86)" : "rgba(156, 175, 163, .5)";
      ctx.lineWidth = selected ? 5 : 3;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x + (route.x - p.x) * .32, p.y + (route.y - p.y) * .32);
      ctx.stroke();
      ctx.fillStyle = selected ? "rgba(240, 191, 97, .14)" : "rgba(14, 25, 27, .92)";
      ctx.beginPath(); ctx.arc(p.x, p.y, selected ? 21 : 18, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "rgba(17, 29, 32, .94)";
      ctx.strokeStyle = color;
      ctx.lineWidth = selected ? 2.5 : 1.6;
      ctx.beginPath(); ctx.arc(p.x, p.y, selected ? 17 : 14, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      const angle = Math.atan2(route.y - p.y, route.x - p.x);
      ctx.strokeStyle = color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x + Math.cos(angle) * 12, p.y + Math.sin(angle) * 12);
      ctx.stroke();
      ctx.fillStyle = color;
      ctx.beginPath(); ctx.arc(p.x + Math.cos(angle) * 12, p.y + Math.sin(angle) * 12, 3, 0, Math.PI * 2); ctx.fill();
      drawSignal(p.x + 25, p.y - 24, hazardActive ? COLORS.red : state.status === "running" ? COLORS.green : COLORS.amber);
      drawPillLabel(state.network.nodes[nodeId].label, p.x, p.y - 30, 9, selected ? COLORS.amber : "#b4c3b8");
    }
    if (state.hintVisible && state.level === 1 && state.status === "ready") {
      drawPillLabel("CLICK TO ROUTE", position("J1").x, position("J1").y + 48, 8, COLORS.amber);
      drawPillLabel("CLICK TO ROUTE", position("J3").x, position("J3").y + 48, 8, COLORS.teal);
    }
  }

  function drawSignal(x, y, color) {
    ctx.strokeStyle = "#81948a";
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x, y + 9); ctx.lineTo(x, y + 20); ctx.stroke();
    ctx.fillStyle = "#111d20";
    ctx.strokeStyle = "#81948a";
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.roundRect(x - 5, y - 9, 10, 19, 3); ctx.fill(); ctx.stroke();
    ctx.fillStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = 7;
    ctx.beginPath(); ctx.arc(x, y - 3, 2.5, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#52625c";
    ctx.beginPath(); ctx.arc(x, y + 4, 2, 0, Math.PI * 2); ctx.fill();
  }

  function drawHazard() {
    if (state.level !== 2) return;
    const p = position("J2");
    const hazard = hazardState();
    const color = hazard.phase === "active" ? COLORS.red : hazard.phase === "warning" ? COLORS.amber : COLORS.green;
    ctx.save();
    ctx.setLineDash(hazard.phase === "active" ? [] : [5, 5]);
    ctx.strokeStyle = color;
    ctx.globalAlpha = hazard.phase === "recovery" ? .55 : .9;
    ctx.lineWidth = hazard.phase === "active" ? 4 : 2;
    ctx.beginPath(); ctx.arc(p.x, p.y, 34, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
    const label = hazard.phase === "active" ? "CLOSED" : hazard.phase === "warning" ? "CLOSING" : "OPEN";
    drawPillLabel(`${label} · ${hazard.remaining.toFixed(1)}s`, p.x, p.y + 53, 10, color);
  }

  function drawTrains() {
    for (const train of state.trains) {
      const p = trainPosition(train);
      const isMoving = !train.arrived && state.status === "running";
      ctx.save();
      if (isMoving && !state.reduceMotion) {
        ctx.fillStyle = `${train.color}20`;
        ctx.beginPath(); ctx.arc(p.x, p.y, 25, 0, Math.PI * 2); ctx.fill();
      }
      ctx.translate(p.x, p.y);
      const next = position(train.to);
      const current = position(train.from);
      const angle = Math.atan2(next.y - current.y, next.x - current.x);
      ctx.rotate(train.from === train.to ? 0 : angle);
      ctx.fillStyle = "rgba(0, 0, 0, .45)";
      ctx.beginPath(); ctx.ellipse(0, 10, 20, 7, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#10191b";
      for (const wheelX of [-11, 7]) {
        for (const wheelY of [-9, 9]) {
          ctx.beginPath(); ctx.arc(wheelX, wheelY, 4, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = "#85958a";
          ctx.lineWidth = 1;
          ctx.stroke();
          ctx.fillStyle = "#53645f";
          ctx.beginPath(); ctx.arc(wheelX, wheelY, 1.4, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = "#10191b";
        }
      }
      const body = ctx.createLinearGradient(0, -9, 0, 9);
      body.addColorStop(0, train.color);
      body.addColorStop(.42, train.color);
      body.addColorStop(1, "#6c7163");
      ctx.fillStyle = body;
      ctx.strokeStyle = "#172326";
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.roundRect(-18, -8, 36, 16, 4); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#17282b";
      ctx.beginPath(); ctx.roundRect(-13, -7, 10, 14, 2); ctx.fill();
      ctx.fillStyle = "#a9d8d0";
      ctx.beginPath(); ctx.roundRect(-11, -5, 6, 5, 1); ctx.fill();
      ctx.fillStyle = "rgba(29, 47, 47, .75)";
      ctx.fillRect(-2, -6, 2, 12);
      ctx.fillRect(3, -5, 1, 10);
      ctx.fillStyle = "#263739";
      ctx.fillRect(12, -5, 3, 10);
      ctx.fillStyle = "#fff1bd";
      ctx.shadowColor = "#fff1bd";
      ctx.shadowBlur = 7;
      ctx.beginPath(); ctx.arc(17, 0, 2, 0, Math.PI * 2); ctx.fill();
      ctx.shadowBlur = 0;
      ctx.restore();
      drawPillLabel(train.label, p.x, p.y + 29, 9, train.color);
      if (train.waiting) drawPillLabel("HOLD", p.x, p.y - 25, 9, COLORS.red);
      if (train.arrived) {
        ctx.strokeStyle = COLORS.green;
        ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.arc(p.x, p.y, 28, 0, Math.PI * 2); ctx.stroke();
      }
    }
  }

  function drawStatus() {
    if (state.status === "won" || state.status === "lost") {
      const resultColor = state.status === "won" ? COLORS.green : COLORS.red;
      const panel = ctx.createLinearGradient(230, 210, 730, 330);
      panel.addColorStop(0, "rgba(25, 41, 43, .97)");
      panel.addColorStop(1, "rgba(12, 23, 26, .97)");
      ctx.fillStyle = panel;
      ctx.strokeStyle = resultColor;
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.roundRect(230, 204, 500, 132, 12); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "rgba(255,255,255,.025)";
      ctx.fillRect(244, 216, 472, 1);
      ctx.strokeStyle = resultColor;
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(273, 247, 13, 0, Math.PI * 2); ctx.stroke();
      if (state.status === "won") {
        ctx.beginPath(); ctx.moveTo(266, 247); ctx.lineTo(271, 252); ctx.lineTo(280, 241); ctx.stroke();
      } else {
        ctx.beginPath(); ctx.moveTo(267, 241); ctx.lineTo(279, 253); ctx.moveTo(279, 241); ctx.lineTo(267, 253); ctx.stroke();
      }
      drawText(state.status === "won" ? "NETWORK CLEAR" : "DISPATCH FAILED", 495, 247, 21, resultColor, "center", "700");
      for (const [index, line] of wrapText(state.result.reason, 68).entries()) {
        drawText(line, WIDTH / 2, 284 + index * 16, 11, COLORS.text, "center", "500");
      }
    } else if (state.status === "ready") {
      drawText("ROUTE SMART  ·  WATCH THE SIGNALS  ·  BRING EVERY TRAIN HOME", WIDTH / 2, 486, 11, "#b2c2b5", "center", "600");
    } else if (state.status === "running" && state.messageTimer > 0) {
      drawPillLabel(state.message, WIDTH / 2, 486, 10, COLORS.amber);
    } else if (state.status === "paused") {
      drawPillLabel("DISPATCH PAUSED", WIDTH / 2, 486, 11, COLORS.amber);
    }
  }

  function drawText(text, x, y, size, color, align = "left", weight = "400") {
    ctx.fillStyle = color;
    ctx.font = `${weight} ${size}px "DM Mono", Consolas, monospace`;
    ctx.textAlign = align;
    ctx.textBaseline = "middle";
    ctx.fillText(text, x, y);
  }

  function wrapText(text, maxLength) {
    const lines = [];
    let line = "";
    for (const word of text.split(/\s+/)) {
      const candidate = line ? `${line} ${word}` : word;
      if (candidate.length > maxLength && line) {
        lines.push(line);
        line = word;
      } else {
        line = candidate;
      }
    }
    if (line) lines.push(line);
    return lines;
  }

  function canvasPoint(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * WIDTH,
      y: ((event.clientY - rect.top) / rect.height) * HEIGHT
    };
  }

  function handleCanvasClick(event) {
    const point = canvasPoint(event);
    const switchIds = Object.keys(state.switches);
    let closest = null;
    let distance = 28;
    for (const id of switchIds) {
      const p = position(id);
      const nextDistance = Math.hypot(point.x - p.x, point.y - p.y);
      if (nextDistance < distance) {
        closest = id;
        distance = nextDistance;
      }
    }
    if (!closest || state.status === "won" || state.status === "lost") {
      state.invalidTimer = .18;
      draw();
      return;
    }
    cycleSwitch(closest);
  }

  function handleKeyDown(event) {
    const key = event.key.toLowerCase();
    if (["arrowleft", "arrowright", " ", "r", "p"].includes(key)) event.preventDefault();
    if (state.heldKeys.has(key)) return;
    state.heldKeys.add(key);
    if (key === "r") retry();
    else if (key === "p" && state.status === "running") pause();
    else if (key === "p" && state.status === "paused") start();
    else if (key === "arrowleft") selectNextSwitch(-1);
    else if (key === "arrowright") selectNextSwitch(1);
    else if (key === " " && state.status !== "won" && state.status !== "lost") cycleSwitch();
  }

  function unlockAudio() {
    if (state.muted || state.audio) return;
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    state.audio = new AudioContext();
    if (state.audio.state === "suspended") state.audio.resume();
  }

  function playTone(frequency, duration, type) {
    if (state.muted || !state.audio) return;
    const oscillator = state.audio.createOscillator();
    const gain = state.audio.createGain();
    oscillator.type = type;
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(.035, state.audio.currentTime);
    gain.gain.exponentialRampToValueAtTime(.001, state.audio.currentTime + duration);
    oscillator.connect(gain);
    gain.connect(state.audio.destination);
    oscillator.start();
    oscillator.stop(state.audio.currentTime + duration);
  }

  function toggleMute() {
    state.muted = !state.muted;
    muteButton.textContent = state.muted ? "Sound off" : "Sound on";
    muteButton.setAttribute("aria-pressed", String(state.muted));
    updateSettingsButtons();
    if (!state.muted) unlockAudio();
  }

  function toggleReducedMotion() {
    state.reduceMotion = !state.reduceMotion;
    updateSettingsButtons();
    draw();
  }

  startButton.addEventListener("click", start);
  menuStartTab.addEventListener("click", () => showMenuPanel("start"));
  menuLevelsTab.addEventListener("click", () => showMenuPanel("levels"));
  menuSettingsTab.addEventListener("click", () => showMenuPanel("settings"));
  menuSoundTab.addEventListener("click", () => showMenuPanel("sound"));
  menuHowToTab.addEventListener("click", () => showMenuPanel("howto"));
  homeSelectLevelButton.addEventListener("click", () => showMenuPanel("levels"));
  for (const button of levelChoiceButtons) {
    button.addEventListener("click", () => selectMenuLevel(Number(button.dataset.level)));
  }
  menuPlayButton.addEventListener("click", enterGame);
  levelsPlayButton.addEventListener("click", enterGame);
  menuSoundButton.addEventListener("click", toggleMute);
  menuMotionButton.addEventListener("click", toggleReducedMotion);
  hintButton.addEventListener("click", toggleHint);
  pauseButton.addEventListener("click", pause);
  nextButton.addEventListener("click", () => reset(2));
  playAgainButton.addEventListener("click", () => reset(1));
  retryButton.addEventListener("click", retry);
  muteButton.addEventListener("click", toggleMute);
  canvas.addEventListener("click", handleCanvasClick);
  window.addEventListener("keydown", handleKeyDown);
  window.addEventListener("keyup", (event) => state.heldKeys.delete(event.key.toLowerCase()));
  window.addEventListener("blur", () => state.heldKeys.clear());
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) state.heldKeys.clear();
  });
  reset(1);
  requestAnimationFrame(loop);
})();
