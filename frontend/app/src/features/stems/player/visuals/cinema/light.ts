// Normalised viewport coordinates. Positive y points toward the sky.
// The four values are post-fader drums, bass, vocals and other, in that order.
export const light = `#version 300 es
precision highp float;
uniform vec2 res;
uniform float t;
uniform vec4 music;
uniform vec4 hits;
uniform vec3 bands;
uniform float phrase[32];
out vec4 pixel;
#define D music.x
#define B music.y
#define V music.z
#define O music.w
#define kick hits.x
#define PI 3.14159265
float sat(float x){return clamp(x,0.,1.);}
float sq(float x){return x*x;}
float hash(vec2 p){
 vec3 a=fract(p.xyx*vec3(.1031,.1030,.0973));
 a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);
}
float noise(vec2 p){
 vec2 i=floor(p),u=fract(p);u=u*u*(3.-2.*u);
 return mix(mix(hash(i),hash(i+vec2(1,0)),u.x),mix(hash(i+vec2(0,1)),hash(i+1.),u.x),u.y);
}
float cloud(vec2 p){
 float f=0.;
 for(int i=0;i<5;i++){f+=noise(p)*(.5/exp2(float(i)));p=mat2(1.64,1.22,-1.22,1.64)*p+13.;}
 return f;
}
float line(float d,float width){return 1.-smoothstep(width,width+1.3/res.y,abs(d));}
vec3 hue(float phase){return .52+.48*cos(phase+vec3(0.,4.19,2.09));}
float stars(vec2 p){
 p*=155.; float id=hash(floor(p));
 return step(.965,id)*pow(max(0.,1.-length(fract(p)-.5)*2.),5.)*(.5+.5*sin(id*500.+t));
}
float history(float x){
 float p=clamp(x,0.,.999)*31.;int i=int(p);return mix(phrase[i],phrase[i+1],fract(p));
}
vec3 scene(vec2 p);
void main(){
 vec2 uv=gl_FragCoord.xy/res;
 vec2 p=vec2((uv.x-.5)*res.x/res.y,uv.y);
 vec3 col=scene(p);
 col*=1.-.25*pow(length(uv-.5)*1.4,3.);
 col+=(hash(gl_FragCoord.xy)-.5)/240.;
 pixel=vec4(col,1);
}`;
