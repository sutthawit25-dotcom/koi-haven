import * as THREE from 'three'
import { lerp } from './math'

/**
 * Procedural koi, 1 unit long: nose at x=+0.5, tail tips at x=-0.5, back is +y.
 * Attributes: uv (u along the spine, v around the body, 0.5 = back)
 *             aFin (part, radial 0..1, angular 0..1, side)
 * Parts: 0 body, 1 pectoral, 2 dorsal, 3 tail, 4 pelvic, 5 anal, 6 eye, 7 barbel
 */
type Key = [number, number][]
const H: Key = [[0, 0.004], [0.012, 0.017], [0.035, 0.03], [0.08, 0.05], [0.15, 0.072], [0.24, 0.093], [0.34, 0.104], [0.45, 0.103], [0.6, 0.087], [0.75, 0.062], [0.88, 0.042], [1, 0.036]]
const W: Key = [[0, 0.005], [0.012, 0.022], [0.035, 0.036], [0.08, 0.053], [0.15, 0.069], [0.24, 0.082], [0.34, 0.087], [0.45, 0.083], [0.6, 0.066], [0.75, 0.042], [0.88, 0.022], [1, 0.012]]
const Y: Key = [[0, -0.02], [0.08, -0.012], [0.2, 0], [0.5, 0.002], [1, 0.006]]
const BODY_LEN = 0.8

/** Catmull-Rom through the profile keys keeps the silhouette free of facets. */
function sample(k: Key, s: number) {
  let i = 0
  while (i < k.length - 2 && s > k[i + 1][0]) i++
  const p = (j: number) => k[Math.max(0, Math.min(k.length - 1, j))]
  const [x1, y1] = p(i), [x2, y2] = p(i + 1), [x0, y0] = p(i - 1), [x3, y3] = p(i + 2)
  const t = (s - x1) / (x2 - x1), m1 = ((y2 - y0) / (x2 - x0 || 1)) * (x2 - x1), m2 = ((y3 - y1) / (x3 - x1 || 1)) * (x2 - x1)
  const t2 = t * t, t3 = t2 * t
  return (2 * t3 - 3 * t2 + 1) * y1 + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * y2 + (t3 - t2) * m2
}
const topAt = (s: number) => sample(Y, s) + sample(H, s)

export function koiGeometry(detail = 1) {
  const pos: number[] = [], uv: number[] = [], fin: number[] = [], idx: number[] = []
  const vert = (x: number, y: number, z: number, u: number, v: number, f: number[]) => { pos.push(x, y, z); uv.push(u, v); fin.push(...f); return pos.length / 3 - 1 }
  const grid = (n: number, m: number, f: (i: number, j: number) => number) => {
    const b: number[][] = []
    for (let i = 0; i <= n; i++) { b.push([]); for (let j = 0; j <= m; j++) b[i].push(f(i, j)) }
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) idx.push(b[i][j], b[i + 1][j], b[i + 1][j + 1], b[i][j], b[i + 1][j + 1], b[i][j + 1])
  }

  // Body
  const rings = Math.round(52 * detail), seg = Math.round(28 * detail)
  grid(rings, seg, (i, j) => {
    const s = Math.pow(i / rings, 1.35), a = (j / seg) * Math.PI * 2
    const h = sample(H, s), w = sample(W, s), c = -Math.cos(a), z = Math.sin(a)
    const e = 0.9
    let y = Math.sign(c) * Math.pow(Math.abs(c), e) * h
    if (c < 0) y *= 0.9
    // slight flattening on top of the head, cheeks low
    const zz = Math.sign(z) * Math.pow(Math.abs(z), e) * w * (1 + 0.06 * (s < 0.25 && c < 0 ? 1 : 0))
    return vert(0.5 - s * BODY_LEN, sample(Y, s) + y, zz, s, j / seg, [0, 0, 0, 0])
  })

  // Dorsal: long base, tall leading edge
  grid(18, 5, (i, j) => {
    const t = i / 18, r = j / 5, s = lerp(0.36, 0.72, t)
    const hgt = (0.078 * Math.pow(1 - t, 0.75) + 0.02) * Math.min(1, t * 9 + 0.12)
    return vert(0.5 - s * BODY_LEN - r * (0.035 + 0.035 * t), topAt(s) - 0.006 + r * hgt, 0, t, r, [2, r, t, 0])
  })
  // Tail: forked fan
  grid(22, 9, (i, j) => {
    const t = i / 22, r = j / 9, a = (t - 0.5) * 2
    const len = 0.118 + 0.085 * Math.pow(Math.abs(a), 1.5)
    const ang = a * 0.80
    const y0 = 0.006 + a * 0.032
    return vert(-0.285 - Math.cos(ang) * len * r, y0 + Math.sin(ang) * len * r * 1.02, 0, t, r, [3, r, t, 0])
  })
  // Anal fin
  grid(8, 4, (i, j) => {
    const t = i / 8, r = j / 4, s = lerp(0.76, 0.87, t)
    const y0 = sample(Y, s) - sample(H, s) * 0.88
    return vert(0.5 - s * BODY_LEN - r * (0.05 + 0.02 * t), y0 - r * lerp(0.062, 0.03, t), 0, t, r, [5, r, t, 0])
  })
  for (const side of [-1, 1]) {
    // Pectorals: rounded paddles, held out from the body
    grid(14, 7, (i, j) => {
      const t = i / 14, r = j / 7, a = lerp(-0.05, 1.25, t)
      const len = 0.142 * Math.pow(Math.sin(Math.PI * (0.16 + 0.74 * t)), 0.55)
      return vert(0.302 - 0.022 * t - Math.sin(a) * len * r, -0.040 - 0.016 * r, side * (0.066 + Math.cos(a) * len * r), t, r, [1, r, t, side])
    })
    // Pelvics
    grid(8, 4, (i, j) => {
      const t = i / 8, r = j / 4, a = lerp(0.35, 1.35, t)
      const len = 0.078 * Math.pow(Math.sin(Math.PI * (0.2 + 0.65 * t)), 0.5)
      return vert(0.085 - 0.014 * t - Math.sin(a) * len * r, -0.074 - 0.022 * r, side * (0.036 + Math.cos(a) * len * r), t, r, [4, r, t, side])
    })
    // Eyes
    const ex = 0.5 - 0.098 * BODY_LEN, ey = 0.006, ez = 0.0505, er = 0.0115
    grid(8, 10, (i, j) => {
      const p = (i / 8) * Math.PI * 0.62, q = (j / 10) * Math.PI * 2
      const o = Math.cos(p), l = Math.sin(p)
      return vert(ex + Math.cos(q) * l * er, ey + Math.sin(q) * l * er, side * (ez + o * er * 0.62), i / 8, 0, [6, 0, 0, side])
    })
    // Two pairs of barbels
    for (const [bx, len] of [[0.482, 0.03], [0.47, 0.02]] as const) {
      grid(5, 4, (i, j) => {
        const r = i / 5, q = (j / 4) * Math.PI * 2, rad = 0.0026 * (1 - r * 0.75)
        return vert(bx - r * len * 0.35 + Math.cos(q) * rad, -0.03 - r * len * 0.75, side * (0.019 + r * len * 0.6) + Math.sin(q) * rad, 0.03, 0.2, [7, r, 0, side])
      })
    }
  }

  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setAttribute('aFin', new THREE.Float32BufferAttribute(fin, 4))
  g.setIndex(idx)
  g.computeVertexNormals()
  // weld normals along the belly seam and round the nose
  const n = g.getAttribute('normal') as THREE.BufferAttribute
  for (let i = 0; i <= rings; i++) {
    const a = i * (seg + 1), b = a + seg
    const v = new THREE.Vector3(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize()
    n.setXYZ(a, v.x, v.y, v.z); n.setXYZ(b, v.x, v.y, v.z)
  }
  for (let j = 0; j <= seg; j++) n.setXYZ(j, 1, 0, 0)
  // body normals must point outward
  const probe = Math.floor(rings / 2) * (seg + 1) + Math.floor(seg / 2)
  if (n.getY(probe) < 0) {
    for (let i = 0; i < (rings + 1) * (seg + 1); i++) n.setXYZ(i, i <= seg ? 1 : -n.getX(i), -n.getY(i), -n.getZ(i))
    for (let i = 0; i < rings * seg * 6; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t }
    g.setIndex(idx)
  }
  return g
}

/** Vertex-shader swimming: travelling wave + turning bend + fin strokes. Expects iSwim/iBody instanced attributes. */
export const KOI_DEFORM_HEAD = /* glsl */ `
attribute vec4 aFin; attribute vec4 iSwim; attribute vec4 iBody;
void koiDeform(inout vec3 p, inout vec3 n){
  float part=aFin.x, r=aFin.y, ph=iSwim.x, amp=iSwim.y, bend=iSwim.z, mouth=iSwim.w, flap=iBody.y;
  if(part<0.5){ float m=smoothstep(0.075,0.0,0.5-p.x); if(p.y<-0.018) p.y-=mouth*0.020*m; else p.y+=mouth*0.006*m; p.x+=mouth*0.016*m; }
  if(part>0.5&&part<1.5){ float s=aFin.w; vec3 h=vec3(0.30,-0.040,s*0.066); vec3 q=p-h;
    float sweep=0.18+0.75*flap+0.10*sin(ph*0.5+s*0.8); float cs=cos(sweep),sn=sin(sweep);
    q=vec3(q.x*cs-abs(q.z)*sn,q.y,s*(abs(q.z)*cs+q.x*sn));
    float a=-0.32+0.30*sin(ph*0.55+s*1.1-r*0.9)*(1.0-0.6*flap); q.y+=abs(q.z)*a*(0.6+0.7*r);
    p=h+q; n=normalize(vec3(0.05,1.0,-s*a)); }
  if(part>3.5&&part<4.5){ float s=aFin.w; float a=-0.4+0.16*sin(ph*0.5-1.0+s); p.y+=(abs(p.z)-0.036)*a; n=normalize(vec3(0.0,1.0,-s*a)); }
  if(part>1.5&&part<2.5){ p.z+=sin(ph-aFin.z*2.5-r)*0.010*r*r; }
  if(part>2.5&&part<3.5){ p.z+=sin(aFin.z*6.2831+ph)*0.006*r; }
  float s=0.5-p.x; float lag=(part>2.5&&part<3.5)?r*0.9:0.0;
  float env=0.10+0.05*exp(-s*9.0)+0.95*s*s; float k=5.6;
  float w=sin(k*s-ph-lag), wd=k*cos(k*s-ph-lag);
  float off=amp*env*w, m=amp*(env*wd+1.9*s*w);
  float b=s-0.34; off+=bend*b*b; m+=2.0*bend*b;
  float il=1.0/sqrt(1.0+m*m); vec3 ex=vec3(il,0.0,-m*il), ez=vec3(m*il,0.0,il);
  float pz=p.z; p=vec3(p.x+ez.x*pz,p.y,off+ez.z*pz); n=normalize(ex*n.x+vec3(0.0,n.y,0.0)+ez*n.z);
}
`
