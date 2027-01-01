(() => {
  const menu = document.querySelector("#menu");
  menu.hidden = false;
  const closeMenu = () => menu.setAttribute("aria-expanded", "false");
  menu.addEventListener("click", () => {
    const open = menu.getAttribute("aria-expanded") === "true";
    menu.setAttribute("aria-expanded", String(!open));
    if (!open) document.querySelector("#nav a").focus();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || menu.getAttribute("aria-expanded") !== "true") return;
    closeMenu();
    menu.focus();
  });
  document.addEventListener("click", (event) => {
    if (!menu.contains(event.target)) closeMenu();
  });

  // A restored filter can hide the section requested by a direct link.
  const products = document.querySelector(".download-tools");
  if (products) {
    function revealProduct() {
      let id;
      try {
        id = decodeURIComponent(location.hash.slice(1));
      } catch {
        return; // Ignore malformed percent escapes.
      }
      const target = document.getElementById(id);
      const section = target?.closest(".downloads section");
      if (section && section.getClientRects().length === 0) {
        products.querySelector('input[value="all"]').checked = true;
        target.scrollIntoView();
      }
    }
    window.addEventListener("pageshow", revealProduct);
    window.addEventListener("hashchange", revealProduct);
  }

  const preview = document.querySelector(".demo");
  let timer;
  function updateClock() {
    if (!preview) return;
    clearTimeout(timer);
    if (document.hidden) return;
    const now = new Date();
    const hours = now.getHours();
    const minutes = now.getMinutes();
    const date = new Intl.DateTimeFormat(document.documentElement.lang, {
      weekday: "short", day: "numeric", month: "short",
    });
    const value = [hours, minutes].map(n => String(n).padStart(2, "0")).join(":");
    preview.querySelectorAll("[data-time]").forEach(el => { el.textContent = value; });
    preview.querySelector("[data-date]").textContent = date.format(now);
    preview.style.setProperty("--hour", (hours * 30 + minutes / 2) + "deg");
    preview.style.setProperty("--minute", (minutes * 6) + "deg");
    timer = setTimeout(updateClock, 60000 - now.getSeconds() * 1000 - now.getMilliseconds());
  }
  if (preview) document.addEventListener("visibilitychange", updateClock);

  // English markup stays fully navigable if scripting or storage is unavailable.
  const toggle = document.querySelector("#language");
  const copy = [...document.querySelectorAll("[data-ru]")].map(el => [el, el.textContent]);
  const labels = [...document.querySelectorAll("[data-label-ru]")].map(el => [el, el.getAttribute("aria-label")]);
  const docs = [...document.querySelectorAll('a[href*="/docs/en/"]:not([href*="/releases/"])')].map(el => [el, el.href]);
  const meta = document.querySelector('meta[name="description"]');
  const description = meta.content;

  function setLanguage(lang) {
    const ru = lang === "ru";
    document.documentElement.lang = lang;
    copy.forEach(([el, en]) => { el.textContent = ru ? el.dataset.ru : en; });
    labels.forEach(([el, en]) => { el.setAttribute("aria-label", ru ? el.dataset.labelRu : en); });
    docs.forEach(([el, en]) => { el.href = ru ? en.replace("/docs/en/", "/docs/ru/") : en; });
    meta.content = ru ? meta.dataset.descriptionRu : description;
    toggle.lang = ru ? "en" : "ru";
    toggle.textContent = toggle.lang.toUpperCase();
    toggle.setAttribute("aria-label", ru ? "EN: Switch to English" : "RU: Переключить на русский");
    updateClock();
  }

  let language = navigator.language.startsWith("ru") ? "ru" : "en";
  try {
    const saved = localStorage.getItem("flint-language");
    if (saved === "ru" || saved === "en") language = saved;
  } catch { /* Private browsing may block storage. */ }
  setLanguage(language);
  toggle.hidden = false;
  toggle.addEventListener("click", () => {
    const next = toggle.lang;
    setLanguage(next);
    try { localStorage.setItem("flint-language", next); } catch { /* Page only. */ }
  });
})();
