
import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";

const supabaseUrl = "https://rpogafblkrztzvnbrifs.supabase.co";
const supabaseKey = "sb_publishable_qfIbW8qT7HPYp7zil63fWg_xFh5I3h9";
const supabase = createClient(supabaseUrl, supabaseKey);

const $ = (id) => document.getElementById(id);

const loginModal = $("loginModal");
const loginView = $("loginView");
const registerView = $("registerView");

const guestArea = $("guestArea");
const userArea = $("userArea");
const welcomeUser = $("welcomeUser");
const loginButton = $("loginButton");
const registerButton = $("registerButton");
const logoutButton = $("logoutButton");
const profileLink = $("profileLink");
const heroJoinButton = $("heroJoinButton");

const navBalanceValue = $("navBalanceValue");

const chatToggle = $("chatToggle");
const chatWindow = $("chatWindow");
const chatClose = $("chatClose");
const chatMessages = $("chatMessages");
const chatForm = $("chatForm");
const chatInput = $("chatInput");
const chatStatus = $("chatStatus");
const chatSend = $("chatSend");

let currentUser = null;
let chatChannel = null;
let balanceChannel = null;
let chatLoading = false;
let balanceLoading = false;
let lastVisitRecordedUserId = null;

function formatNumber(value) {
    return Number(value || 0).toLocaleString("tr-TR");
}

function openLogin() {
    if (!loginModal) return;

    if (loginView) loginView.hidden = false;
    if (registerView) registerView.hidden = true;

    loginModal.hidden = false;
    loginModal.classList.add("active");
}

function openRegister() {
    if (!loginModal) return;

    if (loginView) loginView.hidden = true;
    if (registerView) registerView.hidden = false;

    loginModal.hidden = false;
    loginModal.classList.add("active");
}

function closeLogin() {
    if (!loginModal) return;

    loginModal.classList.remove("active");
    loginModal.hidden = true;
}

async function loadUserBalance(userId) {
    if (!userId || balanceLoading || !navBalanceValue) return;

    balanceLoading = true;
    navBalanceValue.textContent = "Yükleniyor...";

    try {
        const { data, error } = await supabase
            .from("user_balances")
            .select("balance")
            .eq("user_id", userId)
            .maybeSingle();

        if (error) {
            console.error("AC bakiyesi yüklenemedi:", error.message);

            if (currentUser?.id === userId) {
                navBalanceValue.textContent = "— AC";
            }

            return;
        }

        if (currentUser?.id !== userId) return;

        const balance = data?.balance ?? 0;
        navBalanceValue.textContent = `${formatNumber(balance)} AC`;

    } catch (error) {
        console.error("AC bakiyesi beklenmeyen hata:", error);

        if (currentUser?.id === userId) {
            navBalanceValue.textContent = "— AC";
        }
    } finally {
        balanceLoading = false;
    }
}

async function updateUserArea(user) {
    if (user === undefined) {
        const { data, error } = await supabase.auth.getSession();

        if (error) {
            console.error("Oturum kontrol hatası:", error.message);
            return;
        }

        user = data.session?.user ?? null;
    }

    currentUser = user;

    if (!user) {
        lastVisitRecordedUserId = null;
    } else if (lastVisitRecordedUserId !== user.id) {
        lastVisitRecordedUserId = user.id;
        void recordDailyVisit(user.id);
    }

    if (!user) {
        if (guestArea) guestArea.hidden = false;
        if (userArea) userArea.hidden = true;

        if (navBalanceValue) navBalanceValue.textContent = "— AC";

        if (chatStatus) {
            chatStatus.textContent = "Sohbete katılmak için giriş yap.";
        }

        if (chatMessages) {
            chatMessages.innerHTML =
                '<p class="chat-loading">Sohbeti kullanmak için giriş yapmalısın.</p>';
        }

        if (balanceChannel) {
            supabase.removeChannel(balanceChannel);
            balanceChannel = null;
        }

        return;
    }

    if (guestArea) guestArea.hidden = true;
    if (userArea) userArea.hidden = false;

    const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("username")
        .eq("user_id", user.id)
        .maybeSingle();

    if (profileError) {
        console.error("Profil yükleme hatası:", profileError.message);
    }

    if (currentUser?.id !== user.id) return;

    const username =
        profile?.username ||
        user.user_metadata?.username ||
        user.email?.split("@")[0] ||
        "Kullanıcı";

    if (welcomeUser) {
        welcomeUser.textContent = "Merhaba, " + username;
    }

    if (profileLink) {
        profileLink.href = "profile.html?id=" + encodeURIComponent(user.id);
    }

    if (chatStatus) {
        chatStatus.textContent = "Mesajını toplulukla paylaş.";
    }

    await loadUserBalance(user.id);
    startBalanceRealtime(user.id);

    if (chatWindow && !chatWindow.hidden) {
        await loadChatMessages();
    }
}

function startBalanceRealtime(userId) {
    if (balanceChannel) {
        supabase.removeChannel(balanceChannel);
        balanceChannel = null;
    }

    balanceChannel = supabase
        .channel("armoo-balance-" + userId)
        .on(
            "postgres_changes",
            {
                event: "*",
                schema: "public",
                table: "user_balances",
                filter: "user_id=eq." + userId
            },
            () => {
                if (currentUser?.id === userId) {
                    loadUserBalance(userId);
                }
            }
        )
        .subscribe(status => {
            if (status === "SUBSCRIBED") {
                console.log("Armoo AC bakiye bağlantısı aktif.");
            }
        });
}

chatToggle?.addEventListener("click", async () => {
    if (!chatWindow) return;

    chatWindow.hidden = !chatWindow.hidden;

    if (!chatWindow.hidden) {
        if (currentUser) {
            await loadChatMessages();
            chatInput?.focus();
        } else {
            if (chatMessages) {
                chatMessages.innerHTML =
                    '<p class="chat-loading">Sohbete katılmak için önce giriş yapmalısın.</p>';
            }

            if (chatStatus) {
                chatStatus.textContent = "Mesaj göndermek için giriş yap.";
            }
        }
    }
});

chatClose?.addEventListener("click", () => {
    if (chatWindow) chatWindow.hidden = true;
});

async function loadChatMessages() {
    if (
        !currentUser ||
        chatLoading ||
        !chatWindow ||
        chatWindow.hidden ||
        !chatMessages
    ) {
        return;
    }

    chatLoading = true;

    try {
        const { data: messages, error } = await supabase
            .from("chat_messages")
            .select("*")
            .order("created_at", { ascending: false })
            .limit(100);

        if (error) {
            console.error("Sohbet yükleme hatası:", error.message);
            chatMessages.innerHTML =
                '<p class="chat-loading">Mesajlar yüklenemedi.</p>';
            return;
        }

        const orderedMessages = (messages || []).reverse();
        chatMessages.innerHTML = "";

        if (!orderedMessages.length) {
            chatMessages.innerHTML =
                '<p class="chat-loading">Henüz mesaj yok. İlk mesajı sen gönder!</p>';
            return;
        }

        const userIds = [
            ...new Set(orderedMessages.map(message => message.user_id))
        ];

        const { data: profiles, error: profileError } = await supabase
            .from("profiles")
            .select("user_id, username")
            .in("user_id", userIds);

        if (profileError) {
            console.error("Sohbet profil hatası:", profileError.message);
        }

        const profileMap = {};

        (profiles || []).forEach(profile => {
            profileMap[profile.user_id] = profile.username;
        });

        orderedMessages.forEach(message => {
            const element = document.createElement("div");
            element.className = "chat-message";

            const author = document.createElement("div");
            author.className = "chat-message-author";

            const name = profileMap[message.user_id] || "Kullanıcı";

            author.textContent =
                message.user_id === currentUser.id
                    ? name + " (Sen)"
                    : name;

            const content = document.createElement("div");
            content.className = "chat-message-content";
            content.textContent = message.content;

            const time = document.createElement("small");
            time.className = "chat-message-time";
            time.textContent = new Date(message.created_at).toLocaleTimeString(
                "tr-TR",
                {
                    hour: "2-digit",
                    minute: "2-digit"
                }
            );

            element.append(author, content, time);
            chatMessages.appendChild(element);
        });

        chatMessages.scrollTop = chatMessages.scrollHeight;

    } catch (error) {
        console.error("Sohbet beklenmeyen hata:", error);

        chatMessages.innerHTML =
            '<p class="chat-loading">Sohbet şu anda açılamıyor.</p>';

    } finally {
        chatLoading = false;
    }
}

chatForm?.addEventListener("submit", async event => {
    event.preventDefault();

    if (!currentUser) {
        alert("Mesaj göndermek için önce giriş yapmalısın!");
        openLogin();
        return;
    }

    const content = chatInput?.value.trim();

    if (!content) return;

    if (content.length > 500) {
        alert("Mesaj en fazla 500 karakter olabilir.");
        return;
    }

    if (chatSend) chatSend.disabled = true;

    const { error } = await supabase
        .from("chat_messages")
        .insert({
            user_id: currentUser.id,
            content
        });

    if (chatSend) chatSend.disabled = false;

    if (error) {
        console.error("Mesaj gönderme hatası:", error.message);
        alert("Mesaj gönderilemedi: " + error.message);
        return;
    }

    chatInput.value = "";

    await loadChatMessages();
    chatInput.focus();
});

function startChatRealtime() {
    if (chatChannel) return;

    chatChannel = supabase
        .channel("armoo-live-chat")
        .on(
            "postgres_changes",
            {
                event: "INSERT",
                schema: "public",
                table: "chat_messages"
            },
            () => {
                if (currentUser && chatWindow && !chatWindow.hidden) {
                    loadChatMessages();
                }
            }
        )
        .subscribe(status => {
            if (status === "SUBSCRIBED") {
                console.log("Armoo sohbet bağlantısı aktif.");
            }
        });
}

loginButton?.addEventListener("click", openLogin);
registerButton?.addEventListener("click", openRegister);

heroJoinButton?.addEventListener("click", () => {
    if (currentUser) {
        $("games")?.scrollIntoView({ behavior: "smooth" });
    } else {
        openRegister();
    }
});

profileLink?.addEventListener("click", event => {
    if (!currentUser) {
        event.preventDefault();
        openLogin();
    }
});

$("showRegister")?.addEventListener("click", event => {
    event.preventDefault();
    openRegister();
});

$("showLogin")?.addEventListener("click", event => {
    event.preventDefault();
    openLogin();
});

$("closeLogin")?.addEventListener("click", closeLogin);

loginModal?.addEventListener("click", event => {
    if (event.target === loginModal) {
        closeLogin();
    }
});

$("registerForm")?.addEventListener("submit", async event => {
    event.preventDefault();

    const username = $("registerUsername").value.trim();
    const email = $("registerEmail").value.trim();
    const password = $("registerPassword").value;
    const repeat = $("registerPasswordRepeat").value;

    if (username.length < 3) {
        alert("Kullanıcı adı en az 3 karakter olmalı.");
        return;
    }

    if (password.length < 6) {
        alert("Şifren en az 6 karakter olmalı.");
        return;
    }

    if (password !== repeat) {
        alert("Şifreler eşleşmiyor!");
        return;
    }

    const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
            data: { username, avatar_url: DEFAULT_AVATAR }
        }
    });

    if (error) {
        alert("Kayıt başarısız: " + error.message);
        return;
    }

    event.target.reset();

    if (data.user && data.session) {
        alert("Kayıt başarılı!");
        closeLogin();
        await updateUserArea(data.user);
    } else {
        alert(
            "Kayıt başarılı! E-posta doğrulaması gerekiyorsa gelen kutunu kontrol et."
        );
        openLogin();
    }
});

$("loginForm")?.addEventListener("submit", async event => {
    event.preventDefault();

    const email = $("loginEmail").value.trim();
    const password = $("loginPassword").value;

    const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password
    });

    if (error) {
        alert("Giriş başarısız: " + error.message);
        return;
    }

    alert("Başarıyla giriş yaptın!");

    event.target.reset();
    closeLogin();

    await updateUserArea(data.user);
});

logoutButton?.addEventListener("click", async () => {
    const { error } = await supabase.auth.signOut();

    if (error) {
        alert("Çıkış yapılamadı: " + error.message);
        return;
    }

    await updateUserArea(null);
    alert("Başarıyla çıkış yaptın!");
});

supabase.auth.onAuthStateChange((_event, session) => {
    queueMicrotask(() => {
        updateUserArea(session?.user ?? null);
    });
});

const DEFAULT_AVATAR = "data:image/svg+xml;charset=UTF-8," + encodeURIComponent(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
    <rect width="100" height="100" rx="50" fill="#171b2b"/>
    <circle cx="50" cy="50" r="45" fill="none" stroke="#b18cff" stroke-width="2"/>
    <path d="M26 70 48 27h8l22 43H64l-5-11H40l-5 11z" fill="#f0e8ff"/>
    <path d="M45 49h10l-5-11z" fill="#b18cff"/>
    <circle cx="77" cy="72" r="5" fill="#b18cff"/>
</svg>`);

function makeAvatar(url, username, className) {
    const image = document.createElement("img");
    image.className = className;
    image.src = url || DEFAULT_AVATAR;
    image.alt = username ? username + " profil fotoğrafı" : "ARMOO profil fotoğrafı";
    image.loading = "lazy";
    image.onerror = () => {
        if (image.src !== DEFAULT_AVATAR) {
            image.src = DEFAULT_AVATAR;
        }
    };
    return image;
}

function roleLabel(role) {
    const normalized = String(role || "ÜYE").trim().toLocaleUpperCase("tr-TR");

    if (normalized.includes("FOUNDER") || normalized.includes("KURUCU")) {
        return { label: "KURUCU", className: "role-founder" };
    }
    if (normalized.includes("ADMIN")) {
        return { label: "ADMIN", className: "role-admin" };
    }
    if (normalized.includes("MOD")) {
        return { label: "MODERATÖR", className: "role-moderator" };
    }
    if (normalized.includes("VIP")) {
        return { label: "VIP", className: "role-vip" };
    }

    return { label: "ÜYE", className: "role-member" };
}

async function loadLeaderboard() {
    const list = $("leaderboardList");
    const status = $("leaderboardStatus");
    if (!list) return;

    const { data, error } = await supabase.rpc("get_leaderboard");
    if (error) {
        console.error("ARMOO sıralaması yüklenemedi:", error.message);
        list.innerHTML = '<div class="leaderboard-empty"><h3>Sıralama şu anda yüklenemiyor.</h3><p>Lütfen biraz sonra tekrar dene.</p></div>';
        if (status) status.textContent = "Sıralama verileri alınamadı.";
        return;
    }

    list.replaceChildren();
    const players = data || [];

    if (!players.length) {
        list.innerHTML = '<div class="leaderboard-empty"><div class="trophy-icon">🏆</div><h3>Henüz oyuncu yok.</h3><p>İlk kayıt olan sen ol!</p></div>';
        if (status) status.textContent = "";
        return;
    }

    const usernames = [...new Set(players.map(player => player.username).filter(Boolean))];
    const profileMap = {};

    if (usernames.length) {
        const { data: profiles, error: profileError } = await supabase
            .from("profiles")
            .select("user_id, username")
            .in("username", usernames);

        if (profileError) {
            console.error("Sıralama profil bağlantıları yüklenemedi:", profileError.message);
        } else {
            (profiles || []).forEach(profile => {
                profileMap[profile.username] = profile.user_id;
            });
        }
    }

    players.forEach((player, index) => {
        const row = document.createElement("div");
        row.className = "leaderboard-row";

        const playerCell = document.createElement("div");
        playerCell.className = "leaderboard-player";

        const rank = document.createElement("span");
        rank.className = "leaderboard-rank";
        rank.textContent = "#" + (index + 1);

        const username = player.username || "İsimsiz oyuncu";
        const userId = player.user_id || profileMap[username];
        const avatar = makeAvatar(player.avatar_url, username, "leaderboard-avatar");

        const name = document.createElement("span");
        name.className = "leaderboard-name";
        name.textContent = username;

        const profileContent = document.createElement(userId ? "a" : "span");
        profileContent.className = "leaderboard-profile-link";
        profileContent.style.display = "inline-flex";
        profileContent.style.alignItems = "center";
        profileContent.style.gap = "10px";
        profileContent.style.minWidth = "0";
        profileContent.style.color = "inherit";
        profileContent.style.textDecoration = "none";

        if (userId) {
            profileContent.href = "profile.html?id=" + encodeURIComponent(userId);
            profileContent.title = username + " profilini görüntüle";
        }

        profileContent.append(avatar, name);
        playerCell.append(rank, profileContent);

        const role = document.createElement("span");
        const roleInfo = roleLabel(player.role);
        role.className = "leaderboard-role " + roleInfo.className;
        role.textContent = roleInfo.label;

        const balance = document.createElement("span");
        balance.className = "leaderboard-balance";
        balance.textContent = formatNumber(player.balance) + " AC";

        row.append(playerCell, role, balance);
        list.appendChild(row);
    });

    if (status) status.textContent = players.length + " oyuncu listeleniyor.";
}

function formatVisitDate(value) {
    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return "Tarih bilinmiyor";

    return new Intl.DateTimeFormat("tr-TR", {
        timeZone: "Europe/Istanbul",
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit"
    }).format(date);
}

function updateVisitHistoryHeading() {
    const section = $("today-visitors");
    if (!section) return;

    const eyebrow = section.querySelector(".section-heading .eyebrow");
    const heading = section.querySelector(".section-heading h2");
    const description = section.querySelector(".section-heading p");
    const boxTitle = section.querySelector(".today-visitors-top strong");
    const liveLabel = section.querySelector(".visitor-live-dot");
    const dateLabel = $("visitorDate");

    if (eyebrow) eyebrow.textContent = "VISIT HISTORY";
    if (heading) heading.innerHTML = 'Ziyaret Geçmişi<span class="purple-dot">.</span>';
    if (description) description.textContent = "Oyuncuların her günkü ilk ziyaretleri tarih ve saat bilgisiyle listelenir.";
    if (boxTitle) boxTitle.textContent = "SON ZİYARETLER";
    if (liveLabel) liveLabel.textContent = "● GEÇMİŞ";
    if (dateLabel) dateLabel.hidden = true;
}

async function recordDailyVisit(userId) {
    const { error } = await supabase.rpc("record_daily_visit");

    if (error) {
        console.error("Günlük ziyaret kaydedilemedi:", error.message);
        if (lastVisitRecordedUserId === userId) {
            lastVisitRecordedUserId = null;
        }
        return;
    }

    await loadVisitHistory();
}

async function loadVisitHistory() {
    const list = $("todayVisitorsList");
    const status = $("todayVisitorsStatus");
    if (!list) return;

    updateVisitHistoryHeading();

    list.style.flexDirection = "column";
    list.style.alignItems = "stretch";
    list.style.gap = "0";
    list.style.maxHeight = "360px";
    list.style.overflowY = "auto";
    list.style.overflowX = "hidden";

    const { data, error } = await supabase.rpc("get_visit_history");
    if (error) {
        console.error("Ziyaret geçmişi yüklenemedi:", error.message);
        list.innerHTML = '<p class="visitor-empty">Ziyaret geçmişi şu anda yüklenemiyor.</p>';
        if (status) status.textContent = "Ziyaret geçmişi alınamadı.";
        return;
    }

    list.replaceChildren();
    const visits = data || [];

    if (!visits.length) {
        const empty = document.createElement("p");
        empty.className = "visitor-empty";
        empty.textContent = "Henüz ziyaret kaydı bulunmuyor.";
        list.appendChild(empty);
        if (status) status.textContent = "";
        return;
    }

    visits.forEach(visit => {
        const card = document.createElement("div");
        card.className = "visitor-card";
        card.style.width = "100%";
        card.style.flex = "0 0 auto";
        card.style.flexDirection = "row";
        card.style.alignItems = "center";
        card.style.textAlign = "left";
        card.style.padding = "10px 2px";
        card.style.borderBottom = "1px solid rgba(255,255,255,.06)";
        card.style.gap = "12px";

        const username = visit.username || "Oyuncu";
        const avatar = makeAvatar(visit.avatar_url, username, "visitor-avatar");
        const name = document.createElement("span");
        name.className = "visitor-name";
        name.textContent = username;
        name.style.width = "auto";
        name.style.maxWidth = "180px";

        const profileContent = document.createElement(visit.user_id ? "a" : "span");
        profileContent.className = "visitor-profile-link";
        profileContent.style.display = "inline-flex";
        profileContent.style.alignItems = "center";
        profileContent.style.gap = "10px";
        profileContent.style.minWidth = "0";
        profileContent.style.color = "inherit";
        profileContent.style.textDecoration = "none";

        if (visit.user_id) {
            profileContent.href = "profile.html?id=" + encodeURIComponent(visit.user_id);
            profileContent.title = username + " profilini görüntüle";
        }

        profileContent.append(avatar, name);

        const roleInfo = roleLabel(visit.role);
        const role = document.createElement("span");
        role.className = "visitor-role " + roleInfo.className;
        role.textContent = roleInfo.label;
        role.style.whiteSpace = "nowrap";

        const date = document.createElement("time");
        date.className = "visitor-visit-time";
        date.dateTime = visit.visited_at;
        date.textContent = formatVisitDate(visit.visited_at);
        date.style.marginLeft = "auto";
        date.style.color = "var(--muted)";
        date.style.fontSize = "10px";
        date.style.whiteSpace = "nowrap";
        date.style.fontVariantNumeric = "tabular-nums";

        card.append(profileContent, role, date);
        list.appendChild(card);
    });

    if (status) status.textContent = visits.length + " ziyaret kaydı listeleniyor.";
}

async function loadPublicSections() {
    await Promise.all([loadLeaderboard(), loadVisitHistory()]);
}

async function initializePage() {
    await updateUserArea();
    await loadPublicSections();
    startChatRealtime();
}

initializePage();

setInterval(() => {
    if (currentUser) {
        loadUserBalance(currentUser.id);
    }
}, 30000);

setInterval(() => {
    if (currentUser && chatWindow && !chatWindow.hidden) {
        loadChatMessages();
    }
}, 8000);

setInterval(() => {
    loadPublicSections();
}, 60000);
