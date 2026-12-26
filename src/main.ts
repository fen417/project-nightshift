import { rematchSeconds } from '../shared/network'
import './style.css'
import './ui/fameDossier.css'
import './ui/garage.css'
import { menuSoundtrack } from './audio/menuMusic'
import { network, podium, local, invite, showRooms } from './ui/network'
import { lobbyShell, updateLobby } from './ui/lobbyGrid'
import { gridLoading } from './ui/gridLoading'
import { nextPaint, paintOverlay } from './multiplayer/gridWarmup'
import { endpoints, peerUnavailable, rtcAvailable, serverUnavailable } from './multiplayer/endpoints'
import type { Link } from './client'
import type { Game } from './game'
import type { Session } from '../shared/session'
import { Weather } from '../shared/weather'
import { models, plateText } from '../shared/catalog'
import { crownEvents } from '../shared/streetKings'
import { events, finale, type Event } from '../shared/race'
import { Career } from './career'
import { fileRace, fileContract } from './fame'
import { fameDossier } from './ui/fameDossier'
import { DriverSetup } from './ui/driverSetup'
import { driverNameScreen } from './ui/driverName'
import { chooseDriverName, needsDriverName } from './profiles/start'
import { FreeGarage, freeBuild, freeBuilds } from './profiles/freeGarage'
import { isDifficulty, type Profile } from './profiles/codec'
import { openVault, saveKey, type Slot } from './profiles/vault'
import { ProfileScreen, warning } from './ui/profiles'
import { keyText } from './input'
import { menuPad } from './ui/gamepad'
import { lanePose } from '../shared/roadGraph'
import { phonePanel } from './ui/messages'
import { ring } from '../shared/roads'
import { StreetUI } from './ui/street'
import { Roam, addressFor } from './world/roam'
import { starts, type Place } from './world/venues'
import type { Pose } from '../shared/roads'
import { mountGarage, centerChoice, garageStep } from './ui/garageLayout'
import { Garage } from './ui/garage'
import { changeGraphics, syncGraphics } from './ui/graphicsOptions'
import { options } from './ui/options'
import { defaults, type Key, settings, write } from './settings'
import { icon } from './ui/icons'
import { showHistory } from './ui/history'
import { holdFinish, streetCountdown } from './ui/arrival'
import { finishScreen } from './ui/results'
import { hotContract } from '../shared/police/hotRun'
import { hotResult } from './ui/hotRun'
import { radio, transmissions } from './ui/radio'
import { YandexPlatform, loadYandexSdk } from './platform/yandex'
import { StreetWarmupTimeout } from './rendering/renderBudget'
const yandexEdition = import.meta.env.MODE === 'yandex' || import.meta.env.VITE_YANDEX_GAMES === '1'
let platform: YandexPlatform | undefined
let yandexUnavailable = false

const ui = document.querySelector<HTMLElement>('#ui')!,
  canvas = document.querySelector<HTMLCanvasElement>('#game')!,
  back = document.querySelector<HTMLElement>('#back')!
const alert = document.querySelector<HTMLElement>('#alert')!
let link: Link | undefined
let lobbyState: { grid: import('../shared/network').Lobby; self: string; render: () => void } | undefined
let lobbyTune: { model?: number; timeout?: ReturnType<typeof setTimeout>; stale?: boolean } | undefined
let direct = endpoints.yandex && !endpoints.peerEnabled && endpoints.serverEnabled ? false : !!invite() || !local
let attempt = 0
let stopSearch: (() => void) | undefined
let query = 0
function cancelSearch() {
  query++
  stopSearch?.()
  stopSearch = undefined
}
async function discover() {
  if (endpoints.yandex && (!endpoints.peerEnabled || !rtcAvailable())) return
  cancelSearch()
  const current = query
  showRooms([], 'search')
  try {
    const { findRooms } = await import('./multiplayer/direct')
    if (query === current && page === 'net' && direct) stopSearch = findRooms(showRooms)
  } catch {
    if (query === current) showRooms([], 'retry')
  }
}
let game: Game | undefined,
  muted = false,
  alarm = 0,
  page = '',
  lastEvent: Event | undefined
let photoReturn = ''
let settingsReturn: 'home' | 'pause' = 'home'
let story = false
const backgroundMusic = menuSoundtrack()
backgroundMusic.levels(settings.music, muted || !!platform?.blocked)
function toast(s: string) {
  alert.textContent = s
  clearTimeout(alarm)
  alarm = window.setTimeout(() => (alert.textContent = ''), 2050)
}
const vault = openVault()
const career = new Career(vault.profile)
const setup = new DriverSetup(vault, ui, screen)
// Keep the browser's fallback separate from a selected pilot: merely switching
// slots (or changing sound/video) must not change a legacy pilot's difficulty.
let fallbackDifficulty = settings.difficulty
function activatePilot() {
  career.p = vault.profile
  settings.difficulty = career.p.difficulty ?? fallbackDifficulty
}
function writeSettings() {
  backgroundMusic.levels(settings.music, muted || !!platform?.blocked)
  write('settings', { ...settings, difficulty: fallbackDifficulty })
}
function saveDifficulty() {
  if (!isDifficulty(settings.difficulty)) return
  if (career.p.careerPending) fallbackDifficulty = settings.difficulty
  else {
    career.p.difficulty = settings.difficulty
    if (!vault.flush()) toast(warning(vault))
  }
}
activatePilot()
function startStory() {
  activatePilot()
  if (!isDifficulty(career.p.difficulty) && isDifficulty(settings.difficulty)) {
    career.p.difficulty = settings.difficulty
    if (!vault.flush()) toast(warning(vault))
  }
  story = true
  void play(undefined, false, streetSpawn() ?? ring.at(ring.length - 58, 3.34))
}
function startSetup(slot: Slot, guest?: Profile) {
  const fromProfiles = page === 'profiles'
  if (guest === vault.profile && vault.outdated) {
    vault.problem = 'conflict'
    action('profiles')
    toast(warning(vault))
    return
  }
  if (fromProfiles) profiles.close()
  page = 'setup'
  setup.open(
    slot, guest, guest?.difficulty ?? fallbackDifficulty,
    () => {
      if (fromProfiles) {
        page = 'profiles'
        profiles.show()
        ui.querySelector<HTMLElement>('[data-act="profile.new-' + slot + '"]')?.focus()
      } else {
        home()
        ui.querySelector<HTMLElement>('[data-act=career]')?.focus()
      }
    },
    startStory,
  )
}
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
    activatePilot()
    home()
  },
  toast,
  startSetup,
)
let garage: Garage, binding: Key | undefined
const activeGarageBuild = () => garage?.preview ?? career.build
function save() {
  if (game?.roam && game.session) game.roam.remember(game.session.player)
  if (!vault.flush()) toast(warning(vault))
  return !vault.problem
}
const streetSpawn = () => (career.p.street ? lanePose(career.p.street) : undefined)
function campaign(i = career.p.selected) {
  const target = starts[i] ?? starts[career.next]
  if (game?.roam && game.session) {
    back.hidden = true
    canvas.hidden = false
    street.show(game, target)
  } else void play(undefined, false, streetSpawn(), undefined, target)
}
function config() {
  if (page !== 'config') settingsReturn = page === 'pause' ? 'pause' : 'home'
  page = 'config'
  screen(options(), false, settingsReturn === 'pause')
  syncGraphics(ui, !!game)
}
function highlightInterior() {
  for (const b of ui.querySelectorAll<HTMLButtonElement>(
    '[data-act="angle.cabin"],[data-act="angle.seats"]',
  )) {
    b.setAttribute('aria-pressed', String(b.dataset.act === 'angle.' + game!.view.inspection?.key))
  }
}
let garagePreviewFrame = 0
let garagePreviewTimer: ReturnType<typeof setTimeout> | undefined
let garagePreviewTime = -Infinity
function flushGaragePreview() {
  if (garagePreviewTimer !== undefined) clearTimeout(garagePreviewTimer)
  garagePreviewTimer = undefined
  if (garagePreviewFrame) cancelAnimationFrame(garagePreviewFrame)
  garagePreviewFrame = 0
  if (page !== 'garage' || !game || !garage) return
  garagePreviewTime = performance.now()
  game.preview(garage.preview)
}
function queueGaragePreview() {
  if (garagePreviewFrame || garagePreviewTimer !== undefined) return
  // View.use reconstructs the car mesh. Throttle expensive GLB rebuilds
  // during continuous pointer input while the SVG/fields respond immediately.
  const delay = Math.max(0, 110 - (performance.now() - garagePreviewTime))
  garagePreviewTimer = setTimeout(() => {
    garagePreviewTimer = undefined
    garagePreviewFrame = requestAnimationFrame(flushGaragePreview)
  }, delay)
}
function refreshGaragePurchase() {
  ui.querySelector('.shop .purchase')?.remove()
  ui.querySelector('.shop')?.insertAdjacentHTML('beforeend', garage.bar())
}
function filterGarageCatalog(input: HTMLInputElement) {
  const value = input.value.trim().toLocaleLowerCase('ru-RU')
  const container = input.closest('.layer-picker,.shop-body')
  const catalog = container?.querySelector<HTMLElement>('[data-catalog]')
  for (const item of catalog?.querySelectorAll<HTMLElement>('[data-search]') ?? []) {
    item.hidden = !item.dataset.search!.includes(value)
  }
  if (catalog) {
    catalog.scrollLeft = 0
    const empty = container?.querySelector<HTMLElement>('.rail-empty')
    if (empty) empty.hidden = !!catalog.querySelector('[data-search]:not([hidden])')
  }
}
let layerDrag: { map: SVGSVGElement; id: number } | undefined
function placementPointer(map: SVGSVGElement, e: PointerEvent) {
  const matrix = map.getScreenCTM()
  if (!matrix) return
  const pt = new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix.inverse())
  const sign = ['left', 'both'].includes(garage.layerSurface) ? -1 : 1
  if (garage.setLayerPlacement({ u: (pt.x - 140) / 124 * 100 * sign, v: (68 - pt.y) / 52 * 100 })) {
    garage.syncLayerInputs(ui)
    refreshGaragePurchase()
    queueGaragePreview()
  }
}
function showGarage(reset = false) {
  const old = ui.querySelector('.shop-body')?.scrollTop || 0
  const tray = ui.querySelector('.garage-parts')?.scrollLeft || 0
  const layerTop = ui.querySelector('.vinyl-layers')?.scrollTop || 0
  const layerScroll = ui.querySelector('.vinyl-layers')?.scrollLeft || 0
  const searches = reset ? [] : Array.from(ui.querySelectorAll<HTMLInputElement>('[data-catalog-search]'), field => field.value)
  layerDrag = undefined
  const focused =
    document.activeElement instanceof HTMLButtonElement && ui.contains(document.activeElement)
      ? document.activeElement.dataset.act
      : undefined
  ui.innerHTML = garage.panel(!!street.exit)
  const body = ui.querySelector('.shop-body')
  if (body && !reset) body.scrollTop = old
  const parts = ui.querySelector('.garage-parts')
  if (parts && !reset) parts.scrollLeft = tray
  const layerList = ui.querySelector<HTMLElement>('.vinyl-layers')
  if (layerList) {
    layerList.scrollTop = reset ? 0 : layerTop
    layerList.scrollLeft = reset ? 0 : layerScroll
    const active = layerList.querySelector<HTMLElement>('.chosen')
    if (active) {
      if (layerList.scrollHeight > layerList.clientHeight) {
        const y = active.getBoundingClientRect().top - layerList.getBoundingClientRect().top
        if (y<0) layerList.scrollTop+=y
        else if(y+active.offsetHeight>layerList.clientHeight) layerList.scrollTop+=y+active.offsetHeight-layerList.clientHeight
      }
      if (active.offsetLeft < layerList.scrollLeft) layerList.scrollLeft = active.offsetLeft
      else if (active.offsetLeft + active.offsetWidth > layerList.scrollLeft + layerList.clientWidth)
        layerList.scrollLeft = active.offsetLeft + active.offsetWidth - layerList.clientWidth
    }
  }
  ui.querySelectorAll<HTMLInputElement>('[data-catalog-search]').forEach((field,i) => {
    field.value = searches[i] ?? ''
    filterGarageCatalog(field)
  })
  // All buttons are regenerated after preview changes. Restore focus to the
  // same control so keyboard activation and Tab navigation keep their place.
  if (focused) {
    const button = Array.from(ui.querySelectorAll<HTMLButtonElement>('button[data-act]'))
      .find((candidate) => candidate.dataset.act === focused && !candidate.disabled)
    button?.focus({ preventScroll: true })
  }
  centerChoice(ui)
  game!.view.inspect(garage.inspect)
  mountGarage(ui, game!.view, garage.preview)
  game!.view.night = garage.night
  flushGaragePreview()
  highlightInterior()
}
new MutationObserver(() => syncGraphics(ui, !!game)).observe(canvas, {
  attributes: true,
  attributeFilter: ['width', 'height'],
})
window.addEventListener('resize', () => syncGraphics(ui, !!game))
window.addEventListener('pagehide', save)
window.addEventListener('storage', (e) => {
  if (e.key !== saveKey(vault.slot) || !vault.outdated) return
  if (page === 'home' && !vault.dirty) {
    vault.load(vault.slot)
    activatePilot()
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
  if (page === 'garage' && input.hasAttribute('data-catalog-search')) {
    filterGarageCatalog(input)
    return
  }
  if (page === 'garage' && input.hasAttribute('data-layer-coordinate')) {
    if (platform?.blocked || !input.value || !Number.isFinite(input.valueAsNumber)) return
    if (garage.setLayerPlacement({ [input.dataset.layerCoordinate!]: input.valueAsNumber })) {
      garage.syncLayerInputs(ui, input)
      refreshGaragePurchase()
      queueGaragePreview()
    }
    return
  }
  if (page === 'garage' && input.hasAttribute('data-layer-color')) {
    if (garage.setLayerColor(input.value)) {
      garage.syncLayerInputs(ui)
      refreshGaragePurchase()
      queueGaragePreview()
    }
    return
  }
  if (input.hasAttribute('data-plate') && page === 'garage') {
    if ((e as InputEvent).isComposing) return
    const value = plateText(input.value),
      cursor = plateText(input.value.slice(0, input.selectionStart ?? 8)).length
    garage.draft.plate = value
    garage.comparing = false
    if (input.value !== value) {
      input.value = value
      input.setSelectionRange(cursor, cursor)
    }
    ui.querySelector('#plate-count')!.textContent = String(value.length)
    refreshGaragePurchase()
    queueGaragePreview()
    return
  }
  if (page === 'garage' && input.dataset.color) {
    garage.comparing = false
    garage.draft[input.dataset.color as 'paint' | 'accent'] = input.value
    refreshGaragePurchase()
    queueGaragePreview()
    return
  }
  if (changeGraphics(input)) {
    game?.view.quality()
    syncGraphics(ui, !!game)
    return
  }
  if (!k) return
  const val = input.type === 'checkbox' ? input.checked : k === 'mode' ? input.value : Number(input.value)
  Object.assign(settings, { [k]: val })
  // The physical assist is a live solo driver setting. Never change the
  // multiplayer prediction model: the authoritative grid uses Balanced.
  if (k === 'mode' && game?.session && !game.link) game.session.player.mode = settings.mode
  if (k === 'weather' && game?.session && !game.link && !link) {
    game.session.weather = new Weather(settings.weather)
    if (settings.weather === 0) game.view.vehicles[0]?.screen?.seek(0, game.session.player.speed)
  }
  if (k === 'difficulty') saveDifficulty()
  if (game && (k === 'quality' || k === 'contactShade' || k === 'wetReflection' || k === 'carShadows'))
    game.view.quality()
  if (input.nextElementSibling) input.nextElementSibling.textContent = input.value
  writeSettings()
}
ui.addEventListener('focusin', (e) => {
  if (page === 'garage' && e.target instanceof HTMLInputElement && e.target.hasAttribute('data-plate')) {
    game!.view.inspectAngle('plate')
    highlightInterior()
  }
})
ui.onchange = (e) => {
  const field = e.target
  if (page === 'lobby' && link && field instanceof HTMLSelectElement && !field.disabled) {
    if (field.id === 'lobby-event') link.setEvent(Number(field.value))
    if (field.id === 'lobby-bots') link.setBots(Number(field.value))
    if (field.id === 'lobby-laps') link.setLaps(Number(field.value))
  }
  if (page === 'lobby' && link && field instanceof HTMLInputElement && !field.disabled) {
    if (field.id === 'lobby-stock') link.setStockOnly(field.checked)
    if (field.id === 'lobby-dry') link.setDry(field.checked)
    if (field.id === 'lobby-police') link.setPolice(field.checked)
    if (field.id === 'lobby-common-car') link.setCommonCar(field.checked)
  }
  if (page === 'garage' && field instanceof HTMLInputElement) {
    if (field.dataset.color || field.hasAttribute('data-layer-color')) showGarage()
    else if (field.hasAttribute('data-layer-coordinate')) {
      garage.syncLayerInputs(ui)
      flushGaragePreview()
    } else if (field.hasAttribute('data-plate')) flushGaragePreview()
  }
}
const status = () =>
  `<div class="bar"><span class="wide">${icon('car')} ${models[career.build.id].name.toUpperCase()}</span><span><b class="tag">CR</b> ${career.p.credits.toLocaleString('ru-RU')}</span><span><b class="tag rp">RP</b> ${career.p.rep}</span></div>`
const btn = (act: string, text: string, primary = false) =>
  `<button class="${primary ? 'primary' : 'ghost'}" data-act="${act}">${text}</button>`
function screen(content: string, overlay = false, backToRace = false) {
  ui.innerHTML = `<div class="screen">${overlay ? '' : `<header><button class="icon" data-act="${backToRace ? 'pause-menu' : 'home'}">${icon('back')} ${backToRace ? 'К паузе' : 'Главное меню'}</button>${status()}</header>`}${content}</div>`
}
let startupInvite = true
function firstMenu() {
  home()
  if (page !== 'home' || !startupInvite) return
  startupInvite = false
  if (invite() && (!endpoints.yandex || (endpoints.peerEnabled && rtcAvailable()))) action('net')
}
function showDriverName() {
  page = 'driver-name'
  screen(driverNameScreen(), true)
  const form = ui.querySelector<HTMLFormElement>('#driver-name-form')!
  form.onsubmit = (event) => {
    event.preventDefault()
    if (platform?.blocked || page !== 'driver-name') return
    const input = ui.querySelector<HTMLInputElement>('#driver-name')!
    if (!chooseDriverName(career.p, input.value)) {
      ui.querySelector('#driver-name-error')!.textContent = 'Введи имя, содержащее хотя бы одну букву или цифру.'
      input.focus()
      return
    }
    const saved = vault.flush()
    firstMenu()
    if (!saved) toast(warning(vault) || 'Позывной сохранён только до закрытия игры')
  }
  // Don't summon a mobile keyboard before a player touches the input.
}
let podiumTimer: ReturnType<typeof setInterval> | undefined
function home() {
  clearTimeout(lobbyTune?.timeout); lobbyTune = undefined; lobbyState = undefined
  clearInterval(podiumTimer); podiumTimer=undefined
  endHold?.()
  endCountdown?.()
  story = false
  street.close()
  cancelSearch()
  attempt++
  link?.leave()
  link = undefined
  street.exit = undefined
  if (['drive', 'pause', 'result', 'map', 'stop', 'phone'].includes(page)) save()
  if (page === 'profiles') profiles.close()
  game?.stop()
  backgroundMusic.scene('menu')
  const fromHistory = page === 'history'
  page = 'home'
  binding = undefined
  toast('')
  canvas.hidden = true
  back.hidden = false
  if (needsDriverName(career.p)) return showDriverName()
  const menu = [
    ['career', 'flag', 'Карьера'],
    ['free', 'map', 'Свободная езда'],
    ['garage', 'car', 'Гараж'],
    ['freetune', 'car', 'Свободный тюнинг'],
    ['net', 'net', 'Сетевая игра'],
    ['config', 'cfg', 'Настройки'],
    ['history', 'history', 'История обновлений'],
  ] as const
  ui.innerHTML = `<header><div class="bar"><span class="cityname"><i class="streak"></i> ЛИОРА</span><button class="profile-trigger ${warning(vault) ? 'bad' : ''}" data-act="profiles" title="Профили и сохранения">${icon('pilot')}<b>${career.p.name}</b></button><button class="fame-trigger" data-act="dossier" title="Список известности Лиоры">${icon('cup')} Досье</button></div>${status()}</header>
 <div class="hero"><h1 aria-label="NIGHTSHIFT">NIGHT<span>SHIFT</span></h1>
 <nav class="menu">${menu.map(([k, i, n], j) => `<button class="${j === 0 ? 'sel' : ''}" data-act="${k}">${icon(i)} ${n} ${icon('go')}</button>`).join('')}</nav></div>
 <footer><div class="keys"><span>v${document.querySelector<HTMLMetaElement>('meta[name="application-version"]')?.content ?? ''}</span><kbd>↑</kbd><kbd>↓</kbd><span>Выбор</span><kbd>Enter</kbd><span>Открыть</span>${yandexUnavailable ? '<span role="status" title="SDK не подключён; реклама отключена">Яндекс Игры недоступны · локальный режим</span>' : ''}</div>
 <div class="tools"><button data-act="sound" title="Звук" aria-label="Звук">${icon(muted ? 'mute' : 'sound')}</button><button data-act="full" title="Во весь экран" aria-label="Во весь экран">${icon('full')}</button></div></footer>`
  if (warning(vault)) toast(warning(vault))
  ui.querySelectorAll<HTMLButtonElement>('.menu button').forEach((b) => {
    b.onpointerenter = b.onfocus = () => select(b)
    if (fromHistory && b.dataset.act === 'history') b.focus({ preventScroll: true })
  })
}
function select(el: HTMLButtonElement) {
  ui.querySelector('.sel')?.classList.remove('sel')
  el.classList.add('sel')
}
let dossierOrigin: 'home' | 'map' = 'home', dossierCar = 0, dossierRival = 0
let standings = ''
let endHold: (() => void) | undefined, endCountdown: (() => void) | undefined
function showStandings() {
  if (page !== 'arrival') return
  endHold?.()
  endHold = undefined
  game?.audio?.silence()
  page = 'result'
  screen(standings, true)
  if (story) endCountdown = streetCountdown(ui, () => action('cruise'))
}
function finish(s: Session) {
  if (s.hotRun) {
    if (!s.hotRun.resolved) return
    const bonus = s.hotRun.settle(career.p)
    const report = fileContract(career.p, s.player.build.id, s.hotRun)
    career.p.street = addressFor(s.player)
    save()
    page = 'result'
    standings = hotResult(s.hotRun, bonus, report)
    screen(standings, true)
    toast('')
    return
  }
  page = 'arrival'
  const r = s.run!
  const prize = career.complete(r)
  const report = fileRace(career.p, s.player.build.id, r)
  if (prize.captured) street.claim(career, r.event.area)
  career.p.street = addressFor(s.player)
  save()
  standings = finishScreen(s, career, prize, game?.replayable, story, report)
  toast('')
  endHold = holdFinish(ui, canvas, s, () => game?.finishFrame(), showStandings)
}
function channel(index?: number) {
  street.close()
  page = 'radio'
  if (!game?.roam) game?.stop()
  canvas.hidden = true
  back.hidden = false
  screen(radio(career, index))
  const active = ui.querySelector<HTMLElement>('.broadcast nav .chosen')
  if (active) active.parentElement!.scrollTop = active.offsetTop - active.parentElement!.offsetTop
  save()
}
function pause() {
  if (page !== 'drive' || !game?.session) return
  game.suspend()
  pauseMenu()
}
function pauseMenu() {
  if (!game?.session || game.state !== 'pause') return
  page = 'pause'
  const online = !!game.link
  const secondary = online
    ? ''
    : [
        lastEvent ? btn('cruise', game.session?.hotRun ? 'Прервать контракт без награды' : 'Выезд в город') : btn('map', 'Карта города'),
        btn('photomode', 'Фоторежим · ' + keyText('photo')),
        game.roam?.pursuit?.active || game.session?.hotRun ? '' : btn('retry', 'Сначала'),
      ].join('')
  screen(
    `<div class="panel center"><h3>${game.session.event?.title ?? 'Свободная езда'}</h3><h2>${online ? 'Меню заезда' : 'Пауза'}</h2>
 <div class="actions">${btn('resume', 'Продолжить', true)}${btn('config', 'Настройки')}${secondary}${btn('home', online ? 'Покинуть заезд' : 'В главное меню')}</div>
 <p>${online ? 'Сетевой заезд продолжается. Вы остаётесь в комнате.' : `${keyText('gas')} / ${keyText('brake')} — газ и тормоз, ${keyText('left')} / ${keyText('right')} — руль. Esc — вернуться к заезду.`}</p></div>`,
    true,
  )
}
function returnFromLobbyTune(message?: string) {
  const room = link, state = lobbyState
  if (!room || !state || !lobbyTune) return
  clearTimeout(lobbyTune.timeout)
  lobbyTune = undefined
  game?.stop(true)
  backgroundMusic.scene('menu')
  canvas.hidden = true; back.hidden = false
  page = 'lobby'
  state.render()
  room.setEditing(false)
  if (message) toast(message)
}
async function play(event?: Event, garage = false, spawn?: Pose, dest?: Place, mapAt?: Place, hotRun = false) {
  if (page === 'loading') return
  const editor = garage ? lobbyTune : undefined
  const live = () => !editor || lobbyTune === editor
  const handoff = garage ? undefined : backgroundMusic.leaveForDrive()
  if (garage) {
    game?.audio?.silence()
    backgroundMusic.scene('garage')
  }
  street.close()
  if (game?.roam) save()
  lastEvent = event
  page = 'loading'
  if (!event && !garage && spawn && game?.session?.run?.done) {
    ui.innerHTML = '<div class="arrival-release"></div>'
  } else ui.innerHTML = '<div class="loading">ЗАГРУЗКА　//　ЛИОРА</div>'
  try {
    if (!game) {
      const { Game } = await import('./game')
      if (!live()) return
      game = new Game(ui, canvas, finish, pause, toast, action, playing => platform?.gameplay(playing))
      game.platformPause(!!platform?.blocked)
    }
    if (import.meta.env.DEV && location.search === '?qa') Object.assign(window, { nightTest: game })
    game.muted = muted
    const roam = !event && !garage ? new Roam(career, toast, save, story) : undefined
    if (dest) roam?.set(dest)
    if (handoff) await handoff
    if (!live()) return
    await game.start(garage ? activeGarageBuild() : career.build, event, garage, garage ? undefined : career.p, roam, spawn, hotRun)
    if (!live()) return
    if (editor?.stale) return returnFromLobbyTune('Модель в лобби изменилась. Откройте тюнинг заново.')
    back.hidden = true
    page = garage ? 'garage' : 'drive'
    if (garage) showGarage()
    else if (mapAt && roam) street.show(game, mapAt)
  } catch (error) {
    if (!live()) return
    if (editor) return returnFromLobbyTune('Не удалось открыть тюнинг. Попробуйте ещё раз.')
    if (error instanceof StreetWarmupTimeout) {
      home()
      toast('Дорожные шейдеры не успели загрузиться. Повторите вход или выберите Medium/Low.')
      return
    }
    console.error(error)
    home()
    toast(endpoints.yandex ? 'Не удалось запустить заезд. Попробуйте ещё раз.' : 'Не удалось запустить 3D. Проверьте поддержку WebGL 2 и перезагрузите страницу.')
  }
}
async function connect(create: boolean, chosen?: string) {
  if (endpoints.yandex && (direct ? !endpoints.peerEnabled || !rtcAvailable() : !endpoints.serverEnabled)) {
    toast(direct ? peerUnavailable : serverUnavailable)
    return
  }
  const value = (id: string) => (document.getElementById(id) as HTMLInputElement).value.trim()
  const address = direct ? '' : value('endpoint'),
    code = chosen ?? value('code'),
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
  cancelSearch()
  const ticket = ++attempt
  const listed = direct && create && value('visibility') === 'public'
  let visibility = direct
    ? listed
      ? 'Публикация в списке…'
      : create
        ? 'Вход только по приглашению'
        : undefined
    : undefined
  const publish = listed
    ? (visible: boolean) => {
        if (attempt !== ticket) return
        visibility = visible ? 'Открытая комната · видна в списке' : 'Повторная публикация · код работает'
        const marker = ui.querySelector('.publication')
        if (marker) marker.textContent = visibility
      }
    : undefined
  page = 'joining'
  screen('<div class="panel"><h2>Соединение…</h2></div>')
  try {
    const { Link } = await import('./client')
    if (page !== 'joining' || attempt !== ticket) return
    let grid: import('../shared/network').Lobby
    const l: Link = (link = new Link({
      grid: (id, r, self) => {
        if (attempt !== ticket) return
        grid = r
        const render = () => {
          clearInterval(podiumTimer); podiumTimer=undefined
          backgroundMusic.scene('menu')
          back.hidden=false; canvas.hidden=true
          screen(lobbyShell(id, direct, visibility, endpoints.yandex), true)
          page = 'lobby'
          updateLobby(ui, grid, self, import.meta.env.BASE_URL)
        }
        lobbyState = { grid, self, render }
        const mine = r.racers.find(d => d.id === self)!
        if (lobbyTune && r.stockOnly && lobbyTune.model === undefined) {
          clearTimeout(lobbyTune.timeout)
          lobbyTune = undefined
        }
        if (lobbyTune) {
          if (lobbyTune.model === undefined) {
            if (!mine.editing) {
              if (page === 'lobby') updateLobby(ui, grid, self, import.meta.env.BASE_URL)
              return
            }
            clearTimeout(lobbyTune.timeout)
            lobbyTune.model = mine.model
            const free = new FreeGarage(vault.slot), profile = free.profile(career.p.name, mine.model)
            profile.car = mine.model
            // The authority holds the exact confirmed build for this seat.
            if (mine.build) profile.cars[profile.cars.findIndex(c => c.id === mine.model)] = structuredClone(mine.build)
            garage = new Garage(new Career(profile), free, true)
            void play(undefined, true)
            return
          }
          if (mine.model !== lobbyTune.model || !mine.editing) {
            lobbyTune.stale = true
            if (page !== 'loading') returnFromLobbyTune(r.stockOnly ? 'Хост включил заводские комплектации.' : 'Модель в лобби изменилась. Откройте тюнинг заново.')
          }
          // Do not replace the garage with a lobby redraw on every roster packet.
          return
        }
        if (page !== 'lobby' || !ui.querySelector('.pit-selected')) render()
        else updateLobby(ui, grid, self, import.meta.env.BASE_URL)
        if (mine.editing) l.setEditing(false)
      },
      start: (s) => {
        if (attempt !== ticket) {
          s.dispose()
          return
        }
        clearTimeout(lobbyTune?.timeout)
        if (lobbyTune) game?.stop(true)
        lobbyTune = undefined
        lobbyState = undefined
        page = 'gridstart'
        backgroundMusic.scene(undefined)
        const humans = grid.racers.filter((d) => !d.bot).length,
          panel = gridLoading(ui, grid.event, humans, grid.laps)
        const live = () => attempt === ticket && page === 'gridstart' && link === l && !l.closed
        void (async () => {
          let owned = false
          const counts = () => panel.update(l.latest?.loaded ?? 0, l.latest?.required ?? humans)
          const clock = window.setInterval(counts, 200)
          try {
            await paintOverlay()
            if (!live()) return
            if (!game) {
              const { Game } = await import('./game')
              if (!live()) return
              game = new Game(ui, canvas, finish, pause, toast, action, playing => platform?.gameplay(playing))
              game.platformPause(!!platform?.blocked)
            }
            if (import.meta.env.DEV && location.search === '?qa') Object.assign(window, { nightTest: game })
            game.muted = muted
            back.hidden = true
            owned = true
            if (!(await game.prepareOnline(s, l, live, panel.stage)) || !live()) return
            panel.stage('peers')
            l.loaded()
            while (live() && l.loading) await nextPaint()
            if (live() && game.driveOnline(s, l, grid)) page = 'drive'
          } catch (error) {
            if (live()) {
              console.warn(error)
              home()
              toast(error instanceof Error ? error.message : 'Не удалось подготовить сетевой заезд')
            }
          } finally {
            clearInterval(clock)
            if (!owned) s.dispose()
          }
        })()
      },
      finish: (rows, self) => {
        if (attempt !== ticket) return
        game?.stop(true)
        back.hidden = false
        canvas.hidden = true
        page = 'podium'
        screen(podium(rows, self, grid))
        clearInterval(podiumTimer)
        const deadline=performance.now()+rematchSeconds*1000
        podiumTimer=setInterval(()=>{
          const count=ui.querySelector('#rematch-seconds')
          if(page!=='podium'||!count){clearInterval(podiumTimer);podiumTimer=undefined;return}
          count.textContent=String(Math.max(0,Math.ceil((deadline-performance.now())/1000)))
        },250)
      },
      disconnected: (why) => {
        if (attempt !== ticket) return
        home()
        toast(why || 'Соединение потеряно')
      },
    }))
    const garageDirectory = freeBuilds(), build = garageDirectory.find(b => b.id === model)
    const plate = build?.plate ?? career.p.cars.find((c) => c.id === model)?.plate
    await l.connect({ plate, build, garage: garageDirectory, name: career.p.name, server: address, code: create ? '' : code, model, event, publish })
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
function action(act: string, manual = false) {
  if (platform?.blocked || page === 'driver-name') return
  if (page === 'result' && manual && ['retry', 'cruise', 'home'].includes(act) && platform) {
    endCountdown?.()
    endCountdown = undefined
    if (platform.interstitial({
      manual: true,
      soloRaceFinished: !!game?.session?.run?.done && !game?.session?.hotRun && game?.state === 'pause',
      online: !!link || !!game?.link,
    }, () => action(act))) return
  }
  if (page === 'gridstart' && act !== 'home') return
  if (page === 'podium' && act === 'next-race') {
    const button=ui.querySelector<HTMLButtonElement>('[data-act="next-race"]')
    if(button){button.disabled=true;link?.nextRace()}
    return
  }
  if (page === 'lobby' && link) {
    if (act === 'lobbytune') {
      if (lobbyTune || !lobbyState || lobbyState.grid.stockOnly) return
      const room = link
      lobbyTune = {}
      lobbyTune.timeout = setTimeout(() => {
        if (lobbyTune?.model === undefined && lobbyTune && link === room) {
          lobbyTune = undefined
          room.setEditing(false)
          toast('Не удалось открыть тюнинг. Попробуйте ещё раз.')
        }
      }, 5000)
      room.setEditing(true)
      return
    }
    if (act === 'lobbycars') {
      ui.querySelector<HTMLElement>('.pit-model[aria-pressed="true"]')?.focus()
      return
    }
    if (/^lobbymodel\.\d+$/.test(act)) {
      if (ui.querySelector<HTMLButtonElement>('[data-act="' + act + '"]')?.disabled) return
      const model = Number(act.split('.')[1]), build = freeBuild(model)
      link.changeModel({ model, build, plate: build?.plate ?? career.p.cars.find(c=>c.id===model)?.plate })
      return
    }
    if (act === 'fillbots') {
      const pick = ui.querySelector<HTMLSelectElement>('#lobby-bots')
      if (pick && !pick.disabled)
        link.setBots(Math.max(...[...pick.options].filter((o) => !o.disabled).map((o) => Number(o.value))))
      return
    }
  }
  if (page === 'arrival') {
    if (act === 'standings') showStandings()
    return
  }
  if (page === 'result') {
    endCountdown?.()
    endCountdown = undefined
  }
  const [code, arg] = act.split('.')
  if (code === 'dossier' && (page === 'home' || page === 'map')) {
    dossierOrigin = page
    dossierCar = career.p.car
    dossierRival = 0
    if (page === 'map') street.close()
    page = 'dossier'
    screen(fameDossier(career.p, dossierCar, dossierRival), true)
    ui.querySelector<HTMLButtonElement>('[data-act="dossier-rival.0"]')?.focus()
    return
  }
  if (page === 'dossier') {
    if (code === 'dossier-back') {
      if (dossierOrigin === 'map' && game?.roam) street.show(game,street.chosen)
      else home()
      ui.querySelector<HTMLButtonElement>('[data-act=dossier]')?.focus({preventScroll:true})
    } else if ((code === 'dossier-car' && career.owned(Number(arg))) ||
               (code === 'dossier-rival' && /^[0-3]$/.test(arg))) {
      if (code === 'dossier-car') dossierCar=Number(arg)
      else dossierRival=Number(arg)
      screen(fameDossier(career.p,dossierCar,dossierRival),true)
      ui.querySelector<HTMLButtonElement>('[data-act="'+act+'"]')?.focus({preventScroll:true})
    }
    return
  }
  if (page === 'photo') {
    if (act === 'photo.exit') {
      game?.closePhoto()
      page = photoReturn
    } else if (code === 'photo') game?.photo?.command(arg)
    return
  }
  if (act === 'photomode' && ['drive', 'pause', 'garage', 'replay'].includes(page)) {
    if (game?.openPhoto()) {
      photoReturn = page
      page = 'photo'
    }
    return
  }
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
  if (code === 'phone' && page === 'drive' && game?.roam?.phone && game.session && !game.roam.pursuit?.cut) {
    game.suspend()
    game.roam.phone.read()
    page = 'phone'
    screen(phonePanel(game.roam, game.session.player), true)
    const thread = ui.querySelector<HTMLElement>('.sms-history')!
    thread.scrollTop = thread.scrollHeight
    ui.querySelector<HTMLButtonElement>('.sms-actions button')?.focus({ preventScroll: true })
    return
  }
  if (code === 'acceptsms' && page === 'phone' && game?.roam?.phone) {
    const r = game.roam,
      phone = r.phone!,
      dest = phone.target
    if (!dest || r.delivery || r.pursuit?.active || !r.available(dest)) return
    r.set(dest)
    phone.respond()
    toast('Маршрут · ' + dest.label)
    action('resume')
    return
  }
  if (page === 'drive' && code === 'skipgrid') { game?.view.cityStage.skip(); return }
  if (game?.session?.pursuit?.cut && code === 'skip') {
    game.session.pursuit.skip()
    return
  }
  if (game?.roam?.pursuit?.active && ['run', 'hotrun', 'retry', 'workshop'].includes(code)) {
    toast('Сначала оторвитесь от погони')
    return
  }
  if (game?.roam && street.act(page, game, code, arg)) return
  if (page === 'net' && direct && code === 'room') {
    void connect(false, arg)
    return
  }
  if (act === 'cruise' && (page === 'result' || page === 'pause')) {
    const car = game?.session?.player
    const pos =
      car && page === 'result' && story
        ? { x: car.x, z: car.z, yaw: car.yaw }
        : page === 'pause' && car
          ? lanePose(addressFor(car))
          : streetSpawn()
    void play(undefined, false, pos)
    return
  }
  if (page === 'garage' && ['home','street'].includes(act) && (garage.free || garage.tab === 'style') && garage.changed) {
    if (garage.inspect) {
      garage.inspect = false
      showGarage()
    }
    toast('Сохраните или сбросьте изменения перед выходом')
    return
  }
  if (page === 'garage' && lobbyTune && act === 'home') {
    returnFromLobbyTune()
    return
  }
  if (page === 'garage' && code === 'street' && street.exit) {
    const p = street.exit
    street.exit = undefined
    void play(undefined, false, p)
    return
  }
  if (page === 'setup') {
    if (code === 'setup') setup.act(arg)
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
  if (code === 'crown') {
    const area = Number(arg)
    if (!['map','drive','result'].includes(page) || !career.challengeOpen(area) || game?.roam?.delivery || game?.roam?.pursuit?.active) return
    void play(crownEvents[area])
    return
  }
  if (code === 'hotrun') {
    const id = +arg
    if (page !== 'map' || !game?.roam || game.roam.delivery || game.roam.pursuit?.active || !career.open(id) || !hotContract(id)) return
    career.p.selected = id
    void play(events[id], false, undefined, undefined, undefined, true)
    return
  }
  if (code === 'run') {
    if (!events[+arg] || !career.open(+arg)) return
    career.p.selected = +arg
    void play(+arg === finale ? crownEvents[3] : events[+arg])
    return
  }
  if (code === 'bind') {
    binding = arg as Key
    toast('Нажмите новую клавишу. Esc — отмена')
    return
  }
  if (page === 'garage' && act !== 'home') {
    if (code === 'rail') {
      const selection = garageStep(ui, Number(arg))
      if (selection) action(selection)
      return
    }
    if (code === 'angle') {
      garage.angles = false
      showGarage()
      game!.view.inspectAngle(arg)
      highlightInterior()
      return
    }
    if (code === 'snapshot') {
      game!.snapshot()
      return
    }
    if (!garage.free && garage.tab === 'style' && garage.changed && code === 'tab' && arg !== 'style') {
      toast('Установите или сбросьте проект перед выходом')
      return
    }
    if (garage.act(code, arg)) {
      if (!garage.free && ['apply', 'repair', 'upgrade', 'savedesign', 'buy', 'up', 'down', 'ratio', 'factory'].includes(code)) save()
      if (code === 'savedesign' && (garage.free || !vault.problem)) toast('Проект внешности записан')
      if (code === 'aero') game!.view.inspectAngle(+arg === 5 ? 'rear' : +arg === 3 || +arg === 4 ? 'side' : 'front')
      if (['addlayer','layer','layersurface','layermotif','layerdecal','unpackvinyl'].includes(code)) game!.view.inspectAngle(garage.layerCamera)
      if (code === 'style' || code === 'pick') {
        const key = arg.split(':')[0]
        game!.view.inspectAngle(key)
      }
      if (['pin','stylegroup','stylesection'].includes(code) || (code === 'tab' && arg === 'style')) {
        if (garage.styleGroup === 'lights') garage.night = true
        game!.view.inspectAngle(garage.styleCamera)
      }
      if (code === 'tab' && arg !== 'style') game!.view.inspectAngle('overview')
      if (code === 'stockplate') game!.view.inspectAngle('plate')
      if (code === 'kit') game!.view.inspectAngle('front')
      if (code === 'apply' && (garage.free || !vault.problem)) {
        if (lobbyTune && link && lobbyState && !lobbyTune.stale) {
          const mine = lobbyState.grid.racers.find(d => d.id === lobbyState?.self)
          const build = garage.free?.build(garage.c.build.id)
          if (mine?.model === build?.id && mine?.editing && build)
            link.changeModel({ model: build.id, build, plate: build.plate })
        }
        toast(garage.free ? 'Сборка для сети сохранена' : 'Детали установлены')
      }
      if (code === 'buy') toast('Активная машина — ' + models[career.p.car].name)
      showGarage(['revert', 'tab', 'pin', 'stylegroup', 'stylesection', 'partgroup', 'browse', 'model', 'layerpicker', 'layermotif','layerdecal','unpackvinyl'].includes(code))
    } else if (garage.free) toast(['model','browse'].includes(code) && garage.changed ? 'Сначала сохраните или сбросьте сборку' : 'Не удалось сохранить или изменить сборку')
    else toast('Не хватает кредитов')
    return
  }
  switch (act) {
    case 'profiles':
      toast('')
      page = 'profiles'
      profiles.show()
      break
    case 'discover':
      if (page === 'net' && direct) void discover()
      break
    case 'net':
      cancelSearch()
      page = 'net'
      screen(network(career.p.car, direct, career.p.name))
      break
    case 'direct':
    case 'dedicated': {
      const id = Number((document.querySelector('#model') as HTMLSelectElement).value)
      cancelSearch()
      direct = act === 'direct'
      screen(network(id, direct, career.p.name))
      break
    }
    case 'copy': {
      const code = document.querySelector('code')?.textContent ?? ''
      const shareLink = direct && !endpoints.yandex
      const value = shareLink ? location.origin + location.pathname + '#join=' + code : code
      if (!navigator.clipboard) {
        toast('Выделите код комнаты')
        break
      }
      void navigator.clipboard
        .writeText(value)
        .then(() => toast(shareLink ? 'Ссылка скопирована' : 'Код скопирован'))
        .catch(() => toast('Выделите код комнаты'))
      break
    }
    case 'create':
    case 'join':
      void connect(act === 'create')
      break
    case 'ready':
      if (page === 'lobby') link?.ready()
      break
    case 'home':
      home()
      break
    case 'career':
      if (page === 'home') {
        if (vault.problem === 'unreadable' || vault.problem === 'conflict' || vault.recovered) {
          action('profiles')
          toast(warning(vault))
        } else if (career.p.careerPending) startSetup(vault.slot, career.p)
        else startStory()
      } else campaign()
      break
    case 'free':
      story = false
      void play()
      break
    case 'garage':
      garage = new Garage(career)
      void play(undefined, true)
      break
    case 'freetune': {
      const free = new FreeGarage(vault.slot)
      garage = new Garage(new Career(free.profile(career.p.name, career.p.car)), free)
      void play(undefined, true)
      break
    }
    case 'history':
      page = 'history'
      showHistory(screen, ui)
      break
    case 'config':
      config()
      break
    case 'defaults':
      Object.assign(settings, structuredClone(defaults))
      if (game?.session && !game.link) game.session.player.mode = settings.mode
      saveDifficulty()
      game?.view.quality()
      writeSettings()
      config()
      break
    case 'pause-menu':
      if (page === 'config' && settingsReturn === 'pause') pauseMenu()
      break
    case 'pause':
      pause()
      break
    case 'resume': {
      street.close()
      const g = game
      if (g?.needsQualityResume) {
        const s = g.session
        page = 'loading'
        ui.innerHTML = '<div class="loading">ПОДГОТОВКА ГРАФИКИ　//　ЛИОРА</div>'
        const current = () => game === g && g.session === s && page === 'loading'
        void (async () => {
          let ready = false
          try { ready = await g.warmQualityResume(current) }
          catch (error) { console.error(error) }
          if (!current()) return
          if (ready) {
            g.resume()
            page = 'drive'
          } else {
            pauseMenu()
            toast('Графика не успела подготовиться. Повторите вход или снизьте качество.')
          }
        })()
      } else {
        g?.resume()
        page = 'drive'
      }
      break
    }
    case 'retry':
      save()
      if (game?.session?.hotRun && !game.session.hotRun.resolved) break
      void play(lastEvent, false, undefined, undefined, undefined, !!game?.session?.hotRun)
      break
    case 'sound':
      muted = !muted
      backgroundMusic.levels(settings.music, muted || !!platform?.blocked)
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
  if (platform?.blocked) return
  const watch = (e.target as Element).closest<HTMLButtonElement>('[data-watch]')
  if (watch && !watch.disabled) {
    game?.cycleSpectator(watch.dataset.watch === '-1' ? -1 : 1)
    return
  }
  const act = (e.target as Element).closest<HTMLElement>('[data-act]')?.dataset.act
  if (act) action(act, e.isTrusted)
}
ui.addEventListener('wheel', e => {
  if (page !== 'garage' || !(e.target instanceof Element) || Math.abs(e.deltaX) >= Math.abs(e.deltaY)) return
  const rail=e.target.closest<HTMLElement>('.tune-track,.garage-subnav,.garage-style-nav,.garage-parts')
  if (rail && rail.scrollWidth > rail.clientWidth && !e.ctrlKey) {
    e.preventDefault()
    rail.scrollLeft += e.deltaY * (e.deltaMode === 1 ? 16 : 1)
  }
}, {passive:false})
ui.onpointerdown = (e) => {
  if (platform?.blocked) return
  if (page === 'garage') {
    const map = (e.target as Element).closest<SVGSVGElement>('[data-placement-map]')
    if (map && !layerDrag && (e.button === 0 || e.pointerType === 'touch')) {
      e.preventDefault()
      map.focus({ preventScroll: true })
      map.setPointerCapture(e.pointerId)
      layerDrag = { map, id: e.pointerId }
      placementPointer(map,e)
      return
    }
  }
  const el = e.target as HTMLElement,
    key = el.dataset.key
  if (!key || !game) return
  el.setPointerCapture(e.pointerId)
  if (key === 'camera') game.camera()
  else if (key === 'reset') game.reset()
  else game.controls.press(key, true, e.timeStamp)
}
ui.onpointermove = (e) => {
  if (!platform?.blocked && page === 'garage' && layerDrag?.id === e.pointerId) placementPointer(layerDrag.map,e)
}
ui.addEventListener('lostpointercapture', e => {
  if (layerDrag?.id === e.pointerId) {
    layerDrag = undefined
    flushGaragePreview()
  }
})
ui.onpointercancel = ui.onpointerup = (e) => {
  if (layerDrag?.id === e.pointerId) {
    if (e.type === 'pointerup') placementPointer(layerDrag.map,e)
    layerDrag = undefined
    flushGaragePreview()
    return
  }
  const key = (e.target as HTMLElement).dataset.key
  if (key) game?.controls.release(key, true, e.timeStamp)
}
window.onkeydown = (e) => {
  if (platform?.blocked || page === 'driver-name') return
  const k = e.code
  if (binding) {
    e.preventDefault()
    if (k !== 'Escape') {
      const old = (Object.keys(settings.keys) as Key[]).find((b) => settings.keys[b] === k)
      if (old) settings.keys[old] = settings.keys[binding]
      settings.keys[binding] = k
      writeSettings()
      config()
    }
    binding = undefined
    toast('')
    return
  }
  const plain = !e.ctrlKey && !e.altKey && !e.metaKey
  if (page === 'garage' && e.target instanceof Element && e.target.matches('[data-placement-map]') && plain) {
    const dx = k === 'ArrowRight' ? 1 : k === 'ArrowLeft' ? -1 : 0
    const dy = k === 'ArrowUp' ? 1 : k === 'ArrowDown' ? -1 : 0
    if (dx || dy) {
      e.preventDefault()
      const u = ui.querySelector<HTMLInputElement>('[data-layer-coordinate="u"]')?.valueAsNumber ?? 0
      const v = ui.querySelector<HTMLInputElement>('[data-layer-coordinate="v"]')?.valueAsNumber ?? 0
      const step = e.shiftKey ? 10 : 1
      garage.setLayerPlacement({u:u+dx*step*(['left','both'].includes(garage.layerSurface)?-1:1),v:v+dy*step})
      garage.syncLayerInputs(ui)
      refreshGaragePurchase()
      queueGaragePreview()
      return
    }
  }
  if (page === 'garage' && e.target instanceof HTMLInputElement) {
    if (k === 'Escape' || (k === 'Enter' && e.target.type !== 'range')) {
      e.preventDefault()
      e.target.blur()
      flushGaragePreview()
    }
    return
  }
  if (page === 'arrival') {
    if (plain && ['Enter', 'Space', 'Escape'].includes(k)) {
      if (!e.repeat) showStandings()
      e.preventDefault()
    }
    return
  }
  if (
    page === 'result' &&
    story &&
    plain &&
    (k === 'Escape' || (k === 'Enter' && !ui.contains(document.activeElement)))
  ) {
    if (!e.repeat) action('cruise')
    e.preventDefault()
    return
  }
  if (page === 'photo') {
    if (k === 'Escape' || (plain && k === settings.keys.photo)) {
      e.preventDefault()
      if (!e.repeat) action('photo.exit')
    } else game?.photo?.key(e)
    return
  }
  if (
    plain &&
    k === settings.keys.photo &&
    ['drive', 'garage', 'pause', 'replay'].includes(page) &&
    !game?.link &&
    !(e.target instanceof HTMLInputElement && e.target.hasAttribute('data-plate'))
  ) {
    e.preventDefault()
    if (!e.repeat) action('photomode')
    return
  }
  if (page === 'replay') {
    const cmd: Record<string, string> = {
      Escape: 'exit',
      Space: 'toggle',
      ArrowLeft: 'back',
      ArrowRight: 'next',
      KeyC: 'angle',
      KeyV: 'video',
      KeyX: 'rate',
    }
    if (cmd[k] && !e.ctrlKey && !e.altKey && !e.metaKey) {
      e.preventDefault()
      if (!e.repeat || k.startsWith('Arrow')) action('film.' + cmd[k])
    }
    return
  }
  if (page === 'setup') {
    if (k === 'Escape') { e.preventDefault(); setup.act('cancel') }
    return
  }
  if (page === 'profiles') {
    if (k === 'Escape') profiles.back()
    if (k === 'Enter' && e.target instanceof HTMLInputElement) profiles.act('confirm')
    return
  }
  if (page === 'phone' && (k === 'Escape' || k === settings.keys.phone || k === settings.keys.use)) {
    e.preventDefault()
    if (!e.repeat)
      action(k === settings.keys.use && ui.querySelector('[data-act=acceptsms]') ? 'acceptsms' : 'resume')
    return
  }
  if ((page === 'map' || page === 'stop') && (k === 'Escape' || k === settings.keys.map)) {
    e.preventDefault()
    if (!e.repeat) action('resume')
    return
  }
  if (page === 'drive' && game) {
    if (game.watching && plain && k !== 'Escape') {
      if (!e.repeat && (k === 'ArrowLeft' || k === 'ArrowRight'))
        game.cycleSpectator(k === 'ArrowLeft' ? -1 : 1)
      // Preserve normal focus / native activation of the spectator buttons.
      if (!['Tab', 'Enter', 'Space'].includes(k)) e.preventDefault()
      return
    }
    if (plain && k === 'Enter' && game.view.cityStage.skip()) { e.preventDefault(); return }
    if (!e.repeat && game.roam?.pursuit?.cut && k === settings.keys.hand) {
      game.roam.pursuit.skip()
      e.preventDefault()
      return
    }
    if (k === 'Escape') {
      if (!e.repeat) pause()
    } else if (!e.repeat && game.roam?.phone && plain && k === settings.keys.phone) action('phone')
    else if (!e.repeat && game.roam && k === settings.keys.map) action('map')
    else if (!e.repeat && game.roam && k === settings.keys.use) action('use')
    else if (!e.repeat && k === settings.keys.camera) game.camera()
    else if (!e.repeat && k === settings.keys.reset) game.reset()
    else if (!e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && k === settings.keys.track)
      game.audio?.playlist.next()
    else game.controls.press(k, false, e.timeStamp)
    if (!e.ctrlKey && !e.altKey) e.preventDefault()
    return
  }
  if (e.repeat || page === 'loading') return
  if (page === 'garage' && !(e.target instanceof HTMLInputElement)) {
    if (k === 'Escape' && garage.angles) {
      action('angles')
      return
    }
    if (plain && !garage.inspect) {
      const direction = k === 'ArrowLeft' || k === 'KeyQ' ? -1 : k === 'ArrowRight' || k === 'KeyE' ? 1 : 0
      const next = direction && garageStep(ui,direction,k === 'KeyQ' || k === 'KeyE')
      if (next) {
        e.preventDefault()
        if (!e.repeat) action(next)
        return
      }
      if (k === 'Space' && garage.changed && (garage.free || garage.tab==='style') && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault()
        if (!e.repeat) action('compare')
        return
      }
    }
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
    e.preventDefault()
    if (page === 'dossier') { action('dossier-back'); return }
    if (page === 'config' && settingsReturn === 'pause') {
      action('pause-menu')
      return
    }
    action(
      ['map', 'stop', 'pause', 'phone'].includes(page)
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
    if (k === 'Enter') {
      if (e.target instanceof HTMLButtonElement && !e.target.closest('.menu')) return
      menu[index].click()
    } else {
      const next = menu[(index + menu.length + (k === 'ArrowUp' ? -1 : 1)) % menu.length]
      next.focus({ preventScroll: true })
      select(next)
    }
    e.preventDefault()
  }
}
window.onkeyup = (e) => {
  game?.controls.release(e.code, false, e.timeStamp)
  game?.photo?.keys.delete(e.code)
}
window.onblur = () => {
  if (platform) { platform.hold('focus', true); return }
  game?.photo?.clear()
  game?.controls.clear()
  game?.film?.pause()
  if (!game?.link) pause()
}
const closePad = menuPad(
  ui,
  () => (platform?.blocked ? 'loading' : binding ? 'binding' : page),
  () => {
    if (page === 'dossier') action('dossier-back')
    else if (page === 'arrival') showStandings()
    else if (page === 'result' && story) action('cruise')
    else if (page === 'config' && settingsReturn === 'pause') action('pause-menu')
    else if (page === 'photo') action('photo.exit')
    else if (page === 'replay') action('film.exit')
    else if (page === 'setup') setup.act('cancel')
    else if (page === 'profiles') profiles.back()
    else if (page === 'garage' && garage.inspect) action('inspect')
    else
      action(
        ['map', 'stop', 'pause', 'phone'].includes(page)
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
  platform?.hold('page', true)
  if (!e.persisted) platform?.dispose()
  endCountdown?.()
  if (!e.persisted) endHold?.()
  if (game?.roam && game.session) save()
  cancelSearch()
  if (!e.persisted) street.close()
  if (!e.persisted) {
    closePad()
    link?.leave()
    game?.dispose()
  }
}
async function boot() {
  if (yandexEdition) {
    ui.inert = true
    ui.innerHTML = '<div class="loading">ЗАГРУЗКА　//　ЯНДЕКС ИГРЫ</div>'
    try {
      const sdkPath = import.meta.env.VITE_YANDEX_SELF_HOSTED === '1'
        ? 'https://sdk.games.s3.yandex.net/sdk.js'
        : '/sdk.js'
      const sdk = await loadYandexSdk(window, document, 8000, sdkPath)
      platform = new YandexPlatform(sdk, {
        ads: import.meta.env.VITE_YANDEX_ADS === '1',
        blocked: blocked => {
          // Keep user mute separate from the platform's transient hold.
          backgroundMusic.levels(settings.music, muted || blocked)
          game?.platformPause(blocked)
          ui.inert = canvas.inert = blocked
          if (blocked) {
            endCountdown?.()
            endCountdown = undefined
          }
        },
        warn: error => console.warn('Yandex Games SDK:', error),
      })
      const { language, detected } = platform.locale
      document.documentElement.lang = language
      document.documentElement.dataset.yandexLanguage = detected
      document.documentElement.dataset.yandexSdk = 'ready'
      platform.hold('hidden', document.hidden)
      document.addEventListener('visibilitychange', () => platform?.hold('hidden', document.hidden))
      window.addEventListener('focus', () => platform?.hold('focus', false))
      window.addEventListener('pageshow', () => platform?.hold('page', false))
    } catch (error) {
      console.warn('Yandex Games SDK unavailable; local game remains available:', error)
      document.documentElement.dataset.yandexSdk = 'unavailable'
      yandexUnavailable = true
      backgroundMusic.levels(settings.music, muted)
    }
    ui.inert = canvas.inert = !!platform?.blocked
  }
  firstMenu()
  if (yandexUnavailable) toast('Яндекс Игры недоступны. Игра работает локально, без SDK и рекламы.')
  platform?.ready()
}
void boot()
