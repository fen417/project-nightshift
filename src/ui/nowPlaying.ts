import './nowPlaying.css'

// Live in the current HUD, outside the recorded canvas. A skip replaces
// the previous notice even before its five seconds expire.
export function nowPlaying(root: HTMLElement, title: string) {
  const host = root.querySelector<HTMLElement>('.hud, .replay .deck')
  if (!host) return
  host.querySelector('.now-playing')?.remove()
  const card = document.createElement('div')
  card.className = 'now-playing'
  card.setAttribute('role', 'status')
  card.innerHTML =
    '<span aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span><div>Сейчас играет<strong></strong></div>'
  card.querySelector('strong')!.textContent = title
  const anchor = host.querySelector('#shift-panel') ?? host
  anchor.append(card)
  window.setTimeout(() => card.remove(), 5000)
}
