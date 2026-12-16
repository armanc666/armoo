
import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";

const supabaseUrl = "https://rpogafblkrztzvnbrifs.supabase.co";
const supabaseKey = "sb_publishable_qfIbW8qT7HPYp7zil63fWg_xFh5I3h9";

const supabase = createClient(supabaseUrl, supabaseKey);

const usersTable = document.getElementById("usersTable");
const transactionsTable = document.getElementById("transactionsTable");
const searchInput = document.getElementById("searchInput");
const messageBox = document.getElementById("message");

const balanceModal = document.getElementById("balanceModal");
const balanceForm = document.getElementById("balanceForm");

let currentUser = null;
let currentRole = null;
let users = [];
let transactions = [];
let selectedBalanceUser = null;
let selectedBalanceAction = null;

const roleNames = {
    founder: "✦ FOUNDER",
    admin: "✦ ADMIN",
    moderator: "✦ MODERATOR",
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

function formatNumber(value) {
    return Number(value || 0).toLocaleString("tr-TR");
}

function formatDate(value) {
    if (!value) return "—";

    return new Date(value).toLocaleString("tr-TR", {
        dateStyle: "short",
        timeStyle: "short"
    });
}

function showMessage(text, type = "success") {
    messageBox.textContent = text;
    messageBox.className = `message ${type}`;

    window.scrollTo({ top: 0, behavior: "smooth" });

    setTimeout(() => {
        messageBox.className = "message";
    }, 5000);
}

function getAvatar(url) {
    if (url) return escapeHTML(url);

    return "https://placehold.co/80x80/252b40/ffffff?text=A";
}

async function checkAccess() {
    const { data, error } = await supabase.auth.getSession();

    if (error || !data.session) {
        window.location.href = "index.html";
        return false;
    }

    currentUser = data.session.user;

    const { data: roleData, error: roleError } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", currentUser.id)
        .maybeSingle();

    if (roleError || !roleData || !["founder", "admin"].includes(roleData.role)) {
        document.querySelector(".container").innerHTML = `
            <section class="panel" style="text-align:center;padding:55px 20px">
                <h1>Yetkisiz erişim</h1>
                <p style="color:#8992a8;margin:15px 0">
                    Bu yönetim panelini görüntüleme yetkiniz bulunmuyor.
                </p>
                <a href="index.html" style="color:#a78bfa">Ana sayfaya dön</a>
            </section>
        `;
        return false;
    }

    currentRole = roleData.role;
    return true;
}

async function loadUsers() {
    usersTable.innerHTML = `
        <tr><td colspan="5" class="loading">Kullanıcılar yükleniyor...</td></tr>
    `;

    const { data, error } = await supabase.rpc("get_admin_users");

    if (error) {
        usersTable.innerHTML = `
            <tr><td colspan="5" class="empty">Kullanıcılar yüklenemedi: ${escapeHTML(error.message)}</td></tr>
        `;
        return;
    }

    users = data || [];
    renderUsers();
    updateStats();
}

function renderUsers() {
    const search = searchInput.value.trim().toLocaleLowerCase("tr-TR");

    const filtered = users.filter(user =>
        String(user.username || "").toLocaleLowerCase("tr-TR").includes(search)
    );

    if (!filtered.length) {
        usersTable.innerHTML = `
            <tr><td colspan="5" class="empty">Kullanıcı bulunamadı.</td></tr>
        `;
        return;
    }

    usersTable.innerHTML = filtered.map(user => {
        const isFounder = user.role === "founder";
        const isSelf = user.user_id === currentUser.id;
        const isProtected = isFounder || isSelf;

        const roleClass = `role-${user.role || "member"}`;
        const roleName = roleNames[user.role] || roleNames.member;

        const roleOptions = ["member", "vip", "moderator", "admin"]
            .map(role => `
                <option value="${role}" ${user.role === role ? "selected" : ""}>
                    ${roleNames[role]}
                </option>
            `).join("");

        return `
            <tr>
                <td>
                    <div class="user">
                        <img class="avatar"
                            src="${getAvatar(user.avatar_url)}"
                            alt="Avatar"
                            onerror="this.src='https://placehold.co/80x80/252b40/ffffff?text=A'">
                        <div>
                            <div class="username">${escapeHTML(user.username || "İsimsiz")}</div>
                            <div class="user-id">${escapeHTML(user.user_id.slice(0, 8))}...</div>
                        </div>
                    </div>
                </td>

                <td><span class="role ${roleClass}">${escapeHTML(roleName)}</span></td>

                <td><span class="balance">${formatNumber(user.balance)} AC</span></td>

                <td>
                    ${
                        isProtected
                        ? `<span style="color:#818ba3;font-size:12px">${isFounder ? "KURUCU HESABI" : "KENDİ HESABIN"}</span>`
                        : `
                            <select class="role-select"
                                data-role-user="${escapeHTML(user.user_id)}">
                                ${roleOptions}
                            </select>
                        `
                    }
                </td>

                <td>
                    <div class="balance-actions">
                        <button class="btn btn-green"
                            data-balance-action="add"
                            data-user-id="${escapeHTML(user.user_id)}"
                            ${isFounder && currentRole !== "founder" ? "disabled" : ""}>
                            + AC
                        </button>

                        <button class="btn btn-red"
                            data-balance-action="remove"
                            data-user-id="${escapeHTML(user.user_id)}"
                            ${isFounder && currentRole !== "founder" ? "disabled" : ""}>
                            − AC
                        </button>
                    </div>
                </td>
            </tr>
        `;
    }).join("");
}

async function loadTransactions() {
    transactionsTable.innerHTML = `
        <tr><td colspan="6" class="loading">İşlem geçmişi yükleniyor...</td></tr>
    `;

    const { data, error } = await supabase.rpc("get_admin_balance_transactions");

    if (error) {
        transactionsTable.innerHTML = `
            <tr><td colspan="6" class="empty">İşlem geçmişi yüklenemedi: ${escapeHTML(error.message)}</td></tr>
        `;
        return;
    }

    transactions = data || [];

    if (!transactions.length) {
        transactionsTable.innerHTML = `
            <tr><td colspan="6" class="empty">Henüz AC işlemi yapılmamış.</td></tr>
        `;
        updateStats();
        return;
    }

    transactionsTable.innerHTML = transactions.map(transaction => {
        const positive = Number(transaction.amount) > 0;

        return `
            <tr>
                <td>${escapeHTML(transaction.username)}</td>
                <td>${escapeHTML(transaction.actor_username)}</td>
                <td>
                    <span class="transaction-amount ${positive ? "plus" : "minus"}">
                        ${positive ? "+" : ""}${formatNumber(transaction.amount)} AC
                    </span>
                </td>
                <td>${formatNumber(transaction.balance_after)} AC</td>
                <td>${escapeHTML(transaction.reason)}</td>
                <td>${formatDate(transaction.created_at)}</td>
            </tr>
        `;
    }).join("");

    updateStats();
}

function updateStats() {
    document.getElementById("totalUsers").textContent = formatNumber(users.length);

    const totalBalance = users.reduce(
        (sum, user) => sum + Number(user.balance || 0), 0
    );

    document.getElementById("totalBalance").textContent =
        `${formatNumber(totalBalance)} AC`;

    document.getElementById("totalTransactions").textContent =
        formatNumber(transactions.length);
}

function openBalanceModal(userId, action) {
    const user = users.find(item => item.user_id === userId);

    if (!user) return;

    selectedBalanceUser = user;
    selectedBalanceAction = action;

    const adding = action === "add";

    document.getElementById("balanceModalTitle").textContent =
        adding ? "AC Ekle" : "AC Düş";

    document.getElementById("balanceModalUser").textContent =
        `${user.username} · Mevcut bakiye: ${formatNumber(user.balance)} AC`;

    document.getElementById("balanceAmount").value = "";
    document.getElementById("balanceReason").value = "";

    balanceModal.classList.add("show");
}

function closeBalanceModal() {
    balanceModal.classList.remove("show");
    selectedBalanceUser = null;
    selectedBalanceAction = null;
}

async function handleBalanceSubmit(event) {
    event.preventDefault();

    if (!selectedBalanceUser || !selectedBalanceAction) return;

    const amountInput = document.getElementById("balanceAmount");
    const reasonInput = document.getElementById("balanceReason");
    const submitButton = document.getElementById("confirmBalance");

    const amount = Number(amountInput.value);
    const reason = reasonInput.value.trim();

    if (!Number.isSafeInteger(amount) || amount < 1 || amount > 1000000000) {
        showMessage("Geçerli bir AC miktarı gir.", "error");
        return;
    }

    if (reason.length < 3 || reason.length > 200) {
        showMessage("İşlem açıklaması 3-200 karakter arasında olmalı.", "error");
        return;
    }

    const signedAmount = selectedBalanceAction === "add" ? amount : -amount;

    submitButton.disabled = true;
    submitButton.textContent = "İşleniyor...";

    const { data, error } = await supabase.rpc("manage_user_balance", {
        target_user_id: selectedBalanceUser.user_id,
        amount: signedAmount,
        reason
    });

    submitButton.disabled = false;
    submitButton.textContent = "Onayla";

    if (error) {
        showMessage(`AC işlemi başarısız: ${error.message}`, "error");
        return;
    }

    closeBalanceModal();

    showMessage(
        `${selectedBalanceAction === "add" ? "AC eklendi" : "AC düşüldü"}. Yeni bakiye: ${formatNumber(data)} AC`
    );

    await Promise.all([loadUsers(), loadTransactions()]);
}

async function handleRoleChange(event) {
    const select = event.target.closest("[data-role-user]");

    if (!select) return;

    const userId = select.dataset.roleUser;
    const newRole = select.value;

    const user = users.find(item => item.user_id === userId);

    if (!user) return;

    if (user.role === newRole) return;

    const confirmed = confirm(
        `${user.username} kullanıcısının rolünü ${roleNames[newRole]} olarak değiştirmek istiyor musun?`
    );

    if (!confirmed) {
        select.value = user.role;
        return;
    }

    select.disabled = true;

    const { error } = await supabase.rpc("assign_user_role", {
        target_user_id: userId,
        new_role: newRole
    });

    select.disabled = false;

    if (error) {
        showMessage(`Rol değiştirilemedi: ${error.message}`, "error");
        select.value = user.role;
        return;
    }

    showMessage(`${user.username} kullanıcısının rolü güncellendi.`);
    await loadUsers();
}

async function logout() {
    await supabase.auth.signOut();
    window.location.href = "index.html";
}

async function refreshAll() {
    await Promise.all([loadUsers(), loadTransactions()]);
}

searchInput.addEventListener("input", renderUsers);

usersTable.addEventListener("click", event => {
    const button = event.target.closest("[data-balance-action]");

    if (!button) return;

    openBalanceModal(
        button.dataset.userId,
        button.dataset.balanceAction
    );
});

usersTable.addEventListener("change", handleRoleChange);

balanceForm.addEventListener("submit", handleBalanceSubmit);

document.getElementById("cancelBalance").addEventListener("click", closeBalanceModal);

balanceModal.addEventListener("click", event => {
    if (event.target === balanceModal) closeBalanceModal();
});

document.getElementById("refreshButton").addEventListener("click", refreshAll);
document.getElementById("logoutButton").addEventListener("click", logout);

async function startAdminPanel() {
    const allowed = await checkAccess();

    if (!allowed) return;

    await refreshAll();
}

startAdminPanel();
