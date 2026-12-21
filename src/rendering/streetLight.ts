// City surface tags come from Batch.col.a. The upper bit marks distant terrain
// and skyline. Buildings and props use one material for the main and mirror views.
export const streetLight = `
uniform sampler2D atlas;
uniform vec4 spray;
uniform float streetRange;
uniform vec2 signalMask;

vec3 glazing(vec3 c,vec3 n,float d,bool home){
 vec2 grid = U*(home?vec2(.37,.2857):vec2(.54,.303));
 vec2 id=floor(grid);
 vec2 f=fract(grid);
 float block=hash(floor((P.xz-n.xz*.4)*.061));
 float room=hash(id+floor(P.xz*.011));
 float lit=smoothstep(.51,.76,room+hash(vec2(id.y,block))*.17);
 vec3 glass=mix(vec3(.22,.47,.72),vec3(1.,.65,.31),step(home?.16:.72,hash(vec2(floor(P.y/3.),block))));
 glass=mix(glass,vec3(.66,.86,.95),step(.82,hash(id.yx)));
 vec2 alias=clamp(fwidth(grid)*.65,.012,.21);
 float split=home?.22:.054;
 float panes=smoothstep(split-alias.x,split+alias.x,f.x)*smoothstep(.28-alias.y,.28+alias.y,f.y)
   *(1.-smoothstep(.91-alias.y,.91+alias.y,f.y));
 float frame=smoothstep(.7,.93,f.y)*.32;
 float interior=1.-.56*step(.84,f.y)-.39*step(hash(id+12.)*.71+.19,f.x)*step(.6,hash(id+13.));
 float offset=dot(normalize(eye-P),n.zxy)*.068;
 float blind=step(.52,hash(id+2.))*smoothstep(.25,.64,f.x+offset);
 float glow=(.26+.68*hash(id*4.))*lit*interior*(.66+.34*f.y)*(1.-.56*blind);
 vec3 window=vec3(.028,.055,.082)+glass*glow;
 float edge=smoothstep(.88,.99,f.x)*.045;
 c=mix(c*(home?1.42:.98),window+edge+frame*.04,panes);
 c*=1.-.39*step(.97,f.y);
 return c*(.87+.13*smoothstep(0.,21.,P.y));
}

vec3 shopWindow(vec3 n,float d){
 vec3 v=normalize(eye-P);
 float graz=1.-abs(dot(n,v));
 // A shallow parallax offset stays inside the padded rectangle even at grazing incidence.
 vec2 tile=vec2(.25,.0625);
 vec2 origin=floor(U/tile)*tile;
 vec2 uv=(U-origin)/tile;
 vec2 shift=vec2(dot(v,vec3(n.z,0.,-n.x)),v.y)*vec2(.044,.06);
 vec3 inside=texture2D(atlas,origin+tile*clamp(uv+shift,.024,.976)).rgb;
 vec3 ray=reflect(-v,n);
 float stripe=exp(-abs(ray.y+.04+.15*sin(P.x*.16+P.z*.15))*24.);
 vec3 env=mix(vec3(.012,.033,.069),vec3(.09,.21,.34),sat(.54+2.4*ray.y));
 env+=vec3(.18,.35,.43)*stripe;
 vec2 edge=min(uv,1.-uv);
 float occlusion=.48+.52*smoothstep(0.,.12,min(edge.x*2.,edge.y));
 return (inside*(.93-.52*graz)+env*(.47+.63*graz))*occlusion;
}

void main(){
 float k=mod(C.a+.125,32.)-.125;
 if(k>6.5&&k<7.5){gl_FragColor=texture2D(atlas,U);return;}
 float d=distance(P,eye);
 vec3 n=normalize(N),base=C.rgb;
 float fade=streetRange>.5 && C.a<31.5?smoothstep(.76,1.,length((eye-P).xz)/streetRange):0.;
 if(fade>.0 && fade>=hash(floor(gl_FragCoord.xy)))discard;
 float lamp=pow(max(0.,sin(P.z*.19+P.x*.14)),8.);
 vec3 light=vec3(.42,.54,.75)+vec3(.29,.15,.07)*lamp;
 vec3 c=base*light*(.62+.42*abs(n.y)+.17*abs(n.z));
 if(k>.5&&k<1.5 || k>12.5&&k<13.5){
   c=glazing(c,n,d,k>12.5);
 }else if(k>1.5&&k<2.5)c=base*1.53;
 else if(k>2.5&&k<3.5){
   c=texture2D(atlas,U).rgb*1.22;
 }else if(k>3.5&&k<6.5){
  vec2 f=U-.5;float r=length(f);
  if(k>4.5){
    float a=exp(-10.*r)+.32*exp(-4.*abs(f.x)-69.*abs(f.y));
    if(k<5.5)gl_FragColor=vec4(base*a*(.36+spray.x*.84),1.);
    else{
      float mist=noise(U*6.+vec2(0.,time*-5.))*.4+noise(U*3.+vec2(time*.9,time*-3.))*.6;
      gl_FragColor=vec4(base*mist*(1.-smoothstep(.1,.54,r))*spray.y,1.);
    }
    return;
  }
  gl_FragColor=vec4(base*(.62*exp(-9.*r)+.54*exp(-180.*abs(f.y)-5.*abs(f.x)))*exp(-d*.007),1.);
  return;
 }else if(k>7.5&&k<8.5)c=shopWindow(n,d);
 else if(k>8.5&&k<9.5){
   vec4 leaf=texture2D(atlas,U);
   if(leaf.a<.41)discard;
   float upper=fract(U.y*16./3.);
   c=leaf.rgb*(vec3(.46,.53,.73)+.22*upper+lamp*.21);
 }else if(k>9.5&&k<10.5){
   vec2 grid=fract(P.xz*.78);
   vec2 cut=min(grid,1.-grid);
   float slab=smoothstep(.003,.025,min(cut.x,cut.y));
   float border=smoothstep(.0,1.3,U.x)*(1.-smoothstep(4.6,6.6,U.x));
   c*=mix(.58,1.,slab)*(.61+.23*border);
   c+=vec3(.06,.117,.116)*(.45+.55*lamp)*border*climate.x;
 }else if(k>10.5&&k<11.5){
   float flutes=cos(U.x*25.);
   c*=(1.31+.27*flutes)*(.66+.34*smoothstep(0.,.62,U.y));
   c*=.78+.27*noise(P.xz*3.4+P.y*.29);
 }else if(k>11.5&&k<12.5){
   c*=1.+.24*cos(P.y*31.);
   c+=vec3(.026,.037,.05)*(1.-smoothstep(0.,.21,fract(P.y*4.7)));
 }else if(k>13.5&&k<14.5){
   c*=.43+.76*noise(P.xz*.21+P.y*.28)+.32*noise(P.xz*2.1+P.y*1.3);
 }else if(k>14.5&&k<15.5){
   float ripple=noise(P.xz*vec2(.6,3.1)+time*.27);
   float lights=pow(max(.0,cos((P.x+P.z*.44)*.38+ripple*2.)),6.);
   c=vec3(.018,.078,.128)*(.73+ripple*.74)+vec3(.052,.24,.37)*lights*ripple;
 }else if(k>15.5&&k<16.5)c=texture2D(atlas,U).rgb*light;
 else if(k>16.5&&k<17.5){
   vec3 info=floor(C.rgb*255.+.5);
   float word=mix(signalMask.y,signalMask.x,info.g);
   float go=mod(floor(word/exp2(info.r)),2.);
   c=mix(vec3(1.53,.054,.02),vec3(.086,1.51,.51),info.b)*(abs(go-info.b)<.5?1.:.057);
 }
 if(k<1.5 || k>8.5 && k<14.5){
   vec4 incident=irradiance(P);
   float fadeHeight=1.-smoothstep(2.,13.,abs(P.y-eye.y));
   c+=incident.rgb*(.082+base*.32)*fadeHeight;
   c*=1.-incident.a*.69*fadeHeight;
 }
 c+=head(local(driver,P))*vec3(.61,.83,1.)*clamp(1.-abs(P.y-eye.y)*.16,0.,1.);
 gl_FragColor=vec4(mist(c,d+fade*142.),1.);
}
`
