// a TypeScript block directly followed by a Python block becomes one box with tabs
// the choice applies to the whole book, vendor/code-tabs.css hides the other language
(() => {
  const LANGS = { typescript: "TypeScript", python: "Python" };
  const KEY = "cobalamin-code-lang";
  const root = document.documentElement;

  const select = (lang) => {
    root.dataset.codeLang = lang;
    for (const b of document.querySelectorAll(".code-tabs button[data-lang]"))
      b.setAttribute("aria-pressed", String(b.dataset.lang === lang));
  };

  for (const code of document.querySelectorAll("pre > code.language-typescript")) {
    const ts = code.parentElement;
    const py = ts.nextElementSibling;
    if (!py?.matches("pre:has(> code.language-python)")) continue;

    const bar = document.createElement("div");
    bar.className = "code-tabs-bar";
    for (const [lang, name] of Object.entries(LANGS)) {
      const b = document.createElement("button");
      b.type = "button";
      b.dataset.lang = lang;
      b.textContent = name;
      b.addEventListener("click", () => {
        // snippets above may change height: keep the clicked tab where it was
        const top = b.getBoundingClientRect().top;
        select(lang);
        window.scrollBy({ top: b.getBoundingClientRect().top - top, behavior: "instant" });
        // storage can be blocked, the tabs still work without it
        try { localStorage.setItem(KEY, lang); } catch {}
      });
      bar.append(b);
    }

    const box = document.createElement("div");
    box.className = "code-tabs";
    ts.before(box);
    box.append(bar, ts, py);
  }

  let saved = null;
  try { saved = localStorage.getItem(KEY); } catch {}
  select(Object.hasOwn(LANGS, saved ?? "") ? saved : "typescript");
})();
