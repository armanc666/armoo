import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";

const supabaseUrl = "https://rpogafblkrztzvnbrifs.supabase.co";
const supabaseKey = "sb_publishable_qfIbW8qT7HPYp7zil63fWg_xFh5I3h9";
const supabase = createClient(supabaseUrl, supabaseKey);

const $ = (id) => document.getElementById(id);
const editorPanel = $("announcementEditorPanel");
const form = $("announcementForm");
const titleInput = $("announcementTitle");
const coverInput = $("announcementCover");
const editor = $("announcementContent");
const list = $("announcementList");
const detail = $("announcementDetail");
const editorStatus = $("editorStatus");
const saveButton = $("saveAnnouncementButton");
const cancelButton = $("cancelEditButton");

let currentUser = null;
let isFounder = false;
let announcements = [];
let selectedAnnouncementId = null;
let editingAnnouncementId = null;

function formatDate(value) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "Tarih bilinmiyor";
    return new Intl.DateTimeFormat("tr-TR", {
        day: "2-digit", month: "long", year: "numeric",
        hour: "2-digit", minute: "2-digit", timeZone: "Europe/Istanbul"
    }).format(date);
}

function safeHtml(html) {
    if (!window.DOMPurify) return "<p>İçerik güvenli biçimde yüklenemedi.</p>";
    return window.DOMPurify.sanitize(String(html || ""), {
        USE_PROFILES: { html: true },
        ADD_ATTR: ["style", "target", "class"],
        FORBID_TAGS: ["script", "iframe", "object", "embed", "form", "input", "button", "textarea", "svg", "math"],
        FORBID_ATTR: ["contenteditable", "onerror", "onclick", "onload"]
    });
}

function plainText(html) {
    const temp = document.createElement("div");
    temp.innerHTML = safeHtml(html);
    return (temp.textContent || "").replace(/\s+/g, " ").trim();
}

function setEditorStatus(message, isError = false) {
    editorStatus.textContent = message;
    editorStatus.style.color = isError ? "#ff9aa8" : "#9de3bf";
}

async function markAnnouncementAsRead(announcementId) {
    if (!currentUser || !announcementId) return;

    const readerId = currentUser.id;

    const { error } = await supabase
        .from("announcement_reads")
        .insert({
            announcement_id: announcementId,
            user_id: readerId
        });

    // 23505 = Bu kullanıcı bu duyuruyu daha önce okumuş.
    if (error && error.code !== "23505") {
        console.error("Duyuru okundu bilgisi kaydedilemedi:", error.message);
    }
}

async function loadAccount() {
    const { data: { session }, error } = await supabase.auth.getSession();
    if (error) console.error("Oturum alınamadı:", error.message);
    currentUser = session?.user || null;

    const guestArea = $("announcementGuestArea");
    const userArea = $("announcementUserArea");

    if (!currentUser) {
        guestArea.hidden = false;
        userArea.hidden = true;
        editorPanel.hidden = true;
        isFounder = false;
        return;
    }

    guestArea.hidden = true;
    userArea.hidden = false;

    const [{ data: profile, error: profileError }, { data: roleRows, error: roleError }] = await Promise.all([
        supabase.from("profiles").select("username").eq("user_id", currentUser.id).maybeSingle(),
        supabase.from("user_roles").select("role").eq("user_id", currentUser.id)
    ]);

    if (profileError) console.error("Profil bilgisi alınamadı:", profileError.message);
    if (roleError) console.error("Rol bilgisi alınamadı:", roleError.message);

    const username = profile?.username || currentUser.user_metadata?.username || currentUser.email?.split("@")[0] || "Kullanıcı";
    $("announcementWelcome").textContent = "Merhaba, " + username;
    $("announcementProfileLink").href = "profile.html?id=" + encodeURIComponent(currentUser.id);

    isFounder = (roleRows || []).some(row => String(row.role).toLowerCase() === "founder");
    editorPanel.hidden = !isFounder;
}

async function loadAnnouncements(preferredId = null) {
    list.innerHTML = '<p class="announcement-empty">Duyurular yükleniyor...</p>';

    const { data, error } = await supabase
        .from("announcements")
        .select("id,title,content_html,cover_image_url,author_id,created_at,updated_at")
        .order("created_at", { ascending: false });

    if (error) {
        console.error("Duyurular yüklenemedi:", error.message);
        list.innerHTML = '<p class="announcement-empty">Duyurular yüklenemedi. Sayfayı yenileyip tekrar dene.</p>';
        return;
    }

    announcements = data || [];
    $("announcementCount").textContent = String(announcements.length);
    renderAnnouncementList();

    const nextId = preferredId || selectedAnnouncementId;
    const selected = announcements.find(item => item.id === nextId) || announcements[0];

    if (selected) {
        showAnnouncement(selected.id);
    } else {
        selectedAnnouncementId = null;
        detail.innerHTML = '<div class="announcement-detail-empty"><div class="detail-empty-icon">✦</div><h2>Henüz duyuru yok.</h2><p>Yeni haberler yayınlandığında burada görünecek.</p></div>';
    }
}

function renderAnnouncementList() {
    list.replaceChildren();

    if (!announcements.length) {
        list.innerHTML = '<p class="announcement-empty">Henüz yayınlanmış bir duyuru bulunmuyor.</p>';
        return;
    }

    announcements.forEach(item => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "announcement-list-item" + (item.id === selectedAnnouncementId ? " active" : "");
        button.addEventListener("click", () => showAnnouncement(item.id));

        const heading = document.createElement("strong");
        heading.textContent = item.title;

        const date = document.createElement("time");
        date.textContent = formatDate(item.created_at);

        const preview = document.createElement("p");
        preview.textContent = plainText(item.content_html) || "Bu duyurunun içeriği bulunmuyor.";

        button.append(heading, date, preview);
        list.appendChild(button);
    });
}

function showAnnouncement(id) {
    const item = announcements.find(entry => entry.id === id);
    if (!item) return;

    selectedAnnouncementId = id;
    renderAnnouncementList();

    // Giriş yapmış kullanıcının okuma kaydını oluştur.
    void markAnnouncementAsRead(id);

    detail.replaceChildren();

    const header = document.createElement("header");
    header.className = "announcement-article-header";

    const eyebrow = document.createElement("span");
    eyebrow.className = "eyebrow";
    eyebrow.textContent = "ARMOO DUYURUSU";

    const title = document.createElement("h2");
    title.textContent = item.title;

    const meta = document.createElement("p");
    meta.className = "announcement-meta";
    meta.textContent = "Yayınlandı: " + formatDate(item.created_at) + (item.updated_at && item.updated_at !== item.created_at ? " · Güncellendi: " + formatDate(item.updated_at) : "");

    header.append(eyebrow, title, meta);
    detail.appendChild(header);

    if (item.cover_image_url) {
        const cover = document.createElement("img");
        cover.className = "announcement-cover";
        cover.src = item.cover_image_url;
        cover.alt = item.title;
        cover.loading = "lazy";
        cover.referrerPolicy = "no-referrer";
        cover.onerror = () => cover.remove();
        detail.appendChild(cover);
    }

    const body = document.createElement("div");
    body.className = "announcement-body";
    body.innerHTML = safeHtml(item.content_html);

    body.querySelectorAll("a").forEach(anchor => {
        anchor.target = "_blank";
        anchor.rel = "noopener noreferrer";
    });

    body.querySelectorAll("img").forEach(img => {
        img.loading = "lazy";
        img.referrerPolicy = "no-referrer";
        img.onerror = () => img.remove();
    });

    detail.appendChild(body);

    if (isFounder) {
        const actions = document.createElement("div");
        actions.className = "announcement-article-actions";

        const edit = document.createElement("button");
        edit.type = "button";
        edit.className = "btn-login";
        edit.textContent = "Düzenle";
        edit.addEventListener("click", () => beginEdit(item));

        const remove = document.createElement("button");
        remove.type = "button";
        remove.className = "btn-login announcement-delete-button";
        remove.textContent = "Sil";
        remove.addEventListener("click", () => deleteAnnouncement(item));

        actions.append(edit, remove);
        detail.appendChild(actions);
    }
}

function resetEditor() {
    editingAnnouncementId = null;
    form.reset();
    editor.innerHTML = "";
    $("editorHeading").textContent = "Yeni duyuru oluştur";
    saveButton.textContent = "Duyuruyu Yayınla";
    cancelButton.hidden = true;
    setEditorStatus("");
}

function beginEdit(item) {
    if (!isFounder) return;

    editingAnnouncementId = item.id;
    titleInput.value = item.title || "";
    coverInput.value = item.cover_image_url || "";
    editor.innerHTML = safeHtml(item.content_html);

    $("editorHeading").textContent = "Duyuruyu düzenle";
    saveButton.textContent = "Değişiklikleri Kaydet";
    cancelButton.hidden = false;

    setEditorStatus("Düzenleme modundasın.");
    editorPanel.scrollIntoView({ behavior: "smooth", block: "start" });
    editor.focus();
}

async function deleteAnnouncement(item) {
    if (!isFounder) return;
    if (!confirm(`“${item.title}” duyurusunu silmek istediğine emin misin?`)) return;

    const { error } = await supabase.from("announcements").delete().eq("id", item.id);

    if (error) {
        console.error("Duyuru silinemedi:", error.message);
        alert("Duyuru silinemedi: " + error.message);
        return;
    }

    if (editingAnnouncementId === item.id) resetEditor();

    selectedAnnouncementId = null;
    await loadAnnouncements();
}

function restoreEditorFocus() {
    editor.focus();
}

function runCommand(command, value = null) {
    restoreEditorFocus();
    document.execCommand("styleWithCSS", false, true);
    document.execCommand(command, false, value);
}

document.querySelectorAll(".editor-toolbar [data-command]").forEach(button => {
    button.addEventListener("mousedown", event => event.preventDefault());
    button.addEventListener("click", () => runCommand(button.dataset.command));
});

$("editorFont").addEventListener("change", event => runCommand("fontName", event.target.value));
$("editorSize").addEventListener("change", event => runCommand("fontSize", event.target.value));
$("editorHeadingStyle").addEventListener("change", event => runCommand("formatBlock", event.target.value));
$("editorColor").addEventListener("input", event => runCommand("foreColor", event.target.value));

$("insertLinkButton").addEventListener("click", () => {
    const url = prompt("Bağlantı adresini https:// ile birlikte yaz:");
    if (!url) return;

    try {
        const parsed = new URL(url);
        if (!["http:", "https:"].includes(parsed.protocol)) throw new Error("invalid protocol");
        runCommand("createLink", parsed.href);
    } catch {
        alert("Geçerli bir http veya https bağlantısı gir.");
    }
});

$("insertImageUrlButton").addEventListener("click", () => {
    const url = prompt("Görselin https:// ile başlayan adresini yaz:");
    if (!url) return;

    try {
        const parsed = new URL(url);
        if (!["http:", "https:"].includes(parsed.protocol)) throw new Error("invalid protocol");
        runCommand("insertImage", parsed.href);
    } catch {
        alert("Geçerli bir görsel bağlantısı gir.");
    }
});

$("editorImageUpload").addEventListener("change", async event => {
    const file = event.target.files?.[0];
    if (!file) return;

    if (!currentUser || !isFounder) {
        alert("Görsel yüklemek için kurucu hesabında olmalısın.");
        event.target.value = "";
        return;
    }

    const allowed = ["image/jpeg", "image/png", "image/webp", "image/gif"];

    if (!allowed.includes(file.type)) {
        alert("Yalnızca JPG, PNG, WEBP veya GIF yükleyebilirsin.");
        event.target.value = "";
        return;
    }

    if (file.size > 5 * 1024 * 1024) {
        alert("Görsel en fazla 5 MB olabilir.");
        event.target.value = "";
        return;
    }

    const extension = file.name.split(".").pop().toLowerCase().replace(/[^a-z0-9]/g, "") || "img";
    const path = `${currentUser.id}/${Date.now()}-${crypto.randomUUID()}.${extension}`;

    setEditorStatus("Görsel yükleniyor...");

    const { error } = await supabase.storage.from("announcement-images").upload(path, file, {
        cacheControl: "3600",
        upsert: false,
        contentType: file.type
    });

    if (error) {
        console.error("Görsel yüklenemedi:", error.message);
        setEditorStatus("Görsel yüklenemedi: " + error.message, true);
        event.target.value = "";
        return;
    }

    const { data } = supabase.storage.from("announcement-images").getPublicUrl(path);

    restoreEditorFocus();
    document.execCommand("insertImage", false, data.publicUrl);
    setEditorStatus("Görsel eklendi.");
    event.target.value = "";
});

form.addEventListener("submit", async event => {
    event.preventDefault();

    if (!isFounder || !currentUser) {
        alert("Duyuru yayınlama yetkin yok.");
        return;
    }

    const title = titleInput.value.trim();
    const rawContent = editor.innerHTML.trim();
    const content = safeHtml(rawContent);
    const coverUrl = coverInput.value.trim();

    if (title.length < 3) {
        alert("Duyuru başlığı en az 3 karakter olmalı.");
        titleInput.focus();
        return;
    }

    if (!plainText(content) && !content.includes("<img")) {
        alert("Duyuru içeriğini boş bırakamazsın.");
        editor.focus();
        return;
    }

    if (coverUrl) {
        try {
            const parsed = new URL(coverUrl);
            if (!["http:", "https:"].includes(parsed.protocol)) throw new Error("invalid");
        } catch {
            alert("Kapak görseli için geçerli bir http veya https adresi gir.");
            return;
        }
    }

    saveButton.disabled = true;
    setEditorStatus("Duyuru kaydediliyor...");

    const payload = {
        title,
        content_html: content,
        cover_image_url: coverUrl || null
    };

    let result;

    if (editingAnnouncementId) {
        result = await supabase
            .from("announcements")
            .update(payload)
            .eq("id", editingAnnouncementId)
            .select("id")
            .single();
    } else {
        result = await supabase
            .from("announcements")
            .insert({ ...payload, author_id: currentUser.id })
            .select("id")
            .single();
    }

    saveButton.disabled = false;

    if (result.error) {
        console.error("Duyuru kaydedilemedi:", result.error.message);
        setEditorStatus("Kaydedilemedi: " + result.error.message, true);
        alert("Duyuru kaydedilemedi: " + result.error.message);
        return;
    }

    const savedId = result.data?.id || editingAnnouncementId;

    resetEditor();
    await loadAnnouncements(savedId);
    setEditorStatus("Duyuru başarıyla yayınlandı.");
});

cancelButton.addEventListener("click", resetEditor);

$("announcementLogout").addEventListener("click", async () => {
    const { error } = await supabase.auth.signOut();

    if (error) {
        alert("Çıkış yapılamadı: " + error.message);
        return;
    }

    currentUser = null;
    isFounder = false;
    editorPanel.hidden = true;
    $("announcementGuestArea").hidden = false;
    $("announcementUserArea").hidden = true;

    renderAnnouncementList();
    await loadAnnouncements(selectedAnnouncementId);
});

supabase.auth.onAuthStateChange(() => {
    queueMicrotask(async () => {
        await loadAccount();
        renderAnnouncementList();

        if (selectedAnnouncementId) {
            showAnnouncement(selectedAnnouncementId);
        }
    });
});

async function initialize() {
    await loadAccount();

    // Bildirim zilinden gelen duyuru kimliğini oku.
    const requestedAnnouncementId = new URLSearchParams(window.location.search).get("id");

    await loadAnnouncements(requestedAnnouncementId);
}

initialize();