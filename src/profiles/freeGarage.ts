// The multiplayer workshop is independent of credits, reputation, career
// purchases and police locks. One small, sanitized book per local profile slot.
import { models, stock, type Build } from '../../shared/catalog'
import { readDesignBook, type DesignBook, type Design } from '../../shared/garageStudio'
import { fresh, readCar, type Profile } from './codec'
import type { Slot } from './vault'

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>
type Book = { selected?: number; builds: Record<number, Build>; designs: DesignBook }
const empty = (): Book => ({ builds: {}, designs: {} })
export const freeGarageKey = (slot: Slot) => 'nightshift.free-garage-v1' + (slot ? '.' + (slot + 1) : '')
const local = () => {
  try { return typeof window === 'undefined' ? undefined : window.localStorage } catch { return undefined }
}
const validModel = (id: unknown): id is number =>
  typeof id === 'number' && Number.isInteger(id) && !!models[id]
const obj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
function decode(raw: string | null): Book {
  const book = empty()
  if (!raw || raw.length > 200_000) return book
  try {
    const data: unknown = JSON.parse(raw)
    if (!obj(data)) return book
    if (validModel(data.selected)) book.selected = data.selected
    if (obj(data.builds)) for (const id of models.keys()) {
      const car = readCar(data.builds[id])
      if (car?.id !== id) continue
      car.wear = [0, 0, 0, 0]
      book.builds[id] = car
    }
    // Design snapshots are cosmetic only and legal for all free cars,
    // even if the matching reward isn't unlocked in career.
    book.designs = readDesignBook(data.designs, models.map((_, id) => stock(id))) ?? {}
  } catch { /* Invalid external text never reaches the game model. */ }
  return book
}
function activeSlot(storage?: StorageLike): Slot {
  try {
    const v = storage?.getItem('nightshift.active')
    return v === '1' ? 1 : v === '2' ? 2 : 0
  } catch { return 0 }
}

export class FreeGarage {
  constructor(readonly slot: Slot, private storage: StorageLike | undefined = local()) {}
  private book() {
    try { return decode(this.storage?.getItem(freeGarageKey(this.slot)) ?? null) }
    catch { return empty() }
  }
  private store(book: Book) {
    try {
      if (!this.storage) return false
      this.storage.setItem(freeGarageKey(this.slot), JSON.stringify(book))
      return true
    } catch { return false }
  }
  build(model: number): Build | undefined {
    return validModel(model) ? this.book().builds[model] : undefined
  }
  /** Only saved, canonical builds (not a profile, designs or selection). */
  savedBuilds(): Build[] {
    return Object.values(this.book().builds)
  }
  /** A synthetic local-only profile for the existing visual garage. */
  profile(name: string, initial: number): Profile {
    const b = this.book()
    return {
      ...fresh(),
      name,
      credits: 0,
      rep: 0,
      car: b.selected ?? (validModel(initial) ? initial : 0),
      cars: models.map((_, id) => b.builds[id] ?? stock(id)),
      designs: b.designs,
    }
  }
  select(model: number) {
    if (!validModel(model)) return false
    const b = this.book()
    b.selected = model
    return this.store(b)
  }
  save(build: Build) {
    const c = readCar(build)
    if (!c || c.id !== build.id) return false
    c.wear = [0, 0, 0, 0]
    const b = this.book()
    b.selected = c.id
    b.builds[c.id] = c
    return this.store(b)
  }
  saveDesign(model: number, slot: number, design: Design) {
    if (!validModel(model) || !Number.isInteger(slot) || slot < 0 || slot > 2) return false
    const b = this.book()
    const rows = b.designs[model] ?? [null, null, null]
    rows[slot] = design
    b.designs = readDesignBook({ ...b.designs, [model]: rows }, models.map((_, id) => stock(id))) ?? {}
    return this.store(b)
  }
}
/** A saved, validated clone for a multiplayer seat selection; undefined means stock. */
export function freeBuild(model: number, storage: StorageLike | undefined = local()): Build | undefined {
  return new FreeGarage(activeSlot(storage), storage).build(model)
}

/** One bounded workshop directory for the authority; no profile metadata. */
export function freeBuilds(storage: StorageLike | undefined = local()): Build[] {
  return new FreeGarage(activeSlot(storage), storage).savedBuilds()
}
