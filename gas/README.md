# วิธีติดตั้งระบบตรวจข้อสอบฝั่ง Server ด้วย Google Apps Script

1. เปิด [script.google.com](https://script.google.com) แล้วสร้างโปรเจกต์ใหม่ (**New project**)
2. คัดลอกโค้ดจาก `gas/Code.gs` ไปวางใน `Code.gs`
3. คัดลอกข้อมูล `MODULE_QUIZZES` (จาก `data/module-quizzes.js`) และ `FINAL_EXAM_POOL_50` (จาก `data/final-exam.js`) มาวางต่อท้ายใน `Code.gs`
4. กด **Deploy → New deployment**
   - ประเภท: **Web app**
   - Execute as: **Me**
   - Who has access: **Anyone**
5. คัดลอก **Web app URL** ที่ได้ไปใช้งานครับ
