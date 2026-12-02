import uiSdkCSS from "@ui-sdk/core/web.css?inline"

// Only for an outdated Android System WebView (loaded from main.tsx when needed):
//
// 1. UI SDK ships all its styles inside `@layer ui-sdk { … }`. Before Chrome 99 the whole block
//    is dropped, so buttons, fields and switches lose their styles. The same rules go in
//    unlayered and first in <head>, so the app's own styles still come later.
// 2. Built-in icons (select chevron, password eye, remove file, check indicators) use
//    `:not(:has(svg))`. Before Chrome 105 `:has()` invalidates the whole rule. Here it becomes
//    `:not([data-has-svg])`, and a small observer marks the parts that contain an <svg>.

export function legacyCSS(css: string): string {
  return css
    .replace(/^\s*@layer\s+ui-sdk\s*\{/, "")
    .replace(/\}\s*$/, "")
    .replace(/:not\(:has\(\s*>?\s*svg\s*\)\)/g, ":not([data-has-svg])")
}

function markIcons(root: ParentNode) {
  for (const el of root.querySelectorAll<HTMLElement>("[data-slot]")) {
    const has = el.querySelector("svg") != null
    if (has !== el.hasAttribute("data-has-svg")) el.toggleAttribute("data-has-svg", has)
  }
}

export function applyLegacyStyles() {
  if (document.querySelector("style[data-legacy-ui-sdk]")) return
  const style = document.createElement("style")
  style.setAttribute("data-legacy-ui-sdk", "")
  style.textContent = legacyCSS(uiSdkCSS)
  document.head.prepend(style)

  let queued = false
  const update = () => {
    queued = false
    markIcons(document.body)
  }
  update()
  new MutationObserver(() => {
    if (queued) return
    queued = true
    requestAnimationFrame(update)
  }).observe(document.body, { childList: true, subtree: true })
}
