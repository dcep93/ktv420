import { midtown } from './midtown';
// Pinhole projection. Road, road furniture and tunnels use the same units.
// Scenes share the projection but have independent materials and skies.
export const highwaySpeed = 9,
  citySpeed = 21;
export const partyHeight = 1.74;

// Keep passing lamps at full intensity. The distant bulbs converge on a
// handful of pixels, so their additive halos need to fade with depth.
const lampNear = 18, lampFalloff = 40;
export function streetlightGain(z: number) {
  return 1 / (1 + (Math.max(0, z - lampNear) / lampFalloff) ** 2);
}

const turnDepth = 19,
  anticipation = 0.44;

// Integrate the speed changes analytically: fast straights, slower apexes.
// Seeking or handing off a song never changes the distance already covered.
export function partyTravel(t: number) {
  return 84 * t + 9 * Math.sin(1.48 * t) + 13 * Math.sin(0.45 * t);
}

export function partyRide(t: number, aspect: number) {
  const travel = partyTravel(t);
  const limit = Math.min(0.48, aspect * 0.36);
  const curve = (time: number) =>
    limit * Math.tanh(1.12 * Math.sin(0.74 * time) + 0.54 * Math.sin(1.31 * time + 0.6) + 0.28 * Math.sin(0.36 * time));
  const turn = curve(t),
    ahead = curve(t + 1.48);
  // A shallow roll on wide mixer canvases keeps both shoulders in view.
  const bank = turn * 0.235 * Math.min(1, 2.25 / aspect);
  return { travel, turn, ahead, bank };
}
export type PartyRide = ReturnType<typeof partyRide>;

// Match the shader projection for signposts, lights and the ribbons.
export function partyBend(ride: PartyRide, z: number) {
  const u = 1 - Math.exp(-Math.max(z - 5, 0) / turnDepth);
  return u * (ride.turn + (ride.ahead - ride.turn) * anticipation * u * u);
}

export const drive =
  midtown +
  `
uniform vec4 ride; // distance, current turn, next turn, camera roll
float bend(float z){
 float d=max(z-5.,0.);
 if(party){
  float u=1.-exp(-d/${turnDepth}.);
  return u*mix(ride.y,ride.z,${anticipation}*u*u);
 }
 return (.083*sin(t*.38)+.059*sin(t*.19))*(1.-exp(-d/63.));
}
float tunnel(float distance){return step(1380.,mod(distance,1680.));}
// Vertical lower walls meet a continuous elliptical vault. The same
// cross-section is used for the portal, ceramic lining and light rails.
float bore(vec2 v){return length(vec2(v.x,max(0.,v.y)*1.31));}
// Strong bends can make repeated guesses at the tunnel depth bounce
// between opposite walls. Find the ring that encloses this ray instead.
// In projected radius the circles nest and the final interpolation is smooth.
float partyWall(vec2 ray) {
 float lo=.0001,hi=bore(ray)+.49;
 float a=bore(vec2(ray.x-bend(7.3/lo),ray.y))-lo;
 float b=bore(vec2(ray.x-bend(7.3/hi),ray.y))-hi;
 for(int i=0;i<10;i++){
  float r=.5*(lo+hi);
  float gap=bore(vec2(ray.x-bend(7.3/r),ray.y))-r;
  if(gap>0.){lo=r;a=gap;}else{hi=r;b=gap;}
 }
 return 7.3/mix(lo,hi,sat(a/max(.000001,a-b)));
}
vec3 scene(vec2 p){
 float travel=party?ride.x:t*(desert?${highwaySpeed}.:${citySpeed}.);
 if(party){
  float c=cos(ride.w),s=sin(ride.w);
  vec2 pivot=vec2(0.,.56);
  p=pivot+mat2(c,-s,s,c)*(p-pivot);
 }
 float hor=desert?.51:.56;
 float y=p.y-hor;
 float z=(party?${partyHeight}:2.16)/max(.0001,-y);
 float shift=bend(z);
 float x=(p.x-shift)*z;

 float lamp=kick+.25*D;
 float phase=t*.075+4.75;
 vec3 edge=desert?hue(phase+2.14):vec3(.05,.73,1.);
 vec3 accent=desert?hue(phase-.9):vec3(1.,.43,.77);
 float dusk=.5+.5*cos(t*.052);
 vec3 horizon=desert?mix(vec3(1.,.49,.21),hue(phase+1.33),.62):mix(vec3(.12,.08,.26),vec3(.38,.155,.244),dusk);
 vec3 zenith=desert?.24*hue(phase)+vec3(.028,.026,.12):mix(vec3(.018,.024,.085),vec3(.109,.046,.181),dusk);
 // On a vertical display compress the whole skyline pan so the moon
 // keeps its place among the towers, even under the camera roll.
 float aspect=res.x/res.y;
 float pan=bend(180.)*(desert?1.:smoothstep(.34,1.44,aspect));
 vec2 skyP=vec2(p.x-pan,max(y,0.));
 float cy=skyP.y;
 vec3 sky=mix(horizon,zenith,1.-exp(-cy*5.5));
 float f=cloud(vec2(skyP.x*2.+t*.018,cy*8.-t*.014));
 sky+=horizon*smoothstep(.48,.86,f)*.24;
 sky+=stars(skyP+vec2(t*.002,0.))*smoothstep(.025,.35,cy);
 if(desert){
  vec2 u=skyP-vec2(0.,.092);
  float r=length(u);
  float radius=.198;
  float stripe=u.y;
  float cut=smoothstep(.02,.04,stripe)+smoothstep(-.012,.012,.83+stripe*2.-fract(stripe*43.));
  float curtains=.29+.043*sin(7.*skyP.x+.38*t)+.085*noise(vec2(skyP.x*7.,t*.1));
  sky+=edge*O*exp(-13.*abs(curtains-cy))*(.25+.64*noise(vec2(skyP.x*69.+t,cy)));
  sky+=vec3(1.,.38,.23)*.28*exp(-5.*r);
  // The same exposure across the whole disk keeps the stripes and rim still.
  vec3 disk=mix(vec3(1.,.13,.48),vec3(1.,.97,.55),smoothstep(-.06,.19,u.y));
  sky=mix(sky,mix(zenith*.7,disk,vocalLight),sat(cut)*(1.-smoothstep(radius,radius+.003,r)));
  for(int i=0;i<4;i++){
   float j=float(i),q=skyP.x*(4.+j)+sin(.033*t)*(j+1.)+j*20.;
   float high=.04+.29*cloud(vec2(q,.8*j))-.032*j;
   high*=smoothstep(.0,.53,abs(skyP.x))+.08;
   float ridge=high-cy;
   vec3 rock=mix(zenith,horizon,.49-.125*j)*(.84-.09*j+.15*noise(vec2(q*16.,cy*12.)));
   rock+=edge*exp(-160.*abs(ridge))*(.02+O*1.69);
   sky=mix(sky,rock,smoothstep(-.002,0.,ridge));
  }
 }else{
  // Place the moon left of the towers at its original elevation. On narrow
  // screens the gap between the two spires stays visible through tight bends.
  float moonX=aspect>=1.55?-min(.22*aspect,.5*aspect-.47):-min(.128,.24*aspect);
  float r=length(skyP-vec2(moonX,.296));
  sky+=vec3(1.,.65,.36)*.29*exp(-8.*r);
  sky=mix(sky,vec3(1.,.94,.79),1.-smoothstep(.038,.041,r));
  sky+=horizon*.14*exp(-14.*abs(y));
  // Only the water below the FDR catches the tower lights.
  vec2 cityPoint=vec2(skyP.x,abs(y))*1.62;
  if(y<0.){
   float ripple=noise(vec2(cityPoint.x*23.,cityPoint.y*196.+t*.92))-.5;
   cityPoint.x+=ripple*(.024+.31*cityPoint.y);
   cityPoint.y*=1.27+ripple*.61;
  }
  sky=midtownView(cityPoint,sky,false);
  if(y<0.)sky=mix(vec3(.006,.013,.046),sky,.49*exp(y*8.));
 }
 vec3 col=sky;
 // The central perspective gap shows the horizon beyond the portal.
 float wallZ=7.3/max(.0001,bore(vec2(p.x,y)));
 if(party){
  if(mod(travel,1680.)>=1135. || (y<0. && abs(x)>6.7))wallZ=partyWall(vec2(p.x,y));
 }else{
  for(int i=0;i<3;i++)wallZ=7.3/max(.0001,bore(vec2(p.x-bend(wallZ),y)));
 }
 float hitZ=min(wallZ,z);
 float inside=desert||hitZ>245.?0.:tunnel(travel+hitZ);
 float nearPortal=1680.-mod(travel,1680.);
 float farPortal=mod(1380.-travel+1680.,1680.);
 if(inside>.5 && wallZ<=z){
  float q=wallZ+travel;
  float v=y*wallZ;
  float arc=7.3*asin(clamp(v*1.31/7.3,0.,1.))+min(0.,v);
  float rib=abs(fract(q/6.)-.5);
  float lightZ=abs(fract(q/12.)-.5);
  float rail=abs(arc-5.42);
  float chase=.72+.28*cos(floor(q/12.)*1.3-8.*t);
  float lit=.135+chase*(hits.y*1.77+.34*D);
  vec3 bulb=party?mix(vec3(.31,.6,1.),vec3(1.,.22,.56),.5+.5*sin(q*.23+t)):vec3(1.,.68,.34);
  vec3 tile=mix(vec3(.126,.142,.184),vec3(.046,.047,.082),smoothstep(1.3,5.,arc));
  vec2 grid=abs(fract(vec2(q,arc)*vec2(1.24,2.48))-.5);
  tile*=.69+.31*smoothstep(.0,.055,min(grid.x,grid.y));
  tile*=.74+.26*smoothstep(.0,.017,rib);
  tile+=vec3(.07,.18,.24)*line(arc-.59,.22);
  tile+=bulb*lit*(.91*exp(-.64*rail-2.*lightZ)+.43*exp(-.35*rail-6.*lightZ));
  tile+=mix(bulb,vec3(1),.48)*lit*line(rail,.17)*line(lightZ,.16)*3.4;
  tile+=accent*vocalLight*(.045+.102*sq(sin(q*.22+t)));
  tile+=vec3(.37,.21,.93)*O*exp(-21.*abs(arc-2.05));
  tile+=vec3(1.,.63,.27)*line(arc+1.28,.039)*(.39+.61*D);
  if(party){
   tile+=hue(t*1.26+q*.064)*O*exp(-89.*rib)*1.52;
   tile+=vec3(.95,.09,.42)*vocalLight*exp(-4.*abs(arc-.42-V*(1.25+.52*sin(.175*wallZ+t*3.))));
  }
  col=mix(col,tile,1.-smoothstep(165.,245.,wallZ));
 }
 if(y<0.){
  float road=abs(x),width=desert?5.8:6.7;
  float dist=z+travel;
  float grain=hash(floor(vec2(x*98.,dist*38.)));
  float haze=1.-exp(-z*.009);
  vec3 tar=desert?mix(vec3(.035,.023,.076),zenith,.14):vec3(.048,.048,.089);
  tar+=.046*(grain-.28)+.033*noise(vec2(x*8.,dist*2.));
  tar+=horizon*(.11+.22*dusk)*smoothstep(4.,95.,z)*(1.-inside);
  float lane=abs(road-width/3.);
  float dash=smoothstep(.0,.07,fract(dist/10.))*(1.-smoothstep(.44,.5,fract(dist/10.)));
  // A short shutter blends approaching paint into the tarmac.
  if(party){
   float paint=sin(dist*.449);
   dash=mix(.46,smoothstep(-.72,.72,paint)*.81+.08,1.-smoothstep(34.,112.,z));
  }
  float w=.065+z/res.y;
  tar+=vec3(.68,.67,.79)*smoothstep(.0,w,w-lane+.065)*dash*.76;
  float margin=abs(road-width+.25);
  tar+=vec3(.51,.49,.63)*exp(-margin*14.);
  tar+=edge*(exp(-margin*2.8)+.36*exp(-margin*.55))*(B*.71+(desert?.27:.025));
  if(desert){
   float grid=pow(.5+.5*cos(dist*1.05),14.)*exp(-z*.038);
   tar+=edge*B*(.48*exp(-margin*.58)+grid*(.18+.28*road));
  }
  if(party){
   // Longitudinal wet reflections and segmented luminous curbs stream
   // past the camera. Fade the small markings before they alias at distance.
   float wet=noise(vec2(x*21.,dist*.27));
   vec3 rail=x<0.?vec3(.09,.67,1.):vec3(1.,.12,.42);
   float sweep=1.-smoothstep(36.,122.,z);
   float streak=pow(.5+.5*cos(dist*.39),4.)*sweep;
   float kerb=1.-smoothstep(.27,.32,abs(road-6.02));
   float bars=smoothstep(-.44,.44,cos(.34*dist+road*2.3));
   tar+=kerb*mix(rail*.32,vec3(.59,.64,.81),bars)*sweep*(.53+.33*D);
   // Short groups of three inlaid arrows on each side of the racing line.
   float chevron=mod(dist+abs(road-3.29)*2.8,280.);
   float marks=abs(mod(chevron,11.)-5.5);
   float chevrons=(1.-smoothstep(.64,1.62,marks))*(1.-smoothstep(.64,.72,abs(road-3.29)));
   tar+=mix(rail,vec3(1.),.44)*chevrons*step(chevron,33.)*sweep*(.57+.55*B);
   float tread=noise(vec2(x*41.,dist*.076));
   tar+=rail*(.07+.18*B)*sq(tread)*smoothstep(1.3,5.,road)*sweep;
   tar+=rail*(.13+B)*(.17+.73*streak)*exp(-.46*margin);
   tar+=rail*(.085+.24*wet)*exp(-1.9*abs(road-3.8))*smoothstep(.3,.91,wet);
   tar+=vec3(1.,.025,.1)*(.07+.42*wet)*exp(-sq((road-.69)*4.)-sq((z-4.65)*.53));
   tar+=vec3(.74,.85,1.)*streak*exp(-abs(road-5.78)*16.)*.74;
  }
  float hit=.5+.5*cos(dist*.52);
  // Match streetlightGain for the pools on open asphalt.
  float spill=mix(1./(1.+sq(max(0.,z-${lampNear}.)/${lampFalloff}.)),1.,inside);
  tar+=vec3(1.,.59,.39)*sq(hit)*exp(-.87*abs(road-4.8))*((.05+lamp*.53)*spill+inside*hits.y*1.24);
  tar+=vec3(.09,.71,1.)*B*exp(-sq(x/2.45)-sq((z-6.)/3.1))*.7;
  if(!desert)tar+=vec3(1.,.073,.12)*(.28+.39*grain)*exp(-sq((road-1.06)*3.)-sq((z-4.3)*.6));
  if(road>width){
   if(desert)tar=zenith*.25+accent*(.032+.065*grain+.025*cos(dist*1.6));
   else if(wallZ<z){
    float height=y*wallZ;
    if(height>-1.14 && inside<.5)tar=sky;
    else if(inside<.5)tar=vec3(.064,.07,.103)+.035*grain+vec3(.96,.59,.29)*exp(-22.*abs(height+1.19))*(.26+D);
    else tar=col;
   }
  }
  if(!desert && inside<.5 && road<width){
   // The approaching sign gantry shades the road.
   tar*=.76+.24*smoothstep(.45,1.85,abs(mod(dist,420.)-162.));
  }
  vec3 fog=desert?sky:mix(zenith,horizon,.44);
  if(road<=width||inside>.5||desert)col=mix(tar,fog,haze*.75*(1.-inside));
  else col=tar;
 }
 // Project the entrance on the same plane as the first roof tile.
 if(!desert && nearPortal>300. && farPortal<245. && (farPortal<z || y*wallZ>-1.14)){
  vec2 wall=vec2(abs(p.x-bend(farPortal)),y)*farPortal;
  float rim=bore(wall)-7.3;
  float coping=8.23-.28*max(wall.x-10.,0.);
  if(rim>0. && wall.y<coping && wall.x<53.){
   vec2 brick=vec2(wall.x*.46,wall.y*1.52);
   brick.x+=.5*floor(brick.y);
   vec2 seam=abs(fract(brick)-.5);
   float mortar=smoothstep(.455,.496,max(seam.x,seam.y));
   vec3 stone=vec3(.22,.186,.222)*(.71+.27*hash(floor(brick))-.46*mortar);
   if(rim<1.14){
    float joints=fract(atan(max(0.,wall.y)*1.31,wall.x)*14.);
    stone=vec3(.27,.26,.31)*(.45+.5*smoothstep(.045,.22,rim)+.31*line(rim-.94,.12));
    stone*=.72+.28*smoothstep(.01,.05,joints);
   }
   stone*=.72+.3*noise(wall*4.);
   stone+=vec3(.32,.233,.17)*line(wall.y-coping+.23,.18);
   stone+=vec3(.96,.53,.2)*(.35*exp(-rim*3.)+line(rim-.13,.037));
   float dx=mod(wall.x+2.23,4.46)-2.23;
   float dy=wall.y-6.91;
   if(abs(dx)<.64 && abs(dy)<.49 && wall.x<6.) {
     stone=vec3(.025,.036,.039)+vec3(.17,1.,.64)*max(line(dx,.05)*step(abs(dy),.27),line(abs(dx)-dy-.23,.064)*step(dy,.05));
   }
   stone+=vec3(.12,.65,.43)*exp(-2.7*length(vec2(dx,dy)))*step(wall.x,6.);
   stone*=.32+.68*smoothstep(-5.,.5,wall.y);
   col=mix(col,stone,1.-smoothstep(165.,245.,farPortal));
  }
 }
 return col;
}`;
