
import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";

const supabaseUrl = "https://rpogafblkrztzvnbrifs.supabase.co";
const supabaseKey = "sb_publishable_qfIbW8qT7HPYp7zil63fWg_xFh5I3h9";

const supabase = createClient(supabaseUrl, supabaseKey);

// HTML ELEMANLARI
const loginModal = document.getElementById("loginModal");
const loginView = document.getElementById("loginView");
const registerView = document.getElementById("registerView");

const userArea = document.getElementById("userArea");
const welcomeUser = document.getElementById("welcomeUser");
const loginButton = document.getElementById("loginButton");
const registerButton = document.getElementById("registerButton");
const logoutButton = document.getElementById("logoutButton");

const topicModal = document.getElementById("topicModal");
const topicForm = document.getElementById("topicForm");
const topicCategory = document.getElementById("topicCategory");
const topicsList = document.getElementById("topicsList");

// BİLDİRİM ELEMANLARI
const notificationButton = document.getElementById("notificationButton");
const notificationCount = document.getElementById("notificationCount");
const notificationPanel = document.getElementById("notificationPanel");
const notificationsList = document.getElementById("notificationsList");
const markAllRead = document.getElementById("markAllRead");

// SOHBET ELEMANLARI
const chatToggle = document.getElementById("chatToggle");
const chatWindow = document.getElementById("chatWindow");
const chatClose = document.getElementById("chatClose");
const chatMessages = document.getElementById("chatMessages");
const chatForm = document.getElementById("chatForm");
const chatInput = document.getElementById("chatInput");
const chatStatus = document.getElementById("chatStatus");

let currentUser = null;
let chatChannel = null;
let chatLoading = false;

// HESAP DURUMUNU GÜNCELLE
async function updateUserArea(user) {
    if (user === undefined) {
        const { data, error } = await supabase.auth.getUser();

        if (error) {
            console.error("Kullanıcı kontrol hatası:", error.message);
            return;
        }

        user = data.user;
    }

    currentUser = user;

    if (user) {
        const username = user.user_metadata?.username || user.email;

        welcomeUser.textContent = "Merhaba, " + username;

        userArea.hidden = false;
        loginButton.hidden = true;
        registerButton.hidden = true;

        chatStatus.textContent = "Mesajını toplulukla paylaş.";
        await loadNotifications();

        if (!chatWindow.hidden) {
            await loadChatMessages();
        }
    } else {
        userArea.hidden = true;
        loginButton.hidden = false;
        registerButton.hidden = false;

        notificationPanel.hidden = true;
        notificationCount.hidden = true;
        notificationsList.innerHTML = "";

        chatStatus.textContent = "Sohbete katılmak için giriş yap.";
        chatMessages.innerHTML =
            '<p class="chat-loading">Sohbeti kullanmak için giriş yapmalısın.</p>';
    }
}

// BİLDİRİMLERİ YÜKLE
async function loadNotifications() {
    if (!currentUser) return;

    const { data, error } = await supabase
        .from("notifications")
        .select("*")
        .eq("recipient_id", currentUser.id)
        .order("created_at", { ascending: false })
        .limit(30);

    if (error) {
        console.error("Bildirim yükleme hatası:", error.message);
        notificationsList.textContent = "Bildirimler yüklenemedi.";
        return;
    }

    const unreadCount = data.filter(notification => !notification.is_read).length;

    notificationCount.textContent = unreadCount > 99 ? "99+" : unreadCount;
    notificationCount.hidden = unreadCount === 0;

    notificationsList.innerHTML = "";

    if (data.length === 0) {
        notificationsList.innerHTML =
            '<p class="no-notifications">Henüz bildirimin yok.</p>';
        return;
    }

    data.forEach(notification => {
        const item = document.createElement("a");

        item.href = "topic.html?id=" + encodeURIComponent(notification.topic_id);
        item.className = "notification-item";

        if (!notification.is_read) {
            item.classList.add("unread");
        }

        const message = document.createElement("span");
        message.textContent = notification.message;

        const date = document.createElement("small");
        date.textContent = new Date(notification.created_at).toLocaleString("tr-TR");

        item.append(message, date);

        item.addEventListener("click", async (event) => {
            event.preventDefault();

            if (!notification.is_read) {
                const { error } = await supabase
                    .from("notifications")
                    .update({ is_read: true })
                    .eq("id", notification.id)
                    .eq("recipient_id", currentUser.id);

                if (error) {
                    console.error("Bildirim güncelleme hatası:", error.message);
                }
            }

            window.location.href = item.href;
        });

        notificationsList.appendChild(item);
    });
}

// BİLDİRİM PANELİNİ AÇ / KAPAT
notificationButton.addEventListener("click", (event) => {
    event.stopPropagation();

    notificationPanel.hidden = !notificationPanel.hidden;

    if (!notificationPanel.hidden) {
        loadNotifications();
    }
});

// PANEL DIŞINA TIKLAYINCA KAPAT
document.addEventListener("click", (event) => {
    if (!event.target.closest("#notificationWrapper")) {
        notificationPanel.hidden = true;
    }
});

// TÜM BİLDİRİMLERİ OKUNDU İŞARETLE
markAllRead.addEventListener("click", async () => {
    if (!currentUser) return;

    const { error } = await supabase
        .from("notifications")
        .update({ is_read: true })
        .eq("recipient_id", currentUser.id)
        .eq("is_read", false);

    if (error) {
        console.error("Bildirim güncelleme hatası:", error.message);
        alert("Bildirimler güncellenemedi.");
        return;
    }

    await loadNotifications();
});

// =====================================
// CANLI SOHBET SİSTEMİ
// =====================================

// SOHBETİ AÇ
chatToggle.addEventListener("click", async () => {
    chatWindow.hidden = !chatWindow.hidden;

    if (!chatWindow.hidden) {
        if (currentUser) {
            await loadChatMessages();
            chatInput.focus();
        } else {
            chatMessages.innerHTML =
                '<p class="chat-loading">Sohbete katılmak için önce giriş yapmalısın.</p>';
            chatStatus.textContent = "Mesaj göndermek için giriş yap.";
        }
    }
});

// SOHBETİ KAPAT
chatClose.addEventListener("click", () => {
    chatWindow.hidden = true;
});

// MESAJLARI YÜKLE
async function loadChatMessages() {
    if (!currentUser || chatLoading || chatWindow.hidden) return;

    chatLoading = true;

    const { data: messages, error } = await supabase
        .from("chat_messages")
        .select("*")
        .order("created_at", { ascending: true })
        .limit(100);

    if (error) {
        console.error("Sohbet yükleme hatası:", error.message);
        chatMessages.innerHTML =
            '<p class="chat-loading">Mesajlar yüklenemedi.</p>';
        chatLoading = false;
        return;
    }

    chatMessages.innerHTML = "";

    if (!messages || messages.length === 0) {
        chatMessages.innerHTML =
            '<p class="chat-loading">Henüz mesaj yok. İlk mesajı sen gönder!</p>';
        chatLoading = false;
        return;
    }

    // Mesaj sahiplerinin kullanıcı adlarını al
    const userIds = [...new Set(messages.map(message => message.user_id))];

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

    messages.forEach(message => {
        const messageElement = document.createElement("div");
        messageElement.className = "chat-message";

        const author = document.createElement("div");
        author.className = "chat-message-author";

        if (message.user_id === currentUser.id) {
            author.textContent =
                (profileMap[message.user_id] || "Kullanıcı") + " (Sen)";
        } else {
            author.textContent =
                profileMap[message.user_id] || "Kullanıcı";
        }

        const content = document.createElement("div");
        content.className = "chat-message-content";
        content.textContent = message.content;

        const time = document.createElement("small");
        time.className = "chat-message-time";
        time.textContent = new Date(message.created_at).toLocaleTimeString(
            "tr-TR",
            { hour: "2-digit", minute: "2-digit" }
        );

        messageElement.append(author, content, time);
        chatMessages.appendChild(messageElement);
    });

    chatMessages.scrollTop = chatMessages.scrollHeight;

    chatLoading = false;
}

// MESAJ GÖNDER
chatForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    if (!currentUser) {
        alert("Mesaj göndermek için önce giriş yapmalısın!");

        loginView.hidden = false;
        registerView.hidden = true;
        loginModal.classList.add("active");
        return;
    }

    const content = chatInput.value.trim();

    if (!content) return;

    if (content.length > 500) {
        alert("Mesaj en fazla 500 karakter olabilir.");
        return;
    }

    const sendButton = document.getElementById("chatSend");
    sendButton.disabled = true;

    const { error } = await supabase
        .from("chat_messages")
        .insert({
            user_id: currentUser.id,
            content: content
        });

    sendButton.disabled = false;

    if (error) {
        console.error("Mesaj gönderme hatası:", error.message);
        alert("Mesaj gönderilemedi: " + error.message);
        return;
    }

    chatInput.value = "";
    await loadChatMessages();
    chatInput.focus();
});

// SOHBET REALTIME BAĞLANTISI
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
                if (currentUser && !chatWindow.hidden) {
                    loadChatMessages();
                }
            }
        )
        .subscribe((status) => {
            if (status === "SUBSCRIBED") {
                console.log("Armoo sohbet bağlantısı aktif.");
            }
        });
}

startChatRealtime();

// GİRİŞ PENCERESİ
loginButton.addEventListener("click", () => {
    loginView.hidden = false;
    registerView.hidden = true;
    loginModal.classList.add("active");
});

registerButton.addEventListener("click", () => {
    loginView.hidden = true;
    registerView.hidden = false;
    loginModal.classList.add("active");
});

// EKRANLAR ARASI GEÇİŞ
document.getElementById("showRegister").addEventListener("click", (event) => {
    event.preventDefault();
    loginView.hidden = true;
    registerView.hidden = false;
});

document.getElementById("showLogin").addEventListener("click", (event) => {
    event.preventDefault();
    registerView.hidden = true;
    loginView.hidden = false;
});

// GİRİŞ PENCERESİNİ KAPAT
document.getElementById("closeLogin").addEventListener("click", () => {
    loginModal.classList.remove("active");
});

document.getElementById("closeRegister").addEventListener("click", () => {
    loginModal.classList.remove("active");
});

loginModal.addEventListener("click", (event) => {
    if (event.target === loginModal) {
        loginModal.classList.remove("active");
    }
});

// KAYIT OL
document.getElementById("registerForm").addEventListener("submit", async (event) => {
    event.preventDefault();

    const inputs = event.target.querySelectorAll("input");

    const username = inputs[0].value.trim();
    const email = inputs[1].value.trim();
    const password = inputs[2].value;
    const passwordRepeat = inputs[3].value;

    if (password !== passwordRepeat) {
        alert("Şifreler eşleşmiyor!");
        return;
    }

    if (password.length < 6) {
        alert("Şifren en az 6 karakter olmalı.");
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

    alert("Kayıt başarılı!");

    event.target.reset();

    registerView.hidden = true;
    loginView.hidden = false;

    if (data.user && data.session) {
        await updateUserArea(data.user);
        loginModal.classList.remove("active");
    }
});

// GİRİŞ YAP
document.getElementById("loginForm").addEventListener("submit", async (event) => {
    event.preventDefault();

    const inputs = event.target.querySelectorAll("input");

    const email = inputs[0].value.trim();
    const password = inputs[1].value;

    const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password
    });

    if (error) {
        alert("Giriş başarısız: " + error.message);
        return;
    }

    alert("Başarıyla giriş yaptın!");

    loginModal.classList.remove("active");
    event.target.reset();

    await updateUserArea(data.user);
});

// ÇIKIŞ YAP
logoutButton.addEventListener("click", async () => {
    const { error } = await supabase.auth.signOut();

    if (error) {
        alert("Çıkış yapılamadı: " + error.message);
        return;
    }

    alert("Başarıyla çıkış yaptın!");
    await updateUserArea(null);
});

// TOPLULUĞA KATIL BUTONU
document.querySelector(".hero-btn").addEventListener("click", () => {
    loginView.hidden = true;
    registerView.hidden = false;
    loginModal.classList.add("active");
});

// KATEGORİLERİ VERİTABANINDAN YÜKLE
async function loadCategories() {
    const { data, error } = await supabase
        .from("categories")
        .select("*")
        .order("sort_order");

    if (error) {
        console.error("Kategori yükleme hatası:", error.message);
        topicCategory.innerHTML = '<option value="">Kategoriler yüklenemedi</option>';
        return;
    }

    topicCategory.innerHTML = '<option value="">Kategori seç</option>';

    data.forEach((category) => {
        const option = document.createElement("option");
        option.value = category.id;
        option.textContent = category.name;
        topicCategory.appendChild(option);
    });
}

// KONU AVATARI OLUŞTUR
function createTopicAvatar(profile) {
    const username = profile?.username || "Kullanıcı";
    const initial = username.charAt(0).toUpperCase();

    const avatar = document.createElement("div");
    avatar.className = "topic-avatar";
    avatar.title = username;

    if (profile?.avatar_url) {
        avatar.style.padding = "0";
        avatar.style.overflow = "hidden";

        const image = document.createElement("img");
        image.src = profile.avatar_url;
        image.alt = username;
        image.style.width = "100%";
        image.style.height = "100%";
        image.style.objectFit = "cover";
        image.style.borderRadius = "50%";

        image.onerror = () => {
            avatar.textContent = initial;
            avatar.style.padding = "";
        };

        avatar.appendChild(image);
    } else {
        avatar.textContent = initial;
    }

    return avatar;
}

// KONULARI VERİTABANINDAN YÜKLE
async function loadTopics() {
    topicsList.innerHTML = "<p>Konular yükleniyor...</p>";

    const { data, error } = await supabase
        .from("topics")
        .select(`
            *,
            categories(name),
            profiles!topics_author_profile_fkey(username, avatar_url)
        `)
        .order("created_at", { ascending: false });

    if (error) {
        console.error("Konu yükleme hatası:", error.message);
        topicsList.innerHTML = "<p>Konular yüklenirken bir hata oluştu.</p>";
        return;
    }

    topicsList.innerHTML = "";

    if (!data || data.length === 0) {
        topicsList.innerHTML = "<p>Henüz konu açılmamış. İlk konuyu sen oluştur!</p>";
        return;
    }

    data.forEach((topic) => {
        const card = document.createElement("article");
        card.className = "topic-card";
        card.style.cursor = "pointer";

        card.addEventListener("click", () => {
            window.location.href = "topic.html?id=" + encodeURIComponent(topic.id);
        });

        const avatar = createTopicAvatar(topic.profiles);

        const info = document.createElement("div");
        info.className = "topic-info";

        const title = document.createElement("h3");
        title.textContent = topic.title;

        const details = document.createElement("p");

        const categoryName = topic.categories?.name || "Genel";
        const date = new Date(topic.created_at).toLocaleDateString("tr-TR");
        const username = topic.profiles?.username || "Kullanıcı";

        details.textContent = username + " · " + categoryName + " · " + date;

        const content = document.createElement("span");
        content.textContent = topic.content;

        info.append(title, details, content);
        card.append(avatar, info);
        topicsList.appendChild(card);
    });
}

// YENİ KONU PENCERESİNİ AÇ
document.querySelector(".new-topic-btn").addEventListener("click", async () => {
    const { data, error } = await supabase.auth.getUser();

    if (error || !data.user) {
        alert("Konu açmak için önce giriş yapmalısın!");
        loginView.hidden = false;
        registerView.hidden = true;
        loginModal.classList.add("active");
        return;
    }

    topicModal.classList.add("active");
});

// YENİ KONU PENCERESİNİ KAPAT
document.getElementById("closeTopic").addEventListener("click", () => {
    topicModal.classList.remove("active");
});

topicModal.addEventListener("click", (event) => {
    if (event.target === topicModal) {
        topicModal.classList.remove("active");
    }
});

// YENİ KONU OLUŞTUR
topicForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const { data: userData, error: userError } = await supabase.auth.getUser();

    if (userError || !userData.user) {
        alert("Oturumun sona ermiş. Lütfen tekrar giriş yap.");
        topicModal.classList.remove("active");
        return;
    }

    const title = document.getElementById("topicTitle").value.trim();
    const categoryId = topicCategory.value;
    const content = document.getElementById("topicContent").value.trim();

    if (!title || !categoryId || !content) {
        alert("Lütfen bütün alanları doldur.");
        return;
    }

    const { error } = await supabase
        .from("topics")
        .insert({
            title,
            category_id: categoryId,
            content,
            user_id: userData.user.id
        });

    if (error) {
        console.error("Konu oluşturma hatası:", error.message);
        alert("Konu oluşturulamadı: " + error.message);
        return;
    }

    alert("Konun başarıyla yayınlandı!");

    topicForm.reset();
    topicModal.classList.remove("active");

    await loadTopics();
});

// SAYFA AÇILDIĞINDA ÇALIŞACAK İŞLEMLER
async function initializePage() {
    await updateUserArea();
    await loadCategories();
    await loadTopics();
}

initializePage();

// BİLDİRİMLERİ 15 SANİYEDE BİR KONTROL ET
setInterval(() => {
    if (currentUser) {
        loadNotifications();
    }
}, 15000);

// SOHBET AÇIKKEN MESAJLARI 8 SANİYEDE BİR YENİLE
setInterval(() => {
    if (currentUser && !chatWindow.hidden) {
        loadChatMessages();
    }
}, 8000);

// OTURUM DEĞİŞİKLİKLERİNİ DİNLE
supabase.auth.onAuthStateChange((_event, session) => {
    updateUserArea(session?.user ?? null);
});
