import './history.css'
import { patchNotes } from './patchNotes'
import { icon } from './icons'

export function showHistory(screen: (content: string) => void, ui: HTMLElement) {
  const entries = patchNotes.map(
    ({ version, title, changes }, i) =>
      `<details${i === 0 ? ' open' : ''}>
       <summary id="history-v${i}" data-pad-up="${i ? 'history-v' + (i - 1) : 'history-jump'}" data-pad-down="history-v${Math.min(i + 1, patchNotes.length - 1)}">
         <span${i === 0 ? ' aria-current="true"' : ''}>${version}</span>
         <strong>${title}</strong>
         ${i === 0 ? '<small>Текущая</small>' : ''}
         ${icon('go')}
       </summary>
       <ul>${changes.map((text) => `<li>${text}</li>`).join('')}</ul>
     </details>`,
  )
  screen(`<section class="history" aria-labelledby="history-title">
    <div class="history-head">
      <h2 id="history-title">История обновлений</h2>
      <select id="history-jump" aria-label="Перейти к версии" data-pad-down="history-v0" data-pad-confirm>
        <option value="">К версии</option>
        ${patchNotes.map(({ version }, i) => `<option value="${i}">${version}</option>`).join('')}
      </select>
    </div>
    <div class="history-list">${entries.join('')}</div>
  </section>`)

  const root = ui.querySelector<HTMLElement>('.history')!
  root.parentElement!.classList.add('history-screen')
  const list = Array.from(root.querySelectorAll('details'))
  const jump = root.querySelector('select')!
  const focusEntry = (i: number) => {
    const summary = list[i].querySelector('summary')!
    summary.focus({ preventScroll: true })
    summary.scrollIntoView({ block: 'start' })
  }
  const viewport = root.querySelector<HTMLElement>('.history-list')!
  for (const entry of list) {
    entry.ontoggle = () => {
      if (
        entry.open &&
        entry.contains(document.activeElement) &&
        entry.getBoundingClientRect().bottom > viewport.getBoundingClientRect().bottom
      )
        entry.scrollIntoView({ block: 'start' })
    }
  }
  jump.onchange = () => {
    if (!jump.value) return
    const index = Number(jump.value)
    list[index].open = true
    jump.value = ''
    focusEntry(index)
  }
  root.onkeydown = (e) => {
    if (e.ctrlKey || e.altKey || e.metaKey || !(e.target instanceof HTMLElement)) return
    const entry = e.target.closest('details')
    if (!entry) return
    const i = list.indexOf(entry)
    if (e.key === 'ArrowUp') focusEntry(Math.max(0, i - 1))
    else if (e.key === 'ArrowDown') focusEntry(Math.min(list.length - 1, i + 1))
    else if (e.key === 'Home') focusEntry(0)
    else if (e.key === 'End') focusEntry(list.length - 1)
    else return
    e.preventDefault()
  }
  focusEntry(0)
}
