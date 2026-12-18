
import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";

const supabaseUrl = "https://rpogafblkrztzvnbrifs.supabase.co";
const supabaseKey = "sb_publishable_qfIbW8qT7HPYp7zil63fWg_xFh5I3h9";
const supabase = createClient(supabaseUrl, supabaseKey);

const $ = id => document.getElementById(id);

const DEFAULT_AVATAR = "data:image/svg+xml;charset=UTF-8," + encodeURIComponent(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
<rect width="100" height="100" rx="50" fill="#171b2b"/>
<circle cx="50" cy="50" r="45" fill="none" stroke="#b18cff" stroke-width="2"/>
<path d="M26 70 48 27h8l22 43H64l-5-11H40l-5 11z" fill="#f0e8ff"/>
</svg>`);

let currentUser = null;
let currentRole = "member";
let tickets = [];
let selectedTicketId = null;
let loading = false;

function escapeText(value) {
    return String(value ?? "");
}

function formatDate(value) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "Tarih bilinmiyor";

    return new Intl.DateTimeFormat("tr-TR", {
        day: "2-digit",
        month: "long",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit"
    }).format(date);
}

function statusInfo(status) {
    if (status === "resolved") {
        return { label: "Çözüldü", className: "status-resolved" };
    }

    if (status === "answered") {
        return { label: "Yetkili yanıtladı", className: "status-answered" };
    }

    return { label: "Yanıt bekliyor", className: "status-waiting" };
}

function makeAvatar(url, username) {
    const image = document.createElement("img");
    image.className = "ticket-avatar";
    image.src = url || DEFAULT_AVATAR;
    image.alt = username + " profil fotoğrafı";
    image.onerror = () => {
        image.onerror = null;
        image.src = DEFAULT_AVATAR;
    };
    return image;
}

function showMessage(container, message, type = "error") {
    const element = document.createElement("p");
    element.className = type === "success"
        ? "ticket-message-success"
        : "ticket-message-alert";
    element.textContent = message;
    container.appendChild(element);
}

async function loadCurrentUser() {
    const { data, error } = await supabase.auth.getSession();

    if (error) {
        console.error("Oturum kontrolü başarısız:", error.message);
        return;
    }

    currentUser = data.session?.user ?? null;

    if (!currentUser) {
        currentRole = "member";
        renderCreateArea();
        return;
    }

    const { data: roleData, error: roleError } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", currentUser.id)
        .maybeSingle();

    if (roleError) {
        console.error("Kullanıcı rolü okunamadı:", roleError.message);
        currentRole = "member";
    } else {
        currentRole = roleData?.role || "member";
    }

    renderCreateArea();
}

function renderCreateArea() {
    const area = $("ticketCreateArea");
    if (!area) return;

    area.replaceChildren();

    if (!currentUser) {
        const note = document.createElement("div");
        note.className = "ticket-login-note";
        note.append("Ticket oluşturmak veya yanıt yazmak için önce ");
        const link = document.createElement("a");
        link.href = "index.html";
        link.textContent = "ARMOO hesabına giriş yapmalısın.";
        note.appendChild(link);
        area.appendChild(note);
        return;
    }

    const form = document.createElement("form");
    form.className = "ticket-form";
    form.id = "newTicketForm";

    const subjectLabel = document.createElement("label");
    subjectLabel.htmlFor = "newTicketSubject";
    subjectLabel.textContent = "Konu";

    const subject = document.createElement("input");
    subject.id = "newTicketSubject";
    subject.name = "subject";
    subject.type = "text";
    subject.maxLength = 100;
    subject.minLength = 3;
    subject.placeholder = "Örn. Yeni oyun önerisi";
    subject.required = true;

    const bodyLabel = document.createElement("label");
    bodyLabel.htmlFor = "newTicketBody";
    bodyLabel.textContent = "Mesajın";

    const body = document.createElement("textarea");
    body.id = "newTicketBody";
    body.name = "body";
    body.maxLength = 3000;
    body.minLength = 5;
    body.placeholder = "İsteğini, önerini veya yaşadığın sorunu anlat...";
    body.required = true;

    const submit = document.createElement("button");
    submit.type = "submit";
    submit.className = "ticket-submit";
    submit.textContent = "TICKET OLUŞTUR ↗";

    form.append(subjectLabel, subject, bodyLabel, body, submit);
    form.addEventListener("submit", createTicket);
    area.appendChild(form);
}

async function loadTickets() {
    if (loading) return;
    loading = true;

    try {
        const { data, error } = await supabase
            .from("support_tickets")
            .select("id,user_id,subject,body,status,created_at,updated_at")
            .order("created_at", { ascending: false });

        if (error) throw error;

        tickets = data || [];

        const userIds = [...new Set(tickets.map(ticket => ticket.user_id))];
        const profileMap = {};

        if (userIds.length) {
            const { data: profiles, error: profileError } = await supabase
                .from("profiles")
                .select("user_id,username,avatar_url")
                .in("user_id", userIds);

            if (profileError) {
                console.error("Ticket profilleri yüklenemedi:", profileError.message);
            } else {
                (profiles || []).forEach(profile => {
                    profileMap[profile.user_id] = profile;
                });
            }
        }

        tickets.forEach(ticket => {
            ticket.profile = profileMap[ticket.user_id] || {
                username: "Oyuncu",
                avatar_url: null
            };
        });

        renderTicketLists();

        if (selectedTicketId) {
            const stillExists = tickets.some(ticket => ticket.id === selectedTicketId);
            if (stillExists) {
                await openTicket(selectedTicketId, false);
            } else {
                selectedTicketId = null;
            }
        }
    } catch (error) {
        console.error("Ticket listesi yüklenemedi:", error);
        $("activeTicketList").textContent = "Ticket listesi yüklenemedi. Sayfayı yenilemeyi dene.";
        $("resolvedTicketList").replaceChildren();
    } finally {
        loading = false;
    }
}

function createTicketCard(ticket) {
    const card = document.createElement("button");
    card.type = "button";
    card.className = "ticket-card" +
        (ticket.id === selectedTicketId ? " selected" : "");
    card.addEventListener("click", () => openTicket(ticket.id));

    const top = document.createElement("div");
    top.className = "ticket-card-top";

    const number = document.createElement("span");
    number.className = "ticket-number";
    number.textContent = "#" + ticket.id;

    const status = statusInfo(ticket.status);
    const badge = document.createElement("span");
    badge.className = "ticket-status " + status.className;
    badge.textContent = status.label;

    top.append(number, badge);

    const title = document.createElement("h3");
    title.textContent = ticket.subject;

    const bottom = document.createElement("div");
    bottom.className = "ticket-card-bottom";

    const author = document.createElement("span");
    author.className = "ticket-author";

    const avatar = makeAvatar(ticket.profile.avatar_url, ticket.profile.username);
    const name = document.createElement("span");
    name.textContent = ticket.profile.username;

    author.append(avatar, name);

    const date = document.createElement("time");
    date.dateTime = ticket.created_at;
    date.textContent = formatDate(ticket.created_at);

    bottom.append(author, date);
    card.append(top, title, bottom);

    return card;
}

function renderTicketLists() {
    const activeList = $("activeTicketList");
    const resolvedList = $("resolvedTicketList");

    activeList.replaceChildren();
    resolvedList.replaceChildren();

    const active = tickets.filter(ticket => ticket.status !== "resolved");
    const resolved = tickets.filter(ticket => ticket.status === "resolved");

    $("activeTicketCount").textContent = active.length + " ticket";
    $("resolvedTicketCount").textContent = resolved.length + " ticket";

    if (!active.length) {
        const empty = document.createElement("p");
        empty.className = "ticket-empty";
        empty.textContent = "Şu anda aktif ticket bulunmuyor.";
        activeList.appendChild(empty);
    } else {
        active.forEach(ticket => activeList.appendChild(createTicketCard(ticket)));
    }

    if (!resolved.length) {
        const empty = document.createElement("p");
        empty.className = "ticket-empty";
        empty.textContent = "Henüz çözülen ticket yok.";
        resolvedList.appendChild(empty);
    } else {
        resolved.forEach(ticket => resolvedList.appendChild(createTicketCard(ticket)));
    }
}

async function createTicket(event) {
    event.preventDefault();

    if (!currentUser) {
        alert("Ticket oluşturmak için giriş yapmalısın.");
        return;
    }

    const form = event.currentTarget;
    const subject = form.elements.subject.value.trim();
    const body = form.elements.body.value.trim();
    const submit = form.querySelector("button[type='submit']");

    if (subject.length < 3 || body.length < 5) {
        alert("Konu en az 3, mesaj en az 5 karakter olmalı.");
        return;
    }

    submit.disabled = true;
    submit.textContent = "OLUŞTURULUYOR...";

    const { data, error } = await supabase
        .from("support_tickets")
        .insert({
            user_id: currentUser.id,
            subject,
            body
        })
        .select("id")
        .single();

    submit.disabled = false;
    submit.textContent = "TICKET OLUŞTUR ↗";

    if (error) {
        console.error("Ticket oluşturulamadı:", error);
        alert("Ticket oluşturulamadı: " + error.message);
        return;
    }

    form.reset();
    await loadTickets();
    await openTicket(data.id);
}

async function openTicket(ticketId, updateSelection = true) {
    if (updateSelection) selectedTicketId = ticketId;

    const ticket = tickets.find(item => item.id === ticketId);
    const detail = $("ticketDetail");

    if (!ticket) {
        detail.textContent = "Ticket bulunamadı.";
        return;
    }

    renderTicketLists();
    detail.replaceChildren();

    const top = document.createElement("div");
    top.className = "ticket-detail-top";

    const headingWrap = document.createElement("div");
    const heading = document.createElement("h2");
    heading.textContent = ticket.subject;

    const meta = document.createElement("p");
    meta.className = "ticket-detail-meta";
    meta.textContent = "#" + ticket.id + " · " +
        ticket.profile.username + " · " + formatDate(ticket.created_at);

    headingWrap.append(heading, meta);

    const status = statusInfo(ticket.status);
    const badge = document.createElement("span");
    badge.className = "ticket-status " + status.className;
    badge.textContent = status.label;

    top.append(headingWrap, badge);
    detail.appendChild(top);

    const original = document.createElement("div");
    original.className = "ticket-message";

    const originalLabel = document.createElement("div");
    originalLabel.className = "ticket-original-label";
    originalLabel.textContent = "TICKET MESAJI";

    const originalHead = createMessageHeader(
        ticket.profile.username,
        ticket.profile.avatar_url,
        ticket.created_at
    );

    const originalBody = document.createElement("div");
    originalBody.className = "ticket-message-body";
    originalBody.textContent = ticket.body;

    original.append(originalLabel, originalHead, originalBody);
    detail.appendChild(original);

    const repliesHeading = document.createElement("h3");
    repliesHeading.className = "ticket-replies-heading";
    repliesHeading.textContent = "Yanıtlar";
    detail.appendChild(repliesHeading);

    const repliesContainer = document.createElement("div");
    repliesContainer.id = "ticketReplies";
    repliesContainer.innerHTML = '<p class="ticket-empty">Yanıtlar yükleniyor...</p>';
    detail.appendChild(repliesContainer);

    const { data: replies, error } = await supabase
        .from("support_ticket_replies")
        .select("id,user_id,content,created_at")
        .eq("ticket_id", ticketId)
        .order("created_at", { ascending: true });

    if (error) {
        console.error("Ticket yanıtları yüklenemedi:", error);
        repliesContainer.textContent = "Yanıtlar yüklenemedi.";
        return;
    }

    if (selectedTicketId !== ticketId) return;

    repliesContainer.replaceChildren();

    if (!replies?.length) {
        const empty = document.createElement("p");
        empty.className = "ticket-empty";
        empty.textContent = "Henüz yanıt yazılmamış.";
        repliesContainer.appendChild(empty);
    } else {
        const replyUserIds = [...new Set(replies.map(reply => reply.user_id))];

        const { data: profiles, error: profilesError } = await supabase
            .from("profiles")
            .select("user_id,username,avatar_url")
            .in("user_id", replyUserIds);

        if (profilesError) {
            console.error("Yanıt profilleri yüklenemedi:", profilesError);
        }

        const profileMap = {};
        (profiles || []).forEach(profile => {
            profileMap[profile.user_id] = profile;
        });

        replies.forEach(reply => {
            const profile = profileMap[reply.user_id] || {
                username: "Oyuncu",
                avatar_url: null
            };

            const message = document.createElement("div");
            message.className = "ticket-message";

            message.appendChild(createMessageHeader(
                profile.username,
                profile.avatar_url,
                reply.created_at
            ));

            const content = document.createElement("div");
            content.className = "ticket-message-body";
            content.textContent = reply.content;

            message.appendChild(content);
            repliesContainer.appendChild(message);
        });
    }

    if (ticket.status === "resolved") {
        const note = document.createElement("div");
        note.className = "closed-note";
        note.textContent = "Bu ticket Kurucu tarafından çözüldü ve arşive alındı. Konuşma geçmişi herkes tarafından görüntülenebilir.";
        detail.appendChild(note);
        return;
    }

    if (!currentUser) {
        const note = document.createElement("div");
        note.className = "ticket-login-note";
        note.style.marginTop = "18px";
        note.textContent = "Yanıt yazmak için ARMOO hesabına giriş yapmalısın. ";
        const link = document.createElement("a");
        link.href = "index.html";
        link.textContent = "Giriş yap";
        note.appendChild(link);
        detail.appendChild(note);
    } else {
        const form = document.createElement("form");
        form.className = "reply-form";

        const label = document.createElement("label");
        label.textContent = "Yanıtını yaz";
        label.htmlFor = "ticketReplyInput";

        const textarea = document.createElement("textarea");
        textarea.id = "ticketReplyInput";
        textarea.maxLength = 3000;
        textarea.placeholder = "Mesajını buraya yaz...";
        textarea.required = true;

        const actions = document.createElement("div");
        actions.className = "reply-form-actions";

        const hint = document.createElement("span");
        hint.className = "reply-hint";
        hint.textContent = "En fazla 3000 karakter.";

        const submit = document.createElement("button");
        submit.type = "submit";
        submit.className = "reply-submit";
        submit.textContent = "YANIT GÖNDER ↗";

        actions.append(hint, submit);
        form.append(label, textarea, actions);

        form.addEventListener("submit", event => sendReply(event, ticketId, textarea, submit));
        detail.appendChild(form);
    }

    if (currentRole === "founder") {
        const closeWrap = document.createElement("div");
        closeWrap.style.marginTop = "16px";

        const closeButton = document.createElement("button");
        closeButton.type = "button";
        closeButton.className = "close-ticket-button";
        closeButton.textContent = "✓ Ticket'ı çözüldü olarak kapat";
        closeButton.addEventListener("click", () => closeTicket(ticketId, closeButton));

        closeWrap.appendChild(closeButton);
        detail.appendChild(closeWrap);
    }
}

function createMessageHeader(username, avatarUrl, createdAt) {
    const head = document.createElement("div");
    head.className = "ticket-message-head";

    const avatar = makeAvatar(avatarUrl, username);
    avatar.className = "ticket-avatar";

    const text = document.createElement("div");

    const name = document.createElement("div");
    name.className = "ticket-message-name";
    name.textContent = username;

    const time = document.createElement("time");
    time.className = "ticket-message-time";
    time.dateTime = createdAt;
    time.textContent = formatDate(createdAt);

    text.append(name, time);
    head.append(avatar, text);

    return head;
}

async function sendReply(event, ticketId, textarea, submit) {
    event.preventDefault();

    if (!currentUser) {
        alert("Yanıt yazmak için giriş yapmalısın.");
        return;
    }

    const content = textarea.value.trim();
    if (!content) return;

    if (content.length > 3000) {
        alert("Yanıt en fazla 3000 karakter olabilir.");
        return;
    }

    submit.disabled = true;
    submit.textContent = "GÖNDERİLİYOR...";

    const { error } = await supabase
        .from("support_ticket_replies")
        .insert({
            ticket_id: ticketId,
            user_id: currentUser.id,
            content
        });

    submit.disabled = false;
    submit.textContent = "YANIT GÖNDER ↗";

    if (error) {
        console.error("Yanıt gönderilemedi:", error);
        alert("Yanıt gönderilemedi: " + error.message);
        return;
    }

    await loadTickets();
    await openTicket(ticketId);
}

async function closeTicket(ticketId, button) {
    if (currentRole !== "founder") {
        alert("Bu işlem için Kurucu yetkisi gerekiyor.");
        return;
    }

    if (!confirm("#" + ticketId + " numaralı ticket çözüldü olarak kapatılsın mı?")) {
        return;
    }

    button.disabled = true;
    button.textContent = "KAPATILIYOR...";

    const { error } = await supabase.rpc("close_support_ticket", {
        p_ticket_id: ticketId
    });

    if (error) {
        console.error("Ticket kapatılamadı:", error);
        alert("Ticket kapatılamadı: " + error.message);
        button.disabled = false;
        button.textContent = "✓ Ticket'ı çözüldü olarak kapat";
        return;
    }

    await loadTickets();
    await openTicket(ticketId);
}

async function initialize() {
    await loadCurrentUser();
    await loadTickets();
}

supabase.auth.onAuthStateChange(() => {
    queueMicrotask(async () => {
        await loadCurrentUser();
        await loadTickets();
    });
});

initialize();

setInterval(() => {
    loadTickets();
}, 20000);
