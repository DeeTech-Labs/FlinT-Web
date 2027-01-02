"use strict";

const descriptions = {
  "flint.calculator": ["Калькулятор", "Decimal arithmetic with up to five fractional digits. Operations run left to right.", "Десятичные дроби до пяти знаков после точки. Действия выполняются слева направо."],
  "flint.device-info": ["Об устройстве", "View the device model, screen resolution, build ID and power mode. The preview shows the simulator build ID.", "Посмотри модель устройства, разрешение экрана, идентификатор сборки и режим питания. На снимке показан идентификатор сборки симулятора."],
  "flint.notes": ["Заметки", "Keep up to four English or Russian notes (14 characters each) on the watch without encryption. Uninstalling erases all notes.", "До 4 заметок по 14 символов на русском или английском. На часах без шифрования. Если удалить приложение, заметки сотрутся."],
  "flint.world-clock": ["Мировое время", "Compare local time with up to three fixed UTC offsets. Tap + Add, set hours and minutes, then tap Save. Adjust offsets manually for daylight saving time. Update in place to keep your offsets. Uninstalling erases them.", "Сравни местное время со временем в трёх поясах. Нажми «+ Добавить», задай часы и минуты и нажми «Сохранить». Смещения фиксированные. При сезонном переводе часов меняй их вручную. Чтобы сохранить смещения, ставь обновление поверх установленной версии. При удалении приложения смещения стираются."],
  "flint.timer": ["Таймер", "Set a countdown from 00:01 to 99:59 and repeat intervals. Keep Timer open until it ends.", "Обратный отсчёт от 00:01 до 99:59 с повтором. Оставь таймер открытым до конца отсчёта."],
  "flint.stopwatch": ["Секундомер", "Record up to eight laps. Pause and save one result to open it again later.", "Запиши до восьми кругов. На паузе можно сохранить один результат для следующего запуска."],
  "flint.calendar": ["Календарь", "Browse months and jump back to today. The separate Events app saves events locally without notifications or alarms.", "Листай месяцы и возвращайся к сегодняшней дате. Встроенное приложение «События» сохраняет записи на часах без уведомлений и сигналов."],
  "flint.face.classic": ["Классика", "Hour and minute hands with an orange dot for seconds. Digital time and date below the dial.", "Часовая и минутная стрелки, оранжевая точка отсчитывает секунды. Под циферблатом — время и дата."],
  "flint.face.dashboard": ["Сводка", "Time, date, device profile, language and UTC offset in minutes.", "Время, дата, профиль устройства, язык и смещение от UTC в минутах."],
  "flint.face.dusk": ["Сумерки", "A lakeside sunset above the time and date.", "Закат над озером, под ним время и дата."],
  "flint.face.ember": ["Жар", "Large dark digits on orange, with the date and FlinT wordmark below.", "Крупные тёмные цифры на оранжевом фоне. Ниже — дата и надпись FlinT."],
  "flint.face.essential": ["Минимализм", "Just hours and minutes on black.", "Часы и минуты на чёрном фоне."],
  "flint.face.midnight": ["Полночь", "Time and date beneath a crescent moon on deep blue.", "Время и дата под полумесяцем на тёмно-синем фоне."],
  "flint.face.mono": ["Моно", "Black digits on a light background with a contrasting date strip.", "Чёрные цифры на светлом фоне и контрастная полоса с датой."],
  "flint.face.orbit": ["Орбита", "Time and date at the centre. The inner ring tracks hours, the middle ring minutes and the outer ring seconds.", "В центре — время и дата. Внутреннее кольцо показывает часы, среднее — минуты, внешнее — секунды."],
  "flint.face.pulse": ["Пульс", "A digital clock with two-tone shadows behind the digits.", "Цифровые часы с двухцветной тенью за цифрами."],
  "flint.face.terminal": ["Терминал", "Green command-line lettering for the date and time.", "Дата и время зелёным шрифтом в стиле командной строки."],
};

const notesPermissions = {
  "input.focused": ["Handle taps while Notes has focus", "Обработка касаний, пока «Заметки» в фокусе"],
  "storage.private": ["Read, save and delete this app’s notes", "Чтение, запись и удаление заметок этого приложения"],
  "system.locale.read": ["Choose the interface language at launch", "Выбор языка интерфейса при запуске"],
  "time.timer.create": ["Disable periodic updates at launch", "Отключение периодических обновлений при запуске"],
  "ui.navigation": ["Return to the app launcher", "Возврат к списку приложений"],
  "ui.render": ["Draw the notes and keyboard", "Отображение заметок и клавиатуры"],
};

function permissionLabel(pkg, id, lang) {
  if (pkg.id !== "flint.notes" || !Object.hasOwn(notesPermissions, id)) return id;
  return id + " — " + notesPermissions[id][lang === "ru" ? 1 : 0];
}

function matchesPackage(pkg, category, query, saved) {
  if (category === "saved" && !saved.has(pkg.id)) return false;
  if (category !== "saved" && category !== "all" && category !== pkg.type) return false;
  const words = [pkg.name, pkg.publisher, pkg.id, ...pkg.authors, ...(descriptions[pkg.id] || [])].join(" ").toLowerCase();
  return query.trim().toLowerCase().split(/\s+/).every(word => words.includes(word));
}

function readSaved(value) {
  try {
    const ids = JSON.parse(value);
    if (Array.isArray(ids)) return new Set(ids.filter(id => typeof id === "string"));
  } catch { /* A damaged entry can be replaced on the next save. */ }
  return new Set();
}

const CAP_TOUCH_BOUNDS = 65536;
const CAP_PREFERENCE_EVENTS = 131072;
const CAP_UTF8_CURSOR = 262144;
const NOTES_CAPABILITIES = 71875 | CAP_UTF8_CURSOR;

function hasTouchBounds(pkg) {
  return (pkg.required_capabilities & CAP_TOUCH_BOUNDS) !== 0;
}

function validCapabilities(pkg) {
  return Number.isSafeInteger(pkg.required_capabilities) && pkg.required_capabilities >= 0 &&
    (pkg.id !== "flint.notes" || pkg.required_capabilities === NOTES_CAPABILITIES) &&
    (pkg.id !== "flint.world-clock" || hasTouchBounds(pkg)) &&
    (pkg.id !== "flint.device-info" ||
      (hasTouchBounds(pkg) && (pkg.required_capabilities & CAP_PREFERENCE_EVENTS) !== 0));
}

function updateNotice(pkg, version, lang) {
  if (pkg.type !== "app") return "";
  if (pkg.id === "flint.notes") {
    return lang === "ru"
      ? `При ошибке UTF-8 или отслеживания пальца в Ignite Hub обнови FlinT OS до ${version} и подключись заново.`
      : `If Ignite Hub reports missing UTF-8 or touch bounds support, update FlinT OS to ${version} and reconnect.`;
  }
  if (pkg.required_capabilities & CAP_PREFERENCE_EVENTS) {
    return lang === "ru"
      ? `Если Ignite Hub сообщает, что часы не отслеживают смену языка или режима питания, обнови FlinT OS до версии ${version} и подключись заново.`
      : `If Ignite Hub says the watch cannot detect language or power mode changes, update FlinT OS to ${version} and reconnect.`;
  }
  if (!hasTouchBounds(pkg)) return "";
  if (pkg.id === "flint.world-clock") {
    return lang === "ru"
      ? `Для «Мирового времени» v${pkg.version} установи FlinT OS ${version}. Когда часы примут время, заданное вручную, надпись «Сверьте время» исчезнет. При восстановлении времени из сохранённой отметки она появится снова. Если Ignite Hub сообщает, что часы не отслеживают выход пальца за границы кнопки, обнови ОС и подключись заново.`
      : `Use FlinT OS ${version} with World Clock v${pkg.version}. The “Check time” warning clears when the watch accepts a manual time setting. It returns after a checkpoint restore. If Ignite Hub says the watch cannot track a finger sliding off a button, update the OS and reconnect.`;
  }
  return lang === "ru"
    ? `Если Ignite Hub сообщает, что часы не отслеживают выход пальца за границы кнопки, обнови FlinT OS и подключись заново. Версия ОС для этой подборки — ${version}.`
    : `If Ignite Hub says the watch cannot track a finger sliding off a button, update FlinT OS and reconnect. This collection uses ${version}.`;
}

function packageLabel(pkg, lang) {
  const app = lang === "ru" ? "Приложение" : "App";
  const face = lang === "ru" ? "Циферблат" : "Watchface";
  return (pkg.type === "app" ? app : face) + " · v" + pkg.version;
}

function openCard(event, history, showPackage) {
  if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey ||
      event.shiftKey || event.altKey) return;
  const link = event.currentTarget;
  history.pushState({ flintStoreCard: link.hash }, "", link.href);
  event.preventDefault();
  showPackage();
}

function closeCard(history, location) {
  if (history.state?.flintStoreCard === location.hash) {
    history.back();
  } else {
    // A shared URL has no known catalog entry to return to.
    history.replaceState(history.state, "", location.href.split("#")[0]);
  }
}

function startStore(data) {
  document.querySelector(".store-tools").hidden = false;
  const catalog = document.querySelector("#catalog");
  const search = document.querySelector("#search");
  const filters = document.querySelector(".store-tools fieldset");
  const status = document.querySelector("#result");
  const dialog = document.querySelector("#package");
  const body = document.querySelector("#package-body");
  const reset = document.querySelector("#reset");
  const key = "flint-store-favourites";
  let saved = new Set();
  let persistent = true;
  try { saved = readSaved(localStorage.getItem(key)); }
  catch { persistent = false; }

  const language = () => document.documentElement.lang;
  const text = (en, ru) => language() === "ru" ? ru : en;
  function link(label, href) {
    const anchor = document.createElement("a");
    anchor.textContent = label;
    anchor.href = href;
    return anchor;
  }
  function element(tag, content, style) {
    const node = document.createElement(tag);
    if (content) node.textContent = content;
    if (style) node.className = style;
    return node;
  }
  function name(pkg) {
    return text(pkg.name, descriptions[pkg.id]?.[0] || pkg.name);
  }
  function image(pkg) {
    const img = new Image(280, 240);
    img.src = pkg.images[language()];
    img.alt = "";
    return img;
  }
  function card(pkg) {
    const article = element("article");
    const open = link("", "#" + pkg.id);
    open.addEventListener("click", event => openCard(event, history, showPackage));
    const preview = element("div", "", "store-shot");
    preview.append(image(pkg));
    open.append(preview, element("h2", name(pkg)), element("span", packageLabel(pkg, language())));
    const star = element("button", "♥", "save");
    star.type = "button";
    star.setAttribute("aria-label", text("Favourite", "Избранное") + " · " + name(pkg));
    star.setAttribute("aria-pressed", String(saved.has(pkg.id)));
    star.addEventListener("click", () => {
      if (saved.has(pkg.id)) saved.delete(pkg.id);
      else saved.add(pkg.id);
      try { localStorage.setItem(key, JSON.stringify([...saved])); }
      catch { persistent = false; }
      if (filters.querySelector(":checked").value === "saved") {
        const next = article.nextElementSibling || article.previousElementSibling;
        article.remove();
        report();
        (next?.querySelector("button") || reset).focus();
      } else {
        star.setAttribute("aria-pressed", String(saved.has(pkg.id)));
        if (!persistent) report();
      }
    });
    article.append(open, star);
    return article;
  }

  function report() {
    const count = catalog.childElementCount;
    const message = search.value.trim() ? text("No matches", "Ничего не найдено") :
      text("No favourites yet", "В избранном пока пусто");
    status.textContent = count ? text("Packages", "Пакетов") + " · " + count : message;
    if (!persistent) status.textContent += text(" · Favourites last until reload", " · Избранное доступно до перезагрузки");
    reset.hidden = count > 0;
  }
  function render() {
    const category = filters.querySelector(":checked").value;
    const items = data.packages.filter(pkg => matchesPackage(pkg, category, search.value, saved));
    catalog.replaceChildren(...items.map(card));
    report();
  }

  function showPackage() {
    const pkg = data.packages.find(item => "#" + item.id === location.hash);
    if (!pkg) {
      dialog.close();
      return;
    }
    const title = element("h2", name(pkg));
    title.id = "package-name";
    const description = descriptions[pkg.id] || [pkg.name, pkg.name, pkg.name];
    const visual = element("div", "", "store-shot");
    visual.append(image(pkg));
    const download = link(text("Download .ignit", "Скачать .ignit"), pkg.download);
    download.className = "button";
    download.download = pkg.id + ".ignit";
    const info = element("div");
    document.querySelector("#package-kind").textContent = packageLabel(pkg, language());
    info.append(title,
      element("p", text(description[1], description[2])), download);
    const notice = updateNotice(pkg, data.version, language());
    if (notice) info.insertBefore(element("p", notice), download);
    const head = element("div", "", "package-head");
    head.append(visual, info);
    const fields = element("dl");
    const size = pkg.bytes.toLocaleString(language()) + text(" bytes", " байт");
    const permissions = pkg.id === "flint.notes"
      ? pkg.permissions.map(id => element("div", permissionLabel(pkg, id, language())))
      : [pkg.permissions.join(", ") || text("None", "Нет")];
    for (const [label, value] of [
      [text("Authors on GitHub", "Авторы на GitHub"), pkg.authors.join(", ")],
      [text("Publisher in manifest", "Издатель в манифесте"), pkg.publisher],
      [text("Package ID", "ID пакета"), pkg.id],
      [text("Device", "Устройство"), "FlinT Spark · " + data.device],
      [text("OS / Flare / SDK", "ОС / Flare / SDK"), data.version],
      [text("Contract", "Контракт"), data.contract],
      [text("Permissions", "Разрешения"), permissions],
      [text("Size", "Размер"), size],
      ["SHA-256", pkg.sha256],
    ]) {
      const detail = element("dd");
      detail.append(...(Array.isArray(value) ? value : [value]));
      fields.append(element("dt", label), detail);
    }
    const links = element("div", "", "download-links");
    links.append(link(text("Source", "Исходники"), pkg.source), link(text("History", "История"), pkg.history),
      link(text("SDK licensing", "Лицензии SDK"), data.license));
    if (pkg.license) links.append(link(text("Lato licence", "Лицензия Lato"), pkg.license));
    const install = document.querySelector(".install").cloneNode(true);
    install.open = false;
    if (pkg.type === "watchface") {
      install.querySelector("p").append(text(" In Apps → Watch faces, select the face and tap Apply.",
        " В «Приложения» → «Циферблаты» выбери циферблат и нажми «Применить»."));
    }
    body.replaceChildren(head, install, fields, links);
    if (!dialog.open) dialog.showModal();
    body.scrollTop = 0;
  }

  function localize() {
    document.querySelector("#collection").textContent = text("Spark · Examples · ", "Spark · Примеры · ") + data.version;
    search.placeholder = text("Search packages", "Поиск по каталогу");
    render();
    showPackage();
  }
  reset.addEventListener("click", () => {
    search.value = "";
    filters.querySelector('[value="all"]').checked = true;
    render();
    search.focus();
  });
  filters.addEventListener("change", render);
  search.addEventListener("input", render);
  window.addEventListener("hashchange", showPackage);
  dialog.addEventListener("close", () => {
    if (!dialog.open && data.packages.some(pkg => "#" + pkg.id === location.hash)) {
      closeCard(history, location);
    }
  });
  document.querySelector("#language").addEventListener("click", localize);
  window.addEventListener("storage", event => {
    if (event.key === key || event.key === null) {
      saved = readSaved(event.newValue);
      render();
    }
  });
  localize();
}

if (typeof module !== "undefined") module.exports = { matchesPackage, readSaved, openCard, closeCard, validCapabilities, updateNotice, packageLabel, permissionLabel };
else if (globalThis.flintStore?.packages?.length) startStore(globalThis.flintStore);
else document.querySelector("#unavailable").hidden = false;
