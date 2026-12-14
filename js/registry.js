let isRegistryAdmin = false;

async function toggleRegistryAdmin() {
    if (isRegistryAdmin) {
        isRegistryAdmin = false;
        showToast("ออกจากโหมดแอดมินแล้ว (แสดงเฉพาะเกียรติบัตรของคุณ)", "info");
        updateAdminBadge();
        renderRegistryTable();
        return;
    }
    const code = prompt("กรุณากรอกรหัสผ่านแอดมินเพื่อดูทะเบียนเกียรติบัตรทั้งหมด:");
    if (code === null) return;

    const enteredHash = await hashSensitive(code.trim());
    let isValid = false;

    try {
        if (isFirebaseConnected && dbFirestore) {
            const docRef = dbFirestore.collection("settings").doc("admin");
            const doc = await docRef.get();
            if (doc.exists && doc.data().passcodeHash) {
                isValid = enteredHash === doc.data().passcodeHash;
            } else {
                const defaultHash = await hashSensitive("PYH-ADMIN-2569");
                await docRef.set({
                    passcodeHash: defaultHash,
                    updatedAt: new Date().toISOString()
                });
                isValid = enteredHash === defaultHash;
            }
        } else {
            isValid = enteredHash === (await hashSensitive("PYH-ADMIN-2569"));
        }
    } catch (err) {
        console.warn("Admin verify error:", err);
        isValid = enteredHash === (await hashSensitive("PYH-ADMIN-2569"));
    }

    if (isValid) {
        isRegistryAdmin = true;
        showToast("เข้าสู่โหมดแอดมินสำเร็จ (แสดงข้อมูลทั้งหมด)", "success");
        updateAdminBadge();
        renderRegistryTable();
        syncCertificatesFromFirebase();
    } else {
        showToast("รหัสผ่านแอดมินไม่ถูกต้อง", "error");
    }
}

function updateAdminBadge() {
    const btn = document.getElementById("registry-admin-btn");
    if (!btn) return;
    if (isRegistryAdmin) {
        btn.textContent = "🔓 โหมดแอดมิน (ดูทั้งหมด)";
        btn.className = "text-[11px] px-2.5 py-1 rounded-full font-bold bg-rose-500/20 text-rose-200 border border-rose-400/40 hover:bg-rose-500/30 transition";
    } else {
        btn.textContent = "🔒 เฉพาะของฉัน (เข้าสู่โหมดแอดมิน)";
        btn.className = "text-[11px] px-2.5 py-1 rounded-full font-semibold bg-white/10 text-blue-100 border border-white/20 hover:bg-white/20 transition";
    }
    ["admin-reset-phone-btn", "admin-export-csv-btn", "admin-import-json-label", "admin-export-json-btn"].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.classList.toggle("hidden", !isRegistryAdmin);
    });
}

function openCertFromRecord(record) {
    if (!record) return;
    document.getElementById("cert-id").textContent = record.certId;
    document.getElementById("cert-name").textContent = record.name;
    document.getElementById("cert-dept-display").textContent = `สังกัด ${record.dept} โรงพยาบาลพยุหะคีรี`;
    document.getElementById("cert-score").textContent = `${record.score} / ${record.total}`;
    document.getElementById("cert-date").textContent = record.thaiDate;
    const certHashEl = document.getElementById("cert-hash");
    if (certHashEl) certHashEl.textContent = record.verifyHash;

    const modal = document.getElementById("certificate-modal");
    modal.classList.remove("hidden");
    modal.classList.add("flex");
}

function closeCert() {
    const modal = document.getElementById("certificate-modal");
    modal.classList.add("hidden");
    modal.classList.remove("flex");
}

// Registry Modal & Database Verification Functions
function openRegistryModal() {
    document.getElementById("registry-search").value = "";
    document.getElementById("verify-status-box").classList.add("hidden");
    updateFirebaseStatusBadge();
    updateAdminBadge();
    renderRegistryTable();
    const modal = document.getElementById("registry-modal");
    modal.classList.remove("hidden");
    modal.classList.add("flex");
    syncCertificatesFromFirebase();
}

function closeRegistryModal() {
    const modal = document.getElementById("registry-modal");
    modal.classList.add("hidden");
    modal.classList.remove("flex");
}

function renderRegistryTable() {
    const allDb = getCertDatabase();
    const db = isRegistryAdmin
        ? allDb
        : allDb.filter(r => (state.learnerCid && r.nationalId === state.learnerCid) || (!r.nationalId && state.learnerName && r.name === state.learnerName));
    const query = document.getElementById("registry-search").value.trim().toLowerCase();
    const tbody = document.getElementById("registry-tbody");
    const statusBox = document.getElementById("verify-status-box");

    const filtered = db.filter(rec =>
        rec.certId.toLowerCase().includes(query) ||
        rec.name.toLowerCase().includes(query) ||
        rec.dept.toLowerCase().includes(query) ||
        rec.verifyHash.toLowerCase().includes(query)
    );

    if (query.length > 0) {
        statusBox.classList.remove("hidden");
        if (filtered.length > 0) {
            statusBox.className = "p-3.5 rounded-xl border bg-emerald-50 border-emerald-300 text-emerald-950 text-xs md:text-sm font-medium";
            statusBox.innerHTML = `✅ <strong>พบข้อมูลถูกต้องในฐานข้อมูล (${filtered.length} รายการ):</strong> เอกสารรับรองที่ค้นหามีตัวตนและผ่านการอบรมมาตรฐาน RMC+ โรงพยาบาลพยุหะคีรีจริง`;
        } else {
            statusBox.className = "p-3.5 rounded-xl border bg-red-50 border-red-300 text-red-950 text-xs md:text-sm font-medium";
            statusBox.innerHTML = `❌ <strong>ไม่พบเลขที่รับรองหรือรายชื่อนี้ในฐานข้อมูล:</strong> กรุณาตรวจสอบตัวสะกดหรือรหัสเลขที่รับรองอีกครั้ง`;
        }
    } else {
        statusBox.classList.add("hidden");
    }

    if (filtered.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="6" class="p-8 text-center text-slate-400 text-sm">
                    ${db.length === 0 ? "ยังไม่มีข้อมูลผู้สอบผ่านในฐานข้อมูล (เมื่อสอบผ่านระบบจะบันทึกเลขที่รับรองให้อัตโนมัติ)" : "ไม่พบรายการที่ตรงกับคำค้นหา"}
                </td>
            </tr>
        `;
        return;
    }

    tbody.innerHTML = filtered.map(rec => `
        <tr class="hover:bg-slate-50">
            <td class="p-3 font-mono font-bold text-blue-950 text-xs">
                ${rec.certId}
                <div class="text-[10px] text-slate-400 font-normal">${rec.verifyHash}</div>
            </td>
            <td class="p-3 font-bold text-slate-800">${rec.name}</td>
            <td class="p-3 text-slate-600">${rec.dept}</td>
            <td class="p-3 text-center">
                <span class="bg-teal-100 text-teal-900 font-bold text-xs px-2.5 py-0.5 rounded-full">${rec.score}/${rec.total}</span>
            </td>
            <td class="p-3 text-xs text-slate-600">${rec.thaiDate}</td>
            <td class="p-3 text-center">
                <button onclick='viewCertById("${rec.certId}")' class="bg-blue-800 hover:bg-blue-900 text-white text-xs font-bold px-3 py-1.5 rounded-lg shadow-sm">
                    ดูเกียรติบัตร
                </button>
            </td>
        </tr>
    `).join("");
}

function viewCertById(certId) {
    const db = getCertDatabase();
    const rec = db.find(r => r.certId === certId);
    if (!rec) return;
    const isOwner = (state.learnerCid && rec.nationalId === state.learnerCid) || (!rec.nationalId && state.learnerName && rec.name === state.learnerName);
    if (!isRegistryAdmin && !isOwner) {
        showToast("คุณสามารถดูได้เฉพาะเกียรติบัตรของตนเองเท่านั้น", "error");
        return;
    }
    closeRegistryModal();
    openCertFromRecord(rec);
}

async function adminResetLearnerPhone() {
    if (!isRegistryAdmin) { showToast("เฉพาะแอดมินเท่านั้น", "error"); return; }
    if (!isFirebaseConnected || !dbFirestore) {
        showToast("ไม่สามารถเชื่อมต่อ Firebase ได้ในขณะนี้", "error");
        return;
    }
    const cid = prompt("กรอกเลขบัตรประชาชน 13 หลัก ของผู้เรียนที่ต้องการรีเซ็ตเบอร์โทร:");
    if (cid === null) return;
    const cleanCid = cid.trim();
    if (!/^\d{13}$/.test(cleanCid)) {
        showToast("เลขบัตรประชาชนต้องเป็นตัวเลข 13 หลัก", "warning");
        return;
    }
    try {
        const docRef = dbFirestore.collection("learners").doc(cleanCid);
        const doc = await docRef.get();
        if (!doc.exists) {
            showToast("ไม่พบข้อมูลผู้เรียนเลขบัตรนี้ในระบบ", "error");
            return;
        }
        const learner = doc.data();
        const newPhone = prompt(`พบข้อมูล: ${learner.name || cleanCid}\nกรอกเบอร์โทรศัพท์ใหม่ (9-10 หลัก):`);
        if (newPhone === null) return;
        const cleanPhone = newPhone.trim();
        if (!/^\d{9,10}$/.test(cleanPhone)) {
            showToast("เบอร์โทรศัพท์ต้องเป็นตัวเลข 9-10 หลัก", "warning");
            return;
        }
        const phoneHash = await hashSensitive(cleanPhone);
        await docRef.update({
            phoneHash,
            updatedAt: new Date().toISOString()
        });
        showToast(`รีเซ็ตเบอร์โทรศัพท์ของ ${learner.name || cleanCid} เรียบร้อยแล้ว`, "success");
    } catch (err) {
        console.error(err);
        showToast("เกิดข้อผิดพลาดในการรีเซ็ตเบอร์โทร", "error");
    }
}

function exportRegistryCSV() {
    if (!isRegistryAdmin) { showToast("เฉพาะแอดมินเท่านั้น", "error"); return; }
    const db = getCertDatabase();
    if (db.length === 0) {
        showToast("ยังไม่มีข้อมูลในฐานข้อมูลสำหรับส่งออกครับ", "info");
        return;
    }
    const headers = ["เลขที่รับรอง", "รหัสตรวจสอบ (Verify Code)", "ชื่อ-นามสกุล", "หน่วยงาน/แผนก", "คะแนนที่ได้", "คะแนนเต็ม", "วันที่ออกใบรับรอง", "สถานะ"];
    const rows = db.map(r => [
        `"${r.certId}"`,
        `"${r.verifyHash}"`,
        `"${r.name.replace(/"/g, '""')}"`,
        `"${r.dept.replace(/"/g, '""')}"`,
        r.score,
        r.total,
        `"${r.thaiDate}"`,
        `"ผ่านการประเมิน"`
    ]);
    const csvContent = "\uFEFF" + [headers.join(","), ...rows.map(e => e.join(","))].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `ทะเบียนเกียรติบัตร_RMC_Plus_รพ_พยุหะคีรี.csv`;
    a.click();
    URL.revokeObjectURL(url);
}

function exportRegistryJSON() {
    if (!isRegistryAdmin) { showToast("เฉพาะแอดมินเท่านั้น", "error"); return; }
    const db = getCertDatabase();
    const blob = new Blob([JSON.stringify(db, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `rmc_plus_cert_backup_${new Date().toISOString().slice(0,10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
}

function importRegistryJSON(event) {
    if (!isRegistryAdmin) { showToast("เฉพาะแอดมินเท่านั้น", "error"); return; }
    const file = event.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = function(e) {
        try {
            const imported = JSON.parse(e.target.result);
            if (!Array.isArray(imported)) throw new Error("Invalid format");
            const current = getCertDatabase();
            const existingIds = new Set(current.map(c => c.certId));
            let added = 0;
            imported.forEach(item => {
                if (item.certId && item.name && !existingIds.has(item.certId)) {
                    current.push(item);
                    added++;
                }
            });
            saveCertDatabase(current);
            renderRegistryTable();
            showToast(`นำเข้าและรวมฐานข้อมูลเรียบร้อยแล้ว (เพิ่มใหม่ ${added} รายการ)`, "success");
        } catch (err) {
            showToast("ไฟล์ฐานข้อมูลไม่ถูกต้อง กรุณาเลือกไฟล์ .json ที่ส่งออกจากระบบนี้เท่านั้น", "error");
        }
    };
    reader.readAsText(file);
    event.target.value = "";
}

