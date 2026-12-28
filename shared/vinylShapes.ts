// Shared, original vector motifs for the garage's live swatches and conforming
// body decals. The renderer clips each convex piece against the actual painted
// GLB triangles, so no rectangular sticker planes cover tyres or glass.
export type MarkPoint = [number, number]
type Polygon = MarkPoint[]
const rect = (x: number, y: number, w: number, h: number): Polygon => [
  [x, y],
  [x + w, y],
  [x + w, y + h],
  [x, y + h],
]
const diamond = (x: number, y: number, w: number, h: number): Polygon => [
  [x - w, y],
  [x, y - h],
  [x + w, y],
  [x, y + h],
]
const hex = (x: number, y: number, r: number, ry: number): Polygon =>
  Array.from({ length: 6 }, (_, i) => [
    x + r * Math.cos((i * Math.PI) / 3),
    y + ry * Math.sin((i * Math.PI) / 3),
  ])
const stripe = (a: MarkPoint, b: MarkPoint, t: number): Polygon => {
  const dx = b[0] - a[0],
    dy = b[1] - a[1],
    d = Math.hypot(dx, dy)
  const ox = (-dy / d) * t,
    oy = (dx / d) * t
  return [
    [a[0] - ox, a[1] - oy],
    [b[0] - ox, b[1] - oy],
    [b[0] + ox, b[1] + oy],
    [a[0] + ox, a[1] + oy],
  ]
}

// Coordinates in metres, matching the two rising lines in velis.py.
export function velisRibbon(j: number, t: number, edge: number): MarkPoint {
  return [0.886 - 1.79 * t, 0.347 + 0.337 * t ** 1.76 + 0.071 * j + (0.054 - 0.02 * j) * edge * Math.min(1, 6 * t)]
}

// Door scallop in ion.py, stopping just short of the side intake.
export function ionRibbon(j: number, t: number, edge: number): MarkPoint {
  return [0.826 - 1.179 * t, 0.234 + 0.303 * t ** 1.45 + 0.066 * j + (0.052 - 0.021 * j) * edge * Math.min(1, 5 * t)]
}

// The two sweeps rise across both doors, stopping before the LX rear arch.
export function oriaRibbon(j: number, t: number, edge: number): MarkPoint {
  return [0.916 - 1.831 * t, 0.342 + 0.299 * t ** 2.35 + 0.071 * j + (0.054 - 0.031 * j) * edge * Math.min(1, 6 * t)]
}

// Split each taper and curve into convex pieces for the editor.
function ribbons(line: typeof velisRibbon, z0: number, y0: number, scale: number): Polygon[] {
  const result: Polygon[] = []
  for (const j of [0, 1]) {
    const at = (t: number, edge: number): MarkPoint => {
      const [z, y] = line(j, t, edge)
      return [(z - z0) / (0.59 * scale), (y - y0) / (0.115 * scale)]
    }
    for (let i = 0; i < 12; i++) {
      const a = i / 12, b = (i + 1) / 12
      const poly = [at(a, 0), at(b, 0), at(b, 1)]
      if (i) poly.push(at(a, 1))
      result.push(poly)
    }
  }
  return result
}

export const vinylMotifs: { name: string; polygons: Polygon[] }[] = [
  // Do not reorder or modify IDs 0–3; they are saved in 0.29 and older careers.
  {
    name: 'Лента',
    polygons: [
      [
        [-1, -0.29],
        [0.7, -0.29],
        [1, 0.29],
        [-0.72, 0.29],
      ],
    ],
  },
  {
    name: 'Шеврон',
    polygons: [
      [
        [-1, -0.76],
        [-0.14, -0.76],
        [0.54, 0],
        [-0.32, 0],
      ],
      [
        [-0.32, 0],
        [0.54, 0],
        [-0.14, 0.76],
        [-1, 0.76],
      ],
    ],
  },
  {
    name: 'Три штриха',
    polygons: Array.from({ length: 3 }, (_, i) => {
      const x = -0.95 + i * 0.62
      return [
        [x, -0.9],
        [x + 0.3, -0.9],
        [x + 0.65, 0.9],
        [x + 0.35, 0.9],
      ]
    }),
  },
  {
    name: 'Молния',
    polygons: [
      [
        [-1, -0.12],
        [-0.17, 0.78],
        [0.07, 0.22],
        [-0.12, -0.2],
      ],
      [
        [-0.12, -0.2],
        [0.07, 0.22],
        [0.98, 0.49],
        [0.18, -0.66],
      ],
    ],
  },
  { name: 'Двойная полоса', polygons: [rect(-1, -0.51, 2, 0.28), rect(-1, 0.23, 2, 0.28)] },
  {
    name: 'Шахматы',
    polygons: Array.from({ length: 8 }, (_, i) => {
      const j = i % 4,
        row = Math.floor(i / 4)
      return rect(-1 + j * 0.5 + (row % 2) * 0.25, -0.62 + row * 0.68, 0.24, 0.6)
    }),
  },
  {
    name: 'Осколки',
    polygons: [
      [
        [-1, -0.65],
        [-0.19, -0.7],
        [-0.52, 0.74],
      ],
      [
        [-0.34, 0.69],
        [0.27, 0.43],
        [0.1, -0.74],
      ],
      [
        [0.21, -0.68],
        [1, -0.24],
        [0.57, 0.76],
      ],
    ],
  },
  {
    name: 'Киберлинии',
    polygons: [
      rect(-0.98, -0.1, 0.6, 0.2),
      stripe([-0.38, 0], [-0.12, 0.62], 0.075),
      rect(-0.12, 0.545, 1, 0.15),
      rect(-0.78, -0.73, 0.67, 0.15),
      stripe([-0.11, -0.655], [0.19, -0.15], 0.075),
      rect(0.19, -0.225, 0.77, 0.15),
      diamond(0.9, 0.62, 0.1, 0.2),
      diamond(-0.83, -0.655, 0.12, 0.19),
    ],
  },
  {
    name: 'Пламя',
    polygons: [
      [
        [-1, -0.5],
        [-0.38, -0.57],
        [0.4, 0.62],
        [-0.52, 0.06],
      ],
      [
        [-0.42, -0.72],
        [0.26, -0.66],
        [0.98, 0.86],
        [0.14, -0.05],
      ],
      [
        [-0.93, 0.3],
        [-0.5, 0.84],
        [0.05, 0.9],
        [-0.35, 0.38],
      ],
    ],
  },
  {
    name: 'Волна',
    polygons: [
      stripe([-0.98, -0.2], [-0.57, 0.52], 0.11),
      stripe([-0.57, 0.52], [-0.12, 0.17], 0.11),
      stripe([-0.12, 0.17], [0.35, -0.52], 0.11),
      stripe([0.35, -0.52], [0.98, 0.2], 0.11),
      stripe([-0.98, -0.73], [-0.57, -0.1], 0.07),
      stripe([-0.57, -0.1], [-0.12, -0.47], 0.07),
    ],
  },
  {
    name: 'Крылья',
    polygons: [
      [
        [-1, 0.77],
        [-0.25, 0.29],
        [-0.05, -0.1],
        [-0.8, 0.19],
      ],
      [
        [-1, 0.16],
        [-0.42, -0.14],
        [-0.05, -0.65],
        [-0.74, -0.49],
      ],
      [
        [1, 0.77],
        [0.25, 0.29],
        [0.05, -0.1],
        [0.8, 0.19],
      ],
      [
        [1, 0.16],
        [0.42, -0.14],
        [0.05, -0.65],
        [0.74, -0.49],
      ],
      diamond(0, -0.13, 0.19, 0.6),
    ],
  },
  {
    name: 'Шестигранники',
    polygons: [hex(-0.65, 0, 0.31, 0.72), hex(0, 0, 0.29, 0.72), hex(0.65, 0, 0.31, 0.72)],
  },
  {
    name: 'Пиксели',
    polygons: [
      rect(-1, -0.78, 0.24, 1.56),
      rect(-0.72, -0.52, 0.24, 1.04),
      rect(-0.44, -0.26, 0.24, 0.52),
      rect(-0.16, -0.52, 0.24, 1.04),
      rect(0.12, -0.26, 0.24, 0.52),
      rect(0.4, -0.52, 0.24, 1.04),
      rect(0.68, -0.13, 0.3, 0.26),
    ],
  },
  {
    name: 'Комета',
    polygons: [
      [
        [-0.99, -0.18],
        [0.1, -0.54],
        [0.62, -0.31],
        [0.2, 0.06],
      ],
      [
        [-0.85, 0.67],
        [0.54, 0.32],
        [0.2, 0.54],
      ],
      diamond(0.73, 0.13, 0.27, 0.7),
    ],
  },
  {
    name: 'Клыки',
    polygons: [
      [
        [-1, 0.71],
        [-0.52, -0.77],
        [-0.31, 0.62],
      ],
      [
        [-0.39, 0.69],
        [0.05, -0.79],
        [0.28, 0.56],
      ],
      [
        [0.22, 0.68],
        [0.78, -0.79],
        [0.96, 0.54],
      ],
    ],
  },
  {
    name: 'Горный хребет',
    polygons: [
      stripe([-0.96, -0.49], [-0.59, 0.55], 0.085),
      stripe([-0.59, 0.55], [-0.29, -0.12], 0.085),
      stripe([-0.29, -0.12], [0.13, 0.72], 0.085),
      stripe([0.13, 0.72], [0.45, -0.18], 0.085),
      stripe([0.45, -0.18], [0.69, 0.48], 0.085),
      stripe([0.69, 0.48], [0.97, -0.51], 0.085),
      rect(-0.91, -0.84, 1.82, 0.12),
    ],
  },
  // 0.33: geometric racing artwork. Every piece is convex and conforms to
  // the painted triangles; no full-plane artwork or transparent overhangs.
  {
    name: 'Пульс',
    polygons: [
      stripe([-0.98, 0], [-0.63, 0], 0.055),
      stripe([-0.63, 0], [-0.36, 0.68], 0.065),
      stripe([-0.36, 0.68], [-0.1, -0.67], 0.065),
      stripe([-0.1, -0.67], [0.14, 0.3], 0.065),
      stripe([0.14, 0.3], [0.42, 0], 0.065),
      stripe([0.42, 0], [0.98, 0], 0.055),
    ],
  },
  {
    name: 'Гоночные ламели',
    polygons: Array.from({ length: 6 }, (_, i) => [
      [-0.98 + i * 0.3, -0.7],
      [-0.77 + i * 0.3, -0.7],
      [-0.5 + i * 0.3, 0.7],
      [-0.71 + i * 0.3, 0.7],
    ]),
  },
  {
    name: 'Пит-лейн',
    polygons: [
      rect(-0.99, -0.45, 0.58, 0.7),
      rect(-0.33, -0.45, 0.18, 0.7),
      rect(-0.07, -0.45, 1.05, 0.15),
      rect(-0.07, 0.1, 1.05, 0.15),
      rect(-0.99, 0.32, 1.98, 0.14),
    ],
  },
  {
    name: 'Восход',
    polygons: [
      ...Array.from({ length: 8 }, (_, i) =>
        stripe(
          [0.38 * Math.cos((i * Math.PI) / 8), 0.38 * Math.sin((i * Math.PI) / 8)],
          [0.9 * Math.cos((i * Math.PI) / 8), 0.9 * Math.sin((i * Math.PI) / 8)],
          0.045,
        ),
      ),
      ...Array.from({ length: 5 }, (_, i) => rect(-0.84 + i * 0.08, -0.1 - i * 0.13, 1.68 - i * 0.16, 0.06)),
    ],
  },
  {
    name: 'Сакура',
    polygons: [
      ...Array.from({ length: 5 }, (_, i) => {
        const a = (i * Math.PI * 2) / 5
        return diamond(0.57 * Math.cos(a), 0.57 * Math.sin(a), 0.23, 0.29)
      }),
      diamond(0, 0, 0.23, 0.23),
    ],
  },
  {
    name: 'Тори',
    polygons: [
      rect(-0.82, -0.67, 1.64, 0.12),
      rect(-0.65, -0.37, 1.3, 0.14),
      stripe([-0.5, -0.56], [-0.59, 0.78], 0.075),
      stripe([0.5, -0.56], [0.59, 0.78], 0.075),
      rect(-0.07, -0.58, 0.14, 0.23),
    ],
  },
  {
    name: 'Горный серпантин',
    polygons: [
      stripe([-0.91, -0.67], [-0.4, -0.67], 0.15),
      stripe([-0.4, -0.67], [0.42, -0.1], 0.15),
      stripe([0.42, -0.1], [-0.27, 0.34], 0.15),
      stripe([-0.27, 0.34], [0.42, 0.7], 0.15),
      stripe([0.42, 0.7], [0.95, 0.7], 0.15),
    ],
  },
  {
    name: 'Водоворот',
    polygons: Array.from({ length: 8 }, (_, i) => {
      const a = (i * Math.PI) / 4
      return [
        [0.38 * Math.cos(a), 0.38 * Math.sin(a)],
        [0.9 * Math.cos(a + 0.14), 0.9 * Math.sin(a + 0.14)],
        [0.89 * Math.cos(a + 0.52), 0.89 * Math.sin(a + 0.52)],
        [0.56 * Math.cos(a + 0.72), 0.56 * Math.sin(a + 0.72)],
      ]
    }),
  },
  {
    name: 'Рентген',
    polygons: [
      stripe([-0.87, -0.76], [0.87, 0.76], 0.12),
      stripe([0.87, -0.76], [-0.87, 0.76], 0.12),
      diamond(0, 0, 0.25, 0.28),
    ],
  },
  {
    name: 'Треугольники',
    polygons: [
      [
        [-0.98, -0.8],
        [-0.12, -0.8],
        [-0.55, 0.55],
      ],
      [
        [-0.4, 0.8],
        [0.4, 0.8],
        [0, -0.55],
      ],
      [
        [0.12, -0.8],
        [0.98, -0.8],
        [0.55, 0.55],
      ],
    ],
  },
  {
    name: 'Компас',
    polygons: [
      [
        [0, -0.98],
        [0.2, -0.2],
        [-0.2, -0.2],
      ],
      [
        [0.98, 0],
        [0.2, 0.2],
        [0.2, -0.2],
      ],
      [
        [0, 0.98],
        [-0.2, 0.2],
        [0.2, 0.2],
      ],
      [
        [-0.98, 0],
        [-0.2, -0.2],
        [-0.2, 0.2],
      ],
      diamond(0, 0, 0.15, 0.15),
    ],
  },
  {
    name: 'Кольцо трассы',
    polygons: Array.from({ length: 12 }, (_, i) => {
      const a = (i * Math.PI) / 6,
        b = ((i + 1) * Math.PI) / 6
      return [
        [0.96 * Math.cos(a), 0.82 * Math.sin(a)],
        [0.96 * Math.cos(b), 0.82 * Math.sin(b)],
        [0.74 * Math.cos(b), 0.6 * Math.sin(b)],
        [0.74 * Math.cos(a), 0.6 * Math.sin(a)],
      ]
    }),
  },
  {
    name: 'Каскад',
    polygons: Array.from({ length: 5 }, (_, i) =>
      rect(-0.99 + i * 0.19, -0.78 + i * 0.3, 1.98 - i * 0.36, 0.17),
    ),
  },
  {
    name: 'Сплит',
    polygons: [
      [
        [-0.98, -0.8],
        [0.98, -0.8],
        [0.54, -0.1],
        [-0.98, 0.2],
      ],
      [
        [-0.98, 0.31],
        [0.58, 0.05],
        [0.98, 0.8],
        [-0.98, 0.8],
      ],
    ],
  },
  {
    name: 'Шахматный флаг',
    polygons: Array.from({ length: 12 }, (_, i) => {
      const c = i % 4,
        r = Math.floor(i / 4)
      return rect(-0.95 + c * 0.46 + (r % 2) * 0.2, -0.83 + r * 0.58, 0.19, 0.49)
    }),
  },
  {
    name: 'Драконьи чешуйки',
    polygons: Array.from({ length: 10 }, (_, i) =>
      diamond(-0.83 + (i % 5) * 0.41, -0.39 + Math.floor(i / 5) * 0.78, 0.16, 0.31),
    ),
  },
  {
    name: 'Крыло GT',
    polygons: [
      [
        [-0.99, -0.67],
        [0.0, -0.42],
        [0.98, -0.06],
        [0.15, 0.04],
      ],
      [
        [-0.99, 0.67],
        [0, 0.42],
        [0.98, 0.06],
        [0.15, -0.04],
      ],
      [
        [-0.97, -0.32],
        [-0.1, -0.15],
        [-0.1, 0.15],
        [-0.97, 0.32],
      ],
    ],
  },
  {
    name: 'Когти',
    polygons: [
      [
        [-0.99, -0.9],
        [-0.6, -0.65],
        [-0.22, 0.9],
        [-0.61, 0.35],
      ],
      [
        [-0.43, -0.9],
        [-0.04, -0.65],
        [0.34, 0.9],
        [-0.05, 0.35],
      ],
      [
        [0.13, -0.9],
        [0.52, -0.65],
        [0.9, 0.9],
        [0.51, 0.35],
      ],
    ],
  },
  {
    name: 'Диффузор',
    polygons: [
      rect(-0.97, -0.76, 1.94, 0.12),
      rect(-0.97, 0.64, 1.94, 0.12),
      ...Array.from({ length: 7 }, (_, i) => rect(-0.91 + i * 0.28, -0.58, 0.11, 1.16)),
    ],
  },
  {
    name: 'Сканер',
    polygons: [
      ...Array.from({ length: 7 }, (_, i) => rect(-0.95, -0.87 + i * 0.27, 1.9 - i * 0.13, 0.09)),
      diamond(0.81, 0.71, 0.18, 0.17),
    ],
  },
  {
    name: 'Зигзаг',
    polygons: [
      stripe([-0.9, 0.65], [-0.9, -0.63], 0.075),
      stripe([-0.9, -0.63], [0.0, 0.63], 0.075),
      stripe([0.0, 0.63], [0.0, -0.63], 0.075),
      stripe([0.0, -0.63], [0.9, 0.63], 0.075),
      stripe([0.9, 0.63], [0.9, -0.65], 0.075),
    ],
  },
  {
    name: 'Гранёная звезда',
    polygons: Array.from({ length: 5 }, (_, i) => {
      const a = (i * Math.PI * 2) / 5 - Math.PI / 2
      return [
        [0, 0],
        [0.96 * Math.cos(a), 0.96 * Math.sin(a)],
        [0.42 * Math.cos(a + 0.62), 0.42 * Math.sin(a + 0.62)],
      ]
    }),
  },
  {
    name: 'Искры',
    polygons: [
      diamond(-0.72, -0.54, 0.2, 0.29),
      diamond(-0.25, 0.35, 0.3, 0.55),
      diamond(0.32, -0.46, 0.28, 0.4),
      diamond(0.8, 0.55, 0.19, 0.3),
    ],
  },
  {
    name: 'Лестница',
    polygons: [
      ...Array.from({ length: 5 }, (_, i) => rect(-0.96 + i * 0.21, -0.75 + i * 0.33, 1.0, 0.13)),
      rect(-0.96, -0.75, 0.12, 0.7),
      rect(0.83, 0.2, 0.12, 0.5),
    ],
  },
  {
    name: 'Бриз',
    polygons: [
      stripe([-0.93, -0.52], [0.68, -0.52], 0.07),
      stripe([0.68, -0.52], [0.93, -0.18], 0.07),
      stripe([-0.93, -0.1], [0.48, -0.1], 0.07),
      stripe([0.48, -0.1], [0.76, 0.26], 0.07),
      stripe([-0.93, 0.32], [0.25, 0.32], 0.07),
      stripe([0.25, 0.32], [0.53, 0.62], 0.07),
    ],
  },
  {
    name: 'Корд',
    polygons: [
      ...Array.from({ length: 5 }, (_, i) =>
        stripe([-0.94, -0.8 + i * 0.39], [0.94, -0.65 + i * 0.39], 0.05),
      ),
      ...Array.from({ length: 4 }, (_, i) =>
        stripe([-0.65 + i * 0.42, -0.95], [-0.48 + i * 0.42, 0.95], 0.045),
      ),
    ],
  },
  {
    name: 'Скользящий след',
    polygons: [
      [
        [-0.99, -0.58],
        [0.52, -0.47],
        [0.99, -0.03],
      ],
      [
        [-0.99, -0.58],
        [0.99, -0.03],
        [0.01, -0.22],
      ],
      [
        [-0.99, 0.02],
        [0.99, 0.03],
        [0.52, 0.47],
      ],
      [
        [-0.99, 0.24],
        [0.73, 0.73],
        [-0.7, 0.75],
      ],
    ],
  },
  {
    name: 'Апекс',
    polygons: [
      [
        [-0.99, 0.72],
        [-0.27, -0.82],
        [0.02, -0.27],
        [-0.45, 0.72],
      ],
      [
        [-0.27, -0.82],
        [0.3, -0.82],
        [0.99, 0.72],
        [0.47, 0.72],
      ],
      rect(-0.27, 0.4, 0.54, 0.15),
    ],
  },
  {
    name: 'Ленты Sora',
    // Convex slices of both curved ribbons and the return behind the arch.
    // The editor clips each slice to the selected door and quarter panel.
    polygons: [
      [[0.998, -0.744], [0.445, -0.179], [0.445, -0.057]],
      [[0.445, -0.179], [0.077, 0.161], [0.077, 0.364], [0.445, -0.057]],
      [[0.077, 0.161], [-0.122, 0.322], [-0.122, 0.569], [0.077, 0.364]],
      [[-0.122, 0.322], [-0.298, 0.447], [-0.298, 0.733], [-0.122, 0.569]],
      [[-0.298, 0.447], [-0.363, 0.696], [-0.363, 0.79], [-0.298, 0.733]],
      [[-0.363, 0.696], [-0.446, 0.858], [-0.363, 0.79]],
      [[0.998, -0.79], [0.445, -0.431], [0.445, -0.306]],
      [[0.445, -0.431], [0.077, -0.23], [0.077, -0.022], [0.445, -0.306]],
      [[0.077, -0.23], [-0.122, -0.143], [-0.122, 0.11], [0.077, -0.022]],
      [[-0.122, -0.143], [-0.225, -0.106], [-0.256, 0.187], [-0.122, 0.11]],
      [[-0.879, 0.295], [-0.775, 0.106], [-0.741, 0.344], [-0.879, 0.503]],
      [[-0.997, 0.59], [-0.879, 0.295], [-0.879, 0.503]],
    ],
  },
  { name: 'Ленты Velis GT', polygons: ribbons(velisRibbon, -0.005 * 1.75, 0.131 + 0.48 * (0.894 - 0.131) + 0.217 * 0.325, 1.96) },
  { name: 'Ленты Ion Z10', polygons: ribbons(ionRibbon, 0.135 * 1.75, 0.117 + 0.48 * (0.796 - 0.117) - 0.026 * 0.325, 1.8) },
  { name: 'Ленты Oria LX', polygons: ribbons(oriaRibbon, 0, 0.163 + 0.48 * (0.913 - 0.163) + 0.049 * 0.325, 1.88) },
]
