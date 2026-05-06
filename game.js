(() => {
  "use strict";

  const canvas = document.getElementById("game");
  /** @type {CanvasRenderingContext2D} */
  const ctx = canvas.getContext("2d");

  const ui = {
    hudTitle: document.getElementById("hudTitle"),
    scoreLabel: document.getElementById("scoreLabel"),
    score: document.getElementById("score"),
    best: document.getElementById("best"),
    help: document.getElementById("helpText"),
    overlay: document.getElementById("overlay"),
    overlayTitle: document.getElementById("overlayTitle"),
    overlayLine1: document.getElementById("overlayLine1"),
    overlayLine2: document.getElementById("overlayLine2"),
    gameList: document.getElementById("gameList"),
    primaryBtn: document.getElementById("primaryBtn"),
    backBtn: document.getElementById("backBtn"),
  };

  const gameButtons = Array.from(
    ui.gameList?.querySelectorAll("button[data-game]") ?? []
  );

  // Logical resolution (canvas width/height attributes). We render in this coordinate space.
  const W = canvas.width;
  const H = canvas.height;

  const storage = {
    getBest(gameId) {
      const raw = localStorage.getItem(`arcade_best_${gameId}`);
      const n = raw == null ? 0 : Number(raw);
      return Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0;
    },
    setBest(gameId, value) {
      localStorage.setItem(`arcade_best_${gameId}`, String(Math.floor(value)));
    },
  };

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  function rand(min, max) {
    return min + Math.random() * (max - min);
  }

  function randInt(min, maxInclusive) {
    return Math.floor(min + Math.random() * (maxInclusive - min + 1));
  }

  function aabb(a, b) {
    return (
      a.x < b.x + b.w &&
      a.x + a.w > b.x &&
      a.y < b.y + b.h &&
      a.y + a.h > b.y
    );
  }

  function roundRect(c, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + rr, y);
    c.arcTo(x + w, y, x + w, y + h, rr);
    c.arcTo(x + w, y + h, x, y + h, rr);
    c.arcTo(x, y + h, x, y, rr);
    c.arcTo(x, y, x + w, y, rr);
    c.closePath();
  }

  function circleRectCollide(cx, cy, r, rx, ry, rw, rh) {
    const closestX = clamp(cx, rx, rx + rw);
    const closestY = clamp(cy, ry, ry + rh);
    const dx = cx - closestX;
    const dy = cy - closestY;
    return dx * dx + dy * dy <= r * r;
  }

  function getPointerPos(e) {
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * W;
    const y = ((e.clientY - rect.top) / rect.height) * H;
    return { x, y };
  }

  function setOverlay({ title, line1, line2, primaryText }) {
    if (!ui.overlay) return;
    ui.overlay.hidden = false;

    if (ui.overlayTitle && title != null) ui.overlayTitle.textContent = title;
    if (ui.overlayLine1 && line1 != null) ui.overlayLine1.textContent = line1;
    if (ui.overlayLine2 && line2 != null) ui.overlayLine2.textContent = line2;

    if (ui.primaryBtn && primaryText != null) ui.primaryBtn.textContent = primaryText;
  }

  function setGameButtonPressed(gameId) {
    for (const btn of gameButtons) {
      const pressed = btn.dataset.game === gameId;
      btn.setAttribute("aria-pressed", pressed ? "true" : "false");
    }
  }

  function drawBackground() {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, "#10142a");
    g.addColorStop(1, "#0a0d1a");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    ctx.globalAlpha = 0.18;
    ctx.strokeStyle = "#8aa0ff";
    ctx.lineWidth = 2;
    for (let i = 0; i < 8; i++) {
      const y = 60 + i * 34;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function createRunner() {
    const GROUND_Y = Math.round(H * 0.82);

    const state = {
      running: false,
      over: false,
      score: 0,
      speed: 420,
    };

    const player = {
      x: Math.round(W * 0.18),
      y: GROUND_Y,
      w: 40,
      h: 48,
      vy: 0,
      onGround: true,
    };

    /** @type {{x:number,y:number,w:number,h:number}[]} */
    let obstacles = [];
    let spawnTimer = 0;

    function reset() {
      state.running = false;
      state.over = false;
      state.score = 0;
      state.speed = 420;

      player.y = GROUND_Y;
      player.vy = 0;
      player.onGround = true;

      obstacles = [];
      spawnTimer = 0;
    }

    function start() {
      state.running = true;
    }

    function jump() {
      if (!state.running || state.over) return;
      if (!player.onGround) return;
      player.vy = -820;
      player.onGround = false;
    }

    function primaryAction() {
      if (!state.running) start();
      jump();
    }

    function spawnObstacle() {
      const w = randInt(24, 44);
      const h = randInt(26, 68);
      obstacles.push({ x: W + 20, y: GROUND_Y - h, w, h });
    }

    function update(dt) {
      if (!state.running || state.over) return;

      state.speed += dt * 10;
      state.score += dt * (state.speed / 140);

      const gravity = 2200;
      player.vy += gravity * dt;
      player.y += player.vy * dt;

      if (player.y >= GROUND_Y) {
        player.y = GROUND_Y;
        player.vy = 0;
        player.onGround = true;
      }

      spawnTimer -= dt;
      if (spawnTimer <= 0) {
        spawnObstacle();
        const base = 1.05;
        const speedFactor = Math.max(0.55, 420 / state.speed);
        spawnTimer = base * rand(0.65, 1.4) * speedFactor;
      }

      const dx = state.speed * dt;
      for (const ob of obstacles) ob.x -= dx;
      obstacles = obstacles.filter((ob) => ob.x + ob.w > -30);

      const p = { x: player.x, y: player.y - player.h, w: player.w, h: player.h };
      for (const ob of obstacles) {
        if (aabb(p, ob)) {
          state.over = true;
          state.running = false;
          break;
        }
      }
    }

    function draw() {
      drawBackground();

      ctx.fillStyle = "#151a33";
      ctx.fillRect(0, GROUND_Y, W, H - GROUND_Y);
      ctx.fillStyle = "#243066";
      ctx.fillRect(0, GROUND_Y, W, 6);

      ctx.fillStyle = "#ffb86b";
      for (const ob of obstacles) {
        roundRect(ctx, ob.x, ob.y, ob.w, ob.h, 7);
        ctx.fill();
      }

      const px = player.x;
      const py = player.y - player.h;
      ctx.fillStyle = "#7aa2ff";
      roundRect(ctx, px, py, player.w, player.h, 10);
      ctx.fill();

      ctx.fillStyle = "rgba(0,0,0,0.35)";
      ctx.fillRect(px + player.w - 14, py + 12, 6, 6);
    }

    return {
      id: "runner",
      name: "Runner",
      scoreLabel: "Score",
      help: "Runner: Space/Klick/Touch = springen · R = Neustart · Esc = Menü",
      reset,
      start,
      update,
      draw,
      primaryAction,
      getScore: () => Math.floor(state.score),
      isOver: () => state.over,
      getEndTitle: () => "Game Over",
      onKeyDown(e) {
        if (e.code === "Space") {
          e.preventDefault();
          primaryAction();
        }
      },
      onPointerDown() {
        primaryAction();
      },
    };
  }

  function createSnake() {
    const state = {
      running: false,
      over: false,
      acc: 0,
      tick: 0.13,
      score: 0,
      win: false,
    };

    const cell = 24;
    const cols = Math.max(14, Math.floor((W - 90) / cell));
    const rows = Math.max(10, Math.floor((H - 90) / cell));
    const boardW = cols * cell;
    const boardH = rows * cell;
    const ox = Math.floor((W - boardW) / 2);
    const oy = Math.floor((H - boardH) / 2);

    /** @type {{x:number,y:number}[]} */
    let snake = [];
    let dir = { x: 1, y: 0 };
    let nextDir = { x: 1, y: 0 };
    let food = { x: 0, y: 0 };

    let touchStart = null;

    function equals(a, b) {
      return a.x === b.x && a.y === b.y;
    }

    function inSnake(cellPos) {
      return snake.some((s) => s.x === cellPos.x && s.y === cellPos.y);
    }

    function placeFood() {
      for (let tries = 0; tries < 1000; tries++) {
        const p = { x: randInt(0, cols - 1), y: randInt(0, rows - 1) };
        if (!inSnake(p)) {
          food = p;
          return;
        }
      }
      state.win = true;
      state.over = true;
      state.running = false;
    }

    function reset() {
      state.running = false;
      state.over = false;
      state.acc = 0;
      state.tick = 0.13;
      state.score = 0;
      state.win = false;

      const startX = Math.floor(cols / 2);
      const startY = Math.floor(rows / 2);
      snake = [
        { x: startX, y: startY },
        { x: startX - 1, y: startY },
        { x: startX - 2, y: startY },
        { x: startX - 3, y: startY },
      ];
      dir = { x: 1, y: 0 };
      nextDir = { x: 1, y: 0 };
      placeFood();
    }

    function start() {
      state.running = true;
    }

    function primaryAction() {
      if (!state.running) start();
    }

    function setDir(nx, ny) {
      // prevent reversing
      if (dir.x + nx === 0 && dir.y + ny === 0) return;
      nextDir = { x: nx, y: ny };
    }

    function step() {
      dir = nextDir;

      const head = snake[0];
      const newHead = { x: head.x + dir.x, y: head.y + dir.y };

      if (newHead.x < 0 || newHead.x >= cols || newHead.y < 0 || newHead.y >= rows) {
        state.over = true;
        state.running = false;
        return;
      }

      if (inSnake(newHead)) {
        state.over = true;
        state.running = false;
        return;
      }

      snake.unshift(newHead);
      if (equals(newHead, food)) {
        state.score += 1;
        state.tick = Math.max(0.06, 0.13 - state.score * 0.0022);
        placeFood();
      } else {
        snake.pop();
      }
    }

    function update(dt) {
      if (!state.running || state.over) return;
      state.acc += dt;
      while (state.acc >= state.tick) {
        state.acc -= state.tick;
        step();
        if (state.over) break;
      }
    }

    function draw() {
      drawBackground();

      // Board
      ctx.fillStyle = "rgba(255,255,255,0.05)";
      roundRect(ctx, ox - 10, oy - 10, boardW + 20, boardH + 20, 14);
      ctx.fill();

      ctx.fillStyle = "rgba(0,0,0,0.24)";
      ctx.fillRect(ox, oy, boardW, boardH);

      // Food
      ctx.fillStyle = "#ffb86b";
      ctx.beginPath();
      ctx.arc(
        ox + food.x * cell + cell / 2,
        oy + food.y * cell + cell / 2,
        cell * 0.34,
        0,
        Math.PI * 2
      );
      ctx.fill();

      // Snake
      for (let i = snake.length - 1; i >= 0; i--) {
        const s = snake[i];
        const x = ox + s.x * cell;
        const y = oy + s.y * cell;
        ctx.fillStyle = i === 0 ? "#7aa2ff" : "rgba(122,162,255,0.82)";
        roundRect(ctx, x + 2, y + 2, cell - 4, cell - 4, 8);
        ctx.fill();
      }

      // Frame
      ctx.strokeStyle = "rgba(255,255,255,0.10)";
      ctx.lineWidth = 2;
      roundRect(ctx, ox - 10, oy - 10, boardW + 20, boardH + 20, 14);
      ctx.stroke();
    }

    function onKeyDown(e) {
      if (e.code === "Space") {
        e.preventDefault();
        primaryAction();
        return;
      }
      const k = e.code;
      if (k === "ArrowUp" || k === "KeyW") {
        e.preventDefault();
        setDir(0, -1);
      } else if (k === "ArrowDown" || k === "KeyS") {
        e.preventDefault();
        setDir(0, 1);
      } else if (k === "ArrowLeft" || k === "KeyA") {
        e.preventDefault();
        setDir(-1, 0);
      } else if (k === "ArrowRight" || k === "KeyD") {
        e.preventDefault();
        setDir(1, 0);
      }
    }

    function onPointerDown(pos) {
      primaryAction();
      touchStart = pos;
    }

    function onPointerUp(pos) {
      if (!touchStart) return;
      const dx = pos.x - touchStart.x;
      const dy = pos.y - touchStart.y;
      touchStart = null;
      if (Math.abs(dx) < 18 && Math.abs(dy) < 18) return;
      if (Math.abs(dx) > Math.abs(dy)) {
        setDir(dx > 0 ? 1 : -1, 0);
      } else {
        setDir(0, dy > 0 ? 1 : -1);
      }
    }

    return {
      id: "snake",
      name: "Snake",
      scoreLabel: "Score",
      help: "Snake: Pfeile/WASD oder Swipe · Space = Start · R = Neustart · Esc = Menü",
      reset,
      start,
      update,
      draw,
      primaryAction,
      getScore: () => state.score,
      isOver: () => state.over,
      getEndTitle: () => (state.win ? "Gewonnen!" : "Game Over"),
      onKeyDown,
      onPointerDown,
      onPointerUp,
    };
  }

  function createFlappy() {
    const state = {
      running: false,
      over: false,
      score: 0,
    };

    const bird = {
      x: Math.round(W * 0.27),
      y: Math.round(H * 0.45),
      r: 14,
      vy: 0,
    };

    /** @type {{x:number,gapY:number,scored:boolean}[]} */
    let pipes = [];
    let spawnTimer = 0;

    function reset() {
      state.running = false;
      state.over = false;
      state.score = 0;
      bird.y = Math.round(H * 0.45);
      bird.vy = 0;
      pipes = [];
      spawnTimer = 0.65;
    }

    function start() {
      state.running = true;
    }

    function flap() {
      bird.vy = -520;
    }

    function primaryAction() {
      if (!state.running) start();
      flap();
    }

    function spawnPipe() {
      const gap = 140;
      const margin = 54;
      const gapY = randInt(margin, H - margin - gap);
      pipes.push({ x: W + 40, gapY, scored: false });
    }

    function update(dt) {
      if (!state.running || state.over) return;

      const gravity = 1400;
      const speed = 260 + state.score * 8;
      const gap = 140;
      const pipeW = 72;

      spawnTimer -= dt;
      if (spawnTimer <= 0) {
        spawnPipe();
        spawnTimer = Math.max(0.85, 1.25 - state.score * 0.01);
      }

      bird.vy += gravity * dt;
      bird.y += bird.vy * dt;

      for (const p of pipes) p.x -= speed * dt;
      pipes = pipes.filter((p) => p.x + pipeW > -40);

      if (bird.y - bird.r < 0 || bird.y + bird.r > H) {
        state.over = true;
        state.running = false;
        return;
      }

      for (const p of pipes) {
        const topRect = { x: p.x, y: 0, w: pipeW, h: p.gapY };
        const botRect = { x: p.x, y: p.gapY + gap, w: pipeW, h: H - (p.gapY + gap) };
        const hitTop = circleRectCollide(bird.x, bird.y, bird.r, topRect.x, topRect.y, topRect.w, topRect.h);
        const hitBot = circleRectCollide(bird.x, bird.y, bird.r, botRect.x, botRect.y, botRect.w, botRect.h);
        if (hitTop || hitBot) {
          state.over = true;
          state.running = false;
          return;
        }

        if (!p.scored && p.x + pipeW < bird.x) {
          p.scored = true;
          state.score += 1;
        }
      }
    }

    function draw() {
      // Sky
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, "#0f1a3a");
      g.addColorStop(1, "#0a0d1a");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);

      // Soft clouds
      ctx.globalAlpha = 0.15;
      ctx.fillStyle = "#8aa0ff";
      for (let i = 0; i < 10; i++) {
        const cx = (i * 120 + (state.score * 12) % 1200) % (W + 200) - 100;
        const cy = 40 + (i % 5) * 46;
        ctx.beginPath();
        ctx.ellipse(cx, cy, 54, 18, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      const gap = 140;
      const pipeW = 72;

      // Pipes
      ctx.fillStyle = "rgba(124, 255, 180, 0.85)";
      for (const p of pipes) {
        roundRect(ctx, p.x, 0, pipeW, p.gapY - 8, 10);
        ctx.fill();
        roundRect(ctx, p.x, p.gapY + gap + 8, pipeW, H - (p.gapY + gap + 8), 10);
        ctx.fill();
      }

      // Bird
      ctx.fillStyle = "#7aa2ff";
      ctx.beginPath();
      ctx.arc(bird.x, bird.y, bird.r, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "rgba(0,0,0,0.35)";
      ctx.beginPath();
      ctx.arc(bird.x + 6, bird.y - 4, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }

    return {
      id: "flappy",
      name: "Flappy",
      scoreLabel: "Score",
      help: "Flappy: Space/Klick/Touch = flap · R = Neustart · Esc = Menü",
      reset,
      start,
      update,
      draw,
      primaryAction,
      getScore: () => state.score,
      isOver: () => state.over,
      getEndTitle: () => "Game Over",
      onKeyDown(e) {
        if (e.code === "Space") {
          e.preventDefault();
          primaryAction();
        }
      },
      onPointerDown() {
        primaryAction();
      },
    };
  }

  function createBreakout() {
    const state = {
      running: false,
      over: false,
      win: false,
      score: 0,
      left: false,
      right: false,
    };

    const paddle = {
      x: W / 2,
      y: Math.round(H * 0.86),
      w: 140,
      h: 16,
      speed: 700,
    };

    const ball = {
      x: W / 2,
      y: paddle.y - 18,
      r: 8,
      vx: 280,
      vy: -520,
      stuck: true,
    };

    /** @type {{x:number,y:number,w:number,h:number,alive:boolean}[]} */
    let bricks = [];

    function buildBricks() {
      bricks = [];
      const cols = 10;
      const rows = 6;
      const pad = 10;
      const top = 62;
      const totalW = Math.min(W - 60, 760);
      const brickW = Math.floor((totalW - pad * (cols - 1)) / cols);
      const startX = Math.floor((W - (brickW * cols + pad * (cols - 1))) / 2);
      const brickH = 20;

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          bricks.push({
            x: startX + c * (brickW + pad),
            y: top + r * (brickH + pad),
            w: brickW,
            h: brickH,
            alive: true,
          });
        }
      }
    }

    function reset() {
      state.running = false;
      state.over = false;
      state.win = false;
      state.score = 0;
      state.left = false;
      state.right = false;

      paddle.x = W / 2;
      paddle.w = 140;

      ball.x = paddle.x;
      ball.y = paddle.y - 18;
      ball.vx = 280 * (Math.random() < 0.5 ? -1 : 1);
      ball.vy = -520;
      ball.stuck = true;

      buildBricks();
    }

    function start() {
      state.running = true;
      if (ball.stuck) {
        ball.stuck = false;
        ball.vx = (260 + Math.random() * 80) * (Math.random() < 0.5 ? -1 : 1);
        ball.vy = -520;
      }
    }

    function primaryAction() {
      if (!state.running) {
        start();
        return;
      }
      if (ball.stuck) start();
    }

    function update(dt) {
      if (!state.running || state.over) return;

      // Paddle
      let move = 0;
      if (state.left) move -= 1;
      if (state.right) move += 1;
      paddle.x += move * paddle.speed * dt;
      paddle.x = clamp(paddle.x, paddle.w / 2 + 12, W - paddle.w / 2 - 12);

      if (ball.stuck) {
        ball.x = paddle.x;
        ball.y = paddle.y - 18;
        return;
      }

      ball.x += ball.vx * dt;
      ball.y += ball.vy * dt;

      // Walls
      if (ball.x - ball.r < 0) {
        ball.x = ball.r;
        ball.vx *= -1;
      } else if (ball.x + ball.r > W) {
        ball.x = W - ball.r;
        ball.vx *= -1;
      }
      if (ball.y - ball.r < 0) {
        ball.y = ball.r;
        ball.vy *= -1;
      }
      if (ball.y - ball.r > H + 30) {
        state.over = true;
        state.running = false;
        return;
      }

      // Paddle collision
      const paddleRect = {
        x: paddle.x - paddle.w / 2,
        y: paddle.y - paddle.h / 2,
        w: paddle.w,
        h: paddle.h,
      };
      if (circleRectCollide(ball.x, ball.y, ball.r, paddleRect.x, paddleRect.y, paddleRect.w, paddleRect.h) && ball.vy > 0) {
        const hit = (ball.x - paddle.x) / (paddle.w / 2);
        const angle = hit * (Math.PI / 3.2);
        const speed = Math.min(820, Math.hypot(ball.vx, ball.vy) * 1.03 + 12);
        ball.vx = speed * Math.sin(angle);
        ball.vy = -Math.abs(speed * Math.cos(angle));
        ball.y = paddleRect.y - ball.r - 0.5;
      }

      // Brick collisions
      const ballBox = { x: ball.x - ball.r, y: ball.y - ball.r, w: ball.r * 2, h: ball.r * 2 };
      for (const b of bricks) {
        if (!b.alive) continue;
        if (!aabb(ballBox, b)) continue;

        b.alive = false;
        state.score += 10;

        // Simple bounce: decide based on penetration
        const cx = ball.x;
        const cy = ball.y;
        const prevX = cx - ball.vx * dt;
        const prevY = cy - ball.vy * dt;
        const prevBox = { x: prevX - ball.r, y: prevY - ball.r, w: ball.r * 2, h: ball.r * 2 };

        const hitFromSide = prevBox.x + prevBox.w <= b.x || prevBox.x >= b.x + b.w;
        if (hitFromSide) ball.vx *= -1;
        else ball.vy *= -1;

        break;
      }

      if (bricks.every((b) => !b.alive)) {
        state.win = true;
        state.over = true;
        state.running = false;
      }
    }

    function draw() {
      drawBackground();

      // Bricks
      for (let i = 0; i < bricks.length; i++) {
        const b = bricks[i];
        if (!b.alive) continue;
        const hue = (i * 13) % 360;
        ctx.fillStyle = `hsla(${hue}, 85%, 70%, 0.85)`;
        roundRect(ctx, b.x, b.y, b.w, b.h, 8);
        ctx.fill();
      }

      // Paddle
      ctx.fillStyle = "rgba(122,162,255,0.9)";
      roundRect(ctx, paddle.x - paddle.w / 2, paddle.y - paddle.h / 2, paddle.w, paddle.h, 10);
      ctx.fill();

      // Ball
      ctx.fillStyle = "#ffb86b";
      ctx.beginPath();
      ctx.arc(ball.x, ball.y, ball.r, 0, Math.PI * 2);
      ctx.fill();
    }

    function onKeyDown(e) {
      if (e.code === "ArrowLeft" || e.code === "KeyA") {
        e.preventDefault();
        state.left = true;
      } else if (e.code === "ArrowRight" || e.code === "KeyD") {
        e.preventDefault();
        state.right = true;
      } else if (e.code === "Space") {
        e.preventDefault();
        primaryAction();
      }
    }

    function onKeyUp(e) {
      if (e.code === "ArrowLeft" || e.code === "KeyA") state.left = false;
      if (e.code === "ArrowRight" || e.code === "KeyD") state.right = false;
    }

    function onPointerMove(pos) {
      paddle.x = clamp(pos.x, paddle.w / 2 + 12, W - paddle.w / 2 - 12);
    }

    function onPointerDown(pos) {
      onPointerMove(pos);
      primaryAction();
    }

    return {
      id: "breakout",
      name: "Breakout",
      scoreLabel: "Score",
      help: "Breakout: Maus/Touch bewegen · Pfeile/A&D · Space = starten · R = Neustart · Esc = Menü",
      reset,
      start,
      update,
      draw,
      primaryAction,
      getScore: () => state.score,
      isOver: () => state.over,
      getEndTitle: () => (state.win ? "Gewonnen!" : "Game Over"),
      onKeyDown,
      onKeyUp,
      onPointerMove,
      onPointerDown,
    };
  }

  // --- New: Rocket builder (simple assembly + launch) ---
  function createRocket() {
    const state = { running: false, launched: false, over: false, altitude: 0, time: 0 };
    const parts = [];
    let selected = 0;

    const partTypes = [
      { id: 'engine', name: 'Engine', thrust: 1200, mass: 40, color: '#ffb86b' },
      { id: 'tank', name: 'Tank', thrust: 0, mass: 30, color: '#7aa2ff' },
      { id: 'nose', name: 'Nose', thrust: 0, mass: 8, color: '#dbe7ff' },
    ];

    function reset() {
      state.running = false;
      state.launched = false;
      state.over = false;
      state.altitude = 0;
      state.time = 0;
      parts.length = 0;
      selected = 0;
    }

    function start() {
      // starting means ready; actual launch when space/primaryAction is invoked and has at least one engine
      state.running = true;
    }

    function computeStats() {
      let thrust = 0, mass = 0;
      for (const p of parts) { thrust += p.thrust; mass += p.mass; }
      return { thrust, mass: Math.max(10, mass) };
    }

    function primaryAction() {
      if (!state.running) { start(); return; }
      if (!state.launched) {
        // if there is at least one engine, launch
        const s = computeStats();
        if (s.thrust > 0) { state.launched = true; state.time = 0; }
      } else if (state.over) {
        reset();
        start();
      }
    }

    function onPointerDown(pos) {
      if (!state.running) { start(); return; }
      // left area: change selected, right area: add part
      if (pos.x < W * 0.4) {
        selected = (selected + 1) % partTypes.length;
      } else {
        parts.push(Object.assign({}, partTypes[selected]));
      }
    }

    function update(dt) {
      if (!state.running) return;
      if (!state.launched) return;
      state.time += dt;
      // simple physics: altitude acceleration approx = (thrust/mass - g) * factor
      const { thrust, mass } = computeStats();
      const acc = (thrust / mass - 9.81) * 0.9; // tuned
      state.altitude += Math.max(0, acc) * dt * 40;
      if (state.altitude > 9999) { state.over = true; state.running = false; }
    }

    function draw() {
      drawBackground();
      // draw left panel instructions
      ctx.fillStyle = 'rgba(0,0,0,0.24)';
      ctx.fillRect(12, 12, 220, H - 24);
      ctx.fillStyle = '#fff';
      ctx.font = '600 16px system-ui';
      ctx.fillText('Rocket Builder', 24, 36);
      ctx.font = '13px system-ui';
      ctx.fillStyle = '#bfc8ff';
      ctx.fillText('Click left area to cycle parts', 24, 60);
      ctx.fillText('Click right area to attach part', 24, 80);
      ctx.fillText('Space or Click primary to launch', 24, 100);

      // parts list
      for (let i = 0; i < partTypes.length; i++) {
        const p = partTypes[i];
        const y = 130 + i * 44;
        ctx.fillStyle = i === selected ? 'rgba(122,162,255,0.22)' : 'rgba(255,255,255,0.02)';
        roundRect(ctx, 24, y - 18, 182, 36, 8); ctx.fill();
        ctx.fillStyle = p.color; ctx.fillRect(34, y - 12, 28, 24);
        ctx.fillStyle = '#e6eefc'; ctx.fillText(p.name, 74, y);
      }

      // Draw rocket centered
      const cx = W * 0.66;
      const baseY = H - 60;
      ctx.save();
      ctx.translate(cx, 0);
      // stack parts from bottom
      for (let i = 0; i < parts.length; i++) {
        const p = parts[i];
        const py = baseY - i * 38;
        ctx.fillStyle = p.color;
        roundRect(ctx, -28, py - 28, 56, 36, 8);
        ctx.fill();
        ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.fillRect(6, py - 18, 6, 12);
      }
      // base platform
      ctx.fillStyle = 'rgba(255,255,255,0.04)'; roundRect(ctx, -80, baseY + 2, 160, 8, 6); ctx.fill();
      ctx.restore();

      // telemetry
      ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.font = '700 18px system-ui';
      ctx.fillText(`Altitude: ${Math.floor(state.altitude)} m`, 24, H - 28);
      ctx.fillStyle = '#bfc8ff'; ctx.font = '13px system-ui';
      const s = computeStats(); ctx.fillText(`Thrust: ${s.thrust}  Mass: ${s.mass}`, 24, H - 8);
    }

    return {
      id: 'rocket', name: 'Rocket Builder', scoreLabel: 'Altitude', help: 'Rocket: build then launch. Click left to select part, right to attach, Space to launch, Esc to menu', reset, start, update, draw, primaryAction, getScore: () => Math.floor(state.altitude), isOver: () => state.over, getEndTitle: () => 'Flight Result', onPointerDown, onKeyDown(e) { if (e.code === 'Space') { e.preventDefault(); primaryAction(); } }
    };
  }

  // --- New: Simple top-down car runner ---
  function createCar() {
    const state = { running: false, over: false, score: 0 };
    const car = { x: W / 2, y: H - 80, w: 44, h: 28, vx: 0 };
    const laneW = 88;
    const obstacles = [];
    let spawn = 0;

    function reset() { state.running = false; state.over = false; state.score = 0; car.x = W / 2; obstacles.length = 0; spawn = 0; }
    function start() { state.running = true; }
    function primaryAction() { if (!state.running) start(); }

    function update(dt) {
      if (!state.running || state.over) return;
      state.score += dt * 10;
      // simple left/right control applied from keys
      car.x += car.vx * dt * 420;
      car.x = clamp(car.x, 48, W - 48);

      spawn -= dt;
      if (spawn <= 0) { spawn = 0.9 - Math.min(0.5, state.score / 200); const rx = rand(48, W - 48); obstacles.push({ x: rx, y: -40, w: 42, h: 28 }); }

      for (const o of obstacles) o.y += 160 * dt + state.score * 0.04;
      while (obstacles.length && obstacles[0].y > H + 80) obstacles.shift();

      for (const o of obstacles) if (aabb({ x: car.x - car.w / 2, y: car.y - car.h / 2, w: car.w, h: car.h }, o)) { state.over = true; state.running = false; }
    }

    function draw() {
      drawBackground();
      // road
      ctx.fillStyle = '#0f1724'; ctx.fillRect(W * 0.12, 0, W * 0.76, H);
      // lane stripes
      ctx.strokeStyle = 'rgba(255,255,255,0.08)'; ctx.lineWidth = 3;
      for (let y = -60; y < H; y += 36) { ctx.beginPath(); ctx.moveTo(W * 0.5, y); ctx.lineTo(W * 0.5, y + 14); ctx.stroke(); }

      // car
      ctx.fillStyle = '#ffb86b'; roundRect(ctx, car.x - car.w / 2, car.y - car.h / 2, car.w, car.h, 6); ctx.fill();

      // obstacles
      ctx.fillStyle = '#7aa2ff'; for (const o of obstacles) { roundRect(ctx, o.x - o.w/2, o.y - o.h/2, o.w, o.h, 6); ctx.fill(); }

      ctx.fillStyle = '#e9ecff'; ctx.font = '700 16px system-ui'; ctx.fillText(`Score: ${Math.floor(state.score)}`, 18, 32);
    }

    return {
      id: 'car', name: 'Racer', scoreLabel: 'Score', help: 'Racer: Pfeile/A,D zum lenken · Space = starten', reset, start, update, draw, primaryAction, getScore: () => Math.floor(state.score), isOver: () => state.over, onKeyDown(e) { if (e.code === 'ArrowLeft' || e.code === 'KeyA') { car.vx = -1; } if (e.code === 'ArrowRight' || e.code === 'KeyD') { car.vx = 1; } if (e.code === 'Space') { e.preventDefault(); primaryAction(); } }, onKeyUp(e) { if (e.code === 'ArrowLeft' || e.code === 'KeyA') { if (car.vx < 0) car.vx = 0; } if (e.code === 'ArrowRight' || e.code === 'KeyD') { if (car.vx > 0) car.vx = 0; } }
    };
  }

  // --- New: Slot machine ---
  function createSlot() {
    const symbols = ['7','🍒','🔔','⭐','🍋','🍉'];
    const reels = [0,0,0];
    const state = { spinning: false, timers: [0,0,0], result: null, score: 0 };

    function reset() { state.spinning = false; state.timers = [0,0,0]; state.result = null; }
    function start() { reset(); }
    function primaryAction() {
      if (state.spinning) return;
      state.spinning = true; state.timers = [0.9, 1.25, 1.6]; state.result = null;
    }

    function update(dt) {
      if (!state.spinning) return;
      for (let i=0;i<3;i++) {
        state.timers[i] -= dt;
        if (state.timers[i] > 0) reels[i] = randInt(0, symbols.length-1);
        else if (state.timers[i] <= 0 && state.timers[i] > -1) { // just stopped
          state.timers[i] = -1; reels[i] = randInt(0, symbols.length-1);
        }
      }
      if (state.timers.every(t => t === -1)) {
        state.spinning = false;
        // evaluate
        if (reels[0] === reels[1] && reels[1] === reels[2]) {
          const sym = symbols[reels[0]];
          let add = 0;
          if (sym === '7') add = 100; else if (sym === '🍒') add = 40; else add = 15;
          state.score += add;
          state.result = `Win ${add}`;
        } else state.result = 'No Win';
      }
    }

    function draw() {
      drawBackground();
      const cx = W/2; const cy = H/2; const w=72,h=96; ctx.textAlign='center'; ctx.textBaseline='middle';
      // reels
      for (let i=0;i<3;i++) {
        const x = cx + (i-1)*92; roundRect(ctx, x-w/2, cy-h/2, w, h, 10); ctx.fillStyle='rgba(255,255,255,0.03)'; ctx.fill();
        ctx.fillStyle='#fff'; ctx.font='42px system-ui'; ctx.fillText(symbols[reels[i]], x, cy);
      }
      ctx.textAlign='left'; ctx.font='700 16px system-ui'; ctx.fillStyle='#e9ecff'; ctx.fillText('Slot 777', 24, 36);
      if (state.result) { ctx.fillStyle='#bfe8b0'; ctx.fillText(state.result, 24, 64); }
      ctx.fillStyle='#bfc8ff'; ctx.fillText(`Credits: ${state.score}`, 24, 90);
    }

    return { id:'slot', name:'Slot 777', scoreLabel:'Credits', help:'Slot: Klick/Space zum drehen', reset, start, update, draw, primaryAction, getScore: ()=> state.score, isOver: ()=> false };
  }

  // --- New: Blackjack (simple) ---
  function createBlackjack() {
    const state = { running: false, over: false, phase: 'bet', credits: 200, bet: 10, result: null };

    let deck = [];
    let player = [];
    let dealer = [];

    function buildDeck() {
      const ranks = ['A','2','3','4','5','6','7','8','9','10','J','Q','K'];
      const suits = ['♠','♥','♦','♣'];
      const d = [];
      for (const s of suits) for (const r of ranks) d.push({r,s});
      // shuffle
      for (let i = d.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random()*(i+1)); [d[i], d[j]] = [d[j], d[i]];
      }
      return d;
    }

    function cardValue(c) {
      if (!c) return 0;
      if (c.r === 'A') return 11;
      if (['J','Q','K'].includes(c.r)) return 10;
      return Number(c.r);
    }

    function handValue(h) {
      let v = 0; let aces = 0;
      for (const c of h) { v += cardValue(c); if (c.r === 'A') aces++; }
      while (v > 21 && aces > 0) { v -= 10; aces--; }
      return v;
    }

    function reset() {
      state.running = false; state.over = false; state.phase = 'bet'; state.bet = Math.max(10, Math.min(50, state.bet)); state.result = null;
      deck = buildDeck(); player = []; dealer = [];
    }

    function start() { state.running = true; state.phase = 'bet'; }

    function dealInitial() {
      if (state.bet > state.credits) state.bet = state.credits;
      player = [deck.pop(), deck.pop()]; dealer = [deck.pop(), deck.pop()];
      state.phase = 'player';
    }

    function playerHit() {
      if (state.phase !== 'player') return;
      player.push(deck.pop());
      if (handValue(player) > 21) finishRound();
    }

    function playerStand() {
      if (state.phase !== 'player') return;
      state.phase = 'dealer';
      // dealer logic
      while (handValue(dealer) < 17) dealer.push(deck.pop());
      finishRound();
    }

    function finishRound() {
      const pv = handValue(player); const dv = handValue(dealer);
      if (pv > 21) { state.result = 'Busted'; state.credits -= state.bet; }
      else if (dv > 21) { state.result = 'Dealer Busted — You win'; state.credits += state.bet; }
      else if (pv > dv) { state.result = 'You win'; state.credits += state.bet; }
      else if (pv === dv) { state.result = 'Push'; }
      else { state.result = 'Dealer wins'; state.credits -= state.bet; }
      if (state.credits <= 0) { state.credits = 0; state.over = true; state.phase = 'done'; }
      else state.phase = 'post';
    }

    function primaryAction() {
      if (state.phase === 'bet') { dealInitial(); }
      else if (state.phase === 'player') { playerHit(); }
      else if (state.phase === 'post') { reset(); start(); }
    }

    function onKeyDown(e) {
      if (e.code === 'Space') { e.preventDefault(); primaryAction(); }
      if (e.code === 'KeyS') { e.preventDefault(); playerStand(); }
      if (e.code === 'ArrowUp') { e.preventDefault(); state.bet = Math.min(state.credits, state.bet + 10); }
      if (e.code === 'ArrowDown') { e.preventDefault(); state.bet = Math.max(10, state.bet - 10); }
    }

    function update(dt) { /* no continuous updates needed */ }

    function draw() {
      drawBackground();
      ctx.fillStyle = '#e9ecff'; ctx.font = '700 18px system-ui'; ctx.fillText('Blackjack', 24, 36);
      ctx.fillStyle = '#bfc8ff'; ctx.font = '13px system-ui'; ctx.fillText('Space = Hit · S = Stand · ↑/↓ = Bet', 24, 60);

      ctx.fillStyle = '#fff'; ctx.font = '600 16px system-ui'; ctx.fillText(`Credits: ${state.credits}`, 24, 96);
      ctx.fillText(`Bet: ${state.bet}`, 24, 120);

      // draw dealer and player hands
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.font = '700 20px system-ui';
      ctx.fillStyle = '#bfc8ff'; ctx.fillText('Dealer', W*0.5, 36);
      ctx.fillText('Player', W*0.5, H*0.5);

      function drawHand(h, y) {
        for (let i=0;i<h.length;i++) {
          const c = h[i]; const x = W*0.5 + i*54;
          roundRect(ctx, x-36, y-24, 64, 48, 8); ctx.fillStyle = 'rgba(255,255,255,0.04)'; ctx.fill();
          ctx.fillStyle = '#fff'; ctx.font = '18px system-ui'; ctx.fillText(c.r + c.s, x-4, y);
        }
      }

      drawHand(dealer, 68);
      drawHand(player, H*0.5 + 28);

      ctx.textAlign = 'left'; ctx.fillStyle = '#e9ecff'; ctx.font = '700 16px system-ui';
      if (state.phase === 'player') ctx.fillText(`Your total: ${handValue(player)}`, 24, H - 48);
      else if (state.phase === 'dealer' || state.phase === 'post') ctx.fillText(`Dealer: ${handValue(dealer)}  You: ${handValue(player)}`, 24, H - 48);
      if (state.result) { ctx.fillStyle = '#bfe8b0'; ctx.fillText(state.result, 24, H - 20); }
    }

    return { id:'blackjack', name:'Blackjack', scoreLabel:'Credits', help:'Blackjack: Space=Hit · S=Stand · ↑/↓ Bet', reset, start, update, draw, primaryAction, getScore: ()=> state.credits, isOver: ()=> state.over, onKeyDown };
  }

  // --- New: Memory Match (Concentration) ---
  function createMemory() {
    const state = { running:false, over:false, matches:0, flips:0, gridSize:4 };
    let cards = [];
    let revealed = [];

    function buildCards() {
      const pairs = (state.gridSize*state.gridSize)/2;
      const pool = [];
      const emoji = ['🍎','🍊','🍋','🍉','🍓','🍇','🍒','🥝','🍍','🥥'];
      for (let i=0;i<pairs;i++) pool.push(emoji[i%emoji.length]);
      const arr = pool.concat(pool);
      // shuffle
      for (let i=arr.length-1;i>0;i--){ const j=Math.floor(Math.random()*(i+1)); [arr[i],arr[j]]=[arr[j],arr[i]]; }
      cards = arr;
      revealed = Array(arr.length).fill(false);
      state.matches = 0; state.flips = 0; state.over = false;
    }

    function reset() { state.running=false; buildCards(); }
    function start() { state.running=true; }

    let lastFlip = -1; let lock = false;
    function onPointerDown(pos) {
      if (!state.running || lock) return;
      // compute which card
      const cols = state.gridSize; const rows = state.gridSize;
      const pad = 24; const cw = Math.min(96, (W - 160)/cols); const ch = cw; const ox = Math.floor((W - (cw*cols + (cols-1)*12))/2);
      const oy = Math.floor((H - (ch*rows + (rows-1)*12))/2);
      const cx = Math.floor((pos.x - ox) / (cw + 12)); const cy = Math.floor((pos.y - oy) / (ch + 12));
      if (cx<0||cy<0||cx>=cols||cy>=rows) return; const idx = cy*cols + cx; if (revealed[idx]) return;
      revealed[idx]=true; state.flips++;
      if (lastFlip === -1) { lastFlip = idx; }
      else {
        const a = lastFlip, b = idx; lastFlip = -1;
        if (cards[a] === cards[b]) { state.matches++; if (state.matches === (cols*rows)/2) { state.over=true; state.running=false; } }
        else { lock = true; setTimeout(()=>{ revealed[a]=false; revealed[b]=false; lock=false; }, 700); }
      }
    }

    function update(dt) {}

    function draw() {
      drawBackground(); ctx.font='700 18px system-ui'; ctx.fillStyle='#e9ecff'; ctx.fillText('Memory Match',24,36);
      const cols = state.gridSize; const rows = state.gridSize; const cw = Math.min(96, (W - 160)/cols); const ch = cw; const ox = Math.floor((W - (cw*cols + (cols-1)*12))/2);
      const oy = Math.floor((H - (ch*rows + (rows-1)*12))/2);
      ctx.textAlign='center'; ctx.textBaseline='middle'; ctx.font='34px system-ui';
      for (let y=0;y<rows;y++) for (let x=0;x<cols;x++) {
        const i = y*cols + x; const px = ox + x*(cw+12); const py = oy + y*(ch+12);
        roundRect(ctx, px, py, cw, ch, 10); ctx.fillStyle = revealed[i] ? 'rgba(255,255,255,0.04)' : 'rgba(255,255,255,0.02)'; ctx.fill();
        if (revealed[i]) { ctx.fillStyle='#fff'; ctx.fillText(cards[i], px + cw/2, py + ch/2); }
      }
      ctx.textAlign='left'; ctx.fillStyle='#bfc8ff'; ctx.font='700 16px system-ui'; ctx.fillText(`Matches: ${state.matches}`,24, H-48);
    }

    return { id:'memory', name:'Memory', scoreLabel:'Matches', help:'Memory: Click to flip cards and match pairs', reset, start, update, draw, primaryAction: ()=>{}, getScore: ()=> state.matches, isOver: ()=> state.over, onPointerDown };
  }

  const games = {
    runner: createRunner(),
    snake: createSnake(),
    flappy: createFlappy(),
    breakout: createBreakout(),
    rocket: createRocket(),
    car: createCar(),
    slot: createSlot(),
    blackjack: createBlackjack(),
    memory: createMemory(),
  };

  const app = {
    mode: /** @type {"menu"|"playing"|"gameover"} */ ("menu"),
    currentId: "runner",
    lastTs: 0,
  };

  function currentGame() {
    return games[app.currentId];
  }

  function updateHud() {
    const g = currentGame();
    if (ui.hudTitle) ui.hudTitle.textContent = g.name;
    if (ui.scoreLabel) ui.scoreLabel.textContent = g.scoreLabel ?? "Score";
    if (ui.help) ui.help.textContent = g.help;

    const best = storage.getBest(g.id);
    if (ui.best) ui.best.textContent = String(best);
    if (ui.score) ui.score.textContent = "0";
  }

  function updateBackButton() {
    if (!ui.backBtn) return;
    ui.backBtn.hidden = app.mode === "menu";
  }

  function selectGame(gameId, start = true) {
    if (!games[gameId]) return;
    app.currentId = gameId;
    setGameButtonPressed(gameId);
    currentGame().reset();
    updateHud();
    if (start) {
      startPlay();
    } else {
      showMenu();
    }
  }

  function showMenu() {
    app.mode = "menu";
    document.body.classList.remove("playing");
    if (ui.overlay) ui.overlay.hidden = true;
    updateBackButton();
  }

  function startPlay() {
    const g = currentGame();
    g.start();
    app.mode = "playing";
    document.body.classList.add("playing");
    if (ui.overlay) ui.overlay.hidden = true;
    updateBackButton();
  }

  function restart() {
    const g = currentGame();
    g.reset();
    startPlay();
  }

  function showGameOver() {
    const g = currentGame();
    const score = g.getScore();
    const bestOld = storage.getBest(g.id);
    const bestNew = Math.max(bestOld, score);
    if (bestNew !== bestOld) storage.setBest(g.id, bestNew);

    if (ui.best) ui.best.textContent = String(bestNew);

    app.mode = "gameover";
    document.body.classList.add("playing");
    setOverlay({
      title: g.getEndTitle?.() ?? "Game Over",
      line1: `Score: ${score} · Best: ${bestNew}`,
      line2: "R oder Button = Neustart · Esc = Menü",
      primaryText: "Neustart",
    });
    updateBackButton();
  }

  function primaryAction() {
    if (app.mode === "menu") {
      startPlay();
      return;
    }
    if (app.mode === "gameover") {
      restart();
      return;
    }
    currentGame().primaryAction?.();
  }

  function tick(ts) {
    if (!app.lastTs) app.lastTs = ts;
    const dt = Math.min(0.033, (ts - app.lastTs) / 1000);
    app.lastTs = ts;

    const g = currentGame();
    if (app.mode === "playing") {
      g.update(dt);
      if (g.isOver()) {
        showGameOver();
      }
    }

    g.draw(ctx);
    const score = g.getScore();
    if (ui.score) ui.score.textContent = String(score);

    requestAnimationFrame(tick);
  }

  // UI wiring
  ui.primaryBtn?.addEventListener("click", () => primaryAction());
  ui.backBtn?.addEventListener("click", () => showMenu());
  for (const btn of gameButtons) {
    btn.addEventListener("click", () => selectGame(btn.dataset.game, true));
  }

  // Input
  window.addEventListener("keydown", (e) => {
    if (e.code === "Escape") {
      e.preventDefault();
      showMenu();
      return;
    }
    if (e.code === "KeyR") {
      e.preventDefault();
      if (app.mode === "playing" || app.mode === "gameover") restart();
      return;
    }
    if (e.code === "Space" && app.mode !== "playing") {
      e.preventDefault();
      primaryAction();
      return;
    }
    currentGame().onKeyDown?.(e);
  });

  window.addEventListener("keyup", (e) => {
    currentGame().onKeyUp?.(e);
  });

  canvas.addEventListener(
    "pointerdown",
    (e) => {
      e.preventDefault();
      const pos = getPointerPos(e);
      if (app.mode === "menu") {
        return;
      }
      if (app.mode === "gameover") {
        restart();
        return;
      }
      currentGame().onPointerDown?.(pos);
    },
    { passive: false }
  );

  canvas.addEventListener(
    "pointermove",
    (e) => {
      if (app.mode !== "playing") return;
      const pos = getPointerPos(e);
      currentGame().onPointerMove?.(pos);
    },
    { passive: true }
  );

  canvas.addEventListener(
    "pointerup",
    (e) => {
      if (app.mode !== "playing") return;
      const pos = getPointerPos(e);
      currentGame().onPointerUp?.(pos);
    },
    { passive: true }
  );

  // Boot
  selectGame("runner", false);
  showMenu();
  requestAnimationFrame(tick);
})();
