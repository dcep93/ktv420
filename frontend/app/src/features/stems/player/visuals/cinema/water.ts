// A limited-palette coastal print. The sun and reflections share a horizon
// with the pier. Surf lines compress toward it in perspective.
export const coast = `
vec3 scene(vec2 p){
 float day=.5+.5*cos(.018*t+1.1);
 float x=p.x,y=p.y-.46;
 float light=vocalLight;
 float sx=-.33+.098*sin(.023*t);
 vec3 gold=mix(vec3(.83,.7,.94),vec3(1.,.87,.48),day);
 vec3 air=mix(vec3(.38,.32,.57),vec3(1.,.69,.46),day);
 vec3 sky=mix(air,mix(vec3(.05,.084,.24),vec3(.13,.49,.65),day),smoothstep(0.,.51,y));
 vec2 sun=vec2(x-sx,y-.204-.05*day);
 float r=length(sun);
 float brush=noise(p*vec2(102.,237.)+noise(24.*p)*6.);
 sky+=.042*(brush-.5);
 vec2 swirl=vec2(x+.12,y-.31);
 float eddy=exp(-3.*length(swirl));
 float theta=atan(swirl.y,swirl.x);
 float stroke=sin(92.*length(swirl)+3.*theta+.23*t+brush*1.2);
 sky+=vec3(.11,.162,.3)*eddy*(.5+.5*stroke)*(1.-day);
 vec2 points=p*8.;
 float nightStar=hash(floor(points));
 vec2 offset=vec2(hash(floor(points)+17.),hash(floor(points)+73.))-.5;
 float dist=length(fract(points)-.5-.58*offset);
 sky+=gold*(1.-day)*step(.78,nightStar)*(.31*exp(-6.*dist)+1.-smoothstep(.024,.05,dist));
 sky+=gold*(.06+.2*light)*exp(-4.*r)+stars(p)*(1.-day);
 vec3 shade=mix(vec3(.18,.16,.32),vec3(.64,.4,.43),day);
 sky=mix(sky,mix(shade,gold,light),1.-smoothstep(.139,.142,r));
 float streak=cloud(vec2(x*2.+t*.019,y*20.));
 sky=mix(sky,air+.1,.34*smoothstep(.577,.62,streak));
 for(int i=0;i<3;i++){
  float j=float(i);
  float peak=.4*abs(x+.36-.11*j)-.17-.072*j+.065*sin(x*7.+j);
  float ridge=peak+.071*cloud(vec2(14.*x,j));
  ridge=min(.27-.045*j+.072*cloud(vec2(x*11.,j)),ridge);
  sky=mix(sky,mix(air,vec3(.078,.18,.29),.43+.215*j),1.-smoothstep(ridge,ridge+.002,y));
 }
 if(y>=0.)return sky;
 float d=-y;
 vec3 foam=mix(vec3(.46,.67,.8),vec3(.99,.96,.78),day);
 vec3 sea=mix(vec3(.064,.2,.33),vec3(.046,.62,.63),day);
 float shore=.31-.104*x-.033*sin(3.*x);
 shore=max(.13,shore);
 float depth=d/shore;
 float drift=x*.071+.021*sin(6.*x+t*.27);
 // A swell crosses the shallows, breaks, runs up the sand, then
 // retreats more slowly. Phase zero is the foot of the beach.
 float cycle=t*.139+drift;
 float u=fract(cycle);
 float run=smoothstep(.0,.31,u)*(1.-smoothstep(.31,1.,u));
 float previous=sin(2.1*x+.44*t);
 float wetLimit=shore+.048+.008*previous;
 float grain=noise(vec2(x*25.,d*300.+t*.75));
 float froth=noise(vec2(x*42.,d*96.+t*.58));
 float lace=noise(vec2(x*131.,d*326.-t*.84));
 float edge=shore-.036+run*(.077+.009*previous)+.012*(froth-.5)+.005*(lace-.5)+.006*sin(31.*x+t*.37);
 float film=edge-d;
 float glint=smoothstep(.56,.8,grain);
 float path=exp(-abs(x-sx)*8.);
 vec3 sand=mix(vec3(.235,.182,.276),vec3(.93,.68,.47),day);
 float wet=1.-smoothstep(-.025,.019,d-wetLimit);
 vec3 col=sand*(1.-.31*wet)+wet*(air*.16+light*gold*path*.43)+.044*(brush-.5);
 if(film>0.){
  float phase=3.9*log(1.+3.1*depth)-3.9*log(4.1)-cycle;
  float ridge=fract(phase+.056*(froth-.5)+.058*sin(7.*x+27.*d));
  vec3 water=sea*(.64+.53*smoothstep(0.,.29,d)+.13*(grain-.5));
  water+=light*gold*path*(.28+.66*glint);
  float swell=smoothstep(.49,.94,ridge);
  water*=1.-.37*swell;
  float crest=smoothstep(.86-.094*B,.97-.083*B,ridge);
  float breakage=smoothstep(.25,.82,depth)*(.44+.25*froth+.28*lace);
  water=mix(water,foam,crest*breakage);
  water+=glint*O*vec3(.17,.25,.23);
  col=mix(col,water,smoothstep(.002,.089,film));
  float fringe=1.-smoothstep(.003,.014+.018*froth,film);
  float wash=exp(-film*24.)*smoothstep(.21,.84,lace+.24*froth)*(.4+.5*run);
  col=mix(col,foam,sat(fringe*(.49+.51*lace)+wash));
 }else{
  float spray=.008*(.4+froth)*run*(.7+.3*D);
  col+=foam*smoothstep(.63,.92,lace)*exp(3.*film/max(.001,spray))*.7;
 }
 return col;
}`;

// Surface shimmer, shafts, suspended plankton and seafloor move on
// independent slow clocks. No moving shape samples a raw attack.
export const reef = `
vec3 scene(vec2 p){
 float depth=1.-p.y;
 vec2 q=vec2(p.x-.25,depth);
 float sun=length(q*vec2(.65,1.));
 float shaft=q.x/(depth+.54);
 float rays=noise(vec2(shaft*13.+sin(.059*t),t*.039))+.42*noise(vec2(shaft*49.,t*.071));
 rays*=.74+.32*noise(vec2(shaft*6.,depth*3.-t*.084));
 vec3 deep=vec3(.004,.034,.123);
 vec3 shallow=vec3(.017,.394,.628);
 // Low frequencies lift the deep blue. The shafts open with the voice,
 // while percussion catches the surface and the moving caustics below.
 float beat=max(kick,.67*D);
 float swell=exp(-sq((depth-.68+.062*rays)*4.8));
 deep+=vec3(.006,.23,.41)*B*(.16+swell);
 shallow+=vec3(.056,.07,.038)*O;
 vec3 col=mix(deep,shallow,pow(p.y,1.85));
 float threads=pow(max(rays-.18,0.),3.)*exp(-1.65*depth);
 // Let syllables glint in the shafts without changing their spread or the fish.
 float sunlight=mix(V,vocalLight,.78)*(.52+.48*smoothstep(0.,.31,depth));
 col+=vec3(.38,.74,.78)*threads*(.08+1.34*sunlight);
 col+=vec3(.33,.84,.87)*sq(rays)*exp(-depth*2.76)*(.09+.30*sunlight);
 col+=vec3(.67,.97,.96)*exp(-sun*(6.7-1.8*V))*(.22+.48*sunlight);
 vec2 surface=vec2(p.x*7.,2.7/(depth+.11));
 surface.y+=1.8*noise(surface*.81+vec2(.15*t,.29*t));
 float shimmer=cloud(surface+vec2(.079*t,t*.18));
 col+=vec3(.6,.86,.91)*exp(-depth*9.)*smoothstep(.39,.74,shimmer)*(.19+1.36*beat);
 for(int i=0;i<3;i++){
  float j=float(i);
  float x=p.x*(3.+j)+j*11.;
  float height=(.32-.09*j)*(.25*noise(vec2(x,1.))+cloud(vec2(2.*x,3.)))+.021;
  // Broken ledges and spurs dissolve into blue water in the distance.
  height+=.068*noise(vec2(x*17.,p.y*56.))+.023*noise(vec2(x*49.,p.y*136.));
  height*=.49+.7*smoothstep(.09,.79,abs(p.x));
  vec3 wall=mix(col,deep*.40,.19+.24*j);
  col=mix(col,wall,1.-smoothstep(height,height+.063-j*.017,p.y));
 }
 // The other instruments pick out patches of luminous plankton in the current.
 float shoal=smoothstep(.38,.78,noise(p*5.+vec2(.017*t,.032*t)));
 col+=vec3(.06,.54,.49)*shoal*(.26*O+.32*bands.y)*depth;
 col+=vec3(.58,1.,.89)*stars(p*.24+vec2(.00092*t,-.0014*t))*(.16+shoal*(2.4*O+3.*bands.z));
 return col;
}`;

// Keep the bow and sand in frame. Extend the water to the right in the mixer
// and above the wreck on phones. The moray uses the same image coordinates.
export function wreckSize(w: number, h: number) {
  return { width: Math.min(w, h * 2.04), height: Math.min(h, w / 1.48) };
}

export const antilla = `
uniform sampler2D wreck;
uniform vec2 extent;
vec3 scene(vec2 p){
 vec2 screen=gl_FragCoord.xy/res;
 vec2 uv=screen*extent;
 float d=1.-p.y;
 float x=p.x+.5*res.x/res.y;
 float voice=mix(V,vocalLight,.76);
 float beat=max(kick,.67*D);
 // Sample the painted plate in its own space. Use the open central sand
 // beyond the stern, so no extra hull or repeated coral appears at the edge.
 vec2 at=vec2(1.-abs(1.-uv.x),abs(1.-uv.y));
 float past=smoothstep(.81,1.,uv.x)*smoothstep(1.,1.05,extent.x);
 float above=smoothstep(.71,1.,uv.y)*smoothstep(1.,1.07,extent.y);
 vec3 plate=texture(wreck,at).rgb;
 vec3 shallows=texture(wreck,vec2(.48+.229*sin(uv.x*5.1),at.y+.012*cos(11.*uv.x))).rgb;
 float ripple=noise(vec2(x*5.+t*.14,uv.y*32.-t*.12));
 vec3 blue=mix(vec3(.015,.34,.51),vec3(.027,.81,.91),pow(p.y,1.65));
 blue+=.08*noise(vec2(x*2.,d*3.));
 vec3 bed=mix(shallows,blue,smoothstep(.165,.285,uv.y+.029*ripple));
 plate=mix(plate,bed,past);
 plate=mix(plate,blue,above);
 // Filter the sun through the water and leave shadows inside open steel.
 float openWater=smoothstep(.04,.48,plate.g-plate.r);
 float light=smoothstep(.09,.7,plate.g);
 float z=(x-.63*res.x/res.y)/(.78+d);
 z+=.014*noise(vec2(x*4.,d*7.-t*.28));
 float streak=noise(vec2(22.*z+.48*sin(.14*t),.08*t))+.47*noise(vec2(69.*z,t*.127));
 float beam=pow(streak,3.)*exp(-1.73*d)*light;
 vec3 color=plate*vec3(.76,.83,.91);
 color+=vec3(.52,.88,.89)*beam*(.032+.25*voice);
 color+=vec3(.11,.28,.37)*B*(.37+.63*openWater)*smoothstep(.25,.74,d)*light;
 // Other catches the iron oxide and the sunlit edges of trusses.
 float iron=smoothstep(.02,.3,plate.r-plate.b);
 color+=vec3(.48,.26,.084)*O*(iron+.57*light*(1.-openWater));
 // A shallow refractive mesh slides across the white sand. The beat
 // lights the crests without changing the water's speed.
 vec2 q=vec2(x*7.,4./(.23+uv.y));
 float a=noise(q*.81+vec2(t*.17,.07*t));
 float net=exp(-8.*abs(sin(q.x+a*4.)+sin(q.y-a*2.+.23*t)));
 float floorLight=1.-smoothstep(.15,.26,uv.y);
 vec2 ripples=vec2(17.*x,8./(.15+d))+t*.22+ripple*1.6;
 float surface=exp(-d*10.)*smoothstep(.36,.88,noise(ripples));
 color+=vec3(.29,.54,.59)*surface*(above+past);
 color+=vec3(1.,.98,.68)*light*(floorLight*net+surface)*(.06+.43*beat);
 color+=vec3(.67,1.,.94)*stars(p*.22+vec2(.0007*t,-.0011*t))*(.19+1.8*O);
 return color;
}`;
