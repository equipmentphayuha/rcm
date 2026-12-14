// =========================================================================
// Firebase: Firestore + Authentication (Email/Password)
// - ผู้เรียนใช้บัญชี {เลขบัตรประชาชน}@pyhrmc.com และรหัสผ่าน = เบอร์โทรศัพท์
// - แอดมินใช้บัญชี admin@pyhrmc.com (ล็อกอินผ่าน Firebase App แยก ไม่กระทบผู้เรียน)
// - สิทธิ์การอ่าน/เขียนจริงถูกบังคับด้วย firestore.rules
// =========================================================================
const AUTH_EMAIL_DOMAIN = "pyhrmc.com";
const ADMIN_EMAIL = `admin@${AUTH_EMAIL_DOMAIN}`;

let dbFirestore = null;
let authFirebase = null;
let isFirebaseConnected = false;
let adminApp = null;
let adminDb = null;

function cidToEmail(cid) {
    return `${cid}@${AUTH_EMAIL_DOMAIN}`;
}

function initFirebase() {
    try {
        const cfg = window.FIREBASE_CONFIG;
        if (cfg && cfg.apiKey && cfg.apiKey !== "YOUR_API_KEY" && cfg.projectId && cfg.projectId !== "YOUR_PROJECT_ID" && typeof firebase !== "undefined") {
            if (!firebase.apps.length) {
                firebase.initializeApp(cfg);
            }
            dbFirestore = firebase.firestore();
            authFirebase = firebase.auth();
            isFirebaseConnected = true;
        }
    } catch (e) {
        console.warn("Firebase init skipped:", e);
        isFirebaseConnected = false;
    }
}
initFirebase();

// ตรวจสถานะการล็อกอินเมื่อโหลดหน้า: ถ้า session หมดอายุหรือไม่ตรงกับผู้เรียนในเครื่อง ให้เข้าสู่ระบบใหม่
if (authFirebase) {
    authFirebase.onAuthStateChanged(user => {
        if (typeof state === "undefined" || !state.learnerCid) return;
        if (!user || user.email !== cidToEmail(state.learnerCid)) {
            if (user) authFirebase.signOut();
            clearLearnerSession();
            openAuthGate();
            showToast("กรุณาเข้าสู่ระบบอีกครั้งเพื่อยืนยันตัวตน", "info");
        }
    });
}

function updateFirebaseStatusBadge() {
    const el = document.getElementById("firebase-status-badge");
    if (!el) return;
    if (isFirebaseConnected) {
        el.className = "text-[11px] px-2.5 py-1 rounded-full font-semibold bg-emerald-500/20 text-emerald-200 border border-emerald-400/30";
        el.textContent = "🟢 เชื่อมต่อ Firebase กลางแล้ว";
    } else {
        el.className = "text-[11px] px-2.5 py-1 rounded-full font-semibold bg-amber-500/20 text-amber-200 border border-amber-400/30";
        el.textContent = "🟡 โหมด LocalStorage (ยังไม่ตั้งค่า Firebase)";
    }
}

async function syncCertificatesFromFirebase() {
    if (!isFirebaseConnected || !dbFirestore) return;
    try {
        const isAdmin = typeof isRegistryAdmin !== "undefined" && isRegistryAdmin && adminDb;
        let queryRef;
        if (isAdmin) {
            queryRef = adminDb.collection("certificates").orderBy("isoDate", "desc");
        } else if (state && state.learnerCid && authFirebase && authFirebase.currentUser) {
            queryRef = dbFirestore.collection("certificates").where("nationalId", "==", state.learnerCid);
        } else {
            return;
        }
        const snapshot = await queryRef.get();
        const remoteRecords = [];
        snapshot.forEach(doc => remoteRecords.push(doc.data()));
        if (remoteRecords.length > 0) {
            const local = getCertDatabase();
            const map = new Map();
            local.forEach(r => map.set(r.certId, r));
            remoteRecords.forEach(r => map.set(r.certId, r));
            const merged = Array.from(map.values()).sort((a, b) => (b.isoDate || "").localeCompare(a.isoDate || ""));
            saveCertDatabase(merged);
            renderRegistryTable();
        }
    } catch (e) {
        console.warn("Firebase sync error:", e);
    }
}

// ---------------- Admin (Firebase App แยก) ----------------
async function adminSignIn(password) {
    if (!isFirebaseConnected) throw new Error("Firebase not connected");
    if (!adminApp) {
        adminApp = firebase.initializeApp(window.FIREBASE_CONFIG, "admin");
        adminDb = adminApp.firestore();
        await adminApp.auth().setPersistence(firebase.auth.Auth.Persistence.NONE);
    }
    await adminApp.auth().signInWithEmailAndPassword(ADMIN_EMAIL, password);
}

async function adminSignOut() {
    if (adminApp) {
        try { await adminApp.auth().signOut(); } catch (e) {}
    }
}

// ---------------- UI helpers ----------------
function switchAuthTab(tab) {
    const isReg = tab === "register";
    document.getElementById("auth-register-form").classList.toggle("hidden", !isReg);
    document.getElementById("auth-login-form").classList.toggle("hidden", isReg);
    document.getElementById("tab-register-btn").className = isReg
        ? "py-3 text-blue-950 border-b-2 border-blue-900 bg-white"
        : "py-3 text-slate-500 hover:text-slate-700";
    document.getElementById("tab-login-btn").className = !isReg
        ? "py-3 text-blue-950 border-b-2 border-blue-900 bg-white"
        : "py-3 text-slate-500 hover:text-slate-700";
}

function openAuthGate() {
    const main = document.querySelector("main");
    if (main) main.classList.add("hidden");
    const modal = document.getElementById("auth-gate-modal");
    modal.classList.remove("hidden");
    modal.classList.add("flex");
}

function closeAuthGate() {
    const main = document.querySelector("main");
    if (main) main.classList.remove("hidden");
    const modal = document.getElementById("auth-gate-modal");
    modal.classList.add("hidden");
    modal.classList.remove("flex");
}

function updateLearnerIdBadge() {
    const badge = document.getElementById("learner-id-badge");
    if (!badge) return;
    if (state.learnerCid) {
        badge.textContent = `เลขบัตร: ${state.learnerCid.slice(0, 4)}xxxxx${state.learnerCid.slice(-4)}`;
        badge.classList.remove("hidden");
    } else {
        badge.classList.add("hidden");
    }
}

async function hashSensitive(text) {
    const input = `PYH-RMC-SALT-2569|${String(text).trim()}`;
    if (typeof crypto !== "undefined" && crypto.subtle) {
        const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
        return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, "0")).join("");
    }
    let h = 0;
    for (let i = 0; i < input.length; i++) {
        h = ((h << 5) - h) + input.charCodeAt(i);
        h |= 0;
    }
    return "H-" + Math.abs(h).toString(16).padStart(8, "0");
}

function applyLearnerData(cid, data) {
    state.learnerName = data.name || "";
    state.learnerDept = data.dept || "";
    state.learnerCid = cid;
    state.passedModules = Array.isArray(data.passedModules) ? data.passedModules : [];
    state.activeModuleId = data.activeModuleId || 1;
    state.examScore = data.examScore ?? null;
    state.latestCertRecord = data.latestCertRecord || null;
    state.viewMode = "lesson";
    document.getElementById("learner-name").value = state.learnerName;
    document.getElementById("learner-dept").value = state.learnerDept;
    saveState();
    updateLearnerIdBadge();
    closeAuthGate();
    renderAll();
}

function clearLearnerSession() {
    localStorage.removeItem("rmc_plus_staff_elearning_v6");
    state.learnerName = "";
    state.learnerDept = "";
    state.learnerCid = "";
    state.learnerPhone = "";
    state.passedModules = [];
    state.activeModuleId = 1;
    state.viewMode = "lesson";
    state.examScore = null;
    state.latestCertRecord = null;
    document.getElementById("learner-name").value = "";
    document.getElementById("learner-dept").value = "";
    updateLearnerIdBadge();
    renderAll();
}

function isBadCredential(err) {
    const code = err && err.code;
    return code === "auth/invalid-credential" || code === "auth/wrong-password" ||
        code === "auth/user-not-found" || code === "auth/invalid-login-credentials";
}

function authErrorMessage(err) {
    const code = err && err.code;
    if (code === "auth/too-many-requests") return "ลองผิดหลายครั้งเกินไป กรุณารอสักครู่แล้วลองใหม่";
    if (code === "auth/network-request-failed") return "ไม่สามารถเชื่อมต่ออินเทอร์เน็ตได้ กรุณาลองใหม่";
    if (code === "auth/operation-not-allowed") return "ยังไม่ได้เปิดใช้งาน Email/Password ใน Firebase Authentication";
    return "เกิดข้อผิดพลาดในการเชื่อมต่อ Firebase กรุณาลองใหม่";
}

// ---------------- Register / Login ----------------
async function handleRegister(e) {
    e.preventDefault();
    const name = document.getElementById("reg-name").value.trim();
    const dept = document.getElementById("reg-dept").value.trim();
    const cid = document.getElementById("reg-cid").value.trim();
    const phone = document.getElementById("reg-phone").value.trim();

    if (!/^\d{13}$/.test(cid)) {
        showToast("กรุณากรอกเลขบัตรประชาชนเป็นตัวเลข 13 หลัก", "warning");
        return;
    }
    if (!/^\d{9,10}$/.test(phone)) {
        showToast("กรุณากรอกเบอร์โทรศัพท์เป็นตัวเลข 9-10 หลัก", "warning");
        return;
    }
    if (!isFirebaseConnected || !authFirebase) {
        showToast("ไม่สามารถเชื่อมต่อ Firebase ได้ในขณะนี้", "error");
        return;
    }

    const btn = document.getElementById("reg-submit-btn");
    btn.disabled = true;
    btn.textContent = "กำลังตรวจสอบข้อมูล...";

    try {
        const email = cidToEmail(cid);
        try {
            await authFirebase.createUserWithEmailAndPassword(email, phone);
        } catch (err) {
            if (err.code !== "auth/email-already-in-use") throw err;
            // มีบัญชีอยู่แล้ว: ลองเข้าสู่ระบบด้วยเบอร์ที่กรอก (กรณีผู้เรียนกดลงทะเบียนซ้ำด้วยข้อมูลเดิม)
            try {
                await authFirebase.signInWithEmailAndPassword(email, phone);
            } catch (signInErr) {
                if (!isBadCredential(signInErr)) throw signInErr;
                showToast("เลขบัตรประชาชนนี้ลงทะเบียนแล้ว กรุณาเข้าสู่ระบบด้วยเลขบัตรและเบอร์โทร", "info");
                switchAuthTab("login");
                document.getElementById("login-cid").value = cid;
                document.getElementById("login-phone").focus();
                return;
            }
        }

        const ref = dbFirestore.collection("learners").doc(cid);
        const snap = await ref.get();
        if (snap.exists) {
            applyLearnerData(cid, snap.data());
            showToast(`พบข้อมูลเดิมของคุณ ${state.learnerName} โหลดความคืบหน้าเรียบร้อยแล้ว`, "success");
            return;
        }

        const newLearner = {
            name,
            dept,
            nationalId: cid,
            passedModules: [],
            activeModuleId: 1,
            examScore: null,
            latestCertRecord: null,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
        };
        await ref.set(newLearner);
        applyLearnerData(cid, newLearner);
        showToast("ลงทะเบียนสำเร็จ! ยินดีต้อนรับเข้าสู่บทเรียน", "success");
    } catch (err) {
        console.error(err);
        showToast(authErrorMessage(err), "error");
    } finally {
        btn.disabled = false;
        btn.textContent = "ตรวจสอบข้อมูลและเข้าสู่บทเรียน";
    }
}

async function handleLogin(e) {
    e.preventDefault();
    const cid = document.getElementById("login-cid").value.trim();
    const phone = document.getElementById("login-phone").value.trim();

    if (!/^\d{13}$/.test(cid)) {
        showToast("กรุณากรอกเลขบัตรประชาชน 13 หลัก", "warning");
        return;
    }
    if (!isFirebaseConnected || !authFirebase) {
        showToast("ไม่สามารถเชื่อมต่อ Firebase ได้ในขณะนี้", "error");
        return;
    }

    const btn = document.getElementById("login-submit-btn");
    btn.disabled = true;
    btn.textContent = "กำลังเข้าสู่ระบบ...";

    try {
        try {
            await authFirebase.signInWithEmailAndPassword(cidToEmail(cid), phone);
        } catch (err) {
            if (!isBadCredential(err)) throw err;
            showToast("เลขบัตรหรือเบอร์โทรไม่ถูกต้อง (หากลงทะเบียนก่อนอัปเดตระบบ กรุณากด \"ลงทะเบียนใหม่\" ด้วยข้อมูลเดิม ความคืบหน้าจะยังอยู่)", "error");
            return;
        }

        const snap = await dbFirestore.collection("learners").doc(cid).get();
        if (!snap.exists) {
            showToast("ยังไม่พบข้อมูลผู้เรียน กรุณากรอกชื่อและกลุ่มงานในหน้าลงทะเบียน", "warning");
            switchAuthTab("register");
            document.getElementById("reg-cid").value = cid;
            document.getElementById("reg-phone").value = phone;
            return;
        }
        applyLearnerData(cid, snap.data());
        showToast(`ยินดีต้อนรับกลับคุณ ${state.learnerName}`, "success");
    } catch (err) {
        console.error(err);
        showToast(authErrorMessage(err), "error");
    } finally {
        btn.disabled = false;
        btn.textContent = "เข้าสู่ระบบและโหลดความคืบหน้า";
    }
}

async function logoutLearner() {
    if (!confirm("ต้องการออกจากระบบเพื่อให้เจ้าหน้าที่ท่านอื่นเข้าสู่ระบบใช่หรือไม่?")) return;
    if (typeof isRegistryAdmin !== "undefined") isRegistryAdmin = false;
    await adminSignOut();
    if (authFirebase) {
        try { await authFirebase.signOut(); } catch (e) {}
    }
    clearLearnerSession();
    openAuthGate();
}
