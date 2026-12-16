
import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";

const supabase = createClient(
    "https://rpogafblkrztzvnbrifs.supabase.co",
    "sb_publishable_qfIbW8qT7HPYp7zil63fWg_xFh5I3h9"
);

const $ = id => document.getElementById(id);
const canvas = $("poolCanvas");
const ctx = canvas.getContext("2d");

const W = canvas.width;
const H = canvas.height;
const R = 11;

const TABLE = { minX: 72, maxX: 928, minY: 72, maxY: 488 };

const pockets = [
    { x: 48, y: 48, capture: 52 },
    { x: 500, y: 48, capture: 47 },
    { x: 952, y: 48, capture: 52 },
    { x: 48, y: 512, capture: 52 },
    { x: 500, y: 512, capture: 47 },
    { x: 952, y: 512, capture: 52 }
];

const ballColors = {
    1: "#f5d442", 2: "#2865d9", 3: "#d93434",
    4: "#7134a8", 5: "#ef8b24", 6: "#27934e",
    7: "#8d2634", 8: "#171717", 9: "#f5d442",
    10: "#2865d9", 11: "#d93434", 12: "#7134a8",
    13: "#ef8b24", 14: "#27934e", 15: "#8d2634"
};

let balls = [];
let cueBall = null;
let currentUser = null;
let currentRoom = null;
let roomChannel = null;

let moving = false;
let gameOver = false;
let dragging = false;
let dragPoint = null;
let placingCue = false;

let activeShotNumber = 0;
let completedShotNumber = 0;
let isApplyingShot = false;

let shotFirstHitBallId = null;
let shotPocketedIds = [];
let shotScratch = false;

let shotRemainingBefore = {
    solid: 0,
    stripe: 0
};

let lastFrameTime = null;
let accumulator = 0;

const FIXED_STEP = 1000 / 60;
const FRICTION = 0.986;
const REST_SPEED = 0.035;

function defaultRuleState() {
    return {
        groups: {
            [currentRoom?.player1_id]: null,
            [currentRoom?.player2_id]: null
        },
        ballInHandPlayerId: null,
        winnerId: null,
        finished: false,
        foulMessage: "",
        abandoned: false,
        abandonedBy: null
    };
}

function getRuleState() {
    const saved = currentRoom?.game_state;

    if (!saved) return defaultRuleState();

    return {
        groups: saved.groups || defaultRuleState().groups,
        ballInHandPlayerId: saved.ballInHandPlayerId || null,
        winnerId: saved.winnerId || null,
        finished: Boolean(saved.finished),
        foulMessage: saved.foulMessage || "",
        abandoned: Boolean(saved.abandoned),
        abandonedBy: saved.abandonedBy || null
    };
}

function opponentOf(userId) {
    if (!currentRoom) return null;

    return userId === currentRoom.player1_id
        ? currentRoom.player2_id
        : currentRoom.player1_id;
}

function ballGroup(id) {
    if (id >= 1 && id <= 7) return "solid";
    if (id >= 9 && id <= 15) return "stripe";
    return null;
}

function remainingBalls(group) {
    if (!group) return 0;

    return balls.filter(ball =>
        !ball.pocketed && ballGroup(ball.id) === group
    ).length;
}

function setStatus(message, color = "#37d68a") {
    $("roomStatus").textContent = message;
    $("roomStatus").style.color = color;
}

function setupBalls() {
    balls = [];

    cueBall = {
        id: 0,
        x: 270,
        y: 280,
        vx: 0,
        vy: 0,
        color: "#ffffff",
        radius: R,
        pocketed: false
    };

    balls.push(cueBall);

    const rack = [
        [1],
        [9, 2],
        [3, 8, 10],
        [11, 4, 5, 12],
        [6, 13, 7, 14, 15]
    ];

    const startX = 690;
    const startY = 280;
    const spacing = R * 2 + 1;

    rack.forEach((row, rowIndex) => {
        row.forEach((number, colIndex) => {
            balls.push({
                id: number,
                x: startX + rowIndex * spacing * 0.866,
                y: startY + (colIndex - rowIndex / 2) * spacing,
                vx: 0,
                vy: 0,
                color: ballColors[number],
                radius: R,
                pocketed: false
            });
        });
    });

    moving = false;
    gameOver = false;
    dragging = false;
    dragPoint = null;
    placingCue = false;
    lastFrameTime = null;
    accumulator = 0;

    updateBallCount();
    updateGameInfo();
    draw();
}

function createInitialGameState() {
    return {
        balls: balls.map(ball => ({
            id: ball.id,
            x: ball.x,
            y: ball.y,
            pocketed: false
        })),
        groups: {
            [currentRoom.player1_id]: null,
            [currentRoom.player2_id]: null
        },
        ballInHandPlayerId: null,
        winnerId: null,
        finished: false,
        nextTurnId: currentRoom.player1_id,
        foulMessage: "",
        abandoned: false,
        abandonedBy: null
    };
}

// MAÇ SONU EKRANI

function createLeaveButton() {
    let button = $("leaveGameBtn");

    if (!button) {
        const replayButton = $("playAgainBtn");
        const backButton = $("backToLobbyBtn");

        if (!replayButton || !backButton) return null;

        const actionsContainer = replayButton.parentElement;

        if (!actionsContainer) return null;

        button = document.createElement("button");
        button.id = "leaveGameBtn";
        button.type = "button";
        button.className = "danger";
        button.textContent = "OYUNU TERK ET";

        actionsContainer.insertBefore(button, backButton);
    }

    // Butonun tıklama olayını yalnızca bir kez bağla.
    if (button.dataset.leaveHandlerAttached !== "true") {
        button.addEventListener("click", leaveGame);
        button.dataset.leaveHandlerAttached = "true";
    }

    return button;
}

function updateResultScreen(room) {
    const overlay = $("resultOverlay");
    const replayButton = $("playAgainBtn");
    const leaveButton = createLeaveButton();

    if (!overlay || !room) return;

    const rules = room.game_state || {};
    const finished = room.status === "finished" || rules.finished;

    if (rules.abandoned) {
        const winnerId = rules.winnerId;

        const winnerName =
            winnerId === room.player1_id
                ? room.player1_name
                : winnerId === room.player2_id
                    ? room.player2_name
                    : "Bilinmiyor";

        const quitterName =
            rules.abandonedBy === room.player1_id
                ? room.player1_name
                : room.player2_name;

        $("resultIcon").textContent = "🏆";
        $("resultLabel").textContent = "RAKİP OYUNU TERK ETTİ";
        $("resultTitle").textContent = "ZAFER!";
        $("resultWinner").textContent = winnerName || "Bilinmiyor";

        $("resultDescription").textContent =
            `${quitterName || "Rakibin"} oyunu terk etti. Maçı sen kazandın!`;

        $("resultScore").textContent = "RAKİP OYUNU TERK ETTİ";

        replayButton.disabled = true;
        replayButton.textContent = "RAKİP ODADAN AYRILDI";

        if (leaveButton) {
            leaveButton.disabled = false;
            leaveButton.textContent = "ODADAN ÇIK";
        }

        overlay.classList.add("show");
        return;
    }

    if (finished) {
        const winnerId = rules.winnerId;

        const winnerName =
            winnerId === room.player1_id
                ? room.player1_name
                : winnerId === room.player2_id
                    ? room.player2_name
                    : "Bilinmiyor";

        const loserName =
            winnerId === room.player1_id
                ? room.player2_name
                : room.player1_name;

        const iWon = winnerId === currentUser?.id;

        $("resultIcon").textContent = iWon ? "🏆" : "🎱";
        $("resultLabel").textContent = "MAÇ TAMAMLANDI";
        $("resultTitle").textContent = iWon ? "ZAFER!" : "MAÇ BİTTİ";
        $("resultWinner").textContent = winnerName || "Bilinmiyor";

        $("resultDescription").textContent = iWon
            ? `Tebrikler! ${loserName || "Rakibin"} karşısında kazandın!`
            : `${winnerName || "Rakibin"} bu maçın kazananı oldu. Bir sonraki maçta şansını dene!`;

        $("resultScore").textContent = "8 NUMARALI TOP";

        overlay.classList.add("show");

        if (room.reset_requested_by === currentUser?.id) {
            replayButton.disabled = true;
            replayButton.textContent = "RAKİBİNİN ONAYI BEKLENİYOR...";
        } else {
            replayButton.disabled = false;
            replayButton.textContent = room.reset_requested_by
                ? "TEKRAR OYNAMAYI ONAYLA"
                : "TEKRAR OYNA";
        }

        if (leaveButton) {
            leaveButton.disabled = false;
            leaveButton.textContent = "OYUNU TERK ET";
        }

        return;
    }

    if (room.reset_requested_by) {
        overlay.classList.add("show");

        if (room.reset_requested_by === currentUser?.id) {
            replayButton.disabled = true;
            replayButton.textContent = "RAKİBİNİN ONAYI BEKLENİYOR...";
        } else {
            replayButton.disabled = false;
            replayButton.textContent = "TEKRAR OYNAMAYI ONAYLA";
        }

        if (leaveButton) {
            leaveButton.disabled = false;
            leaveButton.textContent = "OYUNU TERK ET";
        }

        return;
    }

    overlay.classList.remove("show");
    replayButton.disabled = false;
    replayButton.textContent = "TEKRAR OYNA";

    if (leaveButton) {
        leaveButton.disabled = false;
        leaveButton.textContent = "OYUNU TERK ET";
    }
}

async function leaveGame() {
    if (!currentUser || !currentRoom) {
        returnToLobby();
        return;
    }

    const button = $("leaveGameBtn");

    if (button) {
        button.disabled = true;
        button.textContent = "ODADAN AYRILIYORSUN...";
    }

    setStatus("ODADAN AYRILINIYOR...", "#ffb454");

    try {
        const { error } = await supabase.rpc("leave_pool_room", {
            p_room_id: currentRoom.id
        });

        if (error) throw error;

        if (roomChannel) {
            await supabase.removeChannel(roomChannel);
            roomChannel = null;
        }

        localStorage.removeItem("armoo_pool_room");

        window.location.href = "index.html";

    } catch (error) {
        setStatus("ODADAN AYRILINAMADI: " + error.message, "#ff6b6b");

        if (button) {
            button.disabled = false;
            button.textContent = "OYUNU TERK ET";
        }
    }
}

function returnToLobby() {
    localStorage.removeItem("armoo_pool_room");
    window.location.href = "index.html";
}

async function resetSharedTable() {
    if (!currentUser || !currentRoom) {
        setStatus("Önce ortak bir odaya katılmalısın.", "#ff6b6b");
        return;
    }

    if (
        currentRoom.player1_id !== currentUser.id &&
        currentRoom.player2_id !== currentUser.id
    ) {
        setStatus("Bu odada oyuncu değilsin.", "#ff6b6b");
        return;
    }

    if (currentRoom.game_state?.abandoned) {
        setStatus("Rakibin odadan ayrıldı. Yeni maç başlatılamaz.", "#ff6b6b");
        return;
    }

    if (currentRoom.is_moving || moving) {
        setStatus("Toplar hareket ederken masa kurulamaz.", "#ffb454");
        return;
    }

    const oldShotNumber = Number(currentRoom.shot_number || 0);

    setupBalls();

    const newState = createInitialGameState();

    setStatus("Yeniden kurma isteği gönderiliyor...");

    const { data, error } = await supabase.rpc("request_pool_reset", {
        p_room_id: currentRoom.id,
        p_game_state: newState
    });

    if (error) {
        setStatus(error.message, "#ff6b6b");
        return;
    }

    const room = Array.isArray(data) ? data[0] : data;

    if (!room) {
        setStatus("Masa kurma isteği kaydedilemedi.", "#ff6b6b");
        return;
    }

    if (Number(room.shot_number || 0) < oldShotNumber) {
        resetShotCounters();
    }

    handleRoomUpdate(room);

    if (room.reset_requested_by === currentUser.id) {
        setStatus(
            "YENİDEN OYNAMA İSTEĞİN GÖNDERİLDİ. RAKİBİNİN ONAYI BEKLENİYOR.",
            "#ffb454"
        );
    } else {
        setStatus("İKİ OYUNCU DA ONAYLADI! YENİ MAÇ BAŞLIYOR.");
    }
}

function resetShotCounters() {
    activeShotNumber = 0;
    completedShotNumber = 0;
    isApplyingShot = false;

    shotFirstHitBallId = null;
    shotPocketedIds = [];
    shotScratch = false;

    shotRemainingBefore = {
        solid: 0,
        stripe: 0
    };
}

function updateBallCount() {
    $("ballCount").textContent =
        balls.filter(ball => !ball.pocketed).length;
}

function updateGameInfo() {
    if (!currentRoom) {
        $("gameState").textContent = "Hazır";
        return;
    }

    const rules = getRuleState();

    if (rules.finished || gameOver || currentRoom.status === "finished") {
        $("gameState").textContent = "Oyun bitti";
        return;
    }

    if (currentRoom.status !== "playing") {
        $("gameState").textContent = "Rakip bekleniyor";
        return;
    }

    if (currentRoom.is_moving || moving) {
        $("gameState").textContent = "Toplar hareket ediyor";
        return;
    }

    if (rules.ballInHandPlayerId === currentUser?.id) {
        $("gameState").textContent = "Beyaz topu yerleştir";
        return;
    }

    $("gameState").textContent =
        currentRoom.current_turn === currentUser?.id
            ? "Sıra sende"
            : "Rakibin sırası";
}

function drawPocket(x, y) {
    ctx.beginPath();
    ctx.arc(x, y, 25, 0, Math.PI * 2);
    ctx.fillStyle = "#080b0b";
    ctx.fill();

    ctx.strokeStyle = "#92643e";
    ctx.lineWidth = 4;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(x, y, 19, 0, Math.PI * 2);
    ctx.fillStyle = "#020404";
    ctx.fill();
}

function drawBall(ball) {
    if (ball.pocketed) return;

    ctx.save();

    ctx.beginPath();
    ctx.arc(ball.x, ball.y, ball.radius, 0, Math.PI * 2);
    ctx.fillStyle = ball.color;
    ctx.fill();

    if (ball.id >= 9) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(ball.x, ball.y, ball.radius, 0, Math.PI * 2);
        ctx.clip();

        ctx.fillStyle = "#fff";
        ctx.fillRect(ball.x - R, ball.y - 5, R * 2, 10);

        ctx.restore();
    }

    if (ball.id !== 0) {
        ctx.beginPath();
        ctx.arc(ball.x, ball.y, 5.5, 0, Math.PI * 2);
        ctx.fillStyle = "#fff";
        ctx.fill();

        ctx.fillStyle = "#111";
        ctx.font = "bold 7px Arial";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(ball.id, ball.x, ball.y + 0.5);
    }

    ctx.beginPath();
    ctx.arc(ball.x - 3, ball.y - 4, 2.5, 0, Math.PI * 2);
    ctx.fillStyle = "#ffffff66";
    ctx.fill();

    ctx.restore();
}

function drawTable() {
    ctx.clearRect(0, 0, W, H);

    ctx.fillStyle = "#56351f";
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = "#176b49";
    ctx.fillRect(28, 28, 944, 504);

    ctx.fillStyle = "#087044";
    ctx.fillRect(48, 48, 904, 464);

    ctx.strokeStyle = "#55a47a";
    ctx.lineWidth = 2;
    ctx.strokeRect(48, 48, 904, 464);

    pockets.forEach(pocket => drawPocket(pocket.x, pocket.y));

    ctx.strokeStyle = "#ffffff18";
    ctx.lineWidth = 1;

    ctx.beginPath();
    ctx.moveTo(300, 48);
    ctx.lineTo(300, 512);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(300, 280, 3, 0, Math.PI * 2);
    ctx.fillStyle = "#ffffff88";
    ctx.fill();
}

function canShoot() {
    const rules = getRuleState();

    return Boolean(
        currentUser &&
        currentRoom &&
        currentRoom.status === "playing" &&
        currentRoom.current_turn === currentUser.id &&
        !currentRoom.is_moving &&
        !moving &&
        !gameOver &&
        !rules.finished &&
        !rules.abandoned &&
        rules.ballInHandPlayerId !== currentUser.id
    );
}

function canPlaceCue() {
    return Boolean(
        currentUser &&
        currentRoom &&
        currentRoom.status === "playing" &&
        currentRoom.current_turn === currentUser.id &&
        !currentRoom.is_moving &&
        !moving &&
        getRuleState().ballInHandPlayerId === currentUser.id
    );
}

function drawAim() {
    if (!cueBall || cueBall.pocketed || moving || gameOver || !canShoot()) return;

    const target = dragPoint || {
        x: cueBall.x - 150,
        y: cueBall.y
    };

    const dx = cueBall.x - target.x;
    const dy = cueBall.y - target.y;
    const length = Math.hypot(dx, dy);

    if (length < 1) return;

    const nx = dx / length;
    const ny = dy / length;

    ctx.save();

    ctx.setLineDash([8, 7]);
    ctx.strokeStyle = "#ffffffaa";
    ctx.lineWidth = 2;

    ctx.beginPath();
    ctx.moveTo(cueBall.x, cueBall.y);
    ctx.lineTo(cueBall.x + nx * 260, cueBall.y + ny * 260);
    ctx.stroke();

    ctx.setLineDash([]);

    const power = Math.min(length, 180);

    ctx.lineCap = "round";
    ctx.strokeStyle = "#d5a36b";
    ctx.lineWidth = 6;

    ctx.beginPath();
    ctx.moveTo(
        cueBall.x - nx * (25 + power * 0.35),
        cueBall.y - ny * (25 + power * 0.35)
    );

    ctx.lineTo(
        cueBall.x - nx * (100 + power * 0.35),
        cueBall.y - ny * (100 + power * 0.35)
    );

    ctx.stroke();
    ctx.restore();
}

function drawPlacementPreview() {
    if (!placingCue || !dragPoint) return;

    ctx.save();
    ctx.globalAlpha = 0.65;

    ctx.beginPath();
    ctx.arc(dragPoint.x, dragPoint.y, R, 0, Math.PI * 2);
    ctx.fillStyle = "#ffffff";
    ctx.fill();

    ctx.strokeStyle = "#37d68a";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.restore();
}

function draw() {
    drawTable();
    balls.forEach(drawBall);
    drawAim();
    drawPlacementPreview();
}

function getCanvasPoint(event) {
    const rect = canvas.getBoundingClientRect();

    return {
        x: (event.clientX - rect.left) * W / rect.width,
        y: (event.clientY - rect.top) * H / rect.height
    };
}

function validCuePosition(x, y) {
    if (
        x < TABLE.minX ||
        x > TABLE.maxX ||
        y < TABLE.minY ||
        y > TABLE.maxY
    ) {
        return false;
    }

    return !balls.some(ball => {
        if (ball.id === 0 || ball.pocketed) return false;

        return Math.hypot(ball.x - x, ball.y - y) < R * 2 + 2;
    });
}

canvas.addEventListener("pointerdown", event => {
    const point = getCanvasPoint(event);

    if (canPlaceCue()) {
        placingCue = true;
        dragPoint = point;
        canvas.setPointerCapture(event.pointerId);
        draw();
        return;
    }

    if (!canShoot() || !cueBall || cueBall.pocketed) return;

    dragging = true;
    dragPoint = point;
    canvas.setPointerCapture(event.pointerId);
    draw();
});

canvas.addEventListener("pointermove", event => {
    if (!dragging && !placingCue) return;

    dragPoint = getCanvasPoint(event);
    draw();
});

canvas.addEventListener("pointerup", async event => {
    if (placingCue) {
        placingCue = false;

        const point = getCanvasPoint(event);
        dragPoint = null;

        if (!validCuePosition(point.x, point.y)) {
            setStatus(
                "Beyaz top diğer toplarla çakışamaz veya masa dışına konamaz.",
                "#ffb454"
            );
            draw();
            return;
        }

        await placeCueBall(point.x, point.y);
        return;
    }

    if (!dragging) return;

    dragging = false;

    const point = getCanvasPoint(event);

    const dx = cueBall.x - point.x;
    const dy = cueBall.y - point.y;
    const distance = Math.hypot(dx, dy);

    dragPoint = null;

    if (distance <= 8 || !canShoot()) {
        draw();
        return;
    }

    const power = Math.min(distance, 180) * 0.12;

    await sendShot(
        (dx / distance) * power,
        (dy / distance) * power
    );
});

canvas.addEventListener("pointercancel", () => {
    dragging = false;
    placingCue = false;
    dragPoint = null;
    draw();
});

async function placeCueBall(x, y) {
    setStatus("Beyaz top yerleştiriliyor...");

    try {
        const { data, error } = await supabase.rpc("place_pool_cue_ball", {
            p_room_id: currentRoom.id,
            p_x: x,
            p_y: y
        });

        if (error) throw error;

        const room = Array.isArray(data) ? data[0] : data;

        if (!room) {
            throw new Error("Beyaz top yerleştirilemedi.");
        }

        handleRoomUpdate(room);
        setStatus("Beyaz top yerleştirildi. Vuruşunu yap!");

    } catch (error) {
        setStatus(error.message, "#ff6b6b");
    }
}

async function sendShot(vx, vy) {
    if (!canShoot()) return;

    setStatus("Vuruş gönderiliyor...");

    try {
        const { data, error } = await supabase.rpc("submit_pool_shot", {
            p_room_id: currentRoom.id,
            p_vx: vx,
            p_vy: vy
        });

        if (error) throw error;

        const room = Array.isArray(data) ? data[0] : data;

        if (!room) {
            throw new Error("Vuruş kaydedilemedi.");
        }

        handleRoomUpdate(room);

    } catch (error) {
        setStatus(error.message, "#ff6b6b");
    }
}

function applyShot(room) {
    if (!room || !room.is_moving || room.shot_number <= activeShotNumber) {
        return;
    }

    activeShotNumber = room.shot_number;
    isApplyingShot = true;

    shotFirstHitBallId = null;
    shotPocketedIds = [];
    shotScratch = false;

    shotRemainingBefore = {
        solid: remainingBalls("solid"),
        stripe: remainingBalls("stripe")
    };

    cueBall = balls.find(ball => ball.id === 0);

    if (!cueBall || cueBall.pocketed) {
        setStatus("Beyaz top masada bulunamadı.", "#ffb454");
        isApplyingShot = false;
        return;
    }

    cueBall.vx = Number(room.shot_vx);
    cueBall.vy = Number(room.shot_vy);

    moving = true;
    dragging = false;
    dragPoint = null;

    lastFrameTime = null;
    accumulator = 0;

    setStatus(
        room.shot_by === currentUser?.id
            ? "Vuruşun gerçekleşiyor..."
            : "Rakibin vuruş yapıyor..."
    );

    updateGameInfo();
    draw();

    requestAnimationFrame(animate);
}

function detectPocket(ball) {
    for (const pocket of pockets) {
        if (
            Math.hypot(ball.x - pocket.x, ball.y - pocket.y) <=
            pocket.capture
        ) {
            ball.pocketed = true;
            ball.vx = 0;
            ball.vy = 0;

            if (ball.id === 0) {
                shotScratch = true;
            } else if (!shotPocketedIds.includes(ball.id)) {
                shotPocketedIds.push(ball.id);
            }

            return true;
        }
    }

    return false;
}

function applyCushions(ball) {
    const cornerGap = 112;

    const nearCornerOpening =
        ball.y <= cornerGap ||
        ball.y >= H - cornerGap;

    if (ball.x < TABLE.minX && !nearCornerOpening) {
        ball.x = TABLE.minX;
        ball.vx = Math.abs(ball.vx) * 0.88;
    }

    if (ball.x > TABLE.maxX && !nearCornerOpening) {
        ball.x = TABLE.maxX;
        ball.vx = -Math.abs(ball.vx) * 0.88;
    }

    const opening =
        ball.x <= cornerGap ||
        ball.x >= W - cornerGap ||
        (ball.x >= 450 && ball.x <= 550);

    if (ball.y < TABLE.minY && !opening) {
        ball.y = TABLE.minY;
        ball.vy = Math.abs(ball.vy) * 0.88;
    }

    if (ball.y > TABLE.maxY && !opening) {
        ball.y = TABLE.maxY;
        ball.vy = -Math.abs(ball.vy) * 0.88;
    }
}

function collideBalls(a, b) {
    if (a.pocketed || b.pocketed) return;

    const dx = b.x - a.x;
    const dy = b.y - a.y;

    const distance = Math.hypot(dx, dy);
    const minDistance = a.radius + b.radius;

    if (distance === 0 || distance >= minDistance) return;

    const nx = dx / distance;
    const ny = dy / distance;

    const relativeVelocity =
        (a.vx - b.vx) * nx +
        (a.vy - b.vy) * ny;

    if (relativeVelocity <= 0) return;

    if (shotFirstHitBallId === null) {
        if (a.id === 0 && b.id !== 0) {
            shotFirstHitBallId = b.id;
        } else if (b.id === 0 && a.id !== 0) {
            shotFirstHitBallId = a.id;
        }
    }

    const overlap = minDistance - distance;

    a.x -= nx * overlap / 2;
    a.y -= ny * overlap / 2;

    b.x += nx * overlap / 2;
    b.y += ny * overlap / 2;

    const impulse = relativeVelocity * 0.96;

    a.vx -= impulse * nx;
    a.vy -= impulse * ny;

    b.vx += impulse * nx;
    b.vy += impulse * ny;
}

function updatePhysics() {
    for (const ball of balls) {
        if (ball.pocketed) continue;

        ball.x += ball.vx;
        ball.y += ball.vy;

        if (detectPocket(ball)) continue;

        applyCushions(ball);

        ball.vx *= FRICTION;
        ball.vy *= FRICTION;

        if (Math.abs(ball.vx) < REST_SPEED) ball.vx = 0;
        if (Math.abs(ball.vy) < REST_SPEED) ball.vy = 0;
    }

    for (let pass = 0; pass < 3; pass++) {
        for (let i = 0; i < balls.length; i++) {
            for (let j = i + 1; j < balls.length; j++) {
                collideBalls(balls[i], balls[j]);
            }
        }
    }

    for (const ball of balls) {
        if (!ball.pocketed) detectPocket(ball);
    }

    const stillMoving = balls.some(ball =>
        !ball.pocketed &&
        (Math.abs(ball.vx) > 0 || Math.abs(ball.vy) > 0)
    );

    updateBallCount();

    return stillMoving;
}

function animate(timestamp) {
    if (!moving) return;

    if (lastFrameTime === null) {
        lastFrameTime = timestamp;
    }

    let elapsed = Math.min(timestamp - lastFrameTime, 100);

    lastFrameTime = timestamp;
    accumulator += elapsed;

    let stillMoving = true;

    while (accumulator >= FIXED_STEP && stillMoving) {
        stillMoving = updatePhysics();
        accumulator -= FIXED_STEP;
    }

    draw();

    if (stillMoving) {
        requestAnimationFrame(animate);
    } else {
        moving = false;
        lastFrameTime = null;
        accumulator = 0;

        draw();
        updateBallCount();
        updateGameInfo();

        finishShotIfOwner();
    }
}

function calculateShotRules(shooterId) {
    const opponentId = opponentOf(shooterId);

    const rules = getRuleState();
    const groups = { ...rules.groups };

    let foul = false;
    let foulMessage = "";

    const firstHit = shotFirstHitBallId;
    const pocketed = [...shotPocketedIds];

    const shooterGroup = groups[shooterId] || null;

    const ownRemainingBefore = shooterGroup
        ? shotRemainingBefore[shooterGroup]
        : 0;

    const eightWasPocketed = pocketed.includes(8);

    if (shotScratch && eightWasPocketed) {
        foul = true;
        foulMessage = "FAUL! BEYAZ TOP VE SİYAH TOP AYNI ATIŞTA CEBE GİRDİ. OYUNU KAYBETTİN!";
    } else if (shotScratch) {
        foul = true;
        foulMessage = "FAUL! BEYAZ TOP CEBE GİRDİ. RAKİBİN BEYAZ TOPU İSTEDİĞİ YERE YERLEŞTİREBİLİR.";
    }

    if (!foul && firstHit === null) {
        foul = true;
        foulMessage = "FAUL! HİÇBİR TOPA TEMAS ETMEDİN. RAKİBİN BEYAZ TOPU YERLEŞTİREBİLİR.";
    }

    if (!foul && !shooterGroup && firstHit === 8) {
        foul = true;
        foulMessage = "FAUL! SİYAH TOPA İLK TEMAS ETTİN. ÖNCE DÜZ VEYA ÇİZGİLİ TOPLARDAN BİRİNE VURMALISIN.";
    }

    if (!foul && shooterGroup) {
        if (ownRemainingBefore === 0 && firstHit !== 8) {
            foul = true;
            foulMessage = "FAUL! TÜM KENDİ TOPLARIN BİTTİ. ARTIK İLK OLARAK SİYAH TOPA VURMALISIN.";
        } else if (ownRemainingBefore > 0 && firstHit === 8) {
            foul = true;
            foulMessage = "FAUL! SİYAH TOPA ERKEN TEMAS ETTİN. ÖNCE KENDİ GRUBUNDAKİ TÜM TOPLARI BİTİRMELİSİN.";
        } else if (
            ownRemainingBefore > 0 &&
            ballGroup(firstHit) !== shooterGroup
        ) {
            foul = true;
            foulMessage = "FAUL! RAKİBİNİN TOPUNA İLK TEMAS ETTİN. ÖNCE KENDİ TOPUNA VURMALISIN.";
        }
    }

    if (!foul && !shooterGroup && !eightWasPocketed) {
        const firstGroupBall = pocketed.find(id => ballGroup(id));

        if (firstGroupBall) {
            const selectedGroup = ballGroup(firstGroupBall);

            groups[shooterId] = selectedGroup;

            groups[opponentId] =
                selectedGroup === "solid" ? "stripe" : "solid";
        }
    }

    const finalGroup = groups[shooterId] || null;

    const ownPocketed = pocketed.some(id =>
        finalGroup && ballGroup(id) === finalGroup
    );

    let finished = false;
    let winnerId = null;

    if (eightWasPocketed) {
        finished = true;

        if (
            !foul &&
            finalGroup &&
            ownRemainingBefore === 0 &&
            firstHit === 8
        ) {
            winnerId = shooterId;
            foulMessage = "";
        } else {
            winnerId = opponentId;
            foul = true;

            if (shotScratch) {
                foulMessage = "FAUL! SİYAH TOPLA BİRLİKTE BEYAZ TOP DA CEBE GİRDİ. OYUNU KAYBETTİN!";
            } else if (ownRemainingBefore > 0) {
                foulMessage = "FAUL! SİYAH TOPU KENDİ TOPLARINI BİTİRMEDEN SOKTUN. OYUNU KAYBETTİN!";
            } else if (firstHit !== 8) {
                foulMessage = "FAUL! SİYAH TOPA İLK TEMAS ETMEDİN. OYUNU KAYBETTİN!";
            } else {
                foulMessage = "FAUL! SİYAH TOPU HATALI SOKTUN. OYUNU KAYBETTİN!";
            }
        }
    }

    let nextTurnId = shooterId;
    let ballInHandPlayerId = null;

    if (finished) {
        nextTurnId = null;
    } else if (foul) {
        nextTurnId = opponentId;
        ballInHandPlayerId = opponentId;
    } else if (!ownPocketed) {
        nextTurnId = opponentId;
    }

    if (shotScratch && !finished) {
        cueBall.pocketed = false;
        cueBall.x = 270;
        cueBall.y = 280;
        cueBall.vx = 0;
        cueBall.vy = 0;
    }

    gameOver = finished;

    return {
        groups,
        nextTurnId,
        ballInHandPlayerId,
        winnerId,
        finished,
        foul,
        foulMessage,
        pocketed,
        ownPocketed
    };
}

async function finishShotIfOwner() {
    if (!isApplyingShot || !currentRoom) return;

    isApplyingShot = false;

    const room = currentRoom;

    if (room.shot_by !== currentUser?.id) {
        setStatus("Vuruş tamamlandı. Rakibin hamlesi bekleniyor.");
        return;
    }

    if (completedShotNumber >= room.shot_number) return;

    completedShotNumber = room.shot_number;

    const result = calculateShotRules(currentUser.id);

    const gameState = {
        balls: balls.map(ball => ({
            id: ball.id,
            x: ball.x,
            y: ball.y,
            pocketed: ball.pocketed
        })),
        groups: result.groups,
        ballInHandPlayerId: result.ballInHandPlayerId,
        winnerId: result.winnerId,
        finished: result.finished,
        nextTurnId: result.nextTurnId,
        foulMessage: result.foulMessage
    };

    try {
        const { data, error } = await supabase.rpc("finish_pool_shot", {
            p_room_id: room.id,
            p_shot_number: room.shot_number,
            p_game_state: gameState
        });

        if (error) throw error;

        const updatedRoom = Array.isArray(data) ? data[0] : data;

        if (updatedRoom) {
            handleRoomUpdate(updatedRoom);
        }

        if (result.finished) {
            setStatus(
                result.winnerId === currentUser.id
                    ? "🎉 KAZANDIN! 8 NUMARALI TOPU SOKTUN!"
                    : "OYUN BİTTİ! RAKİBİN KAZANDI.",
                result.winnerId === currentUser.id
                    ? "#37d68a"
                    : "#ff6b6b"
            );
        } else if (result.foul) {
            setStatus(
                result.foulMessage + " RAKİBİN BEYAZ TOPU YERLEŞTİREBİLİR.",
                "#ffb454"
            );
        } else if (result.ownPocketed) {
            setStatus("GÜZEL! KENDİ TOPUNU SOKTUN. SIRA SENDE!");
        } else {
            setStatus("TOP SOKULMADI. SIRA RAKİBİNDE!");
        }

    } catch (error) {
        completedShotNumber = room.shot_number - 1;

        setStatus(
            "VURUŞ KAYDEDİLEMEDİ: " + error.message,
            "#ff6b6b"
        );
    }
}

function applyGameState(state) {
    if (!state || !Array.isArray(state.balls)) return;

    const stateMap = new Map(
        state.balls.map(ball => [ball.id, ball])
    );

    balls.forEach(ball => {
        const saved = stateMap.get(ball.id);

        if (!saved) return;

        ball.x = Number(saved.x);
        ball.y = Number(saved.y);
        ball.vx = 0;
        ball.vy = 0;
        ball.pocketed = Boolean(saved.pocketed);
    });

    cueBall = balls.find(ball => ball.id === 0);

    gameOver = Boolean(state.finished);
    moving = false;

    updateBallCount();
    draw();
}

function handleRoomUpdate(room) {
    if (!room) return;

    if (
        currentRoom &&
        currentRoom.id === room.id &&
        Number(room.shot_number || 0) <
        Number(currentRoom.shot_number || 0)
    ) {
        resetShotCounters();
    }

    currentRoom = room;

    renderRoomDetails(room);
    updateResultScreen(room);

    if (room.is_moving) {
        applyShot(room);
    } else if (room.game_state) {
        if (room.shot_number > completedShotNumber) {
            completedShotNumber = room.shot_number;
        }

        activeShotNumber = Math.max(
            activeShotNumber,
            Number(room.shot_number || 0)
        );

        applyGameState(room.game_state);
    }

    updateGameInfo();
    draw();
}

function renderRoomDetails(room) {
    $("roomCodeDisplay").textContent = room.room_code || "------";
    $("roomCode").value = room.room_code || "";

    const groups = room.game_state?.groups || {};

    const player1Group = groups[room.player1_id];
    const player2Group = groups[room.player2_id];

    const groupLabel = group => {
        if (group === "solid") return " · DÜZ";
        if (group === "stripe") return " · ÇİZGİLİ";
        return "";
    };

    $("player1Name").textContent =
        (room.player1_name || "Oyuncu 1") +
        groupLabel(player1Group);

    $("player2Name").textContent =
        (room.player2_name || "Rakip bekleniyor...") +
        groupLabel(player2Group);

    if (room.game_state?.abandoned) {
        const winnerName =
            room.game_state.winnerId === room.player1_id
                ? room.player1_name
                : room.player2_name;

        setStatus(
            "RAKİP OYUNU TERK ETTİ! MAÇI KAZANDIN: " + (winnerName || ""),
            "#37d68a"
        );

        return;
    }

    if (room.reset_requested_by) {
        if (room.reset_requested_by === currentUser?.id) {
            setStatus(
                "YENİDEN OYNAMA İSTEĞİN GÖNDERİLDİ. RAKİBİNİN ONAYI BEKLENİYOR.",
                "#ffb454"
            );
        } else {
            setStatus(
                "RAKİBİN YENİDEN OYNAMAK İSTİYOR. ONAYLAMAK İÇİN TEKRAR OYNA BUTONUNA BAS.",
                "#ffb454"
            );
        }

        return;
    }

    if (room.status === "finished") {
        const rules = getRuleState();

        const winnerName =
            rules.winnerId === room.player1_id
                ? room.player1_name
                : room.player2_name;

        setStatus(
            "OYUN BİTTİ! KAZANAN: " + (winnerName || "BİLİNMİYOR"),
            "#37d68a"
        );

        return;
    }

    if (room.status === "playing") {
        const rules = getRuleState();

        if (room.is_moving) {
            setStatus("TOPLAR HAREKET EDİYOR...");
        } else if (rules.foulMessage) {
            if (rules.ballInHandPlayerId === currentUser?.id) {
                setStatus(
                    rules.foulMessage + " BEYAZ TOPU İSTEDİĞİN YERE YERLEŞTİR.",
                    "#ffb454"
                );
            } else {
                setStatus(
                    rules.foulMessage + " BEYAZ TOPU RAKİBİN YERLEŞTİREBİLİR.",
                    "#ffb454"
                );
            }
        } else if (rules.ballInHandPlayerId === currentUser?.id) {
            setStatus("FAUL! BEYAZ TOPU İSTEDİĞİN YERE YERLEŞTİR.", "#ffb454");
        } else if (room.current_turn === currentUser?.id) {
            setStatus("SENİN SIRAN! VURUŞUNU YAP.");
        } else {
            setStatus("RAKİBİNİN SIRASI. BEKLE.");
        }
    } else {
        setStatus("ODA OLUŞTURULDU. RAKİP BEKLENİYOR...");
    }
}

async function subscribeRoom(roomId) {
    if (roomChannel) {
        await supabase.removeChannel(roomChannel);
    }

    roomChannel = supabase.channel("pool-room-" + roomId)
        .on(
            "postgres_changes",
            {
                event: "UPDATE",
                schema: "public",
                table: "pool_rooms",
                filter: "id=eq." + roomId
            },
            payload => handleRoomUpdate(payload.new)
        )
        .subscribe();
}

async function createRoom() {
    const button = $("createRoom");

    button.disabled = true;
    button.textContent = "LÜTFEN BEKLE...";

    try {
        const { data, error } = await supabase.rpc("create_pool_room");

        if (error) throw error;

        const room = Array.isArray(data) ? data[0] : data;

        if (!room) {
            throw new Error("ODA OLUŞTURULAMADI.");
        }

        localStorage.setItem("armoo_pool_room", room.id);

        await subscribeRoom(room.id);

        handleRoomUpdate(room);

        setStatus("ODA OLUŞTURULDU. ARKADAŞINI BEKLİYORSUN.");

    } catch (error) {
        setStatus(error.message, "#ff6b6b");
    } finally {
        button.disabled = false;
        button.textContent = "ODA OLUŞTUR";
    }
}

async function joinRoom() {
    const code = $("roomCode").value.trim().toUpperCase();

    if (code.length !== 6) {
        setStatus("6 HANELİ ODA KODU GİR.", "#ff6b6b");
        return;
    }

    const button = $("joinRoom");

    button.disabled = true;
    button.textContent = "LÜTFEN BEKLE...";

    try {
        const { data, error } = await supabase.rpc(
            "join_pool_room",
            { p_room_code: code }
        );

        if (error) throw error;

        const room = Array.isArray(data) ? data[0] : data;

        if (!room) {
            throw new Error("ODAYA KATILINAMADI.");
        }

        localStorage.setItem("armoo_pool_room", room.id);

        await subscribeRoom(room.id);

        handleRoomUpdate(room);

    } catch (error) {
        setStatus(error.message, "#ff6b6b");
    } finally {
        button.disabled = false;
        button.textContent = "ODAYA KATIL";
    }
}

async function restoreRoom() {
    const roomId = localStorage.getItem("armoo_pool_room");

    if (!roomId || !currentUser) return;

    const { data, error } = await supabase
        .from("pool_rooms")
        .select("*")
        .eq("id", roomId)
        .maybeSingle();

    if (error || !data) {
        localStorage.removeItem("armoo_pool_room");
        return;
    }

    if (
        data.player1_id !== currentUser.id &&
        data.player2_id !== currentUser.id
    ) {
        localStorage.removeItem("armoo_pool_room");
        return;
    }

    await subscribeRoom(data.id);

    handleRoomUpdate(data);
}

async function initialize() {
    setupBalls();

    $("createRoom").addEventListener("click", createRoom);
    $("joinRoom").addEventListener("click", joinRoom);
    $("resetGame").addEventListener("click", resetSharedTable);

    $("playAgainBtn").addEventListener("click", resetSharedTable);
    $("backToLobbyBtn").addEventListener("click", returnToLobby);

    createLeaveButton();

    $("copyCode").addEventListener("click", async () => {
        const code = $("roomCodeDisplay").textContent;

        if (!code || code === "------") {
            setStatus(
                "ÖNCE BİR ODA OLUŞTUR VEYA ODAYA KATIL.",
                "#ff6b6b"
            );
            return;
        }

        try {
            await navigator.clipboard.writeText(code);
            setStatus("ODA KODU KOPYALANDI!");
        } catch {
            setStatus("ODA KODUN: " + code);
        }
    });

    const { data, error } = await supabase.auth.getSession();

    if (error) {
        setStatus("OTURUM KONTROL EDİLEMEDİ.", "#ff6b6b");
        return;
    }

    currentUser = data.session?.user || null;

    if (!currentUser) {
        setStatus(
            "OYNAMAK İÇİN ÖNCE ARMOO HESABINA GİRİŞ YAPMALISIN.",
            "#ff6b6b"
        );

        $("createRoom").disabled = true;
        $("joinRoom").disabled = true;

        return;
    }

    await restoreRoom();
}

initialize();
