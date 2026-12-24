/** Pure geometry mirror of the six clip planes used by the GLSL below.
 * Points are in lamp-local metres: x across the car, y above the lamps,
 * z ahead of the bumper. The eye ray ends at the opaque fragment. */
type XYZ = readonly [number, number, number]
export function headlightSegment(eye: XYZ, ray: XYZ, distance: number, halfTrack: number, pitch: number) {
  let begin = 0, end = Math.min(80, distance)
  const [x, y, z] = eye, [dx, dy, dz] = ray
  const side = halfTrack + .44
  const planes = [
    [z - .45, dz], [32 - z, -dz],
    [side + .30 * z - x, .30 * dz - dx],
    [side + .30 * z + x, .30 * dz + dx],
    [.20 + (pitch + .11) * z - y, (pitch + .11) * dz - dy],
    [.95 + y - (pitch - .16) * z, dy - (pitch - .16) * dz],
  ]
  for (const [a, b] of planes) {
    if (Math.abs(b) < .00001) {
      if (a < 0) return null
    } else if (b > 0) begin = Math.max(begin, -a / b)
    else end = Math.min(end, -a / b)
    if (end <= begin) return null
  }
  return halfTrack > 0 && end > begin ? [begin, end] as const : null
}

// Lighting only. The visible segment is intersected with a conservative,
// finite asymmetric beam envelope; no camera-facing polygons, screen-space
// noise, accumulation buffer, extra draw calls, or new textures. Sample the
// actual dipped beam inside the envelope. High budgets two sources, Ultra
// three; a missing or distant selected peer has zero work.
export const headlightHaze = `
#ifndef LITE_STREET
void clipBeamPlane(inout vec2 span,float a,float b){
  if(abs(b)<.00001){
    if(a<0.)span.y=-1.;
  }else if(b>0.)span.x=max(span.x,-a/b);
  else span.y=min(span.y,-a/b);
}
float beamDensity(vec3 p,vec4 mount){
  float z=max(.7,p.z);
  float x=abs(abs(p.x)-mount.w)/z;
  float elev=p.y/z-mount.y;
  float cut=mix(-.014,.010,smoothstep(-.04,.14,p.x/z));
  float down=1.-smoothstep(cut-.032,cut+.014,elev);
  float below=smoothstep(-.155,-.062,elev);
  float fan=.72*exp(-19.*x*x)+.28*exp(-5.1*x*x);
  return down*below*fan*smoothstep(.45,2.1,p.z)*(1.-smoothstep(24.,32.,p.z))/(1.+.0026*p.z*p.z);
}
float beamScatter(vec4 pose,vec4 mount,vec3 dir,float surfaceDistance){
  if(mount.w<=0.||distance(eye.xz,pose.xy)>55.)return 0.;
  vec3 o=vec3(local(pose,eye).x,eye.y-mount.x,local(pose,eye).y-mount.z);
  vec3 v=vec3(dot(dir.xz,vec2(pose.w,-pose.z)),dir.y,dot(dir.xz,pose.zw));
  vec2 span=vec2(0.,min(80.,surfaceDistance));
  float side=mount.w+.44;
  clipBeamPlane(span,o.z-.45,v.z);
  clipBeamPlane(span,32.-o.z,-v.z);
  clipBeamPlane(span,side+.30*o.z-o.x,.30*v.z-v.x);
  clipBeamPlane(span,side+.30*o.z+o.x,.30*v.z+v.x);
  clipBeamPlane(span,.20+(mount.y+.11)*o.z-o.y,(mount.y+.11)*v.z-v.y);
  clipBeamPlane(span,.95+o.y-(mount.y-.16)*o.z,v.y-(mount.y-.16)*v.z);
  float len=span.y-span.x;
  if(len<=.01)return 0.;
  // Two stratified taps, plus the centre on Ultra. Stable world positions,
  // even while the headlamp is crossing the driver's view in a drift.
  float a=beamDensity(o+v*mix(span.x,span.y,.25),mount);
  float b=beamDensity(o+v*mix(span.x,span.y,.75),mount);
  float density=.50*(a+b);
  if(airTier>2.5)density=.31*(a+b)+.38*beamDensity(o+v*mix(span.x,span.y,.5),mount);
  float phase=.47+.53*smoothstep(-.75,.95,-v.z);
  return density*(1.-exp(-.12*len))*phase;
}
#endif
vec3 airBeams(vec3 dir,float surfaceDistance){
#ifdef LITE_STREET
  return vec3(0.);
#else
  if(streetLook.w<.5||streetLook.x<.5||airTier<1.5||surfaceDistance<.35)return vec3(0.);
  float fog=.13+.68*climate.y+.92*climate.z;
  float scattered=beamScatter(driver,beamMount,dir,surfaceDistance);
  scattered+=beamScatter(beamPeerA,mountPeerA,dir,surfaceDistance)*.80;
  if(airTier>2.5)scattered+=beamScatter(beamPeerB,mountPeerB,dir,surfaceDistance)*.74;
  return vec3(.74,.86,1.)*min(.22,scattered*fog*.22)*(1.-.72*covered);
#endif
}
`
