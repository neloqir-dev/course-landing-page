// 画面とテストの両方から使う、判断の部分。
// ブラウザでは window.CourseLogic、Node.js では require で読み込む。
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.CourseLogic = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  // 室温20度前後での、漬け時間のめやす(時間)。min〜max が「ちょうどよい」幅。
  var VEGETABLES = [
    { id: "cucumber", name: "きゅうり", min: 6, max: 10 },
    { id: "eggplant", name: "なす", min: 12, max: 18 },
    { id: "daikon", name: "だいこん", min: 12, max: 20 },
    { id: "carrot", name: "にんじん", min: 18, max: 24 }
  ];

  var MIN_HOURS = 2;
  var MAX_HOURS = 48;

  function vegetable(id) {
    for (var i = 0; i < VEGETABLES.length; i++) if (VEGETABLES[i].id === id) return VEGETABLES[i];
    return null;
  }

  // 野菜と時間から、漬かり具合を返す。
  // depth は 0(生)〜1(古漬け)。画面で野菜の色を変えるのに使う。
  function pickleState(id, hours) {
    var veg = vegetable(id);
    var h = Number(hours);
    if (!veg || !isFinite(h)) return null;
    h = Math.min(MAX_HOURS, Math.max(MIN_HOURS, h));
    var level, label, advice;
    if (h < veg.min) {
      level = "light";
      label = "浅漬け";
      advice = "歯ざわりが残る、さっぱりした味です。あと" + (veg.min - h) + "時間ほどで、ちょうどよくなります。";
    } else if (h <= veg.max) {
      level = "just";
      label = "ちょうどよい";
      advice = "塩気と酸味がそろう頃合いです。取り出して、すぐ食べるのがいちばんです。";
    } else {
      level = "deep";
      label = "古漬け";
      advice = "酸味が強く出ています。刻んでごはんに混ぜたり、炒めものに使うとおいしく食べられます。";
    }
    return {
      vegetable: veg.name,
      hours: h,
      level: level,
      label: label,
      advice: advice,
      depth: Math.round(((h - MIN_HOURS) / (MAX_HOURS - MIN_HOURS)) * 100) / 100
    };
  }

  // ---------- 開催する期 ----------
  function pad(n) { return (n < 10 ? "0" : "") + n; }

  function addDays(date, days) {
    var p = date.split("-").map(Number);
    var d = new Date(Date.UTC(p[0], p[1] - 1, p[2] + days));
    return d.getUTCFullYear() + "-" + pad(d.getUTCMonth() + 1) + "-" + pad(d.getUTCDate());
  }

  function weekday(date) {
    var p = date.split("-").map(Number);
    return new Date(Date.UTC(p[0], p[1] - 1, p[2])).getUTCDay();
  }

  function daysBetween(from, to) {
    var a = from.split("-").map(Number), b = to.split("-").map(Number);
    return Math.round((Date.UTC(b[0], b[1] - 1, b[2]) - Date.UTC(a[0], a[1] - 1, a[2])) / 86400000);
  }

  var WEEKDAYS = ["日", "月", "火", "水", "木", "金", "土"];
  function formatDate(date) {
    var p = date.split("-").map(Number);
    return p[1] + "月" + p[2] + "日(" + WEEKDAYS[weekday(date)] + ")";
  }
  function formatShort(date) {
    var p = date.split("-").map(Number);
    return p[1] + "月" + p[2] + "日";
  }

  var TERM = { weeks: 4, capacity: 8, leadDays: 10, deadlineDaysBefore: 6, count: 2 };

  // 見本なので、開いた日に合わせて「これから始まる期」を2つ作る。
  // 集まりは毎週土曜。最初の土曜は、今日から10日以上先。しめきりは、その前の日曜。
  function buildTerms(today) {
    var start = addDays(today, TERM.leadDays);
    while (weekday(start) !== 6) start = addDays(start, 1);
    var terms = [];
    for (var i = 0; i < TERM.count; i++) {
      var first = addDays(start, i * TERM.weeks * 7);
      var sessions = [];
      for (var w = 0; w < TERM.weeks; w++) sessions.push(addDays(first, w * 7));
      var deadline = addDays(first, -TERM.deadlineDaysBefore);
      terms.push({
        id: first,
        name: formatShort(first) + "に始まる期",
        sessions: sessions,
        deadline: deadline,
        daysLeft: daysBetween(today, deadline),
        capacity: TERM.capacity
      });
    }
    return terms;
  }

  function deadlineText(term) {
    return term.daysLeft === 0 ? "今日がしめきり" : "しめきりまで、あと" + term.daysLeft + "日";
  }

  function text(value) {
    return value == null ? "" : String(value);
  }

  // 全角の英数字と記号を半角にする(メールアドレスの入力ゆれを吸収する)
  function toHalfWidth(value) {
    return text(value).replace(/[！-～]/g, function (c) {
      return String.fromCharCode(c.charCodeAt(0) - 0xfee0);
    }).replace(/　/g, " ").trim();
  }

  function normalize(raw) {
    raw = raw || {};
    return {
      name: text(raw.name).replace(/\s+/g, " ").trim(),
      email: toHalfWidth(raw.email).toLowerCase(),
      term: text(raw.term).trim(),
      note: text(raw.note).replace(/\r\n/g, "\n").trim(),
      agree: raw.agree === true || raw.agree === "on",
      website: text(raw.website).trim() // 人には見えない欄。自動投稿プログラムだけが埋める
    };
  }

  // 申込内容を確かめる。terms は選べる開催期の id の一覧。
  function validate(input, terms) {
    if (input.website) return { ok: false, spam: true, errors: {} };
    var errors = {};
    if (!input.name) errors.name = "お名前を入力してください";
    else if (input.name.length > 50) errors.name = "お名前は50文字以内で入力してください";

    if (!input.email) errors.email = "メールアドレスを入力してください";
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(input.email)) errors.email = "メールアドレスの形を確認してください";

    if (!input.term) errors.term = "参加する期を選んでください";
    else if ((terms || []).indexOf(input.term) === -1) errors.term = "選べない期が指定されています";

    if (input.note.length > 500) errors.note = "ご質問は500文字以内で入力してください";
    if (!input.agree) errors.agree = "日程と、返金のきまりをご確認のうえ、チェックを入れてください";

    return { ok: Object.keys(errors).length === 0, spam: false, errors: errors };
  }

  return {
    VEGETABLES: VEGETABLES,
    MIN_HOURS: MIN_HOURS,
    MAX_HOURS: MAX_HOURS,
    pickleState: pickleState,
    buildTerms: buildTerms,
    deadlineText: deadlineText,
    formatDate: formatDate,
    formatShort: formatShort,
    normalize: normalize,
    validate: validate
  };
});
