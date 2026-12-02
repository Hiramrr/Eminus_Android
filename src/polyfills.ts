// Many Android phones keep an old "Android System WebView" (Chrome 80–92). Without these the
// bundle throws on the first call (e.g. `Object.hasOwn`, Chrome 93) and the app stays blank.
// This module is imported first in main.tsx so it runs before React and UI SDK.

if (typeof Object.hasOwn !== "function") {
  Object.defineProperty(Object, "hasOwn", {
    configurable: true,
    writable: true,
    value: (target: object, key: PropertyKey) => Object.prototype.hasOwnProperty.call(Object(target), key),
  })
}

function at(this: ArrayLike<unknown>, index: number) {
  const length = this.length >>> 0
  let i = Math.trunc(Number(index)) || 0
  if (i < 0) i += length
  return i < 0 || i >= length ? undefined : this[i]
}

const indexed: { prototype: object }[] = [
  Array,
  String,
  Int8Array,
  Uint8Array,
  Uint8ClampedArray,
  Int16Array,
  Uint16Array,
  Int32Array,
  Uint32Array,
  Float32Array,
  Float64Array,
]
for (const type of indexed) {
  if (!("at" in type.prototype)) {
    Object.defineProperty(type.prototype, "at", { configurable: true, writable: true, value: at })
  }
}

if (typeof String.prototype.replaceAll !== "function") {
  Object.defineProperty(String.prototype, "replaceAll", {
    configurable: true,
    writable: true,
    value: function (this: string, search: string | RegExp, replacement: string | ((substring: string, ...args: unknown[]) => string)) {
      if (search instanceof RegExp) {
        if (!search.global) throw new TypeError("replaceAll requiere una expresión regular global")
        return this.replace(search, replacement as string)
      }
      const pattern = new RegExp(String(search).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "g")
      return this.replace(pattern, replacement as string)
    },
  })
}

export {}
