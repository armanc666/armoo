
import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";

const supabaseUrl = "https://rpogafblkrztzvnbrifs.supabase.co";
const supabaseKey = "sb_publishable_qfIbW8qT7HPYp7zil63fWg_xFh5I3h9";

const supabase = createClient(supabaseUrl, supabaseKey);

const topicDetail = document.getElementById("topicDetail");
const commentsList = document.getElementById("commentsList");
const commentForm = document.getElementById("commentForm");
const commentContent = document.getElementById("commentContent");
const commentMessage = document.getElementById("commentMessage");

const params = new URLSearchParams(window.location.search);
const topicId = params.get("id");

let currentUser = null;

function formatDate(date) {
    return new Date(date).toLocaleString("tr-TR");
}

function createAvatar(profile, userId) {
    const username = profile?.username || "Kullanıcı";

    const link = document.createElement("a");
    link.href = "profile.html?id=" + encodeURIComponent(userId);
    link.className = "comment-avatar-link";
    link.title = username;

    const avatar = document.createElement("div");
    avatar.className = "comment-avatar";

    if (profile?.avatar_url) {
        const image = document.createElement("img");
        image.src = profile.avatar_url;
        image.alt = username;
        image.style.width = "100%";
        image.style.height = "100%";
        image.style.objectFit = "cover";
        image.style.borderRadius = "50%";

        image.onerror = () => {
            avatar.textContent = username.charAt(0).toUpperCase();
        };

        avatar.appendChild(image);
    } else {
        avatar.textContent = username.charAt(0).toUpperCase();
    }

    link.appendChild(avatar);
    return link;
}

async function loadUser() {
    const { data, error } = await supabase.auth.getUser();
    currentUser = error ? null : data.user;
}

async function loadTopic() {
    if (!topicId) {
        topicDetail.textContent = "Konu bulunamadı.";
        return;
    }

    const { data, error } = await supabase
        .from("topics")
        .select(`
            id,
            title,
            content,
            created_at,
            user_id,
            categories(name),
            profiles!topics_author_profile_fkey(username, avatar_url)
        `)
        .eq("id", topicId)
        .single();

    if (error) {
        console.error(error);
        topicDetail.textContent = "Konu yüklenemedi.";
        return;
    }

    const author = data.profiles?.username || "Bilinmeyen kullanıcı";

    const card = document.createElement("article");
    card.className = "detail-card";

    const category = document.createElement("div");
    category.className = "detail-category";
    category.textContent = data.categories?.name || "Genel";

    const title = document.createElement("h1");
    title.className = "detail-title";
    title.textContent = data.title;

    const meta = document.createElement("div");
    meta.className = "detail-meta";

    const avatar = createAvatar(data.profiles, data.user_id);

    const authorLink = document.createElement("a");
    authorLink.href = "profile.html?id=" + encodeURIComponent(data.user_id);
    authorLink.textContent = author;
    authorLink.style.color = "#e63946";
    authorLink.style.textDecoration = "none";
    authorLink.style.fontWeight = "bold";

    const date = document.createElement("span");
    date.textContent = " · " + formatDate(data.created_at);

    meta.append(avatar, authorLink, date);

    const content = document.createElement("div");
    content.className = "detail-content";
    content.textContent = data.content;

    card.append(category, title, meta, content);
    topicDetail.replaceChildren(card);
}

async function deleteComment(commentId) {
    const confirmed = confirm("Bu yorumu silmek istediğine emin misin?");

    if (!confirmed) return;

    const { error } = await supabase
        .from("comments")
        .delete()
        .eq("id", commentId)
        .eq("user_id", currentUser.id);

    if (error) {
        alert("Yorum silinemedi: " + error.message);
        return;
    }

    await loadComments();
}

async function editComment(comment) {
    const newContent = prompt("Yorumunu düzenle:", comment.content);

    if (newContent === null) return;

    const content = newContent.trim();

    if (!content) {
        alert("Yorum boş olamaz.");
        return;
    }

    const { error } = await supabase
        .from("comments")
        .update({ content })
        .eq("id", comment.id)
        .eq("user_id", currentUser.id);

    if (error) {
        alert("Yorum düzenlenemedi: " + error.message);
        return;
    }

    await loadComments();
}

async function loadComments() {
    const { data, error } = await supabase
        .from("comments")
        .select(`
            id,
            content,
            created_at,
            user_id,
            profiles!comments_author_profile_fkey(username, avatar_url)
        `)
        .eq("topic_id", topicId)
        .order("created_at", { ascending: true });

    if (error) {
        console.error(error);
        commentsList.textContent = "Yorumlar yüklenemedi.";
        return;
    }

    commentsList.innerHTML = "";

    if (!data || data.length === 0) {
        commentsList.innerHTML =
            '<p style="color:#888;">Henüz yorum yapılmamış. İlk yorumu sen yap!</p>';
        return;
    }

    data.forEach(comment => {
        const author = comment.profiles?.username || "Bilinmeyen kullanıcı";

        const item = document.createElement("article");
        item.className = "comment-item";

        const header = document.createElement("div");
        header.className = "comment-header";

        const avatar = createAvatar(comment.profiles, comment.user_id);

        const authorLink = document.createElement("a");
        authorLink.className = "comment-author";
        authorLink.href = "profile.html?id=" + encodeURIComponent(comment.user_id);
        authorLink.textContent = author;
        authorLink.style.textDecoration = "none";

        const date = document.createElement("div");
        date.className = "comment-date";
        date.textContent = formatDate(comment.created_at);

        header.append(avatar, authorLink, date);

        const content = document.createElement("div");
        content.className = "comment-content";
        content.textContent = comment.content;

        item.append(header, content);

        if (currentUser && currentUser.id === comment.user_id) {
            const actions = document.createElement("div");
            actions.className = "comment-actions";

            const editButton = document.createElement("button");
            editButton.textContent = "Düzenle";
            editButton.className = "comment-edit-btn";
            editButton.addEventListener("click", () => editComment(comment));

            const deleteButton = document.createElement("button");
            deleteButton.textContent = "Sil";
            deleteButton.className = "comment-delete-btn";
            deleteButton.addEventListener("click", () => deleteComment(comment.id));

            actions.append(editButton, deleteButton);
            item.appendChild(actions);
        }

        commentsList.appendChild(item);
    });
}

commentForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    if (!currentUser) {
        commentMessage.textContent = "Yorum yazmak için önce giriş yapmalısın.";
        return;
    }

    const content = commentContent.value.trim();

    if (!content) {
        commentMessage.textContent = "Yorum boş olamaz.";
        return;
    }

    commentMessage.textContent = "Yorum gönderiliyor...";

    const { error } = await supabase
        .from("comments")
        .insert({
            topic_id: topicId,
            user_id: currentUser.id,
            content
        });

    if (error) {
        console.error(error);
        commentMessage.textContent = "Yorum gönderilemedi: " + error.message;
        return;
    }

    commentContent.value = "";
    commentMessage.textContent = "Yorum başarıyla gönderildi!";

    await loadComments();
});

async function initializePage() {
    await loadUser();
    await loadTopic();

    if (topicId) {
        await loadComments();
    }

    if (!currentUser) {
        commentMessage.textContent = "Yorum yazabilmek için giriş yapmalısın.";
    }
}

initializePage();
