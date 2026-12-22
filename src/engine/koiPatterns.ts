import * as THREE from 'three'
import { NOISE_GLSL } from '../utils/glsl'
import { drawQuad, FS_VERT } from './bakeTextures'

export type VarietyId = 'kohaku' | 'sanke' | 'showa' | 'tancho' | 'ogon' | 'bekko' | 'asagi' | 'shusui'
export interface Variety { id: VarietyId; name: string; jp: string; desc: string; fin: [number, number, number]; metal: number }

export const VARIETIES: Variety[] = [
  { id: 'kohaku', name: 'Kohaku', jp: '紅白', desc: 'พื้นขาวนวล ลายแดงคมชัดบนหลัง', fin: [0.86, 0.82, 0.78], metal: 0 },
  { id: 'sanke', name: 'Sanke', jp: '三色', desc: 'พื้นขาว ลายแดง แต้มดำขนาดเล็กบนหลัง', fin: [0.84, 0.80, 0.76], metal: 0 },
  { id: 'showa', name: 'Showa', jp: '昭和', desc: 'พื้นดำ ลายแดงและขาวขนาดใหญ่พาดถึงหัว', fin: [0.30, 0.27, 0.26], metal: 0 },
  { id: 'tancho', name: 'Tancho', jp: '丹頂', desc: 'ลำตัวขาวล้วน วงกลมแดงกลางหัว', fin: [0.88, 0.85, 0.82], metal: 0 },
  { id: 'ogon', name: 'Ogon', jp: '黄金', desc: 'สีโลหะเรียบทั้งตัว ทองหรือแพลทินัม', fin: [0.80, 0.58, 0.22], metal: 0.55 },
  { id: 'bekko', name: 'Bekko', jp: '別甲', desc: 'พื้นสีอ่อน แต้มดำกระจายบนหลัง', fin: [0.86, 0.80, 0.66], metal: 0 },
  { id: 'asagi', name: 'Asagi', jp: '浅黄', desc: 'หลังฟ้าเทาลายตาข่าย แก้มและท้องแดงส้ม', fin: [0.62, 0.33, 0.20], metal: 0 },
  { id: 'shusui', name: 'Shusui', jp: '秋翠', desc: 'ผิวเรียบโทนฟ้า เกล็ดใหญ่เรียงแนวสันหลัง ข้างลำตัวแดง', fin: [0.64, 0.36, 0.26], metal: 0 },
]

/** Paints one unique skin per fish into a texture array (rgb = sqrt colour, a = metallic sheen). */
export function bakeKoiSkins(gl: THREE.WebGLRenderer, fish: { variety: number; seed: number; tone: number }[], w: number) {
  const h = w / 2
  const rt = new THREE.WebGLArrayRenderTarget(w, h, fish.length, { depthBuffer: false })
  const t = rt.texture
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.magFilter = THREE.LinearFilter
  t.generateMipmaps = true
  t.anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy())
  t.wrapS = THREE.ClampToEdgeWrapping
  t.wrapT = THREE.RepeatWrapping
  const m = new THREE.ShaderMaterial({
    vertexShader: FS_VERT, depthTest: false, blending: THREE.NoBlending,
    uniforms: { V: { value: 0 }, S: { value: 0 }, T: { value: 0 } },
    fragmentShader: /* glsl */ `
    varying vec2 vUv; uniform int V; uniform float S; uniform float T; ${NOISE_GLSL}
    float edge(float x,float w){ return smoothstep(-w,w,x); }
    void main(){
      float s=vUv.x, a=abs(vUv.y-0.5)*2.0, sg=vUv.y-0.5;           // s: nose->tail, a: back->belly
      vec2 p=vec2(s*0.80,sg*0.58);                                  // surface metric
      vec2 q=p+S*7.31; vec2 wob=(vec2(fbm(q*16.0),fbm(q*16.0+9.0))-0.5);
      // overlapping scales, hexagonal rows
      vec2 g=vec2(p.x*50.0,p.y*42.0); float sc=0.0, r0=floor(g.x);
      for(int k=1;k>=0;k--){ float r=r0-float(k), o=mod(r,2.0)*0.5; vec2 d=vec2(g.x-r,fract(g.y+o)-0.5); float l=length(d*vec2(1.0,1.55))/1.36; if(l<1.0){ sc=l; break; } sc=l; }
      float scale=smoothstep(0.70,1.0,sc); float dome=1.0-smoothstep(0.15,0.95,sc);
      float body=smoothstep(0.19,0.235,s+0.02*cos(sg*9.0))*smoothstep(0.99,0.90,s);
      vec3 white=vec3(0.90,0.865,0.81), red=mix(vec3(0.80,0.085,0.018),vec3(0.86,0.19,0.03),T), black=vec3(0.018,0.018,0.022);
      vec3 col=white; float metal=0.0;
      float back=1.0-smoothstep(0.38,0.86,a);
      float n1=fbm(q*vec2(6.5,8.5)+wob*0.6), n2=fbm(q*vec2(6.0,7.5)+31.0+wob*0.5), n3=fbm(q*vec2(13.0,15.0)+57.0+wob*0.4);
      float steps=0.5+0.5*sin(s*(15.0+5.0*h21(vec2(S,1.0)))+S*20.0+sg*2.0);
      float hi=edge(n1*0.62+steps*0.36+back*0.36-0.75+0.05*T,0.012)*smoothstep(0.035,0.06,s+wob.x*0.05)*smoothstep(0.975,0.95,s+wob.y*0.06);
      if(V==0) col=mix(white,red,hi);
      else if(V==1){ col=mix(white,red,hi); float k=edge(n3*0.9+back*0.18-0.70,0.012)*smoothstep(0.24,0.28,s); col=mix(col,black,k*(1.0-smoothstep(0.55,0.75,a))); }
      else if(V==2){ col=black; float hi2=edge(n1*0.75+back*0.22-0.53,0.012); float wh=edge(fbm(q*vec2(7.0,9.0)+77.0+wob*0.5)*0.9+a*0.10-0.52,0.012);
        col=mix(col,white,wh); col=mix(col,red,hi2*(1.0-smoothstep(0.8,0.95,a))); }
      else if(V==3){ float d=length(vec2((s-0.125)*0.80,sg*0.40)); col=mix(white,red,1.0-smoothstep(0.036,0.0395,d+wob.x*0.008)); }
      else if(V==4){ vec3 au=mix(vec3(0.86,0.52,0.10),vec3(0.74,0.72,0.68),step(0.55,T)); col=au*(0.80+0.25*back); metal=0.62; }
      else if(V==5){ vec3 b=T<0.45?white:(T<0.75?vec3(0.84,0.56,0.12):vec3(0.74,0.13,0.035)); float k=edge(n3*0.95+back*0.16-0.665,0.012)*smoothstep(0.23,0.27,s); col=mix(b,black,k*(1.0-smoothstep(0.55,0.75,a))); }
      else if(V==6){ vec3 bl=mix(vec3(0.13,0.21,0.29),vec3(0.24,0.34,0.42),n1); vec3 net=mix(bl*0.55,vec3(0.50,0.60,0.66),scale); col=mix(vec3(0.56,0.62,0.64),net,body);
        float side=edge(a*1.25+n1*0.5-1.08,0.05); col=mix(col,vec3(0.78,0.20,0.05),side); col=mix(col,white,smoothstep(0.90,0.99,a)*0.7); }
      else { vec3 bl=mix(vec3(0.42,0.55,0.64),vec3(0.62,0.71,0.76),n1+0.1); col=bl;
        float side=edge(1.0-abs(a-0.52)*3.4+n1*0.9-0.75,0.03)*smoothstep(0.08,0.2,s); col=mix(col,vec3(0.80,0.18,0.05),side); col=mix(col,white,smoothstep(0.72,0.86,a));
        vec2 d=vec2(fract(s*24.0)-0.5,sg*7.5); float big=(1.0-smoothstep(0.36,0.44,length(d*vec2(0.9,1.0))))*body; col=mix(col,vec3(0.035,0.055,0.09)+0.13*smoothstep(0.1,0.4,length(d)),big); }
      if(V!=7&&V!=6){ float lum=dot(col,vec3(0.33)); col*=1.0-scale*body*mix(0.13,0.30,metal*1.2)*(1.0-0.3*a); col+=dome*body*(0.02+0.05*metal); col+=black*0.0+vec3(0.05)*dome*body*step(lum,0.1); }
      // head: gill cover, nostrils, mouth, soft blush
      float gill=abs(s-(0.205-0.055*pow(a,2.0)))*smoothstep(0.16,0.30,a)*1.0+(1.0-smoothstep(0.16,0.30,a))*0.1; col*=1.0-0.42*(1.0-smoothstep(0.0,0.007,gill))*(1.0-smoothstep(0.85,1.0,a));
      col*=1.0-0.55*(1.0-smoothstep(0.004,0.008,length(vec2((s-0.045)*0.8,abs(sg)*0.17-0.017))));
      col=mix(col,vec3(0.72,0.42,0.36),0.35*(1.0-smoothstep(0.0,0.022,s)));
      float line=1.0-smoothstep(0.0,0.012,abs(a-0.52)); col*=1.0-0.10*line*body;                                // lateral line
      col*=0.94+0.10*fbm(q*40.0); col=mix(col,col*vec3(1.05,0.98,0.92),smoothstep(0.6,1.0,a));
      gl_FragColor=vec4(sqrt(clamp(col,0.0,1.0)),metal);
    }`,
  })
  fish.forEach((f, i) => {
    m.uniforms.V.value = f.variety; m.uniforms.S.value = f.seed; m.uniforms.T.value = f.tone
    // mipmaps only need to be built once, after the last layer
    t.generateMipmaps = i === fish.length - 1
    drawQuad(gl, m, rt, i)
  })
  gl.setRenderTarget(null)
  m.dispose()
  return rt
}
