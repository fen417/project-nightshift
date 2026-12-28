// Original two-ink transfers in a common 640 × 160 design space. All paths
// stay vector until the preview or the car's own print sheet is painted.
export const printColors = [
  ['#f7fbff', '#25e9db'],
  ['#f9f4e9', '#fe492c'],
  ['#ffebae', '#ff632f'],
  ['#ff704b', '#ffe7c9'],
  ['#eff6ff', '#b6ff38'],
  ['#d7f9ff', '#40a4ff'],
  ['#4382ff', '#edfaff'],
  ['#111725', '#ffcf33'],
  ['#66f0c6', '#ff68a1'],
  ['#ffb633', '#fff3db'],
  ['#f1fafc', '#ff393c'],
  ['#b6fa3a', '#f8fcff'],
  ['#ebf3fd', '#ed404f'],
  ['#d9c7ff', '#9f76fe'],
  ['#fff8db', '#28d6d1'],
  ['#fe6399', '#ffce67'],
  ['#fff0da', '#ff4818'],
  ['#2ecaea', '#defffd'],
  ['#ff94ac', '#fff7d6'],
  ['#ff472c', '#ffb245'],
  ['#baed33', '#ebeef2'],
  ['#7d6cfe', '#5af7e6'],
  ['#4ce6b1', '#fff7ba'],
  ['#f7f5ff', '#2acfd4'],
]
export function drawTemplate(g: CanvasRenderingContext2D, id: number, a: string, b: string) {
  const path = (d: string, c = a) => {
    g.fillStyle = c
    g.fill(new Path2D(d))
  }
  const line = (d: string, w: number, c = a) => {
    g.lineWidth = w
    g.strokeStyle = c
    g.stroke(new Path2D(d))
  }
  const box = (x: number, y: number, w: number, h: number, c = a) => {
    g.fillStyle = c
    g.fillRect(x, y, w, h)
  }
  const dot = (x: number, y: number, r: number, c = a) => {
    g.fillStyle = c
    g.beginPath()
    g.arc(x, y, r, 0, Math.PI * 2)
    g.fill()
  }
  const word = (s: string, x: number, y: number, w: number, h: number, c = a, slant = true) => {
    g.save()
    g.translate(x, y)
    g.transform(1, 0, slant ? -0.19 : 0, 1, 0, 0)
    g.textBaseline = 'middle'
    g.textAlign = 'center'
    g.fillStyle = c
    g.font = '900 ' + h + 'px "Exo 2 Variable",Arial,sans-serif'
    g.scale(w / Math.max(1, g.measureText(s).width), 1)
    g.fillText(s, 0, 0)
    g.restore()
  }
  const checks = (x: number, y: number, n: number, s: number, c = a) => {
    g.save()
    g.translate(x, y)
    g.transform(1, 0, -0.2, 1, 0, 0)
    for (let i = 0; i < n; i++)
      for (let j = 0; j < 3; j++) if ((i + j) % 2 === 0) box(i * s, j * s, s + 0.2, s + 0.2, c)
    g.restore()
  }
  const both = (f: () => void) => {
    f()
    g.save()
    g.translate(640, 0)
    g.scale(-1, 1)
    f()
    g.restore()
  }
  const flare = (x: number, y: number, r: number, c = a) => {
    g.save()
    g.translate(x, y)
    g.scale(r / 12, r / 12)
    path('M0-13 3-3 15 0 3 3 0 13 -3 3 -15 0 -3-3Z', c)
    g.restore()
  }
  g.lineJoin = 'round'
  switch (id) {
    case 0:
      path('M0 126 151 25 269 96 352 59 631 7 358 78 242 146 153 81Z')
      path('M10 142 153 94 238 155 148 117ZM177 12 318 54 267 78Z', b)
      flare(414, 29, 19, b)
      flare(459, 17, 9)
      break
    case 1:
      path('M2 131 165 31H463L424 69H184Z')
      path('M1 151 196 80H408L360 131H189Z', b)
      checks(473, 29, 5, 33)
      break
    case 2:
      dot(148, 76, 64, b)
      path('M1 133 104 29 158 81 226 16 358 135 225 63 161 123 103 76Z')
      word('TOUGE', 465, 65, 273, 90)
      word('P A S S    / /    8 6', 481, 122, 227, 28, b)
      break
    case 3:
      g.save()
      g.beginPath()
      g.arc(320, 80, 78, 0, Math.PI * 2)
      g.clip()
      for (let k = 0; k < 10; k++) box(235, k * 16, 170, 16 - k, a)
      g.restore()
      both(() => {
        for (let i = 0; i < 4; i++)
          line('M12 ' + (42 + i * 19) + ' Q144 ' + (139 + i * 8) + ' 231 ' + (54 + i * 14), 8 - i, b)
      })
      break
    case 4:
      path('M0 103 229 30H279L173 90H244L45 152 130 100Z', b)
      word('TURBO', 438, 75, 347, 111)
      word('L I O R A  •  B O O S T', 410, 134, 302, 25, b)
      break
    case 5:
      for (let i = 0; i < 4; i++) {
        g.save()
        g.translate(25 * i, 34 * i)
        path('M0 9H254L327 27 559 8 298 49 211 25Z', i % 2 ? b : a)
        g.restore()
      }
      break
    case 6:
      path('M0 152 194 9H442L305 71H568L494 128H138Z')
      path('M144 148 459 130 625 5H640L477 155Z M266 65 391 8H556L440 36Z', b)
      break
    case 7:
      path('M28 19H640L600 141H0Z', b)
      checks(67, 32, 5, 32, a)
      word('BLACK FLAG', 418, 83, 340, 84, a)
      break
    case 8:
      for (let i = 0; i < 69; i++) {
        const h = 4 + 64 * Math.pow(Math.abs(Math.sin(i * 0.237) * Math.cos(i * 0.092)), 1.4)
        box(10 + i * 9, 80 - h, 5, 2 * h, i % 9 < 5 ? a : b)
      }
      line('M5 80H635', 3)
      break
    case 9:
      path('M4 132 457 40 419 73 209 108Z M120 148 439 83 416 104Z', b)
      path('M431 76 486 58 519 5 539 48 632 40 547 83 544 132 500 103 415 145 472 88Z')
      flare(588, 119, 16, b)
      flare(346, 40, 15, a)
      break
    case 10:
      both(() => {
        path('M0 66 158 15H223L186 132H27L124 101 201 57Z', b)
        box(27, 143, 156, 7)
      })
      word('27', 320, 85, 195, 166)
      break
    case 11:
      for (let i = 0; i < 5; i++) {
        g.save()
        g.translate(i * 7, i * 10)
        line('M9 112 89 28H194L232 68H315L365 12H603', 5, i === 4 ? b : a)
        dot(9, 112, 6, i === 4 ? b : a)
        dot(603, 12, 6, b)
        g.restore()
      }
      break
    case 12:
      both(() => {
        path('M0 12 237 49 314 136 224 104 163 66 54 55Z M82 72 159 82 215 119 141 106Z')
        path('M117 117 212 133 300 149 194 151Z', b)
      })
      path('M320 114 269 36H371Z', b)
      break
    case 13:
      path('M2 148 190 34 243 75 323 8 418 82 465 45 640 150 458 89 423 128 321 51 238 135 185 83Z')
      path('M255 151 322 69 404 150 325 124Z M59 150 188 96 222 135 180 123Z M448 133 468 105 590 151Z', b)
      break
    case 14:
      both(() => {
        path('M4 133 188 20H369L311 63H213Z')
        path('M0 149 211 82H298L237 119Z', b)
      })
      break
    case 15:
      dot(128, 77, 70, b)
      g.save()
      g.beginPath()
      g.arc(128, 77, 72, 0, 2 * Math.PI)
      g.clip()
      for (let i = 0; i < 9; i++) {
        const y = 67 + Math.sin(17 * i) * 19
        box(55 + i * 17, y, 16, 130, a)
      }
      g.restore()
      word('LIORA', 415, 63, 362, 119)
      word('A F T E R   / /   D A R K', 400, 129, 338, 30, b)
      break
    case 16:
      checks(39, 37, 5, 29, b)
      word('PIT', 298, 82, 193, 143)
      word('STOP', 511, 83, 207, 99, b)
      box(180, 145, 416, 6)
      break
    case 17:
      for (let i = 0; i < 4; i++)
        line(
          'M2 ' +
            (74 + i * 21) +
            ' C208 ' +
            (-98 + i * 23) +
            ' 315 ' +
            (191 + i * 15) +
            ' 637 ' +
            (17 + i * 21),
          12 - i * 2,
          i % 2 ? b : a,
        )
      break
    case 18:
      line('M0 137Q213 129 339 65T640 39M169 116 236 45M330 71 461 118', 8, b)
      for (const [x, y, r] of [
        [104, 97, 25],
        [249, 50, 40],
        [334, 64, 29],
        [458, 113, 34],
        [547, 43, 30],
      ]) {
        g.save()
        g.translate(x, y)
        g.scale(r / 26, r / 26)
        for (let i = 0; i < 5; i++) {
          g.rotate(Math.PI * 0.4)
          path('M0 0Q-21-16-4-26L0-21 5-26Q19-13 0 0')
        }
        dot(0, 0, 5, b)
        g.restore()
      }
      break
    case 19:
      both(() => {
        path('M0 9 117 20 241 99 302 100 231 121 118 82 158 79 81 41 103 58Z')
        path('M124 8 239 33 293 92 187 48Z M139 110 249 137 318 123 289 154Z', b)
      })
      path('M300 138 300 71 277 34 350 8 382 43 337 36 325 64 355 139Z')
      break
    case 20:
      path('M24 12H454L411 147H0Z')
      word('SECTOR', 226, 83, 379, 94, '#101727')
      word('03', 521, 84, 163, 145, b)
      break
    case 21:
      both(() => {
        for (let j = 0; j < 3; j++) {
          g.save()
          g.translate(j * 90, 0)
          path('M3 10H60L129 80 51 150H0L69 80Z', j === 1 ? b : a)
          g.restore()
        }
      })
      break
    case 22:
      line('M13 140Q161 91 123 28C103-4 86 156 226 127S237 12 375 28Q509 43 521 82', 17)
      path('M397 135 504 84 484 27 551 56 634 16 593 99 481 148 541 96Z', b)
      path('M544 73 596 47 578 71Z', '#121626')
      break
    case 23:
      checks(49, 20, 14, 40, a)
      path('M17 149H341L390 11H620L607 42H413L370 158H16Z', b)
      break
  }
}
