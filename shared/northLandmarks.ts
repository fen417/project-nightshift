import { northRoadStart } from './roads'

// The GPS pin is on the drivable centreline. Scenery shares the same station
// and uses side to keep the structure on the correct side of the road.
interface NorthLandmark {
  ri: number
  s: number
  side: -1 | 1
  label: string
  detail: string
}
export const northLandmarks: NorthLandmark[] = [
  {
    ri: northRoadStart + 3,
    s: 230,
    side: -1,
    label: 'Лесопилка',
    detail: 'У штабелей брёвен начинается дорога к петлям лесника.',
  },
  {
    ri: northRoadStart + 1,
    s: 450,
    side: 1,
    label: 'Пожарная вышка',
    detail: 'Самая северная часть бора. Длинные прямые на гребне ведут к горным перевалам.',
  },
  {
    ri: northRoadStart + 9,
    s: 400,
    side: 1,
    label: 'Горный приют',
    detail: 'К приюту на восточном склоне ведёт узкая дорога с крутыми поворотами.',
  },
]
