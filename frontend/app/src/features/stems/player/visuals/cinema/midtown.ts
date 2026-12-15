// A fixed view west from the Queens waterfront. In the driving scenes the
// same silhouette is set farther back and follows the heading of the camera.
export const midtown = `
float panes(vec2 p, float seed, float density){
 vec2 room=floor(p);
 float light=hash(room+seed);
 vec2 edge=abs(fract(p)-.5);
 float glass=(1.-smoothstep(.26,.45,edge.x))*(1.-smoothstep(.16,.36,edge.y));
 return glass*step(density,light)*(.58+.42*hash(vec2(room.y,seed)));
}
vec3 tower(vec3 city,vec2 p,float cx,float halfWidth,float height,int kind,bool waterfront){
 float u=(p.x-cx)/halfWidth, a=abs(u), v=p.y/height;
 // Keep the steel silhouette in the dark. Light the air around each
 // crown on syllables, even when the spire itself is only a pixel wide.
 // Preserve contrast at the loud end of sustained vocals.
 float voice=vocalLight*(.46+.54*sq(vocalLight));
 if(waterfront && kind<=3 && a<3.5 && v>.38 && v<1.45){
  vec3 tint=kind==3?vec3(.32,.65,1.):kind==2?vec3(1.,.57,.68):vec3(1.,.45,.24);
  float mist=exp(-sq(u*.68)-sq((v-.78)*5.5));
  city+=tint*voice*(.21*mist+.36*exp(-sq(u*1.7)-sq((v-.91)*10.)));
 }
 if(a>1.2 || v<0. || v>1.03)return city;
 float roof=1.;
 vec3 trim=vec3(0.);
 vec3 face=vec3(.058,.078,.139);
 vec3 windows=vec3(.97,.78,.53);
 float columns=11., floors=62.;
 if(kind==1){
  // Empire State: setbacks, floodlit crown and mast.
  roof=a>.84?.43:a>.69?.60:a>.51?.69:a>.35?.745:a>.21?.785:a>.058?.866:1.;
  trim=vec3(1.,.73,.49)*smoothstep(.55,.76,v)*(.36+.62*sq(cos(20.*u)));
  if(v>.775)trim=mix(vec3(1.,.75,.56),vec3(1.,.29,.15),step(.97,v));
 }else if(kind==2){
  // Chrysler: scalloped stainless steel arches with triangular lights.
  roof=a>.88?.49:a>.71?.64:a>.56?.71:a>.05?.94-.37*a:1.;
  float arcs=(v+.19*a*a)*32.;
  float teeth=abs(fract(u*4.)-.5);
  trim=vec3(1.,.896,.68)*smoothstep(.61,.69,v)*(.31+.86*step(teeth,fract(arcs)*.51));
  if(v>.886)trim=vec3(.95,.87,.68);
  if(waterfront){
   trim*=mix(vec3(1.,.46,.72),vec3(1.,.96,.91),voice);
   trim*=.48+.75*smoothstep(.1,.76,voice+.17*cos(arcs*PI));
  }
 }else if(kind==3){
  // One Vanderbilt has asymmetric glass steps and a needle.
  roof=abs(u-.34)<.052?1.:.865+.06*u-.22*step(.54,a)-.11*step(.81,a);
  windows=vec3(.53,.82,.96);
  trim=windows*(.71*smoothstep(.68,.86,v)+.4*line((a-.48)*halfWidth,.00042));
 }else if(kind==4){
  // East face of the Secretariat, edged in pale stone.
  face=vec3(.052,.175,.209);
  windows=vec3(.61,.88,.86);columns=24.;floors=39.;
  trim=vec3(.59,.71,.73)*(.52*step(.91,a)+.67*step(.979,v));
 }else if(kind==5){
  face=vec3(.025,.03,.071);floors=76.;
  trim=vec3(.74,.48,.26)*.41*step(.987,v);
 }else{
  columns=6.; floors=82.;windows=vec3(1.,.79,.58);
  trim=vec3(.48,.48,.51)*step(.90,fract(v*7.))*.42;
 }
 if(a>1. || v>roof)return city;
 float pane=panes(vec2((u+1.)*columns*.5,v*floors),float(kind)*31.,kind==4?.67:.42);
 vec3 facade=face*(.75+.25*step(-.61,u));
 if(waterfront){
  // The Chrysler crown is lit separately from the office floors below it.
  if(kind==2)pane*=1.-smoothstep(.59,.65,v);
  float flood=1.32*voice;
  return facade+trim*flood+windows*pane*(.075+1.36*voice);
 }
 return facade+trim*(.18+1.15*vocalLight)+windows*pane*(.16+1.13*vocalLight);
}
vec3 midtownView(vec2 p,vec3 sky,bool waterfront){
 float y=p.y;
 vec3 city=sky;
 // Continuous lower blocks, with no bright sky visible between foundations.
 for(int i=0;i<3;i++){
  float j=float(i), size=34.-8.*j;
  vec2 q=vec2(p.x*size+4.29*j, y);
  float id=floor(q.x),u=fract(q.x);
  float seed=hash(vec2(id+1.,j+17.));
  float roof=.058+.227*seed*seed-.029*j;
  roof+=.022*step(.24,u)*step(u,.77)*step(.48,seed);
  roof=max(.034,roof);
  if(y<roof){
   vec3 block=mix(vec3(.092,.112,.205),vec3(.025,.032,.066),.44*j);
   block*=.77+.31*step(.26,u)+.16*seed;
   float lit=panes(vec2(u*(6.+floor(seed*9.)),y*(154.+54.*seed)),id*8.+j,.41+.12*seed);
   vec3 tint=mix(vec3(.5,.76,1.),vec3(.99,.68,.36),hash(vec2(id,9.*j)));
   float light=.15+.17*seed+vocalLight*(.94+.54*seed);
   if(waterfront){
    // Different banks of windows break through at different vocal levels.
    float rooms=smoothstep(.18*seed,.87+.22*seed,vocalLight);
    light=.13+.15*seed+rooms*(.88+.52*seed);
   }
   block+=tint*lit*light;
   block+=vec3(.36,.41,.69)*O*exp(-340.*abs(roof-y))*(.32+.53*seed);
   city=mix(city,block,.68+.155*j);
  }
  if(i==0){
   city=tower(city,p,-.39,.043,.46,1,waterfront);
   city=tower(city,p,-.032,.033,.414,2,waterfront);
   city=tower(city,p,.060,.047,.552,3,waterfront);
   city=tower(city,p,.517,.018,.445,6,waterfront);
  }
  if(i==1){
   city=tower(city,p,.31,.048,.444,5,waterfront);
   city=tower(city,p,-.181,.073,.309,4,waterfront);
  }
 }
 // Shoreline of the FDR Drive, piers and the low UN Assembly building.
 float hall=.049+.022*exp(-sq((p.x+.064)*24.));
 if(p.x>-.175 && p.x<.017 && y<hall)city=vec3(.26,.25,.26)+vec3(.31,.25,.18)*(.23+1.2*vocalLight)*step(.63,fract(p.x*206.));
 float deck=y-.023-.003*sin(p.x*6.);
 if(deck<.003)city*=.44;
 city+=vec3(.99,.68,.39)*exp(-abs(deck-.006)*367.)*(.19+pow(.5+.5*cos(p.x*234.),6.)*(.73+(waterfront?0.:D)));
 city+=vec3(.96,.54,.3)*exp(-abs(deck)*680.)*pow(.5+.5*sin(p.x*81.+t*1.7),8.);
 return city;
}
`;
