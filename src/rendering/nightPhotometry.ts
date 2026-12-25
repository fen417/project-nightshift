// Negative values are tags only in the CPU emitter tables. The absolute value
// fits in 24 bits, including after copying to a Float32Array. Authored neon,
// signs, traffic signals and emergency lights never use this tag.
export const roadLuminaire = (rgb: number) => -(rgb + 1)
export function lampColour(encoded: number, photo: boolean) {
  if (encoded >= 0) return encoded
  const rgb = -1 - encoded
  if (!photo) return rgb
  const cool = Math.min(1, Math.max(0, ((rgb & 255) / 255 - .69) * 3.25))
  const g = Math.round(255 * (.667 + .227 * cool))
  const b = Math.round(255 * (.361 + .421 * cool))
  return 0xff0000 + (g << 8) + b
}
export const photometricFixtures = `
#ifdef NIGHTSHIFT_REMASTER
// Display-referred 2900K sodium / 4300K composite corresponding to lampColour.
// Full source radiance, halo and ground pool all inherit a road fixture tag;
// no hue identification on general city surfaces or emissive signs.
vec3 bulbSpectrum(vec3 source) {
 float cool=clamp((source.b-.69)*3.25,0.,1.);
 return vec3(1.,.667+.227*cool,.361+.421*cool);
}
#endif
`
