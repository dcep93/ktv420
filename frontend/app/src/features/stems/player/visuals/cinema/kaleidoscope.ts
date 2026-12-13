// Two mirrors form a 15-degree sector. Inside it, a turning tray of
// glass lenses crosses a triangular lattice of smaller mirrored cells.
export const kaleidoscope = `
mat2 turn(float a){ return mat2(cos(a),sin(a),-sin(a),cos(a)); }
vec3 scene(vec2 p){
 p.y-=.5;
 float r=length(p);
 float sector=PI/12.;
 float a=abs(mod(atan(p.y,p.x)+.044*t+.09*sin(.14*t)+sector,2.*sector)-sector);
 vec2 q=r*vec2(cos(a),sin(a));
 float speed=t*.123;
 vec2 uv=turn(speed*.54)*q*(3.16+.34*sin(t*.113));
 uv+=vec2(.52*cos(speed),.45*sin(speed*.81));
 vec2 stepY=vec2(.5,.866025);
 float row=floor(uv.y/stepY.y+.5);
 vec2 cell=uv-row*stepY;
 cell.x-=floor(cell.x+.5);
 vec2 alt=vec2(.5,.866025)-abs(cell);
 cell=dot(alt,alt)<dot(cell,cell)?alt:abs(cell);
 float phi=abs(mod(atan(cell.y,cell.x)+PI/6.,PI/3.)-PI/6.);
 float d=length(cell);
 vec2 gem=d*vec2(cos(phi),sin(phi));
 float lace=cos(21.*r-2.1*speed+1.5*cos(12.*a));
 vec3 col=mix(vec3(.027,.045,.133),vec3(.1,.24,.32),.5+.5*lace);
 // Fixed-brightness enamel and fine brass inlay continue through rests.
 float rim=length(gem-vec2(.315,.035))-.184;
 col+=vec3(.28,.49,.43)*(.36*exp(-abs(rim)*26.)+line(rim,.003));
 col+=vec3(.82,.64,.34)*(.64*line(d-.486,.003)+.43*line(lace-.88,.047));
 col+=vec3(.33,.32,.53)*exp(-9.*abs(d-.053));
 // Bass fills the broad blue lenses. Vocals open ribbons between them.
 float pool=length((gem-vec2(.27+.046*cos(speed),.05))*vec2(.74,1.37));
 col+=vec3(.03,.64,.83)*sqrt(B)*(.94*(1.-smoothstep(.09,.18,pool))+.5*line(pool-.151,.009));
 float petal=gem.y-.076-.061*cos(19.*gem.x+2.*speed);
 col+=vec3(1.,.25,.54)*V*(.79*exp(-28.*abs(petal))+line(abs(petal)-.024,.006));
 // Strings of amber pearls and violet facets are separate families.
 float pearl=length(vec2(fract(gem.x*12.+speed)-.5,(gem.y-.15)*12.));
 col+=vec3(1.,.74,.23)*(.91*D+.46*kick)*(1.-smoothstep(.12,.29,pearl));
 float crystal=abs(gem.x-.4)+abs(gem.y-.137)*.65;
 col+=vec3(.63,.39,.97)*O*(.33+bands.y)*(.67*(1.-smoothstep(.02,.12,crystal))+line(crystal-.084,.009));
 col+=vec3(.98,.78,.47)*(.61*line(r-.058-.018*cos(12.*a),.0014)+.36*exp(-25.*r));
 return col;
}`;
