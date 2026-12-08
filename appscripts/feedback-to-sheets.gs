/**
 * Google Apps Script — Đồng bộ Góp ý ("Feedback") và Doanh thu ("Doanh thu") cho Lil’Daisy Fruits.
 *
 * Cách cập nhật trên Google Sheets:
 * 1. Mở bảng tính Google Sheets -> Tiện ích mở rộng (Extensions) -> Apps Script.
 * 2. Dán toàn bộ đoạn mã này thay thế mã cũ và bấm Lưu.
 * 3. Bấm Triển khai (Deploy) -> Quản lý các mục triển khai (Manage deployments)
 *    -> Biểu tượng bút chì (Edit) -> Phiên bản: Phiên bản mới (New version) -> Triển khai (Deploy).
 *    (Làm cách này URL Web App /exec cũ vẫn giữ nguyên, không cần đổi lại link.)
 */
var FEEDBACK_SHEET_NAME = 'Feedback';
var FEEDBACK_HEADERS = ['Thời gian', 'Họ và tên', 'Email', 'Ý kiến'];
var READ_ROW_COLOR = '#b6d7a8';

var REVENUE_SHEET_NAME = 'Doanh thu';
var REVENUE_HEADERS = ['Mã đơn', 'Thời gian đặt', 'Khách hàng', 'Số điện thoại', 'Sản phẩm', 'Doanh thu'];

function getFeedbackSheet_() {
  var spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = spreadsheet.getSheetByName(FEEDBACK_SHEET_NAME);
  if (!sheet) {
    sheet = spreadsheet.insertSheet(FEEDBACK_SHEET_NAME);
  }
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(FEEDBACK_HEADERS);
    sheet.getRange(1, 1, 1, FEEDBACK_HEADERS.length).setFontWeight('bold');
  }
  return sheet;
}

function isRowMarkedRead_(backgrounds) {
  for (var i = 0; i < backgrounds.length; i++) {
    var color = String(backgrounds[i] || '').trim().toLowerCase();
    if (color && color !== '#ffffff' && color !== '#fff' && color !== 'none') {
      return true;
    }
  }
  return false;
}

function toTimestampMs_(cellValue, fallbackIndex) {
  if (cellValue instanceof Date) {
    return cellValue.getTime();
  }
  var parsed = Date.parse(String(cellValue || ''));
  return isNaN(parsed) ? fallbackIndex : parsed;
}

function readAllFeedbackRows_(sheet) {
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) {
    return [];
  }

  var rowCount = lastRow - 1;
  var colCount = Math.max(FEEDBACK_HEADERS.length, sheet.getLastColumn());
  var range = sheet.getRange(2, 1, rowCount, colCount);
  var values = range.getValues();
  var backgrounds = range.getBackgrounds();
  var items = [];

  for (var i = 0; i < values.length; i++) {
    var row = values[i];
    var message = String(row[3] || '').trim();
    var fullName = String(row[1] || '').trim();
    var email = String(row[2] || '').trim();
    if (!message && !fullName && !email) {
      continue;
    }

    var rowNumber = i + 2;
    var createdAt = toTimestampMs_(row[0], rowNumber);
    items.push({
      id: 'sheet-' + rowNumber + '-' + createdAt,
      rowNumber: rowNumber,
      createdAt: createdAt,
      fullName: fullName || 'Khách ghé thăm',
      email: email,
      message: message,
      status: isRowMarkedRead_(backgrounds[i]) ? 'read' : 'unread',
    });
  }

  return items;
}

function findTargetRow_(sheet, data) {
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return -1;

  var requestedRow = Number(data.rowNumber);
  var expectedCreatedAt = Number(data.createdAt);
  var expectedMessage = String(data.message || '').trim();

  if (requestedRow >= 2 && requestedRow <= lastRow) {
    var candidate = sheet.getRange(requestedRow, 1, 1, 4).getValues()[0];
    var candidateCreatedAt = toTimestampMs_(candidate[0], requestedRow);
    var candidateMessage = String(candidate[3] || '').trim();
    if (
      (!expectedMessage || candidateMessage === expectedMessage) &&
      (!expectedCreatedAt || Math.abs(candidateCreatedAt - expectedCreatedAt) < 2000)
    ) {
      return requestedRow;
    }
  }

  // Nếu có hàng mới chèn hoặc vừa xóa làm lệch chỉ số, dò lại theo thời gian & nội dung
  var values = sheet.getRange(2, 1, lastRow - 1, 4).getValues();
  for (var i = 0; i < values.length; i++) {
    var rowNumber = i + 2;
    var rowCreatedAt = toTimestampMs_(values[i][0], rowNumber);
    var rowMessage = String(values[i][3] || '').trim();
    if (rowMessage === expectedMessage && Math.abs(rowCreatedAt - expectedCreatedAt) < 2000) {
      return rowNumber;
    }
  }

  return -1;
}

function jsonOutput_(payload) {
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}

function computeSheetVersion_(items) {
  var digest = Utilities.computeDigest(
    Utilities.DigestAlgorithm.MD5,
    JSON.stringify(items),
    Utilities.Charset.UTF_8
  );
  var hex = [];
  for (var i = 0; i < digest.length; i++) {
    var byteVal = digest[i] < 0 ? digest[i] + 256 : digest[i];
    var part = byteVal.toString(16);
    hex.push(part.length === 1 ? '0' + part : part);
  }
  return hex.join('');
}

function doGet(e) {
  try {
    var sheet = getFeedbackSheet_();
    var items = readAllFeedbackRows_(sheet);
    var version = computeSheetVersion_(items);
    var clientVersion = e && e.parameter && e.parameter.version ? String(e.parameter.version) : '';

    if (clientVersion && clientVersion === version) {
      return jsonOutput_({
        ok: true,
        unchanged: true,
        version: version,
      });
    }

    return jsonOutput_({
      ok: true,
      unchanged: false,
      version: version,
      items: items,
    });
  } catch (err) {
    return jsonOutput_({ ok: false, error: String(err) });
  }
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);

  try {
    var raw = e && e.postData ? e.postData.contents : '{}';
    var data = JSON.parse(raw);
    var action = String(data.action || 'create');

    if (action === 'syncRevenue') {
      return syncRevenueToSheet_(data);
    }

    var sheet = getFeedbackSheet_();

    if (action === 'markRead') {
      var markRow = findTargetRow_(sheet, data);
      if (markRow < 2) {
        return jsonOutput_({ ok: false, error: 'Không tìm thấy góp ý trong trang tính.' });
      }
      var colCount = Math.max(FEEDBACK_HEADERS.length, sheet.getLastColumn());
      sheet
        .getRange(markRow, 1, 1, colCount)
        .setBackground(data.read ? READ_ROW_COLOR : null);

      var markedItems = readAllFeedbackRows_(sheet);
      return jsonOutput_({
        ok: true,
        version: computeSheetVersion_(markedItems),
        items: markedItems,
      });
    }

    if (action === 'delete') {
      var deleteRow = findTargetRow_(sheet, data);
      if (deleteRow < 2) {
        return jsonOutput_({ ok: false, error: 'Không tìm thấy góp ý cần xóa.' });
      }
      // deleteRow tự động xóa hàng và đẩy toàn bộ các hàng phía dưới lên trên
      sheet.deleteRow(deleteRow);

      var remainingItems = readAllFeedbackRows_(sheet);
      return jsonOutput_({
        ok: true,
        version: computeSheetVersion_(remainingItems),
        items: remainingItems,
      });
    }

    if (action !== 'create') {
      return jsonOutput_({ ok: false, error: 'Thao tác không hợp lệ: ' + action });
    }

    sheet.appendRow([
      new Date(),
      String(data.fullName || '').trim(),
      String(data.email || '').trim(),
      String(data.message || '').trim(),
    ]);

    return jsonOutput_({ ok: true });
  } catch (err) {
    return jsonOutput_({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

function getRevenueSheet_() {
  var spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = spreadsheet.getSheetByName(REVENUE_SHEET_NAME);
  if (!sheet) {
    sheet = spreadsheet.insertSheet(REVENUE_SHEET_NAME);
  }
  return sheet;
}

function syncRevenueToSheet_(data) {
  var sheet = getRevenueSheet_();
  var rows = Array.isArray(data.orders) ? data.orders : [];
  var periodLabel = String(data.periodLabel || '').trim() || 'Tất cả thời gian';

  sheet.clearContents();
  sheet.clearFormats();

  sheet.getRange(1, 1, 1, REVENUE_HEADERS.length).setValues([REVENUE_HEADERS]);
  sheet
    .getRange(1, 1, 1, REVENUE_HEADERS.length)
    .setFontWeight('bold')
    .setBackground('#f2f3eb');

  var totalRevenue = 0;
  if (rows.length > 0) {
    var values = [];
    for (var i = 0; i < rows.length; i++) {
      var item = rows[i] || {};
      var amount = Number(item.totalAmount) || 0;
      totalRevenue += amount;
      values.push([
        String(item.shortCode || ''),
        String(item.formattedDate || ''),
        String(item.customerName || ''),
        String(item.phone || ''),
        String(item.itemsDetail || item.itemsSummary || ''),
        amount,
      ]);
    }

    sheet.getRange(2, 4, values.length, 1).setNumberFormat('@');
    sheet.getRange(2, 6, values.length, 1).setNumberFormat('#,##0 "₫"');
    sheet.getRange(2, 1, values.length, REVENUE_HEADERS.length).setValues(values);

    var summaryRow = values.length + 2;
    sheet.getRange(summaryRow, 1, 1, REVENUE_HEADERS.length).setValues([
      ['Tổng cộng', periodLabel, rows.length + ' đơn', '', '', totalRevenue],
    ]);
    sheet
      .getRange(summaryRow, 1, 1, REVENUE_HEADERS.length)
      .setFontWeight('bold')
      .setBackground('red')
      .setFontColor('#ffffff');
    sheet.getRange(summaryRow, 6).setNumberFormat('#,##0 "₫"');
  }

  return jsonOutput_({
    ok: true,
    sheet: REVENUE_SHEET_NAME,
    updatedCount: rows.length,
    totalRevenue: totalRevenue,
  });
}
