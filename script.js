const SCRIPT_URL = "https://script.google.com/macros/s/AKfycbz90fEtlElAjYmQDf1wLbqMPb5XAwj3nUOaDYDG8Lg9ynoknTztvy37EpdcsGbIjOpD/exec";

let currentUser = JSON.parse(localStorage.getItem("scanlixo_user")) || null;
let isLoginMode = true;
let isManualMode = localStorage.getItem("scanlixo_manual_mode") === "true";
let currentTab = "tab-in";
let inventoryData = [];
let html5QrCode = null;
let isCameraRunning = false;

// DOM elemek
const authScreen = document.getElementById("auth-screen");
const appScreen = document.getElementById("app-screen");
const authTitle = document.getElementById("auth-title");
const authForm = document.getElementById("auth-form");
const authEmail = document.getElementById("auth-email");
const authCompany = document.getElementById("auth-company");
const authPassword = document.getElementById("auth-password");
const authSubmitBtn = document.getElementById("auth-submit-btn");
const authMsg = document.getElementById("auth-msg");
const togglePrompt = document.getElementById("toggle-prompt");
const toggleAuthBtn = document.getElementById("toggle-auth-btn");

const companyDisplay = document.getElementById("company-display");
const modeIndicator = document.getElementById("mode-indicator");
const logoutBtn = document.getElementById("logout-btn");
const secretLogo = document.getElementById("secret-logo");
const secretMenu = document.getElementById("secret-menu");
const closeSecretBtn = document.getElementById("close-secret-btn");
const manualModeToggle = document.getElementById("manual-mode-toggle");

const lowStockAlert = document.getElementById("low-stock-alert");
const lowStockList = document.getElementById("low-stock-list");
const cameraWrapper = document.getElementById("camera-wrapper");
const toggleCamBtn = document.getElementById("toggle-cam-btn");
const actionMsg = document.getElementById("action-msg");

const sortSelect = document.getElementById("sort-select");
const searchInput = document.getElementById("search-input");
const inventoryListEl = document.getElementById("inventory-list");

// Indítás
function init() {
    if (currentUser) {
        showApp();
    } else {
        showAuth();
    }
}

function showAuth() {
    authScreen.classList.remove("hidden");
    appScreen.classList.add("hidden");
}

function showApp() {
    authScreen.classList.add("hidden");
    appScreen.classList.remove("hidden");
    companyDisplay.textContent = currentUser.company;
    manualModeToggle.checked = isManualMode;
    applyOperationMode();
    loadInventory();
}

// Bejelentkezés / Regisztráció váltása
toggleAuthBtn.addEventListener("click", () => {
    isLoginMode = !isLoginMode;
    authTitle.textContent = isLoginMode ? "Bejelentkezés" : "Regisztráció";
    authSubmitBtn.textContent = isLoginMode ? "Belépés" : "Fiók és Leltár létrehozása";
    togglePrompt.textContent = isLoginMode ? "Nincs még fiókod?" : "Már van fiókod?";
    toggleAuthBtn.textContent = isLoginMode ? "Regisztráció" : "Bejelentkezés";
    authMsg.classList.add("hidden");

    if (isLoginMode) {
        authCompany.classList.add("hidden");
        authCompany.required = false;
    } else {
        authCompany.classList.remove("hidden");
        authCompany.required = true;
    }
});

// Auth beküldése
authForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    authSubmitBtn.disabled = true;
    authSubmitBtn.textContent = "Folyamatban...";
    authMsg.classList.add("hidden");

    const params = new URLSearchParams({
        action: isLoginMode ? "login" : "register",
        email: authEmail.value.trim(),
        password: authPassword.value,
        company: authCompany.value.trim()
    });

    try {
        const res = await fetch(`${SCRIPT_URL}?${params.toString()}`);
        const result = await res.json();

        if (result.status === "ok") {
            if (isLoginMode) {
                currentUser = result.user;
                localStorage.setItem("scanlixo_user", JSON.stringify(currentUser));
                authForm.reset();
                showApp();
            } else {
                showStatus(authMsg, result.message, "ok");
                toggleAuthBtn.click();
            }
        } else {
            showStatus(authMsg, result.message, "error");
        }
    } catch (err) {
        showStatus(authMsg, "Hálózati hiba történt!", "error");
    } finally {
        authSubmitBtn.disabled = false;
        authSubmitBtn.textContent = isLoginMode ? "Belépés" : "Fiók és Leltár létrehozása";
    }
});

logoutBtn.addEventListener("click", () => {
    stopCamera();
    currentUser = null;
    localStorage.removeItem("scanlixo_user");
    showAuth();
});

// Rejtett menü nyitása (5 gyors kattintás a SCANLIXO logóra)
let logoClicks = 0;
let clickTimer = null;

secretLogo.addEventListener("click", () => {
    logoClicks++;
    clearTimeout(clickTimer);
    clickTimer = setTimeout(() => { logoClicks = 0; }, 1500);

    if (logoClicks >= 5) {
        logoClicks = 0;
        secretMenu.classList.remove("hidden");
    }
});

closeSecretBtn.addEventListener("click", () => {
    secretMenu.classList.add("hidden");
});

manualModeToggle.addEventListener("change", () => {
    isManualMode = manualModeToggle.checked;
    localStorage.setItem("scanlixo_manual_mode", isManualMode);
    applyOperationMode();
});

// Kamera mód vs. Kézi Sorszám mód váltása
function applyOperationMode() {
    const labelIn = document.getElementById("label-in-code");
    const inputIn = document.getElementById("input-in-code");
    const labelOut = document.getElementById("label-out-code");
    const inputOut = document.getElementById("input-out-code");

    if (isManualMode) {
        stopCamera();
        cameraWrapper.classList.add("hidden");
        modeIndicator.textContent = "🔢 Sorszám mód";
        labelIn.textContent = "Termék #Sorszáma (pl. 1, 2...):";
        inputIn.placeholder = "Írd be a termék sorszámát...";
        inputIn.type = "number";
        labelOut.textContent = "Termék #Sorszáma (pl. 1, 2...):";
        inputOut.placeholder = "Írd be a termék sorszámát...";
        inputOut.type = "number";
    } else {
        cameraWrapper.classList.remove("hidden");
        modeIndicator.textContent = "📷 Kamera mód";
        labelIn.textContent = "Beolvasott QR / Vonalkód:";
        inputIn.placeholder = "Olvasd be a kódot...";
        inputIn.type = "text";
        labelOut.textContent = "Beolvasott QR / Vonalkód:";
        inputOut.placeholder = "Olvasd be a kódot...";
        inputOut.type = "text";
    }
}
// Fülek közötti váltás (Bevitel / Kiadás / Új QR)
document.querySelectorAll(".tab-btn").forEach(btn => {
    btn.addEventListener("click", () => {
        document.querySelectorAll(".tab-btn").forEach(b => b.classList.remove("active"));
        btn.classList.add("active");

        currentTab = btn.getAttribute("data-tab");
        document.querySelectorAll(".tab-content").forEach(tab => tab.classList.add("hidden"));
        document.getElementById(currentTab).classList.remove("hidden");
        actionMsg.classList.add("hidden");
    });
});

// Kamera indítása / leállítása (Minden QR és vonalkód támogatása)
toggleCamBtn.addEventListener("click", () => {
    if (isCameraRunning) {
        stopCamera();
    } else {
        startCamera();
    }
});

function startCamera() {
    if (typeof Html5Qrcode === "undefined") {
        alert("A kamera-szkenner könyvtár nem töltődött be! Ellenőrizd az index.html script linkjét.");
        return;
    }
    html5QrCode = new Html5Qrcode("reader");
    html5QrCode.start(
        { facingMode: "environment" },
        { fps: 10, qrbox: { width: 220, height: 220 } },
        (decodedText) => {
            // Sikeres beolvasás! Beírjuk az éppen aktív fül kódmezőjébe
            if (currentTab === "tab-in") {
                document.getElementById("input-in-code").value = decodedText;
            } else if (currentTab === "tab-out") {
                document.getElementById("input-out-code").value = decodedText;
            } else if (currentTab === "tab-register") {
                document.getElementById("input-reg-code").value = decodedText;
            }
            if (navigator.vibrate) navigator.vibrate(150);
            showStatus(actionMsg, "Beolvasva: " + decodedText, "ok");
        },
        (errorMessage) => { /* Folyamatos keresés közbeni üres képkockák figyelmen kívül hagyása */ }
    ).then(() => {
        isCameraRunning = true;
        toggleCamBtn.textContent = "⏹️ Kamera leállítása";
    }).catch(err => {
        alert("Nem sikerült elindítani a kamerát (engedélyezd a kamera hozzáférést a böngészőben!): " + err);
    });
}

function stopCamera() {
    if (html5QrCode && isCameraRunning) {
        html5QrCode.stop().then(() => {
            html5QrCode.clear();
            isCameraRunning = false;
            toggleCamBtn.textContent = "📷 Kamera indítása";
        }).catch(() => {});
    }
}

// Leltár betöltése és piros keretes riasztás frissítése
async function loadInventory() {
    inventoryListEl.innerHTML = '<p class="muted-text">Leltár betöltése...</p>';
    try {
        const res = await fetch(`${SCRIPT_URL}?action=get_inventory&sheet=${encodeURIComponent(currentUser.sheetName)}`);
        const data = await res.json();

        if (data.status === "ok") {
            inventoryData = data.lista || [];
            checkLowStock();
            renderInventory();
        } else {
            inventoryListEl.innerHTML = `<p class="muted-text" style="color:#ef4444;">${data.message}</p>`;
        }
    } catch (err) {
        inventoryListEl.innerHTML = '<p class="muted-text" style="color:#ef4444;">Hiba a leltár betöltésekor.</p>';
    }
}

// Piros keretes biztonsági értesítés (< 10 db)
function checkLowStock() {
    const lowItems = inventoryData.filter(item => item.darab < 10);
    if (lowItems.length > 0) {
        lowStockAlert.classList.remove("hidden");
        lowStockList.innerHTML = "";
        lowItems.forEach(item => {
            const li = document.createElement("li");
            li.innerHTML = `
                <span><strong>#${item.sorszam} ${item.termek_nev}</strong></span>
                <span>Már csak <strong>${item.darab} db</strong> maradt! (Kevés)</span>
            `;
            lowStockList.appendChild(li);
        });
    } else {
        lowStockAlert.classList.add("hidden");
    }
}

// Leltár lista rendezése és szűrése
function renderInventory() {
    const sortBy = sortSelect.value;
    const query = searchInput.value.trim().toLowerCase();

    let filtered = inventoryData.filter(item =>
        item.termek_nev.toLowerCase().includes(query) ||
        String(item.sorszam).includes(query) ||
        item.qr_kod.toLowerCase().includes(query)
    );

    if (sortBy === "sorszam") {
        filtered.sort((a, b) => a.sorszam - b.sorszam);
    } else if (sortBy === "abc") {
        filtered.sort((a, b) => a.termek_nev.localeCompare(b.termek_nev, "hu"));
    } else if (sortBy === "qty_asc") {
        filtered.sort((a, b) => a.darab - b.darab);
    }

    inventoryListEl.innerHTML = "";
    if (filtered.length === 0) {
        inventoryListEl.innerHTML = '<p class="muted-text">Nincs megjeleníthető termék a leltárban.</p>';
        return;
    }

    filtered.forEach(item => {
        const isLow = item.darab < 10;
        const row = document.createElement("div");
        row.className = `inv-row ${isLow ? "low" : ""}`;
        row.innerHTML = `
            <div class="inv-left">
                <span class="inv-num">#${item.sorszam}</span>
                <div>
                    <div class="inv-name">${item.termek_nev}</div>
                    <div class="inv-qr">QR: ${item.qr_kod}</div>
                </div>
            </div>
            <div class="inv-qty">${item.darab} db</div>
        `;
        inventoryListEl.appendChild(row);
    });
}

sortSelect.addEventListener("change", renderInventory);
searchInput.addEventListener("input", renderInventory);

// 1. BEVITEL (+db) beküldése
document.getElementById("form-in").addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = document.getElementById("btn-in");
    const identifier = document.getElementById("input-in-code").value.trim();
    const amount = document.getElementById("input-in-qty").value;

    btn.disabled = true;
    btn.textContent = "Rögzítés...";

    await handleStockUpdate("in", identifier, amount, () => {
        document.getElementById("input-in-code").value = "";
        document.getElementById("input-in-qty").value = 1;
    });

    btn.disabled = false;
    btn.textContent = "Bevitel rögzítése";
});

// 2. KIADÁS (-db) beküldése
document.getElementById("form-out").addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = document.getElementById("btn-out");
    const identifier = document.getElementById("input-out-code").value.trim();
    const amount = document.getElementById("input-out-qty").value;

    btn.disabled = true;
    btn.textContent = "Kiadás rögzítése...";

    await handleStockUpdate("out", identifier, amount, () => {
        document.getElementById("input-out-code").value = "";
        document.getElementById("input-out-qty").value = 1;
    });

    btn.disabled = false;
    btn.textContent = "Kiadás rögzítése";
});

// Közös készletmódosító hívás
async function handleStockUpdate(mode, identifier, amount, onSuccess) {
    const params = new URLSearchParams({
        action: "update_stock",
        sheet: currentUser.sheetName,
        mode: mode,
        lookup_type: isManualMode ? "sorszam" : "qr",
        identifier: identifier,
        amount: amount
    });

    try {
        const res = await fetch(`${SCRIPT_URL}?${params.toString()}`);
        const result = await res.json();

        if (result.status === "ok") {
            showStatus(actionMsg, result.message, "ok");
            onSuccess();
            await loadInventory();
        } else if (result.status === "not_found") {
            showStatus(actionMsg, result.message, "error");
            // Ha új QR-kódot olvasott be, automatikusan átajánljuk az Új QR fülre
            if (!isManualMode && confirm("Ez a QR-kód még nincs a rendszerben! Átváltsunk az 'Új QR' fülre, hogy rögzítsd a nevét?")) {
                document.querySelector('[data-tab="tab-register"]').click();
                document.getElementById("input-reg-code").value = identifier;
            }
        } else {
            showStatus(actionMsg, result.message, "error");
        }
    } catch (err) {
        showStatus(actionMsg, "Hálózati hiba a készlet frissítésekor!", "error");
    }
}

// 3. ÚJ TERMÉK RÖGZÍTÉSE QR SZERINT
document.getElementById("form-reg").addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = document.getElementById("btn-reg");
    const qrKod = document.getElementById("input-reg-code").value.trim();
    const termekNev = document.getElementById("input-reg-name").value.trim();
    const darab = document.getElementById("input-reg-qty").value;

    btn.disabled = true;
    btn.textContent = "Mentés...";

    const params = new URLSearchParams({
        action: "register_product",
        sheet: currentUser.sheetName,
        qr_kod: qrKod,
        termek_nev: termekNev,
        darab: darab
    });

    try {
        const res = await fetch(`${SCRIPT_URL}?${params.toString()}`);
        const result = await res.json();

        if (result.status === "ok") {
            showStatus(actionMsg, result.message, "ok");
            document.getElementById("form-reg").reset();
            document.getElementById("input-reg-qty").value = 10;
            await loadInventory();
        } else {
            showStatus(actionMsg, result.message, "error");
        }
    } catch (err) {
        showStatus(actionMsg, "Hiba az új termék mentésekor!", "error");
    } finally {
        btn.disabled = false;
        btn.textContent = "Termék mentése a leltárba";
    }
});

function showStatus(el, text, type) {
    el.textContent = text;
    el.className = `status-msg ${type}`;
    el.classList.remove("hidden");
}


// PWA Service Worker és Telepítő Banner
if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
        navigator.serviceWorker.register("sw.js").catch(() => {});
    });
}

let deferredPrompt;
const pwaBanner = document.getElementById("pwa-banner");
const pwaInstallBtn = document.getElementById("pwa-install-btn");
const pwaCloseBtn = document.getElementById("pwa-close-btn");

if (pwaBanner && !window.matchMedia("(display-mode: standalone)").matches) {
    pwaBanner.classList.remove("hidden");
}

window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredPrompt = e;
    if (pwaBanner) pwaBanner.classList.remove("hidden");
});

if (pwaInstallBtn) {
    pwaInstallBtn.addEventListener("click", async () => {
        if (deferredPrompt) {
            deferredPrompt.prompt();
            const { outcome } = await deferredPrompt.userChoice;
            if (outcome === "accepted" && pwaBanner) pwaBanner.classList.add("hidden");
            deferredPrompt = null;
        } else {
            alert("A telepítéshez kattints a böngésző menüjében a Hozzáadás a kezdőképernyőhöz opcióra!");
        }
    });
}

if (pwaCloseBtn) {
    pwaCloseBtn.addEventListener("click", () => pwaBanner.classList.add("hidden"));
}

window.addEventListener("appinstalled", () => {
    if (pwaBanner) pwaBanner.classList.add("hidden");
});

init();
