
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
            data: { username }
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

async function initializePage() {
    await updateUserArea();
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
