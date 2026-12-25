// The plate stores radiance relief for two measured cloud decks plus
// transmission. It has no horizon geometry, buildings, moon or game lighting.
// Gradients, glows and moon direction below belong to the actual Liora scene.
export const cloudBank = `
#ifdef NIGHTSHIFT_CLOUD_PLATE
uniform sampler2D weatherBank;
vec3 nightBank(vec3 dir,vec3 lunar,float moon){
 float y=clamp(dir.y,0.,1.);
 float altitude=asin(y)*.63661977;
 float heading=atan(dir.z,dir.x+.00001)*.159154943;
 vec2 uv=vec2(heading+.214+time*.000023,clamp(1.-altitude,.001,.999));
 vec3 deck=texture2D(weatherBank,uv).rgb;
 float cover=clamp(.18+climate.w*.65+climate.z*.22,0.,.96);
 float density=mix(deck.r,deck.g,cover);
 float rim=exp(-y*4.55);
 float blue=dot(airGlow,vec3(.213,.715,.072));
 vec3 sky=mix(vec3(.024,.038,.059),vec3(.056,.069,.082)+min(blue,.19)*.11,rim);
 float moonlit=.28+.72*pow(max(0.,dot(dir,lunar)),3.);
 float relief=smoothstep(.08,.94,density);
 vec3 scatter=vec3(.058,.077,.095)*(.26+.74*moonlit);
 // Beneath the deck, emission from city practicals lifts its underside;
 // above that band it falls back to cool moon-scattered light.
 float amber=pow(max(0.,dot(dir.xz,vec2(-.71,.70))),3.)*rim;
 vec3 lower=vec3(.035,.031,.028)*rim+airGlow*.051*rim+vec3(.043,.020,.004)*amber;
 vec3 c=sky*(.62+.38*(1.-deck.b))+(scatter+lower)*relief;
 // Urban overcast scatters street light back down. A clear night remains
 // dark; when wet, higher optical depth reveals the measured cloud relief
 // across the sky, not just a halo around the moon. Keep the horizon cooler
 // than the practicals beneath it without tinting the entire scene blue.
 float bank=smoothstep(.22,.71,climate.w+.22*climate.y);
 float shape=(density-.44)*.139+(deck.b-.5)*.034;
 vec3 lambertSky=vec3(.062,.071,.079)+vec3(.019,.026,.029)*rim;
 c=max(vec3(.008),c+bank*(lambertSky+shape*vec3(.94,1.,1.04)));
 float veil=bank*smoothstep(.20,.84,deck.b);
 float coverMoon=clamp((1.-cover*.87)*(1.08-deck.b*.68)*(1.-.65*veil),.035,1.);
 float disc=1.-smoothstep(.0068,.0083+.0038*veil,moon);
 // A damp deck softens the lunar core into a faint corona; outside cloud
 // banks the bright angularly small moon remains crisp.
 float halo=.18*exp(-moon*18.)+(.21+.24*veil)*exp(-moon*(83.-37.*veil));
 c+=vec3(.83,.89,.99)*(disc*1.52+halo)*coverMoon;
 c+=vec3(.56,.67,.77)*stars(dir.xz/(1.+y)*295.)*smoothstep(.07,.40,y)*(1.-cover)*(1.-deck.b);
 return mix(c,mix(vec3(.136,.147,.153),airGlow,.16),climate.z*(.17+.48*rim));
}
#endif
`
