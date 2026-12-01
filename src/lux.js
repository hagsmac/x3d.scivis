// Lux: a progressive WebGL2 renderer for X3D documents (IndexedTriangleSet, Extrusion, PointSet, IsoSurfaceVolumeData, ClipPlane, Viewpoint).
// One frame is noisy; the frames are averaged, so shadows, bounced light, glass and lens blur converge while the view is still.
(function (root) {
'use strict';
const V = { sub: (a, b) => [a[0]-b[0], a[1]-b[1], a[2]-b[2]], add: (a, b) => [a[0]+b[0], a[1]+b[1], a[2]+b[2]], mul: (a, s) => [a[0]*s, a[1]*s, a[2]*s],
  dot: (a, b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2], cross: (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]],
  len: (a) => Math.hypot(a[0], a[1], a[2]), norm: (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0]/l, a[1]/l, a[2]/l]; }, mix: (a, b, t) => [a[0]+(b[0]-a[0])*t, a[1]+(b[1]-a[1])*t, a[2]+(b[2]-a[2])*t] };
const M = {
  mul(a, b) { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k*4+r]*b[c*4+k]; o[c*4+r] = s; } return o; },
  look(e, t, u) { const z = V.norm(V.sub(e, t)), x = V.norm(V.cross(u, z)), y = V.cross(z, x); return new Float32Array([x[0],y[0],z[0],0, x[1],y[1],z[1],0, x[2],y[2],z[2],0, -V.dot(x,e),-V.dot(y,e),-V.dot(z,e),1]); },
  ortho(r, n, f) { return new Float32Array([1/r,0,0,0, 0,1/r,0,0, 0,0,-2/(f-n),0, 0,0,-(f+n)/(f-n),1]); },
  persp(fy, asp, n, f) { const t = 1/Math.tan(fy/2); return new Float32Array([t/asp,0,0,0, 0,t,0,0, 0,0,-(f+n)/(f-n),-1, 0,0,-2*f*n/(f-n),0]); },
  inv(m) { const [a,b,c,d,e,f,g,h,i,j,k,l,n,o,p,q] = m, A=a*f-b*e,B=a*g-c*e,C=a*h-d*e,D=b*g-c*f,E=b*h-d*f,F=c*h-d*g,G=i*o-j*n,H=i*p-k*n,I=i*q-l*n,J=j*p-k*o,K=j*q-l*o,L=k*q-l*p; let t=A*L-B*K+C*J+D*I-E*H+F*G; t=1/t;
    return new Float32Array([(f*L-g*K+h*J)*t,(c*K-b*L-d*J)*t,(o*F-p*E+q*D)*t,(k*E-j*F-l*D)*t,(g*I-e*L-h*H)*t,(a*L-c*I+d*H)*t,(p*C-n*F-q*B)*t,(i*F-k*C+l*B)*t,(e*K-f*I+h*G)*t,(b*I-a*K-d*G)*t,(n*E-o*C+q*A)*t,(j*C-i*E-l*A)*t,(f*H-e*J-g*G)*t,(a*J-b*H+c*G)*t,(o*B-n*D-p*A)*t,(i*D-j*B+k*A)*t]); }
};

/* ---------- geometry helpers ---------- */
// naive surface nets over a scalar grid: smooth, watertight where the grid is; normals from the field gradient
function surfaceNets(g, n, level, toWorld, colorAt) {
  const [nx, ny, nz] = n, id = new Int32Array(nx*ny*nz).fill(-1), pos = [], nor = [], col = [], idx = [], at = (x, y, z) => g[(z*ny+y)*nx+x];
  const samp = (x, y, z) => { x=Math.max(0,Math.min(nx-1.001,x)); y=Math.max(0,Math.min(ny-1.001,y)); z=Math.max(0,Math.min(nz-1.001,z)); const i=x|0,j=y|0,k=z|0,a=x-i,b=y-j,c=z-k;
    return (1-c)*((1-b)*((1-a)*at(i,j,k)+a*at(i+1,j,k))+b*((1-a)*at(i,j+1,k)+a*at(i+1,j+1,k)))+c*((1-b)*((1-a)*at(i,j,k+1)+a*at(i+1,j,k+1))+b*((1-a)*at(i,j+1,k+1)+a*at(i+1,j+1,k+1))); };
  const E = [[0,1],[0,2],[0,4],[1,3],[1,5],[2,3],[2,6],[3,7],[4,5],[4,6],[5,7],[6,7]], v = new Float64Array(8);
  for (let z = 0; z < nz-1; z++) for (let y = 0; y < ny-1; y++) for (let x = 0; x < nx-1; x++) {
    let mask = 0; for (let c = 0; c < 8; c++) { v[c] = at(x+(c&1), y+(c>>1&1), z+(c>>2)) - level; if (v[c] > 0) mask |= 1<<c; }
    if (mask === 0 || mask === 255) continue;
    let px=0, py=0, pz=0, m=0;
    for (const [a, b] of E) { if (((mask>>a)&1) === ((mask>>b)&1)) continue; const t = v[a]/(v[a]-v[b]); px += (a&1)+t*((b&1)-(a&1)); py += (a>>1&1)+t*((b>>1&1)-(a>>1&1)); pz += (a>>2)+t*((b>>2)-(a>>2)); m++; }
    px = x+px/m; py = y+py/m; pz = z+pz/m;
    const h = .75, gx = samp(px-h,py,pz)-samp(px+h,py,pz), gy = samp(px,py-h,pz)-samp(px,py+h,pz), gz = samp(px,py,pz-h)-samp(px,py,pz+h);
    id[(z*ny+y)*nx+x] = pos.length/3; const w = toWorld(px, py, pz), e = toWorld.normal ? toWorld.normal(gx, gy, gz) : [gx, gy, gz], l = V.norm(e);
    pos.push(w[0], w[1], w[2]); nor.push(l[0], l[1], l[2]); if (colorAt) { const c = colorAt(px, py, pz); col.push(c[0], c[1], c[2]); }
  }
  const I = (x, y, z) => id[(z*ny+y)*nx+x], quad = (a, b, c, d, f) => { if (a<0||b<0||c<0||d<0) return; f ? idx.push(a,b,c,a,c,d) : idx.push(a,c,b,a,d,c); };
  for (let z = 1; z < nz-1; z++) for (let y = 1; y < ny-1; y++) for (let x = 1; x < nx-1; x++) {
    const s = at(x,y,z) > level;
    if (s !== (at(x+1,y,z) > level)) quad(I(x,y-1,z-1), I(x,y,z-1), I(x,y,z), I(x,y-1,z), s);
    if (s !== (at(x,y+1,z) > level)) quad(I(x-1,y,z-1), I(x-1,y,z), I(x,y,z), I(x,y,z-1), s);
    if (s !== (at(x,y,z+1) > level)) quad(I(x-1,y-1,z), I(x,y-1,z), I(x,y,z), I(x-1,y,z), s);
  }
  return { pos, nor, col: colorAt ? col : null, idx };
}
// sweep a circle along a spine (parallel transport, closed if the ends meet)
function tube(sp, r, sides, cols) {
  const n = sp.length, closed = V.len(V.sub(sp[0], sp[n-1])) < 1e-6 * (1 + V.len(sp[0])), pos = [], nor = [], col = [], idx = []; let N = null, arc = 0; const rings = [], T = [];
  for (let i = 0; i < n; i++) { const a = i ? sp[i-1] : closed ? sp[n-2] : sp[0], b = i < n-1 ? sp[i+1] : closed ? sp[1] : sp[n-1]; T.push(V.norm(V.sub(b, a))); }
  for (let i = 0; i < n; i++) { const t = T[i]; if (!N) N = V.norm(V.cross(t, Math.abs(t[1]) < .9 ? [0,1,0] : [1,0,0])); N = V.norm(V.sub(N, V.mul(t, V.dot(N, t)))); rings.push(N); }
  let tw = 0; if (closed) { const t = T[0], B = V.cross(t, rings[0]); tw = Math.atan2(V.dot(rings[n-1], B), V.dot(rings[n-1], rings[0])); }
  for (let i = 0; i < n; i++) { if (i) arc += V.len(V.sub(sp[i], sp[i-1])); const B = V.cross(T[i], rings[i]), k = -tw*i/(n-1);
    for (let s = 0; s < sides; s++) { const a = s/sides*2*Math.PI+k, d = V.add(V.mul(rings[i], Math.cos(a)), V.mul(B, Math.sin(a))), c = cols ? cols[Math.min(i, cols.length-1)] : [1,1,1]; pos.push(sp[i][0]+d[0]*r, sp[i][1]+d[1]*r, sp[i][2]+d[2]*r); nor.push(...d); col.push(c[0], c[1], c[2], arc); } }
  for (let i = 0; i < n-1; i++) for (let s = 0; s < sides; s++) { const a = i*sides+s, b = i*sides+(s+1)%sides, c = a+sides, d = b+sides; idx.push(a,b,d,a,d,c); }
  if (!closed) for (const e of [0, n-1]) { const c0 = pos.length/3, c = cols ? cols[Math.min(e, cols.length-1)] : [1,1,1], t = V.mul(T[e], e ? 1 : -1); pos.push(...V.add(sp[e], V.mul(t, r*.6))); nor.push(...t); col.push(c[0],c[1],c[2],e?arc:0); for (let s = 0; s < sides; s++) idx.push(c0, e*sides+s, e*sides+(s+1)%sides); }
  return { pos, nor, col, idx, arc };
}

/* ---------- the X3D reader ---------- */
const nums = (s) => { if (!s) return []; const o = [], re = /[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g; let m; while ((m = re.exec(s))) o.push(+m[0]); return o; };
const lin = (c) => c.map((x) => Math.pow(Math.max(0, x), 2.2));
function readX3D(xml) {
  const doc = new DOMParser().parseFromString(xml, 'text/xml'), bad = doc.querySelector('parsererror'); if (bad) throw new Error('X3D does not parse: ' + bad.textContent.slice(0, 200));
  const scene = { items: [], views: [], clip: null, fog: 0 }, kid = (e, t) => [...e.children].find((c) => c.tagName === t);
  const defs = {}; doc.querySelectorAll('[DEF]').forEach((e) => defs[e.getAttribute('DEF')] = e);
  const matOf = (shape) => { let ap = kid(shape, 'Appearance'); if (ap && ap.getAttribute('USE')) ap = defs[ap.getAttribute('USE')]; const m = ap && (kid(ap, 'PhysicalMaterial') || kid(ap, 'Material') || kid(ap, 'UnlitMaterial')), a = (k, d) => m && m.hasAttribute(k) ? nums(m.getAttribute(k)) : d;
    return { base: lin(a('baseColor', a('diffuseColor', [1,1,1]))), metal: a('metallic', [0])[0], rough: a('roughness', [.5])[0], emis: a('emissiveColor', [0,0,0]).map((x) => Math.pow(x, 2.2)), alpha: 1 - a('transparency', [0])[0] }; };
  const metaF = (e, n) => { const m = [...e.querySelectorAll(':scope > MetadataFloat, :scope > MetadataString')].find((q) => q.getAttribute('name') === n); return m ? m.getAttribute('value').replace(/"/g, '') : null; };
  const walk = (e, off) => { for (const c of e.children) { switch (c.tagName) {
    case 'Viewpoint': scene.views.push({ name: c.getAttribute('description') || '', eye: nums(c.getAttribute('position')), at: nums(c.getAttribute('centerOfRotation') || '0 0 0'), fov: +(c.getAttribute('fieldOfView') || .6) }); break;
    case 'ClipPlane': scene.clip = nums(c.getAttribute('plane')); scene.clipOn = c.getAttribute('enabled') !== 'false'; break;
    case 'Group': case 'Scene': walk(c, off); break;
    case 'Transform': walk(c, V.add(off, nums(c.getAttribute('translation') || '0 0 0'))); break;
    case 'Shape': { if (c.getAttribute('USE')) { const src = scene.items.find((q) => q.name === c.getAttribute('USE')); if (src && src.kind === 'mesh') { const o = V.sub(off, src.off), cp = { ...src, pos: Float32Array.from(src.pos, (v, i) => v+o[i%3]), off: off.slice() }; scene.items.push(cp); } break; } const it = { name: c.getAttribute('DEF') || '', mat: matOf(c), glow: +(metaF(c, 'glow') || 1), pulse: +(metaF(c, 'pulse') || 0), noclip: metaF(c, 'noclip') === 'true', dim: +(metaF(c, 'specular') || 1) };
      const ts = kid(c, 'IndexedTriangleSet'), ex = kid(c, 'Extrusion'), ps = kid(c, 'PointSet');
      if (ts) { const co = kid(ts, 'Coordinate'), no = kid(ts, 'Normal'), cl = kid(ts, 'Color'); it.off = off.slice(); it.kind = 'mesh'; it.pos = Float32Array.from(nums(co.getAttribute('point'))); it.idx = Uint32Array.from(nums(ts.getAttribute('index'))); it.nor = no ? Float32Array.from(nums(no.getAttribute('vector'))) : normals(it.pos, it.idx); if (cl) it.col = nums(cl.getAttribute('color')); if (off[0]||off[1]||off[2]) for (let i = 0; i < it.pos.length; i++) it.pos[i] += off[i%3]; }
      else if (ex) { const s = nums(ex.getAttribute('spine')), cs = nums(ex.getAttribute('crossSection')), sp = []; for (let i = 0; i < s.length; i += 3) sp.push([s[i]+off[0], s[i+1]+off[1], s[i+2]+off[2]]); const r = Math.hypot(cs[0], cs[1]), t = tube(sp, r, +(metaF(c, 'sides') || 10)); Object.assign(it, { kind: 'mesh', pos: Float32Array.from(t.pos), nor: Float32Array.from(t.nor), idx: Uint32Array.from(t.idx), col4: t.col, arc: t.arc }); }
      else if (ps) { const co = kid(ps, 'Coordinate'), cl = kid(ps, 'Color'), ra = [...ps.children].find((q) => q.tagName === 'FloatVertexAttribute' && q.getAttribute('name') === 'radius'), p = nums(co.getAttribute('point')), k = cl ? nums(cl.getAttribute('color')) : null, r = ra ? nums(ra.getAttribute('value')) : null; it.kind = 'spheres'; it.n = p.length/3; it.data = new Float32Array(it.n*7); for (let i = 0; i < it.n; i++) { const q = k ? lin(k.slice(3*i, 3*i+3)) : [1,1,1]; it.data.set([p[3*i]+off[0], p[3*i+1]+off[1], p[3*i+2]+off[2], r ? r[i] : 1, ...q], 7*i); } }
      else break; scene.items.push(it); break; }
    case 'IsoSurfaceVolumeData': { const d = nums(c.getAttribute('dimensions')), lv = nums(c.getAttribute('surfaceValues')), t = nums(kid(c, 'PixelTexture3D').getAttribute('image')), n = t.slice(1, 4), st = [...c.children].filter((q) => /VolumeStyle$/.test(q.tagName)), g = Float32Array.from({ length: n[0]*n[1]*n[2] }, (_, i) => t[4+i]/255);
      lv.forEach((l, q) => { const w = (x, y, z) => [(x+.5)/n[0]*d[0]-d[0]/2+off[0], (y+.5)/n[1]*d[1]-d[1]/2+off[1], (z+.5)/n[2]*d[2]-d[2]/2+off[2]], s = surfaceNets(g, n, l, w), m = st[q] && kid(st[q], 'Material'); scene.items.push({ kind: 'mesh', name: 'iso' + q, mat: { base: lin(m ? nums(m.getAttribute('diffuseColor')) : [.6,.7,1]), metal: 0, rough: .35, emis: [0,0,0], alpha: 1-(m ? +(m.getAttribute('transparency')||0) : 0) }, glow: 1, pulse: 0, dim: 1, pos: Float32Array.from(s.pos), nor: Float32Array.from(s.nor), idx: Uint32Array.from(s.idx) }); }); break; }
  } } };
  walk(doc.querySelector('Scene'), [0,0,0]); return scene;
}
function normals(p, ix) { const n = new Float32Array(p.length); for (let i = 0; i < ix.length; i += 3) { const a = ix[i]*3, b = ix[i+1]*3, c = ix[i+2]*3, u = [p[b]-p[a],p[b+1]-p[a+1],p[b+2]-p[a+2]], v = [p[c]-p[a],p[c+1]-p[a+1],p[c+2]-p[a+2]], k = V.cross(u, v); for (const q of [a,b,c]) { n[q]+=k[0]; n[q+1]+=k[1]; n[q+2]+=k[2]; } } for (let i = 0; i < n.length; i += 3) { const l = Math.hypot(n[i],n[i+1],n[i+2])||1; n[i]/=l; n[i+1]/=l; n[i+2]/=l; } return n; }

/* ---------- shaders ---------- */
const H = '#version 300 es\nprecision highp float;precision highp int;precision highp sampler2D;\n';
const RND = `uniform float uFrame;
float h13(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float blue(vec2 p,float k){return fract(52.9829189*fract(dot(p+k*vec2(5.588,9.213),vec2(.06711056,.00583715)))+uFrame*.61803399+h13(vec3(p,k))*.35);}
float wht(vec2 p,float k){return h13(vec3(p,k+mod(uFrame,1024.)*1.37));}
`;
const MESH_VS = H + `layout(location=0)in vec3 p;layout(location=1)in vec3 n;layout(location=2)in vec4 c;uniform mat4 uV,uP;out vec3 vN,vP,vW;out vec4 vC;void main(){vec4 q=uV*vec4(p,1.);vW=p;vP=q.xyz;vN=mat3(uV)*n;vC=c;gl_Position=uP*q;}`;
const SPH_VS = H + `layout(location=0)in vec2 q;layout(location=1)in vec4 s;layout(location=2)in vec3 c;uniform mat4 uV,uP;uniform float uOrtho,uScale;out vec3 vP,vS,vW;out vec4 vC;flat out float vR;void main(){vec3 o=(uV*vec4(s.xyz,1.)).xyz;float r=s.w*uScale;vec3 z=uOrtho>.5?vec3(0,0,1):normalize(-o);vec3 x=normalize(cross(abs(z.y)<.95?vec3(0,1,0):vec3(1,0,0),z)),y=cross(z,x);float d=length(o),e=uOrtho>.5?r:r*d/sqrt(max(d*d-r*r,1e-9));vec3 p=o+(x*q.x+y*q.y)*e*1.02;vP=p;vS=o;vW=s.xyz;vR=r;vC=vec4(c,0.);gl_Position=uP*vec4(p,1.);}`;
const SPH_HIT = `bool hit(out vec3 P,out vec3 N){vec3 ro=uOrtho>.5?vec3(vP.xy,vS.z+vR*2.):vec3(0.),rd=uOrtho>.5?vec3(0,0,-1):normalize(vP);vec3 oc=ro-vS;float b=dot(oc,rd),c=dot(oc,oc)-vR*vR,h=b*b-c;if(h<0.)return false;P=ro+rd*(-b-sqrt(h));N=(P-vS)/vR;return true;}`;
const MATU = `uniform vec3 uBase,uEmis;uniform float uMetal,uRough,uAlpha,uId,uPulse,uTime,uGlow,uArc,uSpec;uniform vec4 uClip;uniform float uClipOn,uClipSoft;`;
const CUT = `bool gone(vec3 w,float alpha,float k){if(uClipOn>.5){float d=dot(uClip.xyz,w)+uClip.w;if(d<-uClipSoft)return true;if(d<uClipSoft&&blue(gl_FragCoord.xy,uId*3.1+7.)>(d+uClipSoft)/(2.*uClipSoft))return true;}if(alpha<.999&&blue(gl_FragCoord.xy,uId*7.7+k)>alpha)return true;return false;}`;
const GOUT = `layout(location=0)out vec4 o0;layout(location=1)out vec4 o1;layout(location=2)out vec4 o2;`;
const GBODY = `vec3 vd=normalize(-P);if(dot(N,vd)<0.)N=-N;float f=pow(1.-clamp(dot(N,vd),0.,1.),2.5);float al=uAlpha<.999?uAlpha+(1.-uAlpha)*f*.85:1.;if(gone(vW,al,floor(P.z*37.)*.13))discard;
float pu=1.;if(uPulse>.5){float x=fract(vC.w/max(uArc,1e-6)*uPulse-uTime);pu=.35+3.2*exp(-pow((x-.85)*9.,2.));}
o0=vec4(N,uRough);o1=vec4(uBase*vC.rgb,uMetal);o2=vec4(uEmis*(any(greaterThan(uEmis,vec3(0.)))?vC.rgb:vec3(1.))*uGlow*pu,uSpec);`;
const MESH_FS = H + RND + MATU + CUT + GOUT + `in vec3 vN,vP,vW;in vec4 vC;void main(){vec3 N=normalize(vN),P=vP;` + GBODY + '}';
const SPH_FS = H + RND + MATU + CUT + GOUT + `uniform mat4 uP;uniform float uOrtho;in vec3 vP,vS,vW;in vec4 vC;flat in float vR;` + SPH_HIT + `void main(){vec3 P,N;if(!hit(P,N))discard;vec4 c=uP*vec4(P,1.);gl_FragDepth=c.z/c.w*.5+.5;` + GBODY + '}';
const SMESH_FS = H + RND + MATU + CUT + `in vec3 vN,vP,vW;in vec4 vC;void main(){if(gone(vW,uAlpha<.999?uAlpha*.8:1.,3.))discard;}`;
const SSPH_FS = H + RND + MATU + CUT + `uniform mat4 uP;uniform float uOrtho;in vec3 vP,vS,vW;in vec4 vC;flat in float vR;` + SPH_HIT + `void main(){vec3 P,N;if(!hit(P,N))discard;vec4 c=uP*vec4(P,1.);gl_FragDepth=c.z/c.w*.5+.5;if(gone(vW,uAlpha<.999?uAlpha*.8:1.,3.))discard;}`;
const FS_VS = H + `out vec2 uv;void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);uv=p;gl_Position=vec4(p*2.-1.,0.,1.);}`;
const ENV = `uniform vec3 uTint;
vec3 box(vec3 d,vec3 l,float s,float e){float c=dot(d,normalize(l));return vec3(smoothstep(s-.12,s+.06,c)*e);}
vec3 env(vec3 d){float y=d.y*.5+.5;vec3 c=mix(vec3(.035,.032,.04),vec3(.20,.24,.32),y*y)*(.6+uTint);
c+=box(d,vec3(-.55,.75,.55),.80,3.6)*vec3(1.,.96,.9);c+=box(d,vec3(.9,.25,-.05),.86,2.2)*vec3(1.,.72,.48);c+=box(d,vec3(-.85,-.05,-.45),.82,2.6)*vec3(.42,.66,1.);c+=box(d,vec3(0.,-.9,.3),.75,.25)*vec3(.6,.7,1.);return c;}`;
const LIGHT_FS = H + RND + ENV + `in vec2 uv;out vec4 o;uniform sampler2D u0,u1,u2,uD,uH,uS;uniform mat4 uP,uIV,uLVP;uniform vec2 uR;uniform vec3 uL,uBg;uniform float uRad,uFogN,uFogF,uAo,uKey,uHistOk,uSharp;
float zv(float d){return -uP[3][2]/((d*2.-1.)+uP[2][2]);}
vec3 pos(vec2 t){float z=zv(texture(uD,t).r);vec2 n=t*2.-1.;return vec3((n.x+uP[2][0])*-z/uP[0][0],(n.y+uP[2][1])*-z/uP[1][1],z);}
vec2 prj(vec3 p){return vec2((uP[0][0]*p.x+uP[2][0]*p.z)/-p.z,(uP[1][1]*p.y+uP[2][1]*p.z)/-p.z)*.5+.5;}
vec3 bg(vec2 t){vec2 q=t-vec2(.5,.52);q.x*=uR.x/uR.y;float r=length(q);return uBg*(1.15-.95*smoothstep(0.,1.05,r))+uBg*.12*(t.y-.5);}
vec3 march(vec3 p,vec3 d,float len,int n,float j,float thickK,out float occ){occ=0.;float st=len/float(n);vec3 col=vec3(0.);for(int i=0;i<n;i++){float t=(float(i)+j)/float(n);t=t*t*len+st*.06;vec3 q=p+d*t;if(q.z>-.001)break;vec2 s=prj(q);if(s.x<0.||s.x>1.||s.y<0.||s.y>1.)break;float dd=texture(uD,s).r;if(dd>=1.)continue;float sz=zv(dd),df=sz-q.z;if(df>.0008*-q.z&&df<t*thickK+.02*uRad){occ=1.;col=uHistOk>.5?textureLod(uH,s,0.).rgb:vec3(0.);col=min(col,vec3(6.));break;}}return col;}
mat3 tbn(vec3 n){float s=n.z>=0.?1.:-1.,a=-1./(s+n.z),b=n.x*n.y*a;return mat3(vec3(1.+s*n.x*n.x*a,s*b,-s*n.x),vec3(b,s+n.y*n.y*a,-n.y),n);}
void main(){float dd=texture(uD,uv).r;if(dd>=1.){o=vec4(bg(uv),1.);return;}
vec4 a=texture(u0,uv),b=texture(u1,uv),e=texture(u2,uv);vec3 P=pos(uv),N=normalize(a.xyz),Vw=normalize(-P);float ro=clamp(a.w,.06,1.),me=b.a;vec3 al=b.rgb,F0=mix(vec3(.04*e.a),al,me),df=al*(1.-me);vec2 px=gl_FragCoord.xy;mat3 T=tbn(N);
vec3 p0=P+N*.0035*uRad+N*.0006*-P.z;vec3 dif=vec3(0.);
for(int k=0;k<2;k++){float r1=blue(px,11.+float(k)*3.),r2=wht(px,2.+float(k));float r=sqrt(r1),th=6.2831853*r2;vec3 d=T*vec3(r*cos(th),r*sin(th),sqrt(1.-r1));float oc;vec3 c=march(p0,d,uRad*.55,9,wht(px,9.+float(k)),.75,oc);vec3 en=env(d);dif+=oc>.5?c*.85+en*(1.-uAo):en;}dif*=.5;
vec3 H_;{float r1=blue(px,31.),r2=wht(px,33.),a2=ro*ro;a2*=a2;float c=sqrt((1.-r1)/(1.+(a2-1.)*r1)),s=sqrt(1.-c*c),th=6.2831853*r2;H_=T*vec3(s*cos(th),s*sin(th),c);}
vec3 R=reflect(-Vw,H_);if(dot(R,N)<0.)R=reflect(R,N);float os;vec3 rc=march(p0,R,uRad*.9,14,wht(px,37.),.45,os);vec3 sp=os>.5?rc:env(R);float nv=clamp(dot(N,Vw),0.,1.);vec3 F=F0+(max(vec3(1.-ro),F0)-F0)*pow(1.-nv,5.);
float sh=1.;{vec4 w=uLVP*(uIV*vec4(P+N*.006*uRad,1.));vec3 s=w.xyz*.5+.5;vec2 j=(vec2(wht(px,41.),wht(px,43.))-.5)*2.2/2048.;if(all(greaterThan(s.xy,vec2(0.)))&&all(lessThan(s.xy,vec2(1.))))sh=texture(uS,s.xy+j).r<s.z-.0012?0.:1.;}
vec3 hk=normalize(uL+Vw);float nl=clamp(dot(N,uL),0.,1.),nh=clamp(dot(N,hk),0.,1.),a2=ro*ro;a2*=a2;float D=a2/(3.14159*pow(nh*nh*(a2-1.)+1.,2.)),k=ro*ro*.5,G=1./((nl*(1.-k)+k)*(nv*(1.-k)+k)*4.+1e-4);
vec3 key=uKey*vec3(1.,.95,.88)*nl*sh*(df/3.14159+min(D*G,30.)*(F0+(1.-F0)*pow(1.-clamp(dot(hk,Vw),0.,1.),5.)));
vec3 c=df*dif*(1.-F*.5)+sp*F+key+e.rgb;float fg=smoothstep(uFogN,uFogF,-P.z);c=mix(c,bg(uv),fg*.55*(1.-clamp(dot(e.rgb,vec3(.4)),0.,1.)));
float l=max(c.r,max(c.g,c.b));if(l>14.)c*=14./l;o=vec4(c,1.);if(any(isnan(o)))o=vec4(0,0,0,1);}`;
const TAA_FS = H + `in vec2 uv;out vec4 o;uniform sampler2D uC,uH,uD;uniform mat4 uIVP,uPVP;uniform float uA,uStill,uOk;uniform vec2 uR;
void main(){vec3 c=texture(uC,uv).rgb;if(uOk<.5){o=vec4(c,1.);return;}if(uStill>.5){o=vec4(mix(texture(uH,uv).rgb,c,uA),1.);return;}
float d=texture(uD,uv).r;vec4 w=uIVP*vec4(uv*2.-1.,d*2.-1.,1.);w/=w.w;vec4 q=uPVP*w;vec2 p=q.xy/q.w*.5+.5;if(d>=1.)p=uv;vec3 m=vec3(0.),s=vec3(0.);for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){vec3 t=texture(uC,uv+vec2(x,y)/uR).rgb;m+=t;s+=t*t;}m/=9.;s=sqrt(max(s/9.-m*m,0.));bool off=any(lessThan(p,vec2(0.)))||any(greaterThan(p,vec2(1.)));vec3 h=off?m:clamp(texture(uH,p).rgb,m-s*1.4,m+s*1.4);o=vec4(mix(h,off?m:mix(c,m,.5),off?1.:uA),1.);}`;
const DN_FS = H + `in vec2 uv;out vec4 o;uniform sampler2D uC,u0,uD;uniform vec2 uR;uniform float uSt,uK;void main(){vec3 c=texture(uC,uv).rgb;float d=texture(uD,uv).r;if(d>=1.||uK<=0.){o=vec4(c,1.);return;}vec3 n=texture(u0,uv).xyz;vec3 s=c;float w=1.;for(int y=-2;y<3;y++)for(int x=-2;x<3;x++){if(x==0&&y==0)continue;vec2 t=uv+vec2(x,y)*uSt/uR;float e=texture(uD,t).r;vec3 m=texture(u0,t).xyz;float k=exp(-float(x*x+y*y)*.35)*pow(max(dot(n,m),0.),24.)*exp(-abs(e-d)/(1.-d+1e-6)*60.);s+=texture(uC,t).rgb*k;w+=k;}o=vec4(mix(c,s/w,uK),1.);}`;
const DOWN_FS = H + `in vec2 uv;out vec4 o;uniform sampler2D uC;uniform vec2 uT;uniform float uFirst;void main(){vec3 s=texture(uC,uv).rgb*4.;for(int i=0;i<4;i++){vec2 q=vec2(i&1,i>>1)*2.-1.;s+=texture(uC,uv+q*uT).rgb*2.+texture(uC,uv+q*uT*2.).rgb;}s/=16.;if(uFirst>.5){float l=max(s.r,max(s.g,s.b));s*=max(l-.85,0.)/max(l,1e-4);}o=vec4(s,1.);}`;
const UP_FS = H + `in vec2 uv;out vec4 o;uniform sampler2D uC;uniform vec2 uT;uniform float uS;void main(){vec3 s=texture(uC,uv).rgb*4.;s+=(texture(uC,uv+vec2(uT.x,0)).rgb+texture(uC,uv-vec2(uT.x,0)).rgb+texture(uC,uv+vec2(0,uT.y)).rgb+texture(uC,uv-vec2(0,uT.y)).rgb)*2.;for(int i=0;i<4;i++)s+=texture(uC,uv+(vec2(i&1,i>>1)*2.-1.)*uT).rgb;o=vec4(s/16.*uS,1.);}`;
const POST_FS = H + `in vec2 uv;out vec4 o;uniform sampler2D uC,uB;uniform float uBloom,uExp,uFrame;uniform vec2 uR;
vec3 agx(vec3 v){v=mat3(.842479062253094,.0423282422610123,.0423756549057051,.0784335999999992,.878468636469772,.0784336,.0792237451477643,.0791661274605434,.879142973793104)*v;v=clamp((log2(max(v,1e-10))+12.47393)/16.5,0.,1.);vec3 x2=v*v,x4=x2*x2;v=15.5*x4*x2-40.14*x4*v+31.96*x4-6.868*x2*v+.4298*x2+.1191*v-.00232;
float l=dot(v,vec3(.2126,.7152,.0722));v=pow(max(v,0.),vec3(1.22));v=mix(vec3(dot(v,vec3(.2126,.7152,.0722))),v,1.32);v=mat3(1.19687900512017,-.0528968517574562,-.0529716355144438,-.0980208811401368,1.15190312990417,-.0980434501171241,-.0990297440797205,-.0989611768448433,1.15107367264116)*v;return clamp(v,0.,1.);}
void main(){vec3 c=texture(uC,uv).rgb+texture(uB,uv).rgb*uBloom;vec2 q=uv-.5;c*=1.-dot(q,q)*.55;c=agx(c*uExp);c+=(fract(52.98*fract(dot(gl_FragCoord.xy+uFrame,vec2(.0671,.00584))))-.5)/255.;o=vec4(c,1.);}`;

/* ---------- the renderer ---------- */
class Lux {
  constructor(canvas, opt = {}) {
    const gl = this.gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: true }); if (!gl) throw new Error('This page needs WebGL2.');
    if (!gl.getExtension('EXT_color_buffer_float')) throw new Error('This GPU cannot render to float textures.'); gl.getExtension('OES_texture_float_linear');
    this.cv = canvas; this.items = []; this.q = Object.assign({ exposure: 1.15, bloom: .35, ao: 1, key: 3.1, dof: .0, glow: 1, spin: .0, anim: true, clip: true, scale: 1, clipSoft: .012, bg: [.018,.024,.04], tint: 0, maxN: 400, fog: 1 }, opt);
    this.cam = { at: [0,0,0], yaw: .6, pitch: .25, dist: 4, fov: .6 }; this.tgt = { ...this.cam, at: [0,0,0] }; this.n = 0; this.frame = 0; this.time = 0; this.hist = 0; this.ok = false; this.fps = 0; this.err = [];
    const P = (v, f) => { const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x) + '\n' + s.split('\n').slice(-3).join('\n').slice(0, 300)); return x; }, p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, v)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, f)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); const u = {}; for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name] = gl.getUniformLocation(p, a.name); } return { p, u }; };
    this.pr = { mesh: P(MESH_VS, MESH_FS), sph: P(SPH_VS, SPH_FS), smesh: P(MESH_VS, SMESH_FS), ssph: P(SPH_VS, SSPH_FS), light: P(FS_VS, LIGHT_FS), taa: P(FS_VS, TAA_FS), dn: P(FS_VS, DN_FS), down: P(FS_VS, DOWN_FS), up: P(FS_VS, UP_FS), post: P(FS_VS, POST_FS) };
    this.quad = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1,1,-1,-1,1,1,1]), gl.STATIC_DRAW); this.empty = gl.createVertexArray();
    this.SM = 2048; this.sd = this.tex(this.SM, this.SM, gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, gl.NEAREST); this.sf = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.sf); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.sd, 0); gl.drawBuffers([gl.NONE]);
    this.input(); this.last = performance.now(); const loop = (t) => { if (this.dead) return; try { this.tick(t); } catch (e) { this.err.push(String(e)); this.dead = true; if (this.onerror) this.onerror(e); } requestAnimationFrame(loop); }; requestAnimationFrame(loop);
  }
  tex(w, h, i, f, t, filt) { const gl = this.gl, x = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, x); gl.texImage2D(gl.TEXTURE_2D, 0, i, w, h, 0, f, t, null); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, filt], [gl.TEXTURE_MAG_FILTER, filt], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return x; }
  hdr(w, h) { const gl = this.gl, t = this.tex(w, h, gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT, gl.LINEAR), f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return { t, f, w, h }; }
  resize() { const gl = this.gl, dpr = Math.min(window.devicePixelRatio || 1, 2) * this.q.scale, w = Math.max(16, Math.round(this.cv.clientWidth*dpr)), h = Math.max(16, Math.round(this.cv.clientHeight*dpr)); if (w === this.W && h === this.H) return; for (const x of this.trash || []) x(); this.trash = []; const keep = (o) => { this.trash.push(() => { gl.deleteTexture(o.t); gl.deleteFramebuffer(o.f); }); return o; };
    this.W = w; this.H = h; this.cv.width = w; this.cv.height = h; this.g = [0,1,2].map((i) => this.tex(w, h, gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT, gl.NEAREST)); this.gd = this.tex(w, h, gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, gl.NEAREST); this.gf = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.gf); this.g.forEach((t, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0+i, gl.TEXTURE_2D, t, 0)); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.gd, 0); gl.drawBuffers([0,1,2].map((i) => gl.COLOR_ATTACHMENT0+i));
    const g = [...this.g, this.gd], gf = this.gf; this.trash.push(() => { g.forEach((t) => gl.deleteTexture(t)); gl.deleteFramebuffer(gf); }); this.lit = keep(this.hdr(w, h)); this.dn = keep(this.hdr(w, h)); this.H2 = [keep(this.hdr(w, h)), keep(this.hdr(w, h))]; this.bl = []; let a = w, b = h; for (let i = 0; i < 6; i++) { a = Math.max(2, a>>1); b = Math.max(2, b>>1); this.bl.push(keep(this.hdr(a, b))); } this.ok = false; this.n = 0; }
  input() { const c = this.cv, P = new Map(); let pd = 0; const up = (e) => { P.delete(e.pointerId); }; c.style.touchAction = 'none';
    c.addEventListener('pointerdown', (e) => { c.setPointerCapture(e.pointerId); P.set(e.pointerId, [e.clientX, e.clientY, e.button, e.shiftKey]); this.q.spinHold = true; }); c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up); c.addEventListener('contextmenu', (e) => e.preventDefault());
    c.addEventListener('pointermove', (e) => { const o = P.get(e.pointerId); if (!o) return; const dx = e.clientX-o[0], dy = e.clientY-o[1]; o[0] = e.clientX; o[1] = e.clientY; const T = this.tgt; if (P.size === 2) { const [a, b] = [...P.values()], d = Math.hypot(a[0]-b[0], a[1]-b[1]); if (pd) T.dist *= Math.max(.8, Math.min(1.25, pd/d)); pd = d; this.pan(dx*.5, dy*.5); return; } pd = 0; if (o[2] === 2 || o[2] === 1 || o[3]) this.pan(dx, dy); else { T.yaw -= dx*.006; T.pitch = Math.max(-1.5, Math.min(1.5, T.pitch+dy*.006)); } });
    c.addEventListener('wheel', (e) => { e.preventDefault(); this.tgt.dist *= Math.exp(Math.max(-60, Math.min(60, e.deltaY))*.0022); }, { passive: false });
    c.tabIndex = 0; c.addEventListener('keydown', (e) => { const T = this.tgt, k = { ArrowLeft: () => T.yaw -= .12, ArrowRight: () => T.yaw += .12, ArrowUp: () => T.pitch = Math.min(1.5, T.pitch+.1), ArrowDown: () => T.pitch = Math.max(-1.5, T.pitch-.1), '+': () => T.dist *= .9, '=': () => T.dist *= .9, '-': () => T.dist *= 1.1 }[e.key]; if (k) { k(); e.preventDefault(); } }); }
  pan(dx, dy) { const T = this.tgt, k = T.dist*Math.tan(T.fov/2)*2/this.cv.clientHeight, cy = Math.cos(T.yaw), sy = Math.sin(T.yaw), sp = Math.sin(T.pitch), cp = Math.cos(T.pitch), x = [cy,0,-sy], y = [-sy*sp, cp, -cy*sp]; T.at = V.add(T.at, V.add(V.mul(x, -dx*k), V.mul(y, dy*k))); }
  go(v, snap) { const d = V.sub(v.eye, v.at), r = V.len(d), T = this.tgt; T.at = v.at.slice(); T.dist = r*(this.cv.clientWidth < this.cv.clientHeight ? Math.min(2.2, this.cv.clientHeight/this.cv.clientWidth) : 1); let yaw = Math.atan2(d[0], d[2]); while (yaw-this.cam.yaw > Math.PI) yaw -= 2*Math.PI; while (yaw-this.cam.yaw < -Math.PI) yaw += 2*Math.PI; T.yaw = yaw; T.pitch = Math.asin(d[1]/r); T.fov = v.fov; if (snap) Object.assign(this.cam, T, { at: T.at.slice() }); }
  load(scene) { const gl = this.gl; for (const it of this.items) { (it.bufs || []).forEach((b) => gl.deleteBuffer(b)); gl.deleteVertexArray(it.vao); } this.items = []; let R = 0; const box = [[1e9,1e9,1e9],[-1e9,-1e9,-1e9]];
    scene.items.forEach((it, k) => { const buf = (d, t) => { const b = gl.createBuffer(); gl.bindBuffer(t, b); gl.bufferData(t, d, gl.STATIC_DRAW); (it.bufs = it.bufs || []).push(b); return b; }; it.vao = gl.createVertexArray(); gl.bindVertexArray(it.vao); it.id = k+1;
      const grow = (x, y, z, r) => { [x,y,z].forEach((q, a) => { box[0][a] = Math.min(box[0][a], q-r); box[1][a] = Math.max(box[1][a], q+r); }); };
      if (it.kind === 'mesh') { const n = it.pos.length/3, c = new Float32Array(n*4); for (let i = 0; i < n; i++) if (it.col4) c.set(it.col4.slice(4*i, 4*i+4), 4*i); else if (it.col) { c[4*i] = Math.pow(it.col[3*i], 2.2); c[4*i+1] = Math.pow(it.col[3*i+1], 2.2); c[4*i+2] = Math.pow(it.col[3*i+2], 2.2); } else c.set([1,1,1,0], 4*i); buf(it.pos, gl.ARRAY_BUFFER); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0); buf(it.nor, gl.ARRAY_BUFFER); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0); buf(c, gl.ARRAY_BUFFER); gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 0, 0); buf(it.idx, gl.ELEMENT_ARRAY_BUFFER); for (let i = 0; i < n; i++) grow(it.pos[3*i], it.pos[3*i+1], it.pos[3*i+2], 0); it.tris = it.idx.length/3; }
      else { gl.bindBuffer(gl.ARRAY_BUFFER, this.quad); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); buf(it.data, gl.ARRAY_BUFFER); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 28, 0); gl.vertexAttribDivisor(1, 1); gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 3, gl.FLOAT, false, 28, 16); gl.vertexAttribDivisor(2, 1); for (let i = 0; i < it.n; i++) grow(it.data[7*i], it.data[7*i+1], it.data[7*i+2], it.data[7*i+3]); }
      gl.bindVertexArray(null); it.vis = it.vis !== false; this.items.push(it); });
    this.box = box; this.rad = V.len(V.sub(box[1], box[0]))/2 || 1; this.mid = V.mix(box[0], box[1], .5); this.views = scene.views; this.clip = scene.clip || [0,0,0,0]; this.hasClip = !!scene.clip; this.ok = false; this.n = 0; }
  poke() { this.n = 0; }
  use(p) { this.gl.useProgram(p.p); this.cu = p.u; } f(k, v) { const l = this.cu[k]; if (l) this.gl.uniform1f(l, v); } v2(k, a, b) { const l = this.cu[k]; if (l) this.gl.uniform2f(l, a, b); } v3(k, a) { const l = this.cu[k]; if (l) this.gl.uniform3f(l, a[0], a[1], a[2]); } v4(k, a) { const l = this.cu[k]; if (l) this.gl.uniform4f(l, a[0], a[1], a[2], a[3]); } m(k, a) { const l = this.cu[k]; if (l) this.gl.uniformMatrix4fv(l, false, a); }
  t(k, tex, u) { const l = this.cu[k], gl = this.gl; if (!l) return; gl.activeTexture(gl.TEXTURE0+u); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(l, u); }
  full(dst) { const gl = this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, dst ? dst.f : null); gl.viewport(0, 0, dst ? dst.w : this.W, dst ? dst.h : this.H); gl.bindVertexArray(this.empty); gl.drawArrays(gl.TRIANGLES, 0, 3); }
  draw(View, Proj, ortho, sha) { const gl = this.gl; for (const it of this.items) { if (!it.vis || (sha && it.mat.emis[0]+it.mat.emis[1]+it.mat.emis[2] > .5)) continue; this.use(it.kind === 'mesh' ? (sha ? this.pr.smesh : this.pr.mesh) : (sha ? this.pr.ssph : this.pr.sph)); const m = it.mat; this.m('uV', View); this.m('uP', Proj); this.f('uOrtho', ortho ? 1 : 0); this.f('uScale', it.scale || 1); this.f('uFrame', this.frame); this.v3('uBase', m.base); this.v3('uEmis', m.emis); this.f('uMetal', m.metal); this.f('uRough', m.rough); this.f('uAlpha', it.alpha !== undefined ? it.alpha : m.alpha); this.f('uId', it.id); this.f('uPulse', this.q.anim ? it.pulse : 0); this.f('uTime', this.time); this.f('uGlow', it.glow*this.q.glow); this.f('uArc', it.arc || 1); this.f('uSpec', it.dim); this.v4('uClip', this.clip); this.f('uClipOn', this.hasClip && this.q.clip && !it.noclip ? 1 : 0); this.f('uClipSoft', this.q.clipSoft*this.rad);
      gl.bindVertexArray(it.vao); if (it.kind === 'mesh') gl.drawElements(gl.TRIANGLES, it.idx.length, gl.UNSIGNED_INT, 0); else gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, it.n); } }
  tick(now) { const gl = this.gl, dt = Math.min(.1, (now-this.last)/1000); this.last = now; this.fps += ((1/Math.max(dt, .001))-this.fps)*.06; if (!this.items.length || !this.cv.clientWidth) return; this.resize(); if (this.paused) return;
    const C = this.cam, T = this.tgt, k = 1-Math.exp(-dt*7); if (this.q.spin) T.yaw += this.q.spin*dt; let mv = Math.abs(T.yaw-C.yaw)+Math.abs(T.pitch-C.pitch)+Math.abs(T.dist-C.dist)/C.dist+V.len(V.sub(T.at, C.at))/C.dist+Math.abs(T.fov-C.fov); if (mv > 4e-4) { C.yaw += (T.yaw-C.yaw)*k; C.pitch += (T.pitch-C.pitch)*k; C.dist += (T.dist-C.dist)*k; C.at = V.mix(C.at, T.at, k); C.fov += (T.fov-C.fov)*k; } const anim = this.q.anim && this.items.some((i) => i.vis && i.pulse); if (anim) this.time += dt*.16; const moving = mv > 4e-4, still = !moving && !anim; if (moving) this.n = 0;
    if (still && this.n >= this.q.maxN) return; this.frame++;
    const cp = Math.cos(C.pitch), dir = [Math.sin(C.yaw)*cp, Math.sin(C.pitch), Math.cos(C.yaw)*cp], eye0 = V.add(C.at, V.mul(dir, C.dist)), near = Math.max(C.dist*.01, (V.len(V.sub(eye0, this.mid))-this.rad)*.8), far = V.len(V.sub(eye0, this.mid))+this.rad*1.3, hal = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f*(i%b); i = Math.floor(i/b); } return r; }, fi = this.frame%1024+1, jx = hal(fi, 2)-.5, jy = hal(fi, 3)-.5;
    const V0 = M.look(eye0, C.at, [0,1,0]), P0 = M.persp(C.fov, this.W/this.H, near, far); P0[8] += this.shift || 0; let View = V0, Proj = Float32Array.from(P0); Proj[8] += jx*2/this.W; Proj[9] += jy*2/this.H;
    if (still && this.q.dof > 0) { const a = hal(fi, 5)*6.2832, r = Math.sqrt(hal(fi, 7))*this.q.dof*this.rad*.03, lx = Math.cos(a)*r, ly = Math.sin(a)*r; View = Float32Array.from(V0); View[12] -= lx; View[13] -= ly; Proj[8] -= lx/C.dist*Proj[0]; Proj[9] -= ly/C.dist*Proj[5]; }
    const VP0 = M.mul(P0, V0), IV = M.inv(View), la = hal(fi, 2)*6.2832, lr = Math.sqrt(hal(fi, 3))*.16, Lv = V.norm([-.5+Math.cos(la)*lr, .78+Math.sin(la)*lr*.6, .5+Math.sin(la)*lr]), Lw = V.norm([IV[0]*Lv[0]+IV[4]*Lv[1]+IV[8]*Lv[2], IV[1]*Lv[0]+IV[5]*Lv[1]+IV[9]*Lv[2], IV[2]*Lv[0]+IV[6]*Lv[1]+IV[10]*Lv[2]]), LV = M.look(V.add(this.mid, V.mul(Lw, this.rad*2)), this.mid, Math.abs(Lw[1]) > .95 ? [1,0,0] : [0,1,0]), LP = M.ortho(this.rad*1.02, this.rad*.9, this.rad*3.1);
    gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.bindFramebuffer(gl.FRAMEBUFFER, this.sf); gl.viewport(0, 0, this.SM, this.SM); gl.clear(gl.DEPTH_BUFFER_BIT); this.draw(LV, LP, true, true);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.gf); gl.viewport(0, 0, this.W, this.H); gl.clearColor(0,0,0,0); gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT); this.draw(View, Proj, false, false); gl.disable(gl.DEPTH_TEST);
    const H = this.H2[this.hist], N = this.H2[1-this.hist], q = this.q; this.use(this.pr.light); this.g.forEach((t, i) => this.t('u'+i, t, i)); this.t('uD', this.gd, 3); this.t('uH', H.t, 4); this.t('uS', this.sd, 5); this.m('uP', Proj); this.m('uIV', IV); this.m('uLVP', M.mul(LP, LV)); this.v2('uR', this.W, this.H); this.v3('uL', Lv); this.v3('uBg', q.bg); this.f('uRad', Math.min(this.rad, C.dist*.6)); this.f('uFogN', C.dist); this.f('uFogF', C.dist+this.rad*1.6/Math.max(q.fog, .01)); this.f('uAo', q.ao); this.f('uKey', q.key); this.f('uFrame', this.frame); this.f('uHistOk', this.ok ? 1 : 0); { const l = this.cu.uTint; if (l) gl.uniform3f(l, q.tint, q.tint, q.tint); } this.full(this.lit);
    let src = this.lit; const dk = still ? Math.max(0, 1-this.n/24) : .85; if (dk > 0) { this.use(this.pr.dn); this.t('u0', this.g[0], 1); this.t('uD', this.gd, 2); this.v2('uR', this.W, this.H); this.f('uSt', 2); this.f('uK', dk); this.t('uC', this.lit.t, 0); this.full(this.dn); src = this.dn; }
    this.n++; this.use(this.pr.taa); this.t('uC', src.t, 0); this.t('uH', H.t, 1); this.t('uD', this.gd, 2); this.m('uIVP', M.inv(VP0)); this.m('uPVP', this.pvp || VP0); this.v2('uR', this.W, this.H); this.f('uStill', still && this.n > 1 ? 1 : 0); this.f('uA', still && this.n > 1 ? Math.max(1/this.n, 1/q.maxN) : moving ? .12 : .06); this.f('uOk', this.ok ? 1 : 0); this.full(N); this.hist = 1-this.hist; this.ok = true; this.pvp = VP0;
    let s = N; this.bl.forEach((d, i) => { this.use(this.pr.down); this.t('uC', s.t, 0); this.v2('uT', 1/s.w, 1/s.h); this.f('uFirst', i ? 0 : 1); this.full(d); s = d; }); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); for (let i = this.bl.length-1; i > 0; i--) { this.use(this.pr.up); this.t('uC', this.bl[i].t, 0); this.v2('uT', 1/this.bl[i].w, 1/this.bl[i].h); this.f('uS', .9); this.full(this.bl[i-1]); } gl.disable(gl.BLEND);
    this.use(this.pr.post); this.t('uC', N.t, 0); this.t('uB', this.bl[0].t, 1); this.f('uBloom', q.bloom); this.f('uExp', q.exposure); this.f('uFrame', this.frame); this.v2('uR', this.W, this.H); this.full(null); }
}
root.Lux = Lux; root.LuxKit = { V, M, surfaceNets, tube, readX3D, normals };
})(typeof window !== 'undefined' ? window : globalThis);
