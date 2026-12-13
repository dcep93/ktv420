// A limited-palette coastal print. The sun and reflections share a horizon
// with the pier. Surf lines compress toward it in perspective.
export const coast = `
vec3 scene(vec2 p){
 float day=.5+.5*cos(.023*t);
 float x=p.x,y=p.y-.46;
 float light=smoothstep(.01,.55,V);
 float sx=-.33+.098*sin(.023*t);
 vec3 gold=mix(vec3(.83,.7,.94),vec3(1.,.87,.48),day);
 vec3 air=mix(vec3(.38,.32,.57),vec3(1.,.69,.46),day);
 vec3 sky=mix(air,mix(vec3(.05,.084,.24),vec3(.13,.49,.65),day),smoothstep(0.,.51,y));
 float r=length(vec2(x-sx,y-.204-.05*day));
 sky+=gold*.22*exp(-4.*r)+stars(p)*(1.-day);
 sky=mix(sky,mix(air*.89,gold,light),1.-smoothstep(.139,.142,r));
 float streak=cloud(vec2(x*2.+t*.019,y*20.));
 sky=mix(sky,air+.1,.56*smoothstep(.577,.62,streak));
 for(int i=0;i<3;i++){
  float j=float(i);
  float peak=.4*abs(x+.36-.11*j)-.17-.072*j+.065*sin(x*7.+j);
  float ridge=peak+.071*cloud(vec2(14.*x,j));
  ridge=min(.29-.045*j,ridge);
  sky=mix(sky,mix(air,vec3(.078,.18,.29),.43+.215*j),1.-smoothstep(ridge,ridge+.002,y));
 }
 if(y>=0.)return sky;
 float d=-y;
 vec3 foam=mix(vec3(.46,.67,.8),vec3(.99,.96,.78),day);
 vec3 sea=mix(vec3(.064,.2,.33),vec3(.046,.62,.63),day);
 float grain=noise(vec2(x*27.,d*286.+t*1.6));
 vec3 col=mix(sea*.66,sea*1.26,smoothstep(.0,.38,d))+.07*grain;
 float glint=smoothstep(.55,.68,grain);
 col+=light*gold*exp(-abs(x-sx)*8.)*(.12+.96*glint);
 float edge=d+.128*x+.053*sin(x*3.3)-.307+.021*sin(t*1.12+x*3.6);
 float lace=noise(vec2(x*46.,d*69.-t*.93));
 float scallop=.012*sin(19.*x+t)+.019*lace;
 vec3 sand=mix(vec3(.21,.16,.29),vec3(.94,.64,.39),day);
 if(edge>scallop){
  col=sand*(.75+.25*smoothstep(.015,.077,edge));
  col+=gold*light*exp(-abs(x-sx)*7.-edge*15.);
  col+=.04*grain;
 }else{
  float phase=log(1.+d*11.)*3.54-.235*t+x*.68+.12*sin(x*6.+d*4.+t*.47)+.041*lace;
  float wave=fract(phase);
  float size=smoothstep(.0,.11,d);
  float breakLine=.06+.16*B+.096*noise(vec2(x*5.,floor(phase)));
  col=mix(col,sea*.48,size*.73*smoothstep(.58,.98,wave));
  col=mix(col,foam,size*smoothstep(1.-breakLine,1.-.73*breakLine,wave)*(.55+.41*lace));
  col+=glint*O*vec3(.34,.59,.5);
 }
 float wash=abs(edge-scallop+.012);
 return mix(col,foam,1.-smoothstep(.012,.016+.018*lace,wash));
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
}`;
