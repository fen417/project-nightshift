// Multiplayer-only: the race owner draws one hidden order for the room.
// Selection never uses career prices, tuning, player identity or live race pace.
import { models } from './catalog'
import { random } from './roads'

const fleet = models.map((m, id) => ({ id, hp: m.hp, perTonne: (1000 * m.hp) / m.kg, max: m.max }))
const flagship = fleet.reduce((best, m) => (m.max > best.max ? m : best))
// First select by actual horsepower, not purchase price: Sora, Pico, Kestrel, Oria.
// The stock straight-line bench also verifies the speed leader in this catalog.
const middle = (hp: number) => hp >= 200 && hp <= 400
export function botChoices(humanModels: readonly number[]) {
  const field = humanModels.map((i) => fleet[i]).filter(Boolean)
  if (!field.length) return []
  const power = Math.max(...field.map((m) => m.perTonne)),
    speed = Math.max(...field.map((m) => m.max))
  if (field.some((m) => m.id === flagship.id)) return fleet.filter((m) => m.hp >= 200).map((m) => m.id)
  const compact = field.every((m) => m.hp < 200)
  const pool = fleet.filter(
    (m) =>
      m.id !== flagship.id &&
      (compact
        ? m.hp < 200 && m.perTonne <= power * 1.17 && m.max <= speed + 30
        : middle(m.hp) && m.perTonne <= power * 1.18 && m.max <= speed + 40),
  )
  // Future bespoke starter without another comparable class still gets a legal
  // stock mirror, never an unlocked hypercar or an empty deck.
  return (pool.length ? pool : field).map((m) => m.id)
}
export class BotGarage {
  private readonly order: number[]
  constructor(seed = Math.floor(Math.random() * 0x100000000)) {
    this.order = fleet.map((m) => m.id)
    const rnd = random(Math.imul(seed, 0x9e3779b1))
    for (let i = this.order.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1))
      ;[this.order[i], this.order[j]] = [this.order[j], this.order[i]]
    }
  }
  picks(humanModels: readonly number[], count: number) {
    if (!count) return []
    const allowed = botChoices(humanModels)
    const deck = this.order.filter((id) => allowed.includes(id))
    return deck.length ? Array.from({ length: count }, (_, i) => deck[i % deck.length]) : []
  }
}
