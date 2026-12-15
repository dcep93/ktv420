import { midtown } from './midtown';
// Low sun through a break in the weather. The same moving front shades the
// mountains and catches light from a drum strike inside the cloud.
export const storm = `
vec3 scene(vec2 p){
 float y=p.y-.24;
 float gap=p.x-.23*sin(t*.012);
 // Leave room for white lightning even when a loud syllable lights
 // the sun, shafts and cloud bank at the same time.
 const float vocalGain=.34;
 float radius=length(vec2(gap,y-.07));
 float sun=vocalGain*mix(V,vocalLight,exp(-6.*radius))*exp(-3.7*radius);
 vec3 col=mix(vec3(.84,.58,.43),vec3(.044,.143,.246),smoothstep(-.09,.6,y));
 col+=vec3(1.,.24,.23)*sun+vec3(.53,.61,.41)*vocalGain*vocalLight*exp(-58.*sq(radius));
 float z=1./(.27+max(0.,y));
 vec2 q=vec2(p.x*z+t*.0042,z*1.6);
 float billow=cloud(q*.93);
 float curl=cloud(2.3*q+billow*1.9+vec2(0,t*.006));
 float bank=y-.38+.28*(billow-.5)+.235*(curl-.5)+.074*B+.075*abs(gap);
 float edge=smoothstep(-.07,.04,bank);
 float beams=noise(vec2(31.*gap/(1.2-y),t*.036));
 col+=vec3(1.,.55,.39)*sun*(.4+beams)*smoothstep(.0,.28,y);
 vec3 shade=mix(vec3(.042,.066,.115),vec3(.34,.445,.51),smoothstep(.32,.78,curl*.68+billow*.32));
 shade*=1.-.49*B;
 float roll=smoothstep(.25,.81,billow+.19*curl);
 shade+=vec3(.35,.48,.73)*O*roll*roll;
 shade+=vec3(.92,.39,.22)*vocalGain*mix(V,vocalLight,.54)*exp(-7.*abs(bank))*(.32+curl);
 shade+=vec3(.46,.55,.9)*D*sq(curl)*exp(-sq((gap+.15)*2.));
 shade+=vec3(.65,.76,.87)*O*pow(curl,3.);
 col=mix(col,shade,edge);
 col+=mix(vec3(.88,.71,.53),vec3(1.,.4,.38),V)*exp(-31.*abs(bank))*(.16+.93*O)*(.4+curl);
 // The channel holds its position for the duration of the strike.
 float origin=hash(vec2(hits.z,2.))-.5;
 float x=p.x-origin*1.32;
 col+=vec3(.54,.59,.9)*kick*edge*exp(-5.*length(vec2(x,y-.31)))*curl;
 if(kick>.008 && y>0. && y<.56){
  float trunk=x-.19*y+.065*(noise(vec2(y*24.,origin))-.5)+.024*(noise(vec2(y*105.,origin))-.5);
  float bolt=abs(trunk);
  if(y<.155)bolt=min(bolt,abs(trunk+(.155-y)*.67+.011*sin(y*173.)));
  col+=vec3(.68,.78,1.)*smoothstep(.08,.74,kick)*(1.-edge)*(.4*exp(-bolt*81.)+line(bolt,.00064));
 }
 for(int i=0;i<5;i++){
  float j=float(i);
  float ridge=cloud(vec2(p.x*(3.+j*.88)+j*11.,j))*(.35-j*.04)-.075*j;
  ridge+=abs(p.x)*(.077+.031*j)-.075;
  float tree=noise(vec2(p.x*226.+j,j))*.024*smoothstep(1.,4.,j);
  vec3 rock=mix(vec3(.28,.33,.396),vec3(.009,.025,.041),.17+.205*j);
  rock+=sun*vec3(.62,.16,.12)*(.65-.16*j);
  col=mix(col,rock,1.-smoothstep(ridge+tree,ridge+tree+.003,y));
 }
 for(int i=0;i<2;i++){
  float j=float(i);
  vec2 uv=vec2(p.x-p.y*.21,p.y)*vec2(143.-j*54.,9.-j*4.);
  uv.y+=t*(7.+j*1.84)+hash(vec2(floor(uv.x),j))*22.;
  float rain=hash(floor(uv));
  col+=vec3(.46,.72,.91)*D*step(.62,rain)*exp(-12.*abs(fract(uv.x)-rain*.78))*sin(PI*fract(uv.y))*.46;
 }
 return col;
}`;

// The skyline and its reflection use the same buildings and window seeds.
// Only rays below the seawall are displaced.
export const harbor =
  midtown +
  `
// Lamps on the distant piers and their broken reflections share a fixed
// horizontal position. The drum transient lights them without moving the view.
vec3 pierLights(float x,float water,float ripple){
 float pier=floor(x*8.);
 float seed=hash(vec2(pier,38.));
 float dx=fract(x*8.)-(.28+.44*seed);
 vec3 amber=mix(vec3(1.,.34,.14),vec3(1.,.79,.38),seed);
 float beat=kick*(.55+.45*kick);
 if(water<=0.){
  float dy=water+.019+.009*seed;
  float pool=exp(-sq(dx*3.6)-sq(dy*56.));
  float lamp=exp(-sq((abs(dx)-.055)*37.)-sq(dy*310.));
  return amber*beat*(.57*pool+2.7*lamp);
 }
 float width=.09+water*.39;
 float reflection=exp(-sq(dx/width)-water*7.);
 float glints=pow(sat(.44+ripple*1.55),3.);
 return amber*beat*reflection*(.24+glints*2.6);
}
vec3 scene(vec2 p){
 float water=.333-p.y;
 float y=abs(water);
 // p is already in units of viewport height. A wider frame reveals
 // more waterfront on either side of Midtown.
 float x=p.x;
 float aspect=res.x/res.y;
 float ripple=0.;
 if(water>0.){
  vec2 uv=vec2(x*9.,33.)/(water+.29);
  ripple=noise(uv+vec2(t*.29,t*.74))-.5;
  float chop=noise(vec2(uv.x*.29,uv.y*1.72+t*1.03))-.5;
  x+=(ripple+.34*chop)*(.019+water*(.09+.15*B));
  y=y*1.33+ripple*y*.41+chop*.019;
 }
 vec3 col=mix(vec3(.54,.37,.49),vec3(.024,.046,.137),1.-exp(-y*5.));
 vec2 sky=vec2(x,y);
 col+=vec3(.094,.112,.217)*cloud(sky*vec2(2.,5.)+vec2(0.,t*.0019))+stars(sky)*.53;
 float moon=length(sky-vec2(-.336*aspect,.505));
 col+=vec3(.92,.74,.71)*(.23*exp(-7.*moon)+.8*(1.-smoothstep(.026,.029,moon)));
 // Pull back uniformly on phones to keep the main spires in frame.
 float scale=clamp(.94/aspect,1.,2.1);
 // Let the distant banks recede beyond the familiar central view.
 float haze=smoothstep(.75,2.55,abs(x))*(.22+.18*noise(vec2(x*3.,2.)));
 col=mix(midtownView(sky*scale,col,true),col,haze);
 col+=vec3(.086,.072,.137)*exp(-6.*abs(y-.16));
 if(water>0.){
  col=mix(vec3(.013,.031,.096),col,(.68+.2*ripple)*exp(-water*2.));
  col+=col*B*(1.23+ripple)*smoothstep(.0,.09,water);
  col+=vec3(.09,.55,.87)*B*pow(.5+ripple,5.);
 }
 if(kick>0. && water>-.10)col+=pierLights(x*scale,water*scale,ripple);
 return col;
}`;
