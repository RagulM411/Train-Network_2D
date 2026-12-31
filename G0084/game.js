(() => {
  "use strict";

  const WIDTH = 960;
  const HEIGHT = 540;
  const SWITCH_ENTRIES = { J1: "a1", J2: "x1", J3: "b1" };
  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");
  const instruction = document.getElementById("instruction");
  const stageReadout = document.getElementById("stage-readout");
  const timeReadout = document.getElementById("time-readout");
  const progressReadout = document.getElementById("progress-readout");
  const resultAnnouncement = document.getElementById("result-announcement");
  const levelTag = document.getElementById("level-tag");
  const startButton = document.getElementById("start-button");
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

  function syncControls() {
    startButton.hidden = !(state.status === "ready" || state.status === "paused");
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
    timeReadout.textContent = state.timeLeft === null ? formatTime(state.elapsed) : formatTime(state.timeLeft);
    progressReadout.textContent = `${state.trains.filter((train) => train.arrived).length} / ${state.trains.length}`;
  }

  function start() {
    if (state.status !== "ready" && state.status !== "paused") return;
    unlockAudio();
    state.status = "running";
    state.lastFrame = 0;
    if (state.level === 1) {
      setInstruction("Watch both trains. Click a junction or use ← → and Space to change the selected route.");
    } else {
      setInstruction("The crossing gives a warning before it closes. Keep both trains clear and reach both stations before time runs out.");
      playTone(330, 0.1, "square");
    }
    syncControls();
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
    const halfWidth = 14;
    const halfHeight = 9;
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
    ctx.fillStyle = COLORS.background;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    ctx.strokeStyle = COLORS.grid;
    ctx.lineWidth = 1;
    for (let x = 35; x < WIDTH; x += 32) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, HEIGHT); ctx.stroke();
    }
    for (let y = 18; y < HEIGHT; y += 32) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(WIDTH, y); ctx.stroke();
    }
    ctx.fillStyle = "rgba(15, 26, 29, .45)";
    ctx.fillRect(28, 62, WIDTH - 56, HEIGHT - 92);
    ctx.strokeStyle = "rgba(111, 143, 132, .18)";
    ctx.strokeRect(28.5, 62.5, WIDTH - 57, HEIGHT - 93);
    drawText("SIGNAL DISTRICT  /  NORTH TERMINAL", 48, 88, 9, COLORS.muted, "left", "500");
    drawText("TRACK CONTROL", 48, 505, 9, COLORS.muted, "left", "500");
  }

  function drawNetwork() {
    const { nodes, edges } = state.network;
    for (const [from, to] of edges) {
      const a = position(from);
      const b = position(to);
      ctx.lineCap = "round";
      ctx.strokeStyle = COLORS.railEdge;
      ctx.lineWidth = 13;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      ctx.strokeStyle = COLORS.rail;
      ctx.lineWidth = 6;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      drawSleepers(a, b);
      if (state.status === "running") drawRouteGlow(from, to, a, b);
    }
    for (const id of Object.keys(nodes)) {
      const node = position(id);
      ctx.fillStyle = "#18272b";
      ctx.beginPath(); ctx.arc(node.x, node.y, 7, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "#78908a";
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(node.x, node.y, 5, 0, Math.PI * 2); ctx.stroke();
    }
  }

  function drawSleepers(a, b) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const length = Math.hypot(dx, dy);
    const count = Math.floor(length / 18);
    ctx.strokeStyle = "rgba(190, 196, 171, .42)";
    ctx.lineWidth = 2;
    for (let i = 1; i < count; i++) {
      const t = i / count;
      const x = a.x + dx * t;
      const y = a.y + dy * t;
      ctx.beginPath();
      if (Math.abs(dx) > Math.abs(dy)) {
        ctx.moveTo(x, y - 6); ctx.lineTo(x, y + 6);
      } else {
        ctx.moveTo(x - 6, y); ctx.lineTo(x + 6, y);
      }
      ctx.stroke();
    }
  }

  function drawRouteGlow(from, to, a, b) {
    const active = state.trains.some((train) => train.from === from && train.to === to || train.from === to && train.to === from);
    if (!active) return;
    ctx.strokeStyle = "rgba(243, 197, 104, .28)";
    ctx.lineWidth = 12;
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  }

  function drawStations() {
    for (const [id, node] of Object.entries(state.network.nodes)) {
      if (node.kind !== "start" && node.kind !== "goal") continue;
      const p = position(id);
      const isStart = node.kind === "start";
      const train = state.trains.find((candidate) => isStart ? candidate.start === id : candidate.goal === id);
      const arrived = Boolean(train && train.arrived);
      ctx.fillStyle = arrived ? "rgba(167, 212, 136, .18)" : "rgba(13, 23, 26, .9)";
      ctx.strokeStyle = arrived ? COLORS.green : isStart ? "#a4b4a8" : "#e0d9b3";
      ctx.lineWidth = arrived ? 2 : 1.4;
      ctx.beginPath(); ctx.arc(p.x, p.y, isStart ? 17 : 18, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      if (isStart) {
        drawText("IN", p.x, p.y + 3, 8, "#dce6dc", "center", "500");
      } else {
        ctx.strokeStyle = arrived ? COLORS.green : "#e9e5cb";
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(p.x, p.y, 9, Math.PI * .18, Math.PI * .82); ctx.stroke();
        ctx.beginPath(); ctx.arc(p.x, p.y, 9, Math.PI * 1.18, Math.PI * 1.82); ctx.stroke();
      }
      drawText(node.label, p.x, p.y + (isStart ? 34 : -27), 9, arrived ? COLORS.green : "#bdc9bc", "center", "500");
    }
  }

  function drawSwitches() {
    for (const nodeId of Object.keys(state.switches)) {
      const p = position(nodeId);
      const selected = nodeId === state.selectedSwitch;
      const invalid = state.invalidTimer > 0 && selected;
      const color = invalid ? COLORS.red : selected ? COLORS.amber : "#9cafa3";
      const routeChoices = state.network.links[nodeId].filter((neighbor) => neighbor !== SWITCH_ENTRIES[nodeId]);
      const route = position(routeChoices[state.switches[nodeId] % routeChoices.length]);
      ctx.strokeStyle = selected ? "rgba(240, 191, 97, .86)" : "rgba(156, 175, 163, .5)";
      ctx.lineWidth = selected ? 4 : 2;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x + (route.x - p.x) * .32, p.y + (route.y - p.y) * .32);
      ctx.stroke();
      ctx.fillStyle = "rgba(17, 29, 32, .94)";
      ctx.strokeStyle = color;
      ctx.lineWidth = selected ? 2.5 : 1.4;
      ctx.beginPath(); ctx.arc(p.x, p.y, selected ? 16 : 13, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      const angle = (state.switches[nodeId] * Math.PI * 2) / Math.max(2, state.network.links[nodeId].length - 1) - Math.PI / 2;
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x + Math.cos(angle) * 9, p.y + Math.sin(angle) * 9);
      ctx.stroke();
      ctx.fillStyle = color;
      ctx.beginPath(); ctx.arc(p.x, p.y, 3, 0, Math.PI * 2); ctx.fill();
      drawText(state.network.nodes[nodeId].label, p.x, p.y - 23, 8, selected ? COLORS.amber : COLORS.muted, "center", "500");
    }
    if (state.hintVisible && state.level === 1 && state.status === "ready") {
      drawText("CLICK TO SET", position("J1").x, position("J1").y + 43, 9, COLORS.amber, "center", "500");
      drawText("CLICK TO SET", position("J3").x, position("J3").y + 40, 9, COLORS.teal, "center", "500");
    }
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
    ctx.beginPath(); ctx.arc(p.x, p.y, 29, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
    const label = hazard.phase === "active" ? "CLOSED" : hazard.phase === "warning" ? "CLOSING" : "OPEN";
    drawText(`${label}  ${hazard.remaining.toFixed(1)}s`, p.x, p.y + 46, 9, color, "center", "500");
  }

  function drawTrains() {
    for (const train of state.trains) {
      const p = trainPosition(train);
      const isMoving = !train.arrived && state.status === "running";
      ctx.save();
      if (isMoving && !reducedMotion.matches) {
        ctx.fillStyle = `${train.color}25`;
        ctx.beginPath(); ctx.arc(p.x, p.y, 19, 0, Math.PI * 2); ctx.fill();
      }
      ctx.translate(p.x, p.y);
      const next = position(train.to);
      const current = position(train.from);
      const angle = Math.atan2(next.y - current.y, next.x - current.x);
      ctx.rotate(train.from === train.to ? 0 : angle);
      ctx.fillStyle = "#122126";
      ctx.strokeStyle = train.color;
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.roundRect(-14, -9, 28, 18, 5); ctx.fill(); ctx.stroke();
      ctx.fillStyle = train.color;
      ctx.fillRect(-6, -6, 12, 12);
      ctx.fillStyle = "#16262b";
      ctx.fillRect(8, -4, 3, 8);
      ctx.restore();
      drawText(train.label, p.x, p.y + 27, 8, train.color, "center", "500");
      if (train.waiting) drawText("HOLD", p.x, p.y - 22, 8, COLORS.red, "center", "500");
      if (train.arrived) {
        ctx.strokeStyle = COLORS.green;
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(p.x, p.y, 24, 0, Math.PI * 2); ctx.stroke();
      }
    }
  }

  function drawStatus() {
    if (state.status === "won" || state.status === "lost") {
      ctx.fillStyle = "rgba(10, 18, 20, .84)";
      ctx.fillRect(270, 216, 420, 108);
      ctx.strokeStyle = state.status === "won" ? COLORS.green : COLORS.red;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(270.5, 216.5, 419, 107);
      drawText(state.status === "won" ? "NETWORK CLEAR" : "DISPATCH FAILED", WIDTH / 2, 246, 19, state.status === "won" ? COLORS.green : COLORS.red, "center", "700");
      for (const [index, line] of wrapText(state.result.reason, 64).entries()) {
        drawText(line, WIDTH / 2, 278 + index * 14, 9, COLORS.text, "center", "400");
      }
    } else if (state.status === "ready") {
      drawText("PLAN ROUTES  /  PREVENT COLLISIONS  /  KEEP ON TIME", WIDTH / 2, 480, 10, "#9cb0a6", "center", "500");
    } else if (state.status === "running" && state.messageTimer > 0) {
      drawText(state.message, WIDTH / 2, 477, 10, COLORS.amber, "center", "500");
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
    if (["arrowleft", "arrowright", " ", "r"].includes(key)) event.preventDefault();
    if (state.heldKeys.has(key) && key !== "r") return;
    state.heldKeys.add(key);
    if (key === "r") retry();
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
    if (!state.muted) unlockAudio();
  }

  startButton.addEventListener("click", start);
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
