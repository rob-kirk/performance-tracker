/** @OnlyCurrentDoc */
// ^ Limits Google's permission request to this one Sheet (not all of Rob's spreadsheets).

// Performance Tracker — Google Sheet backup.
//
// Setup (once):
//   1. In the backup Google Sheet: Extensions → Apps Script. Delete what's there and paste this whole file.
//   2. Deploy → New deployment → type "Web app". Execute as: Me. Who has access: Anyone. Deploy.
//   3. Allow access when Google asks, then copy the "Web app" URL into the app (Settings → Google Sheet backup).
//
// The first phone that connects sets the passcode; every phone must then use the same passcode.
// Each person gets their own tab ("Rob", "Tawney"). Before each backup the previous copy is kept in
// "<name> (previous)", and Google Sheets' own version history keeps older ones.
// This file contains no passwords or personal data.

const PROFILES = ["Rob", "Tawney"];

function doGet() {
  return json_({ ok: true, app: "performance-tracker-sync", version: 1 });
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const req = JSON.parse(e.postData.contents);
    const code = String(req.code || "");
    if (code.length < 4) return json_({ ok: false, error: "The passcode must be at least 4 characters." });

    const props = PropertiesService.getScriptProperties();
    let pass = props.getProperty("PASSCODE");
    if (!pass) {
      props.setProperty("PASSCODE", code);
      pass = code;
    }
    if (code !== pass) {
      Utilities.sleep(1000); // slows down anyone guessing passcodes
      return json_({ ok: false, error: "Wrong passcode." });
    }
    if (PROFILES.indexOf(req.profile) < 0) return json_({ ok: false, error: "Unknown profile." });

    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(req.profile);
    const existing = sheet ? Math.max(sheet.getLastRow() - 1, 0) : 0;

    if (req.action === "ping") return json_({ ok: true, existing: existing });
    if (req.action === "pull") return json_({ ok: true, entries: readEntries_(sheet) });
    if (req.action === "push") {
      const rows = req.rows || [];
      const incoming = Math.max(rows.length - 1, 0);
      // Safety: don't let a phone with far fewer results wipe a bigger backup without asking.
      if (!req.force && existing >= 10 && incoming < existing * 0.5) {
        return json_({ ok: false, needsConfirm: true, existing: existing, incoming: incoming });
      }
      writeTab_(ss, req.profile, rows, existing);
      return json_({ ok: true, written: incoming, at: new Date().toISOString() });
    }
    return json_({ ok: false, error: "Unknown action." });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

function writeTab_(ss, name, rows, existing) {
  let sheet = ss.getSheetByName(name);
  if (sheet && existing > 0) {
    const prevName = name + " (previous)";
    const old = ss.getSheetByName(prevName);
    if (old) ss.deleteSheet(old);
    sheet.copyTo(ss).setName(prevName);
  }
  if (!sheet) sheet = ss.insertSheet(name, 0);
  sheet.clearContents();
  if (!rows.length) return;
  const width = rows[0].length;
  const safe = rows.map(function (r) {
    const out = [];
    for (let i = 0; i < width; i++) {
      let v = r[i] === undefined || r[i] === null ? "" : r[i];
      // Text that starts like a formula is stored as plain text.
      if (typeof v === "string" && /^[=+\-@]/.test(v)) v = "'" + v;
      out.push(v);
    }
    return out;
  });
  const range = sheet.getRange(1, 1, safe.length, width);
  range.setNumberFormat("@"); // keep "6:04" and dates exactly as written
  range.setValues(safe);
  sheet.setFrozenRows(1);
  sheet.getRange(1, 1, 1, width).setFontWeight("bold");
}

function readEntries_(sheet) {
  if (!sheet || sheet.getLastRow() < 2) return [];
  const values = sheet.getDataRange().getValues();
  const col = values[0].indexOf("data");
  if (col < 0) return [];
  const out = [];
  for (let i = 1; i < values.length; i++) {
    try {
      if (values[i][col]) out.push(JSON.parse(values[i][col]));
    } catch (err) {
      // skip a damaged row rather than failing the whole restore
    }
  }
  return out;
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
