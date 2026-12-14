let dbFirestore = null;
let isFirebaseConnected = false;

function initFirebase() {
    try {
        const cfg = window.FIREBASE_CONFIG;
        if (cfg && cfg.apiKey && cfg.apiKey !== "YOUR_API_KEY" && cfg.projectId && cfg.projectId !== "YOUR_PROJECT_ID" && typeof firebase !== "undefined") {
            if (!firebase.apps.length) {
                firebase.initializeApp(cfg);
            }
            dbFirestore = firebase.firestore();
            isFirebaseConnected = true;
        }
    } catch (e) {
        console.warn("Firebase init skipped:", e);
        isFirebaseConnected = false;
    }
}
initFirebase();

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
        const isAdmin = typeof isRegistryAdmin !== "undefined" && isRegistryAdmin;
        let queryRef;
        if (isAdmin) {
            queryRef = dbFirestore.collection("certificates").orderBy("isoDate", "desc");
        } else if (state && state.learnerCid) {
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

    const btn = document.getElementById("reg-submit-btn");
    btn.disabled = true;
    btn.textContent = "กำลังตรวจสอบข้อมูล...";

    try {
        if (isFirebaseConnected && dbFirestore) {
            const doc = await dbFirestore.collection("learners").doc(cid).get();
            if (doc.exists) {
                showToast("พบเลขบัตรประชาชนนี้ในระบบแล้ว กรุณาเข้าสู่ระบบด้วยเลขบัตรและเบอร์โทร", "info");
                switchAuthTab("login");
                document.getElementById("login-cid").value = cid;
                document.getElementById("login-phone").focus();
                return;
            }
            const phoneHash = await hashSensitive(phone);
            const newLearner = {
                name,
                dept,
                nationalId: cid,
                phoneHash,
                passedModules: [],
                activeModuleId: 1,
                examScore: null,
                latestCertRecord: null,
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString()
            };
            await dbFirestore.collection("learners").doc(cid).set(newLearner);
        }

        state.learnerName = name;
        state.learnerDept = dept;
        state.learnerCid = cid;
        state.passedModules = [];
        state.activeModuleId = 1;
        state.examScore = null;
        state.latestCertRecord = null;
        document.getElementById("learner-name").value = name;
        document.getElementById("learner-dept").value = dept;
        saveState();
        updateLearnerIdBadge();
        closeAuthGate();
        renderAll();
        showToast("ลงทะเบียนสำเร็จ! ยินดีต้อนรับเข้าสู่บทเรียน", "success");
    } catch (err) {
        console.error(err);
        showToast("เกิดข้อผิดพลาดในการเชื่อมต่อ Firebase กรุณาลองใหม่", "error");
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

    const btn = document.getElementById("login-submit-btn");
    btn.disabled = true;
    btn.textContent = "กำลังเข้าสู่ระบบ...";

    try {
        if (!isFirebaseConnected || !dbFirestore) {
            showToast("ไม่สามารถเชื่อมต่อ Firebase ได้ในขณะนี้", "error");
            return;
        }
        const doc = await dbFirestore.collection("learners").doc(cid).get();
        if (!doc.exists) {
            showToast("ไม่พบเลขบัตรประชาชนนี้ในระบบ กรุณาลงทะเบียนใหม่", "warning");
            switchAuthTab("register");
            document.getElementById("reg-cid").value = cid;
            return;
        }
        const data = doc.data();
        const phoneHash = await hashSensitive(phone);
        const isMatch = data.phoneHash
            ? data.phoneHash === phoneHash
            : String(data.phone) === String(phone);
        if (!isMatch) {
            showToast("เบอร์โทรศัพท์ (รหัสผ่าน) ไม่ถูกต้อง", "error");
            return;
        }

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
        showToast(`ยินดีต้อนรับกลับคุณ ${state.learnerName}`, "success");
    } catch (err) {
        console.error(err);
        showToast("เกิดข้อผิดพลาดในการเข้าสู่ระบบ กรุณาลองใหม่", "error");
    } finally {
        btn.disabled = false;
        btn.textContent = "เข้าสู่ระบบและโหลดความคืบหน้า";
    }
}

function logoutLearner() {
    if (!confirm("ต้องการออกจากระบบเพื่อให้เจ้าหน้าที่ท่านอื่นเข้าสู่ระบบใช่หรือไม่?")) return;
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
    openAuthGate();
}
