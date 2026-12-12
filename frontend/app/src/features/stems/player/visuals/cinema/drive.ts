// Pinhole projection. Road, road furniture and tunnels use the same units.
// Scenes share the projection but have independent materials and skies.
export const drive = `
float bend(float z){
 return (.083*sin(t*.38)+.059*sin(t*.19))*(1.-exp(-max(z-5.,0.)/63.));
}
float tunnel(float z){return step(1380.,mod(t*(desert||party?32.:21.)+z,1680.));}
vec3 skyline(vec2 p,vec3 sky){
 vec3 city=sky;
 for(int i=0;i<4;i++){
  float j=float(i),size=23.-4.7*j;
  vec2 q=p*size+vec2(t*.018*(j+1.)+j*14.,0.);
  float id=floor(q.x),seed=hash(vec2(id,j));
  float center=p.x+(.5-fract(q.x))/size;
  float h=(.36+seed*seed*2.67)*(.28+.72*smoothstep(.04,.43,abs(center)));
  float x=fract(q.x);float roof=h-.19*step(.32,abs(x-.5))*step(.5,seed);
  if(seed>.8)roof+=.41*max(0.,1.-abs(x-.5)*2.);
  if(seed<.27)roof+=.22*step(.21,x);
  float mask=smoothstep(.015,.036,min(x,1.-x))*smoothstep(0.,.018,roof-q.y);
  vec2 u=q*vec2(8.+floor(9.*seed),15.);
  float room=hash(floor(u)+j);
  float win=smoothstep(.18,.31,fract(u.x))*smoothstep(.1,.22,fract(u.y))*(1.-smoothstep(.74,.95,fract(u.y)));
  float sweep=pow(.5+.5*cos(7.*x+q.y*3.-2.*t+id),4.);
  vec3 base=mix(vec3(.052,.041,.135),vec3(.156,.145,.273),.17+seed*.64);
  base*=.7+.45*step(.32,x)+.18*cos(3.14*x);
  vec3 color=mix(vec3(.39,.71,1.),vec3(1.,.67,.31),hash(vec2(id,4.)));
  base+=color*win*step(.49,room)*(.27+V*(.3+sweep*1.5))*room;
  if(party){
   float chase=.5+.5*cos(t*4.-id*1.43-j);
   base+=hue(id+j+t*.24)*(.18+O)*chase*win*step(.48,room)*1.43;
   base+=vec3(.17,.8,1.)*O*exp(-27.*abs(roof-q.y));
  }
  // Architectural light washes trace both the roof and vertical mullions.
  float strip=min(abs(x-.065),abs(q.y-roof+.035));
  float wash=.62+.38*cos(.94*t+id+j+q.y*2.);
  base+=vec3(.55,.29,1.)*O*(1.3*exp(-22.*strip)+wash*.56*exp(-4.2*strip));
  base+=vec3(.21,.69,.98)*O*wash*exp(-31.*abs(x-.84));
  base+=vec3(1.,.22,.15)*step(.76,seed)*line(x-.41,.013)*line(q.y-roof+.032,.022);
  city=mix(city,base,mask*(.45+.174*j));
 }
 return city;
}
vec3 scene(vec2 p){
 float travel=t*(desert||party?32.:21.);
 float hor=desert?.51:.56;
 float y=p.y-hor;
 float z=2.16/max(.0001,-y);
 float shift=bend(z);
 float x=(p.x-shift)*z;
 float side=abs(p.x);
 float lamp=kick+.25*D;
 float phase=t*.075+4.75;
 vec3 edge=desert?hue(phase+2.14):vec3(.05,.73,1.);
 vec3 accent=desert?hue(phase-.9):vec3(1.,.43,.77);
 float dusk=.5+.5*cos(t*.052);
 vec3 horizon=desert?mix(vec3(1.,.49,.21),hue(phase+1.33),.62):mix(vec3(.36,.23,.61),vec3(1.,.58,.4),dusk);
 vec3 zenith=desert?.24*hue(phase)+vec3(.028,.026,.12):mix(vec3(.046,.055,.23),vec3(.31,.157,.57),dusk);
 vec2 skyP=vec2(p.x-bend(180.),max(y,0.));
 float cy=skyP.y;
 vec3 sky=mix(horizon,zenith,1.-exp(-cy*5.5));
 float f=cloud(vec2(skyP.x*2.+t*.018,cy*8.-t*.014));
 sky+=horizon*smoothstep(.48,.86,f)*.24;
 sky+=stars(skyP+vec2(t*.002,0.))*smoothstep(.025,.35,cy);
 if(desert){
  vec2 u=skyP-vec2(0.,.092);
  float r=length(u);
  float voice=smoothstep(.018,.65,V);
  float radius=.085+.175*V;
  float stripe=u.y+.009*history(abs(u.x)*4.);
  float cut=smoothstep(.02,.04,stripe)+smoothstep(-.012,.012,.83+stripe*2.-fract(stripe*43.));
  float curtains=.29+.043*sin(7.*skyP.x+.38*t)+.085*noise(vec2(skyP.x*7.,t*.1));
  sky+=edge*O*exp(-13.*abs(curtains-cy))*(.25+.64*noise(vec2(skyP.x*69.+t,cy)));
  sky+=vec3(1.,.38,.23)*voice*exp(-5.*r);
  vec3 disk=mix(vec3(1.,.13,.48),vec3(1.,.97,.55),smoothstep(-.06,.19,u.y));
  sky=mix(sky,disk,sat(cut)*voice*(1.-smoothstep(radius,radius+.003,r)));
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
  vec2 sun=skyP-vec2(.14*sin(.037*t),.042+.082*dusk);
  float r=length(sun);
  sky+=vec3(1.,.62,.32)*smoothstep(.02,.55,V)*dusk*(.63*exp(-6.*r)+1.-smoothstep(.055,.058,r));
  sky=skyline(vec2(skyP.x,y),sky);
  sky+=horizon*.14*exp(-14.*abs(y));
 }
 vec3 col=sky;
 // The central perspective gap shows the horizon beyond the portal.
 float wallZ=7.3/max(.0001,abs(p.x-bend(7.3/max(.0001,side))));
 float hitZ=min(wallZ,y>0.?4.4/y:z);
 float inside=desert||hitZ>245.?0.:tunnel(hitZ);
 float nearPortal=1680.-mod(travel,1680.);
 float farPortal=mod(1380.-travel+1680.,1680.);
 if(inside>.5 && (y>0. || hitZ<z)){
  float q=hitZ+travel;
  bool wall=hitZ==wallZ;
  float v=wall?y*hitZ:p.x*hitZ;
  float seam=abs(fract(q/6.)-.5);
  float lightZ=abs(fract(q/12.)-.5);
  float rail=wall?abs(v-1.75):abs(abs(v)-4.65);
  float chase=.45+.55*cos(floor(q/12.)*1.3-8.*t);
  float lit=.29+lamp*chase*(party?2.8:1.1);
  vec3 tile=vec3(.086,.072,.138)*(1.+.31*noise(vec2(v,q)*4.));
  tile*=.77+smoothstep(.0,.013,seam)*.23;
  tile+=vec3(.96,.51,.25)*lit*exp(-.95*rail-3.*lightZ);
  tile+=vec3(1.,.89,.71)*lit*(1.-smoothstep(.08,.14,rail))*(1.-smoothstep(.12,.17,lightZ))*2.7;
  tile+=accent*V*(.075+.16*sin(q*.22+t)*sin(q*.22+t));
  tile+=vec3(.52,.17,1.)*O*exp(-28.*abs(rail-1.05))*(party?2.8:1.);
  if(party)tile+=vec3(1.,.36,.46)*(kick*1.6+.16)*exp(-seam*36.);
  col=mix(col,tile,1.-smoothstep(165.,245.,hitZ));
 }
 if(y<0.){
  float road=abs(x),width=desert?5.8:6.7;
  float dist=z+travel;
  float grain=hash(floor(vec2(x*98.,dist*38.)));
  float haze=1.-exp(-z*.012);
  vec3 tar=desert?mix(vec3(.035,.023,.076),zenith,.14):vec3(.081,.072,.15);
  tar+=.046*(grain-.28)+.033*noise(vec2(x*8.,dist*2.));
  tar+=horizon*(.11+.22*dusk)*smoothstep(4.,95.,z)*(1.-inside);
  float lane=abs(road-width/3.);
  float dash=smoothstep(.0,.07,fract(dist/10.))*(1.-smoothstep(.44,.5,fract(dist/10.)));
  float w=.065+z/res.y;
  tar+=vec3(.68,.67,.79)*smoothstep(.0,w,w-lane+.065)*dash*.76;
  float margin=abs(road-width+.25);
  tar+=vec3(.51,.49,.63)*exp(-margin*14.);
  tar+=edge*(exp(-margin*2.8)+.36*exp(-margin*.55))*(B*(party?1.65:.71)+(desert?.27:.025));
  if(desert){
   float grid=pow(.5+.5*cos(dist*1.05),14.)*exp(-z*.038);
   tar+=edge*B*(.48*exp(-margin*.58)+grid*(.18+.28*road));
  }
  float hit=.5+.5*cos(dist*.52);
  tar+=vec3(1.,.59,.39)*sq(hit)*exp(-.87*abs(road-4.8))*(.05+lamp*.53);
  tar+=vec3(.09,.71,1.)*B*exp(-sq(x/2.45)-sq((z-6.)/3.1))*(party?1.42:.7);
  if(!desert)tar+=vec3(1.,.073,.12)*(.28+.39*grain)*exp(-sq((road-1.06)*3.)-sq((z-4.3)*.6));
  if(party)tar+=edge*B*pow(.5+.5*cos(z*1.35-t*6.),10.)*.48;
  if(road>width){
   if(desert)tar=zenith*.25+accent*(.032+.065*grain+.025*cos(dist*1.6));
   else if(wallZ<z){
    float height=y*wallZ;
    if(height>-1.14 && inside<.5)tar=sky;
    else if(inside>.5)tar=col;
    else tar=vec3(.13,.12,.22)+.075*grain+accent*line(height+1.18,.039)*(.43+D);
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
 if(!desert && nearPortal>300. && farPortal<245. && (y>=0. || farPortal<z)){
  vec2 wall=vec2(abs(p.x-bend(farPortal)),y)*farPortal;
  float rim=max(wall.x-7.3,wall.y-4.4);
  float facade=max(wall.x-16.,wall.y-8.5);
  if(rim>0. && facade<0.){
   vec3 stone=vec3(.105,.09,.16)*(.86+.28*noise(wall*4.));
   stone+=vec3(.08,.066,.096)*smoothstep(.1,.9,rim);
   stone+=vec3(1.,.49,.17)*(.7*exp(-rim*1.5)+line((rim-.28)/farPortal,.054/farPortal));
   stone+=vec3(.17,.92,.7)*exp(-3.*abs(wall.y-6.))*exp(-2.*abs(mod(wall.x+2.2,4.4)-2.2))*step(wall.x,6.);
   col=mix(col,stone,1.-smoothstep(165.,245.,farPortal));
  }
 }
 return col;
}`;
