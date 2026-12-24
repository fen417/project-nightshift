// Five by seven stencils, evaluated only on police paint. Neither textures nor
// additional per-car material instances are needed. Font coordinates are in
// body-local space, shared by proxy and GLB. No screen-position-based labels.
export const policeLiveryLibrary = `
float plRow(vec4 top,vec3 bottom,float row){
 if(row<1.)return top.x;if(row<2.)return top.y;if(row<3.)return top.z;if(row<4.)return top.w;
 if(row<5.)return bottom.x;if(row<6.)return bottom.y;return bottom.z;
}
float plGlyph(float id,vec2 q){
 if(q.x<0.||q.x>=5.||q.y<0.||q.y>=7.)return 0.;
 float row=floor(q.y), col=floor(q.x), bits=0.;
 if(id<.5) bits=plRow(vec4(30.,17.,17.,30.),vec3(16.,16.,16.),row); // P
 else if(id<1.5)bits=plRow(vec4(14.,17.,17.,17.),vec3(17.,17.,14.),row); // O
 else if(id<2.5)bits=plRow(vec4(16.,16.,16.,16.),vec3(16.,16.,31.),row); // L
 else if(id<3.5)bits=plRow(vec4(31.,4.,4.,4.),vec3(4.,4.,31.),row); // I
 else if(id<4.5)bits=plRow(vec4(14.,17.,16.,16.),vec3(16.,17.,14.),row); // C
 else bits=plRow(vec4(31.,16.,16.,30.),vec3(16.,16.,31.),row); // E
 return mod(floor(bits/exp2(4.-col)),2.);
}
float plWord(vec2 q){
 if(q.x<0.||q.x>=35.||q.y<0.||q.y>=7.)return 0.;
 return plGlyph(floor(q.x/6.),vec2(mod(q.x,6.),q.y));
}
vec3 policeLivery(vec3 c,vec3 p,vec3 normal,vec4 livery,float nl,vec3 env,float d){
 float tier=floor(livery.a+.001)-1.;
 float centre=tier<.5?.705:tier<1.5?.685:tier<2.5?.79:tier<3.5?.655:.620;
 float contrast=dot(livery.rgb,vec3(.2126,.7152,.0722));
 vec3 letters=mix(vec3(.94,.97,1.),vec3(.035,.057,.085),smoothstep(.40,.72,contrast));
 float side=smoothstep(.782,.85,abs(p.x))*(1.-smoothstep(.56,.88,abs(normal.y)));
 if(side>.001){
   // Long reflective department stripe over actual door pressings.
   float z=p.z*sign(p.x), y=p.y-centre;
   float raised=.055*smoothstep(.85,1.83,abs(z));
   float dy=y-raised;
   float lengthMask=1.-smoothstep(1.78,1.91,abs(z));
   float band=(1.-smoothstep(.118,.133,abs(dy)))*lengthMask;
   vec3 ink=livery.rgb;
   float quarter=smoothstep(.80,.93,abs(z));
   float check=mod(floor(z*9.)+step(0.,dy),2.);
   // Pattern is small and rear-weighted. The central lettering lane stays solid.
   ink=mix(ink,mix(vec3(.91,.94,.97),ink,check),.69*quarter);
   c=mix(c,ink*(.59+.42*nl)+env*.135,band*side);
   float pin=(1.-smoothstep(.010,.023,abs(abs(dy)-.153)))*lengthMask;
   c=mix(c,letters*(.62+.40*nl)+env*.12,pin*.80*side);
   // The GT's inlet sits forward, the Ion's inlet sits aft. Shift the
   // stencil in physical chassis space so both sides clear the real inlets.
   float textCentre=tier<2.5?0.:tier<3.5?-.22:.23;
   float textScale=tier<2.5?22.:28.;
   float wordZ=(p.z-textCentre)*sign(p.x);
   vec2 textPos=vec2(wordZ*textScale+17.5,(.094-dy)*38.);
   float word=0.;
   if(d<50.&&textPos.x>-1.&&textPos.x<36.&&textPos.y>-1.&&textPos.y<8.){
     vec2 px=clamp(fwidth(textPos)*.34,vec2(.035),vec2(.48));
     word=.25*(plWord(textPos+px)+plWord(textPos-px)+plWord(textPos+vec2(px.x,-px.y))+plWord(textPos+vec2(-px.x,px.y)))*(1.-smoothstep(28.,50.,d));
   }
   c=mix(c,letters*(.80+.28*nl)+env*.12,word*side*.99);
   // Small two-tone departmental crest below the belt, clear of wheel cutouts.
   float x=z-.87, by=y-.214;
   float shield=abs(x*1.05)+max(0.,-by*.68);
   if(shield<.128 && by<.102 && by>-.138){
     vec3 badge=shield>.110||by>.086?vec3(.95,.72,.31):vec3(.045,.105,.23);
     if(abs(by+abs(x)*.88-.018)<.011||abs(by+abs(x)*.88+.035)<.010)badge=vec3(.91,.95,1.);
     c=mix(c,badge*(.72+.35*nl)+env*.11,side);
   }
 }
 // Narrow double hood stripes give a recognisable approach silhouette, even
 // when the unit is head-on and the door artwork cannot be seen.
 if(p.z>1.01&&p.z<1.92&&normal.y>.63){
   float hood=(1.-smoothstep(.022,.038,abs(abs(p.x)-.22)))*smoothstep(1.03,1.17,p.z)*(1.-smoothstep(1.78,1.92,p.z));
   c=mix(c,livery.rgb*(.62+.40*nl)+env*.13,hood*.84);
 }
 return c;
}
`
