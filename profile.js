
import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";

const supabaseUrl = "https://rpogafblkrztzvnbrifs.supabase.co";
const supabaseKey = "sb_publishable_qfIbW8qT7HPYp7zil63fWg_xFh5I3h9";

const supabase = createClient(supabaseUrl, supabaseKey);

const profileContent = document.getElementById("profileContent");
const params = new URLSearchParams(window.location.search);

let currentUser = null;
let currentProfileId = null;

const roleLabels = {
    founder: "✦ FOUNDER",
    admin: "✦ ADMIN",
    moderator: "✦ MODERATÖR",
    vip: "✦ VIP",
    member: "✦ ÜYE"
};

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, character => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[character]);
}

function formatDate(date) {
    if (!date) return "Bilinmiyor";

    return new Date(date).toLocaleDateString("tr-TR", {
        day: "numeric",
        month: "long",
        year: "numeric"
    });
}

function showError(message) {
    profileContent.innerHTML = `
        <div class="profile-error">${escapeHTML(message)}</div>
    `;
}

async function loadProfile() {
    const { data: sessionData, error: sessionError } =
        await supabase.auth.getSession();

    if (sessionError) {
        console.error(sessionError);
    }

    currentUser = sessionData?.session?.user || null;

    currentProfileId = params.get("id") || currentUser?.id;

    if (!currentProfileId) {
        showError("Profilini görmek için önce giriş yapmalısın.");
        return;
    }

    const { data: profile, error } = await supabase
        .from("profiles")
        .select("user_id, username, created_at, avatar_url")
        .eq("user_id", currentProfileId)
        .single();

    if (error || !profile) {
        console.error("Profil yükleme hatası:", error);
        showError("Kullanıcı profili bulunamadı.");
        return;
    }

    // Kullanıcının gerçek rolünü veritabanından al.
    const { data: roleData, error: roleError } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", currentProfileId)
        .maybeSingle();

    if (roleError) {
        console.error("Rol yükleme hatası:", roleError);
        showError("Kullanıcı rolü yüklenemedi. Lütfen sayfayı yenile.");
        return;
    }

    const userRole = roleData?.role || "member";

    renderProfile(profile, userRole);
}

function renderProfile(profile, userRole) {
    const username = profile.username || "Kullanıcı";
    const initial = username.trim().charAt(0).toLocaleUpperCase("tr-TR") || "A";
    const isOwnProfile = currentUser?.id === profile.user_id;
    const avatarUrl = profile.avatar_url || "";

    const roleBadge = roleLabels[userRole] || roleLabels.member;

    profileContent.innerHTML = `
        <section class="profile-hero">

            <div class="avatar-wrap">
                ${
                    avatarUrl
                        ? `
                            <img
                                class="avatar"
                                src="${escapeHTML(avatarUrl)}"
                                alt="Profil fotoğrafı"
                            >
                        `
                        : `
                            <div class="avatar">
                                ${escapeHTML(initial)}
                            </div>
                        `
                }
                <span class="avatar-status"></span>
            </div>

            <div class="profile-main-info">

                <div class="profile-name-line">
                    <h1 class="profile-name">
                        ${escapeHTML(username)}
                    </h1>

                    <span class="role-badge" data-role="${escapeHTML(userRole)}">
                        ${escapeHTML(roleBadge)}
                    </span>
                </div>

                <p class="profile-joined">
                    Armoo üyesi · ${formatDate(profile.created_at)}
                </p>

                ${
                    isOwnProfile
                        ? `
                            <div class="avatar-upload">
                                <label for="avatarInput">
                                    ✦ Avatarını değiştir
                                </label>

                                <input
                                    type="file"
                                    id="avatarInput"
                                    accept="image/png,image/jpeg,image/webp,image/gif"
                                >

                                <p id="avatarMessage"></p>
                            </div>
                        `
                        : ""
                }

            </div>
        </section>

        <h2 class="profile-section-title">Oyun İstatistikleri</h2>

        <section class="stats-grid">

            <div class="stat-card">
                <div class="stat-icon">🎮</div>
                <strong class="stat-value">Yakında</strong>
                <span class="stat-label">Oynanan oyun</span>
            </div>

            <div class="stat-card">
                <div class="stat-icon">🏆</div>
                <strong class="stat-value">Yakında</strong>
                <span class="stat-label">Galibiyet</span>
            </div>

            <div class="stat-card">
                <div class="stat-icon">⭐</div>
                <strong class="stat-value">Yakında</strong>
                <span class="stat-label">Kazanılan başarı</span>
            </div>

        </section>

        <h2 class="profile-section-title">Sanal Bakiye</h2>

        <section class="balance-card">
            <div>
                <div class="balance-label">ARMOO CREDITS</div>
                <div class="balance-value">Yakında AC</div>
                <div class="balance-note">
                    Sadece platform içinde kullanılan sanal puanlar.
                </div>
            </div>

            <div class="balance-icon">✧</div>
        </section>

        <h2 class="profile-section-title">Oyuncu Alanı</h2>

        <section class="content-grid">

            <div class="content-card">
                <h3>🏅 Başarılar</h3>

                <div class="empty-state">
                    <span class="empty-icon">🏆</span>
                    Başarı sistemi hazırlanıyor.
                </div>
            </div>

            <div class="content-card">
                <h3>🎮 Oyun Geçmişi</h3>

                <div class="empty-state">
                    <span class="empty-icon">🕹️</span>
                    Henüz oyun geçmişi bulunmuyor.
                </div>
            </div>

        </section>
    `;

    const avatarInput = document.getElementById("avatarInput");

    if (avatarInput) {
        avatarInput.addEventListener("change", uploadAvatar);
    }
}

async function uploadAvatar(event) {
    const file = event.target.files?.[0];

    if (!file) return;

    const message = document.getElementById("avatarMessage");

    const allowedTypes = [
        "image/jpeg",
        "image/png",
        "image/webp",
        "image/gif"
    ];

    if (!allowedTypes.includes(file.type)) {
        message.textContent =
            "Sadece JPG, PNG, WEBP veya GIF yükleyebilirsin.";

        event.target.value = "";
        return;
    }

    const isGif = file.type === "image/gif";
    const maxSize = isGif ? 8 * 1024 * 1024 : 2 * 1024 * 1024;

    if (file.size > maxSize) {
        message.textContent = isGif
            ? "GIF en fazla 8 MB olabilir."
            : "Fotoğraf en fazla 2 MB olabilir.";

        event.target.value = "";
        return;
    }

    message.textContent = "Avatar yükleniyor...";

    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    const filePath = `${currentProfileId}/${Date.now()}-${safeName}`;

    const { error: uploadError } = await supabase.storage
        .from("avatars")
        .upload(filePath, file, {
            cacheControl: "3600",
            upsert: false,
            contentType: file.type
        });

    if (uploadError) {
        console.error(uploadError);
        message.textContent = "Yükleme başarısız: " + uploadError.message;
        return;
    }

    const { data: publicData } = supabase.storage
        .from("avatars")
        .getPublicUrl(filePath);

    const { error: updateError } = await supabase
        .from("profiles")
        .update({
            avatar_url: publicData.publicUrl
        })
        .eq("user_id", currentProfileId);

    if (updateError) {
        console.error(updateError);
        message.textContent =
            "Avatar profile kaydedilemedi: " + updateError.message;
        return;
    }

    message.textContent = "Avatar başarıyla güncellendi!";

    await loadProfile();
}

loadProfile();
