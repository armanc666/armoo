import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";

const supabase = createClient(
    "https://rpogafblkrztzvnbrifs.supabase.co",
    "sb_publishable_qfIbW8qT7HPYp7zil63fWg_xFh5I3h9"
);

const $ = id => document.getElementById(id);

const bell = $("notificationBell");
const dropdown = $("notificationDropdown");
const badge = $("notificationBadge");
const itemsBox = $("notificationItems");
const dropdownCount = $("notificationDropdownCount");

const alertBox = $("announcementAlert");
const alertText = $("announcementAlertText");
const alertLink = $("announcementAlertLink");
const alertClose = $("announcementAlertClose");

const notificationWrap = $("notificationWrap");

let currentUser = null;
let unreadAnnouncements = [];
let announcementChannel = null;
let loading = false;
let alertDismissed = false;
let loadVersion = 0;

function formatDate(value) {
    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return "Tarih bilinmiyor";
    }

    return new Intl.DateTimeFormat("tr-TR", {
        day: "2-digit",
        month: "long",
        year: "numeric",
        timeZone: "Europe/Istanbul"
    }).format(date);
}

function closeDropdown() {
    if (!dropdown || !bell) return;

    dropdown.hidden = true;
    bell.setAttribute("aria-expanded", "false");
}

function openDropdown() {
    if (!dropdown || !bell) return;

    dropdown.hidden = false;
    bell.setAttribute("aria-expanded", "true");
}

function renderNotifications() {
    if (!badge || !itemsBox || !dropdownCount) return;

    const count = unreadAnnouncements.length;

    // Zil üzerindeki kırmızı sayı.
    badge.textContent = count > 99 ? "99+" : String(count);
    badge.hidden = count === 0;

    dropdownCount.textContent = count + " okunmamış";

    itemsBox.replaceChildren();

    if (count === 0) {
        const empty = document.createElement("p");
        empty.className = "notification-empty";
        empty.textContent = "Şimdilik okunmamış duyurun yok. ✨";

        itemsBox.appendChild(empty);
    } else {
        unreadAnnouncements.forEach(item => {
            const link = document.createElement("a");

            link.className = "notification-item";
            link.href = "announcements.html?id=" + encodeURIComponent(item.id);

            const title = document.createElement("strong");
            title.textContent = item.title || "Yeni ARMOO duyurusu";

            const date = document.createElement("span");
            date.textContent = formatDate(item.created_at) + " · Okumak için tıkla";

            link.append(title, date);
            itemsBox.appendChild(link);
        });
    }

    // Ana sayfadaki duyuru uyarısı.
    if (alertBox) {
        alertBox.hidden = count === 0 || alertDismissed;
    }

    if (count > 0) {
        if (alertText) {
            if (count === 1) {
                alertText.textContent =
                    "“" + (unreadAnnouncements[0].title || "Yeni duyuru") + "” duyurusunu henüz okumadın.";
            } else {
                alertText.textContent = count + " yeni duyuru seni bekliyor.";
            }
        }

        if (alertLink) {
            alertLink.href =
                "announcements.html?id=" +
                encodeURIComponent(unreadAnnouncements[0].id);
        }
    }
}

async function loadNotifications() {
    if (!currentUser || loading) return;

    loading = true;

    const requestedUserId = currentUser.id;
    const version = ++loadVersion;

    try {
        const [announcementsResult, readsResult] = await Promise.all([
            supabase
                .from("announcements")
                .select("id,title,created_at")
                .order("created_at", { ascending: false }),

            supabase
                .from("announcement_reads")
                .select("announcement_id")
                .eq("user_id", requestedUserId)
        ]);

        if (version !== loadVersion || currentUser?.id !== requestedUserId) {
            return;
        }

        if (announcementsResult.error) {
            throw announcementsResult.error;
        }

        if (readsResult.error) {
            throw readsResult.error;
        }

        const readIds = new Set(
            (readsResult.data || []).map(row => row.announcement_id)
        );

        unreadAnnouncements = (announcementsResult.data || []).filter(
            announcement => !readIds.has(announcement.id)
        );

        renderNotifications();

    } catch (error) {
        console.error("Bildirimler yüklenemedi:", error.message);
    } finally {
        loading = false;
    }
}

function startRealtime() {
    if (!currentUser) return;

    if (announcementChannel) {
        supabase.removeChannel(announcementChannel);
        announcementChannel = null;
    }

    const userId = currentUser.id;

    announcementChannel = supabase
        .channel("armoo-announcement-notifications-" + userId)

        .on(
            "postgres_changes",
            {
                event: "INSERT",
                schema: "public",
                table: "announcements"
            },
            () => {
                loadNotifications();
            }
        )

        .on(
            "postgres_changes",
            {
                event: "INSERT",
                schema: "public",
                table: "announcement_reads",
                filter: "user_id=eq." + userId
            },
            () => {
                loadNotifications();
            }
        )

        .subscribe(status => {
            if (status === "SUBSCRIBED") {
                console.log("ARMOO bildirim bağlantısı aktif.");
            }
        });
}

function resetNotifications() {
    loadVersion++;

    unreadAnnouncements = [];
    alertDismissed = false;

    renderNotifications();
    closeDropdown();

    if (announcementChannel) {
        supabase.removeChannel(announcementChannel);
        announcementChannel = null;
    }
}

// Zile basınca bildirim listesini aç/kapat.
bell?.addEventListener("click", event => {
    event.stopPropagation();

    if (dropdown.hidden) {
        openDropdown();
    } else {
        closeDropdown();
    }
});

// Dropdown dışına tıklanınca kapat.
document.addEventListener("click", event => {
    if (
        notificationWrap &&
        !notificationWrap.contains(event.target)
    ) {
        closeDropdown();
    }
});

// ESC ile bildirim listesini kapat.
document.addEventListener("keydown", event => {
    if (event.key === "Escape") {
        closeDropdown();
    }
});

// Uyarı bandını kapatma.
alertClose?.addEventListener("click", () => {
    alertDismissed = true;

    if (alertBox) {
        alertBox.hidden = true;
    }
});

// Sayfaya tekrar dönüldüğünde okunmamış duyuruları yenile.
window.addEventListener("focus", () => {
    if (currentUser) {
        loadNotifications();
    }
});

document.addEventListener("visibilitychange", () => {
    if (!document.hidden && currentUser) {
        loadNotifications();
    }
});

async function initializeNotifications() {
    const { data, error } = await supabase.auth.getSession();

    if (error) {
        console.error("Bildirim oturumu alınamadı:", error.message);
        return;
    }

    currentUser = data.session?.user || null;

    if (currentUser) {
        await loadNotifications();
        startRealtime();
    } else {
        resetNotifications();
    }

    // Giriş, çıkış ve hesap değişikliklerini takip et.
    supabase.auth.onAuthStateChange((_event, session) => {
        queueMicrotask(() => {
            const nextUser = session?.user || null;
            const previousUserId = currentUser?.id;

            currentUser = nextUser;

            if (!currentUser) {
                resetNotifications();
                return;
            }

            if (previousUserId !== currentUser.id) {
                alertDismissed = false;
                startRealtime();
            }

            loadNotifications();
        });
    });
}

// Realtime bağlantısına ek olarak 45 saniyede bir kontrol et.
setInterval(() => {
    if (currentUser) {
        loadNotifications();
    }
}, 45000);

initializeNotifications();