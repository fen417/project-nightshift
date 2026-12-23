import { freshGuest } from './start'
import { parseSave, type Profile } from './codec'

export const slots = [0, 1, 2] as const
export type Slot = (typeof slots)[number]
export const saveKey = (slot: Slot) => 'nightshift.career-v1' + (slot ? '.' + (slot + 1) : '')
type StorageLike = Pick<Storage, 'getItem' | 'setItem'>
const activeKey = 'nightshift.active'
const activeSlot = (v: string | null): Slot => (v === '1' ? 1 : v === '2' ? 2 : 0)
export type SaveProblem = 'conflict' | 'storage' | 'unreadable'
export interface Entry {
  primary: Profile | null
  backup: Profile | null
  damaged: boolean
  active: boolean
  slot: Slot
  updated: number
}

export class Vault {
  slot: Slot = 0
  profile = freshGuest()
  problem?: SaveProblem
  recovered = false
  private loaded: string | null = null
  private last = ''
  constructor(private storage?: StorageLike) {
    try {
      this.slot = activeSlot(storage?.getItem(activeKey) ?? null)
    } catch {
      this.problem = 'storage'
    }
    this.load(this.slot)
  }
  private get(k: string) {
    if (!this.storage) {
      this.problem = 'storage'
      return null
    }
    try {
      return this.storage.getItem(k)
    } catch {
      this.problem = 'storage'
      return null
    }
  }
  private put(k: string, v: string) {
    try {
      if (this.storage) {
        this.storage.setItem(k, v)
        return true
      }
    } catch {
      /* Quota or disabled storage. Keep the running game exportable. */
    }
    this.problem = 'storage'
    return false
  }
  entry(slot: Slot): Entry {
    const key = saveKey(slot)
    const raw = this.get(key)
    const primary = parseSave(raw)
    const backup = parseSave(this.get(key + '.backup'))
    return {
      primary,
      backup,
      damaged: raw !== null && !primary,
      active: this.slot === slot,
      slot,
      updated: Number(this.get(key + '.updated')) || 0,
    }
  }
  load(slot: Slot) {
    this.problem = undefined
    this.recovered = false
    this.slot = slot
    this.loaded = this.get(saveKey(slot))
    const primary = parseSave(this.loaded)
    const old = primary ? null : parseSave(this.get(saveKey(slot) + '.backup'))
    this.recovered = !!old
    if (!primary && !old && this.loaded !== null) this.problem = 'unreadable'
    this.profile = primary ?? old ?? freshGuest()
    this.last = JSON.stringify(this.profile)
    return this.profile
  }
  get dirty() {
    return this.last !== JSON.stringify(this.profile)
  }
  get outdated() {
    return this.loaded !== this.get(saveKey(this.slot))
  }
  flush(force = false) {
    const key = saveKey(this.slot)
    const next = JSON.stringify(this.profile)
    if (!force && next === this.last) return !this.problem
    if (this.problem === 'unreadable') return false
    if (this.outdated) {
      this.problem = 'conflict'
      return false
    }
    if (this.loaded && parseSave(this.loaded) && !this.put(key + '.backup', this.loaded)) return false
    if (!this.put(key, next)) return false
    this.loaded = this.last = next
    this.recovered = false
    this.problem = undefined
    this.put(key + '.updated', String(Date.now()))
    return true
  }
  // Commands that replace existing data are only invoked after the explicit UI review.
  select(slot: Slot) {
    const entry = this.entry(slot)
    if (entry.damaged && !entry.backup) return false
    if (!entry.primary && !entry.backup && slot !== this.slot) return false
    if (!this.put(activeKey, String(slot))) return false
    this.load(slot)
    return true
  }
  replace(slot: Slot, next: Profile, expected: string | null) {
    const key = saveKey(slot)
    if (slot !== this.slot && !this.problem && this.dirty && !this.flush(true)) return false
    const old = this.get(key)
    if (old !== expected) {
      this.problem = 'conflict'
      return false
    }
    if (old) {
      if (parseSave(old)) {
        if (!this.put(key + '.backup', old)) return false
      } else if (!this.put(key + '.damaged', old)) return false
    }
    if (!this.put(key, JSON.stringify(next))) return false
    this.put(key + '.updated', String(Date.now()))
    return this.select(slot)
  }
  revision(slot: Slot) {
    return this.get(saveKey(slot))
  }
}
export function openVault() {
  try {
    return new Vault(window.localStorage)
  } catch {
    return new Vault()
  }
}
