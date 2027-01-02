"use strict";

function normalizeGuide(text) {
  return text.toLowerCase().replaceAll("ё", "е");
}

function guideResults(guides, query) {
  const phrase = normalizeGuide(query.trim()).replace(/\s+/g, " ");
  if (!phrase) return [];
  const terms = [...new Set(phrase.split(" "))];
  const results = [];
  for (const guide of guides) {
    const title = normalizeGuide(guide.title);
    const titleMatch = title.includes(phrase);
    let best;
    for (const [heading, text, target] of guide.sections) {
      const section = normalizeGuide(heading);
      const content = normalizeGuide(text);
      const labels = title + " " + section;
      if (!terms.every(term => labels.includes(term) || content.includes(term))) continue;
      const score = (title === phrase ? 100 : titleMatch ? 50 : 0)
        + (section.includes(phrase) ? 30 : 0) + (content.includes(phrase) ? 10 : 0)
        + terms.filter(term => labels.includes(term)).length;
      if (best && score <= best.score) continue;
      const match = content.indexOf(phrase);
      const term = terms.find(word => !labels.includes(word) && content.includes(word));
      const position = match >= 0 ? match : term ? content.indexOf(term) : 0;
      let start = Math.max(0, position - 64);
      if (start && content[start - 1] !== " ") {
        const space = content.indexOf(" ", start);
        if (space >= 0 && space < position) start = space + 1;
      }
      const excerpt = (start ? "…" : "") + text.slice(start, start + 200)
        + (text.length > start + 200 ? "…" : "");
      best = {
        title: guide.title,
        url: titleMatch ? guide.url : guide.url + target,
        heading: titleMatch ? "" : heading,
        excerpt, score,
      };
      if (titleMatch) break;
    }
    if (best) results.push(best);
  }
  return results.sort((a, b) => b.score - a.score);
}

function startGuideSearch(index) {
  const panel = document.querySelector("#guide-search");
  const input = panel.querySelector("input");
  const status = panel.querySelector('[role="status"]');
  const list = panel.querySelector("ul");
  const clear = panel.querySelector("button");
  const version = panel.querySelector("small");
  function render() {
    const lang = document.documentElement.lang;
    const ru = lang === "ru";
    const items = guideResults(index[lang], input.value);
    version.textContent = "IgniteSDK · " + index.version;
    input.placeholder = ru ? "Например, таймер или ignite.read" : "Try permissions or ignite.read";
    clear.hidden = !input.value;
    status.hidden = !input.value.trim();
    status.textContent = status.hidden ? "" : items.length ? (ru ? "Документов найдено · " : "Documents found · ") + items.length
      : (ru ? "Ничего не найдено. Попробуй другой запрос." : "No matches. Try a different search.");
    list.replaceChildren();
    for (const item of items) {
      const row = document.createElement("li");
      const link = document.createElement("a");
      link.href = item.url;
      link.textContent = item.heading ? item.title + " / " + item.heading : item.title;
      const excerpt = document.createElement("p");
      const phrase = input.value.trim();
      const offset = normalizeGuide(item.excerpt).indexOf(normalizeGuide(phrase));
      if (offset < 0) {
        excerpt.textContent = item.excerpt;
      } else {
        const mark = document.createElement("mark");
        mark.textContent = item.excerpt.slice(offset, offset + phrase.length);
        excerpt.append(item.excerpt.slice(0, offset), mark, item.excerpt.slice(offset + phrase.length));
      }
      row.append(link, excerpt);
      list.append(row);
    }
  }
  function reset() {
    input.value = "";
    render();
    input.focus();
  }
  input.addEventListener("input", render);
  clear.addEventListener("click", reset);
  panel.addEventListener("keydown", event => {
    if (event.isComposing || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    if (event.key === "Escape") {
      event.preventDefault();
      reset();
    } else if (event.target === input && event.key === "Enter" && list.firstChild) {
      event.preventDefault();
      list.querySelector("a").focus();
    }
  });
  document.querySelector("#language").addEventListener("click", render);
  render();
  panel.hidden = false;
}

if (typeof module !== "undefined") module.exports = { guideResults };
else if (globalThis.igniteGuides) startGuideSearch(globalThis.igniteGuides);
