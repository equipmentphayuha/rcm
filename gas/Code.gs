/**
 * Google Apps Script สำหรับตรวจข้อสอบฝั่ง Server (ซ่อนเฉลยจากฝั่ง Client 100%)
 * วิธีใช้งาน:
 * 1. คัดลอกข้อมูล MODULE_QUIZZES และ FINAL_EXAM_POOL_50 จาก data/ มาวางในไฟล์นี้
 * 2. Deploy -> New deployment -> Web app (Execute as: Me, Who has access: Anyone)
 * 3. นำ Web App URL ที่ได้ไปใส่ในตัวแปร GAS_GRADING_URL ใน js/quiz.js
 */

function doPost(e) {
  try {
    const payload = JSON.parse(e.postData.contents);
    const type = payload.type; // "module" | "final"
    const answers = payload.answers || []; // [{ prompt, selectedText }]

    let pool = [];
    if (type === "module") {
      const modId = String(payload.moduleId);
      pool = (typeof MODULE_QUIZZES !== "undefined" && MODULE_QUIZZES[modId]) ? MODULE_QUIZZES[modId] : [];
    } else if (type === "final") {
      pool = (typeof FINAL_EXAM_POOL_50 !== "undefined") ? FINAL_EXAM_POOL_50 : [];
    }

    let score = 0;
    const wrongDetails = [];

    answers.forEach((ans, idx) => {
      const q = pool.find(item => item.q === ans.prompt);
      if (!q) return;
      const correctOpt = q.options.find(o => o.isCorrect);
      if (correctOpt && correctOpt.text === ans.selectedText) {
        score++;
      } else {
        wrongDetails.push(`• ข้อที่ ${idx + 1}: คำตอบที่ถูกต้องคือ "${correctOpt ? correctOpt.text : "-"}"`);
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
