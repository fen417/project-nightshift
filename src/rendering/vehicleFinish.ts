/**
 * Automotive-only analytic response. Common vertex colour tags, original livery,
 * lamp signals, garage lights and the wetness source remain authoritative.
 * No textures, look-up tables, render targets or additional render passes.
 */
export const vehicleFinish = `
float vfPow5(float x){float xx=x*x;return xx*xx*x;}

// Correlated Smith visibility / GGX NDF. The scene's analytic moon and garage
// key have finite size. Bound the peak so even an exact alignment in LDR
// doesn't turn a coloured panel into a white island.
float vfLobe(float rough,float nv,float nl,float nh){
  float a=rough*rough, a2=max(.0016,a*a);
  float u=nh*nh*(a2-1.)+1.;
  float v=nl*sqrt(nv*nv*(1.-a2)+a2)+nv*sqrt(nl*nl*(1.-a2)+a2);
  float x=(a2*.159155*nl)/max(.00008,u*u*v);
  return x/(1.+.22*x);
}

// Pixel-footprint attenuation. Use object coordinates, not screen noise.
// At normal driving distances the mean is returned, never scintillating dots.
float vfResolved(vec2 p){
  return 1.-smoothstep(.16,.65,max(length(dFdx(p)),length(dFdy(p))));
}
// Perceptual roughness of the top dielectric, independent of the flakes below.
// A continuous rain film smooths a rough air interface; it does not replace
// the underlying diffuse pigment or turn every finish into a chrome mirror.
float vfCoatRough(float finishKind,float damp){
  float dry=finishKind<.5?.205:finishKind<1.5?.59:.148;
  return mix(dry,.15,damp*.48);
}
float vfEdge(float nv,float f0){return f0+(1.-f0)*vfPow5(1.-clamp(nv,0.,1.));}
float vfMaterialRough(float kind,float paint,float damp,vec3 p){
  if(kind>.5 && kind<1.5)return vfCoatRough(paint,damp);
  if(kind>1.5 && kind<2.5)return mix(.105,.16,damp*.35);
  if(kind>7.5 && kind<8.5)return .18; // mirror/chrome
  if(kind>12.5 && kind<13.5)return .39;
  if(kind>13.5 && kind<14.5)return mix(.43,.245,damp*.40); // carbon/resin
  if(kind>15.5 && kind<16.5)return mix(.42,.24,smoothstep(.21,.27,length(p.yz)));
  if(kind>18.5 && kind<19.5)return mix(.76,.52,damp);
  if(kind>23.5 && kind<25.5)return .205; // optical covers, do not change lamp emitters
  return .49;
}
float vfSourceWidth(float rough){return .060+3.55*rough*rough;}

#ifndef LITE_VEHICLE
// Approximate a finite wall reflector at the actual nearest baked facade
// intersection. Use its true tangent and authored glazing classification,
// not camera-facing stripes. Filter facade bays by the reflection footprint
// so rough paint and distant cars converge to a quiet mean, not a grid shimmer.
vec3 vfFacadeGlints(vec3 p,vec3 ray,float chassisHeight,vec4 meta,float occupied,float width){
  if(meta.a<.025||meta.r<.003||occupied<.01)return vec3(0.);
  float distance=meta.r*95.;
  float horizontal=length(ray.xz);
  if(horizontal<.22)return vec3(0.);
  float wallY=chassisHeight+ray.y*distance/horizontal;
  if(wallY<.35)return vec3(0.);
  vec2 axis=meta.gb*2.-1.;
  axis*=inversesqrt(max(.001,dot(axis,axis)));
  vec2 point=p.xz+ray.xz*(distance/horizontal);
  vec2 grid=vec2(dot(point,axis)*.54,wallY*.303);
  vec2 f=abs(fract(grid)-.5);
  float blur=clamp(.072+.15*width+.003*distance,.072,.40);
  float resolve=1.-smoothstep(.11,.34,blur);
  float panes=(1.-smoothstep(.26-blur*.37,.43+blur*.24,f.x))*
              (1.-smoothstep(.19-blur*.31,.37+blur*.24,f.y));
  vec2 room=floor(grid);
  float lit=smoothstep(.40,.78,hash(room+vec2(.033,.049)*floor(point*.15)));
  float windowGlow=mix(.245,panes*lit*(.85+.38*hash(room+17.)),resolve);
  // Interior light stays warm/cool like the actual street glazing, while
  // signs and street lamps are provided by the existing directional probes
  // and finite fixture segments (no duplicate invented neon strip).
  vec3 glass=mix(vec3(1.34,.84,.46),vec3(.88,1.10,1.27),hash(room*.63+7.));
  glass=mix(vec3(1.10,.93,.77),glass,resolve);
  float visibility=smoothstep(.35,1.9,wallY)*occupied*meta.a;
  return glass*windowGlow*visibility*1.55;
}

// Fine orange peel in the top clearcoat is only resolvable at close range.
// It alters reflected direction by less than a degree, not the base paint
// or silhouette. Wet panels smooth this tiny relief into the water film.
vec3 vfOrangePeel(vec3 n,vec3 p,vec3 panel,float wet,float d){
  vec3 a=abs(panel);
  vec2 uv=a.y>max(a.x,a.z)?p.xz:a.x>a.z?p.zy:p.xy;
  vec2 q=uv*146.;
  float resolve=vfResolved(q)*(1.-smoothstep(3.7,7.8,d));
  if(resolve<.001)return n;
  vec2 wave=vec2(sin(q.x*5.31+sin(q.y*3.71)),sin(q.y*4.91+sin(q.x*3.87)));
  vec3 tangent=normalize(cross(n,abs(n.y)>.91?vec3(0.,0.,1.):vec3(0.,1.,0.)));
  return normalize(n+.0022*resolve*(1.-.62*wet)*(wave.x*tangent+wave.y*cross(tangent,n)));
}
#endif

// Compact two-layer, display-referred LDR approximation. Compute the
// contribution budgets in linear light (gamma 2 proxy for the game's RGB)
// before the output conversion. Flakes reflect through a neutral dielectric;
// the upper layer attenuates both downward and upward passage to the base.
vec3 vfCoachwork(vec3 rgb,vec3 env,vec3 n,float nv,float nl,float nh,float finishKind,float damp,float booth,float tier,vec3 localPos,float heightOverFloor){
  float metal=1.-step(.5,finishKind), satin=step(.5,finishKind)*(1.-step(1.5,finishKind));
  float edge=vfPow5(1.-nv);
  float rough=vfCoatRough(finishKind,damp);
  vec3 pigment=rgb*rgb;
  float f0=mix(.045,.029,damp*.4);
  float varnish=vfEdge(nv,f0);
  // The sky and room cover a hemisphere. Its mean transmission must
  // not depend on whether the single direct key is above this panel.
  float ambientUnder=(1.-varnish)*.91;
  float directUnder=(1.-varnish)*(1.-vfEdge(nl,f0));
  float bodySide=clamp(.50+.50*n.y,.13,1.);
  float kick=smoothstep(.055,.63,heightOverFloor);
  vec3 room=booth>.5 ? vec3(.29,.31,.345) : vec3(.22)+.40*fillLight;
  vec3 keyColor=vec3(.81,.90,1.);
  vec3 roomEnergy=room*room*(.64+.72*bodySide)+vec3(.031)*kick;
  vec3 diffuse=pigment*(ambientUnder*roomEnergy+directUnder*vec3(.148,.133,.117)*nl)*(1.-.24*metal);
  vec3 baseF0=mix(vec3(.042),vec3(.078)+.19*pigment,metal);
  vec3 broadEnv=mix(env,room*(.65+.35*bodySide),.46+.20*satin);
  float baseLobe=vfLobe(mix(.43,.64,satin),nv,nl,nh);
  vec3 flakes=baseF0*(ambientUnder*broadEnv*broadEnv*.97+directUnder*keyColor*keyColor*baseLobe*.15);
  if(tier>2.5 && metal>.5){
    vec2 p=(localPos.xy+localPos.z*vec2(.597,.823))*258.;
    float readable=vfResolved(p);
    if(readable>.001){
      // Sub-pixel flakes converge to the same mean instead of glittering
      // as the camera moves. Vary their neutral-undercoat energy, not hue.
      flakes*=1.+(noise(p)-.5)*.28*readable;
    }
  }
  // Rough paint has a broad, weaker and less concentrated environment lobe.
  // env has already used the material's roughness for the source footprint.
  // Blur redistributes the finite emitter's energy across more angles.
  // Compensate its wider footprint; keep a diffuse sheen instead of a
  // greatly enlarged bright rectangle on a satin panel.
  float peak=1./(1.+2.95*rough*rough);
  vec3 spread=mix(room,env,peak);
  // Use the same actual emitter footprint but keep the neutral clearcoat
  // energy independent of pigment/flake colour. Rough/satin is restrained.
  vec3 coatEnv=spread*spread*varnish*mix(1.16,.74,satin);
  float topLobe=vfLobe(rough,nv,nl,nh);
  vec3 directCoat=keyColor*keyColor*(.034+.018*damp)*topLobe;
  vec3 linear=max(vec3(0.),diffuse+flakes+coatEnv+directCoat);
  // Moderate the very brightest reflections before display conversion.
  // This is a shoulder on the light term rather than a wash over paint.
  return sqrt(linear/(1.+.22*linear))*(.74+.26*kick);
}

vec3 vfGlazing(vec3 pigment,vec3 env,float nv,float nl,float nh,float damp){
  // Schlick 1.52 IOR air/glass is ~.043; cabin tint is the already
  // authored glass colour and transmission never adds over the reflection.
  float f=vfEdge(nv,.043);
  vec3 transmitted=pigment*(.69+.31*nl)*(1.-f);
  vec3 reflected=env*sqrt(f)*(.77+.14*damp);
  vec3 edgeHighlight=vec3(.86,.94,1.)*.105*vfLobe(.13+.035*damp,nv,nl,nh);
  return sqrt(transmitted*transmitted+reflected*reflected)+edgeHighlight;
}

// A clear resin finish over alternating unidirectional carbon fibres.
// Both directions have a different elongated highlight; unresolved fibres
// fade to isotropic resin, not shimmering dots or a painted checkerboard.
vec3 vfCarbon(vec3 rgb,vec3 env,float nv,float nl,float nh,vec3 p,vec3 panel,float damp,float tier){
  vec3 m=abs(panel);
  vec2 uv=m.y>max(m.x,m.z)?p.xz:m.x>m.z?p.zy:p.xy;
  vec2 q=uv*vec2(177.,168.);
  float visible=vfResolved(q);
  float relief=0.;
  if(visible>.001){
    vec2 tile=floor(q);
    vec2 cell=fract(q)-.5;
    float warp=mod(tile.x+tile.y,2.);
    float ridge=1.-smoothstep(.22,.48,abs(mix(cell.x,cell.y,warp)));
    float threadAngle=mix(cell.y,cell.x,warp)*6.28318;
    float thread=cos(threadAngle);
    relief=(tier>2.5?visible:.62*visible)*(.31*ridge*(.46+.54*thread*thread)-.155);
  }
  float f=vfEdge(nv,.045);
  float rough=mix(.43,.245,.4*damp);
  vec3 fibre=rgb*(.53+.47*nl)*(1.+relief);
  vec3 resin=env*sqrt(f)*(.48+.12*damp);
  return sqrt(fibre*fibre+resin*resin)+vec3(.74,.84,.96)*vfLobe(rough,nv,nl,nh)*.105;
}

// Cast alloy has a comparatively rough undercoat; the lathed outer lip can
// catch a narrow highlight. fwidth rolls the tool marks to their mean.
vec3 vfAlloy(vec3 rgb,vec3 env,float nv,float nl,float nh,float kind,vec3 p,float wet,float tier){
  float wheel=step(15.5,kind),mirrorMetal=1.-step(9.,kind);
  float radial=length(p.yz);
  float lip=wheel*(smoothstep(.21,.27,radial)+1.-smoothstep(.055,.079,radial));
  float rough=mix(.42,.25,clamp(lip+mirrorMetal,0.,1.))-.062*wet;
  vec3 metal=clamp(rgb*.77+.13,vec3(.10),vec3(.91));
  float facing=vfPow5(1.-nv);
  // Alloy is a reflector, not a second layer of neutral varnish. Brushed
  // cast metal favours the tint while a bare edge expresses the key sharply.
  vec3 conductor=mix(metal*metal,vec3(.92),facing);
  vec3 reflected=env*sqrt(conductor)*(.73+.16*lip+.17*mirrorMetal);
  vec3 base=rgb*(.17+.27*nl)*(1.-.38*mirrorMetal);
  vec3 result=sqrt(base*base+reflected*reflected)+sqrt(conductor)*.177*vfLobe(rough,nv,nl,nh);
  if(tier>2.5 && lip>.08){
    vec2 mm=vec2(radial*488.,0.);
    result*=1.+.032*lip*vfResolved(mm)*sin(6.28318*mm.x);
  }
  return result;
}

vec3 vfTyre(vec3 env,float nv,float nl,float nh,vec3 p,float wet,float tier){
  float radius=length(p.yz), side=1.-smoothstep(.316,.331,radius);
  float around=atan(p.z,p.y)*.159155+.5;
  vec2 pattern=vec2(around*66.+abs(p.x)*9.1,radius*22.);
  // atan has a mathematical seam. Estimate angular footprint from XY
  // motion on the actual wheel instead of a discontinuous polar coordinate.
  float polarFootprint=66.*max(length(dFdx(p.yz)),length(dFdy(p.yz)))/max(.035,6.28318*radius);
  float axialFootprint=9.1*max(abs(dFdx(p.x)),abs(dFdy(p.x)));
  float phaseVisibility=1.-smoothstep(.16,.65,max(polarFootprint,axialFootprint));
  float slots=mix(.30,smoothstep(.59,.78,fract(pattern.x)),phaseVisibility);
  vec2 longitudinal=vec2((p.x+.056)*16.949,0.);
  float grooves=mix(.155,1.-smoothstep(.065,.105,abs(fract(longitudinal.x)-.5)),vfResolved(longitudinal));
  float negative=(1.-side)*(.31*slots+.42*grooves);
  float edge=vfPow5(1.-nv);
  float rough=mix(.72,.50,wet*(.56+.42*side));
  float vulcan=.056+side*.008;
  vec3 cold=vec3(.92,.955,1.);
  vec3 rubber=cold*vulcan*(.58+.48*nl)*(1.-negative);
  // Rough vulcanised rubber remains dark while the wet surface has a
  // finite dielectric lobe. A wet tyre is still not an alloy wheel.
  vec3 water=env*(.018+.032*wet+edge*(.079+.049*wet));
  rubber=sqrt(rubber*rubber+water*water*(1.-negative));
  rubber+=(.024+.057*wet)*vfLobe(rough,nv,nl,nh)*cold*(1.-negative);
  if(tier>2.5 && side>.03){
    vec2 marks=vec2(around*83.,radius*81.);
    float grooveAA=max(.0007,.70*fwidth(radius));
    float mould=(1.-smoothstep(.0008,.0015+grooveAA,abs(radius-.294)))+
                (1.-smoothstep(.0009,.0017+grooveAA,abs(radius-.306)));
    float hatch=(.25+.75*step(.3,fract(marks.x)))*smoothstep(.269,.279,radius)*(1.-smoothstep(.288,.295,radius));
    rubber+=cold*(.011*mould+.010*hatch*(1.-smoothstep(.16,.65,max(polarFootprint*83./66.,max(abs(dFdx(radius)),abs(dFdy(radius)))*81.))))*(.54+.46*nl)*side;
  }
  return rubber;
}

// Only the outer opal/ruby covers use this BSDF. The separate headlight,
// reverse, turn and brake emitters retain their control channels and intensity.
vec3 vfPressLens(vec3 pigment,vec3 env,float nv,float nl,float nh,float kind,vec3 p,float tier){
  float clearGlass=1.-step(24.5,kind), f=.04+.96*vfPow5(1.-nv);
  vec2 prisms=p.xy*vec2(49.,85.);
  float resolve=vfResolved(prisms);
  float grid=(.5+.5*cos(prisms.x*6.28318+sin(prisms.y*3.14159)))*(.5+.5*sin(prisms.y*6.28318));
  float facets=(grid-.25)*resolve;
  vec3 backing=mix(pigment*pigment,pigment,.63);
  vec3 body=backing*(.43+.25*nl+facets*.23);
  // A tinted pressed cover reflects colourless at grazing and transmits
  // its ruby/opal backing nearly head-on. The core's emitter is a different tag.
  body*=1.-f;
  vec3 reflected=env*sqrt(f)*(.65+.20*clearGlass);
  vec3 top=vec3(.76,.88,1.)*.096*vfLobe(.204,nv,nl,nh);
  if(tier>2.5)body+=pigment*max(facets,0.)*.12*(1.-f);
  return sqrt(body*body+reflected*reflected)+top;
}
`
