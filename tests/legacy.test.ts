import { describe, expect, it } from "vitest"
import { legacyCSS } from "../src/legacyStyles"
import "../src/polyfills"

describe("old Android WebView support", () => {
  it("unwraps the UI SDK layer and swaps :has(svg) for a marker attribute", () => {
    const css = '@layer ui-sdk{[data-slot=select-trigger]:not(:has(>svg)):after{content:""}[data-slot=password-input-toggle]:not(:has(svg)):before{content:""}a{color:red}}'
    expect(legacyCSS(css)).toBe(
      '[data-slot=select-trigger]:not([data-has-svg]):after{content:""}[data-slot=password-input-toggle]:not([data-has-svg]):before{content:""}a{color:red}',
    )
  })

  it("keeps the native implementations of the polyfilled APIs", () => {
    expect(Object.hasOwn({ a: 1 }, "a")).toBe(true)
    expect([1, 2, 3].at(-1)).toBe(3)
    expect("a.b.c".replaceAll(".", "$")).toBe("a$b$c")
  })
})
