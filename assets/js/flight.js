/* =====================================================================
   PiVisen AI: real 3D places in the browser (WebGL2, no library)
   ---------------------------------------------------------------------
   Every place was built in 3D by us and photographed from many points.
   For each photograph we keep the picture, the exact distance of every
   point in it and the numbers of the camera. From these three things
   this file rebuilds the place as a surface with about 230,000 points,
   so the visitor can move through it, and joins two photographs into
   one view while the camera flies from the first to the second.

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
  PV.late = function (list) { list.sort(function (a, b) { return a - b; }); var n = list.length; return list[n >> 1] > 26 && !(list[Math.floor(n * 0.15)] > 30 && list[Math.floor(n * 0.85)] < 37); };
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
  var HEAD = "#version 300 es\nprecision highp float; precision highp int; precision highp usampler2D; precision highp sampler2D;\n";
  // Puts every point of a photograph back to its true place, then looks at it with the new camera
  var VS = HEAD + [
    "uniform usampler2D uZ; uniform ivec3 uG; uniform vec4 uW; uniform float uN; uniform vec3 uP,uR,uU,uF; uniform vec2 uK;",
    "uniform vec3 cP,cR,cU,cF; uniform vec4 uV; uniform vec2 uJ; uniform float uBack; out vec2 vUV; out float vD,vE;",
    "float at(ivec2 p){ return float(texelFetch(uZ,clamp(p,ivec2(0),uG.xy-1),0).r); }",
    "void main(){",
    "  int w=uG.x/uG.z, i=gl_VertexID; ivec2 c=ivec2(i%w,i/w); ivec2 q=min(c*uG.z+uG.z/2,uG.xy-1); ivec2 e=ivec2(w,uG.y/uG.z)-1;",
    "  float k=at(q), s=k/65535.0, z=uN/max(s,1e-4); int g=uG.z;",
    // a flat surface has no bend here; a big one means that a near thing ends at this point and something far begins
    "  float bend=max(abs(at(q+ivec2(g,0))+at(q-ivec2(g,0))-2.0*k),abs(at(q+ivec2(0,g))+at(q-ivec2(0,g))-2.0*k))/max(k,1.0); vE=smoothstep(0.06,0.10,bend);",
    "  vec2 uv=(vec2(q)+0.5)/vec2(uG.xy); if(c.x==0)uv.x=0.0; if(c.x==e.x)uv.x=1.0; if(c.y==0)uv.y=0.0; if(c.y==e.y)uv.y=1.0;",
    "  vec2 full=mix(uW.xy,uW.zw,uv), n=vec2(full.x*2.0-1.0,1.0-full.y*2.0);",
    "  vec3 d=uP+uF*z+uR*(n.x/uK.x*z)+uU*(n.y/uK.y*z)-cP; float Z=dot(d,cF);",
    "  vUV=uv; vD=Z; float X=(dot(d,cR)-uJ.x)*uV.x+Z*uV.z, Y=(dot(d,cU)-uJ.y)*uV.y+Z*uV.w; const float a=0.02,b=400.0;",
    // the hidden side stands a little further back, so it never shines through the photograph
    "  gl_Position=vec4(X,Y,(b+a)/(b-a)*Z-2.0*a*b/(b-a)/(1.0+0.03*uBack),Z);",
    "}"
  ].join("\n");
  // Colour, and in alpha how well this photograph shows the point (stretched places count little)
  var FS = HEAD + [
    "in vec2 vUV; in float vD,vE; uniform sampler2D uT; uniform vec4 uS; uniform float uEdge,uFar; uniform highp float uBack; layout(location=0) out vec4 o; layout(location=1) out vec4 d; layout(location=2) out vec4 f;",
    "uniform usampler2D uZ; uniform ivec3 uG; uniform vec4 uW; uniform float uN; uniform vec3 uP,uR,uU,uF,cP,cF; uniform vec2 uK;",
    // a point of the grid: how far it is from the new camera, how far it was in the photograph, and its stored value
    "vec3 corner(ivec2 c){ ivec2 q=min(c*uG.z+uG.z/2,uG.xy-1); float k=float(texelFetch(uZ,q,0).r), z=uN/max(k/65535.0,1e-4); vec2 w=mix(uW.xy,uW.zw,(vec2(q)+0.5)/vec2(uG.xy)), n=vec2(w.x*2.0-1.0,1.0-w.y*2.0); return vec3(dot(uP+uF*z+uR*(n.x/uK.x*z)+uU*(n.y/uK.y*z)-cP,cF),z,k); }",
    "void main(){",
    "  vec2 x=dFdx(vUV)*uS.xy, y=dFdy(vUV)*uS.xy; float a=dot(x,x), b=dot(x,y), c=dot(y,y), t=a+c, r=sqrt(max((a-c)*(a-c)+4.0*b*b,0.0)), m=sqrt(max((t-r)*0.5,0.0))/uS.z;",
    "  vec2 uv=vUV, gx=x, gy=y, g=vec2(dFdx(vD),dFdy(vD)), gi=vec2(dFdx(1.0/vD),dFdy(1.0/vD)); float D=vD; if(uBack>0.5){ if(vE>0.94&&m<0.40) discard; }",
    // a cell of the grid between a near and a far thing: the near thing keeps the outline it has in the photograph,
    // and where the two have moved apart there is a hole, in which the surface behind (PEEL) is seen
    "  else if(vE>0.9){",
    "    ivec2 i=clamp(ivec2(floor((vUV*vec2(uG.xy)-0.5-float(uG.z/2))/float(uG.z))),ivec2(0),uG.xy/uG.z-2); vec3 A=corner(i), B=corner(i+ivec2(1,0)), C=corner(i+ivec2(0,1)), E=corner(i+ivec2(1,1));",
    "    vec4 k=vec4(A.z,B.z,C.z,E.z); float hi=max(max(k.x,k.y),max(k.z,k.w)), lo=min(min(k.x,k.y),min(k.z,k.w));",
    // (the sharpness of the photograph is taken from its size on the screen here: the cell itself can be squeezed to nothing)
    "    if(hi>lo*1.08){ gx=vec2(uS.z,0.0); gy=gx.yx; vec4 n=step(vec4((hi+lo)*0.5),k), Z=vec4(A.x,B.x,C.x,E.x); float l=dot(n,vec4(1.0)), Zn=dot(n,Z)/l, Zf=dot(1.0-n,Z)/(4.0-l), zn=dot(n,vec4(A.y,B.y,C.y,E.y))/l, span=Zf-Zn;",
    // h: how far this point is from the near to the far corner in the photograph, w: the same on the screen, s: how much wider the cell is now
    "      if(Zn>0.001&&span>0.001){ float h=clamp((vD-Zn)/span,0.0,1.0), v=1.0/Zn-1.0/Zf, w=clamp((1.0/Zn-1.0/vD)/v,0.0,1.0), mn=uS.w*Zn/max(zn,0.0001), det=x.x*y.y-x.y*y.x; g/=span; vec2 G=vec2(y.y*g.x-x.y*g.y,x.x*g.y-y.x*g.x)/(abs(det)<1e-12?1e-12:det);",
    // a triangle that lies wholly on one of the two sides has no outline in it: it keeps its colour
    "        if(length(G)*uS.x*float(uG.z)<0.25*float(uG.x)) D=h<0.5?Zn:Zf; else {",
    "        float s=length(G)*uS.z*mn*v/max(length(gi),1e-9), T=w*s; if(s>1.5&&T>0.3&&h<0.99) discard; T=min(T,1.0); uv+=G/max(dot(G,G),1e-9)*(T-h)/uS.xy; m=mn; D=T<0.5?Zn:Zf; } } } }",
    // a thin rest of a torn cell: the surface behind is the better picture
    "  if(uBack<0.5&&vE>0.02&&m<0.12) discard;",
    "  float q=smoothstep(0.10,0.36,m); vec2 e=min(vUV,1.0-vUV); q*=mix(1.0,smoothstep(0.0,0.045,e.x)*smoothstep(0.0,0.06,e.y),uEdge);",
    "  vec3 col=textureGrad(uT,uv,gx/uS.xy,gy/uS.xy).rgb;",
    "  o=vec4(col,mix(0.008+0.992*q,0.004+0.296*q,uBack)); vec3 b3=fract(min(D/256.0,0.9999)*vec3(1.0,255.0,65025.0)); b3-=b3.yzz*vec3(1.0/255.0,1.0/255.0,0.0); d=vec4(b3,1.0);",
    // for the places no photograph shows: good points count, and the farther ones count most
    "  float w=smoothstep(0.45,0.95,q)*mix(0.03,1.0,smoothstep(0.35,1.0,D/uFar)); f=vec4(col*w,w);",
    "}"
  ].join("\n");
  // The hidden side: where a near thing ends, the far surface is continued behind it, a few points further with every round
  var PEEL = HEAD + [
    "uniform usampler2D uZ; uniform sampler2D uC; uniform int uI; uniform float uL; layout(location=0) out vec4 o; layout(location=1) out uvec4 z;",
    "void main(){",
    "  ivec2 p=ivec2(gl_FragCoord.xy), e=textureSize(uZ,0)-1; float s=float(texelFetch(uZ,p,0).r), n=0.0, d=0.0; vec3 c=vec3(0.0);",
    "  if(uI==0){ o=vec4(textureLod(uC,(vec2(p)+0.5)/vec2(e+1),uL).rgb,1.0); z=uvec4(uint(s)); return; }",
    // the last rounds: every new point is mixed with the points of the same surface around it, so the continued part shows no streaks
    "  if(uI>99){ vec4 k=texelFetch(uC,p,0); c=k.rgb; n=1.0; if(k.a<0.5) for(int i=0;i<4;i++){ ivec2 q=clamp(p+ivec2(i<2?i*2-1:0,i<2?0:i*2-5),ivec2(0),e); float t=float(texelFetch(uZ,q,0).r); if(abs(t-s)<0.07*max(s,t)){ c+=texelFetch(uC,q,0).rgb; n+=1.0; } } o=vec4(c/n,k.a); z=uvec4(uint(s)); return; }",
    // alpha 0: this point keeps its value from now on. In the first round these are the points of the far side, right beside a near thing
    "  vec4 k=texelFetch(uC,p,0); float near=0.0; if(k.a>0.5) for(int i=0;i<4;i++){ ivec2 q=clamp(p+ivec2(i<2?i*2-1:0,i<2?0:i*2-5),ivec2(0),e); float t=float(texelFetch(uZ,q,0).r); if(t<s*0.93){ n+=1.0; d+=t; c+=texelFetch(uC,q,0).rgb; } else if(t*0.93>s) near=1.0; }",
    "  if(n>0.0){ o=vec4(c/n,0.0); z=uvec4(uint(d/n)); } else { o=vec4(k.rgb,uI==1&&near>0.5?0.0:k.a); z=uvec4(uint(s)); }",
    "}"
  ].join("\n");
  var QUAD = HEAD + "out vec2 v; void main(){ vec2 p=vec2(gl_VertexID%2,gl_VertexID/2); v=p; gl_Position=vec4(p*2.0-1.0,0,1); }";
  // Joins the two views: 0 one place, 1 an iris that opens, 2 a wave of light that measures the room
  var JOIN = HEAD + [
    "in vec2 v; uniform sampler2D A,B,dA,dB,fA,fB; uniform float uM,uT,uP,uVig,uCut; uniform vec4 uI; uniform vec2 uR; uniform vec3 uGlow; out vec4 o;",
    "float dep(vec4 c){ return dot(c.rgb,vec3(1.0,1.0/255.0,1.0/65025.0))*256.0; }",
    "float hash(vec2 p){ vec3 q=fract(vec3(p.xyx)*0.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }",
    // fills a gap from its surroundings: from the widest look to the closest one, as far as there is something to see
    "vec3 fill(sampler2D t,sampler2D s,float two){ vec3 c=vec3(0.05,0.07,0.1); for(float l=8.0;l>0.5;l-=1.0){ vec4 k=textureLod(t,v,l); if(two>0.5) k+=textureLod(s,v,l); c=mix(c,k.rgb/max(k.a,1e-4),clamp(l>7.5?k.a*1e4:k.a*(l>4.5?9.0:5.0)-0.02,0.0,1.0)); } return c; }",
    // how solid the picture is at this point: the mean of a small ring, so the outline of a near thing is a smooth line and not a stair
    "float solid(sampler2D t,float m){ vec2 r=vec2(1.0,uR.x/uR.y)*0.0019; float s=m*2.0; for(int i=0;i<10;i++){ float g=float(i)*0.6283+0.39; s+=texture(t,v+vec2(cos(g),sin(g))*r*(i%2==0?1.0:3.2)).a; } return s/12.0; }",
    // the picture without crumbs: a speck of the hidden side inside the photograph, or a lost bit of the photograph beside it, takes the colour of its surroundings
    // (an empty or badly stretched point has no colour of its own, so it never takes part)
    "vec4 one(sampler2D t,vec2 q){ vec2 z=vec2(textureSize(t,0)); return texture(t,(floor(q*z)+0.5)/z); }",
    "vec4 calm(sampler2D t){ vec4 a=one(t,v); vec2 r=1.7*max(1.0,uR.y/800.0)/uR; float n=0.0, w=0.0; vec3 p=vec3(0.0), h=vec3(0.0); bool in_=a.a>0.5; if(in_){ vec4 k=texture(t,v); if(k.a>0.5) a=k; }",
    "  for(int i=0;i<16;i++){ if(i==8&&in_&&n>7.5) return a; float g=float(i)*0.7854+(i<8?0.0:0.39), u=i<8?2.0:1.0; vec4 k=one(t,v+vec2(cos(g),sin(g))*r*(i<8?1.0:2.1)); if(k.a>0.5){ n+=1.0; p+=k.rgb; } else if(k.a>0.04){ h+=k.rgb*u; w+=u; } }",
    "  if(in_){ float l=smoothstep(6.0,3.0,n); return mix(a,w>0.0?vec4(h/w,0.3):vec4(a.rgb,0.0),l); } if(a.a>0.04) a.rgb=(a.rgb*2.0+h)/(w+2.0); else if(w+n>0.0) a.rgb=w>0.0?h/w:p/n; float l=smoothstep(7.0,11.0,n); return mix(a,vec4(p/max(n,1.0),0.9),l); }",
    // how much a photograph counts here: clean places fully, ragged ones and the hidden side only where the other one is no better
    "float worth(float h,float s){ return smoothstep(0.30,0.95,h)*s*s*s+0.03*h; }",
    "void main(){",
    "  vec2 px=v*uR; vec4 a=calm(A); float ha=a.a; if(uM>0.5&&ha<0.26) a.rgb=mix(fill(fA,fA,0.0),a.rgb,smoothstep(0.05,0.26,ha)); vec3 c=a.rgb;",
    "  if(uM<0.5){ if(uP>0.0){",
    "    vec4 b=calm(B); float hb=b.a; a.a=worth(ha,solid(A,ha)); b.a=worth(hb,solid(B,hb)); float za=dep(texture(dA,v)), zb=dep(texture(dB,v)), k=smoothstep(0.03,0.97,uP), wa=a.a*a.a*max(1.0-k,0.0015), wb=b.a*b.a*max(k,0.0015);",
    // the nearer surface wins where the two photographs disagree
    "    float na=smoothstep(0.92,0.82,za/max(zb,0.001)), nb=smoothstep(0.92,0.82,zb/max(za,0.001)); wb*=1.0-na*a.a*0.94*smoothstep(1.0,0.86,uP); wa*=1.0-nb*b.a*0.94*smoothstep(0.0,0.14,uP);",
    "    c=(a.rgb*wa+b.rgb*wb)/max(wa+wb,1e-12); float good=max(ha*smoothstep(1.0,0.985,uP),hb*smoothstep(0.0,0.015,uP)); if(good<0.26) c=mix(fill(fA,fB,1.0),c,smoothstep(0.05,0.26,good)); }",
    "    else if(ha<0.26) c=mix(fill(fA,fA,0.0),c,smoothstep(0.05,0.26,ha)); }",
    "  else if(uM<1.5){",
    "    vec2 q=(v-uI.xy)*vec2(uR.x/uR.y,1.0); float r=length(q), e=uI.z, s=uI.w, small=smoothstep(1.5,0.5,e), t=clamp(r/max(e,0.001),0.0,1.0); vec3 b=texture(B,v+(v-uI.xy)*t*t*t*0.30*small).rgb*mix(1.0,1.0-t*t*t*0.75,small);",
    "    float open=1.0-smoothstep(e-s,e,r), rim=exp(-abs(r-e)/max(s*0.7,0.004)); vec3 out_=a.rgb*mix(1.0,smoothstep(e*0.96,e*1.7+0.02,r),smoothstep(0.0,0.12,e)); c=mix(out_,b,open)+uGlow*rim*0.6*smoothstep(0.01,0.10,e)*smoothstep(1.5,0.7,e); }",
    "  else {",
    "    vec4 b=texture(B,v); float zb=dep(texture(dB,v)), f=uI.x, w=uI.y, s=f-zb, m=smoothstep(-w*0.03,w*0.03,s), on=smoothstep(0.0,0.06,uP)*smoothstep(1.0,0.86,uP), l=exp(-abs(s)/(w*0.03)), tail=step(0.0,s)*exp(-s/(w*0.45));",
    "    vec2 cell=abs(fract(px/7.0)-0.5); float dots=smoothstep(0.40,0.12,length(cell)); c=mix(a.rgb*(1.0-0.45*on*exp(s/(w*0.6))),b.rgb,m); c+=uGlow*(l*0.8+tail*dots*0.42)*on; }",
    "  if(uCut>0.0) c=mix(vec3(0.027,0.075,0.129),c,smoothstep(uCut-0.004,uCut+0.24*min(1.0,uCut*5.0),v.y));",
    "  vec2 g=v-0.5; c*=1.0-uVig*dot(g,g)*1.1; c+=(hash(px+fract(uT)*91.7)-0.5)/150.0; o=vec4(c,1.0);",
    "}"
  ].join("\n");
  // A walking person: a small upright picture at the true place of that person. The ten squares at the foot of the film tell which frame it is
  var PVS = HEAD + [
    "uniform sampler2D uL,uD; uniform int uI; uniform vec4 uA,uV; uniform vec3 uP,uR,uU,uF,cP,cR,cU,cF; uniform vec2 uK,uJ; out vec2 vC;",
    "void main(){",
    "  int n=0; for(int b=0;b<10;b++) if(texelFetch(uL,ivec2(b*16+8,int(uA.w)-8),0).g>0.5) n+=1<<b; n=min(n,textureSize(uD,0).x-1);",
    "  vec4 w=texelFetch(uD,ivec2(n,uI*2),0), e=texelFetch(uD,ivec2(n,uI*2+1),0); vec2 c=vec2(gl_VertexID%2,gl_VertexID/2), uv=mix(w.xy,w.zw,c); float z=e.x;",
    "  vec3 d=uP+uF*z+uR*((uv.x*2.0-1.0)/uK.x*z)+uU*((1.0-uv.y*2.0)/uK.y*z)-cP; float Z=dot(d,cF);",
    "  vC=(vec2(float(uI)*uA.x,0.0)+mix(vec2(1.0),uA.xy-1.0,c))/uA.zw; gl_Position=e.y>0.5&&Z>0.3?vec4((dot(d,cR)-uJ.x)*uV.x+Z*uV.z,(dot(d,cU)-uJ.y)*uV.y+Z*uV.w,0.0,Z):vec4(2.0,2.0,2.0,1.0);",
    "}"
  ].join("\n");
  var PFS = HEAD + "in vec2 vC; uniform sampler2D uL; uniform vec4 uA; uniform float uO; out vec4 o; void main(){ float a=texture(uL,vC+vec2(0.0,uA.y/uA.w)).g; o=vec4(texture(uL,vC).rgb,smoothstep(0.05,0.95,a)*uO); }";

  /* THE SCENE ----------------------------------------------------------- */
  PV.supported = function () {
    try { return Boolean(window.WebGL2RenderingContext && window.DecompressionStream && window.createImageBitmap); } catch (e) { return false; }
  };
  var CONTEXT = { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: "high-performance", preserveDrawingBuffer: false };

  PV.Scene = function (canvas, opt) {
    var gl = canvas.getContext("webgl2", opt.context || CONTEXT);
    if (!gl) throw new Error("no WebGL2");
    var S = { gl: gl, canvas: canvas, pics: {}, scale: 1, step: opt.step || 1, lost: false }, small = Boolean(opt.small), P = {}, strips = {}, views = [], vao, aniso;

    function shader(type, src) { var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s)); return s; }
    function program(v, f) {
      var p = gl.createProgram(), u = {}, i, n; gl.attachShader(p, shader(gl.VERTEX_SHADER, v)); gl.attachShader(p, shader(gl.FRAGMENT_SHADER, f)); gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p));
      for (i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0; i < n; i++) { var a = gl.getActiveUniform(p, i); u[a.name] = gl.getUniformLocation(p, a.name); }
      return { p: p, u: u };
    }
    function boot() {
      P.mesh = program(VS, FS); P.join = program(QUAD, JOIN); P.peel = program(QUAD, PEEL); P.film = null; strips = {}; views = [];
      vao = gl.createVertexArray(); aniso = gl.getExtension("EXT_texture_filter_anisotropic");
      gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    }
    function tex(filter, wrap) { var t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter === gl.NEAREST ? gl.NEAREST : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap || gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap || gl.CLAMP_TO_EDGE); return t; }
    // one long ribbon of triangles over all points of a photograph
    function strip(w, h) {
      var key = w + "x" + h; if (strips[key]) return strips[key];
      var n = (h - 1) * (w * 2 + 1), a = new Uint32Array(n), k = 0, x, y;
      for (y = 0; y < h - 1; y++) { for (x = 0; x < w; x++) { a[k++] = y * w + x; a[k++] = (y + 1) * w + x; } a[k++] = 0xffffffff; }
      var b = gl.createBuffer(); gl.bindVertexArray(null); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, b); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, a, gl.STATIC_DRAW);
      return (strips[key] = { b: b, n: n });
    }
    function view(i, w, h) {
      for (var o = 0; o < views.length; o++) if (views[o].i === i && views[o].w === w && views[o].h === h) return views[o];
      var v = { i: i, w: w, h: h, f: gl.createFramebuffer() }; views.push(v);
      if (views.length > (opt.sizes || 2)) { var old = views.shift(); gl.deleteTexture(old.c); gl.deleteTexture(old.d); gl.deleteTexture(old.m); gl.deleteRenderbuffer(old.r); gl.deleteFramebuffer(old.f); gl.deleteFramebuffer(old.g); }
      v.c = tex(gl.LINEAR); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      v.d = tex(gl.NEAREST); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      v.m = tex(gl.LINEAR_MIPMAP_LINEAR); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      v.r = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, v.r); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
      gl.bindFramebuffer(gl.FRAMEBUFFER, v.f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, v.c, 0); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, v.d, 0); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT2, gl.TEXTURE_2D, v.m, 0); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, v.r); gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1, gl.COLOR_ATTACHMENT2]);
      v.g = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, v.g); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, v.c, 0);
      return v;
    }

    /* pictures: the photograph (WebP) and its distances (16 bit, packed) */
    function unpack(buf, g) {
      return new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream("deflate"))).arrayBuffer().then(function (raw) {
        var b = new Uint8Array(raw), w = g[0], h = g[1], n = w * h, z = new Uint16Array(n), x, y, i = 0;
        // every point is guessed from its neighbours; the file holds only the error of the guess, in steps of 12
        for (y = 0; y < h; y++) for (x = 0; x < w; x++, i++) {
          var k = b[i] | (b[i + n] << 8), v = x ? (y ? z[i - 1] + z[i - w] - z[i - w - 1] : z[i - 1]) : y ? z[i - w] : 0;
          v = (v < 0 ? 0 : v > 65535 ? 65535 : v) + ((k >>> 1) ^ -(k & 1)) * 12; z[i] = v < 0 ? 0 : v > 65535 ? 65535 : v;
        }
        return z;
      });
    }
    function get(url) { return fetch(url, { credentials: "same-origin" }).then(function (r) { if (!r.ok) throw new Error(r.status + " " + url); return r; }); }
    function upload(p) {
      var m = p.m;
      p.t = tex(gl.LINEAR_MIPMAP_LINEAR); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, p.image); gl.generateMipmap(gl.TEXTURE_2D);
      if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 4);
      p.z = tex(gl.NEAREST); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16UI, m.g[0], m.g[1], 0, gl.RED_INTEGER, gl.UNSIGNED_SHORT, p.depth);
      // the graphics card has them now; the page need not keep them as well
      if (p.image.close) p.image.close(); p.image = p.depth = null; hidden(p); p.ready = true;
    }
    function hidden(p) {
      var w = p.m.g[0], h = p.m.g[1], u = P.peel.u, set = [0, 1].map(function () {
        var c = tex(gl.LINEAR); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        var z = tex(gl.NEAREST); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16UI, w, h, 0, gl.RED_INTEGER, gl.UNSIGNED_SHORT, null);
        var f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, c, 0); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, z, 0); gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
        return { c: c, z: z, f: f };
      }), from = { c: p.t, z: p.z };
      gl.viewport(0, 0, w, h); gl.disable(gl.DEPTH_TEST); gl.useProgram(P.peel.p); gl.bindVertexArray(vao); gl.uniform1f(u.uL, Math.max(0, Math.log2(p.m.s[0] / w) - 0.6));
      for (var i = 0; i < 26; i++) { var to = set[i % 2]; gl.bindFramebuffer(gl.FRAMEBUFFER, to.f); bind(0, from.c, u.uC); bind(1, from.z, u.uZ); gl.uniform1i(u.uI, i < 20 ? i : 100); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); from = to; }
      set.forEach(function (o) { gl.deleteFramebuffer(o.f); if (o !== from) { gl.deleteTexture(o.c); gl.deleteTexture(o.z); } }); gl.bindFramebuffer(gl.FRAMEBUFFER, null); p.bt = from.c; p.bz = from.z;
    }
    // square: take the square picture (for upright screens), the full one, or, left out, what the whole scene uses
    S.load = function (name, square) {
      if (S.pics[name]) return S.pics[name].wait;
      var full = opt.data[name], part = (square == null ? small : square) && full.m, v = opt.v ? "?v=" + opt.v : "", base = opt.base + name + (part ? "-m" : "");
      var p = (S.pics[name] = { name: name, full: full, square: Boolean(part), m: part ? { g: full.m.g, n: full.m.n, s: full.m.s, w: full.m.w } : { g: full.g, n: full.n, s: full.s, w: full.win || [0, 1] }, ready: false });
      p.wait = Promise.all([
        get(base + ".webp" + v).then(function (r) { return r.blob(); }).then(function (b) { return createImageBitmap(b, { premultiplyAlpha: "none", colorSpaceConversion: "none" }).catch(function () { return createImageBitmap(b); }); }),
        get(base + ".z" + v).then(function (r) { return r.arrayBuffer(); }).then(function (b) { return unpack(b, p.m.g); })
      ]).then(function (a) { if (p.gone) return p; p.image = a[0]; p.depth = a[1]; if (!S.lost) upload(p); if (opt.onload) opt.onload(name); return p; });
      p.wait.catch(function () { delete S.pics[name]; });
      return p.wait;
    };
    // forgets all pictures and films; the next ones come in the size for the given screen
    S.restart = function (phone) {
      Object.keys(S.pics).forEach(function (n) { var p = S.pics[n]; [p.t, p.z, p.bt, p.bz, p.film && p.film.t, p.film && p.film.w].forEach(function (t) { if (t) gl.deleteTexture(t); }); if (p.film) { p.film.v.pause(); p.film.v.remove(); } p.gone = true; p.ready = false; });
      S.pics = {}; small = Boolean(phone);
    };
    S.ready = function (name) { return Boolean(S.pics[name] && S.pics[name].ready); };
    // the two pictures around a point (0..1) of a way, among those that are here
    S.between = function (way, s) {
      var n = way.names, m = way.path.marks, i, a = -1, b = -1;
      for (i = 0; i < n.length; i++) if (S.ready(n[i])) { if (m[i] <= s + 1e-6) a = i; else { b = i; break; } }
      if (a < 0) return { a: b < 0 ? null : n[b], b: null, p: 0 };
      if (b < 0) return { a: n[a], b: null, p: 0 };
      return { a: n[a], b: n[b], p: (s - m[a]) / (m[b] - m[a]) };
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
    function people(p, cam, k, v, w, h) {
      var f = p.film, i = f.i, u, j, can = f.v.videoWidth && f.v.readyState > 1; if (f.k <= 0.004) return;
      if (!P.film) P.film = program(PVS, PFS); u = P.film.u;
      if (!f.w) { f.w = tex(gl.NEAREST); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, i.n, i.ways.length * 2, 0, gl.RGBA, gl.FLOAT, f.a); }
      if (!f.t) { f.t = tex(gl.LINEAR); f.fresh = true; f.seen = false; }
      if (can && (f.fresh || !f.callback)) { f.seen = true; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, f.t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, f.v); f.fresh = false; }
      if (!f.seen) return;
      gl.bindFramebuffer(gl.FRAMEBUFFER, v.g); gl.viewport(0, 0, w, h); gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.useProgram(P.film.p); gl.bindVertexArray(vao); bind(0, f.t, u.uL); bind(1, f.w, u.uD); eye(u, p.full, cam, k);
      gl.uniform4f(u.uA, i.cell[0], i.cell[1], i.size[0], i.size[1]); gl.uniform1f(u.uO, f.k);
      for (j = 0; j < i.ways.length; j++) { gl.uniform1i(u.uI, j); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
      gl.disable(gl.BLEND);
    }

    /* drawing */
    function bind(unit_, t, loc) { gl.activeTexture(gl.TEXTURE0 + unit_); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(loc, unit_); }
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
    function eye(u, f, cam, k) {
      var j = cam.j || [0, 0]; gl.uniform3fv(u.uP, f.p); gl.uniform3fv(u.uR, f.r); gl.uniform3fv(u.uU, f.u); gl.uniform3fv(u.uF, f.f); gl.uniform2f(u.uK, f.fx, f.fx * f.a);
      gl.uniform3fv(u.cP, cam.p); gl.uniform3fv(u.cR, cam.r); gl.uniform3fv(u.cU, cam.u); gl.uniform3fv(u.cF, cam.f); gl.uniform4f(u.uV, k.x, k.y, k.ox + j[0] / cam.d * k.x, k.oy + j[1] / cam.d * k.y); gl.uniform2f(u.uJ, j[0], j[1]);
    }
    function mesh(p, cam, i, w, h, zoom, edge) {
      var v = view(i, w, h), u = P.mesh.u, m = p.m, f = p.full, k = S.frame(cam, w / h, zoom), g = m.g, st = S.step;
      gl.bindFramebuffer(gl.FRAMEBUFFER, v.f); gl.viewport(0, 0, w, h); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LESS); gl.clearBufferfv(gl.COLOR, 0, [0.02, 0.06, 0.1, 0]); gl.clearBufferfv(gl.COLOR, 1, [1, 1, 1, 1]); gl.clearBufferfv(gl.COLOR, 2, [0, 0, 0, 0]); gl.clearBufferfv(gl.DEPTH, 0, [1]);
      gl.useProgram(P.mesh.p); gl.bindVertexArray(vao); gl.uniform4f(u.uW, m.w[0], m.w[2] || 0, m.w[1], m.w[3] || 1); gl.uniform1f(u.uN, m.n); eye(u, f, cam, k);
      var full = m.s[0] / ((m.w[1] - m.w[0]) * w * (k.x / cam.fx)); gl.uniform4f(u.uS, m.s[0], m.s[1], full, f.fx / cam.fx); gl.uniform1f(u.uEdge, edge); gl.uniform1f(u.uFar, cam.d);
      // the hidden side first (every second point is enough), then the photograph itself
      [1, 0].forEach(function (back) {
        var n = back ? Math.max(2, st) : st, s = strip(Math.floor(g[0] / n), Math.floor(g[1] / n)); bind(0, back ? p.bt : p.t, u.uT); bind(1, back ? p.bz : p.z, u.uZ); gl.uniform1f(u.uBack, back); gl.uniform3i(u.uG, g[0], g[1], n);
        gl.bindVertexArray(vao); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, s.b); gl.drawElements(gl.TRIANGLE_STRIP, s.n, gl.UNSIGNED_INT, 0);
      });
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, v.m); gl.generateMipmap(gl.TEXTURE_2D); if (p.film) people(p, cam, k, v, w, h);
      return v;
    }
    // d: { a, b, p, mode, cam, camB, info, time, zoom, vig, w, h }
    S.draw = function (d) {
      if (S.lost) return; var a = S.pics[d.a], b = d.b && S.pics[d.b], zoom = d.zoom || 1.04;
      if (!a || !a.ready) return; if (b && !b.ready) b = null;
      var W = d.w || canvas.width, H = d.h || canvas.height, w = Math.max(2, Math.round(W * S.scale)), h = Math.max(2, Math.round(H * S.scale)), two = Boolean(b && d.p > 0);
      var va = mesh(a, d.cam, 0, w, h, zoom, two && !d.mode ? PV.smooth(0, 0.12, d.p) : 0), vb = two ? mesh(b, d.camB || d.cam, 1, w, h, d.zoomB || zoom, d.mode ? 0 : 1 - PV.smooth(0.88, 1, d.p)) : va, u = P.join.u;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); gl.disable(gl.DEPTH_TEST); gl.useProgram(P.join.p); gl.bindVertexArray(vao); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, null);
      bind(0, va.c, u.A); bind(1, vb.c, u.B); bind(2, va.d, u.dA); bind(3, vb.d, u.dB); bind(4, va.m, u.fA); bind(5, vb.m, u.fB);
      var i = d.info || [0, 0, 0, 0]; gl.uniform1f(u.uM, two ? d.mode || 0 : 0); gl.uniform1f(u.uP, two ? d.p : 0); gl.uniform1f(u.uT, d.time || 0); gl.uniform1f(u.uVig, d.vig == null ? 0.35 : d.vig); gl.uniform4f(u.uI, i[0], i[1], i[2], i[3]); gl.uniform1f(u.uCut, d.cam.q ? 1 - d.cam.q : 0); gl.uniform2f(u.uR, W, H); gl.uniform3f(u.uGlow, 0.2, 0.95, 0.78);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    };
    // where a point of the place lands on the screen (0..1), or null when it is behind the camera
    S.spot = function (q, cam, zoom, aspect) {
      var k = S.frame(cam, aspect || canvas.width / canvas.height, zoom || 1.04), j = cam.j || [0, 0], d = [q[0] - cam.p[0], q[1] - cam.p[1], q[2] - cam.p[2]], z = dot(d, cam.f); if (z < 0.05) return null;
      return [(((dot(d, cam.r) - j[0]) * k.x) / z + k.ox + j[0] / cam.d * k.x) * 0.5 + 0.5, 0.5 - (((dot(d, cam.u) - j[1]) * k.y) / z + k.oy + j[1] / cam.d * k.y) * 0.5, z];
    };
    // where a point of the photograph (0..1) lands on the screen, seen with the given camera
    S.spotUV = function (name, uv, z, cam, zoom, aspect) { var f = opt.data[name], x = uv[0] * 2 - 1, y = 1 - uv[1] * 2; return S.spot([0, 1, 2].map(function (o) { return f.p[o] + f.f[o] * z + f.r[o] * x / f.fx * z + f.u[o] * y / (f.fx * f.a) * z; }), cam, zoom, aspect); };
    // the largest side step that still looks clean, from the nearest and the main distance of the picture
    S.room = function (name) { var f = opt.data[name], n = S.pics[name] ? S.pics[name].m.n : f.n; return 0.042 / f.fx / Math.max(Math.abs(1 / f.d - 1 / n), 0.55 / f.d); };
    // the camera of a still view moves gently aside, and never so far that an edge of the picture comes into view
    S.hold = function (cam, name, j, zoom, aspect) {
      var f = opt.data[name], n = S.pics[name] ? S.pics[name].m.n : f.n, t = cam.q || 1, k = S.frame({ fx: cam.fx, pan: cam.pan, lift: cam.lift, win: cam.win }, (aspect || canvas.width / canvas.height) / t, zoom || 1.04);
      var W = S.pics[name] ? S.pics[name].m.w : cam.win || [0, 1], w = [W[0], W[1], W[2] || 0, W[3] || 1], near = Math.max(0, 1 / n - 1 / cam.d), far = 1 / cam.d, x = k.x / f.fx, y = k.y / (f.fx * f.a);
      // what is left of the picture beyond the four edges of the screen
      var right = x * (w[1] * 2 - 1) + k.ox - 1, left = x * (1 - w[0] * 2) - k.ox - 1, top = y * (1 - w[2] * 2) + k.oy - 1, low = y * (w[3] * 2 - 1) - k.oy - 1;
      function soft(v, a, b, m) { var l = 0.92 * Math.min(a / Math.max(m * near, 1e-6), b / (m * far)); return l > 0 ? l * Math.tanh(v / l) : 0; }
      return [j[0] > 0 ? soft(j[0], right, left, k.x) : soft(j[0], left, right, k.x), j[1] > 0 ? soft(j[1], top, low, k.y) : soft(j[1], low, top, k.y)];
    };

    canvas.addEventListener("webglcontextlost", function (e) { e.preventDefault(); S.lost = true; if (opt.onlost) opt.onlost(); });
    // the browser took the graphics away and gave them back: all pictures are read once more (from its own store), the films go on
    canvas.addEventListener("webglcontextrestored", function () {
      boot(); S.lost = false;
      Object.keys(S.pics).forEach(function (n) { var old = S.pics[n], f = old.film; old.gone = true; delete S.pics[n]; S.load(n, old.square).then(function (p) { if (f) { f.t = f.w = null; f.fresh = true; p.film = f; } }, function () {}); });
      if (opt.onback) opt.onback();
    });
    boot();
    return S;
  };
  /* A BOX ROUND A PERSON, as our software draws it: corners, a thin frame and a name. PV.names writes the names when all boxes are drawn */
  PV.box = function (pen, x0, y0, x1, y1, c, col, label, k, far) {
    var g = (1 - k) * 14 * c, w, h, l, tw, th = 22 * c; x0 -= g; y0 -= g; x1 += g; y1 += g; w = x1 - x0; h = y1 - y0; l = Math.min(w, h) * 0.26;
    pen.strokeStyle = col; pen.lineWidth = c; pen.globalAlpha = k * 0.35; pen.strokeRect(x0, y0, w, h);
    pen.globalAlpha = k; pen.lineWidth = 2.25 * c; pen.beginPath();
    pen.moveTo(x0, y0 + l); pen.lineTo(x0, y0); pen.lineTo(x0 + l, y0); pen.moveTo(x1 - l, y0); pen.lineTo(x1, y0); pen.lineTo(x1, y0 + l); pen.moveTo(x1, y1 - l); pen.lineTo(x1, y1); pen.lineTo(x1 - l, y1); pen.moveTo(x0 + l, y1); pen.lineTo(x0, y1); pen.lineTo(x0, y1 - l); pen.stroke();
    if (label) { pen.font = "600 " + 12.5 * c + "px Geist, sans-serif"; tw = pen.measureText(label).width + 14 * c; (pen.names = pen.names || []).push({ x: x0 - c, y: y0 - th - 5 * c, w: tw, h: th, c: c, col: col, text: label, k: k, far: far || 0 }); }
    pen.globalAlpha = 1;
  };
  // two names never lie over each other: the nearer person keeps the name
  PV.names = function (pen) {
    var done = []; (pen.names || []).sort(function (a, b) { return a.far - b.far; }).forEach(function (n) {
      if (done.some(function (m) { return n.x < m.x + m.w && n.x + n.w > m.x && n.y < m.y + m.h && n.y + n.h > m.y; })) return; done.push(n);
      pen.globalAlpha = n.k; pen.fillStyle = n.col; pen.beginPath(); if (pen.roundRect) pen.roundRect(n.x, n.y, n.w, n.h, 5 * n.c); else pen.rect(n.x, n.y, n.w, n.h); pen.fill();
      pen.font = "600 " + 12.5 * n.c + "px Geist, sans-serif"; pen.fillStyle = "#071321"; pen.textBaseline = "middle"; pen.fillText(n.text, n.x + 7 * n.c, n.y + n.h / 2 + 0.5 * n.c);
    });
    pen.names = []; pen.globalAlpha = 1;
  };

  PV.vec = { dot: dot, unit: unit, cross: cross };
})();
