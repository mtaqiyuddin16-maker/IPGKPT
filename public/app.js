"use strict";

(() => {
  const API = "/api/content";
  // Backend Google Apps Script (apps-script/Code.gs) untuk GitHub Pages.
  // Tampal URL Web App (.../exec) di GAS_URL selepas deploy — biarkan kosong
  // untuk menggunakan snapshot statik sahaja (read-only di Pages).
  const GAS_URL = "https://script.google.com/macros/s/AKfycbwenUQVU9l8GJ2uTcLDBYYFWx10yBuqJeou_fdmPWQHZpNN0g-ljvdMbUGK-AlcFXpt/exec";
  const IS_PAGES = window.location.hostname.endsWith("github.io");
  const GAS_MODE = IS_PAGES && Boolean(GAS_URL);
  const EDITOR_KEY = "spm:editorName";

  const RAW_PATH = window.location.pathname;
  const PUBLIC_IDX = RAW_PATH.indexOf("/public/");
  const SITE_PREFIX = PUBLIC_IDX >= 0 ? RAW_PATH.slice(0, PUBLIC_IDX + 7) : "";
  const PATH = (PUBLIC_IDX >= 0 ? RAW_PATH.slice(PUBLIC_IDX + 7) : RAW_PATH).replace(/\/+$/, "") || "/";
  const WEEK_MATCH = PATH.match(
    /^\/kursus\/(pedagogi-sekolah-rendah|pengajian-pendidikan-inklusif|kurikulum-sekolah-rendah|psikologi-pendidikan|pengurusan-kokurikulum)\/minggu-(\d{1,2})$/
  );
  const WEEK_COURSE = WEEK_MATCH
    ? WEEK_MATCH[1].startsWith("pengajian")
      ? "inklusif"
      : WEEK_MATCH[1].startsWith("kurikulum")
        ? "kurikulum"
        : WEEK_MATCH[1].startsWith("psikologi")
          ? "psikologi"
          : WEEK_MATCH[1].startsWith("pengurusan")
            ? "kokurikulum"
            : "pedagogi"
    : null;
  const WEEK = WEEK_MATCH ? Number(WEEK_MATCH[2]) : null;
  const WEEK_CFG =
    WEEK_COURSE === "kokurikulum"
      ? {
          key: "kokurikulumWeeks",
          base: "/kursus/pengurusan-kokurikulum",
          name: "Pengurusan Kokurikulum",
          code: "MPU7011",
          anchor: "minggu-kokurikulum",
        }
      : WEEK_COURSE === "psikologi"
      ? {
          key: "psikologiWeeks",
          base: "/kursus/psikologi-pendidikan",
          name: "Psikologi Pendidikan",
          code: "EDUP7023",
          anchor: "minggu-psikologi",
        }
      : WEEK_COURSE === "kurikulum"
      ? {
          key: "kurikulumWeeks",
          base: "/kursus/kurikulum-sekolah-rendah",
          name: "Kurikulum Sekolah Rendah",
          code: "PSRK7013",
          anchor: "minggu-kurikulum",
        }
      : WEEK_COURSE === "inklusif"
      ? {
          key: "inklusifWeeks",
          base: "/kursus/pengajian-pendidikan-inklusif",
          name: "Pengajian Pendidikan Inklusif",
          code: "PKUK7043",
          anchor: "minggu-inklusif",
        }
      : {
          key: "pedagogiWeeks",
          base: "/kursus/pedagogi-sekolah-rendah",
          name: "Pedagogi Sekolah Rendah",
          code: "PSRP7023",
          anchor: "minggu-pedagogi",
        };
  const DIARY_MATCH = PATH.match(/^\/(individu|kumpulan)\/([a-z0-9-]+)$/);
  const DIARY_CFG = DIARY_MATCH
    ? { type: DIARY_MATCH[1], slug: DIARY_MATCH[2], base: `/${DIARY_MATCH[1]}/${DIARY_MATCH[2]}` }
    : null;
  const PAGE = WEEK_MATCH
    ? "minggu"
    : PATH === "/kursus"
      ? "courses"
      : PATH.startsWith("/kursus/pedagogi-sekolah-rendah")
        ? "pedagogi"
        : PATH.startsWith("/kursus/pengajian-pendidikan-inklusif")
          ? "inklusif"
          : PATH.startsWith("/kursus/kurikulum-sekolah-rendah")
            ? "kurikulum"
            : PATH.startsWith("/kursus/psikologi-pendidikan")
              ? "psikologi"
              : PATH.startsWith("/kursus/pengurusan-kokurikulum")
                ? "kokurikulum"
                : PATH.startsWith("/kursus/sejarah-pendidikan-malaysia")
            ? "sejarah"
            : PATH.startsWith("/game")
              ? "game"
              : PATH.startsWith("/takwim")
              ? "takwim"
              : DIARY_MATCH
                ? "diary"
                : PATH.startsWith("/log-in")
                ? "login"
                : "home";

  function courseOf(item) {
    return item && (item.course === "pedagogi" || item.course === "kurikulum" || item.course === "psikologi" || item.course === "kokurikulum") ? item.course : "sejarah";
  }

  function readEditorName() {
    try {
      return localStorage.getItem(EDITOR_KEY) || "";
    } catch {
      return "";
    }
  }

  function persistEditorName(name) {
    try {
      localStorage.setItem(EDITOR_KEY, name);
    } catch {
      // localStorage mungkin disekat; abaikan.
    }
  }

  function clone(value) {
    if (typeof structuredClone === "function") return structuredClone(value);
    return JSON.parse(JSON.stringify(value));
  }

  const state = {
    server: null,
    draft: null,
    editing: false,
    dirty: false,
    saving: false,
    modalId: null,
    lastFocus: null,
    editorName: readEditorName(),
    loggedIn: false,
    username: "",
  };

  const els = {
    header: document.getElementById("site-header"),
    heroKicker: document.getElementById("hero-kicker"),
    heroTitle: document.getElementById("hero-title"),
    heroLead: document.getElementById("hero-lead"),
    updatedLine: document.getElementById("updated-line"),
    heroSpan: document.getElementById("hero-span"),
    heroStats: document.getElementById("hero-stats"),
    timeline: document.getElementById("timeline"),
    articles: document.getElementById("articles"),
    pedagogiArticles: document.getElementById("pedagogi-articles"),
    kurikulumArticles: document.getElementById("kurikulum-articles"),
    psikologiArticles: document.getElementById("psikologi-articles"),
    kokurikulumArticles: document.getElementById("kokurikulum-articles"),
    weekMenuList: document.getElementById("kursus-minggu-list"),
    calendar2027: document.getElementById("calendar-2027"),
    calPrev: document.getElementById("cal-prev"),
    calNext: document.getElementById("cal-next"),
    calCounter: document.getElementById("cal-counter"),
    calInfoTitle: document.getElementById("cal-info-title"),
    calInfoBody: document.getElementById("cal-info-body"),
    takwimEventsList: document.getElementById("takwim-events"),
    inklusifWeekMenuList: document.getElementById("inklusif-minggu-list"),
    kurikulumWeekMenuList: document.getElementById("kurikulum-minggu-list"),
    weekMedia: document.getElementById("week-media"),
    weekMindmapWrap: document.getElementById("week-mindmap-wrap"),
    weekMindmap: document.getElementById("week-mindmap"),
    weekMindmapCaption: document.getElementById("week-mindmap-caption"),
    weekVideo: document.getElementById("week-video"),
    weekMediaActions: document.getElementById("week-media-actions"),
    weekSlidesLink: document.getElementById("week-slides-link"),
    weekGallery: document.getElementById("week-gallery"),
    psikologiWeekMenuList: document.getElementById("psikologi-minggu-list"),
    kokurikulumWeekMenuList: document.getElementById("kokurikulum-minggu-list"),
    weekBreadcrumb: document.getElementById("week-breadcrumb"),
    weekAll: document.getElementById("week-all"),
    weekEyebrow: document.getElementById("week-eyebrow"),
    weekTitle: document.getElementById("week-title"),
    weekDetails: document.getElementById("week-details"),
    weekFileBox: document.getElementById("week-file-box"),
    weekFileLabel: document.getElementById("week-file-label"),
    weekPdfView: document.getElementById("week-pdf-view"),
    weekPdfDownload: document.getElementById("week-pdf-download"),
    weekPdfFrame: document.getElementById("week-pdf-frame"),
    weekNoFile: document.getElementById("week-no-file"),
    weekExplain: document.getElementById("minggu1-penerangan"),
    weekExplainContent: document.getElementById("week-explain-content"),
    weekQuiz: document.getElementById("week-quiz"),
    weekQuizTitle: document.getElementById("week-quiz-title"),
    weekQuizText: document.getElementById("week-quiz-text"),
    weekQuizStartBtn: document.getElementById("week-quiz-start-btn"),
    weekQuizIntro: document.getElementById("week-quiz-intro"),
    weekQuizQuestionScreen: document.getElementById("week-quiz-question-screen"),
    weekQuizResultScreen: document.getElementById("week-quiz-result-screen"),
    weekQuizQNum: document.getElementById("week-quiz-qcur"),
    weekQuizQTotal: document.getElementById("week-quiz-qtotal"),
    weekQuizQuestion: document.getElementById("week-quiz-question"),
    weekQuizOptions: document.getElementById("week-quiz-options"),
    weekQuizTime: document.getElementById("week-quiz-time"),
    weekQuizTimerFill: document.getElementById("week-quiz-timer-fill"),
    weekQuizFeedback: document.getElementById("week-quiz-feedback"),
    weekQuizScore: document.getElementById("week-quiz-score"),
    weekQuizResultTitle: document.getElementById("week-quiz-result-title"),
    weekQuizResultMsg: document.getElementById("week-quiz-result-msg"),
    weekQuizRestartBtn: document.getElementById("week-quiz-restart-btn"),
    weekQuizCloseBtn: document.getElementById("week-quiz-close-btn"),
    weekPrev: document.getElementById("week-prev"),
    weekNext: document.getElementById("week-next"),
    courseSejarahEras: document.getElementById("course-sejarah-eras"),
    courseSejarahArticles: document.getElementById("course-sejarah-articles"),
    coursePedagogiTopics: document.getElementById("course-pedagogi-topics"),
    biodata: document.getElementById("biodata-card"),
    editBtn: document.getElementById("edit-btn"),
    editBtnLabel: document.getElementById("edit-btn-label"),
    loginLink: document.getElementById("login-link"),
    mobileLoginLink: document.getElementById("mobile-login-link"),
    loginForm: document.getElementById("login-form"),
    loginUsername: document.getElementById("login-username"),
    loginPassword: document.getElementById("login-password"),
    loginError: document.getElementById("login-error"),
    diaryEyebrow: document.getElementById("diary-eyebrow"),
    diaryTitle: document.getElementById("diary-title"),
    diaryLead: document.getElementById("diary-lead"),
    diaryEntries: document.getElementById("diary-entries"),
    diaryAddWrap: document.getElementById("diary-add-wrap"),
    diaryForm: document.getElementById("diary-form"),
    diaryDate: document.getElementById("diary-date"),
    diaryEntryTitle: document.getElementById("diary-entry-title"),
    diaryText: document.getElementById("diary-text"),
    diaryPdf: document.getElementById("diary-pdf"),
    diaryImage: document.getElementById("diary-image"),
    diaryVideo: document.getElementById("diary-video"),
    diaryError: document.getElementById("diary-error"),
    chatToggle: document.getElementById("chat-toggle"),
    chatPanel: document.getElementById("chat-panel"),
    chatClose: document.getElementById("chat-close"),
    chatMessages: document.getElementById("chat-messages"),
    chatForm: document.getElementById("chat-form"),
    chatInput: document.getElementById("chat-input"),
    chatClock: document.getElementById("chat-clock"),
    editBar: document.getElementById("edit-bar"),
    editorName: document.getElementById("editor-name"),
    editHint: document.getElementById("edit-hint"),
    saveBtn: document.getElementById("save-btn"),
    cancelBtn: document.getElementById("cancel-btn"),
    modalRoot: document.getElementById("modal-root"),
    toastRoot: document.getElementById("toast-root"),
    footerYear: document.getElementById("footer-year"),
  };

  const IMAGE_LIBRARY = [
    {
      src: "/images/era-01-pondok-surau.webp",
      label: "Surau lama Telok Bakong",
      alt: "Surau lama di Telok Bakong dengan penduduk berkumpul di hadapannya",
      credit: "",
      source: "",
    },
    {
      src: "/images/era-02-penang-free-school.jpg",
      label: "Penang Free School",
      alt: "Pintu masuk Penang Free School",
      credit: "Foto: Cmglee · CC BY-SA 4.0 · Wikimedia Commons",
      source: "https://commons.wikimedia.org/wiki/File:Cmglee_Penang_Free_School_main_gate.jpg",
    },
    {
      src: "/images/era-03-sekolah-vernakular.jpg",
      label: "Kelas sekolah Tamil",
      alt: "Kelas sekolah Tamil di Malaya",
      credit: "Foto: The National Archives UK · tiada sekatan · Wikimedia Commons",
      source:
        "https://commons.wikimedia.org/wiki/File:Primary_education_is_available_throughout_Malaya_in_Tamil_(7888161008).jpg",
    },
    {
      src: "/images/era-04-mckk.jpg",
      label: "MCKK Kuala Kangsar",
      alt: "Bangunan Big School Malay College Kuala Kangsar",
      credit: "Foto: The Malay College Cyber Brigade · CC BY-SA 4.0 · Wikimedia Commons",
      source: "https://commons.wikimedia.org/wiki/File:MCKK_Big_School.jpg",
    },
    {
      src: "/images/era-05-sitc.jpg",
      label: "Guru lulusan SITC",
      alt: "Guru-guru lulusan Sultan Idris Training College",
      credit: "Foto: Government of Brunei · domain awam · Wikimedia Commons",
      source:
        "https://commons.wikimedia.org/wiki/File:Some_of_the_Brunei_Malay_teachers_(former_students_of_Sultan_Idris_Training_College,_Tanjong_Malim,_Perak,_from_1932_to_1948).jpg",
    },
    {
      src: "/images/era-06-barnes-fenn-wu.jpg",
      label: "Guru sekolah Cina 1951",
      alt: "Ahli persatuan guru sekolah Cina Malaya pada 1951",
      credit: "Foto: UCSTAM · domain awam · Wikimedia Commons",
      source:
        "https://commons.wikimedia.org/wiki/File:The_establishment_of_United_Chinese_School_Teachers_Association_of_Malaya_(UCSTAM)_in_1951.jpg",
    },
    {
      src: "/images/era-07-laporan-razak.jpg",
      label: "Jawatankuasa Razak 1955",
      alt: "Mesyuarat pertama Jawatankuasa Razak pada 1955",
      credit: "Foto: Arkib Negara Malaysia · domain awam · Wikimedia Commons",
      source:
        "https://commons.wikimedia.org/wiki/File:First_meeting_of_the_Razak_Committee,_30_September_1955.png",
    },
    {
      src: "/images/era-08-akta-1961.jpg",
      label: "Bangunan Parlimen",
      alt: "Bangunan Parlimen Malaysia",
      credit: "Foto: CEphoto, Uwe Aranas · CC BY-SA 3.0 · Wikimedia Commons",
      source:
        "https://commons.wikimedia.org/wiki/File:Kuala_Lumpur_Malaysia_Bangunan_Parlimen_Malaysia-01.jpg",
    },
    {
      src: "/images/era-09-deb.jpg",
      label: "Bengkel sekolah lama",
      alt: "Pelajar dalam bengkel kemahiran di sekolah lama",
      credit: "Foto: Kalsom cheman · CC BY-SA 4.0 · Wikimedia Commons",
      source: "https://commons.wikimedia.org/wiki/File:Bengkelsekolahlama.jpg",
    },
    {
      src: "/images/era-10-kbsr-kbsm.jpg",
      label: "Pelajar era 1990-an",
      alt: "Perhimpunan pelajar sekolah pada era 1990-an",
      credit: "Foto: Kalsom cheman · CC BY-SA 4.0 · Wikimedia Commons",
      source: "https://commons.wikimedia.org/wiki/File:Jumlahpelajar90an.jpg",
    },
    {
      src: "/images/era-11-akta-1996.jpg",
      label: "Akta Pendidikan 1996",
      alt: "Muka depan Akta Pendidikan 1996",
      credit: "Dokumen: Parliament of Malaysia · domain awam · Wikimedia Commons",
      source:
        "https://commons.wikimedia.org/wiki/File:Education_Act_1996_(Malaysia_Act_550).pdf",
    },
    {
      src: "/images/era-12-ppsmi.jpg",
      label: "Bilik darjah menengah",
      alt: "Bilik darjah sekolah menengah Malaysia",
      credit: "Foto: Athirahhanis · CC BY-SA 4.0 · Wikimedia Commons",
      source:
        "https://commons.wikimedia.org/wiki/File:Keceriaan_kelas_pelajar_tingkatan_1.jpg",
    },
    {
      src: "/images/era-13-pppm.jpg",
      label: "Sekolah menengah moden",
      alt: "Pandangan udara Sekolah Menengah Kebangsaan Seksyen 3 Bandar Kinrara",
      credit: "Foto: Benlol98 · CC BY-SA 4.0 · Wikimedia Commons",
      source:
        "https://commons.wikimedia.org/wiki/File:Sekolah_Menengah_Kebangsaan_Seksyen_3_Bandar_Kinrara_Aerial_View.jpg",
    },
    {
      src: "/images/era-rpm-2026.jpg",
      label: "Bilik darjah digital",
      alt: "Guru mengajar murid menggunakan skrin digital dalam bilik darjah",
      credit: "",
      source: "",
    },
    {
      src: "/images/era-14-digital.webp",
      label: "Murid ketika pandemik",
      alt: "Murid memeriksa suhu badan sebelum masuk ke sekolah ketika pandemik COVID-19",
      credit: "",
      source: "",
    },
    {
      src: "/images/art-01-razak-1956.jpg",
      label: "Pengisytiharan Merdeka 1957",
      alt: "Pengisytiharan Kemerdekaan Tanah Melayu pada 1957",
      credit: "Foto: Kerajaan Tanah Melayu · domain awam · Wikimedia Commons",
      source:
        "https://commons.wikimedia.org/wiki/File:Pengisytiharan_Kemerdekaan_Tanah_Melayu_1957.jpg",
    },
    {
      src: "/images/art-02-mckk.jpg",
      label: "Prefect MCKK 1938",
      alt: "Prefect Malay College Kuala Kangsar pada 1938",
      credit: "Foto: tidak diketahui · domain awam · Wikimedia Commons",
      source: "https://commons.wikimedia.org/wiki/File:MCKK_prefects_of_1938.jpg",
    },
    {
      src: "/images/art-03-pendidikan-islam.jpg",
      label: "Madrasah Sirajul Islam",
      alt: "Bangunan Madrasah Sirajul Islam",
      credit: "Foto: Chongkian · CC BY-SA 4.0 · Wikimedia Commons",
      source: "https://commons.wikimedia.org/wiki/File:Sirajul_Islam_Madrasa.jpg",
    },
    {
      src: "/images/art-04-ppsmi-sains.jpg",
      label: "Eksperimen sains di bilik darjah",
      alt: "Murid-murid menjalankan eksperimen sains di dalam bilik darjah",
      credit: "",
      source: "",
    },
    {
      src: "/images/art-06-digital.jpg",
      label: "Pelajar di makmal komputer",
      alt: "Pelajar menggunakan komputer di makmal komputer sekolah",
      credit: "Foto: Al Ibrahim · CC BY-SA 2.0 · Wikimedia Commons",
      source:
        "https://commons.wikimedia.org/wiki/File:365.203_-_Concave_At_Computer_Lab_(4475786680).jpg",
    },
  ];

  const ICONS = {
    pencil:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>',
    trash:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="m19 6-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/></svg>',
    arrow:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"/><path d="m13 6 6 6-6 6"/></svg>',
    close:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18M6 6l12 12"/></svg>',
    plus:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M5 12h14"/></svg>',
  };

  const dateFormatter = new Intl.DateTimeFormat("ms-MY", {
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

  /* ---------------------------------------------------------------- */
  /* Utiliti DOM                                                       */
  /* ---------------------------------------------------------------- */

  function el(tag, attrs = {}, ...children) {
    const node = document.createElement(tag);

    for (const [key, value] of Object.entries(attrs || {})) {
      if (value == null || value === false) continue;
      if (key === "class") node.className = value;
      else if (key === "text") node.textContent = value;
      else if (key === "html") node.innerHTML = value;
      else if (key.startsWith("on") && typeof value === "function") {
        node.addEventListener(key.slice(2).toLowerCase(), value);
      } else if (key === "dataset") {
        Object.assign(node.dataset, value);
      } else if (key === "disabled" || key === "hidden") {
        node[key] = Boolean(value);
      } else {
        node.setAttribute(key, value);
      }
    }

    for (const child of children.flat(Infinity)) {
      if (child == null || child === false) continue;
      node.append(child instanceof Node ? child : document.createTextNode(String(child)));
    }

    return node;
  }

  function icon(name) {
    const span = el("span", { class: "icon", "aria-hidden": "true" });
    span.innerHTML = ICONS[name] || "";
    return span;
  }

  function uid(prefix) {
    const random =
      typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID()
        : Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
    return `${prefix}-${random}`;
  }

  function formatDate(iso) {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return "tarikh tidak diketahui";
    return dateFormatter.format(date);
  }

  function readingTime(body) {
    const words = (body || "").trim().split(/\s+/).filter(Boolean).length;
    return Math.max(1, Math.ceil(words / 180));
  }

  function field(tag, value, path, options = {}) {
    const node = el(tag, {
      class: ["field", options.className].filter(Boolean).join(" "),
      "data-path": path,
      "data-placeholder": options.placeholder || "",
    });
    node.textContent = value || "";

    if (state.editing) {
      node.setAttribute("contenteditable", "plaintext-only");
      node.setAttribute("spellcheck", "true");
      node.setAttribute("role", "textbox");
      node.setAttribute("aria-label", options.label || "Teks boleh disunting");
      node.setAttribute("aria-multiline", options.multiline ? "true" : "false");
    }

    return node;
  }

  function applyField(node, value, path, options = {}) {
    node.textContent = value || "";
    node.dataset.path = path;
    if (options.placeholder) node.dataset.placeholder = options.placeholder;

    if (state.editing) {
      node.setAttribute("contenteditable", "plaintext-only");
      node.setAttribute("spellcheck", "true");
      node.setAttribute("role", "textbox");
      node.setAttribute("aria-label", options.label || "Teks boleh disunting");
      node.setAttribute("aria-multiline", options.multiline ? "true" : "false");
    } else {
      node.removeAttribute("contenteditable");
      node.removeAttribute("spellcheck");
      node.removeAttribute("role");
      node.removeAttribute("aria-label");
      node.removeAttribute("aria-multiline");
    }
  }

  function updateMediaPreview(figure, src, alt) {
    let img = figure.querySelector("img");
    let placeholder = figure.querySelector(".media-placeholder");

    if (src) {
      if (!img) {
        img = el("img", { alt: alt || "", loading: "lazy", decoding: "async" });
        if (placeholder) placeholder.replaceWith(img);
        else figure.prepend(img);
      }
      img.src = src;
      img.alt = alt || "";
      img.hidden = false;
      if (placeholder) placeholder.hidden = true;
    } else {
      if (img) img.remove();
      if (!placeholder) {
        placeholder = el("div", { class: "media-placeholder", text: "Tiada gambar" });
        figure.prepend(placeholder);
      }
      placeholder.hidden = false;
    }
  }

  function applyLibraryImage(select, path) {
    const chosen = IMAGE_LIBRARY.find((item) => item.src === select.value);
    if (!chosen || !state.draft) return;

    syncDraftFromDOM();
    setByPath(state.draft, `${path}.image`, chosen.src);
    setByPath(state.draft, `${path}.imageAlt`, chosen.alt);
    setByPath(state.draft, `${path}.imageCredit`, chosen.credit);
    setByPath(state.draft, `${path}.imageSource`, chosen.source);
    markDirty();
    render();
    toast("Gambar dikemas kini. Tekan Simpan perubahan untuk mengekalkannya.", "info");
  }

  function mediaFigure(item, path, options = {}) {
    const hasImage = Boolean(item.image);
    if (!hasImage && !state.editing && !options.placeholder) return null;

    const figure = el("figure", {
      class: ["media", options.className].filter(Boolean).join(" "),
    });

    if (hasImage) {
      figure.append(
        el("img", {
          src: item.image,
          alt: item.imageAlt || "",
          loading: "lazy",
          decoding: "async",
        })
      );
    } else {
      figure.append(
        el("div", {
          class: "media-placeholder",
          text: options.placeholderText || "Tiada gambar",
        })
      );
    }

    if (state.editing && options.editable !== false) {
      const picker = el("select", {
        class: "media-picker",
        "aria-label": "Pilih gambar daripada galeri",
      });
      picker.append(el("option", { value: "", text: "— Pilih gambar —" }));
      for (const libraryItem of IMAGE_LIBRARY) {
        const option = el("option", {
          value: libraryItem.src,
          text: libraryItem.label,
        });
        if (libraryItem.src === item.image) option.selected = true;
        picker.append(option);
      }
      picker.addEventListener("change", () => applyLibraryImage(picker, path));

      const imageInput = el("input", {
        type: "text",
        class: "media-url",
        value: item.image || "",
        placeholder: "/images/... atau https://...",
        "aria-label": "URL gambar",
        "data-image-path": `${path}.image`,
      });
      imageInput.addEventListener("input", () => {
        const value = imageInput.value.trim();
        setByPath(state.draft, `${path}.image`, value);
        setByPath(state.draft, `${path}.imageSource`, "");
        updateMediaPreview(figure, value, item.imageAlt || "Gambar");
        markDirty();
      });

      figure.append(el("div", { class: "media-edit" }, picker, imageInput));
    }

    return figure;
  }

  /* ---------------------------------------------------------------- */
  /* Kandungan                                                         */
  /* ---------------------------------------------------------------- */

  function currentContent() {
    return state.editing ? state.draft : state.server;
  }

  function scrollToHash() {
    const id = decodeURIComponent((window.location.hash || "").replace(/^#/, ""));
    if (!id) return;
    const target = document.getElementById(id);
    if (!target || target.hidden) return;
    window.requestAnimationFrame(() => {
      target.scrollIntoView({ block: "start" });
    });
  }

  function render() {
    const content = currentContent();
    if (!content) return;

    document.title = `${content.meta.title} — Blog Komuniti`;
    applyView();
    renderHero(content);
    if (PAGE === "sejarah") {
      if (els.timeline) renderTimeline(content);
      if (els.articles) renderArticles(content, "sejarah", els.articles);
    }
    if (PAGE === "pedagogi" && els.pedagogiArticles) {
      renderArticles(content, "pedagogi", els.pedagogiArticles);
    }
    if (PAGE === "kurikulum" && els.kurikulumArticles) {
      renderArticles(content, "kurikulum", els.kurikulumArticles);
    }
    if (PAGE === "psikologi" && els.psikologiArticles) {
      renderArticles(content, "psikologi", els.psikologiArticles);
    }
    if (PAGE === "kokurikulum" && els.kokurikulumArticles) {
      renderArticles(content, "kokurikulum", els.kokurikulumArticles);
    }
    if (PAGE === "minggu") renderWeekDetail(content);
    renderWeekMenu(content);
    renderPageTexts(content);
    renderCalendar2027(content);
    renderTakwimEvents(content);
    if (PAGE === "diary") renderDiaryPage(content);
    renderCourseCounts(content);
    renderBiodata(content);
    renderEditState();
    if (state.modalId) renderModal();

    if (els.footerYear) {
      els.footerYear.textContent = `© ${new Date().getFullYear()} TAHU Arkib USJ 7`;
    }
  }

  function applyView() {
    document.body.dataset.view = PAGE;
    document.body.dataset.diary = DIARY_CFG ? `${DIARY_CFG.type}-${DIARY_CFG.slug}` : "";

    document.querySelectorAll("[data-view-only]").forEach((node) => {
      node.hidden = !node.dataset.viewOnly.split(/\s+/).includes(PAGE);
    });

    document.querySelectorAll("[data-nav]").forEach((link) => {
      const active = link.dataset.nav === PAGE;
      link.classList.toggle("active", active);
      if (active) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    });

    const drop = document.getElementById("nav-drop");
    if (drop)
      drop.classList.toggle(
        "active",
        ["courses", "sejarah", "pedagogi", "inklusif", "kurikulum", "psikologi", "kokurikulum", "minggu"].includes(PAGE)
      );

    const takwimDrop = document.getElementById("takwim-drop");
    if (takwimDrop) takwimDrop.classList.toggle("active", PAGE === "takwim");

    const individuDrop = document.getElementById("individu-drop");
    if (individuDrop)
      individuDrop.classList.toggle("active", PAGE === "diary" && DIARY_CFG && DIARY_CFG.type === "individu");

    const kumpulanDrop = document.getElementById("kumpulan-drop");
    if (kumpulanDrop)
      kumpulanDrop.classList.toggle("active", PAGE === "diary" && DIARY_CFG && DIARY_CFG.type === "kumpulan");

    if (els.editBtn) els.editBtn.hidden = PAGE === "login" || !state.loggedIn;
  }

  function renderCourseCounts(content) {
    const articles = Array.isArray(content.articles) ? content.articles : [];
    const eras = Array.isArray(content.eras) ? content.eras : [];

    if (els.courseSejarahEras) els.courseSejarahEras.textContent = String(eras.length);
    if (els.courseSejarahArticles) {
      els.courseSejarahArticles.textContent = String(
        articles.filter((article) => courseOf(article) === "sejarah").length
      );
    }
    if (els.coursePedagogiTopics) {
      els.coursePedagogiTopics.textContent = String(
        articles.filter((article) => courseOf(article) === "pedagogi").length
      );
    }
  }

  function renderHero(content) {
    const meta = content.meta;
    if (!els.heroTitle) return;

    applyField(els.heroKicker, meta.kicker, "meta.kicker", {
      label: "Kicker tajuk",
      placeholder: "Arkib komuniti",
    });
    applyField(els.heroTitle, meta.title, "meta.title", {
      label: "Tajuk blog",
      placeholder: "Tajuk blog",
    });
    applyField(els.heroLead, meta.lead, "meta.lead", {
      label: "Pengenalan blog",
      placeholder: "Tulis pengenalan blog…",
      multiline: true,
    });
    if (els.heroSpan) {
      applyField(els.heroSpan, meta.yearSpan, "meta.yearSpan", {
        label: "Rentang tahun",
        placeholder: "1816 — kini",
      });
    }

    const updated = meta.updatedAt
      ? `Dikemas kini ${formatDate(meta.updatedAt)}${meta.updatedBy ? ` oleh ${meta.updatedBy}` : ""}`
      : "Arkib komuniti";
    if (els.updatedLine) els.updatedLine.textContent = updated;

    if (!els.heroStats) return;

    els.heroStats.replaceChildren(
      el(
        "div",
        { class: "stat" },
        el("strong", { text: String(content.eras.length) }),
        el("span", { text: "Era penting" })
      ),
      el(
        "div",
        { class: "stat" },
        el("strong", { text: String(content.articles.length) }),
        el("span", { text: "Artikel" })
      ),
      el(
        "div",
        { class: "stat" },
        el("strong", { text: "∞", "aria-label": "Tanpa had" }),
        el("span", { text: "Penyunting" })
      )
    );
  }

  function renderTimeline(content) {
    const fragment = document.createDocumentFragment();

    content.eras.forEach((era, index) => {
      const tools = el(
        "div",
        { class: "card-tools" },
        el(
          "button",
          {
            class: "icon-btn",
            type: "button",
            title: "Buang era ini",
            "aria-label": `Buang era ${era.title || index + 1}`,
            onclick: (event) => {
              event.stopPropagation();
              deleteEra(index);
            },
          },
          icon("trash")
        )
      );

      const head = el(
        "div",
        { class: "timeline-head" },
        field("p", era.year, `eras.${index}.year`, {
          className: "timeline-year",
          label: "Tahun atau zaman era",
          placeholder: "Tahun / zaman",
        }),
        field("h3", era.title, `eras.${index}.title`, {
          className: "timeline-title",
          label: "Tajuk era",
          placeholder: "Tajuk era",
        })
      );

      const text = field("p", era.text, `eras.${index}.text`, {
        className: "timeline-text",
        label: "Penerangan era",
        placeholder: "Tulis penerangan era ini…",
        multiline: true,
      });

      const media = mediaFigure(era, `eras.${index}`, {
        className: "timeline-media",
      });
      const body = el("div", { class: "timeline-body" }, head, text);
      const card = el(
        "article",
        { class: `timeline-card${media ? " has-image" : " no-image"}` },
        tools,
        media,
        body
      );
      fragment.append(el("div", { class: "timeline-item" }, card));
    });

    if (!content.eras.length) {
      fragment.append(
        el(
          "div",
          { class: "empty-state" },
          state.editing
            ? "Belum ada era. Klik “+ Tambah era” untuk memulakan garis masa."
            : "Belum ada catatan garis masa."
        )
      );
    }

    els.timeline.replaceChildren(fragment);
  }

  function weekUrl(num, base = WEEK_CFG.base) {
    return `${base}/minggu-${num}`;
  }

  function renderWeekList(container, list, base) {
    if (!container) return;
    const weeks = Array.isArray(list) ? list : [];
    const fragment = document.createDocumentFragment();

    if (!weeks.length) {
      fragment.append(el("li", { class: "week-menu-loading", text: "Senarai minggu belum dikemas kini." }));
    } else {
      weeks.forEach((week, index) => {
        const num = Number.isFinite(Number(week.week)) ? Number(week.week) : index + 1;
        const link = el(
          "a",
          { class: "week-menu-link", href: weekUrl(num, base) },
          el("span", { class: "week-menu-num", text: String(num).padStart(2, "0") }),
          el(
            "span",
            { class: "week-menu-text" },
            el("small", { text: `Minggu ${num}` }),
            el("strong", { text: week.title || `Minggu ${num}` })
          )
        );
        fragment.append(el("li", {}, link));
      });
    }

    container.replaceChildren(fragment);
  }

  const MONTHS_MS = [
    "Januari", "Februari", "Mac", "April", "Mei", "Jun",
    "Julai", "Ogos", "September", "Oktober", "November", "Disember",
  ];
  const WEEKDAYS_MS = ["Isn", "Sel", "Rab", "Kha", "Jum", "Sab", "Ahd"];

  function calHashId(cursor) {
    return cursor === 0 ? "bulan-2026-12" : `bulan-${cursor}`;
  }

  function calMonthFromHash() {
    if (/^#bulan-2026-12$/.test(window.location.hash)) return 0;
    const match = window.location.hash.match(/^#bulan-(\d{1,2})$/);
    const num = match ? Number(match[1]) : 1;
    return Math.min(12, Math.max(1, num || 1));
  }

  let calMonth = calMonthFromHash();

  function setCalMonth(next, pushHash = false) {
    calMonth = Math.min(12, Math.max(0, next));
    if (pushHash) window.history.pushState(null, "", `#${calHashId(calMonth)}`);
    renderCalendar2027();
    document.getElementById(calHashId(calMonth))?.scrollIntoView({ block: "start" });
  }

  const MONTHS_SHORT_MS = ["Jan", "Feb", "Mac", "Apr", "Mei", "Jun", "Jul", "Ogo", "Sep", "Okt", "Nov", "Dis"];
  const WEEKDAYS_FULL_MS = ["Isnin", "Selasa", "Rabu", "Khamis", "Jumaat", "Sabtu", "Ahad"];
  const CAL_KIND_RANK = { kuliah: 1, penting: 2, pbs: 3, fizikal: 4, cuti: 5, peperiksaan: 6 };
  let calSelectedIso = null;
  let calEventsCache = [];
  let calSubEventsCache = [];

  function calEventsOn(iso) {
    return [...calEventsCache, ...calSubEventsCache].filter((ev) => {
      if (iso >= "2027-01-01" && iso <= "2027-02-28" && ev.kind === "kuliah") {
        const [y, m, d] = iso.split("-").map(Number);
        if (new Date(y, m - 1, d).getDay() !== 6) return false;
      }
      return iso >= ev.start && iso <= ev.end;
    });
  }

  function formatCalDate(iso) {
    const [y, m, d] = iso.split("-").map(Number);
    const wd = new Date(y, m - 1, d);
    return `${WEEKDAYS_FULL_MS[(wd.getDay() + 6) % 7]}, ${d} ${MONTHS_MS[m - 1]} ${y}`;
  }

  function formatCalRange(ev) {
    const fmt = (iso) => {
      const [y, m, d] = iso.split("-").map(Number);
      return `${d} ${MONTHS_SHORT_MS[m - 1]} ${y}`;
    };
    if (!ev.end || ev.end === ev.start) return fmt(ev.start);
    const [sy, sm] = ev.start.split("-").map(Number);
    const [ey, em] = ev.end.split("-").map(Number);
    if (sy === ey && sm === em) return `${Number(ev.start.split("-")[2])} – ${fmt(ev.end)}`;
    return `${fmt(ev.start)} – ${fmt(ev.end)}`;
  }

  function showCalInfo(iso) {
    const titleEl = els.calInfoTitle;
    const bodyEl = els.calInfoBody;
    if (!titleEl || !bodyEl) return;
    titleEl.textContent = formatCalDate(iso);
    const matches = calEventsOn(iso);
    bodyEl.replaceChildren();
    if (!matches.length) {
      bodyEl.append(
        el("p", { text: "Tiada peristiwa akademik pada tarikh ini dalam Kalendar Akademik PDPP KDC CoS." })
      );
      return;
    }
    matches.forEach((ev) => {
      const item = el(
        "div",
        { class: "cal-info-item" },
        el("strong", { text: ev.title }),
        el("span", { class: `cal-kind-badge`, text: ev.code || ev.kind || "Penting" })
      );
      if (ev.note) item.append(el("p", { text: ev.note }));
      bodyEl.append(item);
    });
  }

  function selectCalDate(iso, scroll = true) {
    calSelectedIso = iso;
    document
      .querySelectorAll("#calendar-2027 .cal-day.is-selected")
      .forEach((node) => node.classList.remove("is-selected"));
    document.querySelector(`#calendar-2027 [data-date="${iso}"]`)?.classList.add("is-selected");
    showCalInfo(iso);
    if (scroll) document.getElementById("cal-event-info")?.scrollIntoView({ block: "nearest" });
  }

  function renderTakwimEvents(content) {
    const box = els.takwimEventsList;
    if (!box) return;
    if (content && Array.isArray(content.takwimEvents)) calEventsCache = content.takwimEvents;
    if (content && Array.isArray(content.takwimSubEvents)) calSubEventsCache = content.takwimSubEvents;
    const events = [...calEventsCache].sort(
      (a, b) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end) || a.title.localeCompare(b.title)
    );
    const fragment = document.createDocumentFragment();
    if (!events.length) {
      fragment.append(el("li", { class: "week-menu-loading", text: "Senarai peristiwa belum dikemas kini." }));
    } else {
      events.forEach((ev) => {
        const textBox = el(
          "span",
          { class: "cal-event-text" },
          el("strong", { text: ev.title })
        );
        if (ev.note) textBox.append(el("small", { text: ev.note }));
        const btn = el(
          "button",
          {
            type: "button",
            class: "cal-event-btn",
            onclick: () => {
              if (ev.start >= "2026-12-01" && ev.start <= "2027-12-31") {
                setCalMonth(ev.start <= "2026-12-31" ? 0 : Number(ev.start.slice(5, 7)));
              }
              selectCalDate(ev.start);
            },
          },
          el("span", { class: "cal-event-date", text: formatCalRange(ev) }),
          el("span", { class: `cal-kind-badge`, text: ev.code || ev.kind || "Penting" }),
          textBox
        );
        fragment.append(el("li", {}, btn));
      });
    }
    box.replaceChildren(fragment);
  }

  function renderCalendar2027(content) {
    const box = els.calendar2027;
    if (!box) return;
    if (content && Array.isArray(content.takwimEvents)) calEventsCache = content.takwimEvents;
    if (content && Array.isArray(content.takwimSubEvents)) calSubEventsCache = content.takwimSubEvents;

    const prevBtn = els.calPrev;
    const nextBtn = els.calNext;
    if (prevBtn && !prevBtn.dataset.calBound) {
      prevBtn.dataset.calBound = "1";
      prevBtn.addEventListener("click", () => setCalMonth(calMonth - 1, true));
    }
    if (nextBtn && !nextBtn.dataset.calBound) {
      nextBtn.dataset.calBound = "1";
      nextBtn.addEventListener("click", () => setCalMonth(calMonth + 1, true));
    }
    if (!renderCalendar2027.hashBound) {
      renderCalendar2027.hashBound = true;
      window.addEventListener("hashchange", () => {
        const num = calMonthFromHash();
        if (num !== calMonth) setCalMonth(num);
      });
    }

    const calYear = calMonth === 0 ? 2026 : 2027;
    const m = calMonth === 0 ? 11 : calMonth - 1;
    const first = new Date(calYear, m, 1);
    const offset = (first.getDay() + 6) % 7;
    const days = new Date(calYear, m + 1, 0).getDate();
    const card = el(
      "section",
      { class: "cal-month cal-single", id: calHashId(calMonth), "aria-label": `${MONTHS_MS[m]} ${calYear}` },
      el("h3", { text: `${MONTHS_MS[m]} ${calYear}` })
    );
    const head = el("div", { class: "cal-head", "aria-hidden": "true" });
    WEEKDAYS_MS.forEach((label) => head.append(el("span", { text: label })));
    card.append(head);

    const grid = el("div", { class: "cal-days" });
    for (let i = 0; i < offset; i += 1) {
      grid.append(el("span", { class: "cal-blank", text: "" }));
    }
    for (let day = 1; day <= days; day += 1) {
      const weekday = (offset + day - 1) % 7;
      const iso = `${calYear}-${String(m + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      const matches = calEventsOn(iso);
      const subMatches = calSubEventsCache.filter((ev) => iso >= ev.start && iso <= ev.end);
      let subKind = "";
      const SUB_RANK = { penting: 1, cuti: 2, fizikal: 3 };
      subMatches.forEach((ev) => {
        const k = ev.kind || "penting";
        if (!subKind || (SUB_RANK[k] || 1) > (SUB_RANK[subKind] || 1)) subKind = k;
      });
      let cls =
        weekday === 6 ? "cal-day is-sunday" : weekday === 5 ? "cal-day is-saturday" : "cal-day";
      if (matches.length) cls += " has-event";
      if (subKind) cls += ` kind-${subKind}`;
      if (iso === calSelectedIso) cls += " is-selected";
      grid.append(
        el(
          "button",
          {
            type: "button",
            class: cls,
            "data-date": iso,
            "aria-label": `${formatCalDate(iso)}${matches.length ? `: ${matches[0].title}` : ""}`,
            onclick: () => selectCalDate(iso),
          },
          String(day)
        )
      );
    }
    card.append(grid);

    box.replaceChildren(card);
    if (els.calCounter) {
      els.calCounter.textContent =
        calMonth === 0 ? "Disember 2026" : `Bulan ${calMonth} daripada 12 · ${MONTHS_MS[m]} 2027`;
    }
    if (prevBtn) prevBtn.disabled = calMonth === 0;
    if (nextBtn) nextBtn.disabled = calMonth === 12;
    if (calSelectedIso) showCalInfo(calSelectedIso);
  }

  const PAGE_TEXTS = [
    ["courses-eyebrow", "courses", "eyebrow"], ["courses-heading", "courses", "title"], ["courses-lead", "courses", "lead"],
    ["card-sejarah-kicker", "cards", "sejarahKicker"], ["card-sejarah-title", "cards", "sejarahTitle"], ["card-sejarah-text", "cards", "sejarahText"], ["card-sejarah-minggu", "cards", "sejarahMinggu"], ["card-sejarah-kod", "cards", "sejarahKod"], ["card-sejarah-kredit", "cards", "sejarahKredit"],
    ["card-pedagogi-kicker", "cards", "pedagogiKicker"], ["card-pedagogi-title", "cards", "pedagogiTitle"], ["card-pedagogi-text", "cards", "pedagogiText"], ["card-pedagogi-minggu", "cards", "pedagogiMinggu"], ["card-pedagogi-kod", "cards", "pedagogiKod"], ["card-pedagogi-kredit", "cards", "pedagogiKredit"],
    ["card-inklusif-kicker", "cards", "inklusifKicker"], ["card-inklusif-title", "cards", "inklusifTitle"], ["card-inklusif-text", "cards", "inklusifText"], ["card-inklusif-minggu", "cards", "inklusifMinggu"], ["card-inklusif-kod", "cards", "inklusifKod"], ["card-inklusif-kredit", "cards", "inklusifKredit"],
    ["card-psikologi-kicker", "cards", "psikologiKicker"], ["card-psikologi-title", "cards", "psikologiTitle"], ["card-psikologi-text", "cards", "psikologiText"], ["card-psikologi-minggu", "cards", "psikologiMinggu"], ["card-psikologi-kod", "cards", "psikologiKod"], ["card-psikologi-kredit", "cards", "psikologiKredit"],
    ["card-kurikulum-kicker", "cards", "kurikulumKicker"], ["card-kurikulum-title", "cards", "kurikulumTitle"], ["card-kurikulum-text", "cards", "kurikulumText"], ["card-kurikulum-minggu", "cards", "kurikulumMinggu"], ["card-kurikulum-kod", "cards", "kurikulumKod"], ["card-kurikulum-kredit", "cards", "kurikulumKredit"],
    ["card-kokurikulum-kicker", "cards", "kokurikulumKicker"], ["card-kokurikulum-title", "cards", "kokurikulumTitle"], ["card-kokurikulum-text", "cards", "kokurikulumText"], ["card-kokurikulum-minggu", "cards", "kokurikulumMinggu"], ["card-kokurikulum-kod", "cards", "kokurikulumKod"], ["card-kokurikulum-kredit", "cards", "kokurikulumKredit"],
    ["sejarah-eyebrow", "sejarahBanner", "eyebrow"], ["sejarah-heading", "sejarahBanner", "title"], ["sejarah-lead", "sejarahBanner", "lead"],
    ["lecturer-name", "sejarahLecturer", "name"], ["lecturer-role", "sejarahLecturer", "role"], ["lecturer-department", "sejarahLecturer", "department"], ["lecturer-institute", "sejarahLecturer", "institute"],
    ["timeline-eyebrow", "timelineHead", "eyebrow"], ["timeline-heading", "timelineHead", "title"], ["timeline-lead", "timelineHead", "lead"],
    ["articles-eyebrow", "articlesHead", "eyebrow"], ["articles-heading", "articlesHead", "title"], ["articles-lead", "articlesHead", "lead"],
    ["pedagogi-eyebrow", "pedagogiBanner", "eyebrow"], ["pedagogi-heading", "pedagogiBanner", "title"], ["pedagogi-lead", "pedagogiBanner", "lead"],
    ["pedagogi-panel-eyebrow", "pedagogiPanel", "eyebrow"], ["minggu-heading", "pedagogiPanel", "title"], ["pedagogi-panel-lead", "pedagogiPanel", "lead"],
    ["pedagogi-doc-eyebrow", "pedagogiPanel", "docEyebrow"], ["pedagogi-doc-title", "pedagogiPanel", "docTitle"], ["pedagogi-doc-text", "pedagogiPanel", "docText"],
    ["pedagogi-topik-eyebrow", "pedagogiTopik", "eyebrow"], ["pedagogi-topik-heading", "pedagogiTopik", "title"], ["pedagogi-topik-lead", "pedagogiTopik", "lead"],
    ["pedagogi-ref-eyebrow", "pedagogiRefs", "eyebrow"], ["pedagogi-ref-heading", "pedagogiRefs", "title"], ["pedagogi-ref-lead", "pedagogiRefs", "lead"],
    ["ped-ref1-title", "pedagogiRefs", "card1Title"], ["ped-ref1-desc", "pedagogiRefs", "card1Desc"],
    ["ped-ref2-title", "pedagogiRefs", "card2Title"], ["ped-ref2-desc", "pedagogiRefs", "card2Desc"],
    ["ped-ref3-title", "pedagogiRefs", "card3Title"], ["ped-ref3-desc", "pedagogiRefs", "card3Desc"],
    ["inklusif-eyebrow", "inklusifBanner", "eyebrow"], ["inklusif-heading", "inklusifBanner", "title"], ["inklusif-lead", "inklusifBanner", "lead"],
    ["inklusif-panel-eyebrow", "inklusifPanel", "eyebrow"], ["inklusif-minggu-heading", "inklusifPanel", "title"], ["inklusif-panel-lead", "inklusifPanel", "lead"],
    ["inklusif-doc-eyebrow", "inklusifPanel", "docEyebrow"], ["inklusif-doc-title", "inklusifPanel", "docTitle"], ["inklusif-doc-text", "inklusifPanel", "docText"],
    ["inklusif-ref-eyebrow", "inklusifRefs", "eyebrow"], ["inklusif-ref-heading", "inklusifRefs", "title"], ["inklusif-ref-lead", "inklusifRefs", "lead"],
    ["ink-ref1-title", "inklusifRefs", "card1Title"], ["ink-ref1-desc", "inklusifRefs", "card1Desc"],
    ["ink-ref2-title", "inklusifRefs", "card2Title"], ["ink-ref2-desc", "inklusifRefs", "card2Desc"],
    ["ink-ref3-title", "inklusifRefs", "card3Title"], ["ink-ref3-desc", "inklusifRefs", "card3Desc"],
    ["kurikulum-eyebrow", "kurikulumBanner", "eyebrow"], ["kurikulum-heading", "kurikulumBanner", "title"], ["kurikulum-lead", "kurikulumBanner", "lead"],
    ["kurikulum-panel-eyebrow", "kurikulumPanel", "eyebrow"], ["kurikulum-minggu-heading", "kurikulumPanel", "title"], ["kurikulum-panel-lead", "kurikulumPanel", "lead"],
    ["kurikulum-doc-eyebrow", "kurikulumPanel", "docEyebrow"], ["kurikulum-doc-title", "kurikulumPanel", "docTitle"], ["kurikulum-doc-text", "kurikulumPanel", "docText"],
    ["kurikulum-topik-eyebrow", "kurikulumTopik", "eyebrow"], ["kurikulum-topik-heading", "kurikulumTopik", "title"], ["kurikulum-topik-lead", "kurikulumTopik", "lead"],
    ["kurikulum-ref-eyebrow", "kurikulumRefs", "eyebrow"], ["kurikulum-ref-heading", "kurikulumRefs", "title"], ["kurikulum-ref-lead", "kurikulumRefs", "lead"],
    ["kur-ref1-title", "kurikulumRefs", "card1Title"], ["kur-ref1-desc", "kurikulumRefs", "card1Desc"],
    ["kur-ref2-title", "kurikulumRefs", "card2Title"], ["kur-ref2-desc", "kurikulumRefs", "card2Desc"],
    ["kur-ref3-title", "kurikulumRefs", "card3Title"], ["kur-ref3-desc", "kurikulumRefs", "card3Desc"],
    ["psikologi-eyebrow", "psikologiBanner", "eyebrow"], ["psikologi-heading", "psikologiBanner", "title"], ["psikologi-lead", "psikologiBanner", "lead"],
    ["psikologi-panel-eyebrow", "psikologiPanel", "eyebrow"], ["psikologi-minggu-heading", "psikologiPanel", "title"], ["psikologi-panel-lead", "psikologiPanel", "lead"],
    ["psikologi-doc-eyebrow", "psikologiPanel", "docEyebrow"], ["psikologi-doc-title", "psikologiPanel", "docTitle"], ["psikologi-doc-text", "psikologiPanel", "docText"],
    ["psikologi-topik-eyebrow", "psikologiTopik", "eyebrow"], ["psikologi-topik-heading", "psikologiTopik", "title"], ["psikologi-topik-lead", "psikologiTopik", "lead"],
    ["psikologi-ref-eyebrow", "psikologiRefs", "eyebrow"], ["psikologi-ref-heading", "psikologiRefs", "title"], ["psikologi-ref-lead", "psikologiRefs", "lead"],
    ["psik-ref1-title", "psikologiRefs", "card1Title"], ["psik-ref1-desc", "psikologiRefs", "card1Desc"],
    ["psik-ref2-title", "psikologiRefs", "card2Title"], ["psik-ref2-desc", "psikologiRefs", "card2Desc"],
    ["psik-ref3-title", "psikologiRefs", "card3Title"], ["psik-ref3-desc", "psikologiRefs", "card3Desc"],
    ["kokurikulum-eyebrow", "kokurikulumBanner", "eyebrow"], ["kokurikulum-heading", "kokurikulumBanner", "title"], ["kokurikulum-lead", "kokurikulumBanner", "lead"],
    ["kokurikulum-panel-eyebrow", "kokurikulumPanel", "eyebrow"], ["kokurikulum-minggu-heading", "kokurikulumPanel", "title"], ["kokurikulum-panel-lead", "kokurikulumPanel", "lead"],
    ["kokurikulum-doc-eyebrow", "kokurikulumPanel", "docEyebrow"], ["kokurikulum-doc-title", "kokurikulumPanel", "docTitle"], ["kokurikulum-doc-text", "kokurikulumPanel", "docText"],
    ["kokurikulum-topik-eyebrow", "kokurikulumTopik", "eyebrow"], ["kokurikulum-topik-heading", "kokurikulumTopik", "title"], ["kokurikulum-topik-lead", "kokurikulumTopik", "lead"],
    ["kokurikulum-ref-eyebrow", "kokurikulumRefs", "eyebrow"], ["kokurikulum-ref-heading", "kokurikulumRefs", "title"], ["kokurikulum-ref-lead", "kokurikulumRefs", "lead"],
    ["kok-ref1-title", "kokurikulumRefs", "card1Title"], ["kok-ref1-desc", "kokurikulumRefs", "card1Desc"],
    ["kok-ref2-title", "kokurikulumRefs", "card2Title"], ["kok-ref2-desc", "kokurikulumRefs", "card2Desc"],
    ["kok-ref3-title", "kokurikulumRefs", "card3Title"], ["kok-ref3-desc", "kokurikulumRefs", "card3Desc"],
    ["takwim-eyebrow", "takwimBanner", "eyebrow"], ["takwim-heading", "takwimBanner", "title"], ["takwim-lead", "takwimBanner", "lead"],
    ["cal-eyebrow", "takwimCal", "eyebrow"], ["kalender-heading", "takwimCal", "title"], ["cal-lead", "takwimCal", "lead"],
    ["biodata-eyebrow", "biodataHead", "eyebrow"], ["biodata-heading", "biodataHead", "title"], ["biodata-lead", "biodataHead", "lead"],
    ["kuiz-eyebrow", "kuizHead", "eyebrow"], ["kuiz-heading", "kuizHead", "title"], ["kuiz-lead", "kuizHead", "lead"],
    ["kuiz-intro-title", "kuizHead", "introTitle"], ["kuiz-intro-text", "kuizHead", "introText"],
    ["references-eyebrow", "sejarahRefs", "eyebrow"], ["references-heading", "sejarahRefs", "title"], ["references-lead", "sejarahRefs", "lead"],
    ["ref1-title", "sejarahRefs", "card1Title"], ["ref1-desc", "sejarahRefs", "card1Desc"],
    ["ref2-title", "sejarahRefs", "card2Title"], ["ref2-desc", "sejarahRefs", "card2Desc"],
    ["ref3-title", "sejarahRefs", "card3Title"], ["ref3-desc", "sejarahRefs", "card3Desc"],
    ["ref4-title", "sejarahRefs", "card4Title"], ["ref4-desc", "sejarahRefs", "card4Desc"],
    ["community-note-title", "sejarahRefs", "noteTitle"], ["community-note-text", "sejarahRefs", "noteText"],
    ["cal-events-eyebrow", "takwimEventsHead", "eyebrow"], ["cal-events-heading", "takwimEventsHead", "title"], ["cal-events-lead", "takwimEventsHead", "lead"],
    ["falsafah-eyebrow", "falsafah", "eyebrow"], ["falsafah-heading", "falsafah", "title"], ["falsafah-text", "falsafah", "text"],
    ["footer-brand-title", "footer", "brandTitle"], ["footer-brand-text", "footer", "brandText"], ["footer-bottom-text", "footer", "bottom"],
  ];

  function renderPageTexts(content) {
    const pages = content && content.meta ? content.meta.pages : null;
    if (!pages) return;
    PAGE_TEXTS.forEach(([id, group, key]) => {
      const node = document.getElementById(id);
      if (!node) return;
      const value = pages[group] ? pages[group][key] : null;
      if (typeof value !== "string") return;
      applyField(node, value, `meta.pages.${group}.${key}`, {
        label: `Teks ${id}`,
        multiline: /lead|text|note|bottom/i.test(key),
      });
    });
  }

  function normText(s) {
    return (s || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");
  }

  function buildChatIndex(content) {
    const items = [];
    const add = (title, body, href, category) => {
      if (title) items.push({ title, body: body || "", href, category: category || "" });
    };
    add("Sejarah Pendidikan di Malaysia (EDUP7013)", "Kursus 01 Sejarah 14 minggu kod EDUP7013 kredit 3 garis masa artikel kuiz pondok vernakular dasar pendidikan bilik darjah digital", "/kursus/sejarah-pendidikan-malaysia", "Kursus 01 · Sejarah");
    add("Pedagogi Sekolah Rendah (PSRP7023)", "Kursus 02 Pedagogi 14 minggu kod PSRP7023 kredit 3 asas pengajaran topik minggu pembelajaran", "/kursus/pedagogi-sekolah-rendah", "Kursus 02 · Pedagogi");
    add("Pengajian Pendidikan Inklusif (PKUK7043)", "Kursus 03 Inklusif 14 minggu kod PKUK7043 kredit 3 murid berkeperluan khas kelas arus perdana", "/kursus/pengajian-pendidikan-inklusif", "Kursus 03 · Inklusif");
    add("Psikologi Pendidikan (EDUP7023)", "Kursus 04 Psikologi Pendidikan 14 minggu kod EDUP7023 kredit 3 perkembangan murid perbezaan individu personaliti konsep kendiri teori pembelajaran motivasi emosi sosial", "/kursus/psikologi-pendidikan", "Kursus 04 · Psikologi");
    add("Kurikulum Sekolah Rendah (PSRK7013)", "Kursus 05 Kurikulum Sekolah Rendah 14 minggu kod PSRK7013 kredit 3 konsep reka bentuk kurikulum perancangan pengurusan kurikulum bahasa STEM kemanusiaan psikomotor isu cabaran pentaksiran", "/kursus/kurikulum-sekolah-rendah", "Kursus 05 · Kurikulum");
    add("Pengurusan Kokurikulum (MPU7011)", "Kursus 06 Pengurusan Kokurikulum MPU7011 kredit 3 kokurikulum unit beruniform sukan permainan kelab persatuan guru penasihat pengurusan pentadbiran kewangan PAJSK protokol majlis pertandingan penilaian", "/kursus/pengurusan-kokurikulum", "Kursus 06 · Kokurikulum");
    add("Takwim 2027", "Kalendar Disember 2026 hingga Disember 2027 cuti peristiwa peperiksaan PBS kuliah", "/takwim", "Takwim");
    add("Game Space Shooter", "Permainan game arcade kapal tembak kapal alien level 1 hingga 10 boss mothership power-up shield rapid fire", "/game", "Game");
    const fal = content && content.meta && content.meta.pages ? content.meta.pages.falsafah : null;
    add("Falsafah Pendidikan Kebangsaan", fal && fal.text ? fal.text : "Asas pendidikan negara Malaysia intelek rohani emosi jasmani", "/#falsafah", "Laman utama");
    add("Biodata penyunting", (content.biodata || []).map((b) => `${b.name} ${b.role} ${b.location} ${b.bio} ${b.interests}`).join(" "), "/#biodata", "Laman utama");

    (Array.isArray(content.eras) ? content.eras : []).forEach((era) => {
      add(era.title, `${era.year || ""} ${era.text || ""}`, "/kursus/sejarah-pendidikan-malaysia#garis-masa", "Sejarah · Garis masa");
    });
    (Array.isArray(content.articles) ? content.articles : []).forEach((article) => {
      const href =
        courseOf(article) === "pedagogi"
          ? "/kursus/pedagogi-sekolah-rendah#kursus-pedagogi"
          : courseOf(article) === "kurikulum"
            ? "/kursus/kurikulum-sekolah-rendah#kursus-kurikulum-topik"
            : courseOf(article) === "psikologi"
              ? "/kursus/psikologi-pendidikan#kursus-psikologi-topik"
              : courseOf(article) === "kokurikulum"
                ? "/kursus/pengurusan-kokurikulum#kursus-kokurikulum-topik"
                : "/kursus/sejarah-pendidikan-malaysia#artikel";
      add(article.title, `${article.category || ""} ${article.excerpt || ""} ${article.body || ""}`, href, courseOf(article) === "pedagogi" ? "Pedagogi · Topik" : courseOf(article) === "kurikulum" ? "Kurikulum · Topik" : courseOf(article) === "psikologi" ? "Psikologi · Topik" : courseOf(article) === "kokurikulum" ? "Kokurikulum · Topik" : "Sejarah · Artikel");
    });

    const weekBase = { pedagogiWeeks: "/kursus/pedagogi-sekolah-rendah", inklusifWeeks: "/kursus/pengajian-pendidikan-inklusif", kurikulumWeeks: "/kursus/kurikulum-sekolah-rendah", psikologiWeeks: "/kursus/psikologi-pendidikan", kokurikulumWeeks: "/kursus/pengurusan-kokurikulum" };
    Object.entries(weekBase).forEach(([key, base]) => {
      const list = Array.isArray(content[key]) ? content[key] : [];
      list.forEach((week) => {
        const expl = (Array.isArray(week.explain) ? week.explain : []).map((b) => `${b.heading} ${b.body}`).join(" ");
        const galleryText = (Array.isArray(week.gallery) ? week.gallery : []).map((g) => `${g.caption || ""} ${g.alt || ""}`).join(" ");
        add(
          `Minggu ${week.week}: ${week.title || ""}`,
          `${week.details || ""} ${expl} ${galleryText}`,
          `${base}/minggu-${week.week}`,
          key === "pedagogiWeeks" ? "Pedagogi · Minggu" : key === "kurikulumWeeks" ? "Kurikulum · Minggu" : key === "psikologiWeeks" ? "Psikologi · Minggu" : key === "kokurikulumWeeks" ? "Kokurikulum · Minggu" : "Inklusif · Minggu"
        );
      });
    });

    const addEvents = (list, category) => {
      (Array.isArray(list) ? list : []).forEach((ev) => {
        if (!ev.start) return;
        const hash = ev.start <= "2026-12-31" ? "#bulan-2026-12" : `#bulan-${Number(ev.start.slice(5, 7))}`;
        add(ev.title, `${formatCalRange(ev)} ${ev.code || ""} ${ev.note || ""}`, `/takwim${hash}`, category);
      });
    };
    addEvents(content.takwimEvents, "Takwim · Peristiwa");
    addEvents(content.takwimSubEvents, "Takwim · Catatan");

    const refs = content.meta && content.meta.pages ? content.meta.pages.sejarahRefs : null;
    if (refs) {
      add(
        "Rujukan asas Sejarah Pendidikan",
        `${refs.card1Title || ""} ${refs.card1Desc || ""} ${refs.card2Title || ""} ${refs.card3Title || ""} ${refs.card4Title || ""} ${refs.card4Desc || ""}`,
        "/kursus/sejarah-pendidikan-malaysia#rujukan",
        "Sejarah · Rujukan"
      );
    }

    const diaryNames = { taqi: "Taqi", huzaifa: "Huzaifa" };
    Object.entries(content.diaries && typeof content.diaries === "object" ? content.diaries : {}).forEach(([slug, list]) => {
      add(`Diari ${diaryNames[slug] || slug}`, "Diari individu catatan bertarikh", `/individu/${slug}`, "Individu · Diari");
      (Array.isArray(list) ? list : []).forEach((entry) => {
        add(
          `${diaryNames[slug] || slug} · ${entry.title || entry.date || "Catatan diari"}`,
          `${entry.date || ""} ${entry.text || ""}`,
          `/individu/${slug}`,
          "Individu · Diari"
        );
      });
    });
    (Array.isArray(content.groups) ? content.groups : []).forEach((group) => {
      add(`Diari ${group.name || group.slug}`, "Diari kumpulan catatan bertarikh", `/kumpulan/${group.slug}`, "Kumpulan · Diari");
      (Array.isArray(group.entries) ? group.entries : []).forEach((entry) => {
        add(
          `${group.name || group.slug} · ${entry.title || entry.date || "Catatan diari"}`,
          `${entry.date || ""} ${entry.text || ""}`,
          `/kumpulan/${group.slug}`,
          "Kumpulan · Diari"
        );
      });
    });

    return items;
  }

  function chatSnippet(item, tokens) {
    const body = item.body || "";
    const normBody = normText(body);
    let idx = -1;
    tokens.forEach((token) => {
      const i = normBody.indexOf(token);
      if (i >= 0 && (idx < 0 || i < idx)) idx = i;
    });
    if (idx < 0) return body.slice(0, 150) + (body.length > 150 ? "…" : "");
    const start = Math.max(0, idx - 70);
    const end = Math.min(body.length, idx + 110);
    return (start > 0 ? "…" : "") + body.slice(start, end) + (end < body.length ? "…" : "");
  }

  function rankChatResults(query) {
    const content = currentContent();
    const nq = normText(query);
    const stop = new Set(["yang", "dan", "di", "ke", "dari", "untuk", "adalah", "itu", "ini", "dalam", "pada", "dengan", "atau", "juga", "ada", "apa", "saya", "nak", "mahu", "tolong", "cari", "maklumat", "tentang", "blog", "tanya", "tunjuk"]);
    const tokens = nq
      .split(/[^a-z0-9]+/)
      .filter((t) => (t.length > 1 || /^\d$/.test(t)) && !stop.has(t));
    const items = buildChatIndex(content)
      .map((item) => {
        const titleN = normText(item.title);
        const bodyN = normText(item.body);
        const catN = normText(item.category);
        let score = 0;
        tokens.forEach((token) => {
          if (titleN.includes(token)) score += 6;
          if (/^\d$/.test(token) && titleN.startsWith(`minggu ${token}:`)) score += 12;
          if (catN.includes(token)) score += 2;
          if (bodyN.includes(token)) score += 1;
        });
        const phrase = nq.trim();
        if (phrase.length > 3) {
          if (titleN.includes(phrase)) score += 10;
          else if (bodyN.includes(phrase)) score += 4;
        }
        return { item, score };
      })
      .filter((entry) => entry.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 5);
    return { items, tokens };
  }

  async function askAi(query) {
    const ranked = (() => {
      try {
        return rankChatResults(query);
      } catch {
        return { items: [], tokens: [] };
      }
    })();
    const contextText = ranked.items
      .map(({ item }) => `- ${item.title} (${item.category || "Blog"}): ${chatSnippet(item, ranked.tokens)}`)
      .join("\n");
    const messages = [
      {
        role: "user",
        content: contextText ? `Soalan: ${query}\n\nKonteks blog yang mungkin berkaitan (abaikan jika tidak relevan dengan soalan):\n${contextText}` : query,
      },
    ];
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 30000);
    let raceTimer = 0;
    try {
      let data = null;
      if (GAS_MODE) {
        const timeoutP = new Promise((_, reject) => {
          raceTimer = window.setTimeout(() => reject(new Error("timeout")), 30000);
        });
        timeoutP.catch(() => {});
        data = await Promise.race([gasPost({ action: "ai", messages }), timeoutP]);
      } else {
        const res = await fetch("/api/ai-chat", {
          method: "POST",
          headers: { "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify({ messages }),
          signal: controller.signal,
        });
        data = await res.json().catch(() => null);
        if (!res.ok) return "";
      }
      if (data && typeof data.text === "string" && data.text.trim())
        return data.text.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
      return "";
    } catch {
      return "";
    } finally {
      window.clearTimeout(timer);
      if (raceTimer) window.clearTimeout(raceTimer);
    }
  }

  async function answerChatQuery(query) {
    if (!els.chatMessages) return;
    const userWrap = el("div", { class: "chat-msg user" }, el("p", { text: query }));
    els.chatMessages.append(userWrap);

    const nq = normText(query);
    const content = currentContent();

    const isSpecialQuery =
      /^(hi|hello|hai|halo|hei|assalamualaikum|salam)\b/.test(nq.trim()) ||
      nq.includes("log in") ||
      nq.includes("login") ||
      nq.includes("log masuk") ||
      nq.includes("kata laluan") ||
      nq.includes("password") ||
      (nq.includes("kursus") &&
        (nq.includes("senarai") || nq.includes("apa") || nq.includes("semua") || nq.includes("yang ada")));

    if (!isSpecialQuery) {
      const typing = el("div", { class: "chat-msg bot" }, el("p", { text: "TaHu AI (NVIDIA Nemotron) sedang berfikir…" }));
      els.chatMessages.append(typing);
      els.chatMessages.scrollTop = els.chatMessages.scrollHeight;
      try {
        const aiText = await askAi(query);
        typing.remove();
        if (aiText) {
          const aiWrap = el("div", { class: "chat-msg bot" });
          aiWrap.append(el("p", { class: "chat-ai-label", text: "TaHu AI · NVIDIA Nemotron" }));
          aiText.split(/\n{2,}/).forEach((para) => {
            const t = para.trim();
            if (t) aiWrap.append(el("p", { text: t }));
          });
          els.chatMessages.append(aiWrap);
          els.chatMessages.scrollTop = els.chatMessages.scrollHeight;
          return;
        }
      } catch {
        typing.remove();
      }
    }

    const botWrap = el("div", { class: "chat-msg bot" });
    els.chatMessages.append(botWrap);

    if (/^(hi|hello|hai|halo|hei|assalamualaikum|salam)\b/.test(nq.trim())) {
      botWrap.append(
        el("p", { text: "Waalaikumussalam! Saya boleh membantu mencari maklumat dalam blog ini. Tanya saya tentang kursus, mana-mana minggu pembelajaran, artikel sejarah, atau peristiwa dalam Takwim." })
      );
    } else if (nq.includes("log in") || nq.includes("login") || nq.includes("log masuk") || nq.includes("kata laluan") || nq.includes("password")) {
      botWrap.append(el("p", { text: "Untuk menyunting blog ini, anda perlu log masuk dahulu melalui menu Log In. Pembacaan kekal terbuka kepada semua orang." }));
    } else if (nq.includes("kursus") && (nq.includes("senarai") || nq.includes("apa") || nq.includes("semua") || nq.includes("yang ada"))) {
      botWrap.append(el("p", { text: "Blog ini mempunyai enam kursus terbuka:" }));
      botWrap.append(
        el("p", {
          text: "Sejarah Pendidikan di Malaysia, Pedagogi Sekolah Rendah, Pengajian Pendidikan Inklusif, Psikologi Pendidikan, Kurikulum Sekolah Rendah dan Pengurusan Kokurikulum.",
        })
      );
    } else {
      const ranked = rankChatResults(query);
      const scored = ranked.items;

      if (!scored.length) {
        botWrap.append(
          el("p", { text: "Maaf, saya tidak menjumpai maklumat yang sepadan dengan soalan itu dalam blog ini. Cuba gunakan kata kunci yang lebih khusus — contohnya nama kursus, tajuk minggu, nama peristiwa Takwim, atau kod kursus (EDUP7013, PSRP7023, PKUK7043, EDUP7023, PSRK7013, MPU7011)." })
        );
      } else {
        botWrap.append(el("p", { text: `Saya jumpa ${scored.length} hasil berkaitan (carian tempatan):` }));
        scored.forEach(({ item }) => {
          botWrap.append(el("p", { text: `${item.category ? `${item.category} — ` : ""}${item.title}` }));
        });
      }
    }

    els.chatMessages.scrollTop = els.chatMessages.scrollHeight;
  }

  const INDIVIDUAL_NAMES = { taqi: "Taqi", huzaifa: "Huzaifa" };

  function diaryInfo(content) {
    if (!DIARY_CFG || !content) return null;
    if (DIARY_CFG.type === "kumpulan") {
      if (!Array.isArray(content.groups)) content.groups = [];
      const groups = content.groups;
      let gi = groups.findIndex((g) => g.slug === DIARY_CFG.slug);
      if (gi < 0) {
        if (DIARY_CFG.slug !== "kumpulan-1") return null;
        groups.unshift({ slug: "kumpulan-1", name: "Kumpulan TaHu", entries: [] });
        gi = 0;
      }
      if (!Array.isArray(groups[gi].entries)) groups[gi].entries = [];
      return {
        list: groups[gi].entries,
        name: groups[gi].name || DIARY_CFG.slug,
        prefix: `groups.${gi}.entries`,
      };
    }
    if (!content.diaries || typeof content.diaries !== "object") content.diaries = {};
    if (!Array.isArray(content.diaries[DIARY_CFG.slug])) content.diaries[DIARY_CFG.slug] = [];
    return {
      list: content.diaries[DIARY_CFG.slug],
      name: INDIVIDUAL_NAMES[DIARY_CFG.slug] || DIARY_CFG.slug,
      prefix: `diaries.${DIARY_CFG.slug}`,
    };
  }

  function diaryVideoEmbed(url) {
    const m = (url || "").match(/(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/)|youtu\.be\/)([\w-]{6,})/);
    return m ? `https://www.youtube.com/embed/${m[1]}` : null;
  }

  function renderDiaryPage(content) {
    if (!DIARY_CFG || !els.diaryEntries) return;
    const isGroup = DIARY_CFG.type === "kumpulan";
    const info = diaryInfo(content);

    if (els.diaryEyebrow)
      els.diaryEyebrow.textContent = isGroup ? "Kumpulan · Diari kumpulan" : "Individu · Diari peribadi";
    if (els.diaryTitle) els.diaryTitle.textContent = info ? info.name : DIARY_CFG.slug;
    if (els.diaryLead)
      els.diaryLead.textContent = info
        ? isGroup
          ? "Catatan, bahan dan aktiviti kumpulan ini."
          : "Catatan peribadi — tarikh, ayat, gambar, PDF dan video yang ditambah dari semasa ke semasa."
        : "Halaman diari ini tidak ditemui. Sila kembali ke menu dan pilih halaman yang betul.";
    if (els.diaryAddWrap) els.diaryAddWrap.hidden = !state.loggedIn || !info;

    els.diaryEntries.replaceChildren();
    if (!info) {
      els.diaryEntries.append(el("p", { class: "diary-empty", text: "Diari ini tidak ditemui." }));
      return;
    }

    const sorted = info.list
      .map((entry, index) => ({ entry, index }))
      .sort((a, b) => (b.entry.date || "").localeCompare(a.entry.date || "") || b.index - a.index);

    if (!sorted.length) {
      els.diaryEntries.append(el("p", { class: "diary-empty", text: "Belum ada catatan lagi." }));
      return;
    }

    sorted.forEach(({ entry, index }) => {
      const card = el("article", { class: "diary-entry" });
      if (entry.date) card.append(el("p", { class: "diary-date", text: formatCalDate(entry.date) }));
      if (entry.title) {
        card.append(
          field("h3", entry.title, `${info.prefix}.${index}.title`, {
            className: "diary-entry-title",
            label: "Tajuk catatan diari",
            placeholder: "Tajuk catatan",
          })
        );
      }
      card.append(
        field("div", entry.text, `${info.prefix}.${index}.text`, {
          className: "diary-entry-text",
          label: "Ayat catatan diari",
          placeholder: "Tulis ayat catatan…",
          multiline: true,
        })
      );
      if (entry.pdf) {
        card.append(
          el(
            "a",
            { class: "btn btn-ghost diary-pdf-link", href: entry.pdf, target: "_blank", rel: "noopener noreferrer" },
            "Lihat PDF"
          )
        );
      }
      if (entry.image) {
        card.append(
          el("img", { class: "diary-image", src: entry.image, alt: entry.title || "Gambar diari", loading: "lazy", decoding: "async" })
        );
      }
      if (entry.video) {
        const embedUrl = diaryVideoEmbed(entry.video);
        if (embedUrl) {
          card.append(
            el("iframe", {
              class: "diary-video-frame",
              src: embedUrl,
              title: "Video diari",
              loading: "lazy",
              allow: "accelerometer; autoplay; encrypted-media; picture-in-picture",
              allowfullscreen: true,
            })
          );
        } else {
          card.append(
            el("video", { class: "diary-video-frame", src: entry.video, controls: true, preload: "metadata" })
          );
        }
      }
      if (state.loggedIn) {
        card.append(
          el(
            "button",
            { class: "btn btn-ghost diary-delete", type: "button", onclick: () => deleteDiaryEntry(index) },
            "Padam catatan"
          )
        );
      }
      els.diaryEntries.append(card);
    });
  }

  async function saveDiaryContent(content) {
    try {
      return await saveContentToServer({
        ...content,
        editor: state.username || state.editorName || "Penyunting tanpa nama",
      });
    } catch (error) {
      if (error && error.status === 401) {
        state.loggedIn = false;
        state.username = "";
        setGasToken("");
        updateLoginUI();
        requireLogin();
        return null;
      }
      throw error;
    }
  }

  async function submitDiaryEntry(event) {
    event.preventDefault();
    if (!requireLogin()) return;
    const showError = (msg) => {
      if (els.diaryError) {
        els.diaryError.hidden = false;
        els.diaryError.textContent = msg;
      }
    };
    const date = els.diaryDate ? els.diaryDate.value : "";
    const text = els.diaryText ? els.diaryText.value.trim() : "";
    if (!date || !text) {
      showError("Sila isi tarikh dan ayat catatan terlebih dahulu.");
      return;
    }
    const urlOk = (v) =>
      !v || (v.startsWith("/") && !v.startsWith("//")) || /^https?:\/\/[^\s<>"']+$/i.test(v);
    const pdf = els.diaryPdf ? els.diaryPdf.value.trim() : "";
    const image = els.diaryImage ? els.diaryImage.value.trim() : "";
    const video = els.diaryVideo ? els.diaryVideo.value.trim() : "";
    if (!urlOk(pdf) || !urlOk(image) || !urlOk(video)) {
      showError("Pautan PDF, gambar atau video tidak sah. Gunakan pautan bermula dengan / atau https://");
      return;
    }
    if (els.diaryError) els.diaryError.hidden = true;

    const content = clone(currentContent());
    const info = diaryInfo(content);
    if (!info) {
      showError("Diari ini tidak ditemui.");
      return;
    }
    info.list.push({
      id: uid("diary"),
      date,
      title: els.diaryEntryTitle ? els.diaryEntryTitle.value.trim() : "",
      text,
      pdf,
      image,
      video,
    });

    try {
      const saved = await saveDiaryContent(content);
      if (!saved) return;
      state.server = saved;
      if (els.diaryForm) els.diaryForm.reset();
      renderDiaryPage(saved);
      toast("Catatan diari disimpan.", "success");
    } catch (error) {
      showError(`Gagal menyimpan: ${error.message}`);
    }
  }

  async function deleteDiaryEntry(index) {
    if (!requireLogin()) return;
    if (!window.confirm("Padam catatan diari ini?")) return;
    const content = clone(currentContent());
    const info = diaryInfo(content);
    if (!info) return;
    info.list.splice(index, 1);
    try {
      const saved = await saveDiaryContent(content);
      if (!saved) return;
      state.server = saved;
      renderDiaryPage(saved);
      toast("Catatan diari dipadam.", "info");
    } catch (error) {
      toast(`Gagal memadam: ${error.message}`, "error");
    }
  }

  const WEEK_QUIZ_SECONDS = 40;
  const weekQuizState = { pool: [], count: 10, remaining: [], currentSet: [], current: 0, score: 0, timeLeft: WEEK_QUIZ_SECONDS, timer: null, answered: false, bound: false };

  function weekQuizShuffle(array) {
    const shuffled = array.slice();
    for (let i = shuffled.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    return shuffled;
  }

  function weekQuizStopTimer() {
    if (weekQuizState.timer) clearInterval(weekQuizState.timer);
    weekQuizState.timer = null;
  }

  function weekQuizShowScreen(name) {
    const screens = [
      [els.weekQuizIntro, "intro"],
      [els.weekQuizQuestionScreen, "question"],
      [els.weekQuizResultScreen, "result"],
    ];
    screens.forEach(([screen, screenName]) => {
      if (!screen) return;
      const on = screenName === name;
      screen.style.display = on ? "block" : "none";
      screen.classList.toggle("active", on);
    });
  }

  function weekQuizStartTimer() {
    weekQuizState.timeLeft = WEEK_QUIZ_SECONDS;
    if (els.weekQuizTime) els.weekQuizTime.textContent = weekQuizState.timeLeft + "s";
    if (els.weekQuizTimerFill) els.weekQuizTimerFill.style.width = "100%";
    weekQuizStopTimer();
    weekQuizState.timer = setInterval(() => {
      weekQuizState.timeLeft -= 1;
      if (els.weekQuizTime) els.weekQuizTime.textContent = weekQuizState.timeLeft + "s";
      if (els.weekQuizTimerFill) els.weekQuizTimerFill.style.width = Math.max(0, weekQuizState.timeLeft / WEEK_QUIZ_SECONDS * 100) + "%";
      if (weekQuizState.timeLeft <= 0) {
        weekQuizStopTimer();
        weekQuizHandleTimeout();
      }
    }, 1000);
  }

  function weekQuizRenderQuestion() {
    const item = weekQuizState.currentSet[weekQuizState.current];
    if (!item) return;
    if (els.weekQuizQNum) els.weekQuizQNum.textContent = weekQuizState.current + 1;
    if (els.weekQuizQuestion) els.weekQuizQuestion.textContent = item.q;
    if (els.weekQuizOptions) {
      els.weekQuizOptions.innerHTML = "";
      item.o.forEach((opt, i) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "kuiz-opt";
        btn.textContent = String.fromCharCode(65 + i) + ". " + opt;
        btn.dataset.index = i;
        btn.addEventListener("click", () => weekQuizHandleAnswer(i));
        els.weekQuizOptions.appendChild(btn);
      });
    }
    if (els.weekQuizFeedback) els.weekQuizFeedback.style.display = "none";
    weekQuizState.answered = false;
    weekQuizStartTimer();
  }

  function weekQuizMarkButtons(chosen) {
    const item = weekQuizState.currentSet[weekQuizState.current];
    if (!item || !els.weekQuizOptions) return;
    els.weekQuizOptions.querySelectorAll(".kuiz-opt").forEach((b, i) => {
      b.disabled = true;
      if (i === item.a) b.classList.add("correct");
      if (i === chosen && i !== item.a) b.classList.add("wrong");
    });
  }

  function weekQuizHandleAnswer(idx) {
    if (weekQuizState.answered) return;
    weekQuizState.answered = true;
    weekQuizStopTimer();
    const item = weekQuizState.currentSet[weekQuizState.current];
    if (!item) return;
    weekQuizMarkButtons(idx);
    if (els.weekQuizFeedback) {
      if (idx === item.a) {
        weekQuizState.score += 1;
        els.weekQuizFeedback.textContent = "Betul! " + (item.x || "");
        els.weekQuizFeedback.className = "kuiz-feedback correct";
      } else {
        els.weekQuizFeedback.textContent = "Salah. " + (item.x || "");
        els.weekQuizFeedback.className = "kuiz-feedback wrong";
      }
      els.weekQuizFeedback.style.display = "block";
    }
    setTimeout(weekQuizNext, 1500);
  }

  function weekQuizHandleTimeout() {
    if (weekQuizState.answered) return;
    weekQuizState.answered = true;
    const item = weekQuizState.currentSet[weekQuizState.current];
    if (!item) return;
    weekQuizMarkButtons(-1);
    if (els.weekQuizFeedback) {
      els.weekQuizFeedback.textContent = "Masa tamat. " + (item.x || "");
      els.weekQuizFeedback.className = "kuiz-feedback wrong";
      els.weekQuizFeedback.style.display = "block";
    }
    setTimeout(weekQuizNext, 1500);
  }

  function weekQuizNext() {
    weekQuizState.current += 1;
    if (weekQuizState.current < weekQuizState.currentSet.length) {
      weekQuizRenderQuestion();
    } else {
      weekQuizShowResult();
    }
  }

  function weekQuizShowResult() {
    weekQuizStopTimer();
    weekQuizShowScreen("result");
    const total = weekQuizState.currentSet.length || weekQuizState.count || 10;
    if (els.weekQuizScore) els.weekQuizScore.textContent = weekQuizState.score + " / " + total;
    const pct = Math.round((weekQuizState.score / total) * 100);
    if (els.weekQuizResultTitle && els.weekQuizResultMsg) {
      if (pct >= 80) {
        els.weekQuizResultTitle.textContent = "Hebat!";
        els.weekQuizResultMsg.textContent = "Anda memahami topik minggu ini dengan baik. Cuba lagi untuk set soalan baharu!";
      } else if (pct >= 50) {
        els.weekQuizResultTitle.textContent = "Bagus!";
        els.weekQuizResultMsg.textContent = "Anda mempunyai asas yang baik. Jawab semula untuk set soalan rawak yang baharu.";
      } else {
        els.weekQuizResultTitle.textContent = "Cuba Lagi!";
        els.weekQuizResultMsg.textContent = "Baca semula penerangan minggu ini, kemudian jawab semula dengan set soalan baharu.";
      }
    }
  }

  function weekQuizPickSet() {
    const pool = weekQuizState.pool;
    const count = Math.min(Math.max(1, weekQuizState.count || 10), pool.length);
    let remaining = weekQuizState.remaining;
    if (remaining.length < count) {
      // Bina semula bakti daripada soalan yang belum digunakan; elak set sebelumnya jika boleh.
      const previous = new Set(weekQuizState.currentSet);
      const fresh = pool.filter((item) => !previous.has(item));
      remaining = weekQuizShuffle(fresh.length >= count ? fresh : pool);
    }
    const picked = remaining.slice(0, count);
    weekQuizState.remaining = remaining.slice(count);
    return picked;
  }

  function weekQuizBegin() {
    if (!weekQuizState.pool.length) return;
    const picked = weekQuizPickSet();
    weekQuizState.currentSet = picked;
    if (els.weekQuizQTotal) els.weekQuizQTotal.textContent = picked.length;
    weekQuizState.current = 0;
    weekQuizState.score = 0;
    weekQuizState.timeLeft = WEEK_QUIZ_SECONDS;
    weekQuizStopTimer();
    weekQuizShowScreen("question");
    weekQuizRenderQuestion();
  }

  function setupWeekQuiz(week, num) {
    weekQuizStopTimer();
    const pool = (Array.isArray(week.quiz) ? week.quiz : []).filter(
      (item) => item && item.q && Array.isArray(item.o) && item.o.length >= 2
    );
    const requested = Math.round(Number(week.quizCount));
    const count = pool.length ? Math.min(Math.max(1, Number.isFinite(requested) && requested > 0 ? requested : 10), pool.length) : 0;
    weekQuizState.pool = pool;
    weekQuizState.count = count || 10;
    weekQuizState.remaining = [];
    weekQuizState.currentSet = [];
    weekQuizState.current = 0;
    weekQuizState.score = 0;
    if (els.weekQuizQTotal) els.weekQuizQTotal.textContent = count || 10;
    if (els.weekQuiz) els.weekQuiz.hidden = !pool.length;
    if (!pool.length) return;
    if (els.weekQuizTitle) els.weekQuizTitle.textContent = `Kuiz Minggu ${num}: ${week.title || ""}`;
    if (els.weekQuizText) {
      els.weekQuizText.textContent = `${count} soalan dipilih secara rawak daripada bank ${pool.length} soalan minggu ini. Setiap soalan diberi masa ${WEEK_QUIZ_SECONDS} saat. Klik Jawab Semula selepas tamat untuk set baharu daripada baki bank.`;
    }
    weekQuizShowScreen("intro");
    if (!weekQuizState.bound) {
      if (els.weekQuizStartBtn) els.weekQuizStartBtn.addEventListener("click", weekQuizBegin);
      if (els.weekQuizRestartBtn) els.weekQuizRestartBtn.addEventListener("click", weekQuizBegin);
      if (els.weekQuizCloseBtn) {
        els.weekQuizCloseBtn.addEventListener("click", () => {
          weekQuizStopTimer();
          weekQuizShowScreen("intro");
        });
      }
      weekQuizState.bound = true;
    }
  }

  function renderWeekMenu(content) {
    renderWeekList(els.weekMenuList, content.pedagogiWeeks, "/kursus/pedagogi-sekolah-rendah");
    renderWeekList(
      els.inklusifWeekMenuList,
      content.inklusifWeeks,
      "/kursus/pengajian-pendidikan-inklusif"
    );
    renderWeekList(
      els.kurikulumWeekMenuList,
      content.kurikulumWeeks,
      "/kursus/kurikulum-sekolah-rendah"
    );
    renderWeekList(
      els.psikologiWeekMenuList,
      content.psikologiWeeks,
      "/kursus/psikologi-pendidikan"
    );
    renderWeekList(
      els.kokurikulumWeekMenuList,
      content.kokurikulumWeeks,
      "/kursus/pengurusan-kokurikulum"
    );
  }

  function renderWeekDetail(content) {
    if (!els.weekTitle || !els.weekDetails) return;
    const list = Array.isArray(content[WEEK_CFG.key]) ? content[WEEK_CFG.key] : [];
    const index = list.findIndex((week) => Number(week.week) === WEEK);

    if (els.weekBreadcrumb) {
      els.weekBreadcrumb.href = WEEK_CFG.base;
      els.weekBreadcrumb.textContent = WEEK_CFG.name;
    }
    if (els.weekAll) els.weekAll.href = `${WEEK_CFG.base}#${WEEK_CFG.anchor}`;

    if (index < 0) {
      if (els.weekEyebrow) els.weekEyebrow.textContent = `${WEEK_CFG.name} · ${WEEK_CFG.code}`;
      els.weekTitle.textContent = "Minggu tidak ditemui";
      els.weekDetails.textContent =
        "Laman minggu ini tidak wujud. Sila kembali ke senarai Minggu 1 hingga 14 di halaman kursus ini.";
      if (els.weekFileBox) els.weekFileBox.hidden = true;
      if (els.weekNoFile) els.weekNoFile.hidden = true;
      if (els.weekExplain) els.weekExplain.hidden = true;
      if (els.weekExplainContent) els.weekExplainContent.hidden = true;
      weekQuizStopTimer();
      if (els.weekQuiz) els.weekQuiz.hidden = true;
      if (els.weekGallery) {
        els.weekGallery.hidden = true;
        els.weekGallery.replaceChildren();
      }
      if (els.weekPrev) els.weekPrev.hidden = true;
      if (els.weekNext) els.weekNext.hidden = true;
      document.title = `Minggu tidak ditemui — ${content.meta.title}`;
      return;
    }

    const week = list[index];
    const num = Number(week.week);
    if (els.weekEyebrow) els.weekEyebrow.textContent = `${WEEK_CFG.name} · Minggu ${num}`;

    applyField(els.weekTitle, week.title, `${WEEK_CFG.key}.${index}.title`, {
      label: `Tajuk minggu ${num}`,
      placeholder: `Tajuk minggu ${num}`,
    });
    applyField(els.weekDetails, week.details, `${WEEK_CFG.key}.${index}.details`, {
      label: `Kandungan minggu ${num}`,
      placeholder: "Tulis kandungan minggu ini…",
      multiline: true,
    });

    if (els.weekMedia) {
      const hasMedia = Boolean(week.mindmap || week.video || week.slides);
      els.weekMedia.hidden = !hasMedia;
      if (els.weekMindmapWrap) els.weekMindmapWrap.hidden = !week.mindmap;
      if (week.mindmap && els.weekMindmap) els.weekMindmap.src = week.mindmap;
      if (els.weekMindmapCaption) els.weekMindmapCaption.textContent = week.mindmapCaption || "";
      if (els.weekVideo) {
        els.weekVideo.hidden = !week.video;
        if (week.video && els.weekVideo.getAttribute("src") !== week.video) els.weekVideo.src = week.video;
        if (!week.video) els.weekVideo.removeAttribute("src");
      }
      if (els.weekMediaActions) els.weekMediaActions.hidden = !week.slides;
      if (week.slides && els.weekSlidesLink) {
        els.weekSlidesLink.href = week.slides;
        const cleanSlides = String(week.slides).split(/[?#]/)[0].toLowerCase();
        els.weekSlidesLink.textContent = cleanSlides.endsWith(".pdf")
          ? "Muat turun slaid (PDF)"
          : cleanSlides.endsWith(".pptx") || cleanSlides.endsWith(".ppt")
            ? "Muat turun slaid (PPTX)"
            : "Muat turun slaid";
      }
    }

    if (els.weekGallery) {
      const gallery = (Array.isArray(week.gallery) ? week.gallery : []).filter((item) => item && item.src);
      els.weekGallery.hidden = !gallery.length;
      if (gallery.length) {
        const galleryFrag = document.createDocumentFragment();
        galleryFrag.append(
          el("p", { class: "week-explain-eyebrow", text: `Nota grafik Minggu ${num}` }),
          el("h2", { text: week.galleryTitle || week.title || `Minggu ${num}` })
        );
        const grid = el("div", { class: "week-gallery-grid" });
        gallery.forEach((item, galleryIndex) => {
          const label = item.caption || `${week.title || `Minggu ${num}`} — nota ${galleryIndex + 1}`;
          const figure = el("figure", { class: "week-gallery-item" });
          const link = el(
            "a",
            {
              class: "week-gallery-link",
              href: item.src,
              target: "_blank",
              rel: "noopener noreferrer",
              "aria-label": `Buka ${label} dalam tab baharu`,
            },
            el("img", {
              src: item.src,
              alt: item.alt || label,
              loading: "lazy",
              decoding: "async",
            })
          );
          figure.append(link, el("figcaption", { text: label }));
          grid.append(figure);
        });
        galleryFrag.append(grid);
        els.weekGallery.replaceChildren(galleryFrag);
      } else {
        els.weekGallery.replaceChildren();
      }
    }

    setupWeekQuiz(week, num);

    document.title = `Minggu ${num}: ${week.title || ""} — ${content.meta.title}`;

    if (els.weekExplainContent) {
      const blocks = Array.isArray(week.explain) ? week.explain : [];
      const frag = document.createDocumentFragment();
      if (blocks.length) {
        frag.append(
          el("p", { class: "week-explain-eyebrow", text: `Penerangan Minggu ${num}` }),
          el("h2", { text: week.title || `Minggu ${num}` })
        );
        blocks.forEach((block, blockIndex) => {
          frag.append(
            field("h3", block.heading, `${WEEK_CFG.key}.${index}.explain.${blockIndex}.heading`, {
              label: `Tajuk penerangan minggu ${num}`,
              placeholder: "Tajuk penerangan",
            }),
            field("p", block.body, `${WEEK_CFG.key}.${index}.explain.${blockIndex}.body`, {
              label: `Penerangan minggu ${num}`,
              placeholder: "Tulis penerangan minggu ini…",
              multiline: true,
            })
          );
        });
      }
      els.weekExplainContent.replaceChildren(frag);
      els.weekExplainContent.hidden = !blocks.length;
    }

    if (els.weekExplain) els.weekExplain.hidden = !(WEEK_COURSE === "pedagogi" && num === 1);

    const hasFile = Boolean(week.file);
    if (els.weekFileBox) els.weekFileBox.hidden = !hasFile;
    if (els.weekNoFile) els.weekNoFile.hidden = hasFile;
    if (hasFile) {
      if (els.weekFileLabel) els.weekFileLabel.textContent = week.fileLabel || "Dokumen PDF";
      if (els.weekPdfView) els.weekPdfView.href = week.file;
      if (els.weekPdfDownload) {
        els.weekPdfDownload.href = week.file;
        els.weekPdfDownload.setAttribute("download", "");
      }
      if (els.weekPdfFrame && els.weekPdfFrame.getAttribute("src") !== week.file) {
        els.weekPdfFrame.setAttribute("src", week.file);
      }
    } else if (els.weekPdfFrame) {
      els.weekPdfFrame.removeAttribute("src");
    }

    const prevWeek = index > 0 ? list[index - 1] : null;
    const nextWeek = index < list.length - 1 ? list[index + 1] : null;
    if (els.weekPrev) {
      els.weekPrev.hidden = !prevWeek;
      if (prevWeek) {
        els.weekPrev.href = weekUrl(Number(prevWeek.week));
        els.weekPrev.textContent = `← Minggu ${Number(prevWeek.week)}`;
      }
    }
    if (els.weekNext) {
      els.weekNext.hidden = !nextWeek;
      if (nextWeek) {
        els.weekNext.href = weekUrl(Number(nextWeek.week));
        els.weekNext.textContent = `Minggu ${Number(nextWeek.week)} →`;
      }
    }
  }

  function renderArticles(content, course, container) {
    const fragment = document.createDocumentFragment();
    const list = Array.isArray(content.articles) ? content.articles : [];
    let visible = 0;

    list.forEach((article, index) => {
      if (courseOf(article) !== course) return;

      const isFeatured = visible === 0;
      visible += 1;
      const minutes = readingTime(article.body);
      const card = el("article", { class: `post-card${isFeatured ? " featured" : ""}` });

      const top = el(
        "div",
        { class: "post-top" },
        field("span", article.category, `articles.${index}.category`, {
          className: "chip",
          label: "Kategori artikel",
          placeholder: "Kategori",
        }),
        field("span", article.year, `articles.${index}.year`, {
          className: "post-year",
          label: "Tahun artikel",
          placeholder: "Tahun",
        })
      );

      const title = field("h3", article.title, `articles.${index}.title`, {
        className: "post-title",
        label: "Tajuk artikel",
        placeholder: "Tajuk artikel",
      });

      const excerpt = field("p", article.excerpt, `articles.${index}.excerpt`, {
        className: "post-excerpt",
        label: "Ringkasan artikel",
        placeholder: "Tulis ringkasan pendek…",
        multiline: true,
      });

      const foot = el("div", { class: "post-foot" });

      if (state.editing) {
        foot.append(
          el("span", { class: "read-time", text: `${minutes} min baca` }),
          el(
            "div",
            { class: "post-tools" },
            el(
              "button",
              {
                class: "full-edit",
                type: "button",
                onclick: (event) => {
                  event.stopPropagation();
                  openArticle(article.id);
                },
              },
              icon("pencil"),
              "Sunting penuh"
            ),
            el(
              "button",
              {
                class: "icon-btn",
                type: "button",
                title: "Buang artikel ini",
                "aria-label": `Buang artikel ${article.title}`,
                onclick: (event) => {
                  event.stopPropagation();
                  deleteArticle(index);
                },
              },
              icon("trash")
            )
          )
        );
      } else {
        card.classList.add("clickable");
        card.addEventListener("click", (event) => {
          if (event.target.closest("button, a, [contenteditable]")) return;
          openArticle(article.id);
        });

        foot.append(
          el("span", { class: "read-time", text: `${minutes} min baca` }),
          el(
            "button",
            {
              class: "post-open",
              type: "button",
              "aria-label": `Baca artikel: ${article.title}`,
              onclick: (event) => {
                event.stopPropagation();
                openArticle(article.id);
              },
            },
            "Baca",
            icon("arrow")
          )
        );
      }

      // Kad Topik Pedagogi tidak memaparkan gambar (teks sahaja)
      const media =
        course === "pedagogi"
          ? null
          : mediaFigure(article, `articles.${index}`, {
              className: "post-media",
              editable: false,
            });

      card.append(top);
      if (media) card.append(media);
      card.append(title, excerpt, foot);
      fragment.append(card);
    });

    if (!visible) {
      fragment.append(
        el(
          "div",
          { class: "empty-state" },
          state.editing
            ? course === "pedagogi"
              ? "Belum ada topik. Klik “+ Tambah topik” untuk menulis yang pertama."
              : "Belum ada artikel. Klik “+ Tambah artikel” untuk menulis yang pertama."
            : course === "pedagogi"
              ? "Belum ada topik dalam kursus ini."
              : "Belum ada artikel dalam arkib."
        )
      );
    }

    container.replaceChildren(fragment);
  }

  function renderBiodata(content) {
    if (!els.biodata) return;

    const list = Array.isArray(content.biodata)
      ? content.biodata
      : content.biodata && typeof content.biodata === "object"
        ? [content.biodata]
        : [];

    const fragment = document.createDocumentFragment();

    list.forEach((data, index) => {
      const path = `biodata.${index}`;
      const media = mediaFigure(data, path, {
        className: "biodata-media",
        placeholder: true,
        placeholderText: "Foto profil",
      });

      const metaItem = (label, value, fieldPath, placeholder) =>
        el(
          "div",
          { class: "biodata-meta-item" },
          el("dt", { text: label }),
          field("dd", value, fieldPath, { label, placeholder })
        );

      const meta = el(
        "dl",
        { class: "biodata-meta" },
        metaItem("Lokasi", data.location, `${path}.location`, "Lokasi anda"),
        metaItem("E-mel", data.email, `${path}.email`, "nama@contoh.com"),
        metaItem("Telefon", data.phone, `${path}.phone`, "+60 12-345 6789"),
        metaItem(
          "Pendidikan",
          data.education,
          `${path}.education`,
          "Latar belakang pendidikan"
        )
      );

      const quote =
        data.quote || state.editing
          ? el(
              "blockquote",
              { class: "biodata-quote" },
              field("p", data.quote, `${path}.quote`, {
                label: "Petikan peribadi",
                placeholder: "Tulis petikan atau cita-cita anda…",
                multiline: true,
              })
            )
          : null;

      const body = el(
        "div",
        { class: "biodata-body" },
        el("p", {
          class: "biodata-kicker",
          text: list.length > 1 ? `Profil penyunting ${index + 1}` : "Profil penyunting",
        }),
        field("h3", data.name, `${path}.name`, {
          className: "biodata-name",
          label: "Nama anda",
          placeholder: "Nama anda",
        }),
        field("p", data.role, `${path}.role`, {
          className: "biodata-role",
          label: "Peranan anda",
          placeholder: "Peranan atau jawatan",
        }),
        meta,
        field("p", data.bio, `${path}.bio`, {
          className: "biodata-bio",
          label: "Biodata ringkas",
          placeholder: "Tulis biodata ringkas tentang diri anda…",
          multiline: true,
        }),
        el(
          "div",
          { class: "biodata-interests" },
          el("span", { class: "biodata-label", text: "Minat" }),
          field("p", data.interests, `${path}.interests`, {
            className: "biodata-interests-text",
            label: "Minat dan bidang",
            placeholder: "Contoh: sejarah pendidikan, dasar bahasa, teknologi pembelajaran",
          })
        ),
        quote
      );

      fragment.append(el("article", { class: "biodata-card" }, media, body));
    });

    els.biodata.replaceChildren(fragment);
  }

  function renderEditState() {
    document.body.classList.toggle("editing", state.editing);
    els.editBar.hidden = !state.editing;
    els.editBtn.disabled = state.editing;
    els.editBtn.setAttribute("aria-pressed", String(state.editing));
    els.editBtnLabel.textContent = state.editing ? "Mod aktif" : "Sunting";

    if (state.editing && els.editorName.value !== state.editorName) {
      els.editorName.value = state.editorName;
    }

    updateDirtyUI();
  }

  function updateDirtyUI() {
    els.editHint.textContent = state.dirty
      ? "Perubahan belum disimpan."
      : "Klik mana-mana teks untuk mengubah.";
    els.saveBtn.textContent = state.saving ? "Menyimpan…" : "Simpan perubahan";
    els.saveBtn.disabled = state.saving;
    els.saveBtn.classList.toggle("is-dirty", state.dirty);
  }

  function markDirty() {
    if (!state.editing) return;
    if (!state.dirty) {
      state.dirty = true;
      updateDirtyUI();
    }
  }

  /* ---------------------------------------------------------------- */
  /* Modal artikel                                                     */
  /* ---------------------------------------------------------------- */

  function openArticle(id) {
    const content = currentContent();
    const article = content && content.articles.find((item) => item.id === id);
    if (!article) return;

    if (state.editing) syncDraftFromDOM();
    state.lastFocus = document.activeElement;
    state.modalId = id;
    renderModal();
    document.body.classList.add("modal-open");

    requestAnimationFrame(() => {
      const closeButton = els.modalRoot.querySelector(".modal-close");
      if (closeButton) closeButton.focus({ preventScroll: true });
    });
  }

  function closeModal() {
    const wasEditing = state.editing;
    if (wasEditing) syncDraftFromDOM();

    state.modalId = null;
    els.modalRoot.replaceChildren();
    document.body.classList.remove("modal-open");

    if (wasEditing) render();

    if (state.lastFocus && document.contains(state.lastFocus)) {
      state.lastFocus.focus({ preventScroll: true });
    }
    state.lastFocus = null;
  }

  function renderModal() {
    const content = currentContent();
    if (!content) return;

    const index = content.articles.findIndex((item) => item.id === state.modalId);
    if (index === -1) {
      state.modalId = null;
      els.modalRoot.replaceChildren();
      document.body.classList.remove("modal-open");
      return;
    }

    const article = content.articles[index];
    const minutes = readingTime(article.body);

    const overlay = el("div", { class: "modal-backdrop" });
    overlay.addEventListener("click", (event) => {
      if (event.target === overlay) closeModal();
    });

    const dialog = el("article", {
      class: `modal${state.editing ? " editing" : ""}`,
      role: "dialog",
      "aria-modal": "true",
      "aria-labelledby": "modal-title",
    });

    const closeButton = el(
      "button",
      {
        class: "modal-close",
        type: "button",
        "aria-label": "Tutup artikel",
        onclick: closeModal,
      },
      icon("close")
    );

    let meta;
    let title;
    let excerpt;
    let body;

    if (state.editing) {
      meta = el(
        "div",
        { class: "modal-meta" },
        field("span", article.category, `articles.${index}.category`, {
          className: "chip",
          label: "Kategori artikel",
          placeholder: "Kategori",
        }),
        field("span", article.year, `articles.${index}.year`, {
          className: "post-year",
          label: "Tahun artikel",
          placeholder: "Tahun",
        })
      );

      title = field("h2", article.title, `articles.${index}.title`, {
        className: "modal-title",
        label: "Tajuk artikel",
        placeholder: "Tajuk artikel",
      });
      title.id = "modal-title";

      excerpt = field("p", article.excerpt, `articles.${index}.excerpt`, {
        className: "modal-excerpt",
        label: "Ringkasan artikel",
        placeholder: "Tulis ringkasan pendek…",
        multiline: true,
      });

      body = field("div", article.body, `articles.${index}.body`, {
        className: "article-body",
        label: "Badan artikel",
        placeholder: "Tulis artikel penuh di sini…",
        multiline: true,
      });
    } else {
      meta = el(
        "div",
        { class: "modal-meta" },
        el("span", { class: "chip", text: article.category || "Catatan" }),
        el("span", { class: "post-year", text: article.year || "" })
      );

      title = el("h2", { class: "modal-title", id: "modal-title", text: article.title });
      excerpt = el("p", { class: "modal-excerpt", text: article.excerpt });
      body = el("div", { class: "article-body", text: article.body });
    }

    const footLeft = el("span", {
      class: "hint",
      text: state.editing
        ? "Klik teks untuk mengubah. Tekan “Simpan perubahan” di bar bawah untuk menyimpan."
        : `${minutes} min baca`,
    });

    const footRight = state.editing
      ? el("button", { class: "btn btn-ghost", type: "button", onclick: closeModal }, "Selesai")
      : el("button", { class: "btn btn-ghost", type: "button", onclick: closeModal }, "Tutup");

    const media = mediaFigure(article, `articles.${index}`, {
      className: "modal-media",
      editable: state.editing,
    });

    dialog.append(closeButton, meta);
    if (media) dialog.append(media);
    dialog.append(
      title,
      excerpt,
      body,
      el("div", { class: "modal-foot" }, footLeft, footRight)
    );
    overlay.append(dialog);
    els.modalRoot.replaceChildren(overlay);
  }

  /* ---------------------------------------------------------------- */
  /* Simpan / batal / tambah / buang                                   */
  /* ---------------------------------------------------------------- */

  function setByPath(root, path, value) {
    const parts = path.split(".");
    let target = root;

    for (let i = 0; i < parts.length - 1; i += 1) {
      target = target && target[parts[i]];
      if (!target) return;
    }

    const last = parts[parts.length - 1];
    if (target && typeof target === "object") target[last] = value;
  }

  function syncDraftFromDOM() {
    if (!state.editing || !state.draft) return;

    document.querySelectorAll("[data-path]").forEach((node) => {
      const value = (node.innerText || "")
        .replace(/\u00a0/g, " ")
        .replace(/\n{3,}/g, "\n\n")
        .trim();
      setByPath(state.draft, node.dataset.path, value);
    });

    document.querySelectorAll("[data-image-path]").forEach((node) => {
      setByPath(state.draft, node.dataset.imagePath, node.value.trim());
    });
    document.querySelectorAll("[data-image-credit-path]").forEach((node) => {
      setByPath(state.draft, node.dataset.imageCreditPath, node.value.trim());
    });
    document.querySelectorAll("[data-image-source-path]").forEach((node) => {
      setByPath(state.draft, node.dataset.imageSourcePath, node.value.trim());
    });
  }

  async function enterEdit() {
    if (state.editing || state.saving) return;
    if (!requireLogin()) return;

    els.editBtn.disabled = true;

    try {
      const latest = await loadContent();
      state.server = latest;
    } catch (error) {
      if (!state.server) {
        els.editBtn.disabled = false;
        toast("Arkib belum dimuatkan. Muat semula halaman dan cuba lagi.", "error");
        return;
      }
      toast("Tidak dapat menyegarkan arkib. Menyunting versi terakhir yang dimuatkan.", "info");
    }

    state.draft = clone(state.server);
    if (!Array.isArray(state.draft.biodata)) {
      state.draft.biodata =
        state.draft.biodata && typeof state.draft.biodata === "object"
          ? [state.draft.biodata]
          : [];
    }
    if (state.draft.biodata.length === 0) {
      state.draft.biodata.push({
        name: "",
        role: "",
        location: "",
        email: "",
        phone: "",
        education: "",
        interests: "",
        bio: "",
        quote: "",
        image: "",
        imageAlt: "",
        imageCredit: "",
        imageSource: "",
      });
    }
    state.editing = true;
    state.dirty = false;
    render();
    toast("Mod sunting aktif. Klik mana-mana teks untuk mengubahnya.", "info");
  }

  async function saveChanges() {
    if (!state.editing || state.saving) return;

    syncDraftFromDOM();
    state.editorName = els.editorName.value.trim().slice(0, 40);
    persistEditorName(state.editorName);

    state.saving = true;
    updateDirtyUI();

    try {
      const latest = await loadContent();
      if (
        state.server &&
        latest.meta &&
        latest.meta.updatedAt !== state.server.meta.updatedAt
      ) {
        const proceed = window.confirm(
          "Arkib ini telah dikemas kini oleh orang lain semasa anda menyunting. " +
            "Jika anda teruskan, versi mereka akan ditimpa. Teruskan menyimpan?"
        );
        if (!proceed) {
          state.saving = false;
          updateDirtyUI();
          return;
        }
      }
    } catch {
      // Jika semakan gagal, teruskan simpan menggunakan versi semasa.
    }

    try {
      state.server = await saveContentToServer({
        ...state.draft,
        editor: state.editorName || "Penyunting tanpa nama",
      });
      state.editing = false;
      state.draft = null;
      state.dirty = false;
      state.saving = false;
      render();
      toast("Perubahan disimpan. Terima kasih kerana menyumbang!", "success");
    } catch (error) {
      state.saving = false;
      if (error && error.status === 401) {
        state.loggedIn = false;
        setGasToken("");
        updateLoginUI();
        requireLogin();
        return;
      }
      updateDirtyUI();
      toast(`Gagal menyimpan: ${error.message}`, "error");
    }
  }

  function cancelEdit() {
    if (!state.editing) return;
    if (state.dirty && !window.confirm("Buang semua perubahan yang belum disimpan?")) return;

    state.editing = false;
    state.draft = null;
    state.dirty = false;
    state.saving = false;
    render();
    toast("Perubahan dibatalkan.", "info");
  }

  function focusField(path, select = false) {
    const scope = state.modalId ? document.querySelector(".modal") : document;
    const node = Array.from((scope || document).querySelectorAll("[data-path]")).find(
      (item) => item.dataset.path === path
    );
    if (!node) return;

    node.focus({ preventScroll: true });
    node.scrollIntoView({ behavior: "smooth", block: "center" });

    if (select) {
      const range = document.createRange();
      range.selectNodeContents(node);
      const selection = window.getSelection();
      if (selection) {
        selection.removeAllRanges();
        selection.addRange(range);
      }
    }
  }

  function addEra() {
    if (!state.editing) return;
    syncDraftFromDOM();

    const era = {
      id: uid("era"),
      year: String(new Date().getFullYear()),
      title: "Era baharu",
      text: "Tulis penerangan ringkas tentang era ini.",
      image: "",
      imageAlt: "",
      imageCredit: "",
      imageSource: "",
    };

    state.draft.eras.push(era);
    markDirty();
    render();
    focusField(`eras.${state.draft.eras.length - 1}.year`, true);
    toast("Era baharu ditambah. Klik teks untuk mengubahnya.", "info");
  }

  function addArticle(course = "sejarah") {
    if (!state.editing) return;
    syncDraftFromDOM();

    const article = {
      id: uid(course === "pedagogi" ? "topik" : "art"),
      course,
      category: course === "pedagogi" ? "Topik baharu" : "Catatan baharu",
      year: String(new Date().getFullYear()),
      title: course === "pedagogi" ? "Tajuk topik baharu" : "Tajuk artikel baharu",
      excerpt: "Ringkasan pendek tentang topik ini.",
      body:
        "Tulis nota topik di sini.\n\n" +
        "Tambahkan perenggan baharu untuk menerangkan konsep, contoh dan cadangan aktiviti bilik darjah. " +
        "Anda juga boleh menyebut rujukan atau pengalaman pengajaran yang berkaitan.",
      image: "",
      imageAlt: "",
      imageCredit: "",
      imageSource: "",
    };

    state.draft.articles.unshift(article);
    const index = state.draft.articles.indexOf(article);
    markDirty();
    render();
    openArticle(article.id);
    requestAnimationFrame(() => focusField(`articles.${index}.title`, true));
    toast(
      course === "pedagogi"
        ? "Topik baharu ditambah. Sunting tajuk dan nota topik."
        : "Artikel baharu ditambah. Sunting tajuk dan badan artikel.",
      "info"
    );
  }

  function deleteEra(index) {
    if (!state.editing) return;
    syncDraftFromDOM();

    const era = state.draft.eras[index];
    if (!era) return;

    const label = era.title || era.year || "era ini";
    if (!window.confirm(`Buang "${label}"? Anda masih boleh tekan Batal untuk membatalkan semua suntingan.`)) {
      return;
    }

    state.draft.eras.splice(index, 1);
    markDirty();
    render();
    toast("Era dibuang. Tekan Batal jika tersilap.", "info");
  }

  function deleteArticle(index) {
    if (!state.editing) return;
    syncDraftFromDOM();

    const article = state.draft.articles[index];
    if (!article) return;

    const label = article.title || "artikel ini";
    if (!window.confirm(`Buang "${label}"? Anda masih boleh tekan Batal untuk membatalkan semua suntingan.`)) {
      return;
    }

    const wasOpen = state.modalId === article.id;
    state.draft.articles.splice(index, 1);

    if (wasOpen) {
      state.modalId = null;
      els.modalRoot.replaceChildren();
      document.body.classList.remove("modal-open");
    }

    markDirty();
    render();
    toast("Artikel dibuang. Tekan Batal jika tersilap.", "info");
  }

  /* ---------------------------------------------------------------- */
  /* Pautan & toast                                                    */
  /* ---------------------------------------------------------------- */

  function toast(message, type = "info") {
    const node = el("div", { class: `toast ${type}`, role: "status" }, message);
    els.toastRoot.append(node);

    while (els.toastRoot.children.length > 3) {
      els.toastRoot.firstElementChild.remove();
    }

    window.setTimeout(() => {
      node.classList.add("leaving");
      node.addEventListener("animationend", () => node.remove(), { once: true });
      window.setTimeout(() => node.remove(), 500);
    }, 4600);
  }

  /* ---------------------------------------------------------------- */
  /* Muat & segar semula                                               */
  /* ---------------------------------------------------------------- */

  function prefixContentUrls(value) {
    if (!SITE_PREFIX) return value;
    if (typeof value === "string") {
      return value.startsWith("/images/") || value.startsWith("/docs/") || value.startsWith("/data/")
        ? SITE_PREFIX + value
        : value;
    }
    if (Array.isArray(value)) return value.map(prefixContentUrls);
    if (value && typeof value === "object") {
      Object.keys(value).forEach((k) => {
        value[k] = prefixContentUrls(value[k]);
      });
      return value;
    }
    return value;
  }

  function gasToken() {
    try {
      return localStorage.getItem("spm:gasToken") || "";
    } catch {
      return "";
    }
  }

  function setGasToken(token) {
    try {
      if (token) localStorage.setItem("spm:gasToken", token);
      else localStorage.removeItem("spm:gasToken");
    } catch {
      // abaikan storan tidak tersedia
    }
  }

  async function gasPost(payload) {
    const res = await fetch(GAS_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = new Error(`Pelayan Apps Script membalas ${res.status}.`);
      err.status = res.status;
      throw err;
    }
    return res.json();
  }

  async function saveContentToServer(payload) {
    if (GAS_MODE) {
      const data = await gasPost({ action: "save", token: gasToken(), content: payload });
      if (data && data.error === "unauthorized") {
        const err = new Error("Sila log masuk dahulu untuk menyunting.");
        err.status = 401;
        throw err;
      }
      if (!data || !data.ok) throw new Error((data && data.error) || "Gagal menyimpan.");
      return data.content;
    }
    const response = await fetch(API, {
      method: "PUT",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(payload),
    });
    if (response.status === 401) {
      const err = new Error("Sila log masuk dahulu untuk menyunting.");
      err.status = 401;
      throw err;
    }
    if (!response.ok) {
      let message = `Pelayan membalas ${response.status}.`;
      try {
        const data = await response.json();
        if (data && data.error) message = data.error;
      } catch {
        // abaikan
      }
      throw new Error(message);
    }
    return response.json();
  }

  async function loadContent() {
    if (GAS_MODE) {
      let gasData = null;
      try {
        const res = await fetch(`${GAS_URL}?action=content&t=${Date.now()}`, { cache: "no-store" });
        if (res.ok) {
          const data = await res.json();
          if (data && data.meta) gasData = data;
        }
      } catch {
        // Apps Script gagal — guna snapshot statik di bawah
      }
      if (gasData) {
        // Jika snapshot statik (daripada suntingan pelayan lokal) lebih baharu
        // daripada GAS, gunakan snapshot supaya Pages tidak ketinggalan versi.
        try {
          const snapRes = await fetch(`${SITE_PREFIX}/data/content.json?t=${Date.now()}`, { cache: "no-store" });
          if (snapRes.ok) {
            const snap = await snapRes.json();
            const gasAt = (gasData.meta && gasData.meta.updatedAt) || "";
            const snapAt = (snap && snap.meta && snap.meta.updatedAt) || "";
            if (snap && snap.meta && snapAt > gasAt) return prefixContentUrls(snap);
          }
        } catch {
          // abaikan — gunakan GAS
        }
        return prefixContentUrls(gasData);
      }
    } else {
      try {
        const response = await fetch(`${API}?t=${Date.now()}`, {
          cache: "no-store",
          headers: { Accept: "application/json" },
        });
        if (response.ok) return prefixContentUrls(await response.json());
      } catch {
        // API tiada (contohnya GitHub Pages) — guna snapshot statik di bawah
      }
    }
    const candidates = [`${SITE_PREFIX}/data/content.json`, "data/content.json"];
    const firstSeg = window.location.pathname.split("/").filter(Boolean)[0];
    if (firstSeg && window.location.hostname.endsWith("github.io")) {
      candidates.push(`/${firstSeg}/data/content.json`);
    }
    for (const url of [...new Set(candidates)]) {
      try {
        const res = await fetch(`${url}${url.includes("?") ? "&" : "?"}t=${Date.now()}`, { cache: "no-store", headers: { Accept: "application/json" } });
        if (res.ok) return prefixContentUrls(await res.json());
      } catch {
        // cuba URL seterusnya
      }
    }
    throw new Error("Gagal memuatkan kandungan daripada pelayan dan snapshot statik.");
  }

  async function refreshSilently() {
    if (state.editing || state.modalId || state.saving || !state.server) return;

    try {
      const latest = await loadContent();
      if (
        latest.meta &&
        state.server.meta &&
        latest.meta.updatedAt !== state.server.meta.updatedAt
      ) {
        state.server = latest;
        render();
        toast("Arkib dikemas kini oleh penyunting lain.", "info");
      }
    } catch {
      // Diam sahaja; cuba lagi pada selang berikutnya.
    }
  }

  /* ---------------------------------------------------------------- */
  /* Peristiwa                                                         */
  /* ---------------------------------------------------------------- */

  function startChatClock() {
    if (!els.chatClock) return;
    const fmt = new Intl.DateTimeFormat("ms-MY", {
      timeZone: "Asia/Kuala_Lumpur",
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: true,
    });
    const tick = () => {
      els.chatClock.textContent = fmt.format(new Date());
    };
    tick();
    window.setInterval(tick, 1000);
  }

  function startLinkPrefixer() {
    if (!SITE_PREFIX) return;
    const fixEl = (node) => {
      if (!node || node.nodeType !== 1 || typeof node.getAttribute !== "function") return;
      ["href", "src"].forEach((attr) => {
        const v = node.getAttribute(attr);
        if (v && v.startsWith("/") && !v.startsWith("//") && !v.startsWith(`${SITE_PREFIX}/`)) {
          node.setAttribute(attr, SITE_PREFIX + v);
        }
      });
    };
    const sweep = (rootNode) => {
      if (!rootNode) return;
      fixEl(rootNode);
      if (rootNode.querySelectorAll) {
        rootNode.querySelectorAll('[href^="/"], [src^="/"]').forEach(fixEl);
      }
    };
    sweep(document);
    new MutationObserver((mutations) => {
      mutations.forEach((m) => {
        if (m.type === "attributes") fixEl(m.target);
        m.addedNodes.forEach((n) => sweep(n));
      });
    }).observe(document.documentElement, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["href", "src"],
    });
  }

  function bindEvents() {
    startChatClock();
    startLinkPrefixer();
    if (els.chatToggle && els.chatPanel) {
      els.chatToggle.addEventListener("click", () => {
        const open = els.chatPanel.hidden;
        els.chatPanel.hidden = !open;
        els.chatToggle.setAttribute("aria-expanded", String(open));
        if (open && els.chatInput) els.chatInput.focus();
      });
    }
    if (els.chatClose && els.chatPanel && els.chatToggle) {
      els.chatClose.addEventListener("click", () => {
        els.chatPanel.hidden = true;
        els.chatToggle.setAttribute("aria-expanded", "false");
        els.chatToggle.focus();
      });
    }
    if (els.chatForm) {
      els.chatForm.addEventListener("submit", (event) => {
        event.preventDefault();
        const query = els.chatInput ? els.chatInput.value.trim() : "";
        if (!query) return;
        els.chatInput.value = "";
        answerChatQuery(query);
      });
    }
    if (els.diaryForm) els.diaryForm.addEventListener("submit", submitDiaryEntry);

    els.editBtn.addEventListener("click", enterEdit);
    els.saveBtn.addEventListener("click", saveChanges);

    [els.loginLink, els.mobileLoginLink].forEach((link) => {
      if (!link) return;
      link.addEventListener("click", (event) => {
        if (state.loggedIn) doLogout(event);
      });
    });

    if (els.loginForm) {
      els.loginForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        const username = els.loginUsername ? els.loginUsername.value.trim() : "";
        const password = els.loginPassword ? els.loginPassword.value.trim() : "";
        const showError = (msg) => {
          if (els.loginError) {
            els.loginError.hidden = false;
            els.loginError.textContent = msg;
          }
        };
        try {
          if (GAS_MODE) {
            const data = await gasPost({ action: "login", username, password });
            if (!data || !data.ok) {
              showError("Username atau kata laluan tidak betul.");
              return;
            }
            setGasToken(data.token || "");
          } else {
            const res = await fetch("/api/login", {
              method: "POST",
              headers: { "Content-Type": "application/json", Accept: "application/json" },
              body: JSON.stringify({ username, password }),
            });
            if (!res.ok) {
              showError(
                res.status === 404
                  ? "Log masuk hanya boleh dilakukan pada pelayan lokal/LAN, bukan GitHub Pages. Buka http://localhost:3000/log-in untuk menyunting."
                  : "Username atau kata laluan tidak betul."
              );
              return;
            }
          }
          state.loggedIn = true;
          state.username = username;
          updateLoginUI();
          const ret = new URLSearchParams(window.location.search).get("return") || "/";
          window.location.href =
            ret.startsWith("/") && !ret.startsWith("//") ? (ret === "/" ? `${SITE_PREFIX}/` : ret) : `${SITE_PREFIX}/`;
        } catch {
          showError("Tidak dapat menghubungi pelayan. Cuba lagi.");
        }
      });
    }
    els.cancelBtn.addEventListener("click", cancelEdit);

    els.editorName.value = state.editorName;
    els.editorName.addEventListener("input", () => {
      state.editorName = els.editorName.value.slice(0, 40);
      persistEditorName(state.editorName);
    });

    document.querySelectorAll("[data-add]").forEach((button) => {
      button.addEventListener("click", () => {
        if (button.dataset.add === "era") addEra();
        if (button.dataset.add === "article") addArticle(button.dataset.course || "sejarah");
      });
    });

    document.addEventListener("input", (event) => {
      if (!state.editing) return;
      const target = event.target;
      if (target instanceof HTMLElement && target.closest("[data-path]")) markDirty();
    });

    document.addEventListener("paste", (event) => {
      if (!state.editing) return;
      const target = event.target;
      if (!(target instanceof HTMLElement) || !target.isContentEditable) return;

      event.preventDefault();
      const text = (event.clipboardData || window.clipboardData).getData("text/plain");
      document.execCommand("insertText", false, text);
      markDirty();
    });

    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && state.modalId) {
        event.preventDefault();
        closeModal();
        return;
      }

      if (event.key !== "Tab" || !state.modalId) return;

      const dialog = els.modalRoot.querySelector(".modal");
      if (!dialog) return;

      const focusable = Array.from(
        dialog.querySelectorAll(
          'a[href], button:not([disabled]), input, [contenteditable="true"], [contenteditable="plaintext-only"], [tabindex]:not([tabindex="-1"])'
        )
      );
      if (!focusable.length) return;

      const first = focusable[0];
      const last = focusable[focusable.length - 1];

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    });

    document.addEventListener(
      "click",
      (event) => {
        if (!state.editing) return;
        const fieldEl = event.target.closest ? event.target.closest("[data-path]") : null;
        if (!fieldEl) return;
        if (fieldEl.closest("a")) event.preventDefault();
      },
      true
    );

    window.addEventListener("beforeunload", (event) => {
      if (state.editing && state.dirty) {
        event.preventDefault();
        event.returnValue = "";
      }
    });

    document.querySelectorAll(".nav-drop").forEach((drop) => {
      const toggle = drop.querySelector(".nav-drop-toggle");
      const closeDrop = () => {
        drop.classList.remove("open");
        if (toggle) toggle.setAttribute("aria-expanded", "false");
      };

      if (toggle) {
        toggle.addEventListener("click", (event) => {
          event.stopPropagation();
          const open = !drop.classList.contains("open");
          document
            .querySelectorAll(".nav-drop.open")
            .forEach((other) => {
              if (other !== drop) {
                other.classList.remove("open");
                other
                  .querySelector(".nav-drop-toggle")
                  ?.setAttribute("aria-expanded", "false");
              }
            });
          drop.classList.toggle("open", open);
          toggle.setAttribute("aria-expanded", String(open));
        });
      }

      document.addEventListener("click", (event) => {
        if (!drop.contains(event.target)) closeDrop();
      });

      document.addEventListener("keydown", (event) => {
        if (event.key === "Escape") closeDrop();
      });
    });

    const navToggle = document.getElementById("nav-toggle");
    const mobileNav = document.getElementById("mobile-nav");
    if (navToggle && mobileNav) {
      const setMobileNav = (open) => {
        mobileNav.hidden = !open;
        navToggle.setAttribute("aria-expanded", String(open));
        navToggle.setAttribute("aria-label", open ? "Tutup menu navigasi" : "Buka menu navigasi");
        document.body.classList.toggle("mobile-nav-open", open);
      };

      navToggle.addEventListener("click", (event) => {
        event.stopPropagation();
        setMobileNav(mobileNav.hidden);
      });

      mobileNav.addEventListener("click", (event) => {
        if (event.target.closest("a")) setMobileNav(false);
      });

      document.addEventListener("click", (event) => {
        if (
          !mobileNav.hidden &&
          !mobileNav.contains(event.target) &&
          !navToggle.contains(event.target)
        ) {
          setMobileNav(false);
        }
      });

      document.addEventListener("keydown", (event) => {
        if (event.key === "Escape" && !mobileNav.hidden) {
          setMobileNav(false);
          navToggle.focus();
        }
      });

      window.addEventListener("resize", () => {
        if (window.innerWidth > 900 && !mobileNav.hidden) setMobileNav(false);
      });
    }

    window.addEventListener(
      "scroll",
      () => {
        const threshold =
          PAGE === "home" ? Math.min(window.innerHeight * 0.6, 620) : 8;
        els.header.classList.toggle("scrolled", window.scrollY > threshold);
      },
      { passive: true }
    );

    window.setInterval(() => {
      if (!document.hidden) refreshSilently();
    }, 8000);

    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) refreshSilently();
    });
  }

  function updateLoginUI() {
    if (els.editBtn) els.editBtn.hidden = !state.loggedIn || PAGE === "login";
    if (els.diaryAddWrap) els.diaryAddWrap.hidden = !state.loggedIn;
    const label = state.loggedIn ? "Log Keluar" : "Log In";
    if (els.loginLink) els.loginLink.textContent = label;
    if (els.mobileLoginLink) {
      const span = els.mobileLoginLink.querySelector("span");
      if (span) span.textContent = label;
      const small = els.mobileLoginLink.querySelector("small");
      if (small) small.textContent = state.loggedIn ? "Anda telah log masuk" : "Masuk dengan akaun anda";
    }
  }

  async function refreshSession() {
    try {
      if (GAS_MODE) {
        const token = gasToken();
        if (!token) throw new Error("no token");
        const res = await fetch(`${GAS_URL}?action=session&token=${encodeURIComponent(token)}`);
        const data = await res.json();
        state.loggedIn = Boolean(data && data.loggedIn);
        state.username = state.loggedIn && data.username ? data.username : "";
      } else {
        const res = await fetch("/api/session", { headers: { Accept: "application/json" } });
        const data = await res.json();
        state.loggedIn = Boolean(data && data.loggedIn);
        state.username = state.loggedIn && data.username ? data.username : "";
      }
    } catch {
      state.loggedIn = false;
      state.username = "";
    }
    updateLoginUI();
  }

  function requireLogin() {
    if (state.loggedIn) return true;
    const ret = encodeURIComponent(window.location.pathname + window.location.hash);
    window.location.href = `${SITE_PREFIX}/log-in?return=${ret}`;
    return false;
  }

  async function doLogout(event) {
    if (event) event.preventDefault();
    try {
      if (GAS_MODE) {
        await gasPost({ action: "logout", token: gasToken() });
        setGasToken("");
      } else {
        await fetch("/api/logout", { method: "POST" });
      }
    } catch {
      setGasToken("");
      // abaikan — keadaan tempatan tetap dikemas kini
    }
    state.loggedIn = false;
    state.username = "";
    if (state.editing) {
      state.editing = false;
      state.draft = null;
      state.dirty = false;
      state.saving = false;
      render();
    }
    updateLoginUI();
  }

  async function boot() {
    applyView();
    bindEvents();
    await refreshSession();
    if (els.footerYear) {
      els.footerYear.textContent = `© ${new Date().getFullYear()} TAHU Arkib USJ 7`;
    }

    try {
      state.server = await loadContent();
      render();
      scrollToHash();
    } catch (error) {
      if (els.updatedLine) els.updatedLine.textContent = "Arkib tidak dapat dimuatkan.";
      if (els.heroLead) {
        els.heroLead.textContent =
          "Pelayan tidak dapat dihubungi. Pastikan pelayan masih berjalan, kemudian muat semula halaman ini.";
      }

      const target = els.timeline || els.articles || els.pedagogiArticles || els.biodata;
      if (target) {
        target.replaceChildren(
          el(
            "div",
            { class: "empty-state" },
            "Tidak dapat memuatkan arkib. ",
            el(
              "button",
              {
                class: "btn btn-outline",
                type: "button",
                style: "margin-left:10px",
                onclick: () => window.location.reload(),
              },
              "Cuba lagi"
            )
          )
        );
      }
      toast(`Gagal memuatkan arkib: ${error.message}`, "error");
    }
  }

  boot();
})();
