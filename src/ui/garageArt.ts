// Small silhouettes for the parts rail. The vehicle itself remains the live preview.
const paths: Record<string, string> = {
  body: 'M2 16v-4l3-2 3-5h9l2 5 3 2v4h-3m-4 0H9m-4 0H2m4-6h12M9 5l-1 5m7-5 1 5M5 16a2 2 0 1 0 4 0 2 2 0 0 0-4 0m10 0a2 2 0 1 0 4 0 2 2 0 0 0-4 0',
  paint: 'm4 9 7-7 10 10-8 8L3 10zM3 3l8 8M7 13h13m1 4q-4 5 0 5t0-5',
  graphics: 'M2 19 11 5h4L6 19ZM11 19l9-14h3l-9 14ZM19 19l3-5',
  wheels:
    'M2 12a10 10 0 1 0 20 0 10 10 0 1 0-20 0M5 12a7 7 0 1 0 14 0 7 7 0 1 0-14 0M12 5v7l-6-3m12 0-6 3-4 5m4-5 4 5',
  lights: 'M14 2 4 14h7l-1 8 10-13h-7z',
  designs: 'M3 4h15l3 3v13H3zM7 4v6h9V4m-9 16v-6h10v6',
  wing: 'M2 7l18-2 2 3-20 3zM7 10l-2 8m12-9 2 9M2 19h20',
  light: 'M8 12a4 4 0 1 0 8 0 4 4 0 0 0-8 0M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2',
  moon: 'M21 13A9.6 9.6 0 0 1 11 3a9 9 0 1 0 10 10Z',
  angle: 'M5 7H2V4m0 3Q12-1 22 7M4 17a8 4 0 1 0 16 0 8 4 0 1 0-16 0M12 15v4',
  compare: 'M12 2v20M9 5H3v14h6m6 0h6V5h-6m-9 5v4m12-4v4',
}
export const garageIcon = (key: string) =>
  `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[key]}"/></svg>`

export function partDrawing(key: string, i: number, paint: string, accent: string) {
  const shape = (d: string, fill = paint) =>
    `<path d="${d}" stroke="#d1e2ef" stroke-width="1.5" fill="${fill}" stroke-linejoin="round"/>`
  let art = ''
  const depth = [0, 3, 6, 2, 5, 8, 6, 9, 7][i] ?? 0
  switch (key) {
    case 'front':
    case 'rear': {
      const y = 40 + depth,
        w = [25, 30, 19, 27, 31, 22, 29, 20, 26][i]
      art = shape(`M9 15Q60 24 111 15L115 ${y} 91 ${y - 4}H29L5 ${y}Z`)
      art += shape(`M${60 - w} 26h${w * 2}l-5 ${y - 34}H${65 - w}Z`, '#111922')
      for (const x of [13, 95])
        art += shape(`M${x} 25h12v${y - 32}h-12Z`, key === 'rear' ? accent : '#202733')
      if (i) art += shape(`M4 ${y}l27 -4h58l27 4v4l-26 -3H30L4 ${y + 4}z`, '#233244')
      break
    }
    case 'wing': {
      if (!i) break
      const y = [0, 26, 17, 34, 24, 13, 9, 27, 10][i],
        x = [0, 18, 11, 22, 13, 10, 6, 20, 8][i]
      art = shape(`M12 46H108L114 53H6Z`)
      for (const a of [31, 81]) art += shape(`M${a} ${y}h6l4 ${46 - y}h-10Z`, '#263349')
      art += shape(`M${x} ${y - 3}Q60 ${y + 5} ${120 - x} ${y - 3}v7Q60 ${y + 10} ${x} ${y + 4}Z`)
      if (i === 8) art += shape('M14 20H106V24H14Z', accent)
      break
    }
    case 'hood':
    case 'roof':
      art = shape('M23 9H97L112 47Q60 57 8 47Z', i === 1 ? accent : paint)
      if (i > 1)
        for (const x of [30, 68])
          for (let j = 0; j < [0, 0, 4, 1, 3, 2, 5, 3][i]; j++)
            art += shape(`M${x} ${16 + 6 * j}h${16 + depth}l-4 4h-18Z`, '#162433')
      break
    case 'body':
      art = shape(
        `M10 51A50 45 0 0 1 110 51h-${6 + depth}a${44 - depth} ${39 - depth} 0 0 0 -${88 - depth * 2} 0Z`,
        i === 3 ? '#263349' : paint,
      )
      break
    case 'skirts':
      art = shape(`M6 14l14 9h80l14-9v${19 + depth}L93 ${40 + depth}H27L6 ${33 + depth}Z`)
      art += shape(`M10 32h100L86 ${34 + depth}H34Z`, '#202735')
      break
    case 'compound':
    case 'height':
      art = `<circle cx="60" cy="${28 + i * 3}" r="22" fill="#101722" stroke="#d6e4f0"/><circle cx="60" cy="${28 + i * 3}" r="${key === 'height' ? 15 : [15, 18, 12][i]}" fill="#56677d" stroke="#e3e5ef"/>`
      if (key === 'height') art += shape('M19 56H100', 'none')
      break
    case 'tint':
      art = shape('M15 44 40 13H93L107 44Z', ['#90aabc', '#4d6377', '#121927'][i])
      art += shape('M64 13V44', 'none')
      break
    case 'finish':
      return `<i class="lacquer coat-${i}" style="--paint:${paint}"></i>`
  }
  return `<svg class="part-drawing" viewBox="0 0 120 60" aria-hidden="true">${art || shape('M40 30H80', 'none')}</svg>`
}
