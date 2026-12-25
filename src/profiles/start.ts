import { wantedVehicle } from '../policeCareer'
import { models, stock } from '../../shared/catalog'
import { fresh, isDifficulty, safeName, type Profile } from './codec'

// The first car is a sponsor's grant, not a cash voucher. Subsequent cars
// still use showroom prices. Never issue a second grant to a returning pilot.
export const starterCars = [7, 8, 9] as const
export const levels = ['Новичок', 'Обычный', 'Эксперт'] as const
export const starterFunds = fresh().credits
export const freshGuest = (): Profile => ({
  ...fresh(),
  car: starterCars[0],
  cars: [stock(starterCars[0])],
  careerPending: true,
})

// Legacy registered pilots already selected a name at career registration.
// New guests, including old unnamed free-drive saves, get one short identity
// screen. A player may deliberately choose the default name and not be asked again.
export const needsDriverName = (p: Profile) =>
  !!p.careerPending && !p.nameChosen && (!safeName(p.name) || p.name === fresh().name)
export function chooseDriverName(p: Profile, value: unknown) {
  const clean = safeName(value)
  if (!clean) return false
  p.name = clean
  p.nameChosen = true
  return true
}

export function hasGuestGarage(p: Profile) {
  return (
    p.credits !== starterFunds ||
    p.rep !== 0 ||
    p.races !== 0 ||
    p.wanted > 0 ||
    !!p.police ||
    !!p.policeMilestones ||
    p.wins.length > 0 ||
    p.jobs.length > 0 ||
    p.cars.length !== 1 ||
    p.car !== starterCars[0] ||
    // Scratching the free-drive loaner is not a purchase and must not
    // silently remove the starter choice. Keep its wear if the player keeps it.
    JSON.stringify(p.cars[0]) !== JSON.stringify({ ...stock(starterCars[0]), wear: p.cars[0]?.wear })
  )
}
export function startChoices(guest?: Profile): readonly number[] {
  const owner = guest && wantedVehicle(guest)
  if (owner !== undefined && guest?.cars.some((c) => c.id === owner)) return [owner]
  return guest && hasGuestGarage(guest) ? guest.cars.map((c) => c.id) : starterCars
}
export function registerDriver(
  name: string,
  difficulty: number,
  car: number,
  guest?: Profile,
): Profile | null {
  const clean = safeName(name)
  if (
    !clean ||
    !isDifficulty(difficulty) ||
    !models[car] ||
    (guest && !guest.careerPending) ||
    !startChoices(guest).includes(car)
  )
    return null
  const p = guest ? structuredClone(guest) : fresh()
  if (!guest || (!hasGuestGarage(guest) && car !== guest.car)) p.cars = [stock(car)]
  p.name = clean
  p.nameChosen = true
  p.difficulty = difficulty
  p.car = car
  delete p.careerPending
  return p
}
