function shuffleArray(arr) {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
}

// Generate deterministic verification hash for certificate integrity
function generateVerifyHash(certId, name, score) {
    const raw = `${certId}|${name}|${score}|PYH-RMC-STAFF-2569-V6`;
    let hash = 0;
    for (let i = 0; i < raw.length; i++) {
        hash = ((hash << 5) - hash) + raw.charCodeAt(i);
        hash |= 0;
    }
    return "VRF-" + Math.abs(hash).toString(16).toUpperCase().padStart(8, "0");
}

// State Management
let state = {
    learnerName: "",
    learnerDept: "",
    learnerCid: "",
    learnerPhone: "",
    passedModules: [],
    activeModuleId: 1,
    viewMode: "lesson", // "lesson" | "quiz" | "final_exam"
    currentQuizSet: [],
    lastModuleQuestionPrompts: {}, // Tracks previous 3 prompts per module to guarantee non-repeating retries!
    currentExamSet: [],
    feedbackBanner: null,
    examScore: null,
    latestCertRecord: null
};

// Certificate Database (Persistent in localStorage)
function getCertDatabase() {
    try {
        const raw = localStorage.getItem("rmc_plus_cert_database_v1");
        return raw ? JSON.parse(raw) : [];
    } catch (e) {
        return [];
    }
}

function saveCertDatabase(db) {
    try {
        localStorage.setItem("rmc_plus_cert_database_v1", JSON.stringify(db));
    } catch (e) {}
}

function registerCertificateInDB(name, dept, score, total) {
    const db = getCertDatabase();
    const today = new Date();
    const thaiDate = today.toLocaleDateString("th-TH", {
        year: "numeric", month: "long", day: "numeric"
    });
    const isoDate = today.toISOString();

    const existingIds = new Set(db.map(r => r.certId));
    const maxSeq = db.reduce((max, r) => {
        const m = String(r.certId || "").match(/^PYH-RMC-\d{4}-(\d+)/);
        return m ? Math.max(max, parseInt(m[1], 10)) : max;
    }, 0);
    const nextSeq = (maxSeq + 1).toString().padStart(4, "0");
    const fiscalYear = today.getMonth() >= 9 ? today.getFullYear() + 544 : today.getFullYear() + 543;

    let certId = "";
    do {
        const randSuffix = (typeof crypto !== "undefined" && crypto.randomUUID)
            ? crypto.randomUUID().slice(0, 4).toUpperCase()
            : Math.random().toString(36).substring(2, 6).toUpperCase();
        certId = `PYH-RMC-${fiscalYear}-${nextSeq}-${randSuffix}`;
    } while (existingIds.has(certId));

    const verifyHash = generateVerifyHash(certId, name, score);

    const record = {
        certId,
        verifyHash,
        nationalId: state.learnerCid || "",
        name: name || "เจ้าหน้าที่โรงพยาบาลพยุหะคีรี",
        dept: dept || "ไม่ระบุหน่วยงาน",
        score,
        total,
        thaiDate,
        isoDate,
        status: "VALID"
    };

    db.unshift(record);
    saveCertDatabase(db);
    if (isFirebaseConnected && dbFirestore) {
        dbFirestore.collection("certificates").doc(record.certId).set(record).catch(err => {
            console.warn("Firebase save error:", err);
        });
    }
    return record;
}

function loadState() {
    try {
        const saved = localStorage.getItem("rmc_plus_staff_elearning_v6");
        if (saved) {
            const parsed = JSON.parse(saved);
            state = {
                ...state,
                ...parsed,
                feedbackBanner: null,
                currentQuizSet: [],
                currentExamSet: [],
                lastModuleQuestionPrompts: parsed.lastModuleQuestionPrompts || {}
            };
        }
    } catch (e) {}
    document.getElementById("learner-name").value = state.learnerName || "";
    document.getElementById("learner-dept").value = state.learnerDept || "";
}

function saveState() {
    const payload = {
        learnerName: state.learnerName,
        learnerDept: state.learnerDept,
        learnerCid: state.learnerCid,
        passedModules: state.passedModules,
        activeModuleId: state.activeModuleId,
        lastModuleQuestionPrompts: state.lastModuleQuestionPrompts,
        examScore: state.examScore,
        latestCertRecord: state.latestCertRecord
    };
    try {
        localStorage.setItem("rmc_plus_staff_elearning_v6", JSON.stringify(payload));
    } catch (e) {}

    if (isFirebaseConnected && dbFirestore && state.learnerCid) {
        dbFirestore.collection("learners").doc(state.learnerCid).set({
            name: state.learnerName,
            dept: state.learnerDept,
            nationalId: state.learnerCid,
            passedModules: state.passedModules,
            activeModuleId: state.activeModuleId,
            examScore: state.examScore,
            latestCertRecord: state.latestCertRecord,
            updatedAt: new Date().toISOString()
        }, { merge: true }).catch(err => console.warn("Firebase learner sync error:", err));
    }
}

function saveLearnerProfile() {
    state.learnerName = document.getElementById("learner-name").value.trim();
    state.learnerDept = document.getElementById("learner-dept").value.trim();
    saveState();
}

function resetProgress() {
    if (!confirm("ต้องการล้างความคืบหน้าการเรียนทั้งหมดและเริ่มเรียนใหม่ตั้งแต่บทที่ 1 ใช่หรือไม่?\n(หมายเหตุ: ข้อมูลเกียรติบัตรที่บันทึกในฐานข้อมูลทะเบียนรับรองแล้วจะยังคงอยู่)")) return;
    state = {
        learnerName: state.learnerName,
        learnerDept: state.learnerDept,
        passedModules: [],
        activeModuleId: 1,
        viewMode: "lesson",
        currentQuizSet: [],
        lastModuleQuestionPrompts: {},
        currentExamSet: [],
        feedbackBanner: null,
        examScore: null,
        latestCertRecord: null
    };
    saveState();
    renderAll();
}

