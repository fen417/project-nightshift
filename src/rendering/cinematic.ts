// Display-referred contract: NIGHTSHIFT's geometry shaders write quasi-sRGB
// values (including HDR values above 1). Do not apply a second gamma encode
// or a scene-linear ACES curve to them. This smooth shoulder retains local
// lighting detail and balances the near-black toe without lifting black.
const knee = 0.50
const ceiling = 0.985
const toeGain = 0.18
const toeSlope = 6.5
export function filmPeak(value: number) {
  const p = Math.max(0, value)
  const x = p * (1 + toeGain * Math.exp(-p * toeSlope))
  const h = Math.max(0, x - knee)
  return Math.min(x, knee) + h / (1 + h / (ceiling - knee))
}

export const nightFilm = `
vec3 streetFilm(vec3 c, float warmth, float edge, float gain){
  // Near-neutral shadows take the local sky's cast, while saturated paint,
  // signs, traffic signals and headlamp cut-offs retain their identity.
  float l=dot(c,vec3(.2126,.7152,.0722));
  float lo=smoothstep(.011,.094,l)*(1.-smoothstep(.23,.53,l));
  float hi=smoothstep(.25,.79,l);
  float neutral=1.-smoothstep(.07,.48,max(c.r,max(c.g,c.b))-min(c.r,min(c.g,c.b)));
  vec3 balance=vec3(-.021+.057*warmth,.006,.040-.058*warmth)*lo+
               vec3(.022+.037*warmth,.006,-.015-.037*warmth)*hi;
  c=max(vec3(0.),c*(1.+balance*neutral)*gain*(1.02-.32*edge));
  float peak=max(.00001,max(c.r,max(c.g,c.b)));
  float x=peak*(1.+${toeGain}*exp(-peak*${toeSlope}));
  float h=max(0.,x-${knee.toFixed(2)});
  float mapped=min(x,${knee.toFixed(2)})+h/(1.+h/${(ceiling-knee).toFixed(3)});
  return c*(mapped/peak);
}
`

const unit = (x: number) => Math.min(1, Math.max(0, x))
const smooth = (x: number) => {
  const t = unit(x)
  return t * t * (3 - 2 * t)
}
export const damping = (rate: number, dt: number) => -Math.expm1(-rate * Math.min(0.25, Math.max(0, dt)))

// Exposure is derived from scene context, not a read-back of the rendered
// frame; a flash, passing headlight, or packet arrival cannot pump the gain.
export function streetExposure(tunnel: number, fog: number, warmth: number) {
  return 1.075 + 0.105 * unit(tunnel) - 0.012 * unit(fog) + 0.018 * Math.max(-1, Math.min(1, warmth))
}

// The damped rig never accumulates positional error: the camera's offset is
// always measured from the current, interpolated vehicle pose. Only heading,
// relative longitudinal travel, and framing/FOV ease into their speed targets.
export function chaseIntent(speed: number, acceleration: number, boost: number) {
  const motion = smooth((Math.abs(speed) - 8) / 66)
  const push = Math.tanh(acceleration / 6)
  return {
    follow: 1 - .435 * motion,
    yawLag: .24 - .09 * motion,
    // Pull back slightly on throttle, settle nearer on the brakes.
    travel: .46 * motion + .56 * push + .11 * unit(boost),
    height: -.20 * motion,
    gaze: 10 + 4.5 * motion,
  }
}

// The peripheral travel is expressed in fractions of the shorter image
// dimension, not milliseconds-per-frame. Reproject when the existing depth
// buffer is present; never use a stale camera after a cut/resize/frame stall.
export const shutterValid = (dt: number) => dt > 0 && dt <= .14
