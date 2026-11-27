// HTML from the API becomes plain blocks of text and links. DOMParser builds an inert
// document: scripts don't run, and nothing from the markup is ever inserted into the page.

export interface Inline {
  text: string
  href?: string
  bold?: boolean
  italic?: boolean
}

export interface Block {
  kind: "paragraph" | "heading" | "item" | "quote" | "code"
  inlines: Inline[]
  ordered?: number
}

const blockTags = new Set(["P", "DIV", "SECTION", "ARTICLE", "LI", "H1", "H2", "H3", "H4", "H5", "H6", "BLOCKQUOTE", "PRE", "TR", "TABLE", "UL", "OL", "FIGURE"])
const skipTags = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "TEMPLATE", "HEAD", "SVG", "OBJECT", "EMBED"])

export function safeLink(raw: string | null | undefined): string | undefined {
  if (!raw) return undefined
  try {
    const url = new URL(raw.trim(), "https://eminus.uv.mx/")
    return ["https:", "http:", "mailto:", "tel:"].includes(url.protocol) ? url.href : undefined
  } catch {
    return undefined
  }
}

export function parseHTML(html: string): Block[] {
  if (!html.trim()) return []
  const doc = new DOMParser().parseFromString(html, "text/html")
  const blocks: Block[] = []
  let current: Block | undefined

  const flush = () => {
    if (current) {
      current.inlines = mergeInlines(current.inlines)
      if (current.inlines.some((i) => i.text.trim())) blocks.push(current)
    }
    current = undefined
  }
  const open = (kind: Block["kind"], ordered?: number) => {
    flush()
    current = { kind, inlines: [], ordered }
  }
  const push = (inline: Inline) => {
    current ??= { kind: "paragraph", inlines: [] }
    current.inlines.push(inline)
  }

  const walk = (node: Node, style: Omit<Inline, "text">, kind: Block["kind"]) => {
    if (node.nodeType === Node.TEXT_NODE) {
      const text = (node.textContent ?? "").replace(/\s+/g, kind === "code" ? " " : " ")
      if (text) push({ text, ...style })
      return
    }
    if (!(node instanceof Element)) return
    const tag = node.tagName
    if (skipTags.has(tag)) return
    if (tag === "BR") return push({ text: "\n", ...style })
    if (tag === "IFRAME" || tag === "VIDEO" || tag === "AUDIO") {
      const href = safeLink(node.getAttribute("src"))
      if (href) {
        open("paragraph")
        push({ text: "Abrir contenido externo", href })
        flush()
      }
      return
    }
    if (tag === "IMG") {
      const href = safeLink(node.getAttribute("src"))
      const alt = node.getAttribute("alt")?.trim()
      if (href && !href.startsWith("data:")) push({ text: alt ? `Imagen: ${alt}` : "Ver imagen", href })
      return
    }

    let nextKind = kind
    const next = { ...style }
    if (tag === "A") next.href = safeLink(node.getAttribute("href")) ?? style.href
    if (tag === "B" || tag === "STRONG") next.bold = true
    if (tag === "I" || tag === "EM") next.italic = true

    if (blockTags.has(tag)) {
      if (/^H\d$/.test(tag)) nextKind = "heading"
      else if (tag === "LI") nextKind = "item"
      else if (tag === "BLOCKQUOTE") nextKind = "quote"
      else if (tag === "PRE") nextKind = "code"
      const ordered = tag === "LI" && node.parentElement?.tagName === "OL" ? [...node.parentElement.children].indexOf(node) + 1 : undefined
      if (tag !== "UL" && tag !== "OL" && tag !== "TABLE") open(nextKind, ordered)
      node.childNodes.forEach((child) => walk(child, next, nextKind))
      flush()
      return
    }
    if (tag === "TD" || tag === "TH") push({ text: " ", ...style })
    node.childNodes.forEach((child) => walk(child, next, nextKind))
  }

  doc.body.childNodes.forEach((child) => walk(child, {}, "paragraph"))
  flush()
  return blocks
}

function mergeInlines(list: Inline[]): Inline[] {
  const out: Inline[] = []
  for (const item of list) {
    const last = out[out.length - 1]
    if (last && last.href === item.href && last.bold === item.bold && last.italic === item.italic) last.text += item.text
    else out.push({ ...item })
  }
  if (out[0]) out[0].text = out[0].text.replace(/^[ \t]+/, "")
  const end = out[out.length - 1]
  if (end) end.text = end.text.replace(/\s+$/, "")
  return out.map((i) => ({ ...i, text: i.text.replace(/ ?\n ?/g, "\n").replace(/ {2,}/g, " ") }))
}

export function plainText(html: string): string {
  return parseHTML(html)
    .map((b) => b.inlines.map((i) => i.text).join(""))
    .join("\n")
    .trim()
}

export function links(html: string): { text: string; href: string }[] {
  const seen = new Set<string>()
  return parseHTML(html)
    .flatMap((b) => b.inlines)
    .filter((i): i is Inline & { href: string } => !!i.href && !seen.has(i.href) && !!seen.add(i.href))
    .map((i) => ({ text: i.text.trim() || i.href, href: i.href }))
}
