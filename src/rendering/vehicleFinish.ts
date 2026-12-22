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
vec3 vfCoachwork(vec3 rgb,vec3 env,vec3 n,float nv,float nl,float nh,float finishKind,float damp,float booth,float tier,vec3 localPos,float heightOverFloor){
  float metal=1.-step(.5,finishKind), satin=step(.5,finishKind)*(1.-step(1.5,finishKind));
  float edge=vfPow5(1.-nv);
  float rough=mix(.185+.07*metal,.53,satin);
  rough=mix(rough,.175,.60*damp);
  vec3 pigment=rgb*(.60+.40*rgb);
  float coat=.042+.958*edge;
  float bodySide=clamp(.51+.49*n.y,.12,1.);
  float kick=smoothstep(.08,.76,heightOverFloor);
  vec3 room=booth>.5 ? vec3(.20,.232,.265) : .18+.36*fillLight;
  vec3 diffuse=pigment*(room*(.74+.55*bodySide)+vec3(.282,.259,.228)*nl+.050*kick);
  diffuse*=1.-.23*coat;
  // Tone the pigment at the broad metallic highlight without tinting the
  // transparent varnish above it. Coloured cars keep their actual paint hue.
  float baseLobe=vfLobe(mix(.34,.56,satin),nv,nl,nh);
  vec3 pigmentGloss=(.027+.122*metal)*pigment*baseLobe;
  vec3 probe=mix(env,room*1.2,.08+.43*satin*(1.-.68*damp));
  vec3 varnish=probe*((.130+.050*damp)*(1.-.58*satin)+coat*(.45-.15*satin));
  vec3 broad=probe*pigment*(.058+.143*metal);
  vec3 key=vec3(.81,.91,1.)*vfLobe(rough,nv,nl,nh)*(.109-.026*satin+.031*damp);
  if(tier>2.5 && metal>.5){
    vec2 p=(localPos.xy+localPos.z*vec2(.597,.823))*258.;
    float readable=vfResolved(p);
    if(readable>.001){
      float grains=noise(p)-.5;
      pigmentGloss+=pigment*(grains*.076*readable*(.13+.87*baseLobe));
    }
  }
  return max(vec3(0.),(diffuse+pigmentGloss+broad+varnish+key)*(.72+.28*kick));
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
  vec3 reflected=mix(metal,vec3(.96),facing);
  vec3 result=rgb*(.16+.26*nl)+env*reflected*(.50+.14*lip+.15*mirrorMetal)+reflected*.229*vfLobe(rough,nv,nl,nh);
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
  float phaseVisibility=vfResolved(pattern);
  float slots=mix(.30,smoothstep(.59,.78,fract(pattern.x)),phaseVisibility);
  vec2 longitudinal=vec2((p.x+.056)*16.949,0.);
  float grooves=mix(.155,1.-smoothstep(.065,.105,abs(fract(longitudinal.x)-.5)),vfResolved(longitudinal));
  float negative=(1.-side)*(.31*slots+.42*grooves);
  float edge=vfPow5(1.-nv);
  float rough=mix(.72,.50,wet*(.56+.42*side));
  float vulcan=.056+side*.008;
  vec3 cold=vec3(.92,.955,1.);
  vec3 rubber=cold*vulcan*(.58+.48*nl)*(1.-negative);
  rubber+=(env*mix(.022,.067,wet)+(.041+.092*wet)*vfLobe(rough,nv,nl,nh)*cold+min(env,vec3(.92))*edge*(.11+.045*wet))*(1.-negative);
  if(tier>2.5 && side>.03){
    vec2 marks=vec2(around*83.,radius*81.);
    float grooveAA=max(.0007,.70*fwidth(radius));
    float mould=(1.-smoothstep(.0008,.0015+grooveAA,abs(radius-.294)))+
                (1.-smoothstep(.0009,.0017+grooveAA,abs(radius-.306)));
    float hatch=(.25+.75*step(.3,fract(marks.x)))*smoothstep(.269,.279,radius)*(1.-smoothstep(.288,.295,radius));
    rubber+=cold*(.011*mould+.010*hatch*vfResolved(marks))*(.54+.46*nl)*side;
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
  vec3 top=env*((.166+.105*clearGlass)+.41*f)+vec3(.76,.88,1.)*.123*vfLobe(.204,nv,nl,nh);
  if(tier>2.5)body+=pigment*max(facets,0.)*.12;
  return body+top;
}
`
