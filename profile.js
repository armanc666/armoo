
import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";

const supabaseUrl = "https://rpogafblkrztzvnbrifs.supabase.co";
const supabaseKey = "sb_publishable_qfIbW8qT7HPYp7zil63fWg_xFh5I3h9";
const supabase = createClient(supabaseUrl, supabaseKey);

const profileContent = document.getElementById("profileContent");
const params = new URLSearchParams(window.location.search);

let currentUser = null;
let currentProfileId = null;

const DEFAULT_AVATAR = "data:image/svg+xml;charset=UTF-8," + encodeURIComponent(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200">
<defs>
<linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
<stop offset="0%" stop-color="#211b3c"/>
<stop offset="100%" stop-color="#101522"/>
</linearGradient>
<linearGradient id="letter" x1="0" y1="0" x2="1" y2="1">
<stop offset="0%" stop-color="#b49aff"/>
<stop offset="100%" stop-color="#7856ed"/>
</linearGradient>
</defs>
<rect width="200" height="200" rx="42" fill="url(#bg)"/>
<rect x="5" y="5" width="190" height="190" rx="38" fill="none" stroke="#9475ff" stroke-opacity=".35" stroke-width="3"/>
<path d="M49 126 L79 55 L104 55 L135 126 L111 126 L92 80 L73 126 Z" fill="url(#letter)"/>
<circle cx="143" cy="119" r="12" fill="#a68aff"/>
<text x="100" y="158" text-anchor="middle" font-family="Arial,sans-serif" font-size="17" font-weight="800" letter-spacing="5" fill="#eeeaff">ARMOO</text>
</svg>
`);

function addProfileStyles() {
    if (document.getElementById("profileExtraStyles")) return;

    const style = document.createElement("style");
    style.id = "profileExtraStyles";
    style.textContent = `
        .profile-visitors-card,
        .profile-history-card {
            padding: 23px;
            border: 1px solid rgba(255,255,255,.08);
            border-radius: 17px;
            background: linear-gradient(145deg,#191b29,#11131c);
        }

        .profile-visitors-list,
        .profile-history-list {
            display: flex;
            flex-direction: column;
            gap: 9px;
            max-height: 390px;
            overflow-y: auto;
            padding-right: 5px;
        }

        .profile-visitor,
        .profile-history-item {
            display: flex;
            align-items: center;
            gap: 12px;
            min-width: 0;
            padding: 11px;
            border: 1px solid rgba(255,255,255,.055);
            border-radius: 12px;
            background: rgba(255,255,255,.025);
        }

        .profile-visitor-avatar,
        .history-avatar {
            width: 43px;
            height: 43px;
            flex-shrink: 0;
            border-radius: 50%;
            object-fit: cover;
            border: 2px solid rgba(167,139,250,.3);
        }

        .profile-visitor-info,
        .history-info {
            flex: 1;
            min-width: 0;
        }

        .profile-visitor-name,
        .history-opponent {
            display: block;
            width: fit-content;
            max-width: 100%;
            overflow-wrap: anywhere;
            color: #f4f2ff;
            font-size: 13px;
            font-weight: 750;
            text-decoration: none;
        }

        .profile-visitor-name:hover,
        .history-opponent:hover {
            color: #b9a5ff;
        }

        .profile-visitor-role {
            display: block;
            margin-top: 4px;
            font-size: 11px;
            font-weight: 750;
        }

        .profile-visitor-date,
        .history-date {
            flex-shrink: 0;
            color: #85879d;
            font-size: 11px;
            text-align: right;
        }

        .profile-visitors-empty,
        .history-empty {
            padding: 30px 12px;
            color: #85879d;
            font-size: 13px;
            text-align: center;
        }

        .history-game {
            color: #b9a5ff;
            font-size: 11px;
            font-weight: 800;
            margin-bottom: 4px;
        }

        .history-result {
            display: inline-block;
            margin-top: 5px;
            padding: 4px 9px;
            border-radius: 7px;
            font-size: 11px;
            font-weight: 800;
        }

        .history-win {
            color: #72e2a2;
            background: rgba(60,210,130,.10);
        }

        .history-loss {
            color: #ff929e;
            background: rgba(255,90,110,.10);
        }

        .history-draw {
            color: #e9c77d;
            background: rgba(230,190,90,.10);
        }

        .balance-value {
            font-variant-numeric: tabular-nums;
        }

        .visitor-role-founder { color: #f5d48e; }
        .visitor-role-admin { color: #ff9eae; }
        .visitor-role-moderator { color: #8de6dc; }
        .visitor-role-vip { color: #d4b5ff; }
        .visitor-role-member { color: #ff91c8; }

        /* Başarım vitrini */

        .achievement-summary {
            display:flex;
            align-items:center;
            justify-content:space-between;
            flex-wrap:wrap;
            gap:12px;
            margin-bottom:17px;
        }

        .achievement-count {
            color:#b9a5ff;
            font-size:13px;
            font-weight:800;
        }

        .achievement-progress {
            width:100%;
            height:7px;
            overflow:hidden;
            border-radius:20px;
            background:rgba(255,255,255,.07);
            margin-top:9px;
        }

        .achievement-progress-fill {
            height:100%;
            border-radius:20px;
            background:linear-gradient(90deg,#7654eb,#bd9aff);
            transition:width .4s ease;
        }

        .achievement-grid {
            display:grid;
            grid-template-columns:repeat(3,minmax(0,1fr));
            gap:11px;
        }

        .achievement-card {
            position:relative;
            display:flex;
            flex-direction:column;
            align-items:center;
            justify-content:center;
            min-width:0;
            min-height:165px;
            padding:15px 10px;
            text-align:center;
            border-radius:14px;
            border:1px solid rgba(255,255,255,.08);
            background:linear-gradient(145deg,#1b1d2b,#12141e);
            transition:transform .2s,border-color .2s,background .2s;
        }

        .achievement-card.unlocked {
            border-color:rgba(166,135,255,.36);
            background:linear-gradient(145deg,rgba(104,76,184,.20),#171522);
            box-shadow:inset 0 0 22px rgba(151,112,255,.055);
        }

        .achievement-card.unlocked:hover {
            transform:translateY(-3px);
            border-color:rgba(185,156,255,.7);
        }

        .achievement-card.locked {
            filter:grayscale(1);
            opacity:.55;
            background:#15161d;
        }

        .achievement-icon {
            display:flex;
            align-items:center;
            justify-content:center;
            width:52px;
            height:52px;
            margin-bottom:9px;
            border-radius:15px;
            background:rgba(255,255,255,.06);
            font-size:27px;
        }

        .achievement-card.unlocked .achievement-icon {
            background:rgba(167,139,250,.13);
        }

        .achievement-title {
            color:#f4f2ff;
            font-size:12px;
            font-weight:850;
            line-height:1.4;
            overflow-wrap:anywhere;
        }

        .achievement-description {
            color:#9293a8;
            font-size:10px;
            line-height:1.5;
            margin-top:5px;
        }

        .achievement-status {
            margin-top:9px;
            font-size:10px;
            font-weight:800;
        }

        .achievement-card.unlocked .achievement-status {
            color:#8be5ae;
        }

        .achievement-card.locked .achievement-status {
            color:#c0c0c0;
        }

        /* Her başarımın kendi ilerleme çubuğu */

        .achievement-individual-progress {
            width:100%;
            margin-top:12px;
            text-align:left;
        }

        .achievement-progress-label {
            display:flex;
            align-items:center;
            justify-content:space-between;
            gap:5px;
            margin-bottom:6px;
            color:#aaa8bc;
            font-size:10px;
            font-weight:800;
            font-variant-numeric:tabular-nums;
        }

        .achievement-progress-label strong {
            color:#c5b1ff;
            font-size:10px;
        }

        .achievement-card.unlocked .achievement-progress-label strong {
            color:#8be5ae;
        }

        .achievement-card .achievement-progress {
            height:6px;
            margin-top:0;
            background:rgba(255,255,255,.09);
        }

        .achievement-card .achievement-progress-fill {
            background:linear-gradient(90deg,#7654eb,#bd9aff);
        }

        .achievement-card.unlocked .achievement-progress-fill {
            background:linear-gradient(90deg,#48b982,#8be5ae);
        }

        .achievement-empty {
            padding:30px 12px;
            color:#85879d;
            font-size:13px;
            text-align:center;
        }

        /* Başarım bildirimi */

        .achievement-toast {
            position:fixed;
            z-index:99999;
            top:20px;
            left:50%;
            width:min(440px,calc(100% - 28px));
            padding:17px;
            border:1px solid rgba(178,145,255,.45);
            border-radius:16px;
            background:linear-gradient(145deg,#25203b,#131522);
            box-shadow:0 15px 55px rgba(0,0,0,.48),0 0 30px rgba(145,105,255,.13);
            transform:translate(-50%,-150%);
            opacity:0;
            transition:transform .45s cubic-bezier(.2,.8,.2,1),opacity .35s;
        }

        .achievement-toast.show {
            transform:translate(-50%,0);
            opacity:1;
        }

        .achievement-toast-header {
            display:flex;
            align-items:center;
            gap:9px;
            color:#d5c3ff;
            font-size:11px;
            font-weight:900;
            letter-spacing:1px;
        }

        .achievement-toast-close {
            margin-left:auto;
            width:28px;
            height:28px;
            border:0;
            border-radius:8px;
            color:#bcb5d1;
            background:rgba(255,255,255,.07);
            cursor:pointer;
            font-size:19px;
        }

        .achievement-toast-content {
            display:flex;
            align-items:center;
            gap:14px;
            margin-top:13px;
        }

        .achievement-toast-icon {
            display:flex;
            align-items:center;
            justify-content:center;
            width:53px;
            height:53px;
            flex-shrink:0;
            border-radius:15px;
            background:rgba(167,139,250,.15);
            font-size:29px;
        }

        .achievement-toast-title {
            color:#fff;
            font-size:16px;
            font-weight:900;
        }

        .achievement-toast-description {
            color:#aaa6bb;
            font-size:12px;
            margin-top:5px;
            line-height:1.5;
        }

        @media(max-width:650px) {
            .achievement-grid {
                grid-template-columns:repeat(2,minmax(0,1fr));
            }
        }

        @media(max-width:480px) {
            .profile-visitor,
            .profile-history-item {
                gap:9px;
                padding:9px;
            }

            .profile-visitor-avatar,
            .history-avatar {
                width:37px;
                height:37px;
            }

            .profile-visitor-date,
            .history-date {
                font-size:10px;
            }

            .achievement-card {
                min-height:155px;
                padding:12px 7px;
            }

            .achievement-icon {
                width:46px;
                height:46px;
                font-size:24px;
            }
        }
    `;

    document.head.appendChild(style);
}

function getRoleInfo(role) {
    const normalized = String(role || "member").trim().toLocaleUpperCase("tr-TR");

    if (normalized.includes("FOUNDER") || normalized.includes("KURUCU")) {
        return {
            label: "✦ KURUCU",
            color: "#f5d48e",
            background: "rgba(225,179,91,.12)",
            border: "rgba(225,179,91,.38)",
            visitorClass: "visitor-role-founder"
        };
    }

    if (normalized.includes("ADMIN")) {
        return {
            label: "✦ ADMIN",
            color: "#ff9eae",
            background: "rgba(237,93,119,.12)",
            border: "rgba(237,93,119,.38)",
            visitorClass: "visitor-role-admin"
        };
    }

    if (normalized.includes("MOD")) {
        return {
            label: "✦ MODERATÖR",
            color: "#8de6dc",
            background: "rgba(75,216,208,.12)",
            border: "rgba(75,216,208,.38)",
            visitorClass: "visitor-role-moderator"
        };
    }

    if (normalized.includes("VIP")) {
        return {
            label: "✦ VIP",
            color: "#d4b5ff",
            background: "rgba(180,120,255,.12)",
            border: "rgba(180,120,255,.38)",
            visitorClass: "visitor-role-vip"
        };
    }

    return {
        label: "✦ ÜYE",
        color: "#ff91c8",
        background: "rgba(255,105,180,.12)",
        border: "rgba(255,105,180,.35)",
        visitorClass: "visitor-role-member"
    };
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

function formatDate(date) {
    if (!date) return "Bilinmiyor";

    return new Date(date).toLocaleDateString("tr-TR", {
        day: "numeric",
        month: "long",
        year: "numeric",
        timeZone: "Europe/Istanbul"
    });
}

function formatVisitDate(date) {
    if (!date) return "Bilinmiyor";

    return new Date(date).toLocaleString("tr-TR", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "Europe/Istanbul"
    });
}

function formatBalance(balance) {
    return Number(balance || 0).toLocaleString("tr-TR") + " AC";
}

function getGameIcon(gameName) {
    const name = String(gameName || "").toLocaleLowerCase("tr-TR");

    if (name.includes("blackjack")) return "🃏";
    if (name.includes("xox")) return "⭕";
    if (name.includes("pool") || name.includes("bilardo")) return "🎱";

    return "🎮";
}

function showError(message) {
    profileContent.innerHTML = `
        <div class="profile-error">${escapeHTML(message)}</div>
    `;
}

async function loadProfile() {
    const { data: sessionData, error: sessionError } =
        await supabase.auth.getSession();

    if (sessionError) console.error(sessionError);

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

    addProfileStyles();
    renderProfile(profile, userRole);

    if (currentUser && currentUser.id !== currentProfileId) {
        const { error: visitError } = await supabase.rpc(
            "record_profile_visit",
            { p_profile_id: currentProfileId }
        );

        if (visitError) console.error("Profil ziyaret kaydı hatası:", visitError);
    }

    await Promise.all([
        loadProfileVisitors(),
        loadProfileBalance(),
        loadProfileGameHistory(),
        loadProfileAchievements()
    ]);
}

function renderProfile(profile, userRole) {
    const username = profile.username || "Kullanıcı";
    const isOwnProfile = currentUser?.id === profile.user_id;
    const avatarUrl = profile.avatar_url || DEFAULT_AVATAR;
    const roleInfo = getRoleInfo(userRole);

    profileContent.innerHTML = `
        <section class="profile-hero">
            <div class="avatar-wrap">
                <img class="avatar"
                     src="${escapeHTML(avatarUrl)}"
                     alt="${escapeHTML(username)} profil fotoğrafı">
                <span class="avatar-status"></span>
            </div>

            <div class="profile-main-info">
                <div class="profile-name-line">
                    <h1 class="profile-name">${escapeHTML(username)}</h1>
                    <span class="role-badge"
                        style="color:${roleInfo.color};background:${roleInfo.background};border-color:${roleInfo.border}">
                        ${roleInfo.label}
                    </span>
                </div>

                <p class="profile-joined">
                    Armoo üyesi · ${formatDate(profile.created_at)}
                </p>

                ${isOwnProfile ? `
                    <div class="avatar-upload">
                        <label for="avatarInput">✦ Avatarını değiştir</label>
                        <input type="file" id="avatarInput"
                            accept="image/png,image/jpeg,image/webp,image/gif">
                        <p id="avatarMessage"></p>
                    </div>
                ` : ""}
            </div>
        </section>

        <h2 class="profile-section-title">Oyun İstatistikleri</h2>

        <section class="stats-grid">
            <div class="stat-card">
                <div class="stat-icon">🎮</div>
                <strong class="stat-value" id="gamesPlayed">0</strong>
                <span class="stat-label">Oynanan oyun</span>
            </div>

            <div class="stat-card">
                <div class="stat-icon">🏆</div>
                <strong class="stat-value" id="gamesWon">0</strong>
                <span class="stat-label">Galibiyet</span>
            </div>

            <div class="stat-card">
                <div class="stat-icon">⭐</div>
                <strong class="stat-value" id="achievementsWon">0</strong>
                <span class="stat-label">Kazanılan başarı</span>
            </div>
        </section>

        <h2 class="profile-section-title">Sanal Bakiye</h2>

        <section class="balance-card">
            <div>
                <div class="balance-label">ARMOO CREDITS</div>
                <div class="balance-value" id="profileBalance">Yükleniyor...</div>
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
                <div id="profileAchievements">
                    <div class="achievement-empty">Başarımlar yükleniyor...</div>
                </div>
            </div>

            <div class="content-card">
                <h3>🎮 Oyun Geçmişi</h3>
                <div id="profileGameHistory" class="profile-history-list">
                    <div class="history-empty">Oyun geçmişi yükleniyor...</div>
                </div>
            </div>
        </section>

        <h2 class="profile-section-title">👁️ Profil Ziyaretçileri</h2>

        <section class="profile-visitors-card">
            <div id="profileVisitorsList" class="profile-visitors-list">
                <div class="profile-visitors-empty">Ziyaretçiler yükleniyor...</div>
            </div>
        </section>
    `;

    const avatarInput = document.getElementById("avatarInput");

    if (avatarInput) {
        avatarInput.addEventListener("change", uploadAvatar);
    }
}

async function loadProfileBalance() {
    const balanceElement = document.getElementById("profileBalance");
    if (!balanceElement) return;

    const { data, error } = await supabase.rpc(
        "get_profile_balance",
        { p_user_id: currentProfileId }
    );

    if (error) {
        console.error("Bakiye yükleme hatası:", error);
        balanceElement.textContent = "Yüklenemedi";
        return;
    }

    balanceElement.textContent = formatBalance(data);
}

async function loadProfileGameHistory() {
    const list = document.getElementById("profileGameHistory");
    if (!list) return;

    const { data, error } = await supabase.rpc(
        "get_profile_game_history",
        { p_user_id: currentProfileId }
    );

    if (error) {
        console.error("Oyun geçmişi yükleme hatası:", error);
        list.innerHTML = `
            <div class="history-empty">
                Oyun geçmişi şu anda yüklenemiyor.
            </div>
        `;
        return;
    }

    if (!data || data.length === 0) {
        list.innerHTML = `
            <div class="history-empty">
                <div style="font-size:27px;margin-bottom:9px;">🕹️</div>
                Henüz tamamlanmış bir oyun kaydı bulunmuyor.
            </div>
        `;
        updateGameStats([]);
        return;
    }

    updateGameStats(data);

    list.innerHTML = data.map(match => {
        const resultClass =
            match.result === "Kazandı" ? "history-win" :
            match.result === "Kaybetti" ? "history-loss" :
            "history-draw";

        const opponent = match.opponent_name || "Bilinmeyen Oyuncu";
        const gameName = match.game_name || "Oyun";
        const gameIcon = getGameIcon(gameName);

        return `
            <div class="profile-history-item">
                <div class="history-avatar"
                    style="display:flex;align-items:center;justify-content:center;font-size:21px;">
                    ${gameIcon}
                </div>

                <div class="history-info">
                    <div class="history-game">${escapeHTML(gameName)}</div>
                    <div class="history-opponent">
                        Rakip: ${escapeHTML(opponent)}
                    </div>
                    <span class="history-result ${resultClass}">
                        ${escapeHTML(match.result)}
                    </span>
                </div>

                <time class="history-date">
                    ${formatVisitDate(match.finished_at)}
                </time>
            </div>
        `;
    }).join("");
}

function updateGameStats(matches) {
    const played = document.getElementById("gamesPlayed");
    const won = document.getElementById("gamesWon");

    if (played) played.textContent = matches.length;
    if (won) {
        won.textContent =
            matches.filter(match => match.result === "Kazandı").length;
    }
}

async function loadProfileAchievements() {
    const container = document.getElementById("profileAchievements");
    if (!container) return;

    const isOwnProfile = currentUser?.id === currentProfileId;

    const { data, error } = await supabase.rpc(
        "get_profile_achievements",
        { p_user_id: currentProfileId }
    );

    if (error) {
        console.error("Başarım yükleme hatası:", error);
        container.innerHTML = `
            <div class="achievement-empty">
                Başarımlar yüklenemedi. Sayfayı yenileyebilirsin.
            </div>
        `;
        return;
    }

    if (!data || data.length === 0) {
        container.innerHTML = `
            <div class="achievement-empty">
                Henüz başarım bulunmuyor.
            </div>
        `;
        return;
    }

    const unlockedCount = data.filter(item => item.is_unlocked).length;
    const totalCount = data.length;
    const percentage = Math.round((unlockedCount / totalCount) * 100);

    const counter = document.getElementById("achievementsWon");
    if (counter) counter.textContent = unlockedCount;

    container.innerHTML = `
        <div class="achievement-summary">
            <div>
                <div class="achievement-count">
                    ${unlockedCount} / ${totalCount} başarım kazanıldı
                </div>
                <div class="achievement-progress">
                    <div class="achievement-progress-fill"
                        style="width:${percentage}%"></div>
                </div>
            </div>
        </div>

        <div class="achievement-grid">
            ${data.map(item => {
                const unlocked = Boolean(item.is_unlocked);
                const requirement = Math.max(1, Number(item.requirement) || 1);
                const progress = Math.max(
                    0,
                    Math.min(requirement, Number(item.current_progress) || 0)
                );
                const progressPercent = Math.round(
                    (progress / requirement) * 100
                );

                return `
                    <div class="achievement-card ${unlocked ? "unlocked" : "locked"}">
                        <div class="achievement-icon">
                            ${unlocked ? escapeHTML(item.icon) : "🔒"}
                        </div>

                        <div class="achievement-title">
                            ${escapeHTML(item.title)}
                        </div>

                        <div class="achievement-description">
                            ${escapeHTML(item.description)}
                        </div>

                        <div class="achievement-individual-progress">
                            <div class="achievement-progress-label">
                                <span>İLERLEME</span>
                                <strong>${progress} / ${requirement}</strong>
                            </div>

                            <div class="achievement-progress">
                                <div class="achievement-progress-fill"
                                    style="width:${progressPercent}%"></div>
                            </div>
                        </div>

                        <div class="achievement-status">
                            ${unlocked ? "✓ KAZANILDI" : "🔒 KİLİTLİ"}
                        </div>
                    </div>
                `;
            }).join("")}
        </div>
    `;

    if (isOwnProfile) {
        const newlyUnlocked = data.filter(item => item.is_new);

        newlyUnlocked.forEach((item, index) => {
            setTimeout(() => {
                showAchievementToast(item);
            }, index * 900);
        });
    }
}

function showAchievementToast(achievement) {
    const toast = document.createElement("div");
    toast.className = "achievement-toast";

    toast.innerHTML = `
        <div class="achievement-toast-header">
            🏆 YENİ BAŞARIM KAZANILDI!
            <button class="achievement-toast-close"
                type="button"
                aria-label="Bildirimi kapat">×</button>
        </div>

        <div class="achievement-toast-content">
            <div class="achievement-toast-icon">
                ${escapeHTML(achievement.icon)}
            </div>

            <div>
                <div class="achievement-toast-title">
                    ${escapeHTML(achievement.title)}
                </div>
                <div class="achievement-toast-description">
                    ${escapeHTML(achievement.description)}
                </div>
            </div>
        </div>
    `;

    document.body.appendChild(toast);

    const closeButton = toast.querySelector(".achievement-toast-close");

    let removed = false;

    function closeToast() {
        if (removed) return;
        removed = true;

        toast.classList.remove("show");

        setTimeout(() => toast.remove(), 400);
    }

    closeButton.addEventListener("click", closeToast);

    requestAnimationFrame(() => {
        requestAnimationFrame(() => {
            toast.classList.add("show");
        });
    });

    setTimeout(closeToast, 5000);
}

async function loadProfileVisitors() {
    const list = document.getElementById("profileVisitorsList");
    if (!list) return;

    const { data, error } = await supabase.rpc(
        "get_profile_visitors",
        { p_profile_id: currentProfileId }
    );

    if (error) {
        console.error("Profil ziyaretçileri yüklenemedi:", error);
        list.innerHTML = `
            <div class="profile-visitors-empty">
                Ziyaretçi listesi şu anda yüklenemiyor.
            </div>
        `;
        return;
    }

    if (!data || data.length === 0) {
        list.innerHTML = `
            <div class="profile-visitors-empty">
                <div style="font-size:27px;margin-bottom:9px;">👀</div>
                Henüz bu profili ziyaret eden kimse yok.
            </div>
        `;
        return;
    }

    list.innerHTML = data.map(visitor => {
        const visitorName = visitor.username || "Kullanıcı";
        const visitorAvatar = visitor.avatar_url || DEFAULT_AVATAR;
        const roleInfo = getRoleInfo(visitor.role);

        return `
            <div class="profile-visitor">
                <a href="profile.html?id=${encodeURIComponent(visitor.visitor_id)}">
                    <img class="profile-visitor-avatar"
                        src="${escapeHTML(visitorAvatar)}"
                        alt="${escapeHTML(visitorName)}">
                </a>

                <div class="profile-visitor-info">
                    <a class="profile-visitor-name"
                        href="profile.html?id=${encodeURIComponent(visitor.visitor_id)}">
                        ${escapeHTML(visitorName)}
                    </a>

                    <span class="profile-visitor-role ${roleInfo.visitorClass}">
                        ${roleInfo.label}
                    </span>
                </div>

                <time class="profile-visitor-date">
                    ${formatVisitDate(visitor.visited_at)}
                </time>
            </div>
        `;
    }).join("");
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
        message.textContent = "Sadece JPG, PNG, WEBP veya GIF yükleyebilirsin.";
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
        .update({ avatar_url: publicData.publicUrl })
        .eq("user_id", currentProfileId);

    if (updateError) {
        console.error(updateError);
        message.textContent = "Avatar profile kaydedilemedi: " + updateError.message;
        return;
    }

    message.textContent = "Avatar başarıyla güncellendi!";
    await loadProfile();
}

loadProfile();
