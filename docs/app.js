// 画面の動き。判断の中身は logic.js にあり、ここは表示だけを受け持つ。
(function () {
  "use strict";
  var Logic = window.CourseLogic;

  // ---------- 漬け時間を試す ----------
  var COLORS = {
    // [生のときの色, 古漬けのときの色]
    cucumber: ["#4f9a52", "#7d7a2c"],
    eggplant: ["#5b3a78", "#3a2a3f"],
    daikon: ["#ecebd9", "#d6bf6e"],
    carrot: ["#ee8a34", "#b5651d"]
  };

  var buttons = document.getElementById("veg-buttons");
  var slider = document.getElementById("hours");
  var hoursOut = document.getElementById("hours-out");
  var current = Logic.VEGETABLES[0].id;

  function mix(from, to, t) {
    var a = parseInt(from.slice(1), 16), b = parseInt(to.slice(1), 16);
    var parts = [16, 8, 0].map(function (shift) {
      var x = (a >> shift) & 255, y = (b >> shift) & 255;
      return Math.round(x + (y - x) * t);
    });
    return "rgb(" + parts.join(",") + ")";
  }

  function formatHours(h) {
    if (h < 24) return h + "時間";
    var rest = h % 24;
    return Math.floor(h / 24) + "日" + (rest ? "と" + rest + "時間" : "");
  }

  function renderPickle() {
    var state = Logic.pickleState(current, slider.value);
    hoursOut.textContent = formatHours(state.hours);
    slider.setAttribute("aria-valuetext", formatHours(state.hours) + "、" + state.label);
    document.getElementById("result-what").textContent = state.vegetable + "を" + formatHours(state.hours);
    document.getElementById("result-label").textContent = state.label;
    document.getElementById("result-advice").textContent = state.advice;
    var veg = document.getElementById("result-veg");
    veg.style.backgroundColor = mix(COLORS[current][0], COLORS[current][1], state.depth);
    // 漬かるほど水分が抜けて、少し細くなる
    veg.style.width = (100 - state.depth * 22) + "%";
  }

  Logic.VEGETABLES.forEach(function (veg) {
    var button = document.createElement("button");
    button.type = "button";
    button.textContent = veg.name;
    button.setAttribute("aria-pressed", String(veg.id === current));
    button.addEventListener("click", function () {
      current = veg.id;
      Array.prototype.forEach.call(buttons.children, function (other) {
        other.setAttribute("aria-pressed", String(other === button));
      });
      renderPickle();
    });
    buttons.appendChild(button);
  });
  slider.addEventListener("input", renderPickle);
  renderPickle();

  // ---------- 申込 ----------
  var form = document.getElementById("apply-form");
  var notice = document.getElementById("notice");
  // ---------- 開催する期(表、選ぶ欄、ボタンに添える1行) ----------
  var today = new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10); // 日本の日付
  var termList = Logic.buildTerms(today);
  var terms = termList.map(function (term) { return term.id; });

  function cell(tag, text, attrs) {
    var node = document.createElement(tag);
    node.textContent = text;
    Object.keys(attrs || {}).forEach(function (key) { node.setAttribute(key, attrs[key]); });
    return node;
  }

  termList.forEach(function (term) {
    var tr = document.createElement("tr");
    tr.appendChild(cell("th", term.name, { scope: "row" }));
    tr.appendChild(cell("td", term.sessions.map(Logic.formatShort).join("、")));
    var deadline = cell("td", Logic.formatDate(term.deadline));
    deadline.appendChild(cell("span", Logic.deadlineText(term), { class: "left" }));
    tr.appendChild(deadline);
    tr.appendChild(cell("td", term.capacity + "名"));
    document.getElementById("term-rows").appendChild(tr);

    var label = document.createElement("label");
    label.className = "radio";
    label.appendChild(cell("input", "", { type: "radio", name: "term", value: term.id }));
    label.appendChild(cell("span", term.name + "(しめきり " + Logic.formatDate(term.deadline) + ")"));
    document.getElementById("term-choices").appendChild(label);
  });

  var next = termList[0];
  var fact = Logic.formatShort(next.sessions[0]) + "に始まる期は、" + Logic.formatDate(next.deadline) + "しめきり";
  document.getElementById("hero-fact").textContent = fact + "。受講料 9,800円(税込・道具と送料を含む)";
  document.getElementById("sticky-fact").textContent = Logic.formatShort(next.deadline) + "しめきり・9,800円(税込)";

  var FIELDS = ["name", "email", "term", "note", "agree"];

  function showErrors(errors) {
    var first = null;
    FIELDS.forEach(function (key) {
      var box = document.getElementById("e-" + key);
      var inputs = form.querySelectorAll('[name="' + key + '"]');
      var message = errors[key];
      box.hidden = !message;
      box.textContent = message || "";
      Array.prototype.forEach.call(inputs, function (input) {
        if (message) input.setAttribute("aria-invalid", "true");
        else input.removeAttribute("aria-invalid");
      });
      if (message && !first) first = inputs[0];
    });
    if (first) first.focus();
  }

  function showNotice(message, isError) {
    notice.hidden = false;
    notice.textContent = message;
    notice.classList.toggle("is-error", !!isError);
  }

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    var term = form.querySelector('input[name="term"]:checked');
    var input = Logic.normalize({
      name: form.elements.name.value,
      email: form.elements.email.value,
      term: term ? term.value : "",
      note: form.elements.note.value,
      agree: form.elements.agree.checked,
      website: form.elements.website.value
    });
    var checked = Logic.validate(input, terms);
    if (checked.spam) { showNotice("申し込みを受け付けました。", false); return; }
    showErrors(checked.errors);
    if (!checked.ok) {
      showNotice("入力内容をご確認ください。", true);
      return;
    }
    var chosen = termList.filter(function (t) { return t.id === input.term; })[0];
    showNotice("申し込みを受け付けました。" + input.name + " さん、" + chosen.name +
      "でお待ちしています。お支払い方法のご案内を、メールでお送りします。(見本のため、実際には送信していません)", false);
    form.reset();
  });

  // ---------- スマートフォン用の、下に固定したボタン ----------
  // 冒頭の申込ボタンか、申込の欄が見えている間は、同じボタンが二重にならないように隠す
  var sticky = document.querySelector(".sticky-cta");
  if ("IntersectionObserver" in window) {
    var visible = {};
    var watcher = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) { visible[entry.target.id || "hero"] = entry.isIntersecting; });
      sticky.classList.toggle("is-hidden", Object.keys(visible).some(function (key) { return visible[key]; }));
    }, { threshold: 0.05 });
    watcher.observe(document.getElementById("apply"));
    watcher.observe(document.querySelector(".hero-cta .button"));
  }
})();
