// Lighting and shading for everything inside the carriage.
import * as THREE from 'three';
import { SURFACE, EMITTERS } from './surfaces.js';
import { UNBAKED } from '../carriage/index.js';
import { LIGHT_SCALE } from './lightscale.js';
import { noise1 } from '../geo/rng.js';
import { Rattle, ITEM_ROWS } from '../world/ride.js';
import { Drapery, DRAPE } from '../world/drapery.js';
import { Steam, Flurry, MOTES, STEAM_V, STEAM_F, FLURRY_V, FLURRY_F } from './steam.js';
import { nearLamps, NEAR } from '../carriage/lamps.js';

/** Everything that can move: things on tables, the drink in them, and the curtains. The shadows use it too. */
const MOVES = /* glsl */`
#ifdef LOOSE
in vec4 aMove; uniform sampler2D tLoose; vec4 rip; vec2 hold;
vec3 turn(vec4 q, vec3 v){ return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v); }
void loose(inout vec3 p, inout vec3 n){ rip=vec4(0.); hold=vec2(0.); vec3 rest=p;
  if(aMove.y>.5){ int i=int(aMove.y+.5); vec4 o=texelFetch(tLoose,ivec2(i,0),0),a=texelFetch(tLoose,ivec2(i,1),0); vec2 d=p.xz-o.xz; float top=smoothstep(o.y-.005,o.y-.0015,p.y); p.y+=top*dot(a.xy,d); n=normalize(n-top*vec3(a.x,0.,a.y)*step(.5,n.y)); rip=vec4(d/o.w,a.zw); }
  if(aMove.x>.5){ int i=int(aMove.x+.5); vec4 q=texelFetch(tLoose,ivec2(i,3),0),t=texelFetch(tLoose,ivec2(i,4),0),a=texelFetch(tLoose,ivec2(i,1),0),b=texelFetch(tLoose,ivec2(i,2),0); p=turn(q,p)+t.xyz; n=turn(q,n); hold=vec2(t.w,b.x);
    vec3 d=p-texelFetch(tLoose,ivec2(i,0),0).xyz; float f=aMove.z/255.; p+=vec3(-a.x*d.y+a.w*d.z,a.x*d.x+a.y*d.z+a.z,-a.y*d.y-a.w*d.x); n=normalize(n+vec3(-a.x*n.y+a.w*n.z,a.x*n.x+a.y*n.z,-a.y*n.y-a.w*n.x)); p.xz+=b.zw*f*f*(1.+.35*sin(rest.x*61.+rest.z*47.)); } }
#endif
#ifdef DRAPED
${DRAPE}
#endif
`;

const VERT = /* glsl */`precision highp float; precision highp int;
in vec3 position; in vec3 normal; in vec2 uv; in vec4 color;
#ifdef BAKED
in vec4 aA; in vec4 aD; in vec4 aC; in vec4 aS0,aS1,aS2;
#endif
uniform vec3 uNear[12]; uniform vec3 uRest;
#ifdef LIGHTMAP
in vec2 lm; out vec2 vLm;
#endif
${MOVES}
#ifdef LOOSE
out vec4 vRip; out vec2 vHold; out vec3 vQ;
#endif
#ifdef EMITTER
uniform vec4 uAllL[LAMPS]; uniform vec4 uLev[LAMPS]; out vec3 vLev;
#endif
uniform vec3 uJolt;
uniform mat4 viewMatrix, projectionMatrix; uniform float uTime; uniform vec4 uCandle[12]; uniform vec3 uSwayAcc; uniform vec4 uSwingX,uSwingZ;
out vec3 vP, vN; out vec2 vUv; out vec4 vCol; out vec4 vA; out vec3 vD; out vec2 vC; out float vF;
void main(){ vec3 p=position; vec3 n=normal;
#ifdef EMITTER
  float best=9e9; vLev=vec3(1.); for(int i=0;i<LAMPS;i++){ vec3 d=uAllL[i].xyz-p; float e=dot(d,d)+(uLev[i].a<.5?1e6:0.); if(e<best){ best=e; vLev=uLev[i].rgb; } }
#endif
#ifdef DRAPED
  drape(p,n);
#endif
  if(abs(p.x)<.24&&p.y>2.3&&p.y<2.9){ float k=(p.z+3.3)/2.2; float r=floor(k+.5); if(abs(k-r)<.11&&r>=0.&&r<=3.){ int i=int(r); float d=2.9-p.y; p.x+=uSwingX[i]*d; p.z+=uSwingZ[i]*d; } }
#ifdef M_glassbead
  { float k=uTime*19.+p.x*31.+p.z*43.; p.xz-=uJolt.xz*1.1; p.xz+=vec2(sin(k),cos(k*1.13))*uJolt.y*.32; }
#endif
#ifdef LOOSE
  vQ=p; loose(p,n); vRip=rip; vHold=hold;
#endif
  vP=p; vN=n; vUv=uv; vCol=color; vA=vec4(0.); vD=vec3(0.); vC=vec2(0.);
#ifdef BAKED
  { vec4 a=aS0*aS0*aS0,b=aS1*aS1*aS1,c=aS2*aS2*aS2; float all=dot(a+b+c,vec4(1.)); vec3 k=a.x*uNear[0]+a.y*uNear[1]+a.z*uNear[2]+a.w*uNear[3]+b.x*uNear[4]+b.y*uNear[5]+b.z*uNear[6]+b.w*uNear[7]+c.x*uNear[8]+c.y*uNear[9]+c.z*uNear[10]+c.w*uNear[11]+.001*uRest; vA=vec4(aA.rgb*k/(all+.001),aA.a); } vD=aD.xyz*2.-1.; vC=aC.xy*aC.xy;
#endif
#ifdef LIGHTMAP
  vLm=lm;
#endif
  float W=1e-5,F=0.; for(int i=0;i<12;i++){ vec3 d=uCandle[i].xyz-p; float w=1./(dot(d,d)+.01); w*=w; W+=w; F+=w*uCandle[i].w; } vF=F/W;
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`;

export const FRAG_LIB = /* glsl */`precision highp float; precision highp int; precision highp sampler2D; precision highp sampler2DArray;
in vec3 vP, vN; in vec2 vUv; in vec4 vCol;
#ifdef EMITTER
in vec3 vLev;
#endif
 in vec4 vA; in vec3 vD; in vec2 vC; in float vF;
#ifdef LIGHTMAP
in vec2 vLm; uniform sampler2D tLA,tLD,tLC; uniform sampler2DArray tLS; uniform vec3 uNear[12]; uniform vec3 uRest;
#endif
#ifdef LOOSE
in vec4 vRip; in vec2 vHold; in vec3 vQ;
// Rings in a cup, shaken into being by the rails.
vec3 ripple(vec3 n){ float r=length(vRip.xy); if(n.y<.6||r<1e-3) return n; float a=vRip.z*(sin(r*17.-vRip.w)+.6*sin(r*29.+vRip.w*1.31)+.35*sin(atan(vRip.y,vRip.x)*5.+vRip.w*.7)*r)*smoothstep(1.02,.90,r)*smoothstep(0.,.12,r); return normalize(n+vec3(vRip.x,0.,vRip.y)/r*a*.075); }
#else
vec3 ripple(vec3 n){ return n; }
#endif
uniform vec3 uCam; uniform float uTime, uFrame, uEnvOn, uLampLevel;
uniform sampler2D tWood,tWoodN,tVelvet,tVelvetN,tLinen,tLinenN,tMetal,tMetalN,tLeather,tLeatherN,tCarpet,tCeiling,tInlay,tStained,tDoor,tChina,tPaper,tDamask,tFrost,tDither;
uniform sampler2DArray tEnv; uniform sampler2D tMoonZ, tGobo; uniform mat4 uMoonM, uGoboM; uniform vec3 uMoonDir, uMoonCol, uSkyL, uSkyR, uGlassL, uGlassR; uniform float uMoonOn;
uniform vec3 uRoom[7]; uniform vec4 uCandle[12]; uniform vec4 uL[14]; uniform vec4 uLc[14]; uniform vec4 uLs[14]; uniform int uNL;
struct Surf{ vec3 alb,n,f0,emis,trans,sheenC; float rough,metal,sheen,wrap,coat; };
vec4 dith; const float PI=3.14159265;
vec3 roomLit(float z){ float q=clamp(z/2.2+3.,0.,5.999); int i=int(q); return mix(uRoom[i],uRoom[i+1],q-float(i)); } // how much of the car's lamplight is left just here
float luma(vec3 c){ return dot(c,vec3(.3,.6,.1)); }
vec2 octE(vec3 d){ d/=abs(d.x)+abs(d.y)+abs(d.z); vec2 o=d.y>=0.?d.xz:(1.-abs(d.zx))*vec2(d.x>=0.?1.:-1.,d.z>=0.?1.:-1.); return o*.5+.5; }
const vec2 ENVS=vec2(392.,260.);
vec4 envL(float layer, vec2 o, int l){ float n; vec2 at; if(l==0){n=256.;at=vec2(0.);}else if(l==1){n=128.;at=vec2(260.,0.);}else if(l==2){n=64.;at=vec2(260.,132.);}else if(l==3){n=32.;at=vec2(260.,200.);}else{n=32.;at=vec2(296.,200.);} return texture(tEnv,vec3((at+2.+o*n)/ENVS,layer)); }
vec4 env(vec3 p, vec3 r, float rough){ // box-projected, stochastically blended between neighbouring probes
  float z=(p.z+4.4)/2.2+(dith.x-.5)*.5; float layer; if(abs(p.z)>5.5) layer=p.z<0.?15.:16.; else { float b=clamp(floor(z+.5),0.,4.); float sw=smoothstep(.42,.72,abs(p.x))*smoothstep(.68,.78,p.y); if(abs(p.x)<.68&&r.x*p.x<0.) sw=0.; float side=sw>dith.y?(p.x<0.?0.:2.):1.; layer=b*3.+side; }
  vec3 c; if(layer>14.5) c=vec3(0.,1.55,layer<15.5?-6.:6.); else { float sd=mod(layer,3.); c=vec3((sd-1.)*.98,sd==1.?1.55:1.22,(floor(layer/3.)-2.)*2.2); }
  vec3 bmn=vec3(-1.6,0.,-6.5), bmx=vec3(1.6,2.8,6.5); vec3 t=max((bmx-p)/r,(bmn-p)/r); float d=min(t.x,min(t.y,t.z)); vec3 q=p+r*max(d,0.)-c; q=mix(q,r,rough*rough*.5);
  vec2 o=octE(normalize(q)); float l=clamp(sqrt(rough)*4.9-.9,0.,4.); int a=int(floor(l)); return mix(envL(layer,o,a),envL(layer,o,min(a+1,4)),fract(l)); }
vec2 brdfK(float r,float nv){ vec4 c0=vec4(-1.,-.0275,-.572,.022), c1=vec4(1.,.0425,1.04,-.04); vec4 q=r*c0+c1; float a=min(q.x*q.x,exp2(-9.28*nv))*q.x+q.y; return vec2(-1.04,1.04)*a+q.zw; }
vec3 perturb(vec3 n, sampler2D t, vec2 uv, float k){ vec3 dp1=dFdx(vP),dp2=dFdy(vP); vec2 d1=dFdx(uv),d2=dFdy(uv); vec3 a=cross(dp2,n),b=cross(n,dp1); vec3 T=a*d1.x+b*d2.x,B=a*d1.y+b*d2.y; float m=max(dot(T,T),dot(B,B)); if(m<1e-20) return n; m=inversesqrt(m); vec3 q=texture(t,uv).xyz*2.-1.; return normalize(T*m*q.x*k+B*m*q.y*k+n*max(q.z,.2)); }
float moonShadow(vec3 p, vec3 n){ if(uMoonOn<.01) return 0.; vec4 q=uMoonM*vec4(p+n*.012,1.); vec3 c=q.xyz*.5+.5; if(any(lessThan(c.xy,vec2(0.)))||any(greaterThan(c.xy,vec2(1.)))) return 0.;
  float a=dith.x*6.2832, sz=0., nb=0.; mat2 R=mat2(cos(a),sin(a),-sin(a),cos(a)); const float RNG=24.; vec2 px=vec2(1./15.,1./7.5); float bias=.0011;
  for(int i=0;i<10;i++){ float k=float(i)+.5; float r=sqrt(k/10.),t=k*2.39996; float z=textureLod(tMoonZ,c.xy+R*vec2(cos(t),sin(t))*r*.07*px,0.).r; if(z<c.z-bias){ sz+=z; nb+=1.; } } if(nb<.5) return 1.; sz/=nb; float w=clamp((c.z-sz)*RNG*.017,.004,.075); float s=0.;
  for(int i=0;i<16;i++){ float k=float(i)+.5; float r=sqrt(k/16.),t=k*2.39996+1.; s+=step(c.z-bias,textureLod(tMoonZ,c.xy+R*vec2(cos(t),sin(t))*r*w*px,0.).r); } return s/16.; }
float gobo(vec3 p){ vec4 q=uGoboM*vec4(p,1.); vec2 c=q.xy*.5+.5; float a=textureLod(tGobo,c,2.).r*.55+textureLod(tGobo,c,3.6).r*.45; return mix(1.,.22,a); }
float D_G(float a,float nh){ float a2=a*a,d=nh*nh*(a2-1.)+1.; return a2/(PI*d*d); }
float V_S(float a,float nv,float nl){ float a2=a*a; return .5/(nl*sqrt(nv*nv*(1.-a2)+a2)+nv*sqrt(nl*nl*(1.-a2)+a2)+1e-4); }
vec3 F_S(vec3 f,float vh){ return f+(1.-f)*pow(1.-vh,5.); }
// Specular from one glowing sphere (representative point), in the baker's E/pi units.
vec3 lampSpec(vec3 p, vec3 n, vec3 v, float nv, float a, vec3 f0, vec3 lp, float rad, vec3 I){ vec3 L=lp-p, r=reflect(-v,n); vec3 c=dot(L,r)*r-L; vec3 q=L+c*clamp(rad/max(length(c),1e-4),0.,1.); float d2=dot(L,L), dl=length(q); vec3 l=q/dl; float nl=dot(n,l); if(nl<=0.) return vec3(0.); float a1=clamp(a+rad/(3.*sqrt(d2)),0.,1.); float nz=(a*a)/(a1*a1); vec3 h=normalize(l+v); float vh=max(dot(v,h),0.); return I*PI/d2*nl*min(D_G(max(a,.012),max(dot(n,h),0.))*nz,900.)*V_S(max(a,.012),nv,nl)*F_S(f0,vh); }
vec3 lampSpecs(vec3 p, vec3 n, vec3 v, float nv, float rough, vec3 f0){ float a=max(rough*rough,.004); vec3 o=vec3(0.);
  for(int i=0;i<uNL;i++){ vec4 l=uL[i], s=uLs[i]; vec3 d=p-l.xyz; if(dot(d,d)>7.) continue; if(s.x>0.){ float h=length(d.xz); float lo=smoothstep(-.02,.03,-d.y*s.x-h), hi=smoothstep(-.02,.03,d.y*s.y-h); float vis=max(lo,hi); if(vis>0.) o+=vis*lampSpec(p,n,v,nv,a,f0,l.xyz,l.w,uLc[i].rgb); o+=(1.-vis)*lampSpec(p,n,v,nv,a,f0,l.xyz+vec3(0.,.005,0.),.085,uLc[i].rgb*s.z*.0072); } else o+=lampSpec(p,n,v,nv,a,f0,l.xyz,l.w,uLc[i].rgb); }
  for(int i=0;i<12;i++){ vec3 d=p-uCandle[i].xyz; if(dot(d,d)>3.) continue; o+=lampSpec(p,n,v,nv,a,f0,uCandle[i].xyz+vec3(0.,.013,0.),.008,vec3(1.,.47,.14)*${LIGHT_SCALE.candle.toFixed(4)}*.85*uCandle[i].w); }
  return o*uLampLevel; }
#ifdef LIGHTMAP
vec4 lit(vec2 at){ vec4 A=texture(tLA,at); vec3 k=vec3(0.); float all=0.; for(int j=0;j<3;j++){ vec4 a=texture(tLS,vec3(at,float(j))); a*=a*a; all+=dot(a,vec4(1.)); k+=a.x*uNear[j*4]+a.y*uNear[j*4+1]+a.z*uNear[j*4+2]+a.w*uNear[j*4+3]; } A.rgb*=(k+.001*uRest)/(all+.001); return A; }
// Where something has been picked up, the cloth is lit as it is lit just round about.
uniform vec4 uGone[6], uGoneR[6];
void mended(inout vec4 A){ vec2 px=dFdx(vP.xz),py=dFdy(vP.xz),lx=dFdx(vLm),ly=dFdy(vLm); float det=px.x*py.y-px.y*py.x; if(abs(det)<1e-14) return;
  for(int i=0;i<6;i++){ vec4 g=uGone[i],r=uGoneR[i]; if(r.z<.002||abs(vP.y-r.w)>.03) continue; vec2 d=vP.xz-g.xy, l=vec2(dot(d,r.xy),dot(d,vec2(-r.y,r.x))), h=g.zw; if(abs(l.x)>=h.x||abs(l.y)>=h.y) continue;
    vec4 s=vec4(0.); float w=0.; for(int j=0;j<4;j++){ vec2 e=j==0?vec2(h.x,l.y):j==1?vec2(-h.x,l.y):j==2?vec2(l.x,h.y):vec2(l.x,-h.y); float k=1./(length(e-l)+.0008); vec2 o=e-l, m=vec2(o.x*r.x-o.y*r.y,o.x*r.y+o.y*r.x); vec2 q=vec2(m.x*py.y-m.y*py.x,-m.x*px.y+m.y*px.x)/det; k*=k; s+=lit(vLm+q.x*lx+q.y*ly)*k; w+=k; } A=mix(A,s/w,r.z); } }
#endif
void bakedLight(vec3 n, vec3 ng, float wrap, out vec3 E, out vec3 dir, out vec3 sky){
#ifdef LIGHTMAP
  vec4 A=lit(vLm); mended(A); vec3 D=texture(tLD,vLm).xyz*2.-1.; vec2 C=texture(tLC,vLm).xy; C*=C;
#else
  vec4 A=vA; vec3 D=vD; vec2 C=vC;
#endif
  float k=clamp(length(D),0.,.95); vec3 d=D/max(k,1e-3); dir=D; float g=max(dot(ng,d),.12), m=mix(max(dot(n,d),0.),dot(n,d)*.5+.5,wrap*.6); float f=clamp((1.-k+k*m)/(1.-k+k*g),.12,2.4);
  E=A.rgb*uLampLevel*f+A.a/.788*vec3(1.,.47,.14)*vF; sky=C.x*uSkyL+C.y*uSkyR;
#ifdef LOOSE
  if(vHold.x>.001){ vec3 e=vec3(0.),dd=vec3(0.); // lifted off the table: lit by what is round it now, not by what was baked
    for(int i=0;i<uNL;i++){ vec3 L=uL[i].xyz-vP; float d2=dot(L,L); if(d2>9.) continue; L/=sqrt(d2); float nl=mix(max(dot(n,L),0.),dot(n,L)*.5+.5,.15+wrap*.4); float vis=1.; if(uLs[i].x>0.){ vec3 d=vP-uL[i].xyz; float h=length(d.xz); vis=max(smoothstep(-.02,.03,-d.y*uLs[i].x-h),smoothstep(-.02,.03,d.y*uLs[i].y-h)); vis=mix(.16,1.,vis); } vec3 q=uLc[i].rgb*vis/(d2+.01); e+=q*nl; dd+=L*luma(q); }
    e*=uLampLevel; for(int i=0;i<12;i++){ vec3 L=uCandle[i].xyz-vP; float d2=dot(L,L); if(d2>4.) continue; L/=sqrt(d2); e+=vec3(1.,.47,.14)*CANDLE*uCandle[i].w*max(dot(n,L)*.8+.2,0.)/(d2+.01); } e+=env(vP,n,1.).rgb*mix(.12,1.,uLampLevel)*roomLit(vP.z);
    E=mix(E,e,vHold.x); sky=mix(sky,(n.x>0.?uSkyR:uSkyL)*.35,vHold.x); dir=mix(dir,normalize(dd+1e-4)*.6,vHold.x); }
#endif
}
`;

const MAIN = (name) => /* glsl */`
layout(location=0) out vec4 oCol;
#define tw(T,U,K) perturb(N,T,U,K)
void main(){ dith=fract(texelFetch(tDither,ivec2(gl_FragCoord.xy)&127,0)+uFrame*vec4(.61803,.75487,.56984,.4142));
  vec3 P=vP, V=normalize(uCam-P), N=normalize(vN); bool back=false; if(dot(N,V)<0.) { vec3 g=normalize(cross(dFdx(vP),dFdy(vP))); if(dot(g,N)*dot(g,V)<0.) { N=-N; back=true; } }
  Surf s; s.alb=vCol.rgb; s.n=N; s.f0=vec3(.04); s.emis=vec3(0.); s.trans=vec3(0.); s.sheenC=vec3(0.); s.rough=.5; s.metal=0.; s.sheen=0.; s.wrap=0.; s.coat=0.;
  vec3 E0,D0,S0; bakedLight(N,N,0.,E0,D0,S0); E0+=S0;
#if defined(LOOSE)
#define vP vQ
#endif
  ${SURFACE[name] ?? SURFACE.lacquer}
#undef vP
  vec3 E,D,sky; bakedLight(s.n,N,s.wrap,E,D,sky); E+=sky;
  vec3 nc=s.coat>.5?normalize(mix(N,s.n,.35)):s.n; float nv=clamp(abs(dot(nc,V)),.02,1.);
  float ml=dot(s.n,uMoonDir), mg=dot(N,uMoonDir); vec3 moon=vec3(0.); if(uMoonOn>.01&&mg>-.2){ float sh=moonShadow(P,N)*gobo(P); moon=uMoonCol*sh*max(mix(max(ml,0.),ml*.6+.4,s.wrap*.7),0.); }
  vec3 dn=dFdx(s.n), dm=dFdy(s.n); float rough=clamp(sqrt(s.rough*s.rough+min(.35*(dot(dn,dn)+dot(dm,dm)),.10)),.03,1.);
  vec3 col=s.alb*(1.-s.metal*.92)*(E+moon);
  float Lm=luma(E+moon*.5); vec3 R=reflect(-V,nc); vec2 K=brdfK(rough,nv); vec3 envc=vec3(0.);
  if(uEnvOn>.5){ vec4 e=env(P,R,rough); vec3 skyR=(R.x>0.?uSkyR:uSkyL)*2.2; envc=e.rgb*mix(.10,1.,uLampLevel)*roomLit(P.z)+e.a*skyR; float amb=max(luma(envL(0.,octE(N),4).rgb),.02); float occ=clamp(Lm/(amb*.55)+.04,0.,1.); occ=mix(occ,1.,.25*(1.-rough)); envc*=mix(1.,occ,.9); envc=max(envc,min(E*.30,vec3(.10,.085,.06))*smoothstep(.2,.6,s.f0.r)); col+=envc*(s.f0*K.x+K.y); }
  col+=lampSpecs(P,nc,V,nv,rough,s.f0)*clamp(luma(E)*9.+.05,0.,1.);
  if(uMoonOn>.01) { vec3 h=normalize(V+uMoonDir); float nl=max(dot(nc,uMoonDir),0.); col+=moon/max(ml,.15)*nl*PI*.35*min(D_G(max(rough*rough,.02),max(dot(nc,h),0.)),60.)*V_S(rough*rough,nv,nl)*F_S(s.f0,max(dot(V,h),0.)); }
  if(s.sheen>0.){ float rim=pow(1.-clamp(abs(dot(s.n,V)),0.,1.),2.6); vec3 dl=normalize(D+1e-4); float grz=pow(1.-abs(dot(s.n,normalize(V+dl))),1.5); col+=s.sheenC*s.sheen*(rim*.55+.10*grz)*(E+moon*.8); }
  col+=s.trans+s.emis*${EMITTERS.has(name) ? 'uLampLevel*vLev' : '1.'};
#ifdef LOOSE
  col+=vHold.y*vec3(1.,.66,.30)*(.030+.34*pow(1.-nv,2.2))*(.35+luma(E)); // the one you could reach for
#endif

  oCol=vec4(min(col,vec3(60.)),0.); }`;

const GLASS = /* glsl */`
uniform sampler2D tScene; uniform vec2 uRes;
layout(location=0) out vec4 oCol;
void main(){ dith=fract(texelFetch(tDither,ivec2(gl_FragCoord.xy)&127,0)+uFrame*vec4(.61803,.75487,.56984,.4142)); vec3 P=vP,V=normalize(uCam-P),N=normalize(vN); vec2 sc=gl_FragCoord.xy/uRes; bool in_=dot(N,V)<0.; if(in_) N=-N; float nv=clamp(dot(N,V),.02,1.);
  vec3 E,D,sky; bakedLight(N,N,.5,E,D,sky); E+=sky; vec3 vn=mat3(viewMat)*N; float dist=length(uCam-P); float edge=pow(1.-nv,2.2);
#ifdef M_globeglass
  float bend=.10*pow(1.-nv,3.); vec3 tint=vec3(.97,.985,1.);
#elif defined(M_crystal)
  float bend=0.; vec3 tint=vec3(.985,.99,.985); edge=0.; /* a flat cover: it may shine, but it must not bend what lies under it */
#else
  float bend=.040; vec3 tint=vec3(.965,.975,.97);
#endif
  vec2 off=-vn.xy*bend*(.35+edge*1.8)/max(dist,.25)*vec2(uRes.y/uRes.x,1.); vec3 bg; bg.r=texture(tScene,sc+off*.985).r; bg.g=texture(tScene,sc+off).g; bg.b=texture(tScene,sc+off*1.015).b;
  float F=.04+.96*pow(1.-nv,5.);
#ifdef M_crystal
  F=min(F,.22);
#endif
  vec3 R=reflect(-V,N); vec4 e=env(P,R,.05); vec3 refl=e.rgb*mix(.1,1.,uLampLevel)*roomLit(P.z)+e.a*(R.x>0.?uSkyR:uSkyL)*2.; float dark=mix(1.,.55,edge);
  vec3 col=bg*tint*dark*(1.-F)+refl*F*clamp(luma(E)*4.+.2,0.,1.)+lampSpecs(P,N,V,nv,.055,vec3(.045)); 
  vec3 T=refract(-V,N,1./1.5); col+=.5*lampSpecs(P,-N,-T,clamp(dot(N,-T),.05,1.),.10,vec3(.05))*tint; col+=E*.018*(1.+3.*edge);
  col+=moonShadow(P,N)*gobo(P)*uMoonCol*.06*edge; oCol=vec4(min(col,vec3(40.)),1.); }`;

const ETCHED = /* glsl */`layout(location=0) out vec4 oCol;
void main(){ dith=texelFetch(tDither,ivec2(gl_FragCoord.xy)&127,0); vec3 P=vP,V=normalize(uCam-P),N=normalize(vN); if(dot(N,V)<0.)N=-N; float nv=max(dot(N,V),.02); vec3 E,D,sky; bakedLight(N,N,1.,E,D,sky); E+=sky; vec2 q=vUv; vec2 c=(q-vec2(.5,.56))*vec2(1.,.79); float r=length(c),a=atan(c.y,c.x); float st=smoothstep(.006,-.006,r-(.075+.20*pow(abs(cos(a*4.)),14.)+.07*pow(abs(cos(a*4.+1.5708)),10.))); st=max(st,smoothstep(.004,.0,abs(r-.33)-.004)); st=max(st,smoothstep(.004,.0,abs(r-.35)-.0015));
  vec2 e=min(q,1.-q); float bd=smoothstep(.055,.05,min(e.x,e.y*.8))*smoothstep(.038,.043,min(e.x,e.y*.8)); vec2 g=fract(q*vec2(9.,7.))-.5; float h=fract(sin(dot(floor(q*vec2(9.,7.)),vec2(12.9,78.2)))*43758.5); float ga=atan(g.y,g.x); float tiny=smoothstep(.02,.0,length(g)-(.05+.09*pow(abs(cos(ga*2.)),8.))*h)*step(.4,r); st=max(max(st,bd),tiny);
  float fr=mix(.10,.62,st)+.04*texture(tMetal,q).g; float F=.04+.96*pow(1.-nv,5.); vec4 en=env(P,reflect(-V,N),.08); vec3 col=E*vec3(.92,.95,1.)*fr*.55+en.rgb*roomLit(P.z)*F+lampSpecs(P,N,V,nv,.09,vec3(.045)); oCol=vec4(col,fr*.8+F*.5); }`;

const PANE = /* glsl */`uniform sampler2D tPlanarL,tPlanarR; uniform vec2 uRes; uniform float uFrostAmt; uniform vec2 uPlanarOn;
layout(location=0) out vec4 oCol;
void main(){ dith=fract(texelFetch(tDither,ivec2(gl_FragCoord.xy)&127,0)+uFrame*vec4(.61803,.75487,.56984,.4142)); vec3 P=vP,V=normalize(uCam-P); float sd=sign(P.x); vec3 N=vec3(-sd,0.,0.); float nv=max(abs(V.x),.02); vec2 sc=gl_FragCoord.xy/uRes;
  vec2 u=vUv; float id=floor((P.z+5.5)/2.2)+(sd>0.?5.:0.); if(mod(id,2.)>.5) u.x=1.-u.x; vec2 fr=texture(tFrost,vec2(u.x,1.-u.y)).rg; float vary=.75+.35*sin(id*2.3); vec2 eg=min(u,1.-u)*vec2(1.4,.9); float rim=exp(-eg.x*15.)*.55+exp(-(1.-u.y<u.y?9.:eg.y)*11.)*.8+exp(-eg.y*26.)*.35; float gr=texture(tVelvet,u*2.3+id*.17).b; float ice=clamp(fr.r*1.5*vary,0.,1.), rime=clamp(fr.g*1.3*vary+rim*(.45+.9*gr)*vary,0.,1.);
  vec2 wav=.0016*vec2(sin(vUv.y*9.+id*2.+sin(vUv.x*5.+id)*1.4),sin(vUv.x*7.+id*3.+sin(vUv.y*6.)*1.2)); vec2 pc=vec2(sc.x,sc.y)+wav; vec3 refl=vec3(0.); float rb=ice*.012+rime*.01; if(uPlanarOn.x>.5&&sd<0.) refl=texture(tPlanarL,vec2(1.-pc.x,pc.y),rb*200.).rgb; if(uPlanarOn.y>.5&&sd>0.) refl=texture(tPlanarR,vec2(1.-pc.x,pc.y),rb*200.).rgb;
  float F=.045+.95*pow(1.-nv,5.); F=min(F*2./(1.+F),.30); vec3 Ei=vec3(.055,.030,.013)*uLampLevel*roomLit(P.z)*(1.+1.6*smoothstep(1.35,.9,P.y)); vec3 sk=(sd>0.?uSkyR:uSkyL); float bl=dot(-V,uMoonDir); vec3 mb=uMoonOn*uMoonCol*gobo(P)*(.05+.85*pow(max(bl,0.),6.));
  float cov=clamp(ice*.72+rime*.62,0.,.92); vec3 frostC=(sk*.55+Ei*1.4+mb*.8)*(.7+.6*ice); float gl=pow(texture(tVelvet,vUv*7.+V.zy*.6).r,14.)*ice; frostC+=gl*(sk*4.+Ei*8.+mb*5.);
  vec3 col=refl*F*(1.-cov*.7)+frostC*cov+rime*.03*sk; oCol=vec4(col,clamp(cov+F*.9,0.,1.)); }`;

const FLAME_V = /* glsl */`precision highp float; in vec3 position; in vec4 aP; uniform mat4 viewMatrix,projectionMatrix; uniform vec3 uCam; uniform vec3 uSwayAcc,uJolt; uniform float uTime; uniform vec4 uCandle[12]; out vec2 q; out float vS; out float vI; flat out int vK;
void main(){ int i=gl_InstanceID; vec3 c=aP.xyz; vec3 f=uCam-c; f.y=0.; f=normalize(f); vec3 r=vec3(f.z,0.,-f.x); q=position.xy; vS=aP.w; vI=uCandle[i].w; vK=i; float h=vI<.02?0.:.034+(vI<.75?.030:.008)*(vI-1.); vec3 p=c+r*q.x*.0125*min(1.,.45+vI*.6)+vec3(0.,1.,0.)*(q.y*.5+.5)*h-vec3(0.,.0035,0.); float t=uTime; float k=pow(q.y*.5+.5,1.6); p+=k*vec3(sin(t*3.1+aP.w*9.)+.5*sin(t*7.7+aP.w*4.),0.,cos(t*2.7+aP.w*7.)+.5*sin(t*6.1+aP.w*3.))*.0016; p.xz-=k*uSwayAcc.xz*.03; p.x-=k*uJolt.x*.9; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`;
const FLAME_F = /* glsl */`precision highp float; in vec2 q; in float vS; in float vI; flat in int vK; uniform float uTime; layout(location=0) out vec4 o;
void main(){ float y=q.y*.5+.5; float w=.62*pow(sin(3.1416*pow(clamp(y*.985+.01,0.,1.),.62)),.85)*(1.-.35*y); float x=abs(q.x+.10*sin(y*7.-uTime*9.+vS*5.)*y*y); float d=x/max(w,.001); float body=smoothstep(1.,.55,d)*smoothstep(0.,.06,y)*smoothstep(1.,.86,y); float core=smoothstep(.75,.1,d)*smoothstep(.12,.32,y)*smoothstep(.95,.45,y); vec3 c=vec3(1.,.42,.09)*body*2.4+vec3(1.,.74,.36)*core*9.; float blue=smoothstep(.30,.02,y)*body; c=mix(c,vec3(.10,.22,1.)*.8,blue*.75); float a=body*mix(.25,.9,core); o=vec4(c*vI,a*.5*min(1.,vI*3.)); }`;

const DUST_V = /* glsl */`precision highp float; in vec4 aP; uniform mat4 viewMatrix,projectionMatrix; uniform vec3 uCam,uMoonDir,uMoonCol; uniform float uTime,uPx; uniform vec4 uL[14]; uniform vec4 uAllL[LAMPS]; uniform vec4 uAllC[LAMPS]; out vec3 vC;
void main(){ vec3 b=vec3(3.0,2.5,4.4); vec3 p=aP.xyz*b; float t=uTime; p+=vec3(sin(t*.11+aP.w*40.)*.25+t*.006*(aP.w-.5),-t*.007*(.4+aP.w)+.06*sin(t*.17+aP.w*70.),cos(t*.09+aP.w*55.)*.25+t*.018*(aP.w-.3)); vec3 o=vec3(-1.5,.15,uCam.z-2.2); p=mod(p-o,b)+o; vec3 c=vec3(0.); for(int i=0;i<LAMPS;i++){ vec3 d=uAllL[i].xyz-p; float d2=dot(d,d); if(d2<1.6) c+=uAllC[i].rgb/(d2+.012); } vec4 v=viewMatrix*vec4(p,1.); float tw=.55+.45*sin(t*(1.+3.*aP.w)+aP.w*200.); vC=min(c,vec3(5.))*.10*tw; gl_Position=projectionMatrix*v; float sz=uPx*.00125/max(-v.z,.05); gl_PointSize=clamp(sz,1.,7.); vC*=min(1.,sz*sz)*smoothstep(.12,.45,-v.z)*(.35+.65*fract(aP.w*91.)); }`;
const DUST_F = `precision highp float; in vec3 vC; layout(location=0) out vec4 o; void main(){ vec2 q=gl_PointCoord*2.-1.; float a=smoothstep(1.,.1,dot(q,q)); o=vec4(vC*a,0.); }`;

/** Raw half-float bits as something WebGL will read as such; older browsers get plain floats. */
const halves = (bits) => (typeof Float16Array !== 'undefined' ? new Float16Array(bits.buffer, bits.byteOffset, bits.length) : Float32Array.from(bits, THREE.DataUtils.fromHalfFloat));

export class Interior {
  constructor(renderer, car, light, tex) {
    this.renderer = renderer; this.car = car; const U = (v) => ({ value: v });
    this.U = { uCam: U(new THREE.Vector3()), uTime: U(0), uFrame: U(0), uEnvOn: U(0), uLampLevel: U(1), uSwayAcc: U(new THREE.Vector3()), uJolt: U(new THREE.Vector3()), tLoose: U(null), tDrape: U(null), uRoom: U(Array.from({ length: 7 }, () => new THREE.Vector3(1, 1, 1))), tSoftZ: U(null), uSoft: U(new THREE.Vector4()), LAMPS: null, uSwingX: U(new THREE.Vector4()), uSwingZ: U(new THREE.Vector4()), uRes: U(new THREE.Vector2()), viewMat: U(new THREE.Matrix4()), tEnv: U(null), tMoonZ: U(null), tGobo: U(null), uMoonM: U(new THREE.Matrix4()), uGoboM: U(new THREE.Matrix4()), uMoonDir: U(new THREE.Vector3(0.5, 0.4, 0)), uMoonCol: U(new THREE.Vector3()), uMoonOn: U(0), uSkyL: U(new THREE.Vector3(0.03, 0.05, 0.09)), uSkyR: U(new THREE.Vector3(0.03, 0.05, 0.09)), uGlassL: U(new THREE.Vector3(0.1, 0.15, 0.25)), uGlassR: U(new THREE.Vector3(0.1, 0.15, 0.25)), uCandle: U(Array.from({ length: 12 }, () => new THREE.Vector4(0, -50, 0, 1))), tScene: U(null), tPlanarL: U(null), tPlanarR: U(null), uPlanarOn: U(new THREE.Vector2()), uFrostAmt: U(1), uPx: U(1000) };
    for (const [k, t] of Object.entries({ Wood: 'wood', WoodN: 'woodN', Velvet: 'velvet', VelvetN: 'velvetN', Linen: 'linen', LinenN: 'linenN', Metal: 'metal', MetalN: 'metalN', Leather: 'leather', LeatherN: 'leatherN', Carpet: 'carpet', Ceiling: 'ceiling', Inlay: 'inlay', Stained: 'stained', Door: 'door', China: 'china', Paper: 'paper', Damask: 'damask', Frost: 'frost', Dither: 'dither' })) this.U['t' + k] = U(tex[t]);
    this.opaque = new THREE.Scene(); this.glass = new THREE.Scene(); this.panes = new THREE.Scene(); this.fx = new THREE.Scene(); this.casters = new THREE.Scene(); this.probeHide = []; this.reflectHide = [];
    for (const s of [this.opaque, this.glass, this.panes, this.fx, this.casters]) s.matrixWorldAutoUpdate = false;
    this.rattle = new Rattle(car.items); this.U.tLoose.value = this.loose = new THREE.DataTexture(this.rattle.data, 256, ITEM_ROWS, THREE.RGBAFormat, THREE.FloatType); this.loose.needsUpdate = true;
    this.drapery = new Drapery(car.drapes); this.U.tDrape.value = this.cloths = new THREE.DataTexture(this.drapery.data, this.drapery.w, this.drapery.h, THREE.RGBAFormat, THREE.FloatType); this.cloths.needsUpdate = true;
    this.U.uAllL = { value: car.lights.map((l) => new THREE.Vector4(...l.p, l.r)) }; this.U.uAllC = { value: car.lights.map((l) => new THREE.Vector4(...l.color.map((c) => c * l.watts * (l.group === 'lamp' ? LIGHT_SCALE.bulb : LIGHT_SCALE.candle)), 0)) };
    this.U.uLev = { value: car.lights.map((l) => new THREE.Vector4(1, 1, 1, l.group === 'lamp' ? 1 : 0)) }; this.fullC = this.U.uAllC.value.map((v) => v.clone());
    this.lamps = car.lights.map(() => ({ to: 1, at: 1 })); this.stale = true; delete this.U.LAMPS; this.defs = { LAMPS: car.lights.length, CANDLE: (LIGHT_SCALE.candle * 0.85).toFixed(5) };
    this.U.uGone = { value: Array.from({ length: 6 }, () => new THREE.Vector4()) }; this.U.uGoneR = { value: Array.from({ length: 6 }, () => new THREE.Vector4()) };
    this.lightmaps(car, light); this.build(car, light); this.effects(car);
  }

  lightmaps(car, L) {
    const W = car.atlasW, H = car.atlasH, A = new Uint16Array(W * H * 4), D = new Uint8Array(W * H * 4), C = new Uint8Array(W * H * 4), S = new Uint8Array(W * H * 12); let o = L.nv;
    for (const c of car.charts) { for (let j = -1; j <= c.h; j++) for (let i = -1; i <= c.w; i++) { const s = (o + Math.max(0, Math.min(c.h - 1, j)) * c.w + Math.max(0, Math.min(c.w - 1, i))) * 4, d = ((c.y + j) * W + c.x + i) * 4; for (let k = 0; k < 4; k++) { A[d + k] = L.A[s + k]; D[d + k] = L.D[s + k]; C[d + k] = L.C[s + k]; for (let j = 0; j < 3; j++) S[j * W * H * 4 + d + k] = L.S[s * 3 + j * 4 + k]; } } o += c.w * c.h; }
    const T = (d, type) => { const t = new THREE.DataTexture(d, W, H, THREE.RGBAFormat, type); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return { value: t }; }; this.U.tLA = T(A, THREE.HalfFloatType); this.U.tLD = T(D, THREE.UnsignedByteType); this.U.tLC = T(C, THREE.UnsignedByteType); const t = new THREE.DataArrayTexture(S, W, H, 3); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; this.U.tLS = { value: t };
  }

  lampUniforms(z) { // the lamps that matter to one stretch of the car
    const near = this.car.lights.filter((l) => l.group === 'lamp' && Math.abs(l.p[2] - z) < 2.9).sort((a, b) => Math.abs(a.p[2] - z) - Math.abs(b.p[2] - z)).slice(0, 14), who = near.map((l) => this.car.lights.indexOf(l)), v = (f) => Array.from({ length: 14 }, (_, i) => new THREE.Vector4(...(near[i] ? f(near[i]) : [0, -99, 0, 0.01])));
    void who; return { who, uNL: { value: near.length }, uL: { value: v((l) => [...l.p, l.r]) }, uLc: { value: v((l) => [...l.color.map((c) => c * l.watts * LIGHT_SCALE.bulb), 1]) }, uLs: { value: v((l) => (l.shade ? [l.shade.r0 / -l.shade.y0, l.shade.r1 / l.shade.y1, 5.0, 0] : [0, 0, 0, 0])) } };
  }

  build(car, light) {
    this.touch(car);
    let o = 0; const lamps = Array.from({ length: 7 }, (_, c) => ({ ...this.lampUniforms((c - 3) * 2.2), uNear: { value: Array.from({ length: NEAR }, () => new THREE.Vector3(1, 1, 1)) }, uRest: { value: new THREE.Vector3(1, 1, 1) } })); this.chunks = lamps.map((u, c) => { const { who, ...U } = u; lamps[c] = U; return { U, who, near: nearLamps(car.lights, c), full: U.uLc.value.map((v) => v.clone()) }; });
    const depths = {}, depth = (m) => (depths[`${!!m.mv}${!!m.dr}`] ??= new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, uniforms: this.U, defines: { ...(m.mv ? { LOOSE: 1 } : {}), ...(m.dr ? { DRAPED: 1 } : {}) }, vertexShader: `precision highp float; precision highp int; in vec3 position; in vec3 normal; uniform mat4 viewMatrix,projectionMatrix; ${MOVES} void main(){ vec3 p=position,n=normal;\n#ifdef DRAPED\n drape(p,n);\n#endif\n#ifdef LOOSE\n loose(p,n);\n#endif\n gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`, fragmentShader: 'precision mediump float; out vec4 o; void main(){ o=vec4(1.); }', colorWrite: false }));
    const cast = new Set(['blocker', 'wood', 'velvet', 'curtain', 'cloth', 'shade', 'shadeglass', 'plush', 'silver', 'leather', 'plaid', 'porcelain', 'paint']);
    this.materials = [];
    for (const m of car.meshes) {
      const g = new THREE.BufferGeometry(), baked = !UNBAKED.has(m.material) && !m.lm; g.setAttribute('position', new THREE.BufferAttribute(m.pos, 3));
      const n = new Int16Array(m.count * 4); for (let i = 0; i < m.count; i++) for (let k = 0; k < 3; k++) n[i * 4 + k] = Math.round(m.nrm[i * 3 + k] * 32767); g.setAttribute('normal', new THREE.BufferAttribute(n, 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(m.uv, 2)); g.setAttribute('color', new THREE.BufferAttribute(m.col, 4, true));
      if (baked) { g.setAttribute('aA', new THREE.BufferAttribute(halves(light.A.subarray(o * 4, (o + m.count) * 4)), 4)); g.setAttribute('aD', new THREE.BufferAttribute(light.D.subarray(o * 4, (o + m.count) * 4), 4, true)); g.setAttribute('aC', new THREE.BufferAttribute(light.C.subarray(o * 4, (o + m.count) * 4), 4, true)); const S = new THREE.InterleavedBuffer(light.S.subarray(o * 12, (o + m.count) * 12), 12); for (let j = 0; j < 3; j++) g.setAttribute('aS' + j, new THREE.InterleavedBufferAttribute(S, 4, j * 4, true)); o += m.count; }
      if (m.dr) { const d = new THREE.BufferAttribute(m.dr, 4); d.gpuType = THREE.IntType; g.setAttribute('aDrape', d); }
      if (m.mv) g.setAttribute('aMove', new THREE.BufferAttribute(m.mv, 4)); if (m.lm) g.setAttribute('lm', new THREE.BufferAttribute(m.lm, 2)); g.setIndex(new THREE.BufferAttribute(m.count < 65536 ? new Uint16Array(m.idx) : m.idx, 1)); g.computeBoundingSphere();
      if (cast.has(m.material)) { const c = new THREE.Mesh(g, depth(m)); c.matrixAutoUpdate = false; if (m.mv) this.movers.push(c); this.casters.add(c); } if (m.material === 'blocker') continue;
      const kind = { glass: 'glass', globeglass: 'glass', crystal: 'glass', pane: 'pane', etched: 'etched' }[m.material] ?? 'opaque', body = { glass: GLASS, pane: PANE, etched: ETCHED, opaque: MAIN(m.material) }[kind];
      const mat = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, side: kind === 'glass' ? THREE.FrontSide : THREE.DoubleSide, vertexShader: VERT, fragmentShader: FRAG_LIB + (kind === 'glass' ? 'uniform mat4 viewMat;' : '') + body, uniforms: { ...this.U, ...lamps[m.chunk] }, defines: { ['M_' + m.material]: 1, ...(baked ? { BAKED: 1 } : {}), ...(m.lm ? { LIGHTMAP: 1 } : {}), ...(m.mv ? { LOOSE: 1 } : {}), ...(m.dr ? { DRAPED: 1 } : {}), ...(EMITTERS.has(m.material) ? { EMITTER: 1 } : {}), ...this.defs } });
      if (kind !== 'opaque') { mat.depthWrite = kind === 'glass'; mat.transparent = kind !== 'glass'; if (kind !== 'glass') { mat.blending = THREE.CustomBlending; mat.blendSrc = THREE.OneFactor; mat.blendDst = THREE.OneMinusSrcAlphaFactor; mat.blendEquation = THREE.AddEquation; } }
      const mesh = new THREE.Mesh(g, mat); mesh.matrixAutoUpdate = false; mesh.name = m.material; mesh.chunk = m.chunk; if (m.mv) this.movers.push(mesh); (kind === 'glass' ? this.glass : kind === 'opaque' ? this.opaque : this.panes).add(mesh); if (kind === 'etched') mesh.renderOrder = 2;
      if (EMITTERS.has(m.material)) this.probeHide.push(mesh); if (['thread', 'glassbead', 'starlight'].includes(m.material)) this.reflectHide.push(mesh); this.materials.push(mat);
    }
    if (o !== light.nv) throw new Error(`The baked light does not fit this carriage (${o} vs ${light.nv}). Run "npm run bake".`);
  }

  effects(car) {
    const add = (V, F, attrs, count, base) => { const g = new THREE.InstancedBufferGeometry(); if (base) { g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = count; } for (const [k, [a, n]] of Object.entries(attrs)) g.setAttribute(k, base ? new THREE.InstancedBufferAttribute(new Float32Array(a), n) : new THREE.Float32BufferAttribute(a, n));
      const m = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, defines: this.defs, vertexShader: V, fragmentShader: F, uniforms: this.U, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }), o = base ? new THREE.Mesh(g, m) : new THREE.Points(g, m); o.frustumCulled = false; o.matrixAutoUpdate = false; this.fx.add(o); return o; };
    const f = car.anchors.flames, s = car.anchors.steam, pf = []; this.wicks = f.map((p) => car.lights.reduce((b, l, i) => (l.group === 'candle' && Math.hypot(l.p[0] - p[0], l.p[1] - p[1], l.p[2] - p[2]) < Math.hypot(...[0, 1, 2].map((k) => (car.lights[b]?.p[k] ?? 99) - p[k])) ? i : b), -1)); f.forEach((p, i) => pf.push(...p, (i * 0.37) % 1)); this.flames = add(FLAME_V, FLAME_F, { aP: [pf, 4] }, f.length, true); f.forEach((p, i) => this.U.uCandle.value[i].set(...p, 1));
    this.steam = new Steam(s); const live = (o, k, a) => { const b = new (o.isMesh ? THREE.InstancedBufferAttribute : THREE.BufferAttribute)(a, 4); b.usage = THREE.DynamicDrawUsage; o.geometry.setAttribute(k, b); return b; }, vapour = add(STEAM_V, STEAM_F, {}, MOTES, true); this.live = [live(vapour, 'aP', this.steam.at), live(vapour, 'aQ', this.steam.how)];
    this.flurry = new Flurry(car.anchors.globe); const fl = add(FLURRY_V, FLURRY_F, {}, 0, false); this.live.push(live(fl, 'aP', this.flurry.at)); fl.material.depthTest = false; fl.geometry.setDrawRange(0, this.flurry.n);
    const dp = []; let q = 7; const rnd = () => (q = (q * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 2600; i++) dp.push(rnd(), rnd(), rnd(), rnd()); this.dust = add(DUST_V, DUST_F, { aP: [dp, 4] }, 0, false); this.dust.geometry.setDrawRange(0, 2600); this.dust.material.blendDst = THREE.OneFactor;
  }

  /** Four pendants, four pendulums, each a hair out of step with the others. */
  swing(dt, t, curve, ride) {
    const S = (this.pend ??= [0, 1, 2, 3].map((i) => ({ x: 0, z: 0, vx: 0, vz: 0, w: 5.15 + 0.21 * Math.sin(i * 2.3) }))), n = (f, q) => noise1(t * f, q), ax = curve * 170 + 0.34 * n(1.7, 31) + 0.22 * n(4.3, 32), az = 0.16 * n(1.3, 33) + 0.10 * n(3.7, 34); this.U.uSwayAcc.value.set(ax * 0.12, 0, az * 0.12); const K = ride.kick; this.U.uJolt.value.set(ride.side.x * ride.k, Math.min(0.012, Math.abs(ride.buzz.x) * 3 * ride.k + 0.0004 * ride.grain * ride.k), ride.buzz.x * 0.8 * ride.k); this.rattle.update(dt, ride, ax * (0.2 + 0.8 * ride.k), az * (0.2 + 0.8 * ride.k)); this.loose.needsUpdate = true; this.air(dt, ax, az, ride); S.forEach((p, i) => { p.vx -= K.x * ride.k * (1.5 + 0.3 * Math.sin(i * 1.9)); p.vz -= K.z * ride.k * 1.5; });
    for (let k = 0, h = Math.min(dt, 0.05) / 2; k < 2; k++) S.forEach((p, i) => { const g = 0.8 + 0.25 * n(0.9, 40 + i); p.vx += (-ax * g - p.w * p.w * p.x - 0.85 * p.vx) * h; p.vz += (-az * g - p.w * p.w * p.z - 0.85 * p.vz) * h; p.x += p.vx * h; p.z += p.vz * h; }); S.forEach((p, i) => { this.U.uSwingX.value.setComponent(i, p.x); this.U.uSwingZ.value.setComponent(i, p.z); });
  }

  /** Independent, unhurried flicker for each candle. */
  animate(t) {
    this.car.anchors.flames.forEach((_, i) => { const a = i * 17.3, slow = Math.sin(t * 1.7 + a) * 0.5 + Math.sin(t * 2.9 + a * 1.7) * 0.3, quick = Math.sin(t * 11.3 + a * 2.1) * Math.sin(t * 7.1 + a) * 0.6, gut = Math.pow(Math.max(0, Math.sin(t * 0.37 + a * 0.9)), 18) * Math.sin(t * 23 + a); const L = this.lamps[this.wicks[i]].at; this.U.uCandle.value[i].w = L * (1 + (0.07 * slow + 0.05 * quick - 0.16 * Math.abs(gut)) * (L < 0.7 ? 1.6 : 1)); });
  }

  /** Which triangles belong to which thing, and how big each thing is: for hands. */
  touch(car) {
    this.movers = []; const I = car.items.map(() => ({ lo: [9, 9, 9], hi: [-9, -9, -9], runs: [] }));
    for (const m of car.meshes) { if (!m.mv) continue; const of = (i) => { let q = m.mv[i * 4]; while (q && car.items[q - 1].part) q = car.items[q - 1].parent; return q; }; for (let i = 0; i < m.count; i++) { const q = of(i); if (!q) continue; const b = I[q - 1]; for (let k = 0; k < 3; k++) { const v = m.pos[i * 3 + k]; if (v < b.lo[k]) b.lo[k] = v; if (v > b.hi[k]) b.hi[k] = v; } } let was = 0, run = null; for (let t = 0; t < m.idx.length; t += 3) { const q = of(m.idx[t]); if (q !== was) { was = q; run = null; if (q) I[q - 1].runs.push((run = { m, a: t, b: t })); } if (run) run.b = t + 3; } }
    car.items.forEach((q, i) => { const b = I[i]; q.box = b; q.mid = [0, 1, 2].map((k) => (b.lo[k] + b.hi[k]) / 2); q.size = Math.hypot(...[0, 1, 2].map((k) => b.hi[k] - b.lo[k])); });
  }

  /** Put a thing somewhere else: a turn, a shift, and how far it has left the table's light behind. Its parts go along. */
  place(i, q, t, held = 0) {
    const D = this.rattle.data, it = this.car.items[i - 1], put = (j, a, b) => { D.set([a.x, a.y, a.z, a.w], (768 + j) * 4); D.set([b.x, b.y, b.z, held], (1024 + j) * 4); }; put(i, q, t); it.q = q.clone(); it.t = t.clone(); it.held = held; const o = new THREE.Vector3(...it.p).applyQuaternion(q).add(t); D.set([o.x, o.y, o.z], i * 4); it.still = 1 - held;
    it.parts ??= this.car.items.flatMap((p, k) => (p.part && p.parent === i ? [k + 1] : [])); for (const j of it.parts) this.follow(j);
  }
  /** The marks things leave: a patch of cloth for each one that has gone from its place. */
  gaps() {
    let n = 0; const G = this.U.uGone.value, R = this.U.uGoneR.value; for (const r of R) r.z = 0;
    this.car.items.forEach((it, i) => { if (it.part || !it.t || it.foot === false || n > 5) return; const away = Math.max(it.held, Math.min(1, new THREE.Vector3(...it.mid).applyQuaternion(it.q).add(it.t).distanceTo(new THREE.Vector3(...it.mid)) / 0.05)); if (away < 0.002) return; const f = (it.foot ??= it.name === 'toy' ? (this.siding(), it.foot) : this.foot(it) ?? false); if (!f) return; G[n].set(f.c[0], f.c[1], f.h[0], f.h[1]); R[n++].set(f.r[0], f.r[1], away, 0.7525); void i; });
  }
  /** The part of a thing that touches the cloth, as a turned rectangle a finger's breadth too wide. */
  foot(it) {
    if (Math.abs(it.box.lo[1] - 0.7525) > 0.013) return null; const M = it.M.elements, l = Math.hypot(M[0], M[2]) || 1, r = [M[0] / l, M[2] / l], lo = [9, 9], hi = [-9, -9]; for (const { m, a, b } of it.box.runs) for (let t = a; t < b; t++) { const k = m.idx[t] * 3; if (m.pos[k + 1] > it.box.lo[1] + 0.03) continue; const x = m.pos[k] * r[0] + m.pos[k + 2] * r[1], z = -m.pos[k] * r[1] + m.pos[k + 2] * r[0]; lo[0] = Math.min(lo[0], x); hi[0] = Math.max(hi[0], x); lo[1] = Math.min(lo[1], z); hi[1] = Math.max(hi[1], z); }
    const c = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2]; return { r, c: [c[0] * r[0] - c[1] * r[1], c[0] * r[1] + c[1] * r[0]], h: [(hi[0] - lo[0]) / 2 + 0.014, (hi[1] - lo[1]) / 2 + 0.014] };
  }
  /** The toy cars stand nose to tail, so the whole train leaves one mark. Only its middle car makes it. */
  siding() { const T = this.car.items.filter((q) => q.name === 'toy'), M = T.find((q) => q.along === 0), F = T.map((q) => this.foot(q)), f = F[T.indexOf(M)]; for (const q of T) if (q !== M) q.foot = false; const ends = F.flatMap((g) => { const d = [g.c[0] - f.c[0], g.c[1] - f.c[1]], x = d[0] * f.r[0] + d[1] * f.r[1]; return [x - g.h[0], x + g.h[0]]; }), a = Math.min(...ends), b = Math.max(...ends), m = (a + b) / 2; M.foot = { r: f.r, c: [f.c[0] + m * f.r[0], f.c[1] + m * f.r[1]], h: [(b - a) / 2, f.h[1] + 0.008] }; }
  /** Turn a part about its own pin. */
  turn(j, angle) { const p = this.car.items[j - 1]; p.angle = angle; this.follow(j); }
  follow(j) { const D = this.rattle.data, p = this.car.items[j - 1], up = this.car.items[p.parent - 1], a = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(...p.axis), p.angle ?? 0), c = new THREE.Vector3(...p.p), t = c.clone().sub(c.clone().applyQuaternion(a)), Q = up?.q ?? new THREE.Quaternion(), T = up?.t ?? new THREE.Vector3(); t.applyQuaternion(Q).add(T); a.premultiply(Q); D.set([a.x, a.y, a.z, a.w], (768 + j) * 4); D.set([t.x, t.y, t.z, up?.held ?? 0], (1024 + j) * 4); }
  /** Where a point that belongs to a thing is now. */
  whereIs(p, i) { const it = this.car.items[i - 1], D = this.rattle.data, v = new THREE.Vector3(...p); if (it.q) v.applyQuaternion(it.q).add(it.t); const o = i * 4, d = [v.x - D[o], v.y - D[o + 1], v.z - D[o + 2]], a = (256 + i) * 4; return [v.x - D[a] * d[1], v.y + D[a] * d[0] + D[a + 1] * d[2] + D[a + 2], v.z - D[a + 1] * d[1]]; }

  /** Air and cloth, once a frame. */
  air(dt, ax, az, ride) {
    this.gaps();
    const y = this.you, c = this.car, D = this.rattle.data; for (const it of c.items) if (it.part && !it.angle && !it.set) { it.set = true; this.follow(c.items.indexOf(it) + 1); }
    for (let j = 1; j <= c.items.length; j++) { const p = c.items[j - 1]; if (!p.part) continue; const u = p.parent; for (const row of [0, 256, 512]) for (let k = 0; k < 4; k++) D[(row + j) * 4 + k] = D[(row + u) * 4 + k]; }
    this.steam.update(dt, (cup) => this.whereIs(cup.p, cup.item), [ax * 0.006, 0, az * 0.006], y); const g = c.anchors.globe, G = c.items[g.item - 1]; this.flurry.update(dt, { q: G.q ?? new THREE.Quaternion(), c: this.whereIs(g.p, g.item) }, this.steam.t); for (const b of this.live) b.needsUpdate = true;
    this.drapery.update(dt, ride, ax, az, y && { z: y.p[2], v: Math.hypot(...y.v) * (Math.abs(y.p[0]) > 0.2 ? 1.4 : 0.7) }); this.cloths.needsUpdate = true; this.shine(dt);
  }

  /** Lamps and candles warm up and die down one by one. */
  shine(dt) {
    let busy = this.stale; for (const [i, l] of this.lamps.entries()) { if (l.at === l.to) continue; busy = true; const k = this.car.lights[i].group === 'candle' ? 7 : 5; l.at += (l.to - l.at) * (1 - Math.exp(-dt * k)); if (Math.abs(l.at - l.to) < 0.004) l.at = l.to; } if (!busy) return; this.stale = false;
    const tone = (v) => [v, v ** 1.3, v ** 1.85], L = this.car.lights, col = this.lamps.map((l) => tone(l.at)); L.forEach((l, i) => { const c = this.fullC[i], [a, b, d] = l.group === 'candle' ? Array(3).fill(this.lamps[i].at) : col[i]; this.U.uAllC.value[i].set(c.x * a, c.y * b, c.z * d, c.w); this.U.uLev.value[i].set(a, b, d, l.group === 'lamp' ? 1 : 0); });
    const mean = (z, skip, soft) => { let w = 0; const s = [0, 0, 0]; L.forEach((l, i) => { if (l.group !== 'lamp' || skip.includes(i)) return; const k = l.watts / ((l.p[2] - z) ** 2 + soft); w += k; for (let j = 0; j < 3; j++) s[j] += k * col[i][j]; }); return s.map((v) => v / w); };
    this.chunks.forEach((c, n) => { const z = (n - 3) * 2.2; c.near.forEach((i, j) => c.U.uNear.value[j].set(...col[i])); c.U.uRest.value.set(...mean(z, c.near, 0.5)); c.who.forEach((i, j) => { const f = c.full[j]; c.U.uLc.value[j].set(f.x * col[i][0], f.y * col[i][1], f.z * col[i][2], f.w); }); this.U.uRoom.value[n].set(...mean(z, [], 0.45)); });
  }
}
