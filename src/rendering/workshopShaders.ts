import { lib } from './shaders'

export const workWalls =
  lib +
  `
uniform sampler2D atlas;
void main(){
 vec3 Nw=normalize(N);
 vec3 v=normalize(eye-P);
 if(dot(Nw,v)<0.)Nw=-Nw;
 float d=length(eye-P);
 float b=abs(P.x+P.z);
 float rail=mod(b+1.65,3.3)-1.65;
 float h=P.y;
 float overhead=exp(-sq((4.25-h)*.8))*(.56+.44*exp(-rail*rail));
 float workLight=exp(-sq((1.62-h)*1.43));
 float ao=(.52+.48*smoothstep(.0,.84,h))*(1.-.31*smoothstep(6.,6.9,h));
 float key=sat(dot(Nw,normalize(vec3(-P.x,4.6-h,-P.z))));
 float lamp=.48+.4*key+.2*abs(Nw.y);
 vec3 base=C.rgb;
 if(C.a>.5&&C.a<1.5){
    float n=noise(U*vec2(2.,1.8));
    float textureNoise=noise(U*28.);
    base*=.8+n*.29+.17*(textureNoise-.5);
    vec2 f=fract(U/vec2(2.2,1.12));
    base*=.72+.28*smoothstep(.001,.012,min(f.x,f.y));
 }else if(C.a>1.5&&C.a<2.5){
    gl_FragColor=vec4(C.rgb*1.6,1.);
    return;
 }else if(C.a>2.5&&C.a<3.5){
    vec3 label=texture2D(atlas,U).rgb;
    gl_FragColor=vec4(label*(.79+overhead*.31),1.);return;
 }else if(C.a>3.5&&C.a<4.5){
    float blind=.64+.36*sin(h*78.);
    base=vec3(.23,.47,.65)*blind*(.54+.46*hash(floor(P.xz*1.5)))+vec3(.08,.12,.19);
    gl_FragColor=vec4(base,1.);return;
 }else if(C.a>4.5){
    float mesh=step(.18,length(fract(U*22.)-.5));
    base*=.37+.63*mesh;
 }
 vec3 light=vec3(.45,.58,.77)*lamp+vec3(.39,.55,.62)*overhead+vec3(.11,.52,.56)*workLight;
 if(P.x>7.)light+=vec3(.64,.25,.06)*workLight;
 vec3 col=base*light*ao;
 col+=pow(1.-sat(dot(Nw,v)),5.)*vec3(.032,.04,.06);
 col+=vec3(.1,.29,.34)*exp(-sq((h-1.86)*5.5))*step(8.,max(abs(P.x),abs(P.z)));
 col+=vec3(.024,.04,.067)*(1.-exp(-d*.07));
 gl_FragColor=vec4(col,1.);
}`

export const workFloor =
  lib +
  `
uniform sampler2D reflection;
uniform vec3 trim;
uniform vec2 stretch;
uniform float mirrors;
float line(float dx,float width) {
 return 1.-smoothstep(width,width+max(.001,fwidth(dx)),abs(dx));
}
void main(){
 vec2 f=P.xz;
 vec2 q=abs(f);
 vec2 grid=fract(f/2.28+.5)-.5;
 vec2 screen=clip.xy/clip.w*.5+.5;
 float hair=max(line(.5-abs(grid.x),.0014),line(.5-abs(grid.y),.0014));
 float satin=noise(f*.91)*.44+noise(f*4.38)*.3+noise(f*21.3)*.17+noise(f*88.)*.09;
 float drift=noise(f*vec2(1.2,6.))-.5;
 float dust=hash(floor(f*196.));
 vec3 base=mix(vec3(.053,.066,.088),vec3(.185,.225,.26),satin);
 float lamp=exp(-sq((q.x-2.)*.72)-pow(q.y*.17,4.));
 base*=.56+lamp*.84+dust*.14;
 float lines=max(line(q.x-2.31,.027)*step(q.y,3.5),line(q.y-3.5,.027)*step(q.x,2.31));
 float corner=max(step(q.x,2.85)*line(q.y-3.5,.075)*step(1.95,q.x),step(q.y,3.5)*line(q.x-2.31,.073)*step(2.65,q.y));
 float marks=step(2.39,q.x)*step(q.x,2.79)*step(.49,fract((q.y+q.x)*3.9))*step(q.y,3.5)*step(2.65,q.y);
 float abrasion=smoothstep(.22,.57,satin+dust*.19);
 base=mix(base,vec3(.47,.56,.58),lines*abrasion);
 base=mix(base,vec3(.84,.45,.105),max(corner,marks)*abrasion);
 float edge=line(q.x-4.8,.09);
 base=mix(base,vec3(.023,.035,.048)+.08*step(.68,fract(f.y*16.)),edge);
 vec2 uv=screen+vec2(drift,dust-.5)*vec2(.006,.014);
 vec2 blur=vec2(.0016,.016)*(.69+satin);
 vec3 ref=texture2D(reflection,uv).rgb;
 ref+=texture2D(reflection,uv+blur).rgb;
 ref+=texture2D(reflection,uv-blur).rgb;
 ref+=texture2D(reflection,uv+blur*2.45).rgb;
 ref+=texture2D(reflection,uv-blur*2.45).rgb;
 ref*=.2*mirrors;
 float fres=pow(1.-sat(normalize(eye-P).y),3.);
 vec3 color=base*(.87+(dust-.5)*.11)+ref*(.21+.39*fres);
 color+=vec3(.13,.25,.29)*exp(-sq((q.x-1.87)*2.4)-pow(q.y*.195,4.));
 color*=1.-hair*.58;
 vec2 s=q/stretch;
 float body=exp(-pow(s.x*.88,4.)-pow(s.y*.42,4.));
 float rim=exp(-sq((s.x-.87)*5.)-sq((s.y-1.34)*4.));
 color+=trim*exp(-sq((s.x-1.)*3.3)-sq(s.y*.68))*1.08;
 color+=vec3(.67,.021,.012)*exp(-sq((s.x-.68)*3.5)-sq((f.y/stretch.y+2.24)*1.75));
 color+=vec3(.175,.21,.27)*head(f);
 color*=1.-.98*max(body,rim);
 color*=.55+.45*(1.-smoothstep(4.5,11.,length(f)));
 gl_FragColor=vec4(color,1.);
}`
