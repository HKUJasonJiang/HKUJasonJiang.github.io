"use strict";

const get = selector => document.querySelector(selector);
const all = selector => [...document.querySelectorAll(selector)];
const navigation = get("#navigation");
const menu = get("#menu");
const language = get("#language");
const sections = all("main > section, #work-list > section, .story-body section, .award-stage");
const currentSection = threshold => sections.findLast(section =>
  !section.closest("[hidden]") && section.getBoundingClientRect().top <= threshold);
const atPageEnd = () => scrollY > 0 && scrollY + innerHeight >= document.documentElement.scrollHeight - 2;
// Allow for the sticky awards tabs and the scroll margin above a section heading.
const chapterTop = () => atPageEnd() ? Infinity : get("header").offsetHeight + 96;
const navLinks = all("#navigation a");

// Keep the comparison controls out of the normal homepage.
const scenePreview = get(".scene-preview");
const sceneParam = new URLSearchParams(location.search).get("hero");
if (scenePreview && sceneParam) {
  const choices = all(".scene-preview button");
  const select = button => {
    get(".hero").dataset.scene = button.dataset.choice;
    for (const item of choices) item.setAttribute("aria-pressed", String(item === button));
  };
  const initial = choices.find(item => item.dataset.choice === sceneParam);
  if (initial) {
    select(initial);
    scenePreview.hidden = false;
    for (const button of choices) button.addEventListener("click", () => {
      select(button);
      const url = new URL(location.href);
      url.searchParams.set("hero", button.dataset.choice);
      history.replaceState(history.state, "", url);
    });
  }
}

function markSection() {
  if (document.body.classList.contains('subpage')) return;
  const threshold = get("header").offsetHeight + 80;
  const active = atPageEnd() ? sections.at(-1) : currentSection(threshold);
  for (const link of navLinks) {
    if (link.hash === "#" + active?.id) link.setAttribute("aria-current", "location");
    else link.removeAttribute("aria-current");
  }
}

function setMenu(open) {
  menu.setAttribute("aria-expanded", String(open));
  navigation.classList.toggle("open", open);
}

menu.addEventListener("click", event => {
  const open = !navigation.classList.contains("open");
  setMenu(open);
  if (open && event.detail === 0) navLinks[0].focus();
});
document.addEventListener("click", event => {
  if (!menu.contains(event.target)) setMenu(false);
});
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && navigation.classList.contains("open")) {
    setMenu(false);
    menu.focus();
  }
});
get("header").addEventListener("focusout", event => {
  if (!event.currentTarget.contains(event.relatedTarget)) setMenu(false);
});
window.addEventListener("scroll", markSection, {passive:true});
window.addEventListener("resize", markSection);
window.addEventListener("load", markSection);
window.matchMedia("(max-width: 820px)").addEventListener("change", () => setMenu(false));

// Keep official titles and citations in the language of publication.
const labels = all("[data-zh]").map(node => [node, node.textContent]);
const ariaLabels = all("[data-label-zh]").map(node => [node, node.getAttribute("aria-label")]);
const images = all("[data-alt-zh]").map(node => [node, node.alt]);
const englishTitle = document.title;
let chinese = false;
function localize(zh) {
  chinese = zh;
  document.documentElement.lang = zh ? "zh-Hans" : "en";
  document.title = !zh ? englishTitle : document.body.classList.contains('subpage')
    ? englishTitle.replace("Jun Jiang (Jason)", "江俊") : "江俊 Jiang Jun | 香港大学";
  navigation.setAttribute("aria-label", zh ? "主导航" : "Main");
  language.lang = zh ? "en" : "zh-Hans";
  for (const [node, en] of labels) node.textContent = zh ? node.dataset.zh : en;
  for (const [node, en] of ariaLabels) node.setAttribute("aria-label", zh ? node.dataset.labelZh : en);
  for (const [node, en] of images) node.alt = zh ? node.dataset.altZh : en;
  document.dispatchEvent(new Event('languagechange'));
  markSection();
}

try {
  if (localStorage.getItem("jun-jiang-language") === "zh") localize(true);
} catch { /* The site also works with browser storage disabled. */ }
language.addEventListener("click", () => {
  const visible = currentSection(get(".story-body") ? chapterTop() : get("header").offsetHeight + 8);
  const before = visible?.getBoundingClientRect().top;
  localize(!chinese);
  if (visible) window.scrollBy({top: visible.getBoundingClientRect().top - before, behavior:"instant"});
  try { localStorage.setItem("jun-jiang-language", chinese ? "zh" : "en"); } catch { /* Session only. */ }
});

get("#year").textContent = new Date().getFullYear();
for (const button of all(".summary")) {
  button.addEventListener("click", () => {
    const summary = document.getElementById(button.getAttribute("aria-controls"));
    summary.hidden = !summary.hidden;
    button.setAttribute("aria-expanded", String(!summary.hidden));
  });
}

const dialog = get("#popup");
const preview = get("#preview");
const coverPreview = get("#cover-preview");
const original = get("#original");
const reference = get("#reference");
const citation = get("#reference code");
const copyLabel = get("#copy-citation span");

function showDialog(title, src, cover) {
  get("#dialog-title").textContent = title;
  preview.hidden = !src;
  original.hidden = !src;
  reference.hidden = Boolean(src || cover);
  coverPreview.hidden = !cover;
  if (cover) {
    const links = document.createElement("div");
    for (const img of cover.querySelectorAll("img")) {
      const a = document.createElement("a");
      a.className = "more";
      a.href = img.src;
      a.target = "_blank";
      a.rel = "noopener";
      a.textContent = img.alt + " ↗";
      links.append(a);
    }
    coverPreview.replaceChildren(cover.cloneNode(true),links);
  } else if (src) {
    preview.src = src;
    preview.alt = title;
    original.href = src;
  }
  dialog.showModal();
}

for (const button of all(".thumbnail, .thumbnail-link")) {
  button.addEventListener("click", () => {
    const cover = button.querySelector(".split-cover");
    if (cover) return showDialog(cover.dataset.project, null, cover);
    const image = button.querySelector("img");
    showDialog(image.alt, image.src);
  });
}
get("#wechat-link")?.addEventListener("click", () => {
  showDialog(chinese ? "微信 · 江俊" : "WeChat · Jun Jiang", "assets/images/etc/wechatqr.jpg");
});
for (const button of all(".cite")) {
  button.addEventListener("click", () => {
    citation.textContent = button.closest("article").querySelector(".citation").content.textContent;
    copyLabel.textContent = chinese ? "复制引用" : "Copy citation";
    showDialog("BibTeX");
  });
}
get("#copy-citation").addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(citation.textContent);
    copyLabel.textContent = chinese ? "已复制" : "Copied";
  } catch {
    const range = document.createRange();
    range.selectNodeContents(citation);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    copyLabel.textContent = chinese ? "请手动复制选中的引用" : "Copy the selected citation manually";
  }
});
for (const modal of all("dialog")) {
  modal.querySelector(".close").addEventListener("click", () => modal.close());
  modal.addEventListener("click", event => {
    if (event.target !== modal) return;
    const rect = modal.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right ||
        event.clientY < rect.top || event.clientY > rect.bottom) modal.close();
  });
}
dialog.addEventListener("close", () => {
  preview.removeAttribute("src");
  coverPreview.replaceChildren();
});

// GoatCounter's /count pixel API. Keep search parameters, fragments and
// referring page paths out of the request. Count a document once when visible.
function recordVisit() {
  if (document.visibilityState !== "visible") return;
  document.removeEventListener("visibilitychange", recordVisit);
  const url = new URL("https://jasonjiang.goatcounter.com/count");
  url.searchParams.set("p", location.pathname === "/index.html" ? "/" : location.pathname);
  url.searchParams.set("t", englishTitle);
  if (/^https?:\/\//i.test(document.referrer)) {
    const source = new URL(document.referrer).origin;
    if (source !== location.origin) url.searchParams.set("r", source);
  }
  if (navigator.webdriver) url.searchParams.set("b", "153");
  fetch(url, {
    mode: "no-cors", credentials: "omit", referrerPolicy: "no-referrer",
    cache: "no-store", keepalive: true
  }).catch(() => { /* Analytics is optional when offline or blocked. */ });
}
if (location.origin === "https://hkujasonjiang.github.io" && window.top === window &&
    !get('meta[name="robots"][content*="noindex"]')) {
  document.addEventListener("visibilitychange", recordVisit);
  recordVisit();
}
