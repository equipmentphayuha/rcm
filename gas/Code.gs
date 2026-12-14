/**
 * Google Apps Script สำหรับตรวจข้อสอบฝั่ง Server (ซ่อนเฉลยจากฝั่ง Client 100%)
 * วิธีใช้งาน:
 * 1. วางข้อมูล MODULES (หรือ MODULE_QUIZZES) และ FINAL_EXAM_POOL_50 ต่อท้ายไฟล์นี้
 * 2. Deploy -> Manage deployments -> Edit -> New version -> Deploy
 */

function doPost(e) {
  try {
    const payload = JSON.parse(e.postData.contents);
    const type = payload.type; // "module" | "final"
    const answers = payload.answers || []; // [{ prompt, selectedText }]

    let pool = [];
    if (type === "module") {
      const modId = String(payload.moduleId);
      if (typeof MODULE_QUIZZES !== "undefined" && Array.isArray(MODULE_QUIZZES[modId]) && MODULE_QUIZZES[modId].length > 0) {
        pool = MODULE_QUIZZES[modId];
      } else if (typeof MODULES !== "undefined" && Array.isArray(MODULES)) {
        const mod = MODULES.find(m => String(m.id) === modId);
        pool = mod && Array.isArray(mod.questions) ? mod.questions : [];
      }
    } else if (type === "final") {
      pool = (typeof FINAL_EXAM_POOL_50 !== "undefined") ? FINAL_EXAM_POOL_50 : [];
    }

    let score = 0;
    const wrongDetails = [];

    answers.forEach((ans, idx) => {
      const q = pool.find(item => (item.prompt || item.q) === ans.prompt);
      if (!q) return;

      let correctText = "";
      const ansIdx = typeof q.correct === "number" ? q.correct : (typeof q.ans === "number" ? q.ans : -1);
      if (ansIdx >= 0 && Array.isArray(q.options)) {
        const opt = q.options[ansIdx];
        correctText = typeof opt === "string" ? opt : (opt ? opt.text : "");
      } else if (Array.isArray(q.options)) {
        const correctOpt = q.options.find(o => o && o.isCorrect);
        correctText = correctOpt ? correctOpt.text : "";
      }

      if (correctText && correctText === ans.selectedText) {
        score++;
      } else {
        wrongDetails.push(`• ข้อที่ ${idx + 1}: คำตอบที่ถูกต้องคือ "${correctText || "-"}"`);
      }
    });

    return ContentService
      .createTextOutput(JSON.stringify({ ok: true, score, total: answers.length, wrongDetails }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService
      .createTextOutput(JSON.stringify({ ok: false, error: err.message }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}
