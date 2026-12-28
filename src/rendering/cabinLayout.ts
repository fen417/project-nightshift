import { dimensions, type Model } from '../../shared/catalog'

export type Shape = Model['shape']
export type Face = { x: number; y: number; z: number; w: number; h: number; yaw?: number }

export const baseHeight: Record<Shape, number> = {
  suv: 0.166,
  sport: -0.05,
  hatch: 0.033,
  volf: 0.11,
  verto: 0.132,
  kaddy: 0.15,
  yarix: 0.055,
  gt: -0.017,
  coupe: 0,
  sedan: 0.027,
  fastback: 0.038,
}
// Heights are measured from the ground. The fore-aft coordinate is
// expressed in the chassis frame, before wheelbase scaling.
export const cameraHeights: Record<Shape, [number, number, number]> = {
  coupe: [1.052, -0.233, 1.211],
  fastback: [1.092, -0.261, 1.271],
  yarix: [1.132, -0.279, 1.095],
  volf: [1.207, -0.271, 1.178],
  verto: [1.209, -0.264, 1.10],
  kaddy: [1.237, -0.263, 1.214],
  hatch: [1.09, -0.272, 1.24],
  sedan: [1.09, -0.263, 1.236],
  gt: [1.032, -0.214, 1.179],
  sport: [0.979, -0.178, 1.144],
  suv: [1.23, -0.244, 1.42],
}
export const inspectionEye = { x: -0.035, y: 1.036, z: -0.54 }

export const family = (shape: Shape) => shape === 'volf' || shape === 'verto' || shape === 'yarix' || shape === 'kaddy'

// Screen faces and the lips of their mouldings share a single mounting plane.
// Heights are relative to the dashboard, before the per-model seat adjustment.
export function displays(shape: Shape): { cluster: Face; radio: Face; climate?: Face } {
  const w = dimensions[shape][0]
  const driver = { x: -0.405, y: 0.836, z: 0.414, w: 0.307 / w, h: 0.135 }
  switch (shape) {
    case 'yarix':
      return {
        cluster: { x: -0.007, y: 0.9, z: 0.673, w: 0.293, h: 0.084, yaw: 0.201 },
        radio: { x: 0.013, y: 0.78, z: 0.343, w: 0.094, h: 0.039 },
      }
    case 'volf':
      return {
        cluster: driver,
        radio: { x: 0.015, y: 0.78, z: 0.365, w: 0.144, h: 0.083 },
        climate: { x: 0.015, y: 0.654, z: 0.381, w: 0.191, h: 0.02 },
      }
    case 'kaddy':
      return {
        cluster: { ...driver, y: 0.838, w: 0.316 / w, h: 0.142 },
        radio: { x: 0.006, y: 0.579, z: 0.339, w: 0.152, h: 0.093 },
      }
    case 'verto':
      return {
        cluster: { ...driver, y: 0.828, w: 0.299 / w, h: 0.135 },
        radio: { x: 0.013, y: 0.771, z: 0.336, w: 0.141, h: 0.038 },
        climate: { x: 0.013, y: 0.631, z: 0.318, w: 0.116, h: 0.038 },
      }
    case 'coupe':
      return { cluster: driver, radio: { x: 0.021, y: 0.779, z: 0.357, w: 0.25, h: 0.137, yaw: 0.125 } }
    case 'fastback':
      return { cluster: driver, radio: { x: 0.009, y: 0.747, z: 0.36, w: 0.225, h: 0.121 } }
    case 'gt':
      return { cluster: { ...driver, y: 0.847 }, radio: { x: 0, y: 0.707, z: 0.346, w: 0.256, h: 0.12 } }
    case 'sport':
      return {
        cluster: { ...driver, y: 0.839, z: 0.406, w: 0.344 / w, h: 0.14 },
        radio: { x: 0, y: 0.752, z: 0.343, w: 0.307, h: 0.146 },
      }
    case 'sedan':
      return {
        cluster: { ...driver, y: 0.818, z: 0.409, w: 0.3 / w, h: 0.129 },
        radio: { x: 0, y: 0.832, z: 0.354, w: 0.306, h: 0.152 },
      }
    case 'suv':
      return { cluster: driver, radio: { x: 0.032, y: 0.77, z: 0.376, w: 0.222, h: 0.154 } }
    case 'hatch':
      return { cluster: driver, radio: { x: 0.028, y: 0.821, z: 0.376, w: 0.215, h: 0.123, yaw: 0.053 } }
  }
}

export function steeringPose(shape: Shape) {
  const angle = shape === 'yarix' ? 0.261 : shape === 'verto' || shape === 'suv' ? 0.216 : 0.2
  return { x: -0.405, y: 0.795 + baseHeight[shape], z: 0.212, angle }
}
