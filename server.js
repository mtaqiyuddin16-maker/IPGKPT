"use strict";

/**
 * Pelayan blog "TAHU Arkib USJ 7".
 *
 * - Menyajikan laman web daripada folder /public
 * - Menyimpan kandungan dalam /data/content.json
 * - Membaca terbuka kepada semua; menyunting memerlukan log masuk
 * - Salinan sandaran automatik disimpan dalam /data/history
 */

const http = require("node:http");
const fs = require("node:fs/promises");
const path = require("node:path");
const os = require("node:os");
const crypto = require("node:crypto");
const fsSync = require("node:fs");

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || "0.0.0.0";
const ROOT = __dirname;
const PUBLIC_DIR = path.join(ROOT, "public");
const DATA_DIR = path.join(ROOT, "data");
const CONTENT_FILE = path.join(DATA_DIR, "content.json");
const HISTORY_DIR = path.join(DATA_DIR, "history");
const MAX_BODY_BYTES = 1024 * 1024; // 1 MB
const MAX_HISTORY_FILES = 40;

// Baca .env (jika ada) ke process.env — nilai sedia ada dalam persekitaran
// tidak ditimpa. Fail .env dilindungi .gitignore, jadi token/kata laluan
// tidak pernah masuk ke GitHub.
function loadEnvFile(forceKeys) {
  const force = new Set(forceKeys || []);
  try {
    const raw = fsSync.readFileSync(path.join(ROOT, ".env"), "utf8");
    raw.split(/\r?\n/).forEach((line) => {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) return;
      const eq = trimmed.indexOf("=");
      if (eq < 1) return;
      const key = trimmed.slice(0, eq).trim();
      let value = trimmed.slice(eq + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      if (force.has(key) || !(key in process.env) || !process.env[key]) process.env[key] = value;
    });
  } catch {
    // .env tiada — bergantung pada persekitaran / kata laluan sementara di bawah
  }
}
loadEnvFile();

// Akaun tunggal untuk menyunting blog. Kata laluan dibaca daripada .env
// supaya tidak tertanam dalam kod. FALLBACK apabila lupa kata laluan:
// padamkan baris AUTH_PASSWORD dalam .env kemudian mulakan semula pelayan —
// kata laluan sementara baharu akan dijana dan dicetak pada konsol pelayan.
const AUTH_USERNAME = process.env.AUTH_USERNAME || "IPGKPT";
let AUTH_PASSWORD = process.env.AUTH_PASSWORD || "";
if (!AUTH_PASSWORD) {
  AUTH_PASSWORD = crypto.randomBytes(9).toString("base64url");
  console.warn(`\n*** Kata laluan sementara log masuk blog (simpan sekarang): ${AUTH_PASSWORD}\n`);
}
const AI_SYSTEM_PROMPT =
  "Anda ialah TaHu CHATBOT, pembantu AI untuk blog TAHU Arkib USJ 7. Anda boleh menjawab SOALAN UMUM tentang apa sahaja — termasuk sejarah, sains, matematik, bahasa, kerja sekolah, kehidupan seharian dan topik lain — menggunakan pengetahuan am anda, dalam Bahasa Melayu yang mesra dan jelas. " +
  "Apabila soalan berkaitan kandungan blog ini dan konteks blog diberikan dalam mesej pengguna, gunakan konteks itu dan cadangkan halaman berkaitan dalam blog. Jika konteks yang diberikan tidak relevan dengan soalan, abaikan konteks itu dan jawab soalan secara umum. " +
  "Anda juga boleh membantu mencari maklumat dalam blog ini (kursus, minggu pembelajaran, artikel sejarah dan Takwim). Jangan mereka fakta dengan yakin jika tidak pasti; nyatakan batas pengetahuan anda. Gunakan senarai ringkas jika sesuai dan elakkan jawapan yang terlalu panjang. Jawab SEPENUHNYA dalam Bahasa Melayu tulen tanpa mencampur frasa Bahasa Inggeris.";
const aiAttempts = new Map();
function aiRateLimited(req) {
  const now = Date.now();
  const key = (req.socket && req.socket.remoteAddress) || "unknown";
  const rec = aiAttempts.get(key) || { count: 0, windowStart: now };
  if (now - rec.windowStart > 60000) {
    rec.count = 0;
    rec.windowStart = now;
  }
  rec.count += 1;
  aiAttempts.set(key, rec);
  return rec.count > 20;
}
const SESSION_SECRET = crypto.randomBytes(32).toString("hex");
const SESSION_COOKIE = "tahu_session";

function sessionToken() {
  return crypto.createHmac("sha256", SESSION_SECRET).update(AUTH_USERNAME).digest("hex");
}

function isAuthed(req) {
  const raw = req.headers.cookie || "";
  const pair = raw
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${SESSION_COOKIE}=`));
  if (!pair) return false;
  const value = pair.slice(SESSION_COOKIE.length + 1);
  try {
    return crypto.timingSafeEqual(Buffer.from(value), Buffer.from(sessionToken()));
  } catch {
    return false;
  }
}

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
  ".pdf": "application/pdf",
};

const EMPTY_CONTENT = {
  meta: {
    kicker: "Arkib komuniti",
    title: "TAHU Arkib USJ 7",
    lead: "Blog komuniti tentang perjalanan pendidikan di Malaysia.",
    yearSpan: "1816 — kini",
    updatedAt: new Date().toISOString(),
    updatedBy: "Pasukan Arkib",
  },
  pedagogiWeeks: [],
  inklusifWeeks: [],
  kurikulumWeeks: [],
  psikologiWeeks: [],
  kokurikulumWeeks: [],
  takwimEvents: [],
  takwimSubEvents: [],
  diaries: { taqi: [], huzaifa: [] },
  groups: [{ slug: "kumpulan-1", name: "Kumpulan TaHu", entries: [] }],
  eras: [],
  articles: [],
  biodata: [
    {
      name: "Nama Anda",
      role: "Penyunting blog",
      location: "Malaysia",
      email: "nama@contoh.com",
      phone: "+60 12-345 6789",
      education: "Tulis latar belakang pendidikan anda",
      interests: "Sejarah pendidikan, dasar bahasa, teknologi pembelajaran",
      bio: "Tulis biodata ringkas tentang diri anda di sini.",
      quote: "Pendidikan ialah warisan yang paling berharga.",
      image: "",
      imageAlt: "",
      imageCredit: "",
      imageSource: "",
    },
    {
      name: "Nama Rakan",
      role: "Penyumbang blog",
      location: "Malaysia",
      email: "rakan@contoh.com",
      phone: "+60 12-345 6789",
      education: "Tulis latar belakang pendidikan",
      interests: "Sejarah, penulisan, pendidikan",
      bio: "Tulis biodata ringkas rakan anda di sini.",
      quote: "Berkongsi ilmu, melestarikan sejarah.",
      image: "",
      imageAlt: "",
      imageCredit: "",
      imageSource: "",
    },
  ],
};

/* ------------------------------------------------------------------ */
/* Utiliti                                                             */
/* ------------------------------------------------------------------ */

function sendJSON(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  });
  res.end(body);
}

function text(value, maxLength) {
  if (typeof value !== "string") return "";
  return value.replace(/\r\n/g, "\n").replace(/\u0000/g, "").trim().slice(0, maxLength);
}

function cleanId(value) {
  const id = typeof value === "string" ? value.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 80) : "";
  return id || `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

const PAGE_ROUTES = new Set([
  "/kursus",
  "/kursus/",
  "/kursus/sejarah-pendidikan-malaysia",
  "/kursus/sejarah-pendidikan-malaysia/",
  "/kursus/pedagogi-sekolah-rendah",
  "/kursus/pedagogi-sekolah-rendah/",
  "/kursus/pengajian-pendidikan-inklusif",
  "/kursus/pengajian-pendidikan-inklusif/",
  "/kursus/kurikulum-sekolah-rendah",
  "/kursus/kurikulum-sekolah-rendah/",
  "/kursus/psikologi-pendidikan",
  "/kursus/psikologi-pendidikan/",
  "/kursus/pengurusan-kokurikulum",
  "/kursus/pengurusan-kokurikulum/",
  "/takwim",
  "/takwim/",
  "/log-in",
  "/log-in/",
  "/individu/taqi",
  "/individu/taqi/",
  "/individu/huzaifa",
  "/individu/huzaifa/",
  "/kumpulan/kumpulan-1",
  "/kumpulan/kumpulan-1/",
  "/game",
  "/game/",
]);

function courseName(value) {
  return value === "pedagogi" || value === "kurikulum" || value === "psikologi" || value === "kokurikulum" ? value : "sejarah";
}

function imageUrl(value) {
  const url = text(value, 800);
  if (!url) return "";
  if (url.startsWith("/") && !url.startsWith("//")) return url;
  if (/^https?:\/\/[^\s<>"']+$/i.test(url)) return url;
  return "";
}

function cleanTextTree(value, depth = 0) {
  if (typeof value === "string") return text(value, 2000);
  if (depth >= 3 || !value || typeof value !== "object") return undefined;
  if (Array.isArray(value)) {
    return value
      .slice(0, 20)
      .map((item) => cleanTextTree(item, depth + 1))
      .filter((item) => item !== undefined);
  }
  const out = {};
  for (const [key, item] of Object.entries(value).slice(0, 40)) {
    const cleaned = cleanTextTree(item, depth + 1);
    if (cleaned !== undefined) out[key] = cleaned;
  }
  return out;
}

function cleanEvents(value) {
  const list = Array.isArray(value) ? value.slice(0, 100) : [];
  const isoDate = (v) => {
    const s = text(v, 20);
    return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : "";
  };
  return list
    .map((event) => ({
      start: isoDate(event && event.start),
      end: isoDate(event && event.end) || isoDate(event && event.start),
      title: text(event && event.title, 200),
      code: text(event && event.code, 60),
      note: text(event && event.note, 600),
      kind: text(event && event.kind, 30),
    }))
    .filter((event) => event.start && event.title);
}

function cleanDiaryEntries(value) {
  const list = Array.isArray(value) ? value.slice(0, 200) : [];
  return list
    .map((entry) => ({
      id: cleanId(entry && entry.id),
      date: /^\d{4}-\d{2}-\d{2}$/.test(text(entry && entry.date, 20)) ? text(entry && entry.date, 20) : "",
      title: text(entry && entry.title, 200),
      text: text(entry && entry.text, 5000),
      pdf: imageUrl(entry && entry.pdf),
      image: imageUrl(entry && entry.image),
      video: imageUrl(entry && entry.video),
    }))
    .filter((entry) => entry.date && entry.text);
}

function cleanDiaries(value) {
  const out = {};
  if (value && typeof value === "object" && !Array.isArray(value)) {
    Object.entries(value)
      .slice(0, 30)
      .forEach(([slug, list]) => {
        const cleanSlug = slug.toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 40);
        if (cleanSlug) out[cleanSlug] = cleanDiaryEntries(list);
      });
  }
  return out;
}

function cleanGroups(value) {
  const list = Array.isArray(value) ? value.slice(0, 50) : [];
  return list.map((group) => ({
    slug: text(group && group.slug, 40).toLowerCase().replace(/[^a-z0-9-]/g, "") || "kumpulan",
    name: text(group && group.name, 120),
    entries: cleanDiaryEntries(group && group.entries),
  }));
}

function cleanWeeks(value) {
  const list = Array.isArray(value) ? value.slice(0, 20) : [];
  return list.map((week, index) => {
    const num = Number(week && week.week);
    return {
      week: Number.isFinite(num) ? Math.min(52, Math.max(1, Math.round(num))) : index + 1,
      title: text(week && week.title, 200),
      details: text(week && week.details, 800),
      file: imageUrl(week && week.file),
      fileLabel: text(week && week.fileLabel, 100),
      mindmap: imageUrl(week && week.mindmap),
      mindmapCaption: text(week && week.mindmapCaption, 200),
      video: imageUrl(week && week.video),
      slides: imageUrl(week && week.slides),
      quizCount: Math.min(100, Math.max(1, Math.round(Number(week && week.quizCount) || 10))),
      galleryTitle: text(week && week.galleryTitle, 200),
      gallery: (Array.isArray(week && week.gallery) ? week.gallery : [])
        .slice(0, 12)
        .map((item) => ({
          src: imageUrl(item && item.src),
          caption: text(item && item.caption, 200),
          alt: text(item && item.alt, 300),
        }))
        .filter((item) => item.src),
      explain: (Array.isArray(week && week.explain) ? week.explain : []).slice(0, 6).map((item) => ({
        heading: text(item && item.heading, 200),
        body: text(item && item.body, 1500),
      })),
      quiz: (Array.isArray(week && week.quiz) ? week.quiz : []).slice(0, 100).map((item) => {
        const opts = (Array.isArray(item && item.o) ? item.o : []).slice(0, 4).map((opt) => text(opt, 200));
        const rawAnswer = Number(item && item.a);
        const answer = Number.isFinite(rawAnswer) ? Math.min(3, Math.max(0, Math.round(rawAnswer))) : 0;
        return {
          q: text(item && item.q, 400),
          o: opts,
          a: opts.length ? Math.min(answer, opts.length - 1) : 0,
          x: text(item && item.x, 400),
        };
      }),
    };
  });
}

function normalizeContent(input, editor) {
  const source = input && typeof input === "object" ? input : {};
  const meta = source.meta && typeof source.meta === "object" ? source.meta : {};
  const biodata = Array.isArray(source.biodata)
    ? source.biodata.slice(0, 8)
    : source.biodata && typeof source.biodata === "object"
      ? [source.biodata]
      : [];
  const eras = Array.isArray(source.eras) ? source.eras.slice(0, 200) : [];
  const articles = Array.isArray(source.articles) ? source.articles.slice(0, 200) : [];
  const pedagogiWeeks = cleanWeeks(source.pedagogiWeeks);
  const inklusifWeeks = cleanWeeks(source.inklusifWeeks);
  const kurikulumWeeks = cleanWeeks(source.kurikulumWeeks);
  const psikologiWeeks = cleanWeeks(source.psikologiWeeks);
  const kokurikulumWeeks = cleanWeeks(source.kokurikulumWeeks);
  const takwimEvents = cleanEvents(source.takwimEvents);
  const takwimSubEvents = cleanEvents(source.takwimSubEvents);
  const diaries = cleanDiaries(source.diaries);
  if (!Array.isArray(diaries.taqi)) diaries.taqi = [];
  if (!Array.isArray(diaries.huzaifa)) diaries.huzaifa = [];
  const groups = cleanGroups(source.groups);
  if (!groups.some((group) => group.slug === "kumpulan-1")) {
    groups.unshift({ slug: "kumpulan-1", name: "Kumpulan TaHu", entries: [] });
  }

  return {
    meta: {
      kicker: text(meta.kicker, 120) || "Arkib komuniti",
      title: text(meta.title, 160) || "TAHU Arkib USJ 7",
      lead: text(meta.lead, 1200),
      yearSpan: text(meta.yearSpan, 60) || "1816 — kini",
      updatedAt: new Date().toISOString(),
      updatedBy: text(editor, 60) || text(meta.updatedBy, 60) || "Penyunting tanpa nama",
      pages: cleanTextTree(meta.pages) || {},
    },
    biodata: biodata.map((person) => ({
      name: text(person && person.name, 120),
      role: text(person && person.role, 120),
      location: text(person && person.location, 120),
      email: text(person && person.email, 160),
      phone: text(person && person.phone, 60),
      education: text(person && person.education, 240),
      interests: text(person && person.interests, 300),
      bio: text(person && person.bio, 3000),
      quote: text(person && person.quote, 300),
      image: imageUrl(person && person.image),
      imageAlt: text(person && person.imageAlt, 200),
      imageCredit: text(person && person.imageCredit, 200),
      imageSource: imageUrl(person && person.imageSource),
    })),
    eras: eras.map((era) => ({
      id: cleanId(era && era.id),
      course: "sejarah",
      year: text(era && era.year, 80),
      title: text(era && era.title, 200),
      text: text(era && era.text, 5000),
      image: imageUrl(era && era.image),
      imageAlt: text(era && era.imageAlt, 200),
      imageCredit: text(era && era.imageCredit, 200),
      imageSource: imageUrl(era && era.imageSource),
    })),
    articles: articles.map((article) => ({
      id: cleanId(article && article.id),
      course: courseName(article && article.course),
      category: text(article && article.category, 60),
      year: text(article && article.year, 40),
      title: text(article && article.title, 200),
      excerpt: text(article && article.excerpt, 500),
      body: text(article && article.body, 30000),
      image: imageUrl(article && article.image),
      imageAlt: text(article && article.imageAlt, 200),
      imageCredit: text(article && article.imageCredit, 200),
      imageSource: imageUrl(article && article.imageSource),
    })),
    pedagogiWeeks,
    inklusifWeeks,
    kurikulumWeeks,
    psikologiWeeks,
    kokurikulumWeeks,
    takwimEvents,
    takwimSubEvents,
    diaries,
    groups,
  };
}

async function readContent() {
  try {
    const raw = await fs.readFile(CONTENT_FILE, "utf8");
    return JSON.parse(raw);
  } catch (error) {
    if (error.code !== "ENOENT") {
      console.error("Gagal membaca content.json:", error.message);
    }
    return structuredClone(EMPTY_CONTENT);
  }
}

async function writeContent(content) {
  await fs.mkdir(DATA_DIR, { recursive: true });
  const tempFile = `${CONTENT_FILE}.${process.pid}.tmp`;
  await fs.writeFile(tempFile, `${JSON.stringify(content, null, 2)}\n`, "utf8");
  try {
    await fs.rename(tempFile, CONTENT_FILE);
  } catch {
    await fs.writeFile(CONTENT_FILE, `${JSON.stringify(content, null, 2)}\n`, "utf8");
    await fs.unlink(tempFile).catch(() => {});
  }
  // Cermin snapshot statik untuk GitHub Pages (read-only tanpa pelayan API)
  try {
    const mirrorDir = path.join(PUBLIC_DIR, "data");
    await fs.mkdir(mirrorDir, { recursive: true });
    await fs.writeFile(path.join(mirrorDir, "content.json"), `${JSON.stringify(content, null, 2)}\n`, "utf8");
  } catch {
    // Abaikan — simpanan utama tetap berjaya
  }
}

async function backupContent() {
  try {
    const current = await fs.readFile(CONTENT_FILE, "utf8");
    await fs.mkdir(HISTORY_DIR, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    await fs.writeFile(path.join(HISTORY_DIR, `content-${stamp}.json`), current, "utf8");

    const files = (await fs.readdir(HISTORY_DIR))
      .filter((name) => name.endsWith(".json"))
      .sort()
      .reverse();
    await Promise.all(
      files.slice(MAX_HISTORY_FILES).map((name) =>
        fs.unlink(path.join(HISTORY_DIR, name)).catch(() => {})
      )
    );
  } catch (error) {
    if (error.code !== "ENOENT") {
      console.warn("Sandaran gagal:", error.message);
    }
  }
}

function readRequestBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];

    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(Object.assign(new Error("Kandungan terlalu besar (had 1 MB)."), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });

    req.on("end", () => {
      try {
        const raw = Buffer.concat(chunks).toString("utf8");
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(Object.assign(new Error("Format JSON tidak sah."), { status: 400 }));
      }
    });

    req.on("error", reject);
  });
}

async function serveStatic(req, res, pathname) {
  let relative = pathname;
  const weekRoute = /^\/kursus\/(pedagogi-sekolah-rendah|pengajian-pendidikan-inklusif|kurikulum-sekolah-rendah|psikologi-pendidikan|pengurusan-kokurikulum)\/minggu-\d{1,2}\/?$/.test(pathname);
  const diaryRoute = /^\/(individu|kumpulan)\/[a-z0-9-]+\/?$/.test(pathname);
  if (relative === "/" || PAGE_ROUTES.has(pathname) || weekRoute || diaryRoute) relative = "/index.html";

  const safePath = path.normalize(decodeURIComponent(relative)).replace(/^([/\\])+/, "");
  const filePath = path.join(PUBLIC_DIR, safePath);

  if (!filePath.startsWith(PUBLIC_DIR + path.sep) && filePath !== PUBLIC_DIR) {
    res.writeHead(403, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Akses ditolak.");
    return;
  }

  try {
    const stat = await fs.stat(filePath);
    if (stat.isDirectory()) throw Object.assign(new Error("Not a file"), { code: "ENOENT" });

    const ext = path.extname(filePath).toLowerCase();
    const headers = {
      "Content-Type": MIME_TYPES[ext] || "application/octet-stream",
      "Content-Length": stat.size,
      "Cache-Control": "no-cache",
      "X-Content-Type-Options": "nosniff",
    };

    res.writeHead(200, headers);
    if (req.method === "HEAD") {
      res.end();
      return;
    }
    const data = await fs.readFile(filePath);
    res.end(data);
  } catch (error) {
    if (error.code === "ENOENT") {
      res.writeHead(404, { "Content-Type": "text/html; charset=utf-8" });
      res.end(
        "<!doctype html><html lang='ms'><meta charset='utf-8'><title>404</title>" +
          "<body style='font-family:sans-serif;background:#f5efe2;color:#17251e;padding:48px'>" +
          "<h1>Halaman tidak ditemui</h1><p><a href='/'>Kembali ke laman utama</a></p></body></html>"
      );
      return;
    }
    console.error("Ralat static:", error);
    res.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Ralat pelayan.");
  }
}

/* ------------------------------------------------------------------ */
/* Pelayan                                                             */
/* ------------------------------------------------------------------ */

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
  const pathname = url.pathname;

  try {
    if (pathname === "/api/login") {
      if (req.method !== "POST") {
        sendJSON(res, 405, { error: "Kaedah tidak dibenarkan." });
        return;
      }
      const body = await readRequestBody(req);
      if (text(body.username, 60) === AUTH_USERNAME && text(body.password, 60) === AUTH_PASSWORD) {
        res.setHeader(
          "Set-Cookie",
          `${SESSION_COOKIE}=${sessionToken()}; HttpOnly; Path=/; SameSite=Lax; Max-Age=2592000`
        );
        sendJSON(res, 200, { ok: true, username: AUTH_USERNAME });
        return;
      }
      sendJSON(res, 401, { error: "Username atau kata laluan tidak betul." });
      return;
    }

    if (pathname === "/api/session") {
      const loggedIn = isAuthed(req);
      sendJSON(res, 200, { loggedIn, username: loggedIn ? AUTH_USERNAME : "" });
      return;
    }

    if (pathname === "/api/logout") {
      if (req.method !== "POST") {
        sendJSON(res, 405, { error: "Kaedah tidak dibenarkan." });
        return;
      }
      res.setHeader(
        "Set-Cookie",
        `${SESSION_COOKIE}=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0`
      );
      sendJSON(res, 200, { ok: true });
      return;
    }

    if (pathname === "/api/ai-chat") {
      if (req.method !== "POST") {
        sendJSON(res, 405, { error: "Kaedah tidak dibenarkan." });
        return;
      }
      // Baca semula kunci/model dari .env setiap permintaan supaya kunci
      // baharu berfungsi tanpa perlu mulakan semula pelayan.
      loadEnvFile(["NVIDIA_API_KEY", "NVIDIA_MODEL"]);
      const apiKey = process.env.NVIDIA_API_KEY || "";
      if (!apiKey) {
        sendJSON(res, 503, { error: "AI belum dikonfigurasi." });
        return;
      }
      if (aiRateLimited(req)) {
        sendJSON(res, 429, { error: "Terlalu banyak permintaan AI. Cuba lagi sebentar lagi." });
        return;
      }
      const body = await readRequestBody(req);
      const messages = [{ role: "system", content: AI_SYSTEM_PROMPT }];
      const rawMessages = Array.isArray(body.messages) ? body.messages.slice(-10) : [];
      rawMessages.forEach((m) => {
        if (m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string" && m.content.trim()) {
          messages.push({ role: m.role, content: m.content.slice(0, 2000) });
        }
      });
      if (messages.length < 2) {
        sendJSON(res, 400, { error: "Tiada mesej pengguna." });
        return;
      }
      const primaryModel = process.env.NVIDIA_MODEL || "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning";
      const models = [...new Set([primaryModel, "nvidia/nemotron-3.5-lightning-30b-a3b"])];
      let answerText = "";
      for (const model of models) {
        try {
          const upstream = await fetch("https://integrate.api.nvidia.com/v1/chat/completions", {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
            body: JSON.stringify({
              model,
              messages,
              max_tokens: 2048,
              temperature: 0.7,
            }),
            signal: AbortSignal.timeout(45000),
          });
          const data = await upstream.json().catch(() => ({}));
          const rawText =
            data && data.choices && data.choices[0] && data.choices[0].message
              ? String(data.choices[0].message.content || "").trim()
              : "";
          answerText = rawText.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
          if (upstream.ok && answerText) break;
          if (upstream.status !== 404 && upstream.status !== 410) break;
        } catch {
          answerText = "";
          break;
        }
      }
      if (!answerText) {
        sendJSON(res, 502, { error: "AI tidak tersedia sekarang." });
        return;
      }
      sendJSON(res, 200, { ok: true, text: answerText });
      return;
    }

    if (pathname === "/api/content") {
      if (req.method === "GET" || req.method === "HEAD") {
        const content = await readContent();
        if (req.method === "HEAD") {
          res.writeHead(200, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
          res.end();
          return;
        }
        sendJSON(res, 200, content);
        return;
      }

      if (req.method === "PUT" || req.method === "POST") {
        if (!isAuthed(req)) {
          sendJSON(res, 401, { error: "Sila log masuk dahulu untuk menyunting." });
          return;
        }
        const origin = req.headers.origin;
        if (origin) {
          try {
            if (new URL(origin).host !== req.headers.host) {
              sendJSON(res, 403, { error: "Asal permintaan tidak dibenarkan." });
              return;
            }
          } catch {
            sendJSON(res, 403, { error: "Asal permintaan tidak sah." });
            return;
          }
        }

        const contentType = req.headers["content-type"] || "";
        if (!contentType.toLowerCase().includes("application/json")) {
          sendJSON(res, 415, { error: "Kandungan mesti dihantar sebagai application/json." });
          return;
        }

        const body = await readRequestBody(req);
        const editor =
          text(body.editor, 60) ||
          text(req.headers["x-editor-name"], 60) ||
          "Penyunting tanpa nama";

        await backupContent();
        const clean = normalizeContent(body, editor);
        await writeContent(clean);

        console.log(
          `[${new Date().toLocaleString("ms-MY")}] Disimpan oleh ${clean.meta.updatedBy} ` +
            `(${clean.eras.length} era, ${clean.articles.length} artikel)`
        );
        sendJSON(res, 200, clean);
        return;
      }

      res.writeHead(405, { Allow: "GET, HEAD, PUT, POST", "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "Kaedah tidak dibenarkan." }));
      return;
    }

    if (pathname === "/api/health") {
      sendJSON(res, 200, { ok: true, time: new Date().toISOString() });
      return;
    }

    if (req.method !== "GET" && req.method !== "HEAD") {
      res.writeHead(405, { Allow: "GET, HEAD" });
      res.end("Kaedah tidak dibenarkan.");
      return;
    }

    await serveStatic(req, res, pathname);
  } catch (error) {
    console.error("Ralat permintaan:", error);
    const status = error.status || 500;
    sendJSON(res, status, { error: error.message || "Ralat pelayan." });
  }
});

async function start() {
  await fs.mkdir(PUBLIC_DIR, { recursive: true });
  await fs.mkdir(DATA_DIR, { recursive: true });

  try {
    await fs.access(CONTENT_FILE);
  } catch {
    await writeContent(structuredClone(EMPTY_CONTENT));
  }

  server.listen(PORT, HOST, () => {
    const addresses = ["http://localhost:" + PORT];
    for (const interfaces of Object.values(os.networkInterfaces())) {
      for (const info of interfaces || []) {
        if (info.family === "IPv4" && !info.internal) {
          addresses.push(`http://${info.address}:${PORT}`);
        }
      }
    }

    console.log("");
    console.log("  SEJARAH PENDIDIKAN MALAYSIA — blog komuniti");
    console.log("  ------------------------------------------");
    console.log("  Buka pautan ini:");
    for (const address of addresses) console.log("    " + address);
    console.log("");
    console.log("  Kongsi pautan rangkaian dengan orang lain di Wi-Fi yang sama.");
    console.log("  Tekan Ctrl+C untuk berhenti.");
    console.log("");
  });
}

server.on("error", (error) => {
  if (error.code === "EADDRINUSE") {
    console.error(`Port ${PORT} sudah digunakan. Cuba: set PORT=3001 && node server.js`);
    process.exit(1);
  }
  throw error;
});

start().catch((error) => {
  console.error("Pelayan gagal dimulakan:", error);
  process.exit(1);
});
