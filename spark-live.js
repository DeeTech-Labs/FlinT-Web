"use strict";

// Keep a single wake-up for the visible face. A resumed view always samples
// the wall clock again, including any change in local UTC offset.
function sparkPlayer({ load, paint, visible, loading, failed, clock = globalThis }) {
  let preview;
  let pending = false;
  let timer;

  function fail(error) {
    preview = null;
    failed(error);
  }

  function refresh() {
    clock.clearTimeout(timer);
    if (!preview || !visible()) return;
    try {
      const now = Date.now();
      const deadline = paint(preview, now, -new Date(now).getTimezoneOffset());
      if (deadline > now) timer = clock.setTimeout(refresh, Math.max(1, deadline - Date.now()));
    } catch (error) {
      fail(error);
    }
  }

  async function start() {
    if (pending) return;
    if (!preview) {
      pending = true;
      loading();
      try {
        preview = await load();
      } catch (error) {
        fail(error);
        return;
      } finally {
        pending = false;
      }
    }
    refresh();
  }

  return { start, refresh };
}

if (typeof module !== "undefined") module.exports = sparkPlayer;
else {
  const root = document.querySelector("#faces");
  const button = root.querySelector("button");
  const canvas = root.querySelector("canvas");
  const message = root.querySelector('[role="status"] p');
  const screen = root.querySelector(".screen");
  let onscreen = true;
  let imports = 0;

  function prompt(index) {
    canvas.hidden = true;
    button.hidden = false;
    button.setAttribute("aria-disabled", String(index === 1));
    [...button.children].forEach((span, i) => { span.hidden = i !== index; });
    message.hidden = index !== 2;
  }

  const player = sparkPlayer({
    async load() {
      // Browsers can cache a failed module fetch for the life of the document.
      const { createSpark } = ++imports === 1
        ? await import("./assets/spark/spark.mjs")
        : await import(`./assets/spark/spark.mjs?retry=${imports}`);
      return createSpark();
    },
    visible: () => onscreen && !document.hidden,
    loading: () => prompt(1),
    failed(error) {
      console.error("Spark preview", error);
      prompt(2);
    },
    paint(preview, now, offset) {
      const radio = root.querySelector("input:checked");
      const lang = document.documentElement.lang;
      const { rgba, nextWakeMs } = preview.render(radio.value, now, offset, lang);
      const image = new ImageData(rgba, canvas.width, canvas.height);
      canvas.getContext("2d").putImageData(image, 0, 0);
      canvas.setAttribute("aria-label", radio.parentElement.textContent + " · " +
        new Date(now).toLocaleTimeString(lang, { hour: "2-digit", minute: "2-digit" }));
      if (document.activeElement === button) radio.focus({ preventScroll: true });
      button.hidden = true;
      canvas.hidden = false;
      return nextWakeMs;
    },
  });

  button.addEventListener("click", player.start);
  // Clicking the initially checked face does not dispatch a change.
  root.addEventListener("click", event => {
    if (event.target.matches("input") && !button.hidden) player.start();
  });
  root.addEventListener("change", player.start);
  document.addEventListener("visibilitychange", player.refresh);
  new MutationObserver(player.refresh).observe(document.documentElement, {
    attributes: true, attributeFilter: ["lang"],
  });
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(entries => {
      onscreen = entries[entries.length - 1].isIntersecting;
      player.refresh();
    }).observe(screen);
  }
  root.hidden = false;
}
