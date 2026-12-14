function showToast(message, type = "warning") {
    const container = document.getElementById("toast-container");
    if (!container) return;
    const styles = {
        success: "bg-emerald-900 text-white border-emerald-500",
        error: "bg-rose-900 text-white border-rose-500",
        warning: "bg-amber-900 text-white border-amber-500",
        info: "bg-blue-950 text-white border-teal-400"
    };
    const icons = { success: "✅", error: "❌", warning: "⚠️", info: "ℹ️" };
    const toast = document.createElement("div");
    toast.className = `pointer-events-auto flex items-start gap-2.5 px-4 py-3 rounded-xl shadow-xl border-l-4 text-sm font-medium transition-all duration-300 fade-in ${styles[type] || styles.warning}`;
    toast.innerHTML = `<span class="text-base leading-none mt-0.5">${icons[type] || icons.warning}</span><span class="flex-1 leading-snug">${message}</span>`;
    container.appendChild(toast);
    setTimeout(() => {
        toast.style.opacity = "0";
        toast.style.transform = "translateY(8px)";
        setTimeout(() => toast.remove(), 300);
    }, 4000);
}


function renderSidebar() {
    const list = document.getElementById("module-list");
    let html = "";

    MODULES.forEach(mod => {
        const passed = state.passedModules.includes(mod.id);
        const unlocked = isModuleUnlocked(mod.id);
        const isActive = state.viewMode !== "final_exam" && state.activeModuleId === mod.id;

        let badge = "";
        if (passed) {
            badge = `<span class="text-[11px] font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full">✓ ผ่านแล้ว</span>`;
        } else if (unlocked) {
            badge = `<span class="text-[11px] font-bold text-blue-700 bg-blue-100 px-2 py-0.5 rounded-full">กำลังเรียน</span>`;
        } else {
            badge = `<span class="text-[11px] text-slate-400">🔒 ล็อก</span>`;
        }

        html += `
            <button onclick="selectModule(${mod.id})" 
                class="w-full text-left px-4 py-3.5 transition flex items-start justify-between gap-2 ${isActive ? 'bg-blue-50 border-l-4 border-blue-800' : unlocked ? 'hover:bg-slate-50' : 'opacity-60 bg-slate-50/50 cursor-not-allowed'}">
                <div>
                    <div class="text-xs md:text-sm font-bold ${isActive ? 'text-blue-950' : 'text-slate-800'}">${mod.title}</div>
                    <div class="text-[11px] text-slate-500 mt-0.5">คลังข้อสอบท้ายบท ${mod.questions.length} ข้อ • ${mod.duration}</div>
                </div>
                <div class="shrink-0 mt-0.5">${badge}</div>
            </button>
        `;
    });

    const examUnlocked = state.passedModules.length === MODULES.length;
    const examActive = state.viewMode === "final_exam";
    html += `
        <button onclick="startFinalExam()" 
            class="w-full text-left px-4 py-4 transition flex items-center justify-between gap-2 bg-gradient-to-r ${examUnlocked ? 'from-teal-50 to-blue-50 hover:from-teal-100 hover:to-blue-100' : 'from-slate-100 to-slate-100 opacity-60 cursor-not-allowed'} ${examActive ? 'border-l-4 border-teal-700' : ''}">
            <div>
                <div class="text-sm font-extrabold text-teal-950">🏆 ข้อสอบประมวลความรู้ (สุ่ม 15 จาก 50 ข้อ)</div>
                <div class="text-[11px] text-slate-600">คลังโจทย์ใหม่แยกชุด 100% • เกณฑ์ผ่าน 12/15 คะแนน</div>
            </div>
            <div class="shrink-0">
                ${state.examScore >= 12 ? `<span class="text-xs font-bold text-teal-800 bg-white px-2.5 py-1 rounded shadow-sm border">ผ่าน (${state.examScore}/15)</span>` : examUnlocked ? `<span class="text-xs font-bold text-teal-800">เข้าสอบ ➔</span>` : `<span class="text-xs text-slate-400">🔒 เรียนให้ครบ 5 บท</span>`}
            </div>
        </button>
    `;

    list.innerHTML = html;

    const count = state.passedModules.length;
    const pct = Math.round((count / MODULES.length) * 100);
    document.getElementById("progress-text").textContent = `ผ่านแล้ว ${count} / ${MODULES.length} บทเรียน`;
    document.getElementById("progress-bar").style.width = `${pct}%`;
}

function renderWorkspace() {
    const ws = document.getElementById("workspace");
    let bannerHtml = "";
    if (state.feedbackBanner) {
        const isErr = state.feedbackBanner.type === "error";
        bannerHtml = `
            <div class="mb-5 p-4 rounded-xl border ${isErr ? 'bg-red-50 border-red-300 text-red-950' : 'bg-emerald-50 border-emerald-300 text-emerald-950'} text-sm font-medium fade-in whitespace-pre-line">
                ${state.feedbackBanner.text}
            </div>
        `;
    }

    if (state.viewMode === "final_exam") {
        let questionsHtml = state.currentExamSet.map((item, idx) => `
            <div class="p-4 border border-slate-200 rounded-xl bg-slate-50/70 space-y-2.5">
                <div class="font-bold text-slate-900 text-sm leading-relaxed">ข้อที่ ${idx + 1}. ${item.q}</div>
                <div class="space-y-1.5 pl-1">
                    ${item.options.map((opt, oIdx) => `
                        <label class="flex items-start gap-2.5 text-sm text-slate-700 cursor-pointer hover:text-blue-950 p-1.5 rounded hover:bg-white transition">
                            <input type="radio" name="exam_${idx}" value="${oIdx}" class="mt-1 accent-blue-800">
                            <span>${opt.text}</span>
                        </label>
                    `).join("")}
                </div>
            </div>
        `).join("");

        ws.innerHTML = `
            <div class="fade-in">
                ${bannerHtml}
                <div class="border-b pb-4 mb-5 flex flex-wrap items-center justify-between gap-2">
                    <div>
                        <span class="text-xs font-bold uppercase tracking-wider text-teal-800 bg-teal-100 px-2.5 py-1 rounded">Final Exam • สุ่ม 15 ข้อจากคลัง 50 ข้อ</span>
                        <h2 class="text-xl md:text-2xl font-extrabold text-slate-900 mt-1.5">แบบทดสอบประมวลความรู้และการปฏิบัติงานจริง</h2>
                        <p class="text-xs text-slate-500 mt-0.5">คลังโจทย์วิเคราะห์สถานการณ์คนละชุดกับคำถามท้ายบท • เกณฑ์ผ่าน 12 / 15 คะแนน</p>
                    </div>
                    ${state.latestCertRecord ? `<button onclick='openCertFromRecord(state.latestCertRecord)' class="bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold px-4 py-2 rounded-lg shadow">🖨️ ดูเกียรติบัตรล่าสุด (${state.latestCertRecord.certId})</button>` : ''}
                </div>
                <div class="space-y-4 max-h-[620px] overflow-y-auto pr-2">
                    ${questionsHtml}
                </div>
            </div>
            <div class="mt-6 pt-4 border-t flex justify-end">
                <button onclick="submitFinalExam()" class="bg-teal-700 hover:bg-teal-800 text-white font-bold px-6 py-3 rounded-xl shadow-md transition">
                    ส่งคำตอบและบันทึกใบรับรอง ➔
                </button>
            </div>
        `;
        return;
    }

    const mod = MODULES.find(m => m.id === state.activeModuleId);

    if (state.viewMode === "lesson") {
        const isPassed = state.passedModules.includes(mod.id);
        ws.innerHTML = `
            <div class="fade-in">
                ${bannerHtml}
                <div class="flex flex-wrap items-center justify-between gap-2 border-b pb-4 mb-5">
                    <div>
                        <div class="flex items-center gap-2">
                            <span class="text-xs font-bold bg-blue-100 text-blue-900 px-2.5 py-0.5 rounded-full">บทเรียนที่ ${mod.id} จาก ${MODULES.length}</span>
                            <span class="text-xs text-slate-500">คลังคำถามทบทวนประจำบท ${mod.questions.length} ข้อ</span>
                        </div>
                        <h2 class="text-xl md:text-2xl font-extrabold text-slate-900 mt-1.5">${mod.title}</h2>
                    </div>
                    ${isPassed ? `<span class="text-xs font-bold bg-emerald-100 text-emerald-800 px-3 py-1 rounded-full">✓ ผ่านบทเรียนนี้แล้ว</span>` : ''}
                </div>
                <div>
                    ${mod.content}
                </div>
            </div>
            <div class="mt-8 pt-5 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3">
                <div class="text-xs text-slate-500">
                    * เมื่อกดปุ่มด้านขวา ระบบจะล้างหน้าเนื้อหาและสุ่มคำถามไม่เรียงลำดับมา <strong>3 ข้อ</strong> จากคลัง 12 ข้อของบทนี้
                </div>
                <button onclick="goToModuleQuiz()" class="w-full sm:w-auto bg-blue-900 hover:bg-blue-950 text-white font-bold px-6 py-3 rounded-xl shadow-md transition flex items-center justify-center gap-2 shrink-0">
                    <span>เรียนจบบทนี้แล้ว (เข้าสู่แบบทดสอบ)</span>
                    <span>➔</span>
                </button>
            </div>
        `;
    } else if (state.viewMode === "quiz") {
        ws.innerHTML = `
            <div class="fade-in max-w-3xl mx-auto w-full">
                <div class="text-center mb-6">
                    <span class="inline-block bg-amber-100 text-amber-950 text-xs font-bold px-3 py-1 rounded-full mb-2">
                        แบบทดสอบความเข้าใจประจำ${mod.title.split(":")[0]} (สุ่ม 3 จาก 12 ข้อ • ไม่เรียงลำดับ)
                    </span>
                    <h2 class="text-xl font-extrabold text-slate-900">ตอบคำถามให้ถูกต้องครบทั้ง 3 ข้อเพื่อผ่านไปยังบทถัดไป</h2>
                    <p class="text-xs text-slate-500 mt-1">(หากตอบผิดแม้แต่ข้อเดียว ระบบจะพากลับไปทบทวนเนื้อหาและสุ่มคำถามชุดใหม่ที่ไม่ซ้ำรอบก่อน)</p>
                </div>

                <div class="space-y-5">
                    ${state.currentQuizSet.map((qItem, qIdx) => `
                        <div class="bg-slate-50 border border-blue-200 rounded-2xl p-5 shadow-sm">
                            <div class="font-bold text-sm md:text-base text-blue-950 mb-3 leading-relaxed">
                                ข้อที่ ${qIdx + 1}: ${qItem.prompt}
                            </div>
                            <div class="space-y-2">
                                ${qItem.options.map((opt, oIdx) => `
                                    <label class="flex items-start gap-3 p-3 bg-white border border-slate-200 rounded-xl cursor-pointer hover:border-blue-600 hover:bg-blue-50/40 transition">
                                        <input type="radio" name="mod_q_${qIdx}" value="${oIdx}" class="mt-1 accent-blue-800">
                                        <span class="text-sm text-slate-800">${opt.text}</span>
                                    </label>
                                `).join("")}
                            </div>
                        </div>
                    `).join("")}
                </div>

                <div class="mt-6 pt-4 border-t flex items-center justify-between gap-3">
                    <button onclick="selectModule(${mod.id})" class="text-sm text-slate-500 hover:text-slate-800 underline">
                        ← กลับไปอ่านเนื้อหาอีกครั้ง
                    </button>
                    <button onclick="submitModuleQuiz(${mod.id})" class="bg-teal-700 hover:bg-teal-800 text-white font-bold px-6 py-3 rounded-xl shadow-md transition">
                        ส่งคำตอบทั้ง 3 ข้อ ✓
                    </button>
                </div>
            </div>
        `;
    }
}

function renderAll() {
    renderSidebar();
    renderWorkspace();
}


    openAuthGate();
}

loadState();
updateLearnerIdBadge();
renderAll();
if (!state.learnerCid) {
    openAuthGate();
}
