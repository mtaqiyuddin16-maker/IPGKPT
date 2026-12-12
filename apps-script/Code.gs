/**
 * TaHu Arkib USJ 7 — Backend Google Apps Script
 * =============================================
 * Backend untuk laman GitHub Pages: kandungan disimpan dalam fail
 * Google Drive "tahu-arkib-content.json", log masuk disahkan di sini.
 * Fail ini SELAMAT dimasukkan ke GitHub — tiada kata laluan di dalamnya.
 * Kata laluan disimpan dalam Script Properties (Settings > Script properties),
 * yang hanya boleh dilihat oleh pemilik akaun Google anda.
 *
 * CARA DEPLOY (sekali sahaja):
 * 1. Pergi ke https://script.google.com -> New project.
 *    Padam kandungan Code.gs asal, tampal keseluruhan fail ini, Save.
 * 2. Project Settings (ikon gear) -> Script properties, tambah:
 *      AUTH_USERNAME = IPGKPT
 *    (Pilihan hash: edit SETUP_PASSWORD dalam fungsi setupPasswordHash()
 *     di bawah, Run sekali, kemudian kosongkan semula nilai itu.)
 * 3. Google Drive: muat naik data/content.json daripada repo ini dan
 *    namakan semula kepada "tahu-arkib-content.json" (seed kandungan awal).
 *    Jika tiada, skrip akan mencipta fail kosong apabila pertama kali digunakan.
 * 4. Deploy -> New deployment -> Web app:
 *      Execute as: Me
 *      Who has access: Anyone
 *    Deploy dan benarkan kebenaran (Authorize).
 * 5. Salin URL Web App (.../exec) ke GAS_URL dalam public/app.js,
 *    kemudian commit & push (push.bat).
 *
 * Nota: sesi menggunakan satu token bersama (sesuai untuk blog seorang
 * penyunting). Log masuk baharu menggantikan token lama.
 */

var DATA_FILE_NAME = "tahu-arkib-content.json";

function props_() {
  return PropertiesService.getScriptProperties();
}

function getDataFile_() {
  var id = props_().getProperty("CONTENT_FILE_ID");
  if (id) {
    try {
      return DriveApp.getFileById(id);
    } catch (e) {
      // Fail lama telah dipadam — cipta semula di bawah
    }
  }
  var files = DriveApp.getFilesByName(DATA_FILE_NAME);
  var file = files.hasNext() ? files.next() : null;
  if (!file) {
    file = DriveApp.createFile(DATA_FILE_NAME, "{}", MimeType.PLAIN_TEXT);
  }
  props_().setProperty("CONTENT_FILE_ID", file.getId());
  return file;
}

function readContent_() {
  try {
    var text = getDataFile_().getBlob().getDataAsString() || "{}";
    var parsed = JSON.parse(text);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch (e) {
    return {};
  }
}

function writeContent_(content) {
  if (!content || typeof content !== "object") {
    throw new Error("Kandungan tidak sah.");
  }
  var clean = JSON.parse(JSON.stringify(content));
  var editor = String(clean.editor || "Penyunting").slice(0, 60);
  delete clean.editor;
  clean.meta = clean.meta || {};
  clean.meta.updatedAt = new Date().toISOString();
  clean.meta.updatedBy = editor;
  getDataFile_().setContent(JSON.stringify(clean, null, 2));
  return clean;
}

function sha256Hex_(text) {
  var bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(text));
  return bytes
    .map(function (b) {
      return ("0" + (b & 0xff).toString(16)).slice(-2);
    })
    .join("");
}

function checkPassword_(username, password) {
  var expectedUser = props_().getProperty("AUTH_USERNAME") || "IPGKPT";
  if (String(username || "").trim() !== expectedUser) return false;
  var hash = props_().getProperty("AUTH_PASSWORD_SHA256");
  if (hash) return sha256Hex_(password || "") === hash;
  var plain = props_().getProperty("AUTH_PASSWORD");
  return !!plain && String(password || "") === plain;
}

function sessionToken_() {
  return props_().getProperty("SESSION_TOKEN") || "";
}

function rotateToken_() {
  var token = Utilities.getUuid() + Utilities.getUuid();
  props_().setProperty("SESSION_TOKEN", token);
  return token;
}

function jsonOutput_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON
  );
}

function doGet(e) {
  var params = (e && e.parameter) || {};
  var action = params.action || "content";
  try {
    if (action === "content") {
      return jsonOutput_(readContent_());
    }
    if (action === "session") {
      var ok = !!(params.token && params.token === sessionToken_());
      return jsonOutput_({
        loggedIn: ok,
        username: ok ? props_().getProperty("AUTH_USERNAME") || "IPGKPT" : "",
      });
    }
    return jsonOutput_({ error: "unknown action" });
  } catch (err) {
    return jsonOutput_({ error: String((err && err.message) || err) });
  }
}

function doPost(e) {
  var data = {};
  try {
    data = JSON.parse((e && e.postData && e.postData.contents) || "{}");
  } catch (err) {
    return jsonOutput_({ error: "invalid json" });
  }
  var action = data.action || "";
  try {
    if (action === "login") {
      if (!checkPassword_(data.username, data.password)) {
        return jsonOutput_({ ok: false, error: "unauthorized" });
      }
      return jsonOutput_({ ok: true, token: rotateToken_() });
    }
    if (action === "logout") {
      if (data.token && data.token === sessionToken_()) rotateToken_();
      return jsonOutput_({ ok: true });
    }
    if (action === "save") {
      if (!data.token || data.token !== sessionToken_()) {
        return jsonOutput_({ ok: false, error: "unauthorized" });
      }
      var saved = writeContent_(data.content || {});
      return jsonOutput_({ ok: true, content: saved });
    }
    if (action === "content") {
      return jsonOutput_(readContent_());
    }
    return jsonOutput_({ error: "unknown action" });
  } catch (err) {
    return jsonOutput_({ error: String((err && err.message) || err) });
  }
}

/**
 * Pilihan (disyorkan): simpan hash kata laluan berbanding teks biasa.
 * 1. Isi SETUP_PASSWORD dengan kata laluan baharu anda.
 * 2. Run fungsi ini sekali daripada editor (Run > setupPasswordHash).
 * 3. Kosongkan semula SETUP_PASSWORD di bawah.
 */
function setupPasswordHash() {
  var SETUP_PASSWORD = "";
  if (!SETUP_PASSWORD || SETUP_PASSWORD.indexOf("ISI_") === 0) {
    throw new Error("Isi SETUP_PASSWORD dahulu di dalam Code.gs.");
  }
  props_().setProperty("AUTH_PASSWORD_SHA256", sha256Hex_(SETUP_PASSWORD));
  props_().deleteProperty("AUTH_PASSWORD");
}
