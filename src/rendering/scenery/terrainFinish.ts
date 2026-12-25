// Fractional tags within the original 0/14 material bands. Low uses the same
// shader paths, colours, vertex positions, normals and geometry.
export const terrainGround = 3/16
export const terrainRock = 14+1/8
export const terrainRidge = 14+1/4

export const terrainFinish = `
#ifdef NIGHTSHIFT_REMASTER
#ifdef TERRAIN_CAPTURE
uniform sampler2D terrainScan;
uniform float terrainReady;
vec4 terrainPatch(vec2 page,vec2 q){
  // The packed colour/height scan has wrap-padded gutters; identical layout
  // in the 1k and 2k atlases, so world-space pitch does not pop on quality swap.
  return texture2D(terrainScan,page+vec2(.00390625)+fract(q)*.4921875);
}
#endif
bool naturalGround(float k){return abs(k-.1875)<.006;}
bool naturalRock(float k){return abs(k-14.125)<.006;}
bool naturalRidge(float k){return abs(k-14.25)<.006;}
void terrainSurface(inout vec3 base,inout vec3 n,float k,float d){
  bool cliff=naturalRock(k),ridge=naturalRidge(k);
  // Broad soil/grass and rock variation remains visible past the scan's
  // pixel footprint. It supplies irregular layers on quiet distant hills.
  float hills=noise(P.xz*.013+vec2(P.y*.024,P.y*.014));
  float cover=noise(P.xz*.074);
  if(ridge){
    vec3 forest=mix(vec3(.071,.094,.087),vec3(.142,.153,.146),smoothstep(.31,.72,hills));
    float slope=1.-abs(n.y);
    base=mix(base,forest,.48+.21*slope)*(.78+.29*cover);
    return;
  }
  // Broad regional palette extends through every terrain tile, not just
  // the harbor. Formerly these surfaces were one flat untextured colour.
  bool woods=P.z>690. || (P.x>930.&&P.z>160.);
  bool shore=(P.x>45.&&P.x<273.&&P.z> -490.&&P.z< -145.)
    || (P.x> -166.&&P.x<642.&&P.z> -748.&&P.z< -477.)
    || (P.x> -908.&&P.x< -531.&&P.z> -356.&&P.z<586.)
    || (P.x> -2276.&&P.x< -1088.&&P.z> -602.&&P.z<797.);
  vec3 macro=cliff?vec3(.23,.252,.246):shore?vec3(.17,.19,.17):woods?vec3(.15,.193,.135):vec3(.18,.177,.16);
  base=mix(base,macro,.4)*(.73+.41*hills+.13*cover);
  #ifdef TERRAIN_CAPTURE
  float weight=terrainReady*(1.-smoothstep(86.,240.,d));
  if(weight>.008){
    bool rock=cliff||abs(n.y)<.47;
    vec2 page,coord;
    if(rock){
      page=vec2(0.,0.);
      vec3 a=abs(n);
      // Dominant-axis projection avoids stretched horizontal UVs on steep
      // outcrops. One scan lookup costs the same on every profile.
      coord=(a.y>max(a.x,a.z)?P.xz:a.x>a.z?P.zy:P.xy)/4.8;
    }else if(shore){page=vec2(.5,0.);coord=P.xz/14.7;}
    else if(woods){page=vec2(.5,.5);coord=P.xz/2.5;}
    else{page=vec2(0.,.5);coord=P.xz/3.2;}
    coord+=vec2(P.y*.018,P.y*.013);
    vec4 scan=terrainPatch(page,coord);
    vec3 albedo=scan.rgb*(rock?vec3(.82,.86,.89):vec3(.48,.52,.56));
    albedo*=.82+.22*hills;
    // Wet mineral/soil pigment is darker, not covered with a uniformly
    // bright generic stone texture.
    albedo*=1.-climate.x*(rock?.14:.23);
    base=mix(base,albedo,.86*weight);
    #ifdef NIGHTSHIFT_HIGH
    // Derive a metric surface slope from the captured height in the same
    // lookup. Derivatives attenuate with distance and avoid a second map.
    vec3 dx=dFdx(P),dy=dFdy(P);
    vec3 u=cross(dy,n),v=cross(n,dx);
    float det=dot(dx,u);
    vec3 grad=(u*dFdx(scan.a)+v*dFdy(scan.a))*sign(det)/max(.005,abs(det));
    n=normalize(n-grad*(rock?.051:.018)*weight*(1.-smoothstep(36.,95.,d)));
    #endif
  }
  #endif
}
#endif
`
