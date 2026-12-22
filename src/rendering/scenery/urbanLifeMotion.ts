// SIMD-friendly vertex treatment for a small number of city props. No custom texture, draw, or per-prop frame update.
// Ordinary batches never enter the branch. Raw marker 70 becomes 102 in visible streamed chunks.
export const cityLifeVertex = `
if(C.a>102.5&&C.a<103.5&&uv.y< -8192.){
  vec2 centre=vec2(uv.x,uv.y+16384.);
  float t=mod(time*.51,6.2831853);
  p.xz=centre+mat2(cos(t),sin(t),-sin(t),cos(t))*(p.xz-centre);
  C.a=32.;
}
if (C.a > 101.5 && C.a < 102.5 && (uv.y > 8191. || uv.y < -8191.)) {
  if (uv.y > 16383.) {
    // Lift heights have a few seconds of dwell on both landings; x is a small per-building phase.
    float level = smoothstep(.19,.81,.5-.5*cos(time*.235+uv.x));
    p.y += 6.48*level;
    C.a = uv.y > 16385.5 ? 34. : 32.;
  } else if (uv.y > 8191.) {
    // An electromechanical split sign cycles between fixed columns instead of strobing the whole street.
    float phase = mod(time*.13+uv.x,3.);
    float d = abs(phase-(uv.y-8192.));
    float weight = 1.-smoothstep(.30,.75,min(d,3.-d));
    C.rgb *= .19+.81*weight;
    C.a = 34.;
  } else {
    // Horizontal roof fan. The flat rotating blades retain world-up lighting normals.
    float theta=mod(time*(1.72+fract(uv.x*.031)*.7),6.2831853);
    vec2 pivot=vec2(uv.x,uv.y+16384.); vec2 v=p.xz-pivot;
    p.xz=pivot+mat2(cos(theta),sin(theta),-sin(theta),cos(theta))*v;
    C.a=32.;
  }
}
`
