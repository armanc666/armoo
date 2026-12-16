
import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";

const supabaseUrl = "https://rpogafblkrztzvnbrifs.supabase.co";
const supabaseKey = "sb_publishable_qfIbW8qT7HPYp7zil63fWg_xFh5I3h9";

const supabase = createClient(supabaseUrl, supabaseKey);

const profileContent = document.getElementById("profileContent");

const params = new URLSearchParams(window.location.search);
const userId = params.get("id");

let currentUser = null;
let currentProfile = null;

function formatDate(date) {
    return new Date(date).toLocaleDateString("tr-TR");
}

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, character => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[character]);
}

async function loadProfile() {
    if (!userId) {
        profileContent.textContent = "Kullanıcı bulunamadı.";
        return;
    }

    const { data: userData } = await supabase.auth.getUser();
    currentUser = userData?.user || null;

    const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("user_id, username, created_at, avatar_url")
        .eq("user_id", userId)
        .single();

    if (profileError || !profile) {
        console.error(profileError);
        profileContent.textContent = "Profil yüklenemedi.";
        return;
    }

    currentProfile = profile;

    const { data: topics, error: topicsError } = await supabase
        .from("topics")
        .select("id, title, content, created_at, categories(name)")
        .eq("user_id", userId)
        .order("created_at", { ascending: false });

    const { data: comments, error: commentsError } = await supabase
        .from("comments")
        .select("id, content, created_at, topic_id, topics(title)")
        .eq("user_id", userId)
        .order("created_at", { ascending: false });

    if (topicsError || commentsError) {
        console.error(topicsError || commentsError);
        profileContent.textContent = "Profil etkinlikleri yüklenirken hata oluştu.";
        return;
    }

    const username = profile.username || "Kullanıcı";
    const initial = username.charAt(0).toUpperCase();

    profileContent.innerHTML = `
        <section class="profile-card">
            <img
                class="profile-avatar"
                id="profileAvatar"
                src="${escapeHTML(profile.avatar_url || "")}"
                alt="Profil fotoğrafı"
                style="${profile.avatar_url ? "" : "display:none;"}"
            >

            <div
                class="profile-avatar"
                id="defaultAvatar"
                style="${profile.avatar_url ? "display:none;" : ""}"
            >
                ${escapeHTML(initial)}
            </div>

            <div class="profile-info">
                <h1>${escapeHTML(username)}</h1>
                <p>Katılım tarihi: ${formatDate(profile.created_at)}</p>

                <div class="profile-stats">
                    <div class="profile-stat">
                        <strong>${topics.length}</strong>
                        Açılan konu
                    </div>

                    <div class="profile-stat">
                        <strong>${comments.length}</strong>
                        Yapılan yorum
                    </div>
                </div>

                ${currentUser?.id === userId ? `
                    <div class="avatar-upload">
                        <label for="avatarInput">Fotoğraf / GIF Değiştir</label>
                        <input
                            type="file"
                            id="avatarInput"
                            accept="image/png,image/jpeg,image/webp,image/gif"
                        >
                        <p id="avatarMessage"></p>
                    </div>
                ` : ""}
            </div>
        </section>

        <section class="profile-section">
            <h2>Açtığı Konular</h2>
            <div id="profileTopics"></div>
        </section>

        <section class="profile-section">
            <h2>Yaptığı Yorumlar</h2>
            <div id="profileComments"></div>
        </section>
    `;

    const profileTopics = document.getElementById("profileTopics");

    if (topics.length === 0) {
        profileTopics.innerHTML = '<p class="profile-empty">Henüz konu açmamış.</p>';
    } else {
        topics.forEach(topic => {
            const link = document.createElement("a");
            link.className = "profile-topic";
            link.href = "topic.html?id=" + encodeURIComponent(topic.id);

            const title = document.createElement("h3");
            title.textContent = topic.title;

            const details = document.createElement("p");
            details.textContent =
                (topic.categories?.name || "Genel") +
                " · " + formatDate(topic.created_at);

            link.append(title, details);
            profileTopics.appendChild(link);
        });
    }

    const profileComments = document.getElementById("profileComments");

    if (comments.length === 0) {
        profileComments.innerHTML = '<p class="profile-empty">Henüz yorum yapmamış.</p>';
    } else {
        comments.forEach(comment => {
            const item = document.createElement("div");
            item.className = "profile-comment";

            const content = document.createElement("p");
            content.textContent = comment.content;

            const link = document.createElement("a");
            link.href = "topic.html?id=" + encodeURIComponent(comment.topic_id);
            link.textContent =
                "Yorum yaptığı konu: " +
                (comment.topics?.title || "Konuyu görüntüle");

            item.append(content, link);
            profileComments.appendChild(item);
        });
    }

    const avatarInput = document.getElementById("avatarInput");

    if (avatarInput) {
        avatarInput.addEventListener("change", uploadAvatar);
    }
}

async function uploadAvatar(event) {
    const file = event.target.files[0];

    if (!file) return;

    const message = document.getElementById("avatarMessage");

    const allowedTypes = [
        "image/jpeg",
        "image/png",
        "image/webp",
        "image/gif"
    ];

    if (!allowedTypes.includes(file.type)) {
        message.textContent = "Sadece JPG, PNG, WEBP veya GIF yükleyebilirsin.";
        event.target.value = "";
        return;
    }

    const isGif = file.type === "image/gif";
    const maxSize = isGif ? 8 * 1024 * 1024 : 2 * 1024 * 1024;

    if (file.size > maxSize) {
        message.textContent = isGif
            ? "GIF dosyası en fazla 8 MB olabilir."
            : "Fotoğraf en fazla 2 MB olabilir.";

        event.target.value = "";
        return;
    }

    message.textContent = "Avatar yükleniyor...";

    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    const filePath = `${userId}/${Date.now()}-${safeName}`;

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

    const avatarUrl = publicData.publicUrl;

    const { error: updateError } = await supabase
        .from("profiles")
        .update({ avatar_url: avatarUrl })
        .eq("user_id", userId);

    if (updateError) {
        console.error(updateError);
        message.textContent = "Profil fotoğrafı kaydedilemedi: " + updateError.message;
        return;
    }

    message.textContent = "Avatar başarıyla güncellendi!";

    await loadProfile();
}

loadProfile();
