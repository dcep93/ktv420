import { midtown } from './midtown';
// Pinhole projection. Road, road furniture and tunnels use the same units.
// Scenes share the projection but have independent materials and skies.
export const highwaySpeed = 9,
  citySpeed = 21,
  partySpeed = 51;
export const drive =
  midtown +
  `
float bend(float z){
 float turn=party?.205*sin(t*.52)+.113*sin(t*.27):.083*sin(t*.38)+.059*sin(t*.19);
 return turn*(1.-exp(-max(z-5.,0.)/(party?39.:63.)));
}
float tunnel(float distance){return step(1380.,mod(distance,1680.));}
// Vertical lower walls meet a continuous elliptical vault. The same
// cross-section is used for the portal, ceramic lining and light rails.
float bore(vec2 v){return length(vec2(v.x,max(0.,v.y)*1.31));}
vec3 scene(vec2 p){
 float travel=t*(desert?${highwaySpeed}.:party?${partySpeed}.:${citySpeed}.);
 float hor=desert?.51:.56;
 float y=p.y-hor;
 float z=2.16/max(.0001,-y);
 float shift=bend(z);
 float x=(p.x-shift)*z;

 float lamp=kick+.25*D;
 float phase=t*.075+4.75;
 vec3 edge=desert?hue(phase+2.14):vec3(.05,.73,1.);
 vec3 accent=desert?hue(phase-.9):vec3(1.,.43,.77);
 float dusk=.5+.5*cos(t*.052);
 vec3 horizon=desert?mix(vec3(1.,.49,.21),hue(phase+1.33),.62):mix(vec3(.12,.08,.26),vec3(.38,.155,.244),dusk);
 vec3 zenith=desert?.24*hue(phase)+vec3(.028,.026,.12):mix(vec3(.018,.024,.085),vec3(.109,.046,.181),dusk);
 vec2 skyP=vec2(p.x-bend(180.),max(y,0.));
 float cy=skyP.y;
 vec3 sky=mix(horizon,zenith,1.-exp(-cy*5.5));
 float f=cloud(vec2(skyP.x*2.+t*.018,cy*8.-t*.014));
 sky+=horizon*smoothstep(.48,.86,f)*.24;
 sky+=stars(skyP+vec2(t*.002,0.))*smoothstep(.025,.35,cy);
 if(desert){
  vec2 u=skyP-vec2(0.,.092);
  float r=length(u);
  float voice=smoothstep(.012,.79,V);
  float radius=.198;
  float stripe=u.y;
  float cut=smoothstep(.02,.04,stripe)+smoothstep(-.012,.012,.83+stripe*2.-fract(stripe*43.));
  float curtains=.29+.043*sin(7.*skyP.x+.38*t)+.085*noise(vec2(skyP.x*7.,t*.1));
  sky+=edge*O*exp(-13.*abs(curtains-cy))*(.25+.64*noise(vec2(skyP.x*69.+t,cy)));
  sky+=vec3(1.,.38,.23)*.28*exp(-5.*r);
  vec3 disk=mix(vec3(1.,.13,.48),vec3(1.,.97,.55),smoothstep(-.06,.19,u.y));
  float phraseLevel=history(sat((.2-u.y)*2.4));
  float flare=exp(-sq((u.y+.093-.25*phraseLevel)*20.));
  disk+=vec3(.37,.34,.17)*(flare*V+.74*hits.z);
  disk=mix(vec3(.72,.04,.29),disk,.29+.68*voice+.39*hits.z);
  sky=mix(sky,mix(zenith*.7,disk,sat(voice+.35*hits.z)),sat(cut)*(1.-smoothstep(radius,radius+.003,r)));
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
  float r=length(skyP-vec2(.11*sin(.037*t),.296));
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
  sky=midtownView(cityPoint,sky);
  if(y<0.)sky=mix(vec3(.006,.013,.046),sky,.49*exp(y*8.));
 }
 vec3 col=sky;
 // The central perspective gap shows the horizon beyond the portal.
 float wallZ=7.3/max(.0001,bore(vec2(p.x,y)));
 for(int i=0;i<3;i++)wallZ=7.3/max(.0001,bore(vec2(p.x-bend(wallZ),y)));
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
  tile+=accent*V*(.045+.102*sq(sin(q*.22+t)));
  tile+=vec3(.37,.21,.93)*O*exp(-21.*abs(arc-2.05));
  tile+=vec3(1.,.63,.27)*line(arc+1.28,.039)*(.39+.61*D);
  if(party){
   tile+=hue(t*1.26+q*.064)*O*exp(-89.*rib)*1.52;
   tile+=vec3(.95,.09,.42)*V*exp(-4.*abs(arc-.42-V*(1.25+.52*sin(.175*wallZ+t*3.))));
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
  if(party)dash=smoothstep(-.47,.47,sin(dist*.62832))*.86+.07;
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
   float wet=noise(vec2(x*21.,dist*.27));
   vec3 rail=x<0.?vec3(.09,.67,1.):vec3(1.,.12,.42);
   float streak=pow(.5+.5*cos(dist*.57),6.);
   tar+=rail*(.13+B)*(.17+.73*streak)*exp(-.46*margin);
   tar+=rail*(.085+.24*wet)*exp(-1.9*abs(road-3.8))*smoothstep(.3,.91,wet);
   tar+=vec3(1.,.025,.1)*(.07+.42*wet)*exp(-sq((road-.69)*4.)-sq((z-4.65)*.53));
   tar+=vec3(.74,.85,1.)*streak*exp(-abs(road-5.78)*16.)*.74;
  }
  float hit=.5+.5*cos(dist*.52);
  tar+=vec3(1.,.59,.39)*sq(hit)*exp(-.87*abs(road-4.8))*(.05+lamp*.53+inside*hits.y*1.24);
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
