/* =====================================================================
   PiVisen AI: real 3D places in the browser (WebGL2, no library)
   ---------------------------------------------------------------------
   Every place was built in 3D by us and photographed from several points.
   The browser gets the true shapes of the place (geo/*.geo) and these
   photographs. It draws the shapes from wherever the visitor stands and
   lays the photographs over them like slides from a projector, each one
   only on what its camera could see. So the outline of every thing is a
   real edge at the full sharpness of the screen, whatever the way.

   PV.Scene(canvas, options)   places that can be drawn from any point
   PV.pose, PV.path            cameras and smooth ways between them
   scene.people(name, film)    walking people, filmed in the same place
   PV.box, PV.names            the box round a person, and the names over the boxes
   Used by home.js (the walk) and photo3d.js (pictures on all pages).
   ===================================================================== */
(function () {
  "use strict";
  var PV = (window.PV = window.PV || {});
  var clamp = (PV.clamp = function (x, a, b) { return x < a ? a : x > b ? b : x; });
  var mix = (PV.mix = function (a, b, t) { return a + (b - a) * t; });
  var smooth = (PV.smooth = function (a, b, x) { var t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); });
  // is the machine too slow? (the time of the last frames in milliseconds). An even 30 a second is a screen that saves power: then nothing is wrong
  PV.soft = function (t) { t = clamp(t, 0, 1); return t * t * t * (t * (t * 6 - 15) + 10); };

  /* CAMERAS ------------------------------------------------------------ */
  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function unit(a) { var l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  // the turn of a camera as a quaternion, so two turns can be joined without a jump
  function toQuat(r, u, f) {
    var a = r[0], b = u[0], c = -f[0], d = r[1], e = u[1], g = -f[1], h = r[2], i = u[2], j = -f[2], t = a + e + j, s;
    if (t > 0) { s = Math.sqrt(t + 1) * 2; return [(i - g) / s, (c - h) / s, (d - b) / s, s / 4]; }
    if (a > e && a > j) { s = Math.sqrt(1 + a - e - j) * 2; return [s / 4, (b + d) / s, (c + h) / s, (i - g) / s]; }
    if (e > j) { s = Math.sqrt(1 + e - a - j) * 2; return [(b + d) / s, s / 4, (g + i) / s, (c - h) / s]; }
    s = Math.sqrt(1 + j - a - e) * 2; return [(c + h) / s, (g + i) / s, s / 4, (d - b) / s];
  }
  function fromQuat(q) {
    var l = Math.hypot(q[0], q[1], q[2], q[3]), x = q[0] / l, y = q[1] / l, z = q[2] / l, w = q[3] / l;
    return { r: [1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w)], u: [2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w)], f: [-2 * (x * z + y * w), -2 * (y * z - x * w), -(1 - 2 * (x * x + y * y))] };
  }
  PV.pose = function (m, pan) { return { p: m.p, r: m.r, u: m.u, f: m.f, fx: m.v || m.fx, d: m.d, win: m.win, pan: pan == null ? m.pan || 0 : pan }; };

  // A smooth way through a list of cameras. at(0..1) runs with even speed.
  PV.path = function (list) {
    var n = list.length, q = list.map(function (m) { return toQuat(m.r, m.u, m.f); }), i, k;
    for (i = 1; i < n; i++) if (q[i][0] * q[i - 1][0] + q[i][1] * q[i - 1][1] + q[i][2] * q[i - 1][2] + q[i][3] * q[i - 1][3] < 0) q[i] = q[i].map(function (x) { return -x; });
    function get(a, j) { return a[clamp(j, 0, n - 1)]; }
    function rom(a, b, c, d, t) { var m1 = (c - a) * 0.5, m2 = (d - b) * 0.5, t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * b + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * c + (t3 - t2) * m2; }
    function raw(x) {
      var j = clamp(Math.floor(x), 0, n - 2), t = x - j, a = get(list, j - 1), b = list[j], c = list[j + 1], d = get(list, j + 2), Q = [0, 1, 2, 3].map(function (o) { return rom(get(q, j - 1)[o], q[j][o], q[j + 1][o], get(q, j + 2)[o], t); }), v = fromQuat(Q);
      v.p = [0, 1, 2].map(function (o) { return rom(a.p[o], b.p[o], c.p[o], d.p[o], t); });
      v.fx = mix(b.v || b.fx, c.v || c.fx, smooth(0, 1, t)); v.pan = mix(b.pan || 0, c.pan || 0, smooth(0, 1, t)); v.d = 1 / mix(1 / b.d, 1 / c.d, t); return v;
    }
    var steps = 24 * (n - 1), len = [0], last = raw(0).p;
    for (i = 1; i <= steps; i++) { var p = raw(i / 24).p; len.push(len[i - 1] + Math.hypot(p[0] - last[0], p[1] - last[1], p[2] - last[2]) + 0.004); last = p; }
    var all = len[steps], marks = [];
    for (k = 0; k < n; k++) marks.push(len[k * 24] / all);
    return {
      list: list, marks: marks,
      at: function (s) {
        s = clamp(s, 0, 1) * all; var lo = 0, hi = steps;
        while (hi - lo > 1) { var m = (lo + hi) >> 1; if (len[m] <= s) lo = m; else hi = m; }
        var x = (lo + (s - len[lo]) / Math.max(1e-6, len[hi] - len[lo])) / 24, v = raw(clamp(x, 0, n - 1)); v.x = clamp(x, 0, n - 1); return v;
      }
    };
  };

  /* SHADERS ------------------------------------------------------------ */
  var HEAD = "#version 300 es\nprecision highp float; precision highp int; precision highp sampler2D; precision highp sampler2DShadow;\n", NEAR = 0.02, FAR = 400;
  // every point of the place, seen with a camera
  var EYE = "uniform vec3 cP,cR,cU,cF; uniform vec4 uV; uniform vec2 uJ,uN; invariant gl_Position;\nvec4 see(vec3 q){ vec3 d=q-cP; float Z=dot(d,cF); return vec4((dot(d,cR)-uJ.x)*uV.x+Z*uV.z,(dot(d,cU)-uJ.y)*uV.y+Z*uV.w,uN.x*Z-uN.y,Z); }\n";
  var VS = HEAD + EYE + "layout(location=0) in vec3 aP; layout(location=1) in vec3 aC; centroid out vec3 vP,vC; out float vZ; void main(){ gl_Position=see(aP); vP=aP; vC=aC; vZ=gl_Position.w; }";
  var FLAT = HEAD + "void main(){}";
  // what lies over the finished picture: the opening iris (1), the wave of light that measures the room (2), the soft end above the words on phones, a little shade in the corners
  var LAST = [
    "uniform float uM,uT,uW,uVig,uCut; uniform vec4 uI; uniform vec2 uR; uniform vec3 uGlow; uniform bool uSecond;",
    "float hash(vec2 p){ vec3 q=fract(vec3(p.xyx)*0.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }",
    "vec4 last(vec3 c,float k,float z){",
    "  vec2 px=gl_FragCoord.xy, v=px/uR, g=v-0.5; vec3 add=vec3(0.0); float al=1.0; c*=1.0-uVig*dot(g,g)*1.1;",
    "  if(uM>0.5&&uM<1.5){ float r=length((v-uI.xy)*vec2(uR.x/uR.y,1.0)), e=uI.z, s=uI.w;",
    "    if(!uSecond) c*=mix(1.0,smoothstep(e*0.96,e*1.7+0.02,r),smoothstep(0.0,0.12,e));",
    "    else { float small=smoothstep(1.5,0.5,e), t=clamp(r/max(e,0.001),0.0,1.0); al=1.0-smoothstep(e-s,e,r); c*=mix(1.0,1.0-t*t*t*0.75,small); add=uGlow*exp(-abs(r-e)/max(s*0.7,0.004))*0.6*smoothstep(0.01,0.10,e)*smoothstep(1.5,0.7,e); } }",
    "  else if(uM>1.5&&uSecond){ float w=uI.y, s=uI.x-z, m=smoothstep(-w*0.03,w*0.03,s), on=smoothstep(0.0,0.06,uW)*smoothstep(1.0,0.86,uW), l=exp(-abs(s)/(w*0.03)), tail=step(0.0,s)*exp(-s/(w*0.45)); vec2 q=abs(fract(px/7.0)-0.5);",
    "    add=uGlow*(l*0.8+tail*smoothstep(0.40,0.12,length(q))*0.42)*on; c*=m; al=1.0-(1.0-m)*(1.0-0.45*on*exp(min(s,0.0)/(w*0.6))); if(m>0.0) c/=max(al,1e-4); }",
    "  c+=(hash(px+fract(uT)*91.7)-0.5)/150.0; al*=k; c=c*al+add*k; if(uCut>0.0) c=mix(vec3(0.027,0.075,0.129)*al,c,smoothstep(uCut-0.004,uCut+0.24*min(1.0,uCut*5.0),v.y)); return vec4(c,al);",
    "}\n"
  ].join("\n");
  // The colour of a point. Up to four photographs look at it: d where it lies in each one, z how far away. A photograph counts only
  // where its camera really saw the point (D: how far it could see), away from the outlines in it, and more where it shows the point larger.
  // While the eye stands exactly where a photograph was taken (pW.y = 0), that photograph counts as it is. When the eye has moved, it still
  // does wherever nothing near by has shifted against the point by more than about one point of the screen (ok, TOL); beside things that did
  // shift, its cleaned copy (C) takes over, where no outline holds the colour of the thing in front. The photographs from beside (SIDE) are
  // only asked where the main ones have not seen the place. uB = 1 is for a single thing seen from all around (scene.json: g): the little
  // that no photograph has seen of it, down in a groove, takes the colour that lies in front of it.
  var FS = HEAD + LAST + [
    "uniform vec3 cP,cR,cU; uniform vec2 uJ; centroid in vec3 vP,vC; in float vZ; uniform sampler2D T0,T1,T2,T3,C0,C1,C2,C3; uniform sampler2DShadow D0,D1,D2,D3; uniform vec3 pP[4],pR[4],pU[4],pF[4]; uniform vec4 pK[4],pW[4]; uniform vec2 pN[4]; uniform float uB; out vec4 o;",
    "#define TOL 0.0012",
    "#define RIM 1.8",
    "#define RAND 0.05",
    "#define AT(d,i) ((vec2(dot(d,pR[i])*pK[i].x,dot(d,pU[i])*pK[i].y)/max(dot(d,pF[i]),0.001)+pK[i].zw)*0.5+0.5)",
    "#define NEAR(T,C,D,i) LOOK(T,C,D,i,dFdx(uv),dFdy(uv),texture(T,uv))",
    "#define SIDE(T,C,D,i,want) if(pW[i].x>0.0&&want>0.02) LOOK(T,C,D,i,AT((d+vX),i)-uv,AT((d+vY),i)-uv,textureGrad(T,uv,x,y))",
    "#define LOOK(T,C,D,i,X,Y,GET) { vec3 d=vP-pP[i]; float z=dot(d,pF[i]), zz=max(z,0.001); vec2 uv=AT(d,i), x=X, y=Y, e=min(uv,1.0-uv); vec4 k=GET; x*=pW[i].zw; y*=pW[i].zw; \\",
    "  float m=min(e.x,e.y), see=mix(1.0,textureLod(D,vec3(uv,pN[i].x-pN[i].y/(zz*0.996)),0.0),pW[i].y), q=clamp(abs(x.x*y.y-x.y*y.x),0.04,1.0), ok=1.0; \\",
    "  if(pW[i].y>0.0&&(k.a<0.97||see<0.99||m<0.04)){ vec3 t=cP+cR*uJ.x+cU*uJ.y-pP[i], a=textureLod(C,uv,0.0).rgb, b=abs(a-k.rgb); float w=max(b.r,max(b.g,b.b)), r=TOL*zz/max(length(vec2(dot(t,pR[i])*pK[i].x,dot(t,pU[i])*pK[i].y)-vec2(dot(d,pR[i])*pK[i].x,dot(d,pU[i])*pK[i].y)/zz*dot(t,pF[i])),1e-6); ok=r<0.005?0.0:1.0; \\",
    "    for(int j=0;j<5&&ok>0.0;j++){ vec2 v=uv+(j<4?vec2(j%2*2-1,j/2*2-1)*RIM:vec2(0.0))/pW[i].zw; ok=min(ok,textureLod(D,vec3(v,pN[i].x-pN[i].y*(1.0+r)/zz),0.0)); if(r<1.0) ok=min(ok,1.0-textureLod(D,vec3(v,pN[i].x-pN[i].y*(1.0-r)/zz),0.0)); } \\",
    "    ok=smoothstep(0.4,0.95,ok); k.rgb=mix(k.rgb,a,(1.0-ok)*pW[i].y*max(smoothstep(0.02,0.05,w),1.0-smoothstep(0.7,0.95,k.a))); } \\",
    "  float g=mix(1.0,max(k.a,1.0-smoothstep(0.03,0.16,distance(k.rgb,vC))),pW[i].y*(1.0-ok)), h=step(0.0,m)*step(0.01,z)*max(smoothstep(mix(0.5,0.93,pW[i].y),1.0,see),ok)*g*mix(1.0,smoothstep(0.0,0.04,m),pW[i].y*(1.0-ok)), w=max(h*g*g*g*g*g*mix(1.0,max(smoothstep(0.0,RAND,m),0.001),pW[i].y),uB*1e-4*step(0.0,m)*step(0.01,z)); L[i]=k.rgb; H[i]=w; Q[i]=pW[i].x*mix(1.0,q,pW[i].y); n*=1.0-h*smoothstep(0.0,0.0005,pW[i].x); }",
    // Close to an outline the colour comes from the nearest clean points of the same thing. What no photograph has seen (the wall behind a chair,
    // when the eye moves aside) goes on from the nearest place beside it that was seen
    "#define FILL(T,C,D,i,far_too) { vec3 d=vP-pP[i], t=cP+cR*uJ.x+cU*uJ.y-pP[i], N=cross(vX,vY); float z=dot(d,pF[i]), dn=dot(d,N), a=0.0; if(z>0.01){ \\",
    "  bool even=abs(dn)>0.01*length(d)*length(N); vec3 m=even?vec3(dot(pR[i],N)/pK[i].x,dot(pU[i],N)/pK[i].y,dot(pF[i],N))/dn:vec3(0.0); vec2 l=m.xy*2.0; float l0=even?m.z-(1.0+pK[i].z)*m.x-(1.0+pK[i].w)*m.y:1.0/z, sl=z*(abs(l.x)/pW[i].z+abs(l.y)/pW[i].w), r=even?1.003+0.5*sl:1.05, far=even?0.996-min(3.0*sl,0.2):0.94; \\",
    "  vec2 b=vec2(dot(d,pR[i])*pK[i].x,dot(d,pU[i])*pK[i].y)/z, uv=(b+pK[i].zw)*0.5+0.5, g=vec2(dot(t,pR[i])*pK[i].x,dot(t,pU[i])*pK[i].y)-b*dot(t,pF[i]), q; vec3 e=vec3(0.0); \\",
    "  for(int j=0;j<20&&(j<10||a<0.5);j++){ q=uv+vec2(cos(float(j)*0.6283),sin(float(j)*0.6283))*(j<10?2.0:4.5)/pW[i].zw; if(OKAY(T,D,i)){ e+=textureLod(C,q,0.0).rgb; a+=1.0; } } \\",
    "  if(a>0.5){ f=e/a; got=true; } else if(far_too&&dot(g,g)>1e-10){ bool hit=false; g*=vec2(pW[i].w/pW[i].z,1.0); g=g/length(g)*0.005*vec2(1.0,pW[i].z/pW[i].w); for(int j=1;j<15;j++){ q=uv+g*float(j); if(OKAY(T,D,i)){ hit=true; break; } } \\",
    "  if(hit){ vec2 h=q; b=q-g; for(int j=0;j<4;j++){ q=(b+h)*0.5; if(OKAY(T,D,i)) h=q; else b=q; } q=h+(h-uv)*0.6; if(!(OKAY(T,D,i))) q=h; f=mix(vC,textureLod(C,q,0.0).rgb,min(1.0,(15.0-length((h-uv)/g)*0.7)/5.0)); got=true; } } } }",
    "#define OKAY(T,D,i) min(min(q.x,q.y),min(1.0-q.x,1.0-q.y))>0.0&&l0+dot(l,q)>0.0&&textureLod(D,vec3(q,pN[i].x-pN[i].y*(l0+dot(l,q))*r),0.0)>0.95&&textureLod(D,vec3(q,pN[i].x-pN[i].y*(l0+dot(l,q))*far),0.0)<0.05&&textureLod(T,q,0.0).a>0.9",
    "void main(){ vec3 vX=dFdx(vP), vY=dFdy(vP), c, f, L[4]; float H[4], Q[4], n=1.0, s, w, rest, k; bool got=false; for(int j=0;j<4;j++){ L[j]=vC; H[j]=0.0; Q[j]=1e-6; }",
    "  NEAR(T0,C0,D0,0) if(pW[1].x>0.0) NEAR(T1,C1,D1,1) k=Q[1]/(Q[0]+Q[1]); w=H[0]*(1.0-k*H[1]); c=L[0]*w; s=w; w=H[1]*(1.0-(1.0-k)*H[0]); c+=L[1]*w; s+=w; rest=1.0-s;",
    "  SIDE(T2,C2,D2,2,rest) w=rest*H[2]; c+=L[2]*w; s+=w; rest=min(n,rest-w); SIDE(T3,C3,D3,3,rest) w=rest*H[3]; c+=L[3]*w; s+=w; c=(c+vC*1e-7)/(s+1e-7);",
    "  k=max(smoothstep(0.35,0.9,1.0-n),uB); f=mix(vC,c,smoothstep(0.0,0.35,1.0-n)); if(k<0.98){ if(pW[0].x>=pW[1].x){ FILL(T0,C0,D0,0,true) if(!got&&pW[1].x>0.0) FILL(T1,C1,D1,1,false) } else { FILL(T1,C1,D1,1,true) if(!got) FILL(T0,C0,D0,0,false) } } c=mix(f,c,k); if(vC.r>0.988&&min(vC.g,vC.b)>0.9) c=mix(c,vec3(1.0,vC.gb),pW[0].x>=pW[1].x?pW[0].y:pW[1].y); o=last(c,1.0,vZ); }"
  ].join("\n");
  var QUAD = HEAD + "out vec2 v; void main(){ vec2 p=vec2(gl_VertexID%2,gl_VertexID/2); v=p; gl_Position=vec4(p*2.0-1.0,0,1); }";
  // Prepares a photograph once. First alpha says how far a point is from the next outline (there a camera mixes the colours of two things) ...
  var DRESS = HEAD + [
    "in vec2 v; uniform sampler2D uC,uZ; uniform vec2 uE,uN; uniform float uS; out vec4 o; float far(vec2 p){ return uN.x+1.0-2.0*textureLod(uZ,p,0.0).r; }",
    "void main(){ float s=far(v), b=0.0; for(int i=0;i<12;i++){ float a=float(i%4)*0.7854+float(i/4)*0.26, r=i<4?1.0:i<8?2.2:3.6; vec2 q=vec2(cos(a),sin(a))*r*uE; b=max(b,abs(far(v+q)+far(v-q)-2.0*s)); } o=vec4(texture(uC,vec2(v.x,1.0-v.y)).rgb,1.0-smoothstep(0.012,0.045,b/max(s*uS,1e-5))); }"
  ].join("\n");
  // ... then the photograph is kept as it is (o), and beside it a copy (l) where every such point has the clean colour of its own thing, taken
  // from the nearest clean points at the same distance
  var CLEAN = HEAD + [
    "in vec2 v; uniform sampler2D uC,uZ; uniform vec2 uE,uN; uniform float uS; layout(location=0) out vec4 o; layout(location=1) out vec4 l; float far(vec2 p){ return uN.x+1.0-2.0*textureLod(uZ,p,0.0).r; }",
    "void main(){ vec4 k=textureLod(uC,v,0.0); if(k.a>0.95){ o=vec4(k.rgb,1.0); l=o; return; } float s=far(v), t=0.0, e=0.0; vec3 c=vec3(0.0);",
    "  for(int j=0;j<4;j++) for(int i=0;i<12;i++){ float a=(float(i)+float(j)*0.5)*0.5236, r=2.5+float(j)*1.9; vec2 q=v+vec2(cos(a),sin(a))*r*uE; vec4 g=textureLod(uC,q,0.0); float w=g.a*g.a*smoothstep(0.03+r*0.004,0.01,abs(far(q)/s-1.0))/(r*r*r); c+=g.rgb*w; t+=w; }",
    "  for(int i=0;i<4;i++){ float a=float(i)*0.7854; vec2 q=vec2(cos(a),sin(a))*uE; e=max(e,abs(far(v+q)+far(v-q)-2.0*s)); } float m=smoothstep(0.0,0.004,t); o=vec4(k.rgb,mix(1.0,mix(1.0,0.35,smoothstep(0.012,0.045,e/max(s*uS,1e-5))),m)); l=vec4(mix(k.rgb,c/max(t,1e-6),m)+(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-0.5)/vec3(31.0,63.0,31.0),1.0); }"
  ].join("\n");
  // A walking person: a small upright picture at the true place of that person. The ten squares at the foot of the film tell which frame it is
  var PVS = HEAD + [
    "uniform sampler2D uL,uD; uniform int uX; uniform vec4 uA,uV; uniform vec3 uP,uRr,uU,uF,cP,cR,cU,cF; uniform vec2 uK,uJ,uN; out vec2 vC; out float vZ;",
    "void main(){",
    "  int n=0; for(int b=0;b<10;b++) if(texelFetch(uL,ivec2(b*16+8,int(uA.w)-8),0).g>0.5) n+=1<<b; n=min(n,textureSize(uD,0).x-1);",
    "  vec4 w=texelFetch(uD,ivec2(n,uX*2),0), e=texelFetch(uD,ivec2(n,uX*2+1),0); vec2 c=vec2(gl_VertexID%2,gl_VertexID/2), uv=mix(w.xy,w.zw,c); float z=e.x;",
    "  vec3 d=uP+uF*z+uRr*((uv.x*2.0-1.0)/uK.x*z)+uU*((1.0-uv.y*2.0)/uK.y*z)-cP; float Z=dot(d,cF); vZ=Z;",
    "  vC=(vec2(float(uX)*uA.x,0.0)+mix(vec2(1.0),uA.xy-1.0,c))/uA.zw; float q=max(Z-0.45,0.02); gl_Position=e.y>0.5&&Z>0.3?vec4((dot(d,cR)-uJ.x)*uV.x+Z*uV.z,(dot(d,cU)-uJ.y)*uV.y+Z*uV.w,(uN.x-uN.y/q)*Z,Z):vec4(2.0,2.0,2.0,1.0);",
    "}"
  ].join("\n");
  var PFS = HEAD + LAST + "in vec2 vC; in float vZ; uniform sampler2D uL; uniform vec4 uA; uniform float uO; out vec4 o; void main(){ float a=smoothstep(0.05,0.95,texture(uL,vC+vec2(0.0,uA.y/uA.w)).g)*uO; o=last(texture(uL,vC).rgb,a,vZ); }";

  /* PACE: how often to draw, so that the page runs evenly --------------- */
  // Every picture is drawn with all its points, always. What changes is how often: as often as the screen can show it, or, where the graphics card
  // needs longer, an even 30 times a second (an even 30 looks calm, a mix of fast and slow frames does not).
  // ask() answers how many milliseconds should lie between two pictures (0: every frame)
  PV.Pace = function () {
    var list = [], slow = false, calm = 0, P = { misses: 0 };
    // browsers that do not tell how long the graphics card needs: the time between the frames has to do
    P.frame = function (dt, moving) {
      if (!moving) { list.length = 0; return; } list.push(dt); if (list.length < 24) return; list.sort(function (a, b) { return a - b; }); var mid = list[12], late = list[18]; list.length = 0;
      if (mid > 40) P.misses++; else P.misses = 0;
      if (mid > 21 || late > 30) { slow = true; calm = 0; } else if (mid < 18 && ++calm > 12) { slow = false; calm = 0; }
    };
    P.ask = function (cost, points) { var need = cost * points / 1e6; return need ? need < 5 ? 0 : need < 12 ? 12 : 28 : slow ? 28 : 12; }; // need: milliseconds for one picture
    return P;
  };

  /* THE SCENE ----------------------------------------------------------- */
  // A graphics card that needs too long for one picture would hold up the whole page, the scrolling too. It is asked once, before the first 3D
  // picture is shown; the answer is kept until the website changes. 0: the full live 3D. 1: the light live 3D (one point for one point of a
  // Full HD screen, edges drawn once). 2: a browser without 3D; the walk runs as a film (film.js), other pictures stand still.
  // ?fast, ?light and ?slow in the address choose by hand, ?check shows what was found
  var KEY = "pv-pictures", mark = (document.body && document.body.dataset.v) || "1", hand = /[?&](fast|light|slow)/.exec(location.search), level = 0; PV.found = {};
  try { level = hand ? { fast: 0, light: 1, slow: 2 }[hand[1]] : Number((/^level (\d) (.*)$/.exec(localStorage.getItem(KEY)) || [0, 0, ""]).slice(1).filter(function (x, i, a) { return a[1] === mark; })[0]) || 0; } catch (e) { /* private window */ }
  PV.level = function (n) { if (n === undefined) return level; level = n; try { if (!hand) localStorage.setItem(KEY, "level " + n + " " + mark); } catch (e) { /* private window */ } return level; };
  PV.slow = function () { return level > 1; };
  PV.supported = function () {
    try { return Boolean(window.WebGL2RenderingContext && window.DecompressionStream && window.createImageBitmap); } catch (e) { return false; }
  };
  var CONTEXT = { alpha: false, antialias: true, depth: true, stencil: false, powerPreference: "high-performance", preserveDrawingBuffer: false };
  // near and far of a camera as the two numbers of its depth: depth = x - y / distance
  function range(a, b) { return [(b + a) / (b - a), 2 * a * b / (b - a)]; }

  PV.Scene = function (canvas, opt) {
    var gl = canvas.getContext("webgl2", opt.context || Object.assign({}, CONTEXT, { antialias: level < 1 }));
    if (!gl) throw new Error("no WebGL2");
    // a computer that draws without its graphics card would only stutter: it gets the still pictures (our own tests on this address may go on)
    var card = gl.getExtension("WEBGL_debug_renderer_info"); card = String(gl.getParameter(card ? card.UNMASKED_RENDERER_WEBGL : gl.RENDERER)); if (/swiftshader|llvmpipe|softpipe|basic render|software/i.test(card) && location.hostname !== "127.0.0.1") throw new Error("no graphics card: " + card);
    var S = { gl: gl, canvas: canvas, pics: {}, lost: false }, small = Boolean(opt.small), P = {}, places = {}, vao, aniso, most, blank, lens = range(NEAR, FAR), turn = 0, quick = null, able = null;

    // The browser prepares the drawing programs by itself while the page stays free. They are asked for only when they are finished
    function program(v, f, first) {
      var p = gl.createProgram(), u = null, parts = [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]].map(function (a) { var x = gl.createShader(a[0]); gl.shaderSource(x, a[1]); gl.compileShader(x); gl.attachShader(p, x); return x; }); gl.linkProgram(p);
      return {
        p: p,
        done: function () { return !quick || gl.isContextLost() || gl.getProgramParameter(p, quick.COMPLETION_STATUS_KHR); },
        get u() {
          if (u) return u; if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(parts.map(function (x) { return gl.getShaderInfoLog(x); }).join(" ") + gl.getProgramInfoLog(p));
          u = {}; for (var i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0; i < n; i++) { var a = gl.getActiveUniform(p, i); u[a.name.replace("[0]", "")] = gl.getUniformLocation(p, a.name); }
          if (first) { gl.useProgram(p); first(u); } return u;
        }
      };
    }
    function finished(list) { return new Promise(function (ok, no) { (function look() { if (!list.every(function (q) { return q.done(); })) { setTimeout(look, 25); return; } try { list.forEach(function (q) { return q.u; }); ok(); } catch (e) { no(e); } })(); }); }
    function boot() {
      quick = gl.getExtension("KHR_parallel_shader_compile"); P.scene = program(VS, FS, function (u) { ["T0", "T1", "T2", "T3", "D0", "D1", "D2", "D3", "C0", "C1", "C2", "C3"].forEach(function (n, i) { gl.uniform1i(u[n], i); }); }); P.depth = program(VS, FLAT); P.dress = program(QUAD, DRESS); P.clean = program(QUAD, CLEAN); P.film = null; places = {}; able = Promise.all([finished([P.scene, P.depth, P.dress, P.clean]), S.strips == null ? canStrip() : 0]); able.catch(function () {});
      vao = gl.createVertexArray(); aniso = gl.getExtension("EXT_texture_filter_anisotropic"); most = aniso ? Math.min(8, gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)) : 1; S.largest = gl.getParameter(gl.MAX_TEXTURE_SIZE);
      gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      blank = { t: tex(gl.LINEAR), z: map(1, 1, true) }; gl.bindTexture(gl.TEXTURE_2D, blank.t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    }
    // may a picture go to the graphics card row by row? Asked once, with a picture of two points
    function canStrip() {
      return createImageBitmap(new ImageData(new Uint8ClampedArray([255, 0, 0, 255, 0, 255, 0, 255]), 1, 2), { premultiplyAlpha: "none", colorSpaceConversion: "none" }).then(function (i) {
        var t = tex(gl.NEAREST), f = gl.createFramebuffer(), a = new Uint8Array(4); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, 1, 1); gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 1); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, i); gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0);
        gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, a); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(f); gl.deleteTexture(t); S.strips = a[1] > 200 && a[0] < 50 && gl.getError() === 0;
      }).catch(function () { S.strips = false; });
    }
    function tex(filter) { var t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter === gl.NEAREST ? gl.NEAREST : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t; }
    // a picture of distances. ask: it answers whether something stands before a point
    function map(w, h, ask) { var t = tex(ask ? gl.LINEAR : gl.NEAREST); gl.texStorage2D(gl.TEXTURE_2D, 1, ask ? gl.DEPTH_COMPONENT16 : gl.DEPTH_COMPONENT24, w, h); if (ask) { gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL); } return t; }
    function get(url) { return fetch(url, { credentials: "same-origin" }).then(function (r) { if (!r.ok) throw new Error(r.status + " " + url); return r; }); }

    /* shapes: points, faces and a plain colour for every point, packed as small steps from one to the next */
    function unpack(raw) {
      var h = new DataView(raw), a = new Uint8Array(raw), n = h.getUint32(0, true), i = 16 + n * 24, j = i + h.getUint32(4, true), k = j + h.getUint32(8, true), nv = 0, nf = 0, q, c, x, y;
      for (q = 0; q < n; q++) { nv += h.getUint32(16 + q * 24, true); nf += h.getUint32(20 + q * 24, true); }
      var V = new Float32Array(nv * 4), C = new Uint8Array(V.buffer), F = new Uint32Array(nf * 3), v = 0, f = 0;
      function next(at) { var s = 0, b; x = 0; do { b = a[at++]; x |= (b & 127) << s; s += 7; } while (b > 127); return at; }
      for (q = 0; q < n; q++) {
        var o = 16 + q * 24, m = h.getUint32(o, true), l = h.getUint32(o + 4, true) * 3, step = h.getFloat32(o + 8, true), lo = [h.getFloat32(o + 12, true), h.getFloat32(o + 16, true), h.getFloat32(o + 20, true)], p = [0, 0, 0], g = [0, 0, 0], v0 = v, top = 0;
        for (c = 0; c < m; c++, v++) { for (y = 0; y < 3; y++) { i = next(i); p[y] += (x >>> 1) ^ -(x & 1); V[v * 4 + y] = lo[y] + p[y] * step; var d = a[k++]; g[y] += (d >>> 1) ^ -(d & 1); C[v * 16 + 12 + y] = g[y] * 4 + 2; } }
        for (c = 0; c < l; c++) { j = next(j); F[f++] = v0 + top - x; if (!x) top++; }
      }
      return { v: V, f: F };
    }
    function shapes(name) {
      if (places[name]) return places[name].wait; var g = (places[name] = { ready: false });
      g.wait = get(opt.base + "geo/" + name + ".geo" + (opt.v ? "?v=" + opt.v : "")).then(function (r) { return new Response(r.body.pipeThrough(new DecompressionStream("deflate"))).arrayBuffer(); }).then(function (raw) {
        if (places[name] !== g || S.lost) return; var a = unpack(raw); g.n = a.f.length; g.a = gl.createVertexArray(); gl.bindVertexArray(g.a);
        gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, a.v, gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 16, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.UNSIGNED_BYTE, true, 16, 12);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, a.f, gl.STATIC_DRAW); gl.bindVertexArray(null); g.ready = true; return g;
      }); g.wait.catch(function () { delete places[name]; }); return g.wait;
    }

    /* photographs */
    function eye(u, c, k, n, j) { gl.uniform3fv(u.cP, c.p); gl.uniform3fv(u.cR, c.r); gl.uniform3fv(u.cU, c.u); gl.uniform3fv(u.cF, c.f); gl.uniform4f(u.uV, k[0], k[1], k[2], k[3]); gl.uniform2f(u.uJ, j ? j[0] : 0, j ? j[1] : 0); gl.uniform2f(u.uN, n[0], n[1]); }
    // the camera of a photograph, or of the part of it that is kept (w: left, right, top, bottom)
    function lensOf(p) { var f = p.full, w = p.m.w, hw = w[1] - w[0], hh = (w[3] || 1) - (w[2] || 0); return [f.fx / hw, f.fx * f.a / hh, -(w[0] + w[1] - 1) / hw, ((w[2] || 0) + (w[3] || 1) - 1) / hh]; }
    // The graphics card gets a photograph ready in many small steps, one or two in every frame, so that the page goes on running evenly
    // meanwhile (all at once would stop it for a moment, again and again while somebody scrolls)
    var jobs = [], job = null, pumping = 0, beat = 0;
    function upload(p) { return new Promise(function (ok, no) { jobs.push({ p: p, ok: ok, no: no }); pump(); }); }
    function pump() { if (!pumping) { beat = 0; pumping = requestAnimationFrame(work); } }
    function work(ms) {
      pumping = 0; var dt = beat ? ms - beat : 16, n = S.hurry ? 8 : Math.max(1, Math.min(6, Math.round((S.cost ? 10 / S.cost : 2) * (S.moving ? 1 : 2) * (dt > 22 ? 0.5 : 1))), Math.floor(dt / 30)); beat = ms; // a fast graphics card takes more of them in one frame
      while (n-- > 0 && !S.lost) {
        if (!job) { if (!jobs.length) return; if (S.rank && jobs.length > 1) jobs.forEach(function (j) { j.at = S.rank(j.p.name); }); var best = 0; if (S.rank) jobs.forEach(function (j, i) { if (j.at < jobs[best].at) best = i; }); job = jobs.splice(best, 1)[0]; if (job.p.gone || !job.p.image) { job.ok(); job = null; n++; continue; } job.steps = null; }
        try { if (!job.steps) job.steps = stepsOf(job.p); if (job.p.gone) { job.steps.end(); job.ok(); job = null; continue; } job.steps.shift()(); if (!job.steps.length) { job.p.ready = true; job.ok(); job = null; } } catch (e) { var j = job; job = null; j.no(e); }
        gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.disable(gl.SCISSOR_TEST); gl.activeTexture(gl.TEXTURE0);
      }
      if (S.lost) { jobs.concat(job || []).forEach(function (j) { j.ok(); }); jobs = []; job = null; return; } if (job || jobs.length) pumping = requestAnimationFrame(work);
    }
    function stepsOf(p) {
      var g = places[p.full.o], W = p.image.width, H = p.image.height, img = tex(gl.LINEAR), f = gl.createFramebuffer(), list = [], half, full, rows = S.strips ? Math.max(64, Math.ceil(700000 / W)) : H, y; p.k = lensOf(p); p.near = range(Math.max(0.01, p.m.n * 0.6), FAR); p.size = [W, H];
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, W, H);
      function strip(y) { return function () { var h = Math.min(rows, H - y); gl.bindTexture(gl.TEXTURE_2D, img); gl.pixelStorei(gl.UNPACK_SKIP_ROWS, y); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, y, W, h, gl.RGBA, gl.UNSIGNED_BYTE, p.image); gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0); if (y + h >= H) { if (p.image.close) p.image.close(); p.image = null; } }; }
      for (y = 0; y < H; y += rows) list.push(strip(y));
      function look(w, h, ask) { var t = map(w, h, ask); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, t, 0); gl.drawBuffers([gl.NONE]); gl.viewport(0, 0, w, h); gl.disable(gl.SCISSOR_TEST); gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LESS); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT); if (ask) { gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 2); } gl.drawElements(gl.TRIANGLES, g.n, gl.UNSIGNED_INT, 0); gl.disable(gl.POLYGON_OFFSET_FILL); return t; }
      function from() { gl.useProgram(P.depth.p); eye(P.depth.u, p.full, p.k, p.near); gl.bindVertexArray(g.a); }
      list.push(function () { from(); full = look(W, H, false); }, function () { var q = Math.min(1, 2560 / W); from(); p.z = look(Math.round(W * q), Math.round(H * q), true); });
      function pass(prog, from, to, two, y, h) { var u = prog.u; gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, null, 0); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.viewport(0, 0, W, H); gl.enable(gl.SCISSOR_TEST); gl.scissor(0, y, W, h); gl.bindVertexArray(vao); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, to, 0); if (two && !p.c) second(); else if (two) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, p.c, 0); gl.drawBuffers(two ? [gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1] : [gl.COLOR_ATTACHMENT0]); gl.useProgram(prog.p); bind(0, from, u.uC); bind(1, full, u.uZ); gl.uniform2f(u.uE, 1 / W, 1 / H); gl.uniform2f(u.uN, p.near[0], p.near[1]); gl.uniform1f(u.uS, p.full.g || 1); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
      function room() { half = tex(gl.LINEAR); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, W, H); p.t = tex(gl.LINEAR_MIPMAP_LINEAR); gl.texStorage2D(gl.TEXTURE_2D, Math.floor(Math.log2(Math.max(W, H))) + 1, gl.RGBA8, W, H); if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, most); p.c = null; }
      // the cleaned copy needs few shades; a graphics card that cannot write it that way beside the photograph (asked once) gets it in full
      function second() { p.c = tex(gl.LINEAR); gl.texStorage2D(gl.TEXTURE_2D, 1, S.full ? gl.RGBA8 : gl.RGB565, W, H); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, p.c, 0); if (S.full == null) { S.full = gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE; if (S.full) { gl.deleteTexture(p.c); second(); } } }
      function part(n, run) { for (var i = 0; i < n; i++) (function (a, b) { list.push(function () { run(a, b - a); }); })(Math.round(H * i / n), Math.round(H * (i + 1) / n)); }
      list.push(room); part(Math.ceil(W * H / 1.3e6), function (y, h) { pass(P.dress, img, half, false, y, h); }); part(Math.ceil(W * H / 5e5), function (y, h) { pass(P.clean, half, p.t, true, y, h); });
      function clear() { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(f); gl.deleteTexture(img); gl.deleteTexture(half); gl.deleteTexture(full); }
      list.push(function () { clear(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, p.t); gl.generateMipmap(gl.TEXTURE_2D); });
      list.end = function () { clear(); [p.t, p.c, p.z].forEach(function (t) { if (t) gl.deleteTexture(t); }); p.t = p.c = p.z = null; if (p.image && p.image.close) p.image.close(); p.image = null; };
      return list;
    }
    // Every photograph is there in several sizes: name.avif (2560 points wide), name-x.avif (3840, for the stops of the walk, on very fine
    // screens), name-m.avif (the square part for phones), name-w.avif (all of it for phones, where the view follows somebody); name.webp and
    // name-m.webp are small ones for browsers that cannot read AVIF.
    // square: take the square picture (for upright screens), the full one, or, left out, what the whole scene uses
    S.load = function (name, square) {
      var p = S.pics[name]; if (p) return p.wait;
      var full = opt.data[name], phone = (square == null ? small : square) && full.m, all = phone && full.who != null, part = phone && !all, file = opt.base + name + (part ? "-m" : ""), end = opt.v ? "?v=" + opt.v : "";
      p = S.pics[name] = { name: name, full: full, asked: square, square: Boolean(part), m: part ? { n: full.m.n, w: full.m.w } : { n: full.n, w: full.win || [0, 1] }, ready: false };
      function open() { return createImageBitmap(p.blob, { premultiplyAlpha: "none", colorSpaceConversion: "none" }).catch(function () { return createImageBitmap(p.blob); }); }
      function fetched(url) { return get(url + end).then(function (r) { return r.blob(); }).then(function (b) { p.blob = b; return open(); }); }
      function plain() { return fetched(file + ".webp"); }
      function best() { return full.h && !S.plain ? fetched(file + (all ? "-w" : !part && full.x && S.fine ? "-x" : "") + ".avif").catch(function (e) { if (!p.blob) throw e; S.plain = true; return plain(); }) : plain(); }
      p.open = open; p.wait = Promise.all([shapes(full.o), best(), able]).then(function (a) { if (p.gone) return p; p.image = a[1]; return (S.lost ? Promise.resolve() : upload(p)).then(function () { p.used = turn; if (p.ready && opt.onload) opt.onload(name); return p; }); });
      p.wait.catch(function () { delete S.pics[name]; }); return p.wait;
    };
    // photographs far from the visitor leave the graphics card and come back when they are needed again
    S.keep = function (names) {
      Object.keys(S.pics).forEach(function (n) {
        var p = S.pics[n], on = names.indexOf(n) >= 0;
        if (!on && p.ready && !p.film) { [p.t, p.c, p.z].forEach(function (t) { gl.deleteTexture(t); }); p.t = p.c = p.z = null; p.ready = false; p.sleeps = true; }
        else if (on && p.sleeps && !p.waking) { p.waking = true; p.open().then(function (i) { if (p.gone || S.lost) { p.waking = false; return; } p.image = i; return upload(p).then(function () { p.waking = false; p.sleeps = !p.ready; if (p.ready && opt.onload) opt.onload(n); }); }).catch(function () { p.waking = false; }); }
      });
    };
    // forgets all pictures and films; the next ones come in the size for the given screen
    S.restart = function (phone) {
      Object.keys(S.pics).forEach(function (n) { var p = S.pics[n]; [p.t, p.c, p.z, p.film && p.film.t, p.film && p.film.w].forEach(function (t) { if (t) gl.deleteTexture(t); }); if (p.film) { p.film.v.pause(); p.film.v.remove(); } p.gone = true; p.ready = false; });
      S.pics = {}; small = Boolean(phone);
    };
    S.ready = function (name) { return Boolean(S.pics[name] && S.pics[name].ready); };
    // the two pictures around a point (0..1) of a way, among those that are here, one more beyond them (c), and the nearest of those that show
    // what these do not see (e; way.more, in scene.json: way, at)
    S.between = function (way, s) {
      var n = way.names, m = way.path.marks, i, a = -1, b = -1, p, c = null, e = null; (way.more || []).forEach(function (q) { if (S.ready(q) && (!e || Math.abs(opt.data[q].at - s) < Math.abs(opt.data[e].at - s))) e = q; });
      for (i = 0; i < n.length; i++) if (S.ready(n[i])) { if (m[i] <= s + 1e-6) a = i; else { b = i; break; } }
      if (a < 0) return { a: b < 0 ? null : n[b], b: null, p: 0 };
      if (b < 0) { for (i = a - 1; i >= 0; i--) if (S.ready(n[i])) return { a: n[a], b: n[i], p: 0, e: e }; return { a: n[a], b: null, p: 0, e: e }; }
      p = (s - m[a]) / (m[b] - m[a]); for (i = b + 1; i < n.length && !c; i++) if (S.ready(n[i])) c = n[i]; if (a > 0 && (p < 0.5 || !c)) { for (i = a - 1; i >= 0; i--) if (S.ready(n[i])) { c = n[i]; break; } }
      return { a: n[a], b: n[b], c: c, e: e, p: p };
    };

    // walking people: a small film (colour above, masks below) and the way of every person through the place
    S.film = function (name, video, info) {
      var p = S.pics[name]; if (!p) return; var k = info.ways.length, n = info.n, a = new Float32Array(n * k * 2 * 4);
      info.ways.forEach(function (w, j) { w.forEach(function (f, i) { if (!f) return; a.set(f.slice(0, 4), (j * 2 * n + i) * 4); a[((j * 2 + 1) * n + i) * 4] = f[4]; a[((j * 2 + 1) * n + i) * 4 + 1] = 1; }); });
      p.film = { v: video, i: info, a: a, k: 1, t: null, w: null, fresh: true };
      if (video.requestVideoFrameCallback) { var f = p.film, cb = function (now, m) { f.fresh = true; f.time = m.mediaTime; video.requestVideoFrameCallback(cb); }; f.callback = true; video.requestVideoFrameCallback(cb); }
    };
    // loads such a film from the folder film/ and keeps the video in the page, out of sight
    S.people = function (name, file) {
      var end = opt.v ? "?v=" + opt.v : "", v = document.createElement("video"); v.className = "film-source"; v.muted = true; v.loop = true; v.playsInline = true; v.setAttribute("playsinline", ""); v.setAttribute("muted", ""); v.setAttribute("aria-hidden", "true"); v.tabIndex = -1; v.preload = "auto"; v.src = opt.base + "film/" + file + ".mp4" + end;
      (opt.home || canvas.parentNode || document.body).appendChild(v);
      return get(opt.base + "film/" + file + ".json" + end).then(function (r) { return r.json(); }).then(function (j) {
        // some films start once and then go round in their last part: the smoke climbs, then it keeps on rising
        if (j.loop) { v.loop = false; v.addEventListener("ended", function () { v.currentTime = j.loop / j.fps; var go = v.play(); if (go) go.catch(function () {}); }); }
        S.film(name, v, j); return S.pics[name] && S.pics[name].film; });
    };
    function people(p, cam, k, d, second) {
      var f = p.film, i = f.i, u, j, can = f.v.videoWidth && f.v.readyState > 1, q = p.full; if (f.k <= 0.004) return;
      if (!P.film) P.film = program(PVS, PFS); u = P.film.u; gl.useProgram(P.film.p);
      if (!f.w) { f.w = tex(gl.NEAREST); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, i.n, i.ways.length * 2, 0, gl.RGBA, gl.FLOAT, f.a); }
      if (!f.t) { f.t = tex(gl.LINEAR); f.fresh = true; f.seen = false; }
      if (can && (f.fresh || !f.callback)) { f.seen = true; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, f.t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, f.v); f.fresh = false; }
      if (!f.seen) return;
      gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(false); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.bindVertexArray(vao); bind(0, f.t, u.uL); bind(1, f.w, u.uD); eye(u, cam, k, lens, cam.j); over(u, d, second);
      gl.uniform3fv(u.uP, q.p); gl.uniform3fv(u.uRr, q.r); gl.uniform3fv(u.uU, q.u); gl.uniform3fv(u.uF, q.f); gl.uniform2f(u.uK, q.fx, q.fx * q.a); gl.uniform4f(u.uA, i.cell[0], i.cell[1], i.size[0], i.size[1]); gl.uniform1f(u.uO, f.k);
      for (j = 0; j < i.ways.length; j++) { gl.uniform1i(u.uX, j); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
      gl.disable(gl.BLEND); gl.depthMask(true);
    }

    /* drawing */
    function bind(unit_, t, loc) { gl.activeTexture(gl.TEXTURE0 + unit_); gl.bindTexture(gl.TEXTURE_2D, t); if (loc) gl.uniform1i(loc, unit_); }
    // how the picture fills the screen, and how far the view may move sideways
    S.frame = function (cam, aspect, zoom) {
      var a = 16 / 9, q = cam.win, t = cam.q || 1;
      // the place fills only the upper part of a tall screen (0..1); the words stand below it
      if (t < 1) { var m = S.frame({ fx: cam.fx, pan: cam.pan, lift: cam.lift, win: q }, aspect / t, zoom); return { x: m.x, y: m.y * t, ox: m.ox, oy: m.oy * t + 1 - t }; }
      // a part of a photograph [left, right, top, bottom] fills the space like "object-fit: cover"
      if (q) { var ex = q[1] - q[0], ey = q[3] - q[2]; if (aspect > ex * a / ey) ey = ex * a / aspect; else ex = ey * aspect / a; var kx = zoom / ex, ky = zoom / ey; return { x: cam.fx * kx, y: cam.fx * a * ky, ox: -(q[0] + q[1] - 1) * kx, oy: (q[2] + q[3] - 1) * ky }; }
      var sx = Math.max(1, a / aspect) * zoom, sy = Math.max(1, aspect / a) * zoom, left = 1 - zoom / sx, high = 1 - zoom / sy, pan = clamp(cam.pan || 0, -left, left), lift = clamp(cam.lift || 0, -high, high); // the small rest at every edge is for the movement
      return { x: cam.fx * sx, y: cam.fx * a * sy, ox: -pan * sx, oy: -lift * sy };
    };
    function over(u, d, second) {
      var i = d.info || [0, 0, 0, 0]; gl.uniform1f(u.uM, d.two ? d.mode : 0); gl.uniform1i(u.uSecond, second ? 1 : 0); gl.uniform1f(u.uW, d.p || 0); gl.uniform1f(u.uT, d.time || 0); gl.uniform1f(u.uVig, d.vig == null ? 0.35 : d.vig); gl.uniform4f(u.uI, i[0], i[1], i[2], i[3]); gl.uniform1f(u.uCut, d.cam.q ? 1 - d.cam.q : 0); gl.uniform2f(u.uR, d.W, d.H); gl.uniform3f(u.uGlow, 0.2, 0.95, 0.78);
    }
    // how far the eye has moved away from the camera of a photograph, as the step of the nearest things on the screen
    function away(p, cam) { var j = cam.j || [0, 0], f = p.full, x = [0, 1, 2].map(function (o) { return cam.p[o] + cam.r[o] * j[0] + cam.u[o] * j[1] - f.p[o]; }), turned = 1 - dot(cam.f, f.f); return smooth(0.0004, 0.005, Math.hypot(x[0], x[1], x[2]) / p.m.n * f.fx + (turned > 1e-7 ? 0.0001 : 0)); }
    // list: the photographs of one place with their weights; the fourth only fills what the first three do not see
    function view(list, cam, zoom, d, second) {
      var g = places[list[0][0].full.o], f = S.frame(cam, d.W / d.H, zoom), j = cam.j || [0, 0], k = [f.x, f.y, f.ox + j[0] / cam.d * f.x, f.oy + j[1] / cam.d * f.y], u = P.scene.u, A = [[], [], [], [], [], [], []], i;
      gl.bindVertexArray(g.a); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LESS); gl.colorMask(false, false, false, false); gl.useProgram(P.depth.p); eye(P.depth.u, cam, k, lens, j); gl.drawElements(gl.TRIANGLES, g.n, gl.UNSIGNED_INT, 0); gl.colorMask(true, true, true, true);
      gl.useProgram(P.scene.p); eye(u, cam, k, lens, j); over(u, d, second);
      for (i = 0; i < 4; i++) {
        var q = list[i], p = q ? q[0] : null, c = p ? p.full : list[0][0].full; bind(i, p ? p.t : blank.t); bind(i + 4, p ? p.z : blank.z); bind(i + 8, p ? p.c : blank.t); if (p) p.used = turn;
        A[0].push.apply(A[0], c.p); A[1].push.apply(A[1], c.r); A[2].push.apply(A[2], c.u); A[3].push.apply(A[3], c.f); A[4].push.apply(A[4], p ? p.k : [1, 1, 0, 0]); A[5].push.apply(A[5], p ? [q[1], away(p, cam), p.size[0], p.size[1]] : [0, 1, 1, 1]); A[6].push.apply(A[6], p ? [p.near[0] * 0.5 + 0.5, p.near[1] * 0.5] : [1, 1]);
      }
      gl.uniform3fv(u.pP, A[0]); gl.uniform3fv(u.pR, A[1]); gl.uniform3fv(u.pU, A[2]); gl.uniform3fv(u.pF, A[3]); gl.uniform4fv(u.pK, A[4]); gl.uniform4fv(u.pW, A[5]); gl.uniform2fv(u.pN, A[6]); gl.uniform1f(u.uB, list[0][0].full.g ? 1 : 0);
      gl.depthFunc(gl.LEQUAL); if (second) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); } gl.drawElements(gl.TRIANGLES, g.n, gl.UNSIGNED_INT, 0); gl.disable(gl.BLEND);
      if (S.crowd) S.crowd.draw(list[0][0].full.live || list[0][0].full.o, cam, k, d, second);
      if (list[0][0].film) people(list[0][0], cam, k, d, second); else if (list[1] && list[1][0].film) people(list[1][0], cam, k, d, second);
    }
    // what people.js needs to draw into the same picture
    S.tools = { HEAD: HEAD, EYE: EYE, LAST: LAST, program: program, eye: eye, over: over, lens: lens, tex: tex, bind: bind,
      fine: function () { if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, most); },
      bind3: function (n, t) { gl.activeTexture(gl.TEXTURE0 + n); gl.bindTexture(gl.TEXTURE_3D, t); } };
    // How long the graphics card needs for a picture: S.cost is that time in milliseconds for a million points (0: not known)
    var clocks = null, asked = [], since = 0; S.cost = 0;
    function time(points) {
      if (clocks === null) clocks = gl.getExtension("EXT_disjoint_timer_query_webgl2") || false; if (!clocks) return null;
      while (asked.length && gl.getQueryParameter(asked[0].q, gl.QUERY_RESULT_AVAILABLE)) { var o = asked.shift(), v = gl.getParameter(clocks.GPU_DISJOINT_EXT) ? 0 : gl.getQueryParameter(o.q, gl.QUERY_RESULT) / 1e6; gl.deleteQuery(o.q); if (v > 0.05 && v < 1000) { v /= o.n; S.cost = S.cost ? S.cost + (v - S.cost) * (v > S.cost ? 0.5 : 0.12) : v; } }
      if (asked.length > 2 || since++ % 3) return null; var q = gl.createQuery(); gl.beginQuery(clocks.TIME_ELAPSED_EXT, q); return { q: q, n: points / 1e6 };
    }
    // Draws a photograph a few times, waits until it is really finished and says whether that takes longer than most milliseconds
    S.tooSlow = function (name, cam, w, h, most) {
      if (/[?&]fast/.test(location.search) || location.hostname === "127.0.0.1" && !/[?&]ask/.test(location.search)) return false;
      var px = new Uint8Array(4), best = 1e9, i, t, W = canvas.width, H = canvas.height; canvas.width = w; canvas.height = h;
      for (i = 0; i < 4 && best > most * 0.5; i++) { t = performance.now(); S.draw({ a: name, cam: cam, w: w, h: h }); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); t = performance.now() - t; if (i) best = Math.min(best, t); if (i && t > most * 4) break; }
      canvas.width = W; canvas.height = H; PV.found.card = card; PV.found.ms = Math.round(best * 10) / 10; PV.found.size = w + "x" + h; return best > most;
    };
    // d: { a, b, c, p, mode, cam, camB, info, time, zoom, vig, w, h }
    S.draw = function (d) {
      if (S.lost) return; var a = S.pics[d.a], b = d.b && S.pics[d.b], c = d.c && S.pics[d.c], e = d.e && S.pics[d.e], zoom = d.zoom || 1.04, k;
      if (!a || !a.ready) return; if (b && !b.ready) b = null; if (c && !c.ready) c = null; if (e && !(e.ready && e.full.o === a.full.o)) e = null; turn++;
      d.W = d.w || canvas.width; d.H = d.h || canvas.height; var watch = time(d.W * d.H); d.two = Boolean(b && d.mode && d.p > 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, d.W, d.H); gl.enable(gl.SCISSOR_TEST); gl.scissor(0, 0, d.W, d.H); gl.depthMask(true); gl.clearColor(0.027, 0.075, 0.129, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      if (d.mode) { view([[a, 1], null, d.c && c && c.full.o === a.full.o ? [c, 0.002] : null, e && [e, 0.0005]], d.cam, zoom, d, false); if (d.two) { gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT); view([[b, 1]], d.camB || d.cam, d.zoomB || zoom, d, true); } }
      else { k = b ? smooth(0.04, 0.96, d.p || 0) : 0; if (c === a || c === b) c = null; view([[a, Math.max(1 - k, 0.002)], b && [b, Math.max(k, 0.002)], c && [c, 0.0005], e && [e, 0.0005]], d.cam, zoom, d, false); }
      gl.disable(gl.SCISSOR_TEST); if (watch) { gl.endQuery(clocks.TIME_ELAPSED_EXT); asked.push(watch); }
    };
    // where a point of the place lands on the screen (0..1), or null when it is behind the camera
    S.spot = function (q, cam, zoom, aspect) {
      var k = S.frame(cam, aspect || canvas.width / canvas.height, zoom || 1.04), j = cam.j || [0, 0], d = [q[0] - cam.p[0], q[1] - cam.p[1], q[2] - cam.p[2]], z = dot(d, cam.f); if (z < 0.05) return null;
      return [(((dot(d, cam.r) - j[0]) * k.x) / z + k.ox + j[0] / cam.d * k.x) * 0.5 + 0.5, 0.5 - (((dot(d, cam.u) - j[1]) * k.y) / z + k.oy + j[1] / cam.d * k.y) * 0.5, z];
    };
    // where a point of the photograph (0..1) lands on the screen, seen with the given camera
    S.spotUV = function (name, uv, z, cam, zoom, aspect) { var f = opt.data[name], x = uv[0] * 2 - 1, y = 1 - uv[1] * 2; return S.spot([0, 1, 2].map(function (o) { return f.p[o] + f.f[o] * z + f.r[o] * x / f.fx * z + f.u[o] * y / (f.fx * f.a) * z; }), cam, zoom, aspect); };
    // A narrow screen shows a part of a place. Where a place is about one person (who), the view turns with that person, the way a camera on
    // a wall turns, and rests while he is well inside. t keeps where it looks; an empty t begins where the person stands
    S.follow = function (cam, name, t, ms, aspect, zoom) {
      var f = opt.data[name], C = S.crowd, place = f.live || f.o, L = C && C.places[place], half = cam.fx / S.frame(cam, aspect || canvas.width / canvas.height, zoom || 1.04).x, to = cam.pan || 0, k = clamp(ms, 0, 64) / 1000;
      var q = L && L.ready ? C.at(place, C.time[place] || 0).filter(function (p) { return p.a === L.list[f.who]; })[0] : null, x = q && S.spot([q.x, q.y, 1], { p: f.p, r: f.r, u: f.u, f: f.f, fx: f.fx, d: f.d }, 1, f.a);
      if (x && x[0] > 0 && x[0] < 1) { x = x[0] * 2 - 1; to = clamp(to, x - half * 0.34, x + half * 0.34); }
      to = clamp(to, half - 1, 1 - half); if (t.x == null) { t.x = to; t.v = 0; } t.v += (9 * (to - t.x) - 6 * t.v) * k; t.x += t.v * k; cam.pan = t.x; return cam;
    };
    // the largest side step that still looks clean, from the nearest and the main distance of the picture
    S.room = function (name) { var f = opt.data[name], n = S.pics[name] ? S.pics[name].m.n : f.n; return 0.030 / f.fx / Math.max(Math.abs(1 / f.d - 1 / n), 0.55 / f.d); };
    // the camera of a still view moves gently aside, and never so far that an edge of the picture comes into view
    S.hold = function (cam, name, j, zoom, aspect) {
      var f = opt.data[name], n = S.pics[name] ? S.pics[name].m.n : f.n, t = cam.q || 1, k = S.frame({ fx: cam.fx, pan: cam.pan, lift: cam.lift, win: cam.win }, (aspect || canvas.width / canvas.height) / t, zoom || 1.04);
      var W = S.pics[name] ? S.pics[name].m.w : cam.win || [0, 1], w = [W[0], W[1], W[2] || 0, W[3] || 1], near = Math.max(0, 1 / n - 1 / cam.d), far = 1 / cam.d, x = k.x / f.fx, y = k.y / (f.fx * f.a);
      // what is left of the picture beyond the four edges of the screen
      var right = x * (w[1] * 2 - 1) + k.ox - 1, left = x * (1 - w[0] * 2) - k.ox - 1, top = y * (1 - w[2] * 2) + k.oy - 1, low = y * (w[3] * 2 - 1) - k.oy - 1;
      function soft(v, a, b, m) { var l = 0.92 * Math.min(a / Math.max(m * near, 1e-6), b / (m * far)); return l > 0 ? l * Math.tanh(v / l) : 0; }
      return [j[0] > 0 ? soft(j[0], right, left, k.x) : soft(j[0], left, right, k.x), j[1] > 0 ? soft(j[1], top, low, k.y) : soft(j[1], low, top, k.y)];
    };

    canvas.addEventListener("webglcontextlost", function (e) { e.preventDefault(); S.lost = true; asked = []; clocks = null; if (S.crowd) S.crowd.lost(); if (opt.onlost) opt.onlost(); });
    // the browser took the graphics away and gave them back: all pictures are read once more (from its own store), the films go on
    canvas.addEventListener("webglcontextrestored", function () {
      S.lost = false; boot(); if (S.crowd) S.crowd.back();
      Object.keys(S.pics).forEach(function (n) { var old = S.pics[n], f = old.film; old.gone = true; delete S.pics[n]; S.load(n, old.asked).then(function (p) { if (f) { f.t = f.w = null; f.fresh = true; p.film = f; } }, function () {}); });
      if (opt.onback) opt.onback();
    });
    boot();
    return S;
  };
  /* A BOX ROUND A PERSON, as our software draws it: corners, a thin frame and a name. PV.names writes the names when all boxes are drawn */
  // low (0..1): how much of the name stands below the box instead of above it, where there is no room above
  PV.box = function (pen, x0, y0, x1, y1, c, col, label, k, far, low) {
    var g = (1 - k) * 14 * c, w, h, l, tw, th = 22 * c; x0 -= g; y0 -= g; x1 += g; y1 += g; w = x1 - x0; h = y1 - y0; l = Math.min(w, h) * 0.26;
    pen.strokeStyle = col; pen.lineWidth = c; pen.globalAlpha = k * 0.35; pen.strokeRect(x0, y0, w, h);
    pen.globalAlpha = k; pen.lineWidth = 2.25 * c; pen.beginPath();
    pen.moveTo(x0, y0 + l); pen.lineTo(x0, y0); pen.lineTo(x0 + l, y0); pen.moveTo(x1 - l, y0); pen.lineTo(x1, y0); pen.lineTo(x1, y0 + l); pen.moveTo(x1, y1 - l); pen.lineTo(x1, y1); pen.lineTo(x1 - l, y1); pen.moveTo(x0 + l, y1); pen.lineTo(x0, y1); pen.lineTo(x0, y1 - l); pen.stroke();
    if (label) { pen.font = "600 " + 12.5 * c + "px Geist, sans-serif"; tw = pen.measureText(label).width + 14 * c; low = low || 0; pen.names = pen.names || []; [[y0 - th - 5 * c, 1 - low], [y1 + 5 * c, low]].forEach(function (v) { if (v[1] > 0.01) pen.names.push({ x: x0 - c, y: v[0], w: tw, h: th, c: c, col: col, text: label, k: k * v[1], far: far || 0 }); }); }
    pen.globalAlpha = 1;
  };
  // two names never lie over each other: the nearer person keeps the name
  PV.names = function (pen) {
    var done = [], W = pen.canvas.width; (pen.names || []).sort(function (a, b) { return a.far - b.far; }).forEach(function (n) {
      n.x = clamp(n.x, 4 * n.c, Math.max(4 * n.c, W - n.w - 4 * n.c)); // a name never leaves the picture
      if (done.some(function (m) { return n.x < m.x + m.w && n.x + n.w > m.x && n.y < m.y + m.h && n.y + n.h > m.y; })) return; done.push(n);
      pen.globalAlpha = n.k; pen.fillStyle = n.col; pen.beginPath(); if (pen.roundRect) pen.roundRect(n.x, n.y, n.w, n.h, 5 * n.c); else pen.rect(n.x, n.y, n.w, n.h); pen.fill();
      pen.font = "600 " + 12.5 * n.c + "px Geist, sans-serif"; pen.fillStyle = "#071321"; pen.textBaseline = "middle"; pen.fillText(n.text, n.x + 7 * n.c, n.y + n.h / 2 + 0.5 * n.c);
    });
    pen.names = []; pen.globalAlpha = 1;
  };

  PV.vec = { dot: dot, unit: unit, cross: cross };

  // ?check in the address: a small note with the graphics card, its time for one picture and the frames of the last second
  if (/[?&]check/.test(location.search)) {
    var note = document.createElement("pre"), beats = []; note.style.cssText = "position:fixed;left:8px;bottom:8px;z-index:99;margin:0;padding:8px 10px;font:13px/1.5 monospace;color:#fff;background:#071321;white-space:pre-wrap;max-width:90vw"; document.body.appendChild(note);
    requestAnimationFrame(function step(ms) {
      beats.push(ms); while (beats[0] < ms - 1000) beats.shift(); var worst = 0; beats.forEach(function (b, i) { if (i) worst = Math.max(worst, b - beats[i - 1]); });
      if (Math.floor(ms / 250) !== Math.floor((beats[beats.length - 2] || 0) / 250)) note.textContent = "frames " + beats.length + "  longest " + Math.round(worst) + " ms\n" + (PV.found.card || "no 3D asked") + "\n" + (PV.found.ms ? PV.found.ms + " ms a picture, " + PV.found.size : "") + "\n" + ["3D", "3D, light", "film"][level] + "  " + window.innerWidth + "x" + window.innerHeight + " @" + window.devicePixelRatio;
      requestAnimationFrame(step);
    });
  }
})();
