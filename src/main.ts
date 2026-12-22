import './style.css'
import './ui/garage.css'
import { network, lobby, podium, local, invite } from './ui/network'
import type { Link } from './client'
import type { Game } from './game'
import type { Session } from '../shared/session'
import { models } from '../shared/catalog'
import { events, type Event } from '../shared/race'
import { Career } from './career'
import { openVault, saveKey } from './profiles/vault'
import { ProfileScreen, warning } from './ui/profiles'
import { keyText } from './input'
import { menuPad } from './ui/gamepad'
import { board, mapFor } from './ui/career'
import { StreetUI } from './ui/street'
import { Roam } from './world/roam'
import { starts, type Place } from './world/venues'
import type { Pose } from '../shared/roads'
import { Garage } from './ui/garage'
import { options } from './ui/options'
import { defaults, type Key, settings, write } from './settings'
import { icon } from './ui/icons'
import { finishScreen } from './ui/results'
import { radio, transmissions } from './ui/radio'
const ui = document.querySelector<HTMLElement>('#ui')!,
  canvas = document.querySelector<HTMLCanvasElement>('#game')!,
  back = document.querySelector<HTMLElement>('#back')!
const alert = document.querySelector<HTMLElement>('#alert')!
let link: Link | undefined
let direct = !!invite() || !local
let attempt = 0
let game: Game | undefined,
  muted = false,
  alarm = 0,
  page = '',
  lastEvent: Event | undefined
function toast(s: string) {
  alert.textContent = s
  clearTimeout(alarm)
  alarm = window.setTimeout(() => (alert.textContent = ''), 2050)
}
const vault = openVault()
const career = new Career(vault.profile)
const street = new StreetUI(
  screen,
  toast,
  (id) => {
    page = id
  },
  action,
)
const profiles = new ProfileScreen(
  vault,
  screen,
  () => {
    career.p = vault.profile
    selected = career.p.selected
    home()
  },
  toast,
)
let garage: Garage,
  binding: Key | undefined,
  selected = career.p.selected
function save() {
  if (!vault.flush()) toast(warning(vault))
  return !vault.problem
}
function campaign(i: number) {
  page = 'career'
  selected = i
  if (career.open(i)) career.p.selected = i
  game?.stop()
  back.hidden = false
  canvas.hidden = true
  screen(board(career, i))
  mapFor(i)
}
function config() {
  page = 'config'
  screen(options())
}
function highlightInterior() {
  for (const b of ui.querySelectorAll<HTMLButtonElement>(
    '[data-act="angle.cabin"],[data-act="angle.seats"]',
  )) {
    b.setAttribute('aria-pressed', String(b.dataset.act === 'angle.' + game!.view.inspection?.key))
  }
}
function showGarage(reset = false) {
  const old = ui.querySelector('.shop-body')?.scrollTop || 0
  ui.innerHTML = garage.panel(!!street.exit)
  const body = ui.querySelector('.shop-body')
  if (body && !reset) body.scrollTop = old
  game!.view.inspect(garage.inspect)
  game!.view.night = garage.night
  game!.preview(garage.preview)
  highlightInterior()
}
window.addEventListener('pagehide', save)
window.addEventListener('storage', (e) => {
  if (e.key !== saveKey(vault.slot) || !vault.outdated) return
  if (page === 'home' && !vault.dirty) {
    career.p = vault.load(vault.slot)
    selected = career.p.selected
    home()
    toast('Профиль обновлён в другой вкладке')
  } else {
    vault.problem = 'conflict'
    toast(warning(vault))
  }
})
ui.oninput = (e) => {
  const input = e.target as HTMLInputElement,
    k = input.dataset.opt as keyof typeof settings
  if (input.dataset.color) {
    garage.comparing = false
    garage.draft[input.dataset.color as 'paint' | 'accent'] = input.value
    const draft = garage.draft
    requestAnimationFrame(() => {
      if (page === 'garage' && garage.draft === draft) game!.preview(draft)
    })
    return
  }
  if (!k) return
  const val = input.type === 'checkbox' ? input.checked : k === 'mode' ? input.value : Number(input.value)
  Object.assign(settings, { [k]: val })
  if (input.nextElementSibling) input.nextElementSibling.textContent = input.value
  write('settings', settings)
}
ui.onchange = (e) => {
  if ((e.target as HTMLElement).dataset.color) showGarage()
}
const status = () =>
  `<div class="bar"><span class="wide">${icon('car')} ${models[career.build.id].name.toUpperCase()}</span><span><b class="tag">CR</b> ${career.p.credits.toLocaleString('ru-RU')}</span><span><b class="tag rp">RP</b> ${career.p.rep}</span></div>`
const btn = (act: string, text: string, primary = false) =>
  `<button class="${primary ? 'primary' : 'ghost'}" data-act="${act}">${text}</button>`
function screen(content: string, overlay = false) {
  ui.innerHTML = `<div class="screen">${overlay ? '' : `<header><button class="icon" data-act="home">${icon('back')} Главное меню</button>${status()}</header>`}${content}</div>`
}
function home() {
  attempt++
  link?.leave()
  link = undefined
  street.exit = undefined
  if (['drive', 'pause', 'result', 'career', 'map', 'stop'].includes(page)) save()
  if (page === 'profiles') profiles.close()
  game?.stop()
  page = 'home'
  binding = undefined
  toast('')
  canvas.hidden = true
  back.hidden = false
  const menu = [
    ['career', 'flag', 'Карьера'],
    ['free', 'map', 'Свободная езда'],
    ['garage', 'car', 'Гараж'],
    ['net', 'net', 'Сетевая игра'],
    ['config', 'cfg', 'Настройки'],
  ] as const
  ui.innerHTML = `<header><div class="bar"><span class="cityname"><i class="streak"></i> ЛИОРА</span><button class="profile-trigger ${warning(vault) ? 'bad' : ''}" data-act="profiles" title="Профили и сохранения">${icon('pilot')}<b>${career.p.name}</b></button></div>${status()}</header>
 <div class="hero"><h1 aria-label="NIGHTSHIFT">NIGHT<span>SHIFT</span></h1>
 <nav class="menu">${menu.map(([k, i, n], j) => `<button class="${j === 0 ? 'sel' : ''}" data-act="${k}">${icon(i)} ${n} ${icon('go')}</button>`).join('')}</nav></div>
 <footer><div class="keys"><kbd>↑</kbd><kbd>↓</kbd><span>Выбор</span><kbd>Enter</kbd><span>Открыть</span></div>
 <div class="tools"><button data-act="sound" title="Звук" aria-label="Звук">${icon(muted ? 'mute' : 'sound')}</button><button data-act="full" title="Во весь экран" aria-label="Во весь экран">${icon('full')}</button></div></footer>`
  if (warning(vault)) toast(warning(vault))
  ui.querySelectorAll<HTMLButtonElement>('.menu button').forEach((b) => {
    b.onpointerenter = () => select(b as HTMLButtonElement)
  })
}
function select(el: HTMLButtonElement) {
  ui.querySelector('.sel')?.classList.remove('sel')
  el.classList.add('sel')
}
let standings = ''
function finish(s: Session) {
  page = 'result'
  const r = s.run!
  const prize = career.complete(r)
  save()
  selected = career.p.selected
  standings = finishScreen(s, career, prize, game?.replayable)
  screen(standings, true)
}
function channel(index?: number) {
  page = 'radio'
  game?.stop()
  canvas.hidden = true
  back.hidden = false
  screen(radio(career, index))
  const active = ui.querySelector<HTMLElement>('.broadcast nav .chosen')
  if (active) active.parentElement!.scrollTop = active.offsetTop - active.parentElement!.offsetTop
  save()
}
function pause() {
  if (page !== 'drive') return
  if (game?.link) {
    home()
    return
  }
  game!.suspend()
  page = 'pause'
  screen(
    `<div class="panel center"><h3>${lastEvent?.title ?? 'Свободная езда'}</h3><h2>Пауза</h2>
 <div class="actions">${btn('resume', 'Продолжить', true)}${!lastEvent ? btn('map', 'Карта города') : ''}${btn('retry', 'Сначала')}${btn('home', 'В меню')}</div>
 <p>${keyText('gas')} / ${keyText('brake')} — газ и тормоз, ${keyText('left')} / ${keyText('right')} — руль, ${keyText('hand')} — ручник, ${keyText('camera')} — камера, ${keyText('look')} — оглянуться, ${keyText('reset')} — на трассу</p></div>`,
    true,
  )
}
async function play(event?: Event, garage = false, spawn?: Pose, dest?: Place) {
  if (page === 'loading') return
  if (game?.roam) save()
  lastEvent = event
  page = 'loading'
  ui.innerHTML = '<div class="loading">ЗАГРУЗКА　//　ЛИОРА</div>'
  try {
    if (!game) {
      const { Game } = await import('./game')
      game = new Game(ui, canvas, finish, pause, toast, action)
    }
    if (import.meta.env.DEV && location.search === '?qa') Object.assign(window, { nightTest: game })
    game.muted = muted
    const roam = !event && !garage ? new Roam(career, toast, save) : undefined
    if (dest) roam?.set(dest)
    await game.start(career.build, event, garage, garage ? undefined : career.p, roam, spawn)
    back.hidden = true
    page = garage ? 'garage' : 'drive'
    if (garage) showGarage()
  } catch (error) {
    console.error(error)
    home()
    toast('Не удалось запустить 3D. Проверьте поддержку WebGL 2 и перезагрузите страницу.')
  }
}
async function connect(create: boolean) {
  const value = (id: string) => (document.getElementById(id) as HTMLInputElement).value.trim()
  const address = direct ? '' : value('endpoint'),
    code = value('code'),
    model = Number(value('model')),
    event = Number(value('venue'))
  if (!create && !code) {
    toast('Введите код комнаты')
    return
  }
  if (!direct && !address) {
    toast('Укажите адрес сервера и код для входа')
    return
  }
  const ticket = ++attempt
  page = 'joining'
  screen('<div class="panel"><h2>Соединение…</h2></div>')
  try {
    const [{ Link }, { Game }] = await Promise.all([import('./client'), import('./game')])
    if (page !== 'joining' || attempt !== ticket) return
    if (!game) {
      game = new Game(ui, canvas, finish, pause, toast, action)
    }
    if (page !== 'joining' || attempt !== ticket) return
    if (import.meta.env.DEV && location.search === '?qa') Object.assign(window, { nightTest: game })
    game.muted = muted
    let grid: import('../shared/network').Lobby
    const l: Link = (link = new Link({
      grid: (id, r, self) => {
        page = 'lobby'
        grid = r
        screen(lobby(id, r, self, direct))
      },
      start: (s) => {
        back.hidden = true
        page = 'drive'
        game!.online(s, l)
      },
      finish: (rows, self) => {
        game!.stop()
        back.hidden = false
        canvas.hidden = true
        page = 'podium'
        screen(podium(rows, self, grid))
      },
      disconnected: (why) => {
        home()
        toast(why || 'Соединение потеряно')
      },
    }))
    await l.connect({ server: address, code: create ? '' : code, model, event })
  } catch (e) {
    console.warn(e)
    if (page === 'joining' && attempt === ticket) {
      link?.leave()
      action('net')
      if (direct) {
        toast(e instanceof Error ? e.message : 'Ошибка WebRTC')
        return
      }
      toast('Нет подключения. Проверьте адрес сервера и код комнаты.')
      ;(document.getElementById('endpoint') as HTMLInputElement).value = address
    }
  }
}
function action(act: string) {
  const [code, arg] = act.split('.')
  if (page === 'result' && act === 'watch') {
    if (game?.startFilm()) page = 'replay'
    return
  }
  if (page === 'replay') {
    if (act === 'film.exit') {
      game?.stopFilm()
      page = 'result'
      screen(standings, true)
    } else if (code === 'film') game?.film?.command(arg)
    return
  }
  if (game?.roam && street.act(page, game, code, arg)) return
  if (code === 'gps' && page === 'career' && starts[+arg] && career.open(+arg)) {
    void play(undefined, false, undefined, starts[+arg])
    return
  }
  if (page === 'garage' && code === 'street' && street.exit) {
    const p = street.exit
    street.exit = undefined
    void play(undefined, false, p)
    return
  }
  if (code === 'profile' && page === 'profiles') {
    profiles.act(arg)
    return
  }
  if (code === 'radio') {
    channel(arg === undefined ? undefined : transmissions(career).findIndex((t) => t.key === 'win.' + arg))
    return
  }
  if (code === 'read') {
    channel(+arg)
    return
  }
  if (code === 'event') {
    campaign(+arg)
    return
  }
  if (code === 'run') {
    if (!events[+arg] || !career.open(+arg)) return
    void play(events[+arg])
    return
  }
  if (code === 'bind') {
    binding = arg as Key
    toast('Нажмите новую клавишу. Esc — отмена')
    return
  }
  if (page === 'garage' && act !== 'home') {
    if (code === 'angle') {
      game!.view.inspectAngle(arg)
      highlightInterior()
      return
    }
    if (code === 'snapshot') {
      game!.snapshot()
      return
    }
    if (garage.act(code, arg)) {
      if (['apply', 'repair', 'upgrade', 'buy', 'up', 'down', 'ratio', 'factory'].includes(code)) save()
      if (code === 'style') game!.view.inspectAngle(arg)
      if (code === 'kit') game!.view.inspectAngle('front')
      if (code === 'apply' && !vault.problem) toast('Детали установлены')
      if (code === 'buy') toast('Активная машина — ' + models[career.p.car].name)
      showGarage(code === 'tab' || code === 'browse' || code === 'model')
    } else toast('Не хватает кредитов')
    return
  }
  switch (act) {
    case 'profiles':
      toast('')
      page = 'profiles'
      profiles.show()
      break
    case 'net':
      page = 'net'
      screen(network(career.p.car, direct))
      break
    case 'direct':
    case 'dedicated': {
      const id = Number((document.querySelector('#model') as HTMLSelectElement).value)
      direct = act === 'direct'
      screen(network(id, direct))
      break
    }
    case 'copy': {
      const code = document.querySelector('code')?.textContent ?? ''
      const value = direct ? location.origin + location.pathname + '#join=' + code : code
      if (!navigator.clipboard) {
        toast('Выделите код комнаты')
        break
      }
      void navigator.clipboard
        .writeText(value)
        .then(() => toast(direct ? 'Ссылка скопирована' : 'Код скопирован'))
        .catch(() => toast('Выделите код комнаты'))
      break
    }
    case 'create':
    case 'join':
      void connect(act === 'create')
      break
    case 'ready':
      link?.ready()
      break
    case 'home':
      home()
      break
    case 'career':
      campaign(selected)
      break
    case 'free':
      void play()
      break
    case 'garage':
      garage = new Garage(career)
      void play(undefined, true)
      break
    case 'config':
      config()
      break
    case 'defaults':
      Object.assign(settings, structuredClone(defaults))
      write('settings', settings)
      config()
      break
    case 'pause':
      pause()
      break
    case 'resume':
      game?.resume()
      page = 'drive'
      break
    case 'retry':
      save()
      void play(lastEvent)
      break
    case 'sound':
      muted = !muted
      ui.querySelector('[data-act=sound]')!.innerHTML = icon(muted ? 'mute' : 'sound')
      break
    case 'full':
      ;(document.fullscreenElement
        ? document.exitFullscreen()
        : document.documentElement.requestFullscreen()
      ).catch(() => toast('Полный экран недоступен'))
      break
  }
}
ui.onclick = (e) => {
  const act = (e.target as Element).closest<HTMLElement>('[data-act]')?.dataset.act
  if (act) action(act)
}
ui.onpointerdown = (e) => {
  const el = e.target as HTMLElement,
    key = el.dataset.key
  if (!key || !game) return
  el.setPointerCapture(e.pointerId)
  if (key === 'camera') game.camera()
  else if (key === 'reset') game.reset()
  else game.controls.touch.add(key)
}
ui.onpointercancel = ui.onpointerup = (e) => {
  const key = (e.target as HTMLElement).dataset.key
  if (key) game?.controls.touch.delete(key)
}
window.onkeydown = (e) => {
  const k = e.code
  if (binding) {
    e.preventDefault()
    if (k !== 'Escape') {
      const old = (Object.keys(settings.keys) as Key[]).find((b) => settings.keys[b] === k)
      if (old) settings.keys[old] = settings.keys[binding]
      settings.keys[binding] = k
      write('settings', settings)
      config()
    }
    binding = undefined
    toast('')
    return
  }
  if (page === 'replay') {
    const cmd: Record<string, string> = {
      Escape: 'exit',
      Space: 'toggle',
      ArrowLeft: 'back',
      ArrowRight: 'next',
      KeyC: 'angle',
      KeyP: 'photo',
      KeyV: 'video',
      KeyX: 'rate',
    }
    if (cmd[k] && !e.ctrlKey && !e.altKey && !e.metaKey) {
      e.preventDefault()
      if (!e.repeat || k.startsWith('Arrow')) action('film.' + cmd[k])
    }
    return
  }
  if (page === 'profiles') {
    if (k === 'Escape') profiles.back()
    if (k === 'Enter' && e.target instanceof HTMLInputElement) profiles.act('confirm')
    return
  }
  if ((page === 'map' || page === 'stop') && (k === 'Escape' || k === settings.keys.map)) {
    e.preventDefault()
    if (!e.repeat) action('resume')
    return
  }
  if (page === 'drive' && game) {
    if (k === 'Escape') pause()
    else if (!e.repeat && game.roam && k === settings.keys.map) action('map')
    else if (!e.repeat && game.roam && k === settings.keys.use) action('use')
    else if (!e.repeat && k === settings.keys.camera) game.camera()
    else if (!e.repeat && k === settings.keys.reset) game.reset()
    else if (!e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && k === settings.keys.track)
      game.audio?.playlist.next()
    else game.controls.keys.add(k)
    if (!e.ctrlKey && !e.altKey) e.preventDefault()
    return
  }
  if (e.repeat || page === 'loading') return
  if (page === 'garage' && !(e.target instanceof HTMLInputElement)) {
    if (k === 'Escape' && garage.inspect) {
      action('inspect')
      return
    }
    if (k === 'KeyF') {
      action('inspect')
      return
    }
    if (garage.tab === 'shop' && (k === 'ArrowLeft' || k === 'ArrowRight')) {
      action(k === 'ArrowLeft' ? 'browse.-1' : 'browse.1')
      e.preventDefault()
      return
    }
  }
  if (k === 'Escape') {
    action(
      ['map', 'stop', 'pause'].includes(page)
        ? 'resume'
        : page === 'radio'
          ? 'career'
          : page === 'garage' && street.exit
            ? 'street'
            : 'home',
    )
    return
  }
  if (page === 'home' && ['ArrowUp', 'ArrowDown', 'Enter'].includes(k)) {
    const menu = [...ui.querySelectorAll<HTMLButtonElement>('.menu button')]
    const index = menu.findIndex((b) => b.classList.contains('sel'))
    if (k === 'Enter') menu[index].click()
    else select(menu[(index + menu.length + (k === 'ArrowUp' ? -1 : 1)) % menu.length])
    e.preventDefault()
  }
}
window.onkeyup = (e) => game?.controls.keys.delete(e.code)
window.onblur = () => {
  game?.controls.clear()
  game?.film?.pause()
  if (!game?.link) pause()
}
const closePad = menuPad(
  ui,
  () => (binding ? 'binding' : page),
  () => {
    if (page === 'replay') action('film.exit')
    else if (page === 'profiles') profiles.back()
    else if (page === 'garage' && garage.inspect) action('inspect')
    else
      action(
        ['map', 'stop', 'pause'].includes(page)
          ? 'resume'
          : page === 'radio'
            ? 'career'
            : page === 'garage' && street.exit
              ? 'street'
              : 'home',
      )
  },
)
window.onpagehide = (e) => {
  if (!e.persisted) {
    closePad()
    link?.leave()
    game?.dispose()
  }
}
home()
if (invite()) action('net')
