/**
 * Google Apps Script — Nhận góp ý từ website Lil’Daisy Fruits và ghi vào Google Sheets.
 *
 * Cách cài đặt:
 * 1. Mở bảng tính Google Sheets của bạn -> Tiện ích mở rộng (Extensions) -> Apps Script.
 * 2. Dán toàn bộ đoạn mã dưới đây thay thế nội dung mặc định và bấm Lưu.
 * 3. Bấm Triển khai (Deploy) -> Tùy chọn triển khai mới (New deployment) -> Loại: Ứng dụng web (Web app).
 * 4. Quyền thực thi (Execute as): Tôi (Me) | Ai có quyền truy cập (Who has access): Bất kỳ ai (Anyone).
 * 5. Sao chép URL Web App (/exec) và dán vào trường `feedbackSheetUrl` trong src/domain/data/catalogData.js.
 */
var FEEDBACK_SHEET_NAME = 'Feedback';

function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);

  try {
    var spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = spreadsheet.getSheetByName(FEEDBACK_SHEET_NAME);
    if (!sheet) {
      sheet = spreadsheet.insertSheet(FEEDBACK_SHEET_NAME);
    }

    if (sheet.getLastRow() === 0) {
      sheet.appendRow(['Thời gian', 'Họ và tên', 'Email', 'Ý kiến']);
      sheet.getRange(1, 1, 1, 4).setFontWeight('bold');
    }

    var raw = e && e.postData ? e.postData.contents : '{}';
    var data = JSON.parse(raw);

    sheet.appendRow([
      new Date(),
      String(data.fullName || '').trim(),
      String(data.email || '').trim(),
      String(data.message || '').trim(),
    ]);

    return ContentService
      .createTextOutput(JSON.stringify({ ok: true }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService
      .createTextOutput(JSON.stringify({ ok: false, error: String(err) }))
      .setMimeType(ContentService.MimeType.JSON);
  } finally {
    lock.releaseLock();
  }
}
