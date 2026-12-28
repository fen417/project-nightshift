import type { Build } from '../../shared/catalog'
import { artwork, coatings } from '../../shared/garageStudio'
import {
  cleanCaption,
  flipX,
  flipY,
  graphicBudget,
  graphicLimit,
  isGlass,
  monochrome,
  paired,
  panels,
  panelKeys,
  screenX,
  type Panel,
} from '../../shared/graphics'
import type { View } from '../rendering/view'
import { PrintProject } from './printProject'
import { PrintBoard } from './printBoard'
import { importPicture } from './printImport'
import { drawThumbnails, properties, workspace } from './printTools'
import './printEditor.css'

type Hooks = {
  preview: (continuous: boolean) => void
  focus: (panel: Panel) => void
  toast: (message: string) => void
  blocked: () => boolean
}
export class PrintEditor {
  private state?: PrintProject
  private group = 'all'
  private search = ''
  private board?: PrintBoard
  private root?: HTMLElement
  private hooks?: Hooks
  private dock = 'library'
  private colorTarget: 'color' | 'accent' = 'color'
  private lastGlass: Panel = 'windshield'
  private lastBody: Panel = 'left'
  private get p() {
    return this.state!
  }
  private find<T extends HTMLElement = HTMLElement>(s: string) {
    return this.root!.querySelector<T>(s)!
  }
  private action(key: string) {
    return this.find<HTMLButtonElement>('[data-ink="' + key + '"]')
  }
  camera(b: Build) {
    return 'art-' + this.prepare(b).panel
  }
  reset() {
    this.detach()
    this.state = undefined
    this.dock = 'library'
  }
  private prepare(b: Build) {
    const last = this.state
    if (last?.build !== b || JSON.stringify(artwork(b)) !== JSON.stringify(last.items)) {
      const next = new PrintProject(b)
      if (last?.build.id === b.id) {
        next.selectPanel(last.panel)
        next.lock = last.lock
        next.ink = last.ink
        next.brush = last.brush
      }
      this.state = next
    }
    return this.state!
  }
  markup(b: Build) {
    return workspace(this.prepare(b))
  }
  detach() {
    this.board?.dispose()
    this.board = undefined
    this.root = undefined
    this.hooks = undefined
  }
  mount(ui: HTMLElement, view: View, hooks: Hooks) {
    const root = ui.querySelector<HTMLElement>('.print-studio')
    if (!root) return
    this.root = root
    this.hooks = hooks
    const watcher = new MutationObserver(() => {
      if (!root.isConnected) {
        watcher.disconnect()
        if (this.root === root) this.detach()
      }
    })
    watcher.observe(ui, { childList: true })
    root.dataset.dock = this.dock
    this.board = new PrintBoard(this.p, this.find('[data-ink-board]'), this.action('zoom'), view, (what) => {
      if (!this.root?.isConnected || hooks.blocked()) return
      if (what !== 'select') hooks.preview(what === 'drag')
      this.sync(what !== 'drag')
    })
    root.onclick = (e) => {
      if (hooks.blocked()) return
      const btn = (e.target as Element).closest<HTMLButtonElement>('[data-ink]')
      if (btn && !btn.disabled) {
        e.stopPropagation()
        this.command(btn.dataset.ink!)
      }
    }
    root.oninput = (e) => {
      if (hooks.blocked()) return
      const field = e.target
      if (!(field instanceof HTMLInputElement)) return
      if (field.hasAttribute('data-ink-search')) {
        this.search = field.value
        this.filter()
        return
      }
      const key = field.dataset.inkField
      if (!key) return
      if ((e as InputEvent).isComposing) return
      this.input(field, key)
    }
    root.onchange = (e) => {
      if (hooks.blocked()) return
      const field = e.target
      if (field instanceof HTMLSelectElement) {
        const previous = this.p.panel
        let changed = false
        if (field.hasAttribute('data-ink-font')) changed = this.p.change({ art: field.value })
        else if (panelKeys.includes(field.value as Panel)) {
          const panel = field.value as Panel
          if (field.hasAttribute('data-ink-move')) changed = this.p.moveTo(panel)
          else this.p.selectPanel(panel)
        }
        this.done(changed, previous)
        return
      }
      if (field instanceof HTMLInputElement && field.dataset.inkField) {
        this.input(field, field.dataset.inkField)
        this.p.finish()
        this.sync(false)
        hooks.preview(false)
      }
      if (field instanceof HTMLInputElement && field.hasAttribute('data-ink-import') && field.files?.[0]) {
        const { panel, items } = this.p
        const file = field.files[0]
        field.value = ''
        void importPicture(file, panel, items)
          .then((item) => {
            if (!root.isConnected || hooks.blocked()) return
            const prev = this.p.panel
            this.p.selectPanel(panel)
            const added = this.p.add('img', item)
            if (added) root.dataset.dock = this.dock = 'edit'
            this.done(added, prev)
          })
          .catch((error) => {
            if (root.isConnected)
              hooks.toast(error instanceof DOMException ? 'Не удалось прочитать картинку.' : error.message)
          })
      }
    }
    this.find<HTMLInputElement>('[data-ink-search]').value = this.search
    this.filter()
    this.sync(true)
  }
  private filter() {
    const query = this.search.trim().toLowerCase().replace(/ё/g, 'е')
    let total = 0
    for (const card of this.root!.querySelectorAll<HTMLButtonElement>('[data-print]')) {
      card.hidden = !(
        (query || this.group === 'all' || this.group.includes(card.dataset.print![0])) &&
        card.textContent!.toLowerCase().replace(/ё/g, 'е').includes(query)
      )
      if (!card.hidden) total++
    }
    this.find('.ink-grid small').hidden = !!total
    this.find('.ink-grid').scrollTop = 0
    for (const el of this.root!.querySelectorAll<HTMLElement>('[data-ink^="filter."]'))
      el.setAttribute('aria-pressed', String(el.dataset.ink === 'filter.' + (query ? 'all' : this.group)))
    drawThumbnails(this.root!)
  }
  private sync(rebuild: boolean, source?: HTMLInputElement) {
    const root = this.root!
    const p = this.p,
      g = p.current
    const glass = isGlass(p.panel)
    if (glass) this.lastGlass = p.panel
    else this.lastBody = p.panel
    if (rebuild) {
      root.querySelector('.ink-grid .is-active')?.classList.remove('is-active')
      if (g) this.action('add.' + g.art)?.classList.add('is-active')
      const props = this.find('.ink-properties')
      const scroll = props.scrollTop
      props.innerHTML = properties(p)
      props.scrollTop = scroll
      this.colorTarget = 'color'
    }
    this.board?.draw()
    this.action('undo').disabled = !p.canUndo
    this.action('redo').disabled = !p.canRedo
    this.action('clear').disabled = !p.items.length
    this.action('pen').setAttribute('aria-pressed', String(p.drawing))
    this.action('body').setAttribute('aria-pressed', String(!glass))
    this.action('glass').setAttribute('aria-pressed', String(glass))
    this.find<HTMLSelectElement>('[data-ink-panel]').value = p.panel
    const count = this.find('[data-ink-count]')
    const used = Math.round((100 * JSON.stringify(p.build.graphics ?? []).length) / graphicBudget)
    count.textContent = p.items.length + ' / ' + graphicLimit
    count.title = 'Занято ' + used + '% места для графики. Файлы и рисунки кистью занимают больше места.'
    this.find('[data-ink-caption]').textContent = panels[p.panel]
    this.find('[data-ink-hint]').textContent = p.drawing
      ? 'Проведите по полю, чтобы нарисовать линию'
      : g
        ? 'Тяните за рисунок · □ размер · ○ поворот'
        : 'Выберите рисунок или добавьте свой текст'
    if (used >= 85) this.find('[data-ink-hint]').textContent = 'Занято ' + used + '% места для графики'
    for (const dock of ['library', 'edit'])
      this.action('dock.' + dock).setAttribute('aria-pressed', String(this.dock === dock))
    for (const field of root.querySelectorAll<HTMLInputElement>('[data-ink-field]')) {
      const k = field.dataset.inkField!
      if (field === source) continue
      if (k === 'pen') field.value = p.ink
      else if (k === 'brush') field.value = String(p.brush)
      else if (g) {
        const next = k === 'x' ? screenX(g, p.panel) : g[k as keyof typeof g]
        if (field.value !== String(next)) field.value = String(next)
      }
    }
    if (p.drawing) this.find('[data-ink-width]').textContent = p.brush + ' мм'
    for (const key of ['color', 'accent'])
      this.action('target.' + key)?.setAttribute('aria-pressed', String(key === this.colorTarget))
    for (const el of root.querySelectorAll<HTMLElement>('[data-ink^="swatch."]')) {
      const c = coatings[Number(el.dataset.ink!.split('.')[1])]
      el.setAttribute('aria-pressed', String(c === (p.drawing ? p.ink : g?.[this.colorTarget])))
    }
    if (!p.drawing && g && /^[si]/.test(g.art))
      this.action('original').setAttribute('aria-pressed', String(!(g.flags & monochrome)))
    if (p.error) {
      this.hooks!.toast(p.error)
      p.error = ''
    }
  }
  private input(field: HTMLInputElement, key: string) {
    const p = this.p,
      g = p.current
    let changed = false
    if (key === 'pen') p.ink = field.value
    else if (key === 'brush') p.brush = field.valueAsNumber
    else if (!g) return
    else if (key === 'data') {
      const value = cleanCaption(field.value)
      if (value !== field.value) field.value = value
      if (value.trim()) changed = p.change({ data: value }, true)
    } else if (key === 'color' || key === 'accent') {
      this.colorTarget = key
      changed = p.change(
        { [key]: field.value, flags: /^[si]/.test(g.art) ? g.flags | monochrome : g.flags },
        true,
      )
    } else {
      const n = field.valueAsNumber
      if (!Number.isFinite(n)) return
      if (key === 'w' || key === 'h') changed = p.size(key, n, true)
      else changed = p.change({ [key]: key === 'x' && p.panel !== g.panel ? -n : n }, true)
    }
    if (changed) this.hooks!.preview(true)
    this.sync(false, field)
  }
  private done(changed: boolean, previous: Panel) {
    if (changed) this.hooks!.preview(false)
    if (previous !== this.p.panel) this.hooks!.focus(this.p.panel)
    this.sync(true)
  }
  private command(op: string) {
    const [key, arg] = op.split('.')
    const p = this.p,
      g = p.current,
      previous = p.panel
    p.finish()
    let changed = false
    switch (key) {
      case 'image':
        this.find<HTMLInputElement>('[data-ink-import]').click()
        return
      case 'zoom':
        this.board?.zoom()
        return
      case 'filter':
        this.group = arg
        this.search = ''
        this.find<HTMLInputElement>('[data-ink-search]').value = ''
        this.filter()
        return
      case 'dock':
        this.dock = arg
        break
      case 'target':
        this.colorTarget = arg === 'accent' ? 'accent' : 'color'
        this.sync(false)
        return
      case 'show':
        p.selectPanel(arg as Panel)
        break
      case 'body':
        p.selectPanel(this.lastBody)
        this.hooks!.focus(p.panel)
        break
      case 'glass':
        p.selectPanel(this.lastGlass)
        this.hooks!.focus(p.panel)
        break
      case 'undo':
      case 'redo':
        changed = p.undo(key === 'redo')
        break
      case 'prev':
      case 'next':
        p.select(key === 'prev' ? -1 : 1)
        break
      case 'pen':
        p.drawing = !p.drawing
        this.dock = p.drawing ? 'edit' : 'library'
        break
      case 'clear':
        p.drawing = false
        changed = p.clear()
        break
      case 'add':
      case 'text':
        changed = p.add(key === 'text' ? 'w0' : arg)
        if (changed) this.dock = 'edit'
        break
      case 'swatch': {
        const color = coatings[Number(arg)]
        if (p.drawing) p.ink = color
        else if (g)
          changed = p.change({
            [this.colorTarget]: color,
            flags: /^[si]/.test(g.art) ? g.flags | monochrome : g.flags,
          })
        if (changed) this.hooks!.preview(false)
        this.sync(false)
        return
      }
      default:
        if (!g) return
        if (key === 'copy') changed = p.duplicate()
        if (key === 'delete') changed = p.remove()
        if (key === 'center') changed = p.change({ x: 0, y: 0 })
        if (key === 'mirror') changed = p.change({ flags: g.flags ^ flipX })
        if (key === 'flip') changed = p.change({ flags: g.flags ^ flipY })
        if (key === 'original') changed = p.change({ flags: g.flags & ~monochrome })
        if (key === 'pair')
          changed = p.change({ flags: g.flags ^ paired, panel: p.panel, x: screenX(g, p.panel) })
        if (key === 'above' || key === 'below') changed = p.order(key === 'above')
        if (key === 'lock') p.lock = !p.lock
    }
    this.root!.dataset.dock = this.dock
    this.done(changed, previous)
    if (key === 'text' && changed) {
      const field = this.find<HTMLInputElement>('[data-ink-field=data]')
      field.focus({ preventScroll: true })
      field.select()
    }
  }
  key(e: KeyboardEvent) {
    if (!this.root?.isConnected || this.hooks?.blocked()) return false
    if (e.target instanceof HTMLInputElement) return false
    if (e.target instanceof HTMLSelectElement) {
      if (e.key === 'Escape') e.target.blur()
      return true
    }
    const k = e.code,
      p = this.p
    const control = e.ctrlKey || e.metaKey
    let cmd = ''
    if (control && k === 'KeyZ') cmd = e.shiftKey ? 'redo' : 'undo'
    else if (control && k === 'KeyY') cmd = 'redo'
    else if (control && k === 'KeyD') cmd = 'copy'
    else if (k === 'Delete' || k === 'Backspace') cmd = 'delete'
    else if (k === 'Escape' && p.drawing) cmd = 'pen'
    else if (k === 'Space' && !(e.target instanceof HTMLButtonElement)) {
      e.preventDefault()
      return true
    } else if (!control && p.current && k.startsWith('Arrow')) {
      const step = e.shiftKey ? 10 : 1
      e.preventDefault()
      if (
        p.nudge(
          (Number(k === 'ArrowRight') - Number(k === 'ArrowLeft')) * step,
          (Number(k === 'ArrowUp') - Number(k === 'ArrowDown')) * step,
        )
      )
        this.hooks!.preview(true)
      this.sync(false)
      return true
    }
    if (!cmd) return false
    e.preventDefault()
    if (!e.repeat) this.command(cmd)
    return true
  }
}
