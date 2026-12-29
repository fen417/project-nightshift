const paths = {
  display: 'M2 4h20v13H2zM8 21h8m-4-4v4',
  keyboard: 'M2 5h20v14H2zM5 9h.5m3 0H9m3 0h.5m3 0h.5m3 0h.1M5 12h.5m3 0H9m3 0h.5m3 0h.5m3 0h.1M8 15h8',
  wheel: 'M2 12a10 10 0 1 0 20 0 10 10 0 1 0-20 0M2 10h20M3 13q7 0 8 9m2 0q1-9 8-9M12 13v1',
  hud: 'M3 19V5h18v14zM6 9h5m-5 3h2m6 4a2.5 2.5 0 0 1 5 0',
  history: 'M3 4v6h6m-6 0a9 9 0 1 1 1.8 7.7M12 7v5l3.8 2.2',
  message: 'M3 3H21V17H12L6 21V17H3ZM7 8H17M7 12H14',
  hideout: 'M2 10L12 3l10 7v11H2zM6 21v-9h12v9M6 15h12',
  breaker: 'M12 2L1 21h22zM12 9v5m0 3v1',
  pilot: 'M7 20H3a9 9 0 0 1 18 0h-4M12 11a4.5 4.5 0 1 1 0-9 4.5 4.5 0 0 1 0 9Z M9 19h6M12 16v6',
  lock: 'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3m-4 4v3',
  target: 'M4 12a8 8 0 1 0 16 0 8 8 0 1 0-16 0M12 1v6m0 10v6M1 12h6m10 0h6',
  flag: 'M4 22V4c6-5 10 4 17-1v11c-7 5-11-4-17 1 M10 3v10m5-8v10M4 9c6-5 10 4 17-1',
  map: 'M2 6l7-3 6 3 7-3v15l-7 3-6-3-7 3zM9 3v15m6-12v15',
  car: 'M3 11l2-6h14l2 6M2 17v-5l2-2h16l2 2v5zM4 17v3h2v-3m12 0v3h2v-3M5 13l3 1m8 0 3-1',
  net: 'M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0M3 12h18M12 3c-5 4-5 14 0 18 5-4 5-14 0-18',
  server: 'M3 3h18v7H3zM3 14h18v7H3zM6 6.5h.5M6 17.5h.5M13 6.5h5M13 17.5h5',
  cfg: 'M3 6h4m4 0h10M3 12h12m4 0h2M3 18h4m4 0h10M7 4h4v4H7zM15 10h4v4h-4zM7 16h4v4H7z',
  full: 'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
  sound: 'M3 9h4l5-5v16l-5-5H3zM16 8q4 4 0 8m3-11q7 7 0 14',
  mute: 'M3 9h4l5-5v16l-5-5H3zM16 9l6 6m0-6-6 6',
  back: 'M21 12H3m7-7-7 7 7 7',
  go: 'M8 4l8 8-8 8',
  pin: 'M12 22S5 14 5 9a7 7 0 1 1 14 0c0 5-7 13-7 13M10 9a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
  rain: 'M6 14a4 4 0 0 1 1-8A6 6 0 0 1 18 8a3 3 0 0 1 0 6M10 13l-3 6m8-6-4 9m7-5-2 4',
  play: 'M7 4v16l13-8Z',
  video: 'M2 6h13v12H2zM15 10l7-4v12l-7-4',
  photo: 'M3 7h4l2-3h6l2 3h4v13H3z M8 13a4 4 0 1 0 8 0 4 4 0 1 0-8 0',
  pause: 'M8 5v14m8-14v14',
  check: 'M4 12l5 5L20 6',
  cup: 'M6 3h12v5q0 7-6 7T6 8zM6 5H2q0 7 5 7M18 5h4q0 7-5 7M12 15v5M8 21h8',
}
export function icon(key: keyof typeof paths) {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${paths[key]}"/></svg>`
}
export const pad = (n: number) => String(n).padStart(2, '0')
export const clock = (t: number) => {
  const ticks = Math.round(Math.max(0, t) * 100)
  return pad(Math.floor(ticks / 6000)) + ':' + pad(Math.floor(ticks / 100) % 60) + '.' + pad(ticks % 100)
}
export const money = (n: number) => n.toLocaleString('ru-RU') + ' <em>CR</em>'
