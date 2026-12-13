// Low sun through a break in the weather. The same moving front shades the
// mountains and catches light from a drum strike inside the cloud.
export const storm = `
vec3 scene(vec2 p){
 float y=p.y-.24;
 float gap=p.x-.23*sin(t*.041);
 float sun=V*exp(-3.7*length(vec2(gap,y-.07)));
 vec3 col=mix(vec3(.84,.58,.43),vec3(.044,.143,.246),smoothstep(-.09,.6,y));
 col+=vec3(1.,.24,.23)*sun;
 float z=1./(.27+max(0.,y));
 vec2 q=vec2(p.x*z+t*.029,z*1.6);
 float billow=cloud(q*.93);
 float curl=cloud(2.3*q+billow*1.9+vec2(0,t*.043));
 float bank=y-.38+.28*(billow-.5)+.235*(curl-.5)+.068*B+.075*abs(gap);
 float edge=smoothstep(-.07,.04,bank);
 float beams=noise(vec2(31.*gap/(1.2-y),t*.13));
 col+=vec3(1.,.55,.39)*sun*(.4+beams)*smoothstep(.0,.28,y);
 vec3 shade=mix(vec3(.042,.066,.115),vec3(.34,.445,.51),smoothstep(.32,.78,curl*.68+billow*.32));
 shade*=1.-.35*B;
 shade+=vec3(.65,.76,.87)*O*pow(curl,3.);
 col=mix(col,shade,edge);
 col+=mix(vec3(.88,.71,.53),vec3(1.,.4,.38),V)*exp(-31.*abs(bank))*(.16+.93*O)*(.4+curl);
 // The channel holds its position for the duration of the strike.
 float origin=hash(vec2(hits.w,2.))-.5;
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

// Draw the harbor and its reflection in a single pass. Below the seawall,
// wave normals displace the ray before it samples the same buildings.
export const harbor = `
vec3 scene(vec2 p){
 float water=.322-p.y;
 float y=abs(water);
 float x=p.x;
 float wave=0.;
 if(water>0.){
  vec2 uv=vec2(x*7.,27.)/(water+.21);
  wave=noise(uv+vec2(t*.39,t*.91))-.5;
  float chop=noise(vec2(uv.x*.28,uv.y*2.+t*1.24))-.5;
  x+=(wave+.4*chop)*(.017+water*(.1+.26*B));
  y=y*1.39+wave*y*.42+chop*.022;
 }
 vec3 col=mix(vec3(.46,.44,.62),vec3(.037,.057,.146),1.-exp(-y*6.));
 vec2 sky=vec2(x,y);
 col+=vec3(.12,.16,.36)*cloud(sky*vec2(2.,5.)+t*.009)+stars(sky)*.72;
 float moon=length(sky-vec2(.26*cos(t*.021),.51));
 col+=vec3(1.,.46,.67)*smoothstep(.025,.6,V)*(.46*exp(-8.*moon)+1.-smoothstep(.057,.06,moon));
 for(int i=0;i<4;i++){
  float j=float(i);
  float size=24.-j*5.8;
  float u=x*size+27.*j+.042*t*(1.+j*.29);
  float id=floor(u);
  float a=hash(vec2(id,j+4.));
  float b=hash(vec2(id+82.,j));
  float h=.049+(.22+.13*j-.05*j*j)*a*a;
  if(i==2)h+=.159*smoothstep(.68,.98,b);
  if(i==3)h*=.52;
  float fx=fract(u),side=abs(fx-.5);
  float roof=h-.029*step(.31,side)*step(.42,b)-.015*step(.404,side);
  if(b>.76)roof+=.052*(.5-fx);
  float d=roof-y;
  if(a>.7){
   float lamp=length(vec2((fx-.5)/size,y-h-.045));
   col*=1.-.6*line((fx-.5)/size,.00061)*step(y,h+.045);
   col+=vec3(1.,.62,.38)*(.48+.43*sin(t*1.4+id))*exp(-367.*lamp);
  }
  if(d<0. || side>.47)continue;
  vec2 cell=vec2(fx*(7.+floor(14.*b)),y*(71.+floor(44.*b)));
  vec2 pane=fract(cell);
  float room=hash(floor(cell)+vec2(id*3.,j));
  float windowLight=smoothstep(.06,.26,pane.x)*smoothstep(.0,.18,pane.y)*(1.-smoothstep(.59,.88,pane.y));
  float panel=step(.71,fx);
  vec3 base=vec3(.053,.068,.142)*(.72+.4*b-.44*panel);
  vec3 gold=mix(vec3(.93,.46,.19),vec3(1.,.88,.6),a);
  vec3 tint=b>.56?vec3(.34,.7,1.):gold;
  float sweep=pow(.5+.5*cos(y*32.-t*1.27+id),6.);
  base+=tint*windowLight*step(.47,room)*room*(.35+.38*b+D*sweep*1.46);
  base+=vec3(1.,.49,.72)*V*step(.62,a)*windowLight*(.38+.85*sweep);
  float trim=min(abs(fx-.71)/size,d);
  base+=vec3(.38,.59,.86)*O*(.64*exp(-253.*trim)+line(trim,.0005));
  base+=gold*kick*.53*exp(-176.*abs(d-.019));
  col=mix(col,base,.55+.15*j);
 }
 col=mix(col,vec3(.55,.48,.72),.26*exp(-5.*y));
 // Lamps and two directions of traffic on the elevated waterfront road.
 float deck=y-.029-.009*sin(5.*x);
 col*=1.-.89*line(deck,.007);
 col+=vec3(1.,.57,.25)*exp(-299.*abs(deck-.016))*pow(.5+.5*cos(x*168.),5.);
 for(int i=0;i<2;i++){
  float dir=float(i)*2.-1.;
  float u=x*8.+dir*t*.42;
  float car=abs(fract(u)-.5);
  vec3 lamp=i==0?vec3(1.,.54,.31):vec3(.59,.91,1.);
  col+=lamp*exp(-car*14.-262.*abs(deck-dir*.003))*(.68+kick*1.82);
 }
 if(water>0.){
  col=mix(vec3(.013,.029,.086),col,(.63+.21*wave)*exp(-water*2.));
  col+=col*B*(1.26+wave)*smoothstep(.0,.09,water);
  col+=vec3(.09,.55,.87)*B*pow(.5+wave,5.);
 }
 return col;
}`;
