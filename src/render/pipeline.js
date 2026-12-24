// One frame, from moon shadow to film grain.
import * as THREE from 'three';
import { FRAG_LIB } from './interior.js';
void FRAG_LIB;

const FS_V = 'in vec3 position; out vec2 uv; void main(){ uv=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }';
const HEAD = 'precision highp float; precision highp int; precision highp sampler2D; in vec2 uv; layout(location=0) out vec4 o;\n';
const HALF = THREE.HalfFloatType, NEAR = THREE.NearestFilter, LIN = THREE.LinearFilter;

/** Depth is split: 0..0.5 is the carriage, 0.5..1 the wilderness. */
const DEPTH = /* glsl */`uniform sampler2D tDepth; uniform vec4 uNF; uniform mat4 uInvVPi, uInvVPe;
float viewZ(float d){ bool e=d>=.5; float z=(e?d*2.-1.:d*2.)*2.-1.; vec2 n=e?uNF.zw:uNF.xy; return 2.*n.x*n.y/(n.x+n.y-z*(n.y-n.x)); }
vec3 posAt(vec2 q,float d){ bool e=d>=.5; vec4 c=vec4(q*2.-1.,(e?d*2.-1.:d*2.)*2.-1.,1.); vec4 p=(e?uInvVPe:uInvVPi)*c; return p.xyz/p.w; }`;

export class Pipeline {
  constructor(renderer) {
    this.r = renderer; this.gl = renderer.getContext(); this.cam = new THREE.Camera(); this.quad = new THREE.Mesh(new THREE.BufferGeometry()); this.quad.geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); this.quad.frustumCulled = false; this.scene = new THREE.Scene(); this.scene.add(this.quad);
    this.frame = 0; this.settings = { planar: 0.5, dof: true, half: 0.5, ao: true }; const U = (v) => ({ value: v });
    this.G = { tDepth: U(null), uNF: U(new THREE.Vector4()), uInvVPi: U(new THREE.Matrix4()), uInvVPe: U(new THREE.Matrix4()), uPrevI: U(new THREE.Matrix4()), uPrevE: U(new THREE.Matrix4()), uRes: U(new THREE.Vector2()), uFrame: U(0), uTime: U(0), uCam: U(new THREE.Vector3()) };
    this.makeMaterials();
  }
  mat(frag, uniforms = {}, defines) { return new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, vertexShader: FS_V, fragmentShader: HEAD + frag, uniforms: { ...this.G, ...uniforms }, ...(defines ? { defines } : {}) }); }
  /** Every full-screen material in one scene, so that they can be compiled ahead of time. */
  swatches(but) { const s = new THREE.Scene(); for (const [k, m] of Object.entries(this.M)) if (k !== but) s.add(new THREE.Mesh(this.quad.geometry, m)); return s; }
  pass(material, target, layer = 0, mip = 0) { this.quad.material = material; this.r.setRenderTarget(target, layer, mip); this.r.render(this.scene, this.cam); }
  rt(w, h, o = {}) { return new THREE.WebGLRenderTarget(Math.max(1, Math.round(w)), Math.max(1, Math.round(h)), { type: HALF, format: THREE.RGBAFormat, minFilter: LIN, magFilter: LIN, depthBuffer: false, generateMipmaps: false, ...o }); }

  resize(w, h) {
    if (this.w === w && this.h === h) return; this.w = w; this.h = h; this.G.uRes.value.set(w, h); for (const t of Object.values(this.T ?? {})) (Array.isArray(t) ? t : [t]).forEach((q) => { q.depthTexture?.dispose(); q.dispose(); });
    const depth = () => { const d = new THREE.DepthTexture(w, h, THREE.FloatType); d.minFilter = d.magFilter = NEAR; return d; }, hw = Math.ceil(w / 2), hh = Math.ceil(h / 2), T = this.T = {};
    T.A = this.rt(w, h, { depthBuffer: true, depthTexture: depth() }); // one picture only: with two, some browsers compile every material twice
    T.B = this.rt(w, h, { depthBuffer: true, depthTexture: depth() }); T.copy = this.rt(w, h); T.ao = this.rt(hw, hh, { type: THREE.UnsignedByteType }); T.ao2 = this.rt(hw, hh, { type: THREE.UnsignedByteType }); T.vol = this.rt(hw, hh); T.vol2 = this.rt(hw, hh);
    const pw = Math.ceil(w * this.settings.planar), ph = Math.ceil(h * this.settings.planar); T.planar = [0, 1].map(() => this.rt(pw, ph, { depthBuffer: true, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }));
    T.hist = [0, 1].map(() => this.rt(w, h)); T.vel = this.rt(w, h, { minFilter: NEAR, magFilter: NEAR }); T.mb = this.rt(w, h); T.dof = this.rt(w, h); T.bloom = []; for (let i = 1, a = w, b = h; i <= 7; i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); T.bloom.push(this.rt(a, b)); } T.up = T.bloom.slice(0, -1).map((t) => this.rt(t.width, t.height));
    T.exp = [0, 1].map(() => this.rt(1, 1, { type: THREE.FloatType, minFilter: NEAR, magFilter: NEAR })); this.reset = true;
  }

  makeMaterials() {
    const U = (v) => ({ value: v }); this.M = {};
    this.M.ao = this.mat(/* glsl */`${DEPTH} uniform sampler2D tDither; uniform vec2 uFoc; uniform float uFrame; uniform vec2 uRes;
      vec3 vpos(vec2 q){ float d=texture(tDepth,q).r; float z=viewZ(d); return vec3((q*2.-1.)/uFoc*z,-z); }
      void main(){ float d=texture(tDepth,uv).r; if(d>=.5){ o=vec4(1.); return; } vec2 e=1./uRes, at=(floor(uv*uRes)+.5)*e; vec3 p=vpos(at), r=vpos(at+vec2(e.x,0.))-p, l=p-vpos(at-vec2(e.x,0.)), t=vpos(at+vec2(0.,e.y))-p, b=p-vpos(at-vec2(0.,e.y)); vec3 n=normalize(cross(abs(r.z)<abs(l.z)?r:l,abs(t.z)<abs(b.z)?t:b)); /* the surface, from whichever neighbour is on it */ float dn=texelFetch(tDither,ivec2(gl_FragCoord.xy)&127,0).r; dn=fract(dn+uFrame*.618); float dn2=fract(texelFetch(tDither,ivec2(gl_FragCoord.yx)&127,0).g+uFrame*.755); float occ=0.; const float R=.16; float rp=min(R*uFoc.y/(-p.z)*.5,.12);
        for(int i=0;i<4;i++){ float a=(float(i)+dn)*3.14159/4.; vec2 dir=vec2(cos(a),sin(a))*vec2(uRes.y/uRes.x,1.); for(int s=0;s<2;s++){ float hz=0.; for(int k=0;k<4;k++){ float t=(float(k)+dn2)/4.; t*=t; vec3 q=vpos(at+dir*(s==0?1.:-1.)*(t*rp+1.5/uRes.y))-p; float l=length(q); float c=max(0.,dot(q,n)/l-.10)*smoothstep(R*1.6,R*.4,l); hz=max(hz,c); } occ+=hz; } } float a=1.-occ/8.*1.35; o=vec4(clamp(a,0.,1.)); }`, { tDither: U(null), uFoc: U(new THREE.Vector2()) });
    this.M.blur = this.mat(/* glsl */`${DEPTH} uniform sampler2D tI; uniform vec2 uRes; uniform vec2 uDir; void main(){ float z0=viewZ(texture(tDepth,uv).r); vec4 s=vec4(0.); float w=0.; for(int i=-3;i<=3;i++){ vec2 q=uv+uDir*float(i)*2./uRes; float z=viewZ(texture(tDepth,q).r); float k=exp(-float(i*i)*.16)*exp(-abs(z-z0)/(z0*.02+.01)); s+=texture(tI,q)*k; w+=k; } o=s/w; }`, { tI: U(null), uDir: U(new THREE.Vector2()) });
    this.M.vol = this.mat(/* glsl */`${DEPTH} uniform sampler2D tDither,tMoonZ,tGobo; uniform mat4 uMoonM,uGoboM; uniform vec3 uMoonDir,uMoonCol,uCam; uniform float uMoonOn,uFrame,uTime,uLampLevel; uniform vec4 uAllL[LAMPS],uAllC[LAMPS]; uniform vec4 uCandle[12];
      MISTDECL
      void main(){ float d=texture(tDepth,uv).r; vec3 p=posAt(uv,d); vec3 r=p-uCam; float L=length(r); r/=L; float dn=fract(texelFetch(tDither,ivec2(gl_FragCoord.xy)&127,0).r+uFrame*.618); bool ext=d>=.5; vec3 c=vec3(0.); float T=1.;
        float Lw=ext?min(L,(1.66-abs(uCam.x)*sign(uCam.x*r.x))/max(abs(r.x),1e-3)):L; Lw=min(Lw,14.);
        if(uMoonOn>.01){ float ph=.35+1.9*pow(max(dot(r,uMoonDir),0.),5.)+.25*pow(max(-dot(r,uMoonDir),0.),2.); const int S=22; float dt=Lw/float(S); float a=0.; for(int i=0;i<S;i++){ vec3 q=uCam+r*(float(i)+dn)*dt; vec4 m=uMoonM*vec4(q,1.); vec2 k=m.xy*.5+.5; float z=m.z*.5+.5; float s=step(z-.0008,texture(tMoonZ,k).r); vec4 g=uGoboM*vec4(q,1.); s*=mix(1.,.2,textureLod(tGobo,g.xy*.5+.5,2.5).r); float den=.8+.4*sin(q.x*3.+uTime*.13+sin(q.z*2.1-uTime*.09)*2.)*sin(q.y*4.1-uTime*.07); a+=s*den; } c+=uMoonCol*ph*a*dt*.030; }
        for(int i=0;i<LAMPS;i++){ vec3 q=uAllL[i].xyz-uCam; float t=dot(q,r); float h=sqrt(max(dot(q,q)-t*t,uAllL[i].w*uAllL[i].w*1.6)); c+=uAllC[i].rgb*(atan((Lw-t)/h)+atan(t/h))/h*.00085*uLampLevel; }
        for(int i=0;i<12;i++){ vec3 q=uCandle[i].xyz+vec3(0.,.012,0.)-uCam; float t=dot(q,r); float h=sqrt(max(dot(q,q)-t*t,.0004)); float near=max(t,.2); c+=vec3(1.,.45,.13)*uCandle[i].w*(atan((Lw-t)/h)+atan(t/h))/h*.00011*min(1.,near); }
        if(ext){ vec4 m=mist(uCam+r*Lw,r,L-Lw,dn); T=m.a; c+=m.rgb; }
        o=vec4(c,T); }`, {});
    this.M.comp = this.mat(/* glsl */`${DEPTH} uniform sampler2D tI,tAO,tVol; uniform vec2 uRes; uniform float uAO; void main(){ vec4 c=texture(tI,uv); float d=texture(tDepth,uv).r,z0=viewZ(d); vec4 v=vec4(0.); float a=0.,w=0.; vec2 e=2./uRes; for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 q=uv+vec2(x,y)*e*.75; float dq=texture(tDepth,q).r; float k=exp(-abs(viewZ(dq)-z0)/(z0*.03+.01))*((dq>=.5)==(d>=.5)?1.:.001)*(x==0&&y==0?1.6:1.)+1e-5; v+=texture(tVol,q)*k; a+=texture(tAO,q).r*k; w+=k; } v/=w; a/=w; float l=dot(c.rgb,vec3(.3,.6,.1)); a=d<.5?mix(1.,a,uAO*smoothstep(2.4,.5,l)):1.; vec3 ao=pow(vec3(a),vec3(.92,1.06,1.10)); o=vec4(c.rgb*ao*v.a+v.rgb,1.); }`, { tI: U(null), tAO: U(null), tVol: U(null), uAO: U(0.85) });
    this.M.taa = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, vertexShader: FS_V, uniforms: { ...this.G, tI: U(null), tH: U(null), uReset: U(0), uJit: U(new THREE.Vector2()) }, fragmentShader: `precision highp float; precision highp sampler2D; in vec2 uv; layout(location=0) out vec4 o; ${DEPTH} uniform sampler2D tI,tH; uniform mat4 uPrevI,uPrevE; uniform vec2 uRes,uJit; uniform float uReset;
      vec3 Y(vec3 c){ c=c/(1.+max(c.r,max(c.g,c.b))); return vec3(dot(c,vec3(.25,.5,.25)),dot(c,vec3(.5,0.,-.5)),dot(c,vec3(-.25,.5,-.25))); } vec3 iY(vec3 c){ vec3 r=vec3(c.x+c.y-c.z,c.x+c.z,c.x-c.y-c.z); return r/max(1.-max(r.r,max(r.g,r.b)),.004); }
      vec4 cat(sampler2D t, vec2 q){ vec2 p=q*uRes, c=floor(p-.5)+.5, f=p-c; vec2 w0=f*(-.5+f*(1.-.5*f)), w1=1.+f*f*(-2.5+1.5*f), w2=f*(.5+f*(2.-1.5*f)), w3=f*f*(-.5+.5*f); vec2 w12=w1+w2, a=(c-1.)/uRes, b=(c+w2/w12)/uRes, d=(c+2.)/uRes; vec4 r=texture(t,vec2(b.x,a.y))*w12.x*w0.y+texture(t,vec2(a.x,b.y))*w0.x*w12.y+texture(t,b)*w12.x*w12.y+texture(t,vec2(d.x,b.y))*w3.x*w12.y+texture(t,vec2(b.x,d.y))*w12.x*w3.y; return max(r/(w12.x*w0.y+w0.x*w12.y+w12.x*w12.y+w3.x*w12.y+w12.x*w3.y),0.); }
      void main(){ vec2 e=1./uRes; float d=1.; vec2 bq=uv; for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 q=uv+vec2(x,y)*e; float z=texture(tDepth,q).r; if(z<d){d=z;bq=q;} }
        vec3 P=posAt(bq,d); vec4 pc=(d>=.5?uPrevE:uPrevI)*vec4(P,1.); vec2 pq=pc.xy/pc.w*.5+.5; vec2 v=bq-pq; vec2 h=uv-v;
        vec3 m=vec3(0.),m2=vec3(0.),cur=vec3(0.); float W=0.; for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec3 c=Y(texture(tI,uv+vec2(x,y)*e).rgb); m+=c; m2+=c*c; vec2 of=vec2(x,y)-uJit; float k=exp(-dot(of,of)*2.1); cur+=c*k; W+=k; } cur/=W; m/=9.; vec3 s=sqrt(max(m2/9.-m*m,0.)); float sp=length(v*uRes); float calm=1.-clamp(sp*.45,0.,1.); float g=d>=.5?mix(1.05,1.9,calm):mix(1.35,2.6,calm); vec3 lo=m-s*g,hi=m+s*g;
        vec3 H=Y(cat(tH,h).rgb); vec3 ce=.5*(lo+hi),ex=.5*(hi-lo)+1e-4,dv=H-ce,u=abs(dv/ex); float mx=max(u.x,max(u.y,u.z)); if(mx>1.) H=ce+dv/mx; float a=d>=.5?mix(.08,.16,clamp(sp*.08,0.,1.)):mix(.045,.12,clamp(sp*.15,0.,1.)); if(uReset>.5||any(lessThan(h,vec2(0.)))||any(greaterThan(h,vec2(1.)))) a=1.; o=vec4(iY(mix(H,cur,a)),1.); }` });
    this.M.vel = this.mat(`${DEPTH} uniform mat4 uPrevI,uPrevE; void main(){ float d=texture(tDepth,uv).r; vec3 P=posAt(uv,d); vec4 p=(d>=.5?uPrevE:uPrevI)*vec4(P,1.); o=vec4(uv-(p.xy/p.w*.5+.5),viewZ(d),d>=.5?1.:0.); }`);
    this.M.mb = this.mat(`uniform sampler2D tI,tV,tDither; uniform vec2 uRes; uniform float uShut,uFrame; void main(){ vec4 v=texture(tV,uv); vec2 s=v.xy*uShut; float l=length(s*uRes); vec3 c=texture(tI,uv).rgb; if(l<1.){o=vec4(c,1.);return;} s*=min(1.,48./l); float dn=fract(texelFetch(tDither,ivec2(gl_FragCoord.xy)&127,0).g+uFrame*.618)-.5; vec3 a=vec3(0.); float w=0.; for(int i=0;i<12;i++){ vec2 q=uv+s*((float(i)+.5+dn*.9)/12.-.5); vec4 k=texture(tV,q); float ok=k.a==v.a?1.:0.; if(v.a>.5) ok*=clamp(1.+(k.z-v.z*.3)/v.z,.05,1.); vec3 x=texture(tI,q).rgb; a+=x*ok; w+=ok; } o=vec4(w>0.?a/w:c,1.); }`, { tI: U(null), tV: U(null), tDither: U(null), uShut: U(0.5) });
    this.M.dof = this.mat(`uniform sampler2D tI,tV,tDither; uniform vec2 uRes; uniform vec3 uFocus; uniform float uFrame; float coc(float z){ return clamp(uFocus.y*(1./uFocus.x-1./max(z,.02)),-uFocus.z,uFocus.z); } void main(){ float z=texture(tV,uv).z, c0=coc(z); vec3 c=texture(tI,uv).rgb; vec3 s=c; float w=1.; float R=uFocus.z*uRes.y; if(R<.7){o=vec4(c,1.);return;} for(int i=1;i<44;i++){ float r=sqrt(float(i)/44.)*uFocus.z, a=float(i)*2.39996; vec2 of=vec2(cos(a)*uRes.y/uRes.x,sin(a))*r; vec2 q=uv+of; float zi=texture(tV,q).z, ci=coc(zi); float k=ci<0.?-ci:min(abs(ci),abs(c0)); if(zi<z) k=abs(ci); float m=smoothstep(r-1.6/uRes.y,r+.6/uRes.y,k); vec3 x=texture(tI,q).rgb; float b=1.+.35*min(dot(x,vec3(.3,.6,.1)),6.); s+=x*m*b; w+=m*b; } o=vec4(s/w,1.); }`, { tI: U(null), tV: U(null), tDither: U(null), uFocus: U(new THREE.Vector3(2, 0.004, 0.006)) });
    this.M.down = this.mat(`uniform sampler2D tI; uniform vec2 uPx; uniform float uFirst; vec3 S(vec2 q){ return min(texture(tI,uv+q*uPx).rgb,vec3(24.)); } void main(){ vec3 a=S(vec2(-1.,-1.)),b=S(vec2(1.,-1.)),c=S(vec2(-1.,1.)),d=S(vec2(1.,1.)); vec3 r=(a+b+c+d)*.125; r+=S(vec2(0.))*.125; r+=(S(vec2(-2.,-2.))+S(vec2(2.,-2.))+S(vec2(-2.,2.))+S(vec2(2.,2.)))*.03125; r+=(S(vec2(0.,-2.))+S(vec2(-2.,0.))+S(vec2(2.,0.))+S(vec2(0.,2.)))*.0625; if(uFirst>.5){ float l=dot(r,vec3(.3,.6,.1)); r*=smoothstep(.0,1.2,l)*.85+.15; } o=vec4(r,1.); }`, { tI: U(null), uPx: U(new THREE.Vector2()), uFirst: U(0) });
    this.M.up = this.mat(`uniform sampler2D tI,tB; uniform vec2 uPx; uniform float uK; void main(){ vec3 s=texture(tB,uv).rgb*4.; s+=(texture(tB,uv+uPx*vec2(1.,0.)).rgb+texture(tB,uv-uPx*vec2(1.,0.)).rgb+texture(tB,uv+uPx*vec2(0.,1.)).rgb+texture(tB,uv-uPx*vec2(0.,1.)).rgb)*2.; s+=texture(tB,uv+uPx).rgb+texture(tB,uv-uPx).rgb+texture(tB,uv+uPx*vec2(1.,-1.)).rgb+texture(tB,uv+uPx*vec2(-1.,1.)).rgb; o=vec4(mix(texture(tI,uv).rgb,s/16.,uK),1.); }`, { tI: U(null), tB: U(null), uPx: U(new THREE.Vector2()), uK: U(0.6) });
    this.M.exp = this.mat(`uniform sampler2D tI,tP; uniform float uDt,uReset; void main(){ float s=0.,w=0.; for(int y=0;y<8;y++)for(int x=0;x<12;x++){ vec2 q=(vec2(x,y)+.5)/vec2(12.,8.); vec2 c=q-vec2(.5,.48); float k=exp(-dot(c,c)*3.5); float l=dot(textureLod(tI,q,0.).rgb,vec3(.3,.6,.1)); s+=log(max(l,.004))*k; w+=k; } float e=exp(s/w), p=texture(tP,vec2(.5)).r; e=(uReset>.5||!(p>0.))?e:mix(p,e,1.-exp(-uDt*.9)); o=vec4(e); }`, { tI: U(null), tP: U(null), uDt: U(0.016), uReset: U(0) });
    this.M.out = this.mat(/* glsl */`uniform sampler2D tI,tB,tE,tFade,tDither; uniform vec2 uRes; uniform float uTime,uExp,uBloom,uFade,uDark; 
      vec3 agx(vec3 v){ const mat3 A=mat3(.842479062253094,.0423282422610123,.0423756549057051,.0784335999999992,.878468636469772,.0784336,.0792237451477643,.0791661274605434,.879142973793104); v=A*max(v,1e-6); v=clamp((log2(v)+11.6)/(3.9+11.6),0.,1.); vec3 x2=v*v,x4=x2*x2; return 15.5*x4*x2-40.14*x4*v+31.96*x4-6.868*x2*v+.4298*x2+.1191*v-.00232; }
      vec3 agxI(vec3 v){ const mat3 A=mat3(1.19687900512017,-.0528968517574562,-.0529716355144438,-.0980208811401368,1.15190312990417,-.0980434501171241,-.0990297440797205,-.0989611768448433,1.15107367264116); return A*v; }
      void main(){ vec2 c=uv-.5; vec2 lens=c*uRes/max(uRes.x,uRes.y)*vec2(1.,1.25); float r2=dot(lens,lens); vec2 ca=c*r2*.0045; vec3 x; x.r=texture(tI,uv-ca).r; x.g=texture(tI,uv).g; x.b=texture(tI,uv+ca).b;
        { vec2 e1=1./uRes; vec3 nb=(texture(tI,uv+vec2(e1.x,0.)).rgb+texture(tI,uv-vec2(e1.x,0.)).rgb+texture(tI,uv+vec2(0.,e1.y)).rgb+texture(tI,uv-vec2(0.,e1.y)).rgb)*.25; vec3 hi=min(x-nb,x*.35); x=max(x+clamp(hi,-x*.3,x*.3)*.55,0.); } vec3 b=texture(tB,uv).rgb; x=mix(x,b*vec3(1.04,.99,.95),uBloom); float e=texture(tE,vec2(.5)).r; float ex=uExp*clamp(pow(.13/max(e,.01),.42),.72,1.75); x*=ex; x*=1.-.62*smoothstep(.10,.62,r2*1.35);
        float l=dot(x,vec3(.3,.6,.1)); x=mix(vec3(l),x,1.10); vec3 y=agx(x);
        // Look: cool shadows, rose-gold highlights, a little density in the middle.
        float ly=dot(y,vec3(.2126,.7152,.0722)); vec3 sh=vec3(.945,.995,1.085), hi=vec3(1.035,1.0,.94); y*=mix(sh,hi,smoothstep(.08,.62,ly)); y=pow(max(y,0.),vec3(1.10)); ly=dot(y,vec3(.2126,.7152,.0722)); y=ly+(y-ly)*1.24; y=agxI(y); y=clamp(y,0.,1.); y+=vec3(.0035,.0045,.0085)*(1.-y);
        ivec2 n=ivec2(gl_FragCoord.xy)+ivec2(vec2(37.,17.)*floor(uTime*24.)); vec2 g=texelFetch(tDither,n&127,0).ba; vec2 g2=texelFetch(tDither,(n/2+53)&127,0).ab; float gr=(g.x+g.y-1.)*.65+(g2.x+g2.y-1.)*.35; float gl=dot(y,vec3(.33)); y+=gr*.030*(.35+gl)*(1.-gl*.8);
        if(uFade>0.) y=mix(y,texture(tFade,uv).rgb,uFade); y*=1.-uDark; o=vec4(y+(texelFetch(tDither,ivec2(gl_FragCoord.xy)&127,0).r-.5)/255.,1.); }`, { tI: U(null), tB: U(null), tE: U(null), tFade: U(null), tDither: U(null), uExp: U(1), uBloom: U(0.09), uFade: U(0), uDark: U(0) });
  }

  /** Give the volumetric pass its mist and share the interior's uniforms. */
  bind(interior, world, tex) {
    this.in = interior; this.world = world; const I = interior.U; this.M.vol.fragmentShader = this.M.vol.fragmentShader.replace('MISTDECL', world.mistGLSL).replaceAll('LAMPS', String(interior.car.lights.length)); Object.assign(this.M.vol.uniforms, { tMoonZ: I.tMoonZ, tGobo: I.tGobo, uMoonM: I.uMoonM, uGoboM: I.uGoboM, uMoonDir: I.uMoonDir, uMoonCol: I.uMoonCol, uMoonOn: I.uMoonOn, uAllL: I.uAllL, uAllC: I.uAllC, uCandle: I.uCandle, uLampLevel: I.uLampLevel, tDither: I.tDither, ...world.mistUniforms });
    for (const m of ['ao', 'mb', 'dof', 'out']) this.M[m].uniforms.tDither = { value: tex.dither };
    // Moon shadow: the carriage seen from the moon. Gobo: the passing forest seen from the moon.
    const z = new THREE.DepthTexture(2560, 1280, THREE.FloatType); z.minFilter = z.magFilter = NEAR; this.moonRT = new THREE.WebGLRenderTarget(2560, 1280, { depthTexture: z, depthBuffer: true, type: THREE.UnsignedByteType }); this.moonCam = new THREE.OrthographicCamera(-7.5, 7.5, 3.75, -3.75, 0, 24); I.tMoonZ.value = z;
    this.goboRT = new THREE.WebGLRenderTarget(1024, 512, { type: THREE.UnsignedByteType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: LIN, depthBuffer: false }); this.goboCam = new THREE.OrthographicCamera(-9, 9, 4.5, -4.5, 0, 160); I.tGobo.value = this.goboRT.texture;
  }

  depthRange(a, b) { this.gl.depthRange(a, b); }

  moon() {
    const I = this.in.U; if (I.uMoonOn.value < 0.01) return; const d = I.uMoonDir.value, aim = (c, dist) => { c.position.copy(d).multiplyScalar(dist).add(new THREE.Vector3(0, 1.3, 0)); c.up.set(0, 1, 0); c.lookAt(0, 1.3, 0); c.updateMatrixWorld(); c.matrixWorldInverse.copy(c.matrixWorld).invert(); };
    aim(this.moonCam, 12); const r = this.r; r.setRenderTarget(this.moonRT); r.clear(true, true, false); r.render(this.in.casters, this.moonCam); I.uMoonM.value.multiplyMatrices(this.moonCam.projectionMatrix, this.moonCam.matrixWorldInverse);
    aim(this.goboCam, 162); r.setRenderTarget(this.goboRT); r.setClearColor(0, 1); r.clear(true, false, false); this.world.renderGobo(r, this.goboCam); I.uGoboM.value.multiplyMatrices(this.goboCam.projectionMatrix, this.goboCam.matrixWorldInverse);
  }

  /** Mirror the room in the window glass. */
  planar(cam) {
    const I = this.in.U, X = 1.678; I.uPlanarOn.value.set(0, 0); const fr = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); const saved = I.uCam.value.clone();
    for (const h of this.in.reflectHide) h.visible = false; this.in.panes.visible = false;
    [-1, 1].forEach((s, i) => { const box = new THREE.Box3(new THREE.Vector3(s * X - 0.02, 0.86, -5.2), new THREE.Vector3(s * X + 0.02, 1.74, 5.2)); if (!fr.intersectsBox(box)) return; I.uPlanarOn.value.setComponent(i, 1);
      const m = this.mirror ??= new THREE.PerspectiveCamera(); m.matrixAutoUpdate = false; m.projectionMatrix.copy(cam.projectionMatrix); m.projectionMatrixInverse.copy(cam.projectionMatrixInverse); // reflect x about the pane, then flip the image back so the camera stays right-handed
      const R = new THREE.Matrix4().makeScale(-1, 1, 1).setPosition(2 * s * X, 0, 0), F = new THREE.Matrix4().makeScale(-1, 1, 1); m.matrixWorld.copy(R).multiply(cam.matrixWorld).multiply(F); m.matrixWorldInverse.copy(m.matrixWorld).invert(); m.projectionMatrix.elements[8] *= -1; m.projectionMatrixInverse.copy(m.projectionMatrix).invert(); m.matrixWorldAutoUpdate = false;
      I.uCam.value.set(2 * s * X - saved.x, saved.y, saved.z); this.r.setRenderTarget(this.T.planar[i]); this.r.setClearColor(0x02040a, 1); this.r.clear(true, true, false); this.r.render(this.in.opaque, m); });
    I.uCam.value.copy(saved); for (const h of this.in.reflectHide) h.visible = true; this.in.panes.visible = true; I.tPlanarL.value = this.T.planar[0].texture; I.tPlanarR.value = this.T.planar[1].texture;
  }

  render(cam, camE, { dt, time, focus, aperture, exposure = 1, fade = 0, dark = 0, shutter = 0.5 }) {
    const { r, gl, T, G, M } = this, I = this.in.U, w = this.w, h = this.h, f = this.frame++; G.uFrame.value = I.uFrame.value = f % 1024; G.uTime.value = time; I.uRes.value.set(w, h); I.uPx.value = h * cam.projectionMatrix.elements[5];
    I.uCam.value.setFromMatrixPosition(cam.matrixWorld); G.uCam.value.copy(I.uCam.value); I.viewMat.value.copy(cam.matrixWorldInverse); r.autoClear = false;
    this.moon(); this.planar(cam);
    // Sub-pixel jitter for temporal antialiasing.
    const hal = (i, b) => { let q = 0, k = 1; while (i > 0) { k /= b; q += k * (i % b); i = Math.floor(i / b); } return q; }, jx = hal((f % 16) + 1, 2) - 0.5, jy = hal((f % 16) + 1, 3) - 0.5; const VPi = new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse), VPe = new THREE.Matrix4().multiplyMatrices(camE.projectionMatrix, camE.matrixWorldInverse);
    G.uInvVPi.value.copy(VPi).invert(); G.uInvVPe.value.copy(VPe).invert(); G.uNF.value.set(cam.near, cam.far, camE.near, camE.far); const W2C = this.world.W2C, C2W = W2C.clone().invert(), prevE = this.pVPe ? this.pVPe.clone().multiply(this.pW2C).multiply(C2W) : VPe; G.uPrevI.value.copy(this.pVPi ?? VPi); G.uPrevE.value.copy(prevE); this.pVPi = VPi; this.pVPe = VPe; this.pW2C = W2C.clone();
    const base = [cam.projectionMatrix.clone(), camE.projectionMatrix.clone()]; for (const c of [cam, camE]) { c.projectionMatrix.elements[8] += (2 * jx) / w; c.projectionMatrix.elements[9] += (2 * jy) / h; c.projectionMatrixInverse.copy(c.projectionMatrix).invert(); }

    r.setRenderTarget(T.A); r.setClearColor(0, 1); r.clear(true, true, false); this.depthRange(0, 0.5); r.render(this.in.opaque, cam); this.depthRange(0.5, 1); this.world.render(r, camE); this.depthRange(0, 1);
    G.tDepth.value = T.A.depthTexture; const pr = cam.projectionMatrix.elements;
    M.ao.uniforms.uFoc.value.set(pr[0], pr[5]); this.pass(M.ao, T.ao); M.blur.uniforms.tI.value = T.ao.texture; M.blur.uniforms.uDir.value.set(1, 0); this.pass(M.blur, T.ao2); M.blur.uniforms.tI.value = T.ao2.texture; M.blur.uniforms.uDir.value.set(0, 1); this.pass(M.blur, T.ao);
    this.pass(M.vol, T.vol); M.blur.uniforms.tI.value = T.vol.texture; M.blur.uniforms.uDir.value.set(1, 0); this.pass(M.blur, T.vol2); M.blur.uniforms.tI.value = T.vol2.texture; M.blur.uniforms.uDir.value.set(0, 1); this.pass(M.blur, T.vol);
    M.comp.uniforms.tI.value = T.A.texture; M.comp.uniforms.tAO.value = T.ao.texture; M.comp.uniforms.tVol.value = T.vol.texture; r.setRenderTarget(T.B); r.clear(true, true, false); this.pass(M.comp, T.B);
    const fb = (t) => r.properties.get(t).__webglFramebuffer; gl.bindFramebuffer(gl.READ_FRAMEBUFFER, fb(T.A)); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, fb(T.B)); gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.DEPTH_BUFFER_BIT, gl.NEAREST); r.resetState(); r.setRenderTarget(null);
    r.setRenderTarget(T.B); this.depthRange(0.5, 1); this.world.renderParticles(r, camE); this.depthRange(0, 0.5); r.render(this.in.panes, cam); this.depthRange(0, 1);
    this.copy ??= this.mat('uniform sampler2D tI; void main(){ o=texture(tI,uv); }', { tI: { value: null } }); this.copy.uniforms.tI.value = T.B.texture; this.pass(this.copy, T.copy); I.tScene.value = T.copy.texture; r.setRenderTarget(T.B); this.depthRange(0, 0.5); r.render(this.in.glass, cam); I.tSoftZ.value = T.A.depthTexture; I.uSoft.value.set(cam.near, cam.far, 0, 0); r.render(this.in.fx, cam); this.depthRange(0, 1);
    cam.projectionMatrix.copy(base[0]); camE.projectionMatrix.copy(base[1]); for (const c of [cam, camE]) c.projectionMatrixInverse.copy(c.projectionMatrix).invert();

    const [H0, H1] = f % 2 ? T.hist : [T.hist[1], T.hist[0]], u = M.taa.uniforms; u.tI.value = T.B.texture; u.tH.value = H0.texture; u.uReset.value = this.reset ? 1 : 0; u.uJit.value.set(-jx, -jy); this.pass(M.taa, H1); this.pass(M.vel, T.vel);
    M.mb.uniforms.tI.value = H1.texture; M.mb.uniforms.tV.value = T.vel.texture; M.mb.uniforms.uShut.value = this.reset ? 0 : shutter * Math.min(2, 0.0166 / Math.max(dt, 0.004)) ; this.pass(M.mb, T.mb); let img = T.mb;
    if (this.settings.dof) { M.dof.uniforms.tI.value = img.texture; M.dof.uniforms.tV.value = T.vel.texture; M.dof.uniforms.uFocus.value.set(focus, aperture * cam.projectionMatrix.elements[5], Math.min(0.012, aperture * 2.2)); this.pass(M.dof, T.dof); img = T.dof; }
    let src = img; T.bloom.forEach((t, i) => { M.down.uniforms.tI.value = src.texture; M.down.uniforms.uPx.value.set(1 / src.width, 1 / src.height); M.down.uniforms.uFirst.value = i === 0 ? 1 : 0; this.pass(M.down, t); src = t; }); for (let i = T.bloom.length - 2; i >= 0; i--) { M.up.uniforms.tI.value = T.bloom[i].texture; M.up.uniforms.tB.value = src.texture; M.up.uniforms.uPx.value.set(1 / src.width, 1 / src.height); M.up.uniforms.uK.value = [0.62, 0.62, 0.6, 0.58, 0.52, 0.42][i]; this.pass(M.up, T.up[i]); src = T.up[i]; }
    const [E0, E1] = f % 2 ? T.exp : [T.exp[1], T.exp[0]]; M.exp.uniforms.tI.value = T.bloom[3].texture; M.exp.uniforms.tP.value = E0.texture; M.exp.uniforms.uDt.value = dt; M.exp.uniforms.uReset.value = this.reset ? 1 : 0; this.pass(M.exp, E1);
    const O = M.out.uniforms; O.tI.value = img.texture; O.tB.value = src.texture; O.tE.value = E1.texture; O.uExp.value = exposure; O.uFade.value = this.still ? fade : 0; O.tFade.value = this.still?.texture ?? null; O.uDark.value = dark; this.pass(M.out, null); this.reset = false; this.last = [img, src, E1];
  }

  /** Keep the current picture so that the next shot can dissolve out of it. */
  hold() { if (!this.last) return; if (!this.still || this.still.width !== this.w) { this.still?.dispose(); this.still = this.rt(this.w, this.h, { type: THREE.UnsignedByteType }); } const O = this.M.out.uniforms, f = O.uFade.value; O.uFade.value = 0; O.tFade.value = null; this.pass(this.M.out, this.still); O.uFade.value = f; this.reset = true; }
}

/** Reflection probes: the finished carriage, photographed from seventeen places and blurred by roughness. */
export function bakeProbes(renderer, interior) {
  const at = []; for (let b = 0; b < 5; b++) for (const x of [-0.98, 0, 0.98]) at.push([x, x === 0 ? 1.55 : 1.22, (b - 2) * 2.2]); at.push([0, 1.55, -6], [0, 1.55, 6]);
  const cube = new THREE.WebGLCubeRenderTarget(256, { type: HALF, format: THREE.RGBAFormat, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: LIN, depthBuffer: true }), cam = new THREE.CubeCamera(0.05, 40, cube); const arr = new THREE.WebGLArrayRenderTarget(392, 260, 17, { type: HALF, format: THREE.RGBAFormat, minFilter: LIN, magFilter: LIN, depthBuffer: false, generateMipmaps: false });
  const quad = new THREE.Mesh(new THREE.BufferGeometry()); quad.geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); quad.frustumCulled = false; const sc = new THREE.Scene(); sc.add(quad); const oc = new THREE.Camera();
  quad.material = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, uniforms: { tC: { value: cube.texture } }, vertexShader: FS_V, fragmentShader: /* glsl */`precision highp float; precision highp int; in vec2 uv; out vec4 o; uniform samplerCube tC;
    vec3 octD(vec2 q){ q=q*2.-1.; vec3 d=vec3(q.x,1.-abs(q.x)-abs(q.y),q.y); if(d.y<0.){ vec2 s=vec2(d.x>=0.?1.:-1.,d.z>=0.?1.:-1.); d.xz=(1.-abs(d.zx))*s; } return normalize(d); }
    vec2 wrap(vec2 q){ if(q.x<0.) q=vec2(-q.x,1.-q.y); if(q.x>1.) q=vec2(2.-q.x,1.-q.y); if(q.y<0.) q=vec2(1.-q.x,-q.y); if(q.y>1.) q=vec2(1.-q.x,2.-q.y); return q; }
    void main(){ vec2 p=gl_FragCoord.xy; vec2 at; float n; int l; if(p.x<260.){at=vec2(0.);n=256.;l=0;} else if(p.y<132.){at=vec2(260.,0.);n=128.;l=1;} else if(p.y<200.){at=vec2(260.,132.);n=64.;l=2;} else if(p.x<296.){at=vec2(260.,200.);n=32.;l=3;} else {at=vec2(296.,200.);n=32.;l=4;} vec2 q=wrap((p-at-2.)/n); vec3 N=octD(clamp(q,0.,1.)); N.x=-N.x; if(l==0){ o=textureLod(tC,N,0.); return; }
      float r=pow((float(l)+.9)/4.9,2.), a=max(r*r,.003); vec3 up=abs(N.y)<.99?vec3(0.,1.,0.):vec3(1.,0.,0.), T=normalize(cross(up,N)), B=cross(N,T); vec4 s=vec4(0.); float w=0.; for(int i=0;i<160;i++){ vec2 x=vec2((float(i)+.5)/160.,fract(float(i)*.61803399)); float ph=6.2831853*x.y, ct=sqrt((1.-x.x)/(1.+(a*a-1.)*x.x)), st=sqrt(1.-ct*ct); vec3 H=T*cos(ph)*st+B*sin(ph)*st+N*ct; vec3 L=2.*dot(N,H)*H-N; float nl=dot(N,L); if(nl>0.){ float d=ct*ct*(a*a-1.)+1.; float D=a*a/(3.14159*d*d); float pdf=D*.25+1e-4; float lod=.5*log2(6.*256.*256./(4.*3.14159*160.*pdf))+.6; s+=min(textureLod(tC,L,max(lod,0.)),vec4(12.))*nl; w+=nl; } } o=s/w; }` });
  const I = interior.U; I.uMoonOn.value = 0; const keep = I.uCam.value.clone();
  const windowMask = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, vertexShader: 'in vec3 position; uniform mat4 viewMatrix,projectionMatrix; void main(){ gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }', fragmentShader: 'precision mediump float; out vec4 o; void main(){ o=vec4(0.); }' }); void windowMask;
  for (const h of interior.probeHide) h.visible = false; renderer.setClearColor(0, 1); renderer.autoClear = true;
  for (let bounce = 0; bounce < 2; bounce++) { I.uEnvOn.value = bounce; at.forEach((p, i) => { cam.position.set(...p); cam.updateMatrixWorld(); I.uCam.value.set(...p); cam.update(renderer, interior.opaque); quad.material.uniforms.tC.value = cube.texture; renderer.setRenderTarget(bounce ? arr2 : arr, i); renderer.render(sc, oc); }); if (bounce === 0) { I.tEnv.value = arr.texture; var arr2 = new THREE.WebGLArrayRenderTarget(392, 260, 17, { type: HALF, format: THREE.RGBAFormat, minFilter: LIN, magFilter: LIN, depthBuffer: false, generateMipmaps: false }); } }
  I.tEnv.value = arr2.texture; I.uEnvOn.value = 1; arr.dispose(); cube.dispose(); for (const h of interior.probeHide) h.visible = true; I.uCam.value.copy(keep); renderer.autoClear = false; renderer.setRenderTarget(null);
}
