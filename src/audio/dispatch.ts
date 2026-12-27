import type { Dispatch, Pursuit } from '../../shared/police/pursuit'
import { models } from '../../shared/catalog'
import clips from '../../assets/sounds/pursuit-radio.json'
import joins from '../../assets/sounds/pursuit-joins.json'

type RadioClip = [from: number, duration: number, text: string]
const recordings: Record<string, RadioClip> = {}
for (const [id, clip] of Object.entries(clips)) recordings[id] = clip.slice() as RadioClip

// Some alignment cuts included the first consonant of the following
// sentence in the preceding take. Move exactly that fragment into its
// own take's 220 ms guard. Both ends already fade for 18 ms in the MP3.
const overlap = 0.012
const repairs = (joins as [string, string, number][]).map(([before, after, ms]) => {
  const a = recordings[before]
  const b = recordings[after]
  const span = ms / 1000
  a[1] -= span
  b[0] -= span - overlap
  b[1] += span - overlap
  return { from: a[0] + a[1], to: b[0], span }
})

// Use the original times as input every time a new mixer decodes its sprite.
export function joinRadio(buffer: AudioBuffer) {
  const pcm = buffer.getChannelData(0)
  const samples = (time: number) => Math.round(buffer.sampleRate * time)
  for (const { from, to, span } of repairs) {
    const src = samples(from),
      dst = samples(to),
      length = samples(span)
    for (let i = 0; i < length; i++) pcm[dst + i] += pcm[src + i]
  }
}

const takes = new Map<string, string[]>()
for (const key of Object.keys(recordings)) {
  const name = key.slice(0, key.lastIndexOf('.'))
  if (!takes.has(name)) takes.set(name, [])
  takes.get(name)!.push(key)
}
// Draw from a shuffled deck per crew/event, not only "different from the
// previous take". A new call cycle cannot repeat a phrase until the whole
// available deck has been heard. Static model/color/street slots are exact.
export class RadioTakeSelector {
  private decks = new Map<string, string[]>()
  private last = new Map<string, string>()
  constructor(private readonly random = Math.random) {}
  next(key: string) {
    const options = takes.get(key)
    if (!options?.length) throw Error('Missing police radio group: ' + key)
    let deck = this.decks.get(key)
    if (!deck?.length) {
      deck = [...options]
      for (let i = deck.length - 1; i > 0; i--) {
        const j = Math.floor(this.random() * (i + 1))
        ;[deck[i], deck[j]] = [deck[j], deck[i]]
      }
      if (deck.length > 1 && deck[0] === this.last.get(key)) {
        ;[deck[0], deck[1]] = [deck[1], deck[0]]
      }
      this.decks.set(key, deck)
    }
    const id = deck.shift()!
    this.last.set(key, id)
    return id
  }
}
const callsigns = { ctrl: 'Центр', north: 'Север 12', vector: 'Вектор 7', bars: 'Барс 3' }
type Voice = keyof typeof callsigns

// Convert arbitrary paint from the garage colour picker into a spoken
// description. Hue is unstable on near-neutral and very dark paint.
export function paintIndex(paint: string) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(paint.slice(i, i + 2), 16) / 255)
  const max = Math.max(r, g, b),
    min = Math.min(r, g, b),
    d = max - min,
    l = (max + min) / 2
  if (max < 0.164) return 3
  if (d < 0.095 || l > 0.945) return l > 0.864 ? 0 : l > 0.63 ? 1 : l < 0.18 ? 3 : 2
  const h = ((max === r ? (g - b) / d : max === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60 + 360) % 360
  if (h < 14 || h >= 345) return l < 0.342 ? 5 : l > 0.746 ? 15 : 4
  if (h < 51 && l < 0.32) return 16
  if (h < 57 && l > 0.65 && d < 0.493) return 17
  if (h < 36) return 6
  if (h < 48) return 7
  if (h < 67) return 8
  if (h < 97) return 10
  if (h < 156) return 9
  if (h < 188) return 11
  if (h < 247) return l > 0.67 || h < 201 ? 12 : 13
  return h < 297 ? 14 : 15
}
export const radioClip = (id: string) => recordings[id]
export interface Transmission {
  ids: string[]
  text: string
  priority: number
  expires: number
  tag: string
}
export class Dispatcher {
  private queue: Transmission[] = []
  private readonly selector: RadioTakeSelector
  private cooldown = new Map<string, number>()
  private crew: 'north' | 'vector'
  private commentary = 0
  private captionEnd = 0
  private previous = -1
  private ambient = false
  private s!: Pursuit
  constructor(private readonly random = Math.random) {
    this.selector = new RadioTakeSelector(random)
    this.crew = random() < 0.5 ? 'north' : 'vector'
  }
  private part(voice: Voice, tag: string) {
    return this.selector.next(voice + '.' + tag)
  }
  private say(voice: Voice, tag: string, priority = 3, ttl = 5, wait = 8) {
    const s = this.s,
      t = s.now
    if ((this.cooldown.get(tag) ?? -1) > t) return
    this.cooldown.set(tag, t + wait)
    const ids = [this.part(voice, tag)]
    this.add(voice, ids, tag, priority, ttl)
  }
  private add(voice: Voice, ids: string[], tag: string, priority: number, ttl: number) {
    const script = ids
      .map((id) => (id.includes('.model.') ? models[this.s.player.build.id].name + '.' : radioClip(id)[2]))
      .join(' ')
    this.queue.push({
      ids,
      text: callsigns[voice] + '  /  ' + script,
      priority,
      expires: this.s.now + ttl,
      tag,
    })
  }
  private identify(tag: string) {
    const c = this.s.player.build,
      v = this.crew
    this.add(
      v,
      [this.part(v, tag), v + '.model.' + c.id, v + '.color.' + paintIndex(c.paint)],
      'identify',
      8,
      11,
    )
    this.commentary = this.s.now + 11
    this.previous = -1
  }
  private receive(event: Dispatch) {
    const s = this.s,
      v = this.crew
    switch (event) {
      case 'speed':
      case 'crash':
      case 'damage':
      case 'dispatch':
      case 'identify':
        if (event !== 'identify' || !this.queue.some((q) => q.tag === 'dispatch')) {
          this.queue = this.queue.filter((q) => q.tag === 'collapse')
        }
        this.cooldown.clear()
        this.crew = v === 'north' ? 'vector' : 'north'
        if (event === 'dispatch') this.say('ctrl', event, 8, 7)
        else {
          this.identify(event)
          if (event !== 'identify') this.add('ctrl', [this.part('ctrl', 'begin')], 'begin', 2, 8.6)
        }
        break
      case 'level':
        if (s.level < 2) break
        this.queue = this.queue.filter((q) => !q.tag.startsWith('level'))
        this.say('ctrl', 'level' + s.level, 4, 7)
        if (s.level === 3) this.say('bars', 'join', 2, 9)
        break
      case 'search':
        this.queue = this.queue.filter((q) => q.tag === 'disabled' || q.tag === 'collapse')
        this.say(v, 'lost', 6, 5, 3)
        this.say('ctrl', 'search', 3, 7, 7)
        break
      case 'spotted':
        this.queue = this.queue.filter((q) => q.tag !== 'lost' && q.tag !== 'search')
        this.say(v, event, 6, 4.8, 2)
        this.commentary = s.now + 9
        break
      case 'evade':
      case 'bust':
        this.queue = []
        if (event === 'bust') this.say('bars', 'busted', 8, 6, 0)
        this.say('ctrl', event, 7, 10, 0)
        break
      case 'collapse':
      case 'flat':
      case 'breach':
        this.queue = this.queue.filter((q) => q.tag !== 'block' && q.tag !== 'spikes')
        this.say('bars', event, 7, 4)
        break
      case 'block':
      case 'spikes':
        this.say(this.random() < 0.5 ? 'ctrl' : 'bars', event, 7, 3.8)
        break
      case 'slow':
        this.say(this.random() < 0.5 ? 'bars' : v, event, 5, 2, 11)
        break
      case 'disabled':
        this.queue = this.queue.filter((q) => q.tag !== 'reckless')
        this.say(this.random() < 0.42 ? v : 'bars', event, 6, 5)
        if (s.observed) this.say('ctrl', 'backup', 2, 7, 24)
        break
      case 'mess':
      case 'contact':
        this.say(v, event, 4, 4, 13)
        break
      case 'reckless':
        this.say(v, event, 4, 4, 11)
        break
    }
  }
  update(s: Pursuit) {
    this.s = s
    for (const event of s.signals.splice(0)) this.receive(event)
    if (!s.active) {
      if (!s.observed) this.ambient = false
      if (s.observed && !this.ambient && s.now > 15) {
        this.ambient = true
        if (Math.abs(s.player.speed) * 3.6 < s.limit)
          this.say(this.random() < 0.5 ? 'north' : 'vector', 'patrol', 1, 3.5, 75)
      }
    } else if (s.observed && s.now >= this.commentary) {
      this.commentary = s.now + 9 + this.random() * 8
      if (s.street !== this.previous && recordings['north.street.' + s.street]) {
        this.previous = s.street
        this.add('north', ['north.street.' + s.street], 'street', 2, 3)
      } else if (s.nearestDistance < 8) this.say(this.crew, 'pin', 2, 3.5, 20)
      else if (Math.abs(s.player.speed) > 33) this.say(this.crew, 'rush', 2)
      else if (s.level > 2 && s.unitCount < 2) this.say('bars', 'stuck', 2, 4, 23)
      else this.say(s.level >= 3 && this.random() < 0.35 ? 'bars' : this.crew, 'ongoing', 2, 4, 19)
    }
    this.queue = this.queue.filter(
      (q) =>
        q.expires > s.now &&
        (q.tag !== 'slow' || s.arrest > 0) &&
        (q.tag !== 'street' || q.ids[0] === 'north.street.' + s.street) &&
        ((q.tag !== 'block' && q.tag !== 'spikes') || !!s.warning),
    )
    this.queue.sort((a, b) => b.priority - a.priority)
  }
  // When the whole sound system is off, subtitle timing follows the
  // simulation clock. No AudioContext or remote audio request is needed.
  captions(s: Pursuit) {
    this.update(s)
    if (s.now < this.captionEnd) return
    const line = this.next()
    s.transmission = line?.text ?? ''
    if (line) this.captionEnd = s.now + line.ids.reduce((time, id) => time + radioClip(id)[1] + 0.044, 0.35)
  }
  next() {
    return this.queue.shift()
  }
}
