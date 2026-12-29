// One boundary shared by the district display, street furniture, ambience,
// overview and mini-map. Neighbours use the very same vertices in reverse.
type XY = [number, number]
const hub: XY = [217, 6]
const north: XY[] = [
  [244, 102],
  [185, 198],
  [248, 312],
  [253, 372],
  [163, 396],
  [-98, 349],
  [-205, 362],
  [-312, 416],
  [-468, 407],
  [-620, 450],
  [-773, 766],
  [-920, 1044],
  [-1238, 1150],
]
const east: XY[] = [
  [352, -7],
  [466, 61],
  [594, 125],
  [615, 216],
  [566, 313],
  [471, 387],
  [467, 476],
  [630, 630],
  [832, 844],
  [915, 1129],
  [936, 1575],
]
const south: XY[] = [
  [314, -122],
  [337, -217],
  [369, -288],
  [455, -355],
  [524, -448],
  [860, -641],
  [1135, -932],
  [1174, -1163],
  [1370, -1490],
]
const west: XY[] = [
  [154, -117],
  [74, -143],
  [3, -119],
  [-104, -118],
  [-212, -145],
  [-339, -198],
  [-485, -194],
  [-620, -368],
  [-865, -673],
  [-1089, -852],
  [-1310, -900],
]
const back = (line: XY[]) => line.slice().reverse()
export const boundaries: XY[][] = [
  [hub, ...north, [-1284, 772], [-1298, 328], [-1263, -324], ...back(west)],
  [
    hub,
    ...east,
    [1190, 1640],
    [1394, 1928],
    [1460, 2440],
    [1410, 2890],
    [1316, 3280],
    [730, 3400],
    [245, 3350],
    [-225, 3420],
    [-887, 3320],
    [-1250, 3150],
    [-1320, 2450],
    [-1210, 1670],
    [-1104, 1290],
    ...back(north),
  ],
  [
    hub,
    ...south,
    [1540, -1246],
    [1696, -905],
    [1720, -356],
    [1708, 416],
    [1664, 1050],
    [1360, 1385],
    [1175, 1455],
    ...back(east),
  ],
  [
    hub,
    ...west,
    [-1467, -1109],
    [-1498, -1480],
    [-1490, -1811],
    [-1195, -1850],
    [-661, -1816],
    [-491, -1715],
    [-395, -1455],
    [304, -1466],
    [845, -1410],
    [1190, -1470],
    ...back(south),
  ],
]
export function districtFor({ x, z }: { x: number; z: number }) {
  for (const [area, line] of boundaries.entries()) {
    let inside = false
    for (let i = 0, j = line.length - 1; i < line.length; j = i++) {
      const [ax, az] = line[i],
        [bx, bz] = line[j]
      if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) inside = !inside
    }
    if (inside) return area
  }
  // Background buildings, water and the hills past the driveable city.
  return z > 1575 ? 1 : z < -120 ? 3 : x > 452 ? 2 : z > 353 ? 1 : 0
}
