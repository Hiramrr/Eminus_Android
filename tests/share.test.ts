import { createElement } from "react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react"
import { NavContext, type Navigation, type Route } from "../src/app/nav"
import { share, ShareStore, SHARE_MAX_BYTES } from "../src/core/share"
import { campus } from "../src/core/store"
import { DeliveryScreen } from "../src/screens/activities/DeliveryScreen"
import { ShareScreen } from "../src/screens/activities/ShareScreen"

const file = (name: string, size = 10, type = "application/pdf") => new File([new Uint8Array(size)], name, { type })

// jsdom gaps listed in the ui-sdk testing guide.
HTMLElement.prototype.showPopover = function () {}
HTMLElement.prototype.hidePopover = function () {}
Element.prototype.getAnimations = () => []
Element.prototype.scrollIntoView = function () {}
Element.prototype.checkVisibility = () => true
Element.prototype.getClientRects = () => [] as unknown as DOMRectList
document.elementFromPoint = () => null
document.elementsFromPoint = () => []
globalThis.matchMedia ??= (() => ({ matches: false, addEventListener() {}, removeEventListener() {} })) as unknown as typeof matchMedia
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
}

describe("share store", () => {
  it("keeps one batch, flags files over 25 MB and loads only the valid ones", async () => {
    const store = new ShareStore()
    store.receiveFiles([file("tarea.pdf"), { name: "video.mp4", type: "video/mp4", size: SHARE_MAX_BYTES + 1 } as File])
    const batch = store.batch()!
    expect(batch.files.map((f) => [f.name, f.oversized])).toEqual([
      ["tarea.pdf", false],
      ["video.mp4", true],
    ])
    const loaded = await store.load(batch.id)
    expect(loaded.files.map((f) => f.name)).toEqual(["tarea.pdf"])
    expect(loaded.failed).toEqual([])

    store.receiveFiles([file("otra.docx")])
    expect(store.batch(batch.id)).toBeUndefined()
    expect(store.batch()!.files.map((f) => f.name)).toEqual(["otra.docx"])
  })

  it("cleans names and drops the batch when its last file is removed or it finishes", () => {
    const store = new ShareStore()
    store.receiveFiles([file('a"b\nc.pdf')])
    const batch = store.batch()!
    expect(batch.files[0].name).toBe("a_b_c.pdf")
    store.removeFile(batch.files[0].id)
    expect(store.batch()).toBeUndefined()

    store.receiveFiles([file("x.pdf")])
    const next = store.batch()!
    store.finish("otro")
    expect(store.batch()).toBe(next)
    store.finish(next.id)
    expect(store.batch()).toBeUndefined()
  })
})

function show(component: typeof DeliveryScreen, params: Record<string, string>, stack: Route[], calls: { pushed: Route[]; pops: number }) {
  const nav: Navigation = {
    tab: "activities",
    stack,
    push: (r) => calls.pushed.push(r),
    pop: () => void calls.pops++,
    replace: () => {},
    selectTab: () => {},
  }
  return render(createElement(NavContext.Provider, { value: nav }, createElement(component, { params })))
}

describe("share screens in demo mode", () => {
  afterEach(() => {
    cleanup()
    share.discard()
  })

  it("lists open activities and opens the delivery with the shared batch", async () => {
    campus.startDemo()
    share.receiveFiles([file("practica3.pdf")])
    const batch = share.batch()!
    const calls = { pushed: [] as Route[], pops: 0 }
    show(ShareScreen, { batch: batch.id }, [{ screen: "activities" }, { screen: "share" }], calls)

    expect(screen.getByText("practica3.pdf")).toBeTruthy()
    expect(screen.getByText("Pendientes por entregar")).toBeTruthy()
    // Closed activities stay out unless searching.
    expect(screen.queryByText("Consultas SQL avanzadas")).toBeNull()

    fireEvent.click(screen.getByRole("button", { name: /Práctica 3: subredes VLSM/ }))
    expect(calls.pushed).toEqual([{ screen: "delivery", params: { id: "101-1", share: batch.id } }])

    fireEvent.input(screen.getByRole("searchbox", { name: "Buscar curso o actividad" }), { target: { value: "consultas sql" } })
    const closed = await screen.findByText("Cerradas o por abrir")
    expect(within(closed.closest("section")!).getByText("Consultas SQL avanzadas")).toBeTruthy()
    expect(screen.queryByRole("button", { name: /Consultas SQL avanzadas/ })).toBeNull()

    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }))
    expect(share.batch()).toBeUndefined()
    expect(calls.pops).toBe(1)
  })

  it("puts shared files in the delivery and sends nothing until a button is pressed", async () => {
    campus.startDemo()
    vi.spyOn(campus, "notify").mockImplementation(() => {})
    share.receiveFiles([file("practica3.pdf")])
    const batch = share.batch()!
    const calls = { pushed: [] as Route[], pops: 0 }
    show(
      DeliveryScreen,
      { id: "101-1", share: batch.id },
      [{ screen: "activities" }, { screen: "share" }, { screen: "delivery" }],
      calls,
    )

    expect(await screen.findByText("practica3.pdf")).toBeTruthy()
    expect(await screen.findByText("Sin guardar")).toBeTruthy()
    expect(share.batch(batch.id)).toBeDefined()

    fireEvent.click(screen.getByRole("button", { name: "Guardar borrador" }))
    expect(await screen.findByText("Archivo guardado como borrador en Eminus.", undefined, { timeout: 3000 })).toBeTruthy()
    expect(share.batch()).toBeUndefined()
    fireEvent.click(screen.getByRole("button", { name: "Listo" }))
    expect(calls.pops).toBe(2)
  })
})
