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
]
