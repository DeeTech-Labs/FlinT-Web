"use strict";

// A single absolute wake-up, owned by the current instance. Exiting or
// resetting during an import must not let the old result replace a new one.
function sparkPlayer({ load, paint, sample, visible, loading, failed, interactive = () => false, clock = globalThis }) {
  let preview, timer, pending;

  function stop() {
    clock.clearTimeout(timer);
    preview = pending = null;
  }

  function fail(error) {
    stop();
    failed(error);
  }

  function send(action, intermediate = false) {
    clock.clearTimeout(timer);
    if (!preview || (!visible() && action?.type !== "blur" && action?.type !== "cancel")) return;
    try {
      const now = Date.now();
      const offset = -new Date(now).getTimezoneOffset();
      // The endpoint or cancellation below will paint and schedule the next wake.
      if (intermediate) return sample(preview, now, offset, action);
      const deadline = paint(preview, now, offset, action);
      if (preview && visible() && deadline >= now && deadline - now <= 2147483647)
        timer = clock.setTimeout(refresh, Math.max(1, deadline - Date.now()));
    } catch (error) {
      fail(error);
    }
  }

  function refresh() { send(); }

  async function start() {
    if (pending) return;
    if (!preview) {
      const request = pending = {};
      loading();
      try {
        const instance = await load();
        if (pending !== request) return;
        preview = instance;
        pending = null;
        if (interactive() && !visible()) {
          send({ type: "blur" });
          return;
        }
      } catch (error) {
        if (pending === request) fail(error);
        return;
      }
    }
    refresh();
  }

  return { start, refresh, send, stop, fail };
}

// putImageData only updates the backing store. Keep one receipt until the
// browser has had a rendering opportunity with this exact frame on screen.
function sparkDisplay({ visible, lost, fail, clock = globalThis }) {
  let pending, lastAck = -Infinity;

  function invalidate() {
    if (pending?.raf != null) clock.cancelAnimationFrame(pending.raf);
    pending = null;
  }

  function reject(error) {
    const receipt = pending;
    invalidate();
    try {
      if (receipt) receipt.demo.failed(receipt.token);
    } catch (failure) {
      error = failure;
    }
    fail(error);
  }

  function show(demo, frame, draw) {
    invalidate();
    const token = frame.acknowledgement;
    const receipt = token == null ? null : { demo, token };
    pending = receipt;
    try {
      if (lost()) throw new Error("Spark canvas lost");
      draw();
      if (!receipt || receipt !== pending) return;
      function check(first) {
        // A fresh receipt object also distinguishes repeated tokens, resets
        // and consecutive frames from the same demo.
        if (pending !== receipt) return;
        try {
          if (lost()) throw new Error("Spark canvas lost");
          if (!visible()) {
            invalidate();
            demo.failed(token);
            return;
          }
          if (first) {
            receipt.raf = clock.requestAnimationFrame(() => check(false));
            return;
          }
          pending = null;
          if (!demo.presented(token)) throw new Error("Spark frame rejected");
          lastAck = clock.performance.now();
        } catch (error) {
          reject(error);
        }
      }
      receipt.raf = clock.requestAnimationFrame(() => check(true));
    } catch (error) {
      reject(error);
    }
  }

  // Home and PWR can interrupt a pending frame, but delayed clicks from
  // before an acknowledged scene must not operate on the new one.
  const fresh = event => lastAck === -Infinity || event.timeStamp > lastAck;
  const accepts = event => !pending && fresh(event);
  return { show, invalidate, reject, accepts, fresh };
}

// Test the actual active area even during pointer capture. Do not clamp an
// excursion outside the glass into a tap on a button at the edge.
function sparkPoint(rect, event) {
  const x = Math.floor((event.clientX - rect.left) * 280 / rect.width);
  const y = Math.floor((event.clientY - rect.top) * 240 / rect.height);
  const dx = Math.max(0, Math.abs(x + 0.5 - 140) - 97);
  const dy = Math.max(0, Math.abs(y + 0.5 - 120) - 77);
  if (dx * dx + dy * dy <= 43 * 43) return { x, y };
}

const sparkDirections = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

function sparkInput(canvas, enabled, send, accepts = () => true) {
  let pointer, interrupted;
  let x = 140, y = 120;

  function release() {
    if (pointer === undefined) return false;
    const id = pointer;
    pointer = undefined;
    if (id !== "key" && canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
    return true;
  }

  function cancel() {
    if (release()) send({ type: "cancel" });
  }

  function swipe(key) {
    if (!enabled()) return;
    cancel();
    const [dx, dy] = sparkDirections[key];
    // Horizontal swipes must begin above the brightness track (y=106..165).
    const row = dx ? 80 : 120;
    send({ type: "down", x: 140 - dx * 110, y: row - dy * 108 });
    send({ type: "move", x: 140, y: row });
    send({ type: "up", x: 140 + dx * 110, y: row + dy * 108 });
  }

  function cursor(cx, cy) {
    x = Math.min(269, Math.max(10, cx));
    y = Math.min(229, Math.max(10, cy));
    // Allow ten source pixels for the ring inside the R5 mask.
    const inset = Math.max(0, 43 - Math.min(y, 239 - y));
    const edge = 43 - Math.floor(Math.sqrt(33 * 33 - inset * inset));
    x = Math.min(279 - edge, Math.max(edge, x));
    canvas.parentElement.style.setProperty("--cursor-x", x / 280 * 100 + "%");
    canvas.parentElement.style.setProperty("--cursor-y", y / 240 * 100 + "%");
  }

  function down(event) {
    if (event === interrupted || !enabled() || !accepts(event) || event.button !== 0 || !event.isPrimary || pointer !== undefined) return;
    const point = sparkPoint(canvas.getBoundingClientRect(), event);
    if (!point) return;
    delete canvas.dataset.keyboard;
    canvas.setPointerCapture(event.pointerId);
    pointer = event.pointerId;
    send({ type: "down", ...point });
  }

  function track(event) {
    if (event.pointerId !== pointer) return;
    if (!accepts(event)) return cancel();
    const rect = canvas.getBoundingClientRect();
    const point = sparkPoint(rect, event);
    // Core must see excursions across a target boundary even when the
    // pointer returns within one browser event. The last sample may already
    // represent the dispatched endpoint, which carries the move/up below.
    const samples = event.getCoalescedEvents?.() ?? [];
    for (let i = 0; i < samples.length; i++) {
      if (!accepts(samples[i])) return cancel();
      const sample = sparkPoint(rect, samples[i]);
      if (!sample) return cancel();
      if (i === samples.length - 1 && point && sample.x === point.x && sample.y === point.y) break;
      send({ type: "move", ...sample }, true);
      if (pointer !== event.pointerId) return;
    }
    if (!point) return cancel();
    const up = event.type === "pointerup";
    if (up) pointer = undefined;
    send({ type: up ? "up" : "move", ...point });
  }

  function keydown(event) {
    if (!enabled() || event.ctrlKey || event.metaKey || event.altKey) return;
    const key = event.key;
    const arrow = Object.hasOwn(sparkDirections, key);
    if (!arrow && key !== "Enter" && key !== " ") return;
    event.preventDefault();
    if (!accepts(event)) return;
    if (arrow) {
      canvas.dataset.keyboard = "";
      if (pointer !== undefined) return;
      if (event.shiftKey) {
        if (!event.repeat) swipe(key);
      } else {
        const [dx, dy] = sparkDirections[key];
        cursor(x + dx * 10, y + dy * 10);
      }
    } else {
      canvas.dataset.keyboard = "";
      if (pointer !== undefined || event.repeat) return;
      pointer = "key";
      send({ type: "down", x, y });
    }
  }

  function keyup(event) {
    if (pointer !== "key" || (event.key !== "Enter" && event.key !== " ")) return;
    if (!accepts(event)) return cancel();
    pointer = undefined;
    send({ type: "up", x, y });
  }

  // A second contact outside the watch also cancels the first, but must
  // never suppress page scrolling outside the active canvas.
  canvas.ownerDocument.addEventListener("pointerdown", event => {
    interrupted = undefined;
    if (pointer !== undefined && pointer !== event.pointerId) {
      interrupted = event;
      cancel();
    }
  }, true);
  canvas.addEventListener("pointerdown", down);
  canvas.addEventListener("pointermove", track);
  canvas.addEventListener("pointerup", track);
  for (const type of ["lostpointercapture", "pointercancel", "pointerleave"]) {
    canvas.addEventListener(type, event => { if (event.pointerId === pointer) cancel(); });
  }
  canvas.addEventListener("contextmenu", event => {
    if (enabled()) event.preventDefault();
  });
  canvas.addEventListener("keydown", keydown);
  canvas.addEventListener("keyup", keyup);
  canvas.addEventListener("blur", () => {
    delete canvas.dataset.keyboard;
    cancel();
  });

  function command(type) {
    if (!enabled()) return;
    cancel();
    send({ type });
  }

  return { cancel, release, home: () => command("home"), power: () => command("power"), center: () => cursor(140, 120) };
}

// Contact cancellation belongs to the previous locale. The language change
// gets its own frame, even when a key or a pointer was held.
function sparkLocale(initial, cancel, refresh) {
  let current = initial;
  return {
    get current() { return current; },
    change(next) {
      if (current === next) return;
      cancel();
      current = next;
      refresh();
    },
  };
}

function sparkDemoFrame(demo, now, offset, lang, action, ringing, input) {
  const frame = demo.frame(now, offset, lang, action);
  // An old hold must not dismiss an alarm or activate the screen behind it.
  if (Boolean(frame.alarmRinging) !== ringing && input.release())
    return demo.frame(now, offset, lang, { type: "cancel" });
  return frame;
}

// A package in the foreground can differ from the selected clock. Only
// carry a face confirmed by Core, using the catalog for this mode.
function sparkVisibleFace(preview, { activeId, foreground }, interactive) {
  const catalog = interactive ? preview.demoFaces : preview.faces;
  return foreground === activeId && catalog.includes(activeId) ? activeId : null;
}

// Native buttons mirror the factory controls. Core owns the chooser and
// decides whether a touch changed the candidate, selected a face or failed.
const pickerTargets = {
  back: [28, 28], previous: [28, 90], next: [252, 90], preview: [140, 150],
  stock: [70, 204], apply: [207, 204], done: [207, 204], return: [140, 120],
};

function sparkPicker(group, announcement, canvas, tap, accepts = () => true) {
  const buttons = [...group.querySelectorAll("button")];
  let current, confirmed;

  function announce(text) {
    if (announcement.textContent !== text) announcement.textContent = text;
  }

  function clear() {
    current = confirmed = null;
    group.hidden = true;
    announce("");
  }

  for (const button of buttons) {
    button.addEventListener("click", event => {
      if (current && !group.hidden && !button.hidden && accepts(event))
        tap(...pickerTargets[button.dataset.picker]);
    });
    button.addEventListener("keydown", event => {
      if (event.key === "Enter" && event.repeat) event.preventDefault();
    });
  }

  function update(frame, lang, alert) {
    const previous = current;
    current = frame.alarmRinging ? null : frame.chooser;
    const ru = lang === "ru";
    const focused = group.ownerDocument.activeElement;
    const inside = group.contains(focused);
    if (current) {
      if (group.hidden) group.hidden = false;
      const { name, index, count, selected, preview, action, error } = current;
      const title = preview ? (ru ? "Просмотр" : "Preview") : (ru ? "Циферблаты" : "Watch faces");
      const selection = selected ? (ru ? "Текущий" : "Current") : (ru ? "Не выбран" : "Not selected");
      const label = [title, name, index + (ru ? " из " : " of ") + count, selection, error]
        .filter(Boolean).join(", ");
      if (group.getAttribute("aria-label") !== label) group.setAttribute("aria-label", label);
      for (const button of buttons) {
        const key = button.dataset.picker;
        const hidden = preview ? key !== "return" : key === "return" ||
          ((key === "apply" || key === "done") && key !== action);
        if (button.hidden !== hidden) button.hidden = hidden;
      }
      if (inside && focused.hidden) {
        const next = preview ? "return" : previous?.preview ? "preview" : action;
        buttons.find(button => button.dataset.picker === next).focus({ preventScroll: true });
      }
      announce(label);
      return label;
    }
    if (previous) {
      group.hidden = true;
      if (frame.alarmRinging) clear();
      else if (frame.activeId === previous.id && frame.foreground === previous.id) {
        confirmed = previous;
        announce((ru ? "Текущий циферблат — " : "Current watch face — ") + previous.name);
      } else {
        announce(ru ? "Выбор циферблата закрыт" : "Watch face picker closed");
      }
    }
    const name = frame.alarmRinging ? alert
      : confirmed && confirmed.id === frame.activeId && confirmed.id === frame.foreground
      ? confirmed.name : frame.foreground;
    if (inside) {
      // Focus events should expose the new face, not the old question.
      canvas.setAttribute("aria-label", "Spark · " + name);
      canvas.focus({ preventScroll: true });
    }
    return name;
  }

  clear();
  return { update, clear };
}

if (typeof module !== "undefined") {
  module.exports = Object.assign(sparkPlayer, { sparkPoint, sparkInput, sparkVisibleFace, sparkDisplay, sparkLocale, sparkDemoFrame, sparkPicker });
} else {
  const root = document.querySelector("#faces");
  const screen = root.querySelector(".screen");
  const button = screen.querySelector("button.button");
  const canvas = screen.querySelector("canvas");
  const message = root.querySelector('[role="status"] p');
  const enter = root.querySelector("#try-spark");
  const actions = root.querySelector("#spark-actions");
  const back = root.querySelector("#spark-back");
  const power = root.querySelector("#spark-power");
  const alarm = root.querySelector("#spark-alarm");
  const reset = root.querySelector("#spark-reset");
  const face = () => root.querySelector("input:checked");
  let interactive = false;
  let initialFace, shownFace;
  let onscreen = true;
  let focused = document.hasFocus();
  let retries = 0;
  const visible = () => onscreen && !document.hidden && (!interactive || focused);

  const display = sparkDisplay({
    visible() {
      if (!visible() || canvas.hidden || !canvas.isConnected) return false;
      const rect = canvas.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0 && rect.right > 0 && rect.bottom > 0 &&
        rect.left < innerWidth && rect.top < innerHeight &&
        (!canvas.checkVisibility || canvas.checkVisibility({ opacityProperty: true, visibilityProperty: true }));
    },
    lost: () => {
      const context = canvas.getContext("2d");
      return !context || context.isContextLost?.();
    },
    fail: error => player.fail(error),
  });

  function prompt(index) {
    display.invalidate();
    alarm.hidden = true;
    picker.clear();
    canvas.hidden = true;
    button.hidden = false;
    button.setAttribute("aria-disabled", String(index === 1));
    [...button.children].forEach((span, i) => { span.hidden = i !== index; });
    message.hidden = index !== 2;
    back.disabled = power.disabled = reset.disabled = true;
  }

  let wasVisible = visible();
  const player = sparkPlayer({
    async load() {
      // Cache successful modules across resets, but bypass failed imports.
      const { createSpark } = retries
        ? await import(`./assets/spark/spark.mjs?retry=${retries}`)
        : await import("./assets/spark/spark.mjs");
      return createSpark();
    },
    visible,
    interactive: () => interactive,
    loading: () => prompt(1),
    failed(error) {
      console.error("Spark preview", error);
      retries++;
      input.cancel();
      prompt(2);
    },
    sample(preview, now, offset, action) {
      preview.move(now, offset, locale.current, action);
    },
    paint(preview, now, offset, action) {
      display.invalidate();
      const lang = locale.current;
      if (interactive && initialFace && visible()) {
        if (action?.type === "focus") preview.frame(now, offset, lang, action);
        action = { type: "select", id: initialFace };
        initialFace = null;
      }
      const frame = interactive
        ? sparkDemoFrame(preview, now, offset, lang, action, !alarm.hidden, input)
        : preview.render(face().value, now, offset, lang);
      if (!visible()) return;
      shownFace = sparkVisibleFace(preview, frame, interactive);
      display.show(preview, frame, () => {
        const image = new ImageData(frame.rgba, canvas.width, canvas.height);
        canvas.getContext("2d").putImageData(image, 0, 0);
        alarm.hidden = !interactive || !frame.alarmRinging;
        power.disabled = false;
        const label = interactive
          ? "Spark · " + picker.update(frame, lang, alarm.textContent)
          : face().parentElement.textContent + " · " +
            new Date(now).toLocaleTimeString(lang, { hour: "2-digit", minute: "2-digit" });
        if (canvas.getAttribute("aria-label") !== label) canvas.setAttribute("aria-label", label);
        if (canvas.hidden) delete canvas.dataset.keyboard;
        const moveFocus = document.activeElement === button;
        button.hidden = true;
        canvas.hidden = false;
        reset.disabled = false;
        back.disabled = false;
        if (moveFocus) (interactive ? canvas : face()).focus({ preventScroll: true });
      });
      return frame.nextWakeMs;
    },
  });

  const input = sparkInput(canvas, () => interactive && !canvas.hidden && visible(), player.send, display.accepts);
  const locale = sparkLocale(document.documentElement.lang, input.cancel, player.refresh);
  canvas.addEventListener("contextlost", () => {
    if (!canvas.hidden) display.reject(new Error("Spark canvas lost"));
  });

  const picker = sparkPicker(root.querySelector("#spark-picker"),
    root.querySelector("#spark-announcement"), canvas, (x, y) => {
      if (!interactive || canvas.hidden || !visible()) return;
      input.cancel();
      player.send({ type: "down", x, y });
      player.send({ type: "up", x, y });
    }, display.accepts);

  function changeMode(demo) {
    input.cancel();
    display.invalidate();
    player.stop();
    // Carry a face the visitor has actually previewed into the new session.
    // Reset and direct launch use the stock clock.
    initialFace = demo && !interactive && !canvas.hidden ? shownFace : null;
    interactive = demo;
    wasVisible = visible();
    for (const title of root.querySelectorAll(".eyebrow, #faces-title")) {
      title.firstElementChild.hidden = demo;
      title.lastElementChild.hidden = !demo;
    }
    root.querySelector("#face-intro").hidden = enter.hidden = root.querySelector("#spark-faces").hidden = demo;
    root.querySelector("#spark-help").hidden = actions.hidden = !demo;
    canvas.setAttribute("role", demo ? "application" : "img");
    if (demo) {
      canvas.tabIndex = 0;
      canvas.setAttribute("aria-describedby", "spark-lock spark-keys");
      input.center();
    } else {
      canvas.removeAttribute("tabindex");
      canvas.removeAttribute("aria-describedby");
    }
    player.start();
    button.focus({ preventScroll: true });
    if (demo && !onscreen) screen.scrollIntoView({ block: "center" });
  }

  enter.addEventListener("click", () => changeMode(true));
  reset.addEventListener("click", () => changeMode(true));
  back.addEventListener("click", event => { if (display.fresh(event)) input.home(); });
  power.addEventListener("click", event => { if (display.fresh(event)) input.power(); });
  root.querySelector("#spark-exit").addEventListener("click", () => changeMode(false));
  root.addEventListener("keydown", event => {
    if (interactive && event.key === "Escape") changeMode(false);
  });
  button.addEventListener("click", player.start);
  root.addEventListener("click", event => {
    if (event.target.matches("input") && !button.hidden) player.start();
  });
  root.addEventListener("change", player.start);

  function visibility() {
    if (wasVisible === visible()) return;
    wasVisible = visible();
    display.invalidate();
    input.cancel();
    if (interactive) player.send({ type: wasVisible ? "focus" : "blur" });
    else player.refresh();
  }
  window.addEventListener("blur", () => { focused = false; visibility(); });
  window.addEventListener("focus", () => { focused = true; visibility(); });
  document.addEventListener("visibilitychange", visibility);
  new MutationObserver(() => {
    locale.change(document.documentElement.lang);
  }).observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(entries => {
      onscreen = entries[entries.length - 1].isIntersecting;
      visibility();
    }).observe(screen);
  }
  root.hidden = false;
}
