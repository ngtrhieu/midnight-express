// The texture forge: tileable wood, velvet, linen, metal and leather, grown on the GPU at load time.
import * as THREE from 'three';
import * as paint from './paint.js';

const NOISE = /* glsl */`
float h21(vec2 p){ uvec2 q=uvec2(ivec2(p))*uvec2(1597334673u,3812015801u); uint n=(q.x^q.y)*1597334673u; n^=n>>15; n*=2246822519u; n^=n>>13; return float(n)*(1./4294967295.); }
float pn(vec2 p, vec2 per){ vec2 i=floor(p), f=fract(p); f=f*f*f*(f*(f*6.-15.)+10.); vec2 a=mod(i,per), b=mod(i+1.,per); return mix(mix(h21(a),h21(vec2(b.x,a.y)),f.x),mix(h21(vec2(a.x,b.y)),h21(b),f.x),f.y); }
float pf(vec2 p, vec2 per, int o){ float s=0.,a=.5,n=0.; for(int i=0;i<o;i++){ s+=a*pn(p+float(i)*vec2(17.,31.),per); n+=a; p*=2.; per*=2.; a*=.5; } return s/n; }
vec2 cell(vec2 p, vec2 per){ vec2 i=floor(p), f=fract(p); float a=9.,b=9.; for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y),c=mod(i+g,per); vec2 o=vec2(h21(c),h21(c+71.)); float d=length(g+o-f); if(d<a){b=a;a=d;}else if(d<b)b=d; } return vec2(a,b); }`;

const RECIPES = {
  // r tone, g height, b figure, a roughness.  1.0 m along the grain (x), 0.5 m across.
  wood: [2048, `float w=pf(uv*vec2(2.,3.),vec2(2.,3.),4)*.22+pf(uv*vec2(5.,8.),vec2(5.,8.),3)*.05; vec2 q=vec2(uv.x,uv.y+w);
    float flame=pf(vec2(q.x*2.,q.y*9.),vec2(2.,9.),4), band=.5+.5*sin(6.2832*(q.y*14.+flame*2.6)); float strip=pf(vec2(q.x*3.,q.y*60.),vec2(3.,60.),3), fib=pf(vec2(q.x*22.,q.y*360.),vec2(22.,360.),3);
    float pore=smoothstep(.70,.82,pn(vec2(q.x*70.,q.y*520.),vec2(70.,520.)))*smoothstep(.35,.7,pn(vec2(q.x*9.,q.y*40.),vec2(9.,40.)));
    float tone=.30*band+.42*flame+.34*strip+.24*(fib-.5); float fig=pf(vec2(uv.x*16.+w*7.,uv.y*3.),vec2(16.,3.),3); fig=smoothstep(.3,.72,fig);
    o=vec4(clamp(tone-.42*pore,0.,1.), clamp(.6+.25*(fib-.5)-.6*pore,0.,1.), fig, pf(uv*vec2(7.,5.),vec2(7.,5.),4));`, 1.2],
  // r fibre, g nap direction, b crush.  25 cm
  velvet: [1024, `float f=pn(uv*512.,vec2(512.))*.6+pn(uv*vec2(300.,190.),vec2(300.,190.))*.4; float s=pf(uv*vec2(90.,24.),vec2(90.,24.),3); o=vec4(f,f*.6+s*.4,pf(uv*4.,vec2(4.),5),pf(uv*vec2(10.,3.),vec2(10.,3.),4));`, .5],
  // r thread tone, g height, b slub.  8 cm, 96 threads
  linen: [1024, `vec2 p=uv*96.; vec2 wob=vec2(pf(uv*vec2(96.,8.),vec2(96.,8.),2),pf(uv*vec2(8.,96.),vec2(8.,96.),2))-.5; p+=wob*.55; vec2 i=floor(p),f=fract(p)-.5; float over=mod(i.x+i.y,2.); float ta=sqrt(max(0.,1.-4.*f.x*f.x*1.15)), tb=sqrt(max(0.,1.-4.*f.y*f.y*1.15)); float ha=ta*(.62+.38*(over>.5?1.:-1.)*cos(f.y*3.1416)), hb=tb*(.62-.38*(over>.5?1.:-1.)*cos(f.x*3.1416)); float h=max(ha,hb); vec2 m=mod(i,96.); float t=ha>hb?h21(vec2(m.x,3.)):h21(vec2(7.,m.y)); o=vec4(t,h,pf(uv*vec2(5.,60.),vec2(5.,60.),3),pf(uv*6.,vec2(6.),4));`, 1.6],
  // r scratches, g smudge, b oxide.  20 cm
  metal: [1024, `float s=0.; vec2 d[6]=vec2[6](vec2(1.,0.),vec2(0.,1.),vec2(1.,1.),vec2(1.,-2.),vec2(3.,1.),vec2(-2.,3.)); for(int i=0;i<6;i++){ vec2 a=d[i]; vec2 q=vec2(dot(uv,a),dot(uv,vec2(-a.y,a.x))); float l=pn(vec2(q.x*4.+float(i)*0.,q.y*(i<2?380.:190.)),vec2(4.,i<2?380.:190.)*1.); s=max(s,smoothstep(.93,1.,l)*pn(q*vec2(3.,9.),vec2(3.,9.))); } o=vec4(s,1.-s*.7+.12*pf(uv*40.,vec2(40.),3),pf(uv*5.,vec2(5.),6),pf(uv*vec2(12.),vec2(12.),5));`, .5],
  // r tone, g height, b wear.  12 cm
  leather: [1024, `vec2 w=vec2(pf(uv*12.,vec2(12.),3),pf(uv*12.+5.,vec2(12.),3))*1.2; vec2 c=cell(uv*44.+w,vec2(44.)); float e=smoothstep(0.,.22,c.y-c.x); vec2 c2=cell(uv*110.,vec2(110.)); o=vec4(pf(uv*6.,vec2(6.),5),e*(.75+.25*smoothstep(0.,.3,c2.y-c2.x)),pf(uv*3.,vec2(3.),4),pn(uv*200.,vec2(200.)));`, 1.4],
};

export function forge(renderer) {
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); quad.frustumCulled = false; const scene = new THREE.Scene(); scene.add(quad); const cam = new THREE.Camera();
  const pass = (frag, size, uniforms = {}, type = THREE.UnsignedByteType) => {
    const rt = new THREE.WebGLRenderTarget(size, size, { type, format: THREE.RGBAFormat, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, anisotropy: 12, depthBuffer: false });
    quad.material = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, uniforms, vertexShader: 'in vec3 position; out vec2 uv; void main(){ uv=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: `precision highp float; precision highp int; in vec2 uv; out vec4 o; uniform sampler2D t; ${NOISE} void main(){ ${frag} }` });
    renderer.setRenderTarget(rt); renderer.render(scene, cam); renderer.setRenderTarget(null); quad.material.dispose(); return rt.texture;
  };
  const T = {};
  for (const [name, [size, frag, k]] of Object.entries(RECIPES)) {
    T[name] = pass(frag, size);
    T[name + 'N'] = pass(`vec2 e=vec2(1./${size}.,0.); float a=texture(t,uv-e.xy).g-texture(t,uv+e.xy).g, b=texture(t,uv-e.yx).g-texture(t,uv+e.yx).g; vec3 n=normalize(vec3(vec2(a,b)*${k.toFixed(2)},.35)); o=vec4(n*.5+.5,texture(t,uv).g);`, size, { t: { value: T[name] } });
  }
  const cv = (c, { srgb = false, repeat = false, format = THREE.RGBAFormat } = {}) => { const x = new THREE.CanvasTexture(c); x.flipY = false; x.format = format; x.colorSpace = THREE.NoColorSpace; x.wrapS = x.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; x.minFilter = THREE.LinearMipmapLinearFilter; x.magFilter = THREE.LinearFilter; x.anisotropy = 16; x.generateMipmaps = true; x.premultiplyAlpha = false; void srgb; renderer.initTexture(x); return x; };
  T.carpet = cv(paint.carpet(), { repeat: true }); T.ceiling = cv(paint.ceiling(), { format: THREE.RGFormat }); T.inlay = cv(paint.inlay()); T.stained = cv(paint.stained()); T.door = cv(paint.stainedDoor());
  T.china = cv(paint.porcelain(), { repeat: true }); T.paper = cv(paint.paper()); T.damask = cv(paint.damask(), { repeat: true, format: THREE.RGFormat }); T.frost = cv(paint.frost(), { format: THREE.RGFormat });
  { // white-ish noise for dithering, shaped so that neighbours differ (R2 ordering plus hash)
    const n = 128, d = new Uint8Array(n * n * 4); for (let i = 0; i < n * n; i++) { const x = i % n, y = Math.floor(i / n), ig = 52.9829189 * ((0.06711056 * x + 0.00583715 * y) % 1); d[i * 4] = 255 * (ig % 1); d[i * 4 + 1] = 255 * ((52.9829189 * ((0.06711056 * (x + 47) + 0.00583715 * (y + 17)) % 1)) % 1); d[i * 4 + 2] = Math.random() * 255; d[i * 4 + 3] = Math.random() * 255; }
    const t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; T.dither = t; }
  return T;
}
export { NOISE };
