
import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";

// SUPABASE BAĞLANTISI
const supabaseUrl = "https://rpogafblkrztzvnbrifs.supabase.co";
const supabaseKey = "sb_publishable_qfIbW8qT7HPYp7zil63fWg_xFh5I3h9";
const supabase = createClient(supabaseUrl, supabaseKey);

// HTML ELEMANLARI
const $ = (id) => document.getElementById(id);

const lobby = $("xoxLobby");
const gameArea = $("xoxGame");
const message = $("xoxMessage");
const statusText = $("xoxStatus");

const createButton = $("createRoomButton");
const joinButton = $("joinRoomButton");
const roomCodeInput = $("roomCodeInput");

const roomCodeDisplay = $("roomCodeDisplay");
const copyRoomButton = $("copyRoomButton");
const leaveRoomButton = $("leaveRoomButton");
const rematchButton = $("rematchButton");

const player1Name = $("player1Name");
const player2Name = $("player2Name");
const player1Card = $("player1Card");
const player2Card = $("player2Card");

const player1ScoreName = $("player1ScoreName");
const player2ScoreName = $("player2ScoreName");
const player1Wins = $("player1Wins");
const player2Wins = $("player2Wins");
const drawCount = $("drawCount");
const totalMatches = $("totalMatches");

const cells = [...document.querySelectorAll(".xox-cell")];

const guestArea = $("guestArea");
const userArea = $("userArea");
const welcomeUser = $("welcomeUser");
const navBalanceValue = $("navBalanceValue");
const profileLink = $("profileLink");

const loginModal = $("loginModal");
const loginButton = $("loginButton");
const registerButton = $("registerButton");
const closeLogin = $("closeLogin");
const loginView = $("loginView");
const registerView = $("registerView");
const showRegister = $("showRegister");
const showLogin = $("showLogin");
const loginForm = $("loginForm");
const registerForm = $("registerForm");
const logoutButton = $("logoutButton");

// OYUN DURUMU
let currentUser = null;
let currentRoom = null;
let currentSubscription = null;
let playerNames = {};
let moveInProgress = false;
let rematchInProgress = false;
let balanceChannel = null;
let restoringRoom = false;

// --------------------------------------------------
// ODA HATIRLAMA SİSTEMİ
// --------------------------------------------------

function getSavedRoomKey(userId) {
    return "armoo_xox_active_room_" + userId;
}

function saveActiveRoom(roomId) {
    if (!currentUser || !roomId) return;

    try {
        localStorage.setItem(
            getSavedRoomKey(currentUser.id),
            roomId
        );
    } catch (error) {
        console.error("Oda kaydedilemedi:", error);
    }
}

function getSavedRoom() {
    if (!currentUser) return null;

    try {
        return localStorage.getItem(
            getSavedRoomKey(currentUser.id)
        );
    } catch (error) {
        console.error("Kayıtlı oda okunamadı:", error);
        return null;
    }
}

function clearSavedRoom(userId = currentUser?.id) {
    if (!userId) return;

    try {
        localStorage.removeItem(getSavedRoomKey(userId));
    } catch (error) {
        console.error("Kayıtlı oda silinemedi:", error);
    }
}

async function restoreSavedRoom() {
    if (!currentUser || restoringRoom) return;

    const savedRoomId = getSavedRoom();

    if (!savedRoomId) return;

    if (currentRoom?.id === savedRoomId) return;

    restoringRoom = true;

    setMessage("Önceki oyun odan yükleniyor...");

    const success = await openRoom(savedRoomId, true);

    if (!success) {
        clearSavedRoom();
        showLobby();
        setMessage(
            "Önceki oda artık erişilebilir değil. Yeni bir oda oluşturabilir veya başka bir odaya katılabilirsin.",
            "error"
        );
    }

    restoringRoom = false;
}

// --------------------------------------------------
// YARDIMCI FONKSİYONLAR
// --------------------------------------------------

function setMessage(text, type = "") {
    message.textContent = text;
    message.className = "xox-message";

    if (type) {
        message.classList.add(type);
    }
}

function setStatus(text) {
    statusText.textContent = text;
}

function setLoading(button, loading, normalText) {
    button.disabled = loading;
    button.textContent = loading ? "BEKLEYİN..." : normalText;
}

function getRoomData(data) {
    if (Array.isArray(data)) {
        return data[0] || null;
    }

    return data || null;
}

function showLoginModal(view = "login") {
    loginModal.hidden = false;
    loginView.hidden = view !== "login";
    registerView.hidden = view !== "register";
}

function closeLoginModal() {
    loginModal.hidden = true;
}

function showLobby() {
    lobby.style.display = "block";
    gameArea.style.display = "none";
}

function showGame() {
    lobby.style.display = "none";
    gameArea.style.display = "block";
}

function formatError(error) {
    const text = error?.message || "Beklenmeyen bir hata oluştu.";
    const lower = text.toLowerCase();

    if (lower.includes("not authenticated")) {
        return "Oynamak için hesabına giriş yapmalısın.";
    }

    if (lower.includes("not your turn")) {
        return "Şu anda senin sıran değil.";
    }

    if (lower.includes("cell is occupied")) {
        return "Bu kare zaten dolu.";
    }

    if (lower.includes("room not found")) {
        return "Bu oda bulunamadı.";
    }

    if (lower.includes("room is full")) {
        return "Bu oda zaten dolu.";
    }

    if (lower.includes("already started")) {
        return "Bu oyun zaten başlamış.";
    }

    if (lower.includes("invalid room code")) {
        return "Oda kodu geçersiz.";
    }

    if (lower.includes("game is not finished")) {
        return "Önce mevcut maç bitmeli.";
    }

    if (lower.includes("not a player")) {
        return "Bu odanın oyuncusu değilsin.";
    }

    if (lower.includes("second player is missing")) {
        return "İkinci oyuncu henüz katılmadı.";
    }

    return text;
}

// --------------------------------------------------
// KULLANICI VE PROFİL
// --------------------------------------------------

async function loadUserProfile() {
    if (!currentUser) return;

    const { data, error } = await supabase
        .from("profiles")
        .select("username")
        .eq("user_id", currentUser.id)
        .maybeSingle();

    if (error) {
        console.error("Profil yüklenemedi:", error.message);
    }

    welcomeUser.textContent =
        data?.username || currentUser.email?.split("@")[0] || "Kullanıcı";

    profileLink.href = "profile.html";
}

async function loadBalance() {
    if (!currentUser) return;

    const { data, error } = await supabase
        .from("user_balances")
        .select("balance")
        .eq("user_id", currentUser.id)
        .maybeSingle();

    if (error) {
        console.error("Bakiye yüklenemedi:", error.message);
        return;
    }

    navBalanceValue.textContent = data
        ? Number(data.balance).toLocaleString("tr-TR") + " AC"
        : "0 AC";
}

function startBalanceRealtime() {
    if (balanceChannel) {
        supabase.removeChannel(balanceChannel);
        balanceChannel = null;
    }

    if (!currentUser) return;

    balanceChannel = supabase
        .channel("xox-balance-" + currentUser.id)
        .on(
            "postgres_changes",
            {
                event: "*",
                schema: "public",
                table: "user_balances",
                filter: "user_id=eq." + currentUser.id
            },
            loadBalance
        )
        .subscribe();
}

async function updateNavigation() {
    if (!currentUser) {
        guestArea.hidden = false;
        userArea.hidden = true;

        createButton.disabled = true;
        joinButton.disabled = true;

        setMessage("Oyun oynamak için önce hesabına giriş yapmalısın.");

        if (balanceChannel) {
            supabase.removeChannel(balanceChannel);
            balanceChannel = null;
        }

        return;
    }

    guestArea.hidden = true;
    userArea.hidden = false;

    createButton.disabled = false;
    joinButton.disabled = false;

    await Promise.all([
        loadUserProfile(),
        loadBalance()
    ]);

    startBalanceRealtime();
}

// --------------------------------------------------
// GİRİŞ VE KAYIT
// --------------------------------------------------

loginButton.addEventListener("click", () => {
    showLoginModal("login");
});

registerButton.addEventListener("click", () => {
    showLoginModal("register");
});

closeLogin.addEventListener("click", closeLoginModal);

showRegister.addEventListener("click", () => {
    showLoginModal("register");
});

showLogin.addEventListener("click", () => {
    showLoginModal("login");
});

loginModal.addEventListener("click", (event) => {
    if (event.target === loginModal) {
        closeLoginModal();
    }
});

loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const email = $("loginEmail").value.trim();
    const password = $("loginPassword").value;

    const submitButton = loginForm.querySelector('button[type="submit"]');

    submitButton.disabled = true;
    submitButton.textContent = "GİRİŞ YAPILIYOR...";

    const { error } = await supabase.auth.signInWithPassword({
        email,
        password
    });

    submitButton.disabled = false;
    submitButton.textContent = "Giriş Yap";

    if (error) {
        alert("Giriş başarısız: " + formatError(error));
        return;
    }

    loginForm.reset();
    closeLoginModal();
});

registerForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const username = $("registerUsername").value.trim();
    const email = $("registerEmail").value.trim();
    const password = $("registerPassword").value;
    const passwordRepeat = $("registerPasswordRepeat").value;

    if (username.length < 3) {
        alert("Kullanıcı adı en az 3 karakter olmalı.");
        return;
    }

    if (password.length < 6) {
        alert("Şifre en az 6 karakter olmalı.");
        return;
    }

    if (password !== passwordRepeat) {
        alert("Şifreler birbiriyle eşleşmiyor.");
        return;
    }

    const submitButton = registerForm.querySelector('button[type="submit"]');

    submitButton.disabled = true;
    submitButton.textContent = "HESAP OLUŞTURULUYOR...";

    const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
            data: {
                username
            }
        }
    });

    submitButton.disabled = false;
    submitButton.textContent = "Hesap Oluştur";

    if (error) {
        alert("Kayıt başarısız: " + formatError(error));
        return;
    }

    registerForm.reset();

    if (data.session) {
        closeLoginModal();
        alert("Hesabın başarıyla oluşturuldu. ARMOO'ya hoş geldin!");
    } else {
        alert("Hesabın oluşturuldu. E-posta doğrulaması gerekiyorsa gelen kutunu kontrol et.");
    }
});

logoutButton.addEventListener("click", async () => {
    await leaveCurrentRoom(true);

    const { error } = await supabase.auth.signOut();

    if (error) {
        alert("Çıkış yapılamadı: " + formatError(error));
    } else {
        currentUser = null;
        showLobby();
    }
});

// --------------------------------------------------
// ODA OLUŞTURMA
// --------------------------------------------------

createButton.addEventListener("click", async () => {
    if (!currentUser) {
        showLoginModal();
        return;
    }

    setLoading(createButton, true, "ODA OLUŞTUR");
    setMessage("Oyun odası hazırlanıyor...");

    const { data, error } = await supabase.rpc("create_xox_room");

    setLoading(createButton, false, "ODA OLUŞTUR");

    if (error) {
        console.error("Oda oluşturma hatası:", error);
        setMessage("Oda oluşturulamadı: " + formatError(error), "error");
        return;
    }

    const room = getRoomData(data);

    if (!room || !room.id) {
        setMessage("Oda oluşturuldu ancak oda bilgisi alınamadı.", "error");
        return;
    }

    await openRoom(room.id);
});

// --------------------------------------------------
// ODAYA KATILMA
// --------------------------------------------------

joinButton.addEventListener("click", async () => {
    if (!currentUser) {
        showLoginModal();
        return;
    }

    const code = roomCodeInput.value.trim().toUpperCase();

    if (!/^[A-Z0-9]{6}$/.test(code)) {
        setMessage("Lütfen 6 karakterli geçerli bir oda kodu gir.", "error");
        return;
    }

    setLoading(joinButton, true, "ODAYA KATIL");
    setMessage("Odaya bağlanılıyor...");

    const { data, error } = await supabase.rpc("join_xox_room", {
        p_room_code: code
    });

    setLoading(joinButton, false, "ODAYA KATIL");

    if (error) {
        console.error("Odaya katılma hatası:", error);
        setMessage(formatError(error), "error");
        return;
    }

    const room = getRoomData(data);

    if (!room || !room.id) {
        setMessage("Oda bilgisi alınamadı.", "error");
        return;
    }

    roomCodeInput.value = "";

    await openRoom(room.id);
});

roomCodeInput.addEventListener("input", () => {
    roomCodeInput.value = roomCodeInput.value
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, "");
});

roomCodeInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
        joinButton.click();
    }
});

// --------------------------------------------------
// ODA BİLGİLERİ
// --------------------------------------------------

async function loadPlayerNames(room) {
    const ids = [room.player1_id, room.player2_id].filter(Boolean);

    playerNames = {};

    if (ids.length === 0) return;

    const { data, error } = await supabase
        .from("profiles")
        .select("user_id, username")
        .in("user_id", ids);

    if (error) {
        console.error("Oyuncu isimleri yüklenemedi:", error.message);
        return;
    }

    for (const profile of data || []) {
        playerNames[profile.user_id] = profile.username;
    }
}

async function openRoom(roomId, isRestore = false) {
    if (currentSubscription) {
        await supabase.removeChannel(currentSubscription);
        currentSubscription = null;
    }

    const { data, error } = await supabase
        .from("xox_rooms")
        .select("*")
        .eq("id", roomId)
        .single();

    if (error || !data) {
        console.error("Oda yüklenemedi:", error);

        if (!isRestore) {
            setMessage(
                "Oda bilgileri alınamadı: " + formatError(error),
                "error"
            );
        }

        return false;
    }

    if (
        data.player1_id !== currentUser?.id &&
        data.player2_id !== currentUser?.id
    ) {
        console.error("Kullanıcı bu odanın oyuncusu değil.");
        return false;
    }

    currentRoom = data;

    // Odayı kullanıcıya özel olarak hatırla
    saveActiveRoom(data.id);

    await loadPlayerNames(currentRoom);

    showGame();
    renderGame();

    currentSubscription = supabase
        .channel("xox-room-" + roomId)
        .on(
            "postgres_changes",
            {
                event: "*",
                schema: "public",
                table: "xox_rooms",
                filter: "id=eq." + roomId
            },
            async () => {
                await refreshRoom();
            }
        )
        .subscribe((status) => {
            if (status === "CHANNEL_ERROR") {
                console.error("XOX gerçek zamanlı bağlantı hatası.");
            }
        });

    return true;
}

async function refreshRoom() {
    if (!currentRoom) return;

    const roomId = currentRoom.id;

    const { data, error } = await supabase
        .from("xox_rooms")
        .select("*")
        .eq("id", roomId)
        .single();

    if (error) {
        console.error("Oda güncellenemedi:", error.message);
        return;
    }

    currentRoom = data;

    await loadPlayerNames(currentRoom);

    renderGame();
}

// --------------------------------------------------
// SKOR TABLOSU
// --------------------------------------------------

function renderScoreboard(room) {
    const p1Wins = Number(room.player1_wins || 0);
    const p2Wins = Number(room.player2_wins || 0);
    const draws = Number(room.draws || 0);

    player1ScoreName.textContent =
        (playerNames[room.player1_id] || "Oyuncu 1") + " · X";

    player2ScoreName.textContent =
        (room.player2_id
            ? (playerNames[room.player2_id] || "Oyuncu 2")
            : "Oyuncu 2") + " · O";

    player1Wins.textContent = p1Wins;
    player2Wins.textContent = p2Wins;
    drawCount.textContent = draws;

    totalMatches.textContent = p1Wins + p2Wins + draws;
}

// --------------------------------------------------
// TEKRAR OYNAMA BUTONU
// --------------------------------------------------

function renderRematch(room) {
    const isFinished = room.status === "finished";
    const isPlayer1 = room.player1_id === currentUser.id;
    const isPlayer2 = room.player2_id === currentUser.id;

    rematchButton.hidden = !isFinished;

    if (!isFinished) {
        rematchButton.disabled = false;
        rematchButton.textContent = "TEKRAR OYNA";
        return;
    }

    if (!isPlayer1 && !isPlayer2) {
        rematchButton.disabled = true;
        rematchButton.textContent = "OYUNCU DEĞİLSİN";
        return;
    }

    const myReady = isPlayer1
        ? room.player1_rematch_ready
        : room.player2_rematch_ready;

    const opponentReady = isPlayer1
        ? room.player2_rematch_ready
        : room.player1_rematch_ready;

    if (myReady) {
        rematchButton.disabled = true;
        rematchButton.textContent = "İSTEĞİN GÖNDERİLDİ";
    } else if (opponentReady) {
        rematchButton.disabled = false;
        rematchButton.textContent = "RAKİBİN BEKLİYOR · KABUL ET";
    } else {
        rematchButton.disabled = false;
        rematchButton.textContent = "TEKRAR OYNA";
    }
}

rematchButton.addEventListener("click", async () => {
    if (!currentRoom || !currentUser || rematchInProgress) return;

    if (currentRoom.status !== "finished") return;

    rematchInProgress = true;
    rematchButton.disabled = true;
    rematchButton.textContent = "İŞLENİYOR...";

    const { data, error } = await supabase.rpc("request_xox_rematch", {
        p_room_id: currentRoom.id
    });

    rematchInProgress = false;

    if (error) {
        console.error("Tekrar oynama isteği hatası:", error);

        await refreshRoom();

        alert("Tekrar oynama isteği gönderilemedi: " + formatError(error));
        return;
    }

    const updatedRoom = getRoomData(data);

    if (updatedRoom) {
        currentRoom = updatedRoom;
        await loadPlayerNames(currentRoom);
        renderGame();
    } else {
        await refreshRoom();
    }
});

// --------------------------------------------------
// OYUN EKRANINI GÜNCELLEME
// --------------------------------------------------

function renderGame() {
    if (!currentRoom || !currentUser) return;

    const room = currentRoom;

    roomCodeDisplay.textContent = room.room_code;

    player1Name.textContent =
        playerNames[room.player1_id] || "Oyuncu 1";

    player2Name.textContent = room.player2_id
        ? (playerNames[room.player2_id] || "Oyuncu 2")
        : "Rakip bekleniyor...";

    const isPlayer1 = room.player1_id === currentUser.id;
    const isPlayer2 = room.player2_id === currentUser.id;
    const mySymbol = isPlayer1 ? "X" : isPlayer2 ? "O" : null;

    const isMyTurn = room.current_turn === currentUser.id;
    const isWaiting = room.status === "waiting";
    const isFinished = room.status === "finished";

    player1Card.classList.toggle(
        "active",
        room.current_turn === room.player1_id && !isFinished
    );

    player2Card.classList.toggle(
        "active",
        Boolean(room.player2_id) &&
        room.current_turn === room.player2_id &&
        !isFinished
    );

    renderScoreboard(room);
    renderRematch(room);

    if (isWaiting) {
        setStatus("Rakip oyuncunun katılması bekleniyor...");
    } else if (isFinished && room.winner_id) {
        if (room.winner_id === currentUser.id) {
            setStatus("🎉 KAZANDIN! Tebrikler!");
        } else {
            setStatus("Oyun sona erdi. Rakibin kazandı.");
        }
    } else if (isFinished) {
        setStatus("🤝 Oyun berabere bitti!");
    } else if (isMyTurn) {
        setStatus("Sıra sende! Hamleni yap.");
    } else {
        setStatus("Rakibinin hamlesi bekleniyor...");
    }

    if (isFinished) {
        const opponentReady = isPlayer1
            ? room.player2_rematch_ready
            : room.player1_rematch_ready;

        const myReady = isPlayer1
            ? room.player1_rematch_ready
            : room.player2_rematch_ready;

        if (myReady) {
            setStatus("⏳ Tekrar oynama isteğin gönderildi. Rakibin bekleniyor...");
        } else if (opponentReady) {
            setStatus("🔔 Rakibin tekrar oynamak istiyor. Sen de kabul edebilirsin!");
        }
    }

    const board = Array.isArray(room.board) ? room.board : [];

    cells.forEach((cell, index) => {
        const value = board[index];

        cell.textContent = value || "";
        cell.classList.toggle("symbol-x", value === "X");
        cell.classList.toggle("symbol-o", value === "O");

        const occupied = value !== null && value !== undefined;

        cell.disabled =
            isWaiting ||
            isFinished ||
            !isMyTurn ||
            occupied ||
            moveInProgress ||
            !mySymbol;
    });
}

// --------------------------------------------------
// HAMLE YAPMA
// --------------------------------------------------

cells.forEach((cell) => {
    cell.addEventListener("click", async () => {
        if (!currentRoom || !currentUser || moveInProgress) return;

        const cellIndex = Number(cell.dataset.cell);

        if (!Number.isInteger(cellIndex) || cellIndex < 0 || cellIndex > 8) {
            return;
        }

        if (currentRoom.status !== "playing") return;

        if (currentRoom.current_turn !== currentUser.id) {
            setStatus("Şu anda senin sıran değil.");
            return;
        }

        moveInProgress = true;
        renderGame();

        const { error } = await supabase.rpc("make_xox_move", {
            p_room_id: currentRoom.id,
            p_cell: cellIndex
        });

        moveInProgress = false;

        if (error) {
            console.error("Hamle hatası:", error);

            await refreshRoom();

            setStatus(formatError(error));
            return;
        }

        await refreshRoom();
    });
});

// --------------------------------------------------
// ODA KODUNU KOPYALAMA
// --------------------------------------------------

copyRoomButton.addEventListener("click", async () => {
    if (!currentRoom) return;

    try {
        await navigator.clipboard.writeText(currentRoom.room_code);

        copyRoomButton.textContent = "KOPYALANDI!";

        setTimeout(() => {
            copyRoomButton.textContent = "KODU KOPYALA";
        }, 1800);
    } catch (error) {
        alert("Kod: " + currentRoom.room_code);
    }
});

// --------------------------------------------------
// LOBİYE DÖNME
// --------------------------------------------------

async function leaveCurrentRoom(clearSaved = true) {
    const userId = currentUser?.id;

    if (currentSubscription) {
        await supabase.removeChannel(currentSubscription);
        currentSubscription = null;
    }

    if (clearSaved && userId) {
        clearSavedRoom(userId);
    }

    currentRoom = null;
    playerNames = {};
    moveInProgress = false;
    rematchInProgress = false;

    cells.forEach((cell) => {
        cell.textContent = "";
        cell.disabled = true;
        cell.classList.remove("symbol-x", "symbol-o");
    });

    rematchButton.hidden = true;
    rematchButton.disabled = false;
}

leaveRoomButton.addEventListener("click", async () => {
    await leaveCurrentRoom(true);
    showLobby();

    setMessage("Lobiye döndün. Oda bağlantın kapatıldı; maç skorları korunur.");
});

// --------------------------------------------------
// OTURUM KONTROLÜ
// --------------------------------------------------

async function initialize() {
    const { data, error } = await supabase.auth.getSession();

    if (error) {
        console.error("Oturum kontrolü hatası:", error);
    }

    currentUser = data?.session?.user || null;

    await updateNavigation();

    if (currentUser) {
        await restoreSavedRoom();
    } else {
        showLobby();
    }
}

supabase.auth.onAuthStateChange((event, session) => {
    currentUser = session?.user || null;

    if (event === "SIGNED_OUT") {
        leaveCurrentRoom(true);
        showLobby();
        updateNavigation();
        return;
    }

    if (event === "SIGNED_IN" || event === "TOKEN_REFRESHED") {
        updateNavigation().then(() => {
            if (event === "SIGNED_IN") {
                restoreSavedRoom();
            }
        });
    }
});

initialize();
