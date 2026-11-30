const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Logic = require("../docs/logic.js");

const TERMS = Logic.buildTerms("2026-11-30").map((t) => t.id);
const valid = (over) => Logic.normalize(Object.assign(
  { name: "見本 太郎", email: "taro@example.com", term: "2026-12-12", note: "", agree: true }, over));

test("漬け時間が短いと浅漬けで、あと何時間かを伝える", () => {
  const state = Logic.pickleState("cucumber", 4);
  assert.equal(state.level, "light");
  assert.match(state.advice, /あと2時間/);
});

test("めやすの幅に入っていれば、ちょうどよい(両端を含む)", () => {
  assert.equal(Logic.pickleState("cucumber", 6).level, "just");
  assert.equal(Logic.pickleState("cucumber", 10).level, "just");
  assert.equal(Logic.pickleState("cucumber", 11).level, "deep");
});

test("同じ時間でも、野菜によって漬かり具合が変わる", () => {
  assert.equal(Logic.pickleState("cucumber", 12).level, "deep");
  assert.equal(Logic.pickleState("eggplant", 12).level, "just");
  assert.equal(Logic.pickleState("carrot", 12).level, "light");
});

test("時間は2〜48時間の範囲に収め、色の濃さは0〜1で返す", () => {
  assert.equal(Logic.pickleState("daikon", 0).hours, 2);
  assert.equal(Logic.pickleState("daikon", 0).depth, 0);
  assert.equal(Logic.pickleState("daikon", 999).hours, 48);
  assert.equal(Logic.pickleState("daikon", 999).depth, 1);
});

test("知らない野菜や、数でない時間には何も返さない", () => {
  assert.equal(Logic.pickleState("tomato", 8), null);
  assert.equal(Logic.pickleState("cucumber", "abc"), null);
});

test("正しい申込は通る", () => {
  assert.deepEqual(Logic.validate(valid(), TERMS), { ok: true, spam: false, errors: {} });
});

test("全角で入れたメールアドレスは半角にそろえる", () => {
  const input = valid({ email: " Ｔａｒｏ＠ｅｘａｍｐｌｅ．ｃｏｍ " });
  assert.equal(input.email, "taro@example.com");
  assert.equal(Logic.validate(input, TERMS).ok, true);
});

test("足りない欄は、欄ごとに案内する", () => {
  const result = Logic.validate(Logic.normalize({}), TERMS);
  assert.equal(result.ok, false);
  assert.deepEqual(Object.keys(result.errors).sort(), ["agree", "email", "name", "term"]);
});

test("形のおかしいメールアドレス、選べない期、長すぎる質問は断る", () => {
  assert.ok(Logic.validate(valid({ email: "taro@example" }), TERMS).errors.email);
  assert.ok(Logic.validate(valid({ term: "2030-01" }), TERMS).errors.term);
  assert.ok(Logic.validate(valid({ note: "あ".repeat(501) }), TERMS).errors.note);
  assert.equal(Logic.validate(valid({ note: "あ".repeat(500) }), TERMS).ok, true);
});

test("人には見えない欄が埋まっていたら、自動投稿として扱う", () => {
  assert.equal(Logic.validate(valid({ website: "http://spam.example" }), TERMS).spam, true);
});

test("期は2つ作られ、最初の集まりは10日以上先の土曜になる", () => {
  const terms = Logic.buildTerms("2026-11-30");
  assert.equal(terms.length, 2);
  assert.deepEqual(terms[0].sessions, ["2026-12-12", "2026-12-19", "2026-12-26", "2027-01-02"]);
  assert.equal(terms[0].deadline, "2026-12-06");
  assert.equal(terms[0].daysLeft, 6);
  assert.equal(terms[1].id, "2027-01-09");
  assert.equal(terms[0].name, "12月12日に始まる期");
});

test("どの日に開いても、しめきりが過ぎた期は出ない", () => {
  let day = "2026-01-01";
  for (let i = 0; i < 400; i++) {
    const terms = Logic.buildTerms(day);
    for (const term of terms) {
      assert.ok(term.daysLeft >= 4, `${day}: ${term.daysLeft}`);
      assert.equal(new Date(term.sessions[0] + "T00:00:00Z").getUTCDay(), 6);
      assert.equal(new Date(term.deadline + "T00:00:00Z").getUTCDay(), 0);
    }
    const next = new Date(day + "T00:00:00Z");
    next.setUTCDate(next.getUTCDate() + 1);
    day = next.toISOString().slice(0, 10);
  }
});

test("しめきりまでの日数を、言葉にする", () => {
  assert.equal(Logic.deadlineText({ daysLeft: 6 }), "しめきりまで、あと6日");
  assert.equal(Logic.deadlineText({ daysLeft: 0 }), "今日がしめきり");
  assert.equal(Logic.formatDate("2026-12-06"), "12月6日(日)");
});

test("返金のきまりが、ページと特定商取引法の表記で食い違っていない", () => {
  const html = fs.readFileSync(path.join(__dirname, "../docs/index.html"), "utf8");
  const legal = fs.readFileSync(path.join(__dirname, "../docs/tokushoho.html"), "utf8");
  assert.ok(html.split("申込のしめきり日までは、全額をお返しします").length - 1 >= 3);
  assert.ok(legal.includes("申込のしめきり日までは、全額をお返しします"));
  assert.ok(html.includes("9,800") && legal.includes("9,800円(税込)"));
  assert.ok(html.includes('href="tokushoho.html"'));
});

test("ページ内のリンク先が、すべて存在する", () => {
  const html = fs.readFileSync(path.join(__dirname, "../docs/index.html"), "utf8");
  for (const m of html.matchAll(/href="#([^"]+)"/g)) assert.ok(html.includes(`id="${m[1]}"`), m[1]);
});

test("ページで使っている写真は、すべてREADMEに出どころを書いてある", () => {
  const html = fs.readFileSync(path.join(__dirname, "../docs/index.html"), "utf8");
  const readme = fs.readFileSync(path.join(__dirname, "../README.md"), "utf8");
  const photos = [...html.matchAll(/src="images\/(photo-[^"]+)"/g)].map((m) => m[1]);
  assert.ok(photos.length > 0);
  for (const photo of photos) assert.ok(fs.existsSync(path.join(__dirname, "../docs/images", photo)), photo);
  const sources = [...readme.matchAll(/https:\/\/www\.pexels\.com\/photo\/[^\s|]+/g)];
  assert.equal(sources.length, photos.length);
  assert.ok(readme.includes("MITライセンスの対象ではありません"));
  assert.ok(html.includes("Pexels"));
});
