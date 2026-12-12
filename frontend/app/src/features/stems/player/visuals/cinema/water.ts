export const coast = `
float breakers(vec2 p) {
 return sin(p.y*43.+t*1.87+1.4*sin(4.*p.x+t*.37)+2.*noise(p*6.+t*.21));
}
vec3 scene(vec2 p){
 float day=.5+.5*cos(t*.019+1.),a=res.x/res.y;
 float y=p.y-.593;
 float voice=smoothstep(.025,.64,V);
 float twilight=4.*day*(1.-day);
 vec2 sun=vec2(.19*min(a,2.4)+.14*sin(t*.019+1.),.08+.115*day-.076*twilight);
 vec3 warm=mix(vec3(.32,.22,.53),vec3(1.,.51,.25),day);
 warm=mix(warm,vec3(1.,.32,.23),.73*twilight);
 vec3 light=mix(vec3(.59,.91,1.),vec3(1.,.88,.55),day);
 if(y>0.){
  vec2 v=vec2(p.x,y)-sun;float r=length(v);
  vec3 sky=mix(warm,mix(vec3(.021,.027,.113),vec3(.12,.43,.67),day),smoothstep(-.035,.44,y));
  float f=cloud(vec2(p.x*2.-t*.012,1.6/(y+.215))+3.);
  float mask=smoothstep(.43,.73,f)*smoothstep(.0,.08,y);
  sky+=stars(p)*(1.-day)+light*voice*(.2+.65*V)*exp(-5.7*r);
  sky=mix(sky,mix(light,vec3(.22,.126,.294),smoothstep(.52,.72,f)),mask*(.3+.7*O));
  sky+=light*voice*((.3+V)*exp(-21.*r)+1.-smoothstep(.04+.038*V,.043+.038*V,r));
  for(int i=0;i<3;i++){
   float j=float(i);
   float mountain=cloud(vec2(p.x*5.+j*72.,j))*(.24-.055*j)*smoothstep(.1,.84,abs(p.x-sun.x))-.01;
   sky=mix(sky,mix(vec3(.032,.09,.143),warm,.35-.14*j),1.-smoothstep(mountain,mountain+.002,y));
  }
  return sky;
 }
 float d=-y;vec2 world=vec2(p.x,d)*vec2(.22,.31)/(d+.038);
 float surge=.427+.016*sin(t*.93+p.x*3.)+.014*sin(8.*p.x+t*.39)+.052*B+.02*noise(p*12.);
 float beach=surge-d;
 float sand=cloud(p*vec2(28,57))+hash(floor(p*760.))*.22;
 float wet=smoothstep(-.08,-.01,beach+.018*sand);
 vec3 shore=mix(vec3(.095,.063,.098),vec3(.86,.53,.34),day)*(.57+.44*sand);
 shore=mix(shore,shore*.47+warm*.24,wet);
 vec2 q=vec2(world.x,1./(d+.052));
 float roll=breakers(vec2(world.x,q.y*.053));
 float wave=cloud(q*vec2(6.,4.)+vec2(.26*t,-t*.63));
 float ripple=noise(q*vec2(31,28)+vec2(t,-t*2.));
 float spec=wave*.59+ripple*.24+roll*(.08+.065*B);
 float reflection=exp(-abs(p.x-sun.x+(spec-.44)*d*.78)/(d*.28+.015));
 float glitter=smoothstep(.48,.69,spec);
 vec3 sea=mix(vec3(.015,.12,.22),vec3(.036,.64,.63),smoothstep(.0,.39,d))*(.48+spec)*(.29+.71*day);
 sea+=warm*.6*exp(-20.*d)+vec3(.098,.16,.22)*smoothstep(.51,.69,spec);
 float crest=smoothstep(.77,.99,roll)*smoothstep(.095,.26,d)*smoothstep(.30,.61,wave+ripple*.19);
 float froth=cloud(p*vec2(36,98)+vec2(.2*t,t*2.));
 float edge=beach+.031*(froth-.5);
 float lace=1.-smoothstep(.002,.063+kick*.025,abs(edge));
 float foam=max(crest,lace)*smoothstep(.22,.62,froth+.13*ripple);
 sea+=mix(vec3(.04,.67,1.),vec3(.94,.99,.95),day)*foam*(.7+.4*D+kick);
 vec3 col=mix(shore,sea,smoothstep(-.003,.004,edge));
 col+=vec3(1.,.26,.54)*voice*history(d*2.2)*reflection*(.45+glitter*1.32)*wet;
 col+=light*reflection*(voice*V*1.93)*(.38+glitter*1.55)*max(wet,step(0.,edge));
 col+=vec3(.03,.83,.93)*(1.-day)*O*lace*froth;
 return col;
}`;

export const reef = `
vec3 scene(vec2 p){
 float z=1.04-p.y;
 float shaft=p.x/(z+.47);
 float beams=pow(noise(vec2(shaft*15.+sin(.2*t),t*.18)),3.)+.42*noise(vec2(47.*shaft,t*.23));
 vec3 c=mix(vec3(.009,.029,.102),vec3(.015,.45,.51),pow(p.y,1.8));
 c+=vec3(.15,.54,.52)*beams*exp(-z*2.)*(.23+V*.99);
 for(int i=0;i<3;i++){
  float j=float(i),x=p.x*(4.+j)+j*15.;
  float floorY=(.4-.093*j)*(.45*noise(vec2(x,3.))+.6*cloud(vec2(2.*x,0.)))+.03;
  c=mix(c,vec3(.018,.13,.2)*(1.-.34*j),1.-smoothstep(floorY,floorY+.005,p.y));
 }
 vec2 q=vec2(p.x*3.,1./(z+.11))*4.;
 q+=2.*vec2(sin(q.y*.8+t*.55),cos(q.x*.5-t*.33));
 float caustic=pow(sat(1.-abs(sin(q.x+t*.37)*cos(q.y)+.36*sin(q.y+q.x+t))),7.);
 c+=vec3(.35,.93,.88)*caustic*exp(-z*12.)*(.12+1.5*O);
 float dusty=stars(p*.51+vec2(t*.003,-t*.006));
 c+=vec3(.46,.95,1.)*dusty*(.38+O);
 return c;
}`
