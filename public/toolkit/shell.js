"use strict";
// Website copy of the Chrome extension's shell: always the full-page layout, so there is no popup mode or "view" parameter.
function localURL(page) {
  return new URL(page, location.href);
}
const selector = document.getElementById("switch");
if (selector) {
  selector.addEventListener("change", () => location.assign(localURL(selector.value)));
  const supported = new Set(Array.from(selector.options, option => option.value));
  // Keep links between calculators in the toolkit and preserve the source calculator's values.
  const widget = document.getElementById("tool-widget");
  function localizeToolLinks() {
    for (const link of widget.querySelectorAll("a[href^='https://packlegacy.com/tools/']")) {
      const source = new URL(link.href);
      const page = source.pathname.split("/").filter(Boolean).pop() + ".html";
      if (!supported.has(page)) continue;
      link.href = localURL(page + source.search).href;
      link.removeAttribute("target");
    }
  }
  if (widget) {
    localizeToolLinks();
    new MutationObserver(localizeToolLinks).observe(widget, {childList:true, subtree:true, attributes:true, attributeFilter:["href"]});
  }
}
