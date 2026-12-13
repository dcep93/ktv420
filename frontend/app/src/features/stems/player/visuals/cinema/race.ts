// Project the road and its waveform rails from a common vanishing point.
// Bank the camera around the rear axle so the car holds its line through bends.
export const race = `
float curve(float z){
 float turn=smoothstep(6.,34.,z);
 float bend=.39*sin(.86*t+.022*z)+.17*sin(1.36*t-.075*z);
 return turn*bend*(1.-.46*smoothstep(49.,133.,z));
}
vec3 scene(vec2 p){
 float tilt=.215*sin(.86*t+.52)+.087*sin(1.36*t-1.65);
 p-=vec2(0.,.25);
 p=mat2(cos(tilt),-sin(tilt),sin(tilt),cos(tilt))*p;
 float y=p.y-.305-.032*sin(t*.61);
 float x=p.x;
 vec2 q=vec2(x-.63*tilt,y);
 vec3 sun=vec3(1.,.79,.49);
 vec3 col=mix(vec3(.97,.55,.36),vec3(.07,.29,.51),smoothstep(-.05,.39,y));
 col+=sun*.5*smoothstep(.48,.72,cloud(vec2(q.x*2.+t*.062,y*12.)));
 float r=length(q-vec2(-.24,.22));
 col=mix(col,vec3(1.,.9,.61),1.-smoothstep(.107,.11,r));
 col+=sun*.4*exp(-5.*r);
 // Layered islands and wind-swept water beneath the elevated circuit.
 for(int i=0;i<3;i++){
  float j=float(i);
  float u=q.x*(3.+j)+t*(.08+.066*j)+j*16.;
  float ridge=cloud(vec2(u,8.))*.34-.098-j*.05;
  col=mix(col,mix(vec3(.46,.35,.5),vec3(.045,.27,.29),.46*j),1.-smoothstep(ridge,ridge+.003,y));
 }
 if(y<-.034){
  float sea=-y-.034;
  float spark=noise(vec2(q.x*12.,t*2.+94.)/(.16+sea));
  col=mix(vec3(.57,.76,.69),vec3(.02,.31,.41),smoothstep(.0,.38,sea));
  col+=sun*(.13+spark*.7)*exp(-abs(q.x+.24)*8.)+.15*smoothstep(.68,.82,spark);
 }
 float z=2.32/max(-y,.001);
 float d=z+42.*t;
 float center=curve(min(z,145.));
 float road=abs((x-center)*z);
 float fade=1.-smoothstep(80.,145.,z);
 float width=4.35;
 if(road<width+.42 && fade>0.){
  float lane=abs(road-1.54);
  float edge=abs(road-width);
  vec3 track=mix(vec3(.08,.145,.214),vec3(.24,.28,.35),road/width);
  track+=.055*noise(vec2(road*11.,d*.24));
  track*=1.-.39*line(fract(d/6.)-.5,.016);
  track+=vec3(.94,.94,.71)*line(lane,.042)*smoothstep(.4,.47,fract(d/12.));
  if(road>width)track=mix(vec3(.95,.37,.13),vec3(.97,.91,.76),step(.5,fract(d/5.)));
  float boost=step(.76,fract(d/43.))*line(fract((d+road*.84)/2.5)-.5,.186);
  track+=vec3(.06,.68,1.)*B*(.33+1.55*boost)*exp(-.16*road*road);
  track+=sun*(.24+kick*1.5)*exp(-2.*edge);
  col=mix(col,track,fade);
 }
 // A pair of suspended sound waves. Each peak carries the recent vocal envelope.
 float span=abs(x-curve(48.)*.46);
 float depth=clamp(span/1.18,0.,1.);
 float a=history(depth*.86);
 float lift=(.12+.88*depth)*(.66*V+.54*a);
 float wave=abs(y+.21*depth-lift*(.5+.45*sin(26.*depth-6.*t)+.19*sin(53.*depth-8.*t)));
 float amt=smoothstep(.01,.4,V)*smoothstep(.0,.18,depth);
 col+=vec3(1.,.09,.42)*amt*(exp(-wave*21.)+line(wave,.012)*1.3);
 col+=vec3(1.,.83,.59)*amt*line(wave,.003);
 // Drum-lit arches and spectral fins.
 for(int i=0;i<4;i++){
  float depthZ=36.*float(i+1)-mod(42.*t,36.);
  if(depthZ<2.)continue;
  vec2 v=vec2(x-curve(depthZ),y)*depthZ+vec2(0.,2.32);
  float arch=abs(length(v*vec2(1.,.77))-5.1);
  float fin=abs(abs(v.x)-5.6-.24*v.y);
  float alpha=(1.-smoothstep(77.,144.,depthZ))*smoothstep(0.,.18,v.y);
  if(arch<.245)col=mix(col,vec3(.154,.23,.285)+sun*(.3+1.38*kick)*line(arch,.105),alpha);
  col+=vec3(.95,.52,.19)*alpha*exp(-arch*2.)*(kick+.24*D);
  col+=vec3(.52,.92,.89)*alpha*O*line(fin,.12)*step(v.y,3.+bands[i%3]*12.);
 }
 return col;
}`;
