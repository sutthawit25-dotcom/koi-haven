/** Shared GLSL snippets. `per` = tile period, so everything baked from these is seamless. */
export const NOISE_GLSL = /* glsl */ `
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
vec2 h22(vec2 p){ float n=h21(p); return vec2(n,h21(p+n+17.17)); }
float pnoise(vec2 p,float per){
  vec2 i=floor(p),f=fract(p); f=f*f*(3.0-2.0*f);
  vec2 a=mod(i,per),b=mod(i+1.0,per);
  return mix(mix(h21(a),h21(vec2(b.x,a.y)),f.x),mix(h21(vec2(a.x,b.y)),h21(b),f.x),f.y);
}
float pfbm(vec2 p,float per){
  float s=0.0,a=0.5; for(int i=0;i<6;i++){ s+=a*pnoise(p,per); p=p*2.0+per*0.0; per*=2.0; a*=0.5; } return s/0.984;
}
/* x=F1 y=F2 z=cell id */
vec3 pvoro(vec2 p,float per){
  vec2 i=floor(p),f=fract(p); float a=9.0,b=9.0,id=0.0;
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
    vec2 g=vec2(x,y),c=mod(i+g,per),o=h22(c)*0.8+0.1; float d=length(g+o-f);
    if(d<a){b=a;a=d;id=h21(c+3.7);} else if(d<b)b=d;
  } return vec3(a,b,id);
}
float vnoise(vec2 p){ return pnoise(p,4096.0); }
float fbm(vec2 p){ float s=0.0,a=0.5; mat2 m=mat2(1.6,1.2,-1.2,1.6); for(int i=0;i<5;i++){ s+=a*vnoise(p+50.0); p=m*p; a*=0.5; } return s/0.97; }
`
/** Combined surface slope: simulated ripples + wind waves. Needs uSim, uWave, uTime, uWaveAmp. */
export const WAVE_GLSL = (simSize: number) => /* glsl */ `
uniform sampler2D uSim; uniform sampler2D uWave; uniform float uTime; uniform float uWaveAmp; uniform float uSimTexel;
vec2 simUv(vec2 xz){ return xz/${simSize.toFixed(2)}+0.5; }
vec3 windWave(vec2 p){
  vec3 a=texture2D(uWave,p*0.115+uTime*vec2(0.011,0.007)).xyz;
  vec3 b=texture2D(uWave,mat2(0.8,0.6,-0.6,0.8)*p*0.27+uTime*vec2(-0.017,0.015)).xyz;
  b.xy=mat2(0.8,-0.6,0.6,0.8)*b.xy;
  return a*vec3(1.0,1.0,1.0)+b*vec3(0.8,0.8,0.45);
}
vec2 simGrad(vec2 p){
  vec2 u=simUv(p); float e=uSimTexel;
  float w=${simSize.toFixed(2)}*e*2.0;
  return vec2(texture2D(uSim,u+vec2(e,0.0)).r-texture2D(uSim,u-vec2(e,0.0)).r,
              texture2D(uSim,u+vec2(0.0,e)).r-texture2D(uSim,u-vec2(0.0,e)).r)/w;
}
`
