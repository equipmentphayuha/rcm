const GAS_GRADING_URL = "https://script.google.com/macros/s/AKfycbwBm0Uraemy2--uLLJg9mRG52alTzd16_99UcVvIr7jNMj83unB4NHWEXyMjB_wG2E/exec";
let isSubmittingQuiz = false;

async function gradeViaGAS(payload) {
    if (!GAS_GRADING_URL) return null;
    try {
        const res = await fetch(GAS_GRADING_URL, {
            method: "POST",
            headers: { "Content-Type": "text/plain;charset=utf-8" },
            body: JSON.stringify(payload)
        });
        const data = await res.json();
        return data && data.ok ? data : null;
    } catch (err) {
        console.warn("GAS grading fallback to local:", err);
        return null;
    }
}

function isModuleUnlocked(modId) {
    if (modId === 1) return true;
    return state.passedModules.includes(modId - 1);
}

function selectModule(modId) {
    if (!isModuleUnlocked(modId)) {
        showToast("กรุณาเรียนและสอบผ่านบทก่อนหน้าให้ครบก่อนครับ", "warning");
        return;
    }
    state.activeModuleId = modId;
    state.viewMode = "lesson";
    state.feedbackBanner = null;
    saveState();
    renderAll();
}

function startFinalExam() {
    if (state.passedModules.length < MODULES.length) {
        showToast("กรุณาเรียนและสอบผ่านให้ครบทั้ง 5 บทเรียนก่อนเข้าทำแบบทดสอบประมวลความรู้ครับ", "warning");
        return;
    }
    // Draws 15 random questions from the 50-question FINAL_EXAM_POOL_50 (100% distinct from module questions)
    const picked = shuffleArray(FINAL_EXAM_POOL_50).slice(0, 15).map(item => {
        const indexedOpts = item.options.map((text, idx) => ({ text, isCorrect: idx === item.ans }));
        return {
            q: item.q,
            options: shuffleArray(indexedOpts)
        };
    });
    state.currentExamSet = picked;
    state.viewMode = "final_exam";
    state.feedbackBanner = null;
    renderAll();
    window.scrollTo({ top: 0, behavior: "smooth" });
}

function goToModuleQuiz() {
    const mod = MODULES.find(m => m.id === state.activeModuleId);
    const prevPrompts = new Set(state.lastModuleQuestionPrompts[mod.id] || []);

    // Filter out questions seen on the immediate previous attempt so retries draw fresh questions from the 12-question pool!
    let freshPool = mod.questions.filter(q => !prevPrompts.has(q.prompt));
    if (freshPool.length < 3) {
        freshPool = [...mod.questions];
    }

    // Shuffle randomly (non-sequential) and pick 3
    const selectedRaw = shuffleArray(freshPool).slice(0, 3);
    state.lastModuleQuestionPrompts[mod.id] = selectedRaw.map(q => q.prompt);

    const picked = selectedRaw.map(q => {
        const indexedOpts = q.options.map((text, idx) => ({ text, isCorrect: idx === q.correct }));
        return {
            prompt: q.prompt,
            options: shuffleArray(indexedOpts)
        };
    });

    state.currentQuizSet = picked;
    state.viewMode = "quiz";
    state.feedbackBanner = null;
    saveState();
    renderWorkspace();
    window.scrollTo({ top: 0, behavior: "smooth" });
}

async function submitModuleQuiz(modId) {
    if (isSubmittingQuiz) return;
    const quizSet = state.currentQuizSet;
    let correctCount = 0;
    let wrongDetails = [];
    const answers = [];

    for (let i = 0; i < quizSet.length; i++) {
        const selected = document.querySelector(`input[name="mod_q_${i}"]:checked`);
        if (!selected) {
            showToast(`กรุณาตอบคำถามให้ครบทั้ง ${quizSet.length} ข้อ (ยังไม่ได้ตอบข้อที่ ${i + 1})`, "warning");
            return;
        }
        const optIdx = parseInt(selected.value, 10);
        const chosenOpt = quizSet[i].options[optIdx];
        answers.push({ prompt: quizSet[i].q, selectedText: chosenOpt.text });
    }

    const submitBtn = document.querySelector('button[onclick*="submitModuleQuiz"]');
    const origText = submitBtn ? submitBtn.textContent : "";
    isSubmittingQuiz = true;
    if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = "⏳ กำลังตรวจคำตอบ...";
    }

    let remote = null;
    try {
        remote = await gradeViaGAS({ type: "module", moduleId: modId, answers });
    } finally {
        isSubmittingQuiz = false;
        if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.textContent = origText;
        }
    }

    if (!remote) {
        showToast("ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ตรวจข้อสอบได้ กรุณากดส่งคำตอบใหม่อีกครั้ง", "error");
        return;
    }
    correctCount = remote.score;
    wrongDetails = remote.wrongDetails || [];

    if (correctCount === quizSet.length) {
        if (!state.passedModules.includes(modId)) {
            state.passedModules.push(modId);
        }
        if (modId < MODULES.length) {
            state.activeModuleId = modId + 1;
            state.viewMode = "lesson";
            state.feedbackBanner = {
                type: "success",
                text: `🎉 ยอดเยี่ยม! คุณตอบถูกครบทั้ง ${quizSet.length}/${quizSet.length} ข้อ — ปลดล็อก "${MODULES[modId].title}" เรียบร้อยแล้ว`
            };
        } else {
            startFinalExam();
            state.feedbackBanner = {
                type: "success",
                text: `🎉 ยินดีด้วย! คุณเรียนจบครบทั้ง 5 บทเรียนแล้ว กรุณาทำแบบทดสอบประมวลความรู้ 15 ข้อ (สุ่มจากคลัง 50 ข้อ) เพื่อรับเกียรติบัตร`
            };
            renderAll();
            return;
        }
        saveState();
        renderAll();
    } else {
        state.viewMode = "lesson";
        state.currentQuizSet = [];
        state.feedbackBanner = {
            type: "error",
            text: `❌ คุณตอบถูก ${correctCount} จาก ${quizSet.length} ข้อ (เกณฑ์ผ่านคือต้องตอบถูกทุกข้อ)\nเฉลยข้อที่ตอบผิด:\n${wrongDetails.join("\n")}\n\nกรุณาทบทวนเนื้อหาด้านล่าง แล้วกด "เรียนจบบทนี้แล้ว" เพื่อสุ่มชุดคำถามใหม่ที่ไม่ซ้ำเดิมครับ`
        };
        saveState();
        renderAll();
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
}

async function submitFinalExam() {
    if (isSubmittingQuiz) return;
    const nameInput = document.getElementById("learner-name").value.trim();
    const deptInput = document.getElementById("learner-dept").value.trim();
    if (!nameInput) {
        showToast("กรุณากรอก 'ชื่อ-นามสกุล' ในช่องข้อมูลเจ้าหน้าที่ผู้เข้าอบรมด้านซ้ายก่อนส่งคำตอบ", "warning");
        document.getElementById("learner-name").focus();
        return;
    }

    const examSet = state.currentExamSet;
    let score = 0;
    const answers = [];

    for (let i = 0; i < examSet.length; i++) {
        const checked = document.querySelector(`input[name="exam_${i}"]:checked`);
        if (!checked) {
            showToast(`กรุณาตอบคำถามให้ครบทุกข้อ (ยังไม่ได้ตอบข้อที่ ${i + 1})`, "warning");
            return;
        }
        const optIdx = parseInt(checked.value, 10);
        answers.push({ prompt: examSet[i].q, selectedText: examSet[i].options[optIdx].text });
    }

    const submitBtn = document.querySelector('button[onclick*="submitFinalExam"]');
    const origText = submitBtn ? submitBtn.textContent : "";
    isSubmittingQuiz = true;
    if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = "⏳ กำลังตรวจคำตอบ...";
    }

    let remote = null;
    try {
        remote = await gradeViaGAS({ type: "final", answers });
    } finally {
        isSubmittingQuiz = false;
        if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.textContent = origText;
        }
    }

    if (!remote) {
        showToast("ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ตรวจข้อสอบได้ กรุณากดส่งคำตอบใหม่อีกครั้ง", "error");
        return;
    }
    score = remote.score;

    state.examScore = score;

    if (score >= 12) {
        const record = registerCertificateInDB(nameInput, deptInput, score, examSet.length);
        state.latestCertRecord = record;
        saveState();
        renderAll();
        openCertFromRecord(record);
    } else {
        saveState();
        startFinalExam();
        state.feedbackBanner = {
            type: "error",
            text: `คุณได้คะแนน ${score} / ${examSet.length} คะแนน (เกณฑ์ผ่านคือ 12 คะแนนขึ้นไป) ระบบได้สุ่มชุดข้อสอบใหม่ 15 ข้อจากคลัง 50 ข้อให้แล้ว กรุณาลองทำใหม่อีกครั้งครับ`
        };
        renderWorkspace();
        window.scrollTo({ top: 0, behavior: "smooth" });
    }
}

