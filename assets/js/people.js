/* =====================================================================
   PiVisen AI: the people who live in our 3D places
   ---------------------------------------------------------------------
   Everybody is a real 3D person: a body with thirteen bones, clothes
   whose folds were worked out by a cloth solver, and recorded human
   movements. They are drawn into the places of flight.js, in the light
   that was measured there, so they pass behind and in front of things
   with the same clean outline as everything else.

   live/<place>.trk    who walks where, and what he or she is doing
   live/<place>.lgt    the light of the place, point by point
   people/<who>.ppl    body, clothes and folds; <who>.webp the colours
   ===================================================================== */
(function () {
  "use strict";
  var PV = window.PV; if (!PV) return;
  var clamp = PV.clamp, smooth = PV.smooth, PAR = [-1, 0, 1, 0, 3, 4, 1, 6, 0, 8, 9, 1, 11];

  /* reading the packed files -------------------------------------------- */
  function open(buf) {
    var d = new DataView(buf), n = d.getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), a = new Uint8Array(buf), at = 4 + n + (4 - (n & 3)) % 4;
    return {
      head: head,
      // whole numbers of two bytes, as steps from one to the next, low and high bytes apart
      s16: function (n, k) { var o = new Int32Array(n * k), c, i, p, v, lo, hi; for (c = 0; c < k; c++) { p = 0; lo = at + c * n; hi = at + (k + c) * n; for (i = 0; i < n; i++) { v = a[lo + i] | a[hi + i] << 8; p = (p + ((v >>> 1) ^ -(v & 1))) & 65535; o[i * k + c] = p; } } at += 2 * n * k; return o; },
      s8: function (n, k, to) { var o = to || new Uint8Array(n * k), c, i, p; for (c = 0; c < k; c++) { p = 0; for (i = 0; i < n; i++) { p = (p + a[at++]) & 255; o[i * k + c] = p; } } return o; },
      faces: function (n) { var o = new Uint16Array(n), hw = 0, i, s, b, x; for (i = 0; i < n; i++) { x = s = 0; do { b = a[at++]; x |= (b & 127) << s; s += 7; } while (b > 127); o[i] = hw - x; if (!x) hw++; } return o; }
    };
  }
  function get(url) { return fetch(url, { credentials: "same-origin" }).then(function (r) { if (!r.ok) throw new Error(r.status + " " + url); return r; }); }
  function packed(url) { return get(url).then(function (r) { return new Response(r.body.pipeThrough(new DecompressionStream("deflate"))).arrayBuffer(); }).then(open); }
  function sign(v) { return v > 32767 ? v - 65536 : v; }

  /* shaders ------------------------------------------------------------- */
  // six walls of light round every point of the grid, mixed by the direction in which a surface looks
  var LIGHT = "uniform highp sampler3D uL; uniform vec3 uLo,uLs; uniform vec4 uLn; vec3 lit(vec3 p,vec3 n){ vec3 g=clamp((p-uLo)/uLs,vec3(0.0),uLn.xyz-1.0)+0.5; g.xy/=uLn.xy; float z=uLn.z*6.0; vec3 q=n*n; vec3 a=texture(uL,vec3(g.xy,(g.z+uLn.z*(n.x<0.0?0.0:1.0))/z)).rgb, b=texture(uL,vec3(g.xy,(g.z+uLn.z*(n.y<0.0?2.0:3.0))/z)).rgb, c=texture(uL,vec3(g.xy,(g.z+uLn.z*(n.z<0.0?4.0:5.0))/z)).rgb; return (a*a*q.x+b*b*q.y+c*c*q.z)*uLn.w; }\n";
  var VS = [
    "layout(location=0) in vec3 aP; layout(location=1) in vec2 aN; layout(location=2) in vec2 aT; layout(location=3) in uvec4 aB; layout(location=4) in vec4 aW; layout(location=5) in float aK;",
    "uniform vec4 uB[39]; uniform vec3 uBo; uniform float uSt; uniform float uC[8],uS[13]; uniform int uCl; uniform highp sampler2D uFo; out vec3 vW,vN; out vec2 vT; out float vZ; flat out int vK;",
    "vec3 oct(vec2 e){ vec3 v=vec3(e,1.0-abs(e.x)-abs(e.y)); if(v.z<0.0) v.xy=(1.0-abs(v.yx))*vec2(v.x>=0.0?1.0:-1.0,v.y>=0.0?1.0:-1.0); return normalize(v); }",
    "void main(){ vec3 p=uBo+aP*uSt, n=oct(aN);",
    "  if(gl_VertexID<uCl) for(int i=0;i<13;i++){ int k=gl_VertexID*13+i; vec3 f=texelFetch(uFo,ivec2(k%1014,k/1014),0).xyz*uS[i]; if(i<8) p+=f*uC[i]; else n+=f*uC[i-8]; }",
    "  vec4 a=vec4(0.0),b=vec4(0.0),c=vec4(0.0); for(int i=0;i<4;i++){ int j=int(aB[i])*3; a+=uB[j]*aW[i]; b+=uB[j+1]*aW[i]; c+=uB[j+2]*aW[i]; }",
    "  vW=vec3(dot(a.xyz,p)+a.w,dot(b.xyz,p)+b.w,dot(c.xyz,p)+c.w); vN=vec3(dot(a.xyz,n),dot(b.xyz,n),dot(c.xyz,n)); vT=aT; vK=int(aK+0.5); gl_Position=see(vW); vZ=gl_Position.w; }"
  ].join("\n");
  var FS = [
    "in vec3 vW,vN; in vec2 vT; in float vZ; flat in int vK; uniform sampler2D uA,uG; uniform highp sampler3D uTone; uniform vec3 cP; uniform float uEx,uOn; uniform bool uHair,uCover; out vec4 o;",
    "void main(){ vec2 t=vec2(vT.x,1.0-vT.y); vec4 a=texture(uA,t); float al=1.0; if(uHair){ al=clamp((a.a-0.42)/max(fwidth(a.a),0.02)+0.5,0.0,1.0); if(uCover?al<0.02:al<0.5) discard; }",
    "  vec3 n=normalize(vN), V=normalize(cP-vW), x=dFdx(vW), y=dFdy(vW); vec2 u=dFdx(vT), w=dFdy(vT); vec3 T=x*w.y-y*u.y, B=y*u.x-x*w.x; float d=u.x*w.y-u.y*w.x, s=inversesqrt(max(max(dot(T,T),dot(B,B)),1e-20)); if(d<0.0) s=-s;",
    "  vec3 m=texture(uG,t).xyz*2.0-1.0; m.z=sqrt(max(1.0-dot(m.xy,m.xy),0.05)); vec3 g=normalize(T*s*m.x+B*s*m.y+n*m.z); if(!gl_FrontFacing){ g=-g; n=-n; }",
    // where a surface turns round within one point of the screen (the edge of a pocket, a hem), it counts as looking at the eye: no lone bright points there
    "  float e=smoothstep(0.35,1.1,length(fwidth(n))); g=normalize(mix(g,V,e*0.85));",
    // a surface that is seen never looks away: without this, creases and outlines would get thin bright lines
    "  float c=dot(g,V); if(c<0.15){ g=normalize(g+V*(0.15-c)); c=dot(g,V); } c=clamp(c,0.0,1.0); float f=pow(1.0-c,5.0); vec3 E=lit(vW,g), r=reflect(-V,g), S; ",
    // cloth has a soft shine at its edges; light goes a little way into skin; hair, shoes and eyes mirror more
    "  if(vK==1){ vec3 N=lit(vW,n); E=mix(E,N,vec3(0.55,0.25,0.18)); E*=vec3(1.03,1.0,0.985); }",
    "  float k=vK==1?0.55:vK==2?0.35:vK==3?0.9:vK==4?1.6:vK==5?1.1:0.16; S=lit(vW,normalize(mix(r,g,vK==0?0.5:vK==1?0.3:0.1)))*(0.04+(vK==0?0.12:vK==3?0.35:0.7)*f)*k; if(vK==0) S+=E*pow(1.0-c,3.0)*(0.008+0.30*a.rgb);",
    "  vec3 q=(a.rgb*E+S)*uEx; q=clamp((log2(max(q,vec3(1e-6)))+8.5)/13.5,0.0,1.0); q=texture(uTone,(q*31.0+0.5)/32.0).rgb; o=last(q,1.0,vZ)*uOn; if(uCover) o.a=al; }"
  ].join("\n");
  // the soft shade under a person: how much of the light from above the body takes away from the ground
  var GVS = "uniform vec4 uQ; uniform float uFl; out vec3 vW; out float vZ; void main(){ vec2 c=vec2(gl_VertexID%2,gl_VertexID/2)*2.0-1.0; vW=vec3(uQ.xy+c*uQ.z,uFl); gl_Position=see(vW); vZ=gl_Position.w; }";
  var GFS = "in vec3 vW; in float vZ; uniform vec4 uP[16]; uniform vec4 uQ; uniform vec2 uGk; uniform float uOn; out vec4 o; void main(){ float k=1.0; for(int i=0;i<16;i++){ vec3 d=uP[i].xyz-vW; float l=max(dot(d,d),1e-5), r=uP[i].w, c=max(d.z,0.0)/sqrt(l); k*=0.14+0.86*exp(-1.15*uGk.x*c*c*r*r/max(l,r*r*0.3)); } float e=1.0-smoothstep(0.55,1.0,length(vW.xy-uQ.xy)/uQ.z); o=vec4(0.0,0.0,0.0,(1.0-k)*e*uGk.y*uOn); }";

  /* the crowd of one scene ------------------------------------------------ */
  PV.Crowd = function (S, opt) {
    var X = S.tools, gl = S.gl, C = { places: {}, time: {}, on: true }, who = {}, P = null, tone = null, empty = null, wide = Boolean(opt.wide);
    var end = opt.v ? "?v=" + opt.v : "", base = opt.base;

    function boot() {
      P = { man: X.program(X.HEAD + X.EYE + VS, X.HEAD + X.LAST + LIGHT + FS, function (u) { gl.uniform1i(u.uA, 0); gl.uniform1i(u.uG, 1); gl.uniform1i(u.uFo, 2); gl.uniform1i(u.uL, 6); gl.uniform1i(u.uTone, 7); }), ground: X.program(X.HEAD + X.EYE + GVS, X.HEAD + GFS) }; empty = gl.createVertexArray();
    }
    function cube(w, h, d, data, linear) { var t = gl.createTexture(); gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_3D, t); gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA8, w, h, d, 0, gl.RGBA, gl.UNSIGNED_BYTE, data); [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER].forEach(function (f) { gl.texParameteri(gl.TEXTURE_3D, f, gl.LINEAR); }); [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R].forEach(function (f) { gl.texParameteri(gl.TEXTURE_3D, f, gl.CLAMP_TO_EDGE); }); return t; }
    function four(a, n) { var o = new Uint8Array(n * 4), i; for (i = 0; i < n; i++) { o[i * 4] = a[i * 3]; o[i * 4 + 1] = a[i * 3 + 1]; o[i * 4 + 2] = a[i * 3 + 2]; o[i * 4 + 3] = 255; } return o; }

    /* a person */
    function person(name) {
      if (who[name]) return who[name].wait; var m = (who[name] = { ready: false });
      function pic(end_) { return get(base + "people/" + name + end_ + ".webp" + end).then(function (r) { return r.blob(); }).then(function (b) { return createImageBitmap(b, { premultiplyAlpha: "none", colorSpaceConversion: "none" }); }); }
      m.wait = Promise.all([packed(base + "people/" + name + ".ppl" + end), pic(""), pic("-n")]).then(function (r) {
        var z = r[0], h = z.head, n = h.nv, i; m.h = h; m.raw = { p: z.s16(n, 3), n: z.s8(n, 2), t: z.s16(n, 2), b: z.s8(n, 4), w: z.s8(n, 4), k: z.s8(n, 1) }; m.folds = null;
        if (h.K) { var W = 1014, H = Math.ceil(h.cloth * 13 / W), f = new Int8Array(W * H * 4), a, v, o; for (i = 0; i < 13; i++) { a = new Int8Array(z.s8(h.cloth, 3).buffer); for (v = 0; v < h.cloth; v++) { o = (v * 13 + i) * 4; f[o] = a[v * 3]; f[o + 1] = a[v * 3 + 1]; f[o + 2] = a[v * 3 + 2]; } } m.folds = [W, H, f]; }
        m.raw.f = z.faces(h.ni); m.pics = [r[1], r[2]]; if (!S.lost) load(m); return m;
      }); m.wait.catch(function () { delete who[name]; }); return m.wait;
    }
    function load(m) {
      var r = m.raw, h = m.h, n = h.nv, b = new ArrayBuffer(n * 24), s = new Uint16Array(b), a = new Uint8Array(b), i, j;
      for (i = 0; i < n; i++) { for (j = 0; j < 3; j++) s[i * 12 + j] = r.p[i * 3 + j]; a[i * 24 + 6] = r.k[i]; a[i * 24 + 8] = r.n[i * 2]; a[i * 24 + 9] = r.n[i * 2 + 1]; s[i * 12 + 6] = r.t[i * 2] * 16; s[i * 12 + 7] = r.t[i * 2 + 1] * 16; for (j = 0; j < 4; j++) { a[i * 24 + 16 + j] = r.b[i * 4 + j]; a[i * 24 + 20 + j] = r.w[i * 4 + j]; } }
      m.a = gl.createVertexArray(); gl.bindVertexArray(m.a); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, b, gl.STATIC_DRAW);
      gl.vertexAttribPointer(0, 3, gl.UNSIGNED_SHORT, false, 24, 0); gl.vertexAttribPointer(5, 1, gl.UNSIGNED_BYTE, false, 24, 6); gl.vertexAttribPointer(1, 2, gl.BYTE, true, 24, 8); gl.vertexAttribPointer(2, 2, gl.UNSIGNED_SHORT, true, 24, 12); gl.vertexAttribIPointer(3, 4, gl.UNSIGNED_BYTE, 24, 16); gl.vertexAttribPointer(4, 4, gl.UNSIGNED_BYTE, true, 24, 20); for (i = 0; i < 6; i++) gl.enableVertexAttribArray(i);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, r.f, gl.STATIC_DRAW); gl.bindVertexArray(null);
      m.t = m.pics.map(function (p, q) { var t = X.tex(gl.LINEAR_MIPMAP_LINEAR); gl.texImage2D(gl.TEXTURE_2D, 0, q ? gl.RGBA8 : gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE, p); gl.generateMipmap(gl.TEXTURE_2D); X.fine(); return t; });
      m.m = X.tex(gl.NEAREST); if (m.folds) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8_SNORM, m.folds[0], m.folds[1], 0, gl.RGBA, gl.BYTE, m.folds[2]); else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); m.ready = true; m.since = m.since || performance.now();
    }

    /* a place: its light, and what everybody does there */
    C.load = function (place) {
      var L = C.places[place]; if (L) return L.wait; L = C.places[place] = { ready: false, list: [] };
      if (!C.tone) C.tone = get(base + "live/tone.webp" + end).then(function (r) { return r.blob(); }).then(function (b) { return createImageBitmap(b, { colorSpaceConversion: "none" }); }).then(function (i) { var c = document.createElement("canvas"); c.width = i.width; c.height = i.height; var p = c.getContext("2d", { willReadFrequently: true }); p.drawImage(i, 0, 0); return p.getImageData(0, 0, i.width, i.height).data; });
      L.wait = Promise.all([packed(base + "live/" + place + ".trk" + end), packed(base + "live/" + place + ".lgt" + end), C.tone]).then(function (r) {
        var z = r[1], h = z.head, n = h.n[0] * h.n[1] * h.n[2] * 6; L.light = { h: h, d: four(z.s8(n, 3), n) }; L.tone = r[2]; tracks(L, r[0]);
        // the people come one after the other, those in front first
        var names = []; L.list.forEach(function (a) { if (names.indexOf(a.who) < 0) names.push(a.who); }); L.ready = true;
        function next() { if (names.length) return person(names.shift()).then(function () { if (opt.onload) opt.onload(place); }).then(next, next); } next(); next(); if (opt.onload) opt.onload(place); return L;
      }); L.wait.catch(function () { delete C.places[place]; }); return L.wait;
    };
    function tracks(L, z) {
      var h = z.head; L.h = h; L.end = h.n / h.fps;
      L.list = h.list.map(function (a) { var n = h.n, r = z.s16(n, 4), q = z.s16(n, 52), o = { who: a.who, id: a.id, says: a.says || [], seen: a.seen, away: a.away, near: a.near, R: new Float32Array(n * 4), Q: new Float32Array(n * 52), C: z.s8(n, 3) }, i; for (i = 0; i < r.length; i++) o.R[i] = sign(r[i]) * (i % 4 === 3 ? Math.PI / 8192 : 0.001); for (i = 0; i < q.length; i++) o.Q[i] = sign(q[i]) / h.q; return o; });
    }
    // the turns of the thirteen bones at a moment -> where every point of the body goes; a smooth curve through four of the written moments
    var qs = new Float32Array(52), ps = new Float32Array(39), rs = new Float32Array(117);
    function round(v, n) { return ((v % n) + n) % n; }
    function stand(L, a, t) {
      var m = who[a.who], n = L.h.n, f, i, j, k, w, x, y, z, l, o, e; if (!m || !m.h) return null; var h = m.h, R = a.R, Q = a.Q, A = a.C; f = round(t * L.h.fps, n); i = Math.floor(f) % n; f -= Math.floor(f); j = (i + 1) % n; if (!A[i * 3 + 2] || !A[j * 3 + 2]) return null;
      var at0 = round(i - 1, n), at3 = (i + 2) % n, g = 1 - f, I = [A[at0 * 3 + 2] ? at0 : i, i, j, A[at3 * 3 + 2] ? at3 : j], W = [f * (-0.5 + f * (1 - 0.5 * f)), 1 + f * f * (1.5 * f - 2.5), f * (0.5 + f * (2 - 1.5 * f)), f * f * (0.5 * f - 0.5)], X0 = 0, Y0 = 0, Z0 = 0, yaw = R[i * 4 + 3], turn = 0;
      for (k = 0; k < 4; k++) { o = I[k] * 4; X0 += R[o] * W[k]; Y0 += R[o + 1] * W[k]; Z0 += R[o + 2] * W[k]; e = R[o + 3] - yaw; turn += (e - Math.round(e / (2 * Math.PI)) * 2 * Math.PI) * W[k]; } yaw += turn;
      for (k = 0; k < 13; k++) { o = i * 52 + k * 4; w = x = y = z = 0; for (l = 0; l < 4; l++) { e = I[l] * 52 + k * 4; var s = Q[o] * Q[e] + Q[o + 1] * Q[e + 1] + Q[o + 2] * Q[e + 2] + Q[o + 3] * Q[e + 3] < 0 ? -W[l] : W[l]; w += Q[e] * s; x += Q[e + 1] * s; y += Q[e + 2] * s; z += Q[e + 3] * s; } l = 1 / Math.sqrt(w * w + x * x + y * y + z * z); qs[k * 4] = w *= l; qs[k * 4 + 1] = x *= l; qs[k * 4 + 2] = y *= l; qs[k * 4 + 3] = z *= l;
        o = k * 9; rs[o] = 1 - 2 * (y * y + z * z); rs[o + 1] = 2 * (x * y - z * w); rs[o + 2] = 2 * (x * z + y * w); rs[o + 3] = 2 * (x * y + z * w); rs[o + 4] = 1 - 2 * (x * x + z * z); rs[o + 5] = 2 * (y * z - x * w); rs[o + 6] = 2 * (x * z - y * w); rs[o + 7] = 2 * (y * z + x * w); rs[o + 8] = 1 - 2 * (x * x + y * y); }
      for (k = 0; k < 13; k++) { var p = PAR[k], H = h.h[k]; if (p < 0) { ps[0] = H[0]; ps[1] = H[1]; ps[2] = H[2]; continue; } var G = h.h[p], d0 = H[0] - G[0], d1 = H[1] - G[1], d2 = H[2] - G[2]; for (i = 0; i < 3; i++) ps[k * 3 + i] = ps[p * 3 + i] + rs[p * 9 + i * 3] * d0 + rs[p * 9 + i * 3 + 1] * d1 + rs[p * 9 + i * 3 + 2] * d2; }
      // the body's own axes (left, up, front) -> the place (x, y, up); Z0 is the height of the hip above its rest
      var c = Math.cos(yaw) * h.k, q = Math.sin(yaw) * h.k, K = h.k, B = new Float32Array(156);
      for (k = 0; k < 13; k++) { o = k * 9; H = h.h[k]; var T = [0, 1, 2].map(function (i) { return ps[k * 3 + i] - rs[o + i * 3] * H[0] - rs[o + i * 3 + 1] * H[1] - rs[o + i * 3 + 2] * H[2]; });
        for (i = 0; i < 3; i++) { x = rs[o + i]; y = rs[o + 3 + i]; z = rs[o + 6 + i]; B[k * 12 + i] = c * x + q * z; B[k * 12 + 4 + i] = q * x - c * z; B[k * 12 + 8 + i] = K * y; }
        B[k * 12 + 3] = c * T[0] + q * T[2] + X0; B[k * 12 + 7] = q * T[0] - c * T[2] + Y0; B[k * 12 + 11] = K * T[1] + Z0; }
      function at(b, v) { var u = b * 12; return [B[u] * v[0] + B[u + 1] * v[1] + B[u + 2] * v[2] + B[u + 3], B[u + 4] * v[0] + B[u + 5] * v[1] + B[u + 6] * v[2] + B[u + 7], B[u + 8] * v[0] + B[u + 9] * v[1] + B[u + 10] * v[2] + B[u + 11]]; }
      if (h.thing) return { a: a, m: m, B: B, co: null, ball: [], x: X0, y: Y0, z: Z0, yaw: yaw };
      var b = h.h, up = function (a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }, ball = [], put = function (b, v, r) { var e = at(b, v); e.push(r); ball.push(e); };
      put(2, [b[2][0], b[2][1] + 1.35, b[2][2] + 0.35], 0.115); put(1, up(b[1], b[2], 0.62), 0.16); put(1, up(b[1], b[2], 0.15), 0.15); put(0, b[0], 0.165);
      [3, 8].forEach(function (l) { put(l, up(b[l], b[l + 1], 0.45), 0.09); put(l + 1, up(b[l + 1], b[l + 2], 0.12), 0.07); put(l + 1, up(b[l + 1], b[l + 2], 0.75), 0.055); var F = h.foot[l === 3 ? 0 : 1]; [[0.34, 0.3, 0.056], [0.9, 0.26, 0.052]].forEach(function (e) { var v = up(F[0], F[1], e[0]); v[1] += e[1]; put(l + 2, v, e[2]); }); });
      [6, 11].forEach(function (l) { var v = [b[l + 1][0] - b[l][0], b[l + 1][1] - b[l][1], b[l + 1][2] - b[l][2]]; put(l + 1, [b[l + 1][0] + v[0] * 1.02, b[l + 1][1] + v[1] * 1.02, b[l + 1][2] + v[2] * 1.02], 0.065); });
      // the folds of the cloth: a step (0..1) and how much of it there is
      var co = null; if (h.K) { i = I[1]; var p0 = A[i * 3] / 256, p1 = A[j * 3] / 256; p1 -= Math.round(p1 - p0); var ph = (((p0 * g + p1 * f) % 1) + 1) % 1 * 32, am = (A[i * 3 + 1] * g + A[j * 3 + 1] * f) / 255, u0 = Math.floor(ph) % 32, u1 = (u0 + 1) % 32, uf = ph - Math.floor(ph); co = [0, 1, 2, 3, 4, 5, 6, 7].map(function (e) { return e < h.K ? (h.coef[u0][e] * (1 - uf) + h.coef[u1][e] * uf) * am + h.coef[32][e] * (1 - am) : 0; }); }
      return { a: a, m: m, B: B, co: co, ball: ball, x: X0, y: Y0, z: Z0, yaw: yaw, top: ball[0] };
    }
    C.at = function (place, t) { var L = C.places[place]; if (!L || !L.ready) return []; if (L.seen !== t) { L.seen = t; L.now = L.list.map(function (a) { return stand(L, a, t); }).filter(Boolean); } return L.now; };
    // the cashier has two places behind the counter: which one it is depends on where the eye is (it changes while neither is in the picture)
    function within(b, p) { return p[0] > b[0] && p[0] < b[1] && p[1] > b[2] && p[1] < b[3]; }
    function here(a, cam) { return !(a.away && within(a.away, cam.p)) && !(a.near && !within(a.near, cam.p)); }
    // somebody whose figure has just been loaded comes in softly, and whoever is right in front of the lens lets the eye pass
    function arrived(p, cam) {
      var c = cam.p, q = 9; p.ball.forEach(function (e) { q = Math.min(q, Math.hypot(e[0] - c[0], e[1] - c[1], e[2] - c[2]) - e[3]); });
      p.on = clamp((performance.now() - p.m.since) / 600, 0, 1) * smooth(0.2, 0.75, q); p.far = (p.x - c[0]) * cam.f[0] + (p.y - c[1]) * cam.f[1] + (1 - c[2]) * cam.f[2]; return p;
    }
    /* what our software makes of it ------------------------------------------ */
    // what somebody is doing at a moment: the last note before it
    C.says = function (place, a, t) { var L = C.places[place], o = null, s = round(t, L.end); a.says.forEach(function (n) { if (s >= n[0]) o = n; }); return o || a.says[a.says.length - 1] || null; };
    // how well the camera of the place sees somebody (worked out beforehand: walls, shelves and plants stand in the way)
    function clear(L, a, t) { if (!a.seen) return 1; var s = round(t, L.end), k = 0; a.seen.forEach(function (v) { if (s >= v[0] && s <= v[1]) k = Math.max(k, Math.min(v[0] <= 0 ? 1 : smooth(0, 0.3, s - v[0]), v[1] >= L.end ? 1 : smooth(0, 0.3, v[1] - s))); }); return k; }
    // the frame round everybody who is seen, as parts of the screen (0..1). Two who do the same thing together share one
    function inside(a, b) { return (Math.min(b, 1) - Math.max(a, 0)) / Math.max(b - a, 1e-6); }
    C.marks = function (place, cam, zoom, aspect) {
      var L = C.places[place], out = [], t = C.time[place] || 0, i, j, a, b, f = cam.f; if (!L || !L.ready) return out;
      C.at(place, t).forEach(function (p) {
        var k = p.ball.length && p.m.ready && here(p.a, cam) ? clear(L, p.a, t) : 0, n = C.says(place, p.a, t), m; if (k < 0.01 || !n) return; m = { x0: 9, y0: 9, x1: -9, y1: -9, far: (p.x - cam.p[0]) * f[0] + (p.y - cam.p[1]) * f[1] + (1 - cam.p[2]) * f[2], k: k, text: n[1], level: n[2] };
        p.ball.forEach(function (e) { [-1, 1].forEach(function (d) { var q = S.spot([0, 1, 2].map(function (o) { return e[o] + (cam.r[o] + cam.u[o]) * e[3] * 1.15 * d; }), cam, zoom, aspect); if (!q) { m.k = 0; return; } m.x0 = Math.min(m.x0, q[0]); m.x1 = Math.max(m.x1, q[0]); m.y0 = Math.min(m.y0, q[1]); m.y1 = Math.max(m.y1, q[1]); }); });
        // whoever is mostly beyond the edge of the picture has no frame, so no name stands alone at the edge
        m.k *= smooth(0.3, 0.5, inside(m.x0, m.x1)) * smooth(0.15, 0.35, inside(m.y0, m.y1)); if (m.k > 0) out.push(m);
      });
      for (i = 0; i < out.length; i++) for (j = out.length - 1; j > i; j--) { a = out[i]; b = out[j]; if (a.level && a.text === b.text && Math.min(a.x1, b.x1) > Math.max(a.x0, b.x0)) { a.x0 = Math.min(a.x0, b.x0); a.x1 = Math.max(a.x1, b.x1); a.y0 = Math.min(a.y0, b.y0); a.y1 = Math.max(a.y1, b.y1); a.far = Math.min(a.far, b.far); a.k = Math.max(a.k, b.k); out.splice(j, 1); } }
      return out;
    };
    // the last notes of a place, the newest first
    C.noted = function (place, n) {
      var L = C.places[place], t = C.time[place] || 0, all = []; if (!L || !L.ready) return all;
      L.list.forEach(function (a) { a.says.forEach(function (s) { if (clear(L, a, s[0] + 0.7) > 0.5) all.push({ age: round(t - s[0], L.end), text: s[1], level: s[2] }); }); });
      all.sort(function (a, b) { return a.age - b.age; }); return all.filter(function (a, i) { return !all.some(function (b, j) { return j < i && b.text === a.text && a.age - b.age < 1.2; }); }).slice(0, n);
    };
    // the message to the owner that is on its way at this moment, if there is one
    C.alert = function (place) { var L = C.places[place], s; if (!L || !L.ready) return null; s = round(C.time[place] || 0, L.end); return (L.h.alert || []).filter(function (a) { return s >= a[0] && s <= a[1]; })[0] || null; };
    C.colours = ["#3BE0B8", "#FFB347", "#FF6B5E"];

    C.draw = function (place, cam, k, d, second) {
      var L = C.places[place]; if (!L || !L.ready || !C.on) return; if (!P) boot(); if (!P.man.done() || !P.ground.done()) return; var list = C.at(place, C.time[place] || 0).filter(function (q) { return q.m.ready && here(q.a, cam); }).map(function (q) { return arrived(q, cam); }).filter(function (q) { return q.on > 0.004; }), u, i, h, q; if (!list.length) return;
      if (!L.light.t) { h = L.light.h; L.light.t = cube(h.n[0], h.n[1], h.n[2] * 6, L.light.d); } if (!tone) tone = cube(32, 32, 32, L.tone);
      gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.enable(gl.BLEND); gl.blendFunc(gl.ZERO, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(-2, -8);
      u = P.ground.u; gl.useProgram(P.ground.p); X.eye(u, cam, k, X.lens, cam.j); gl.bindVertexArray(empty);
      list.forEach(function (p) { if (!p.ball.length || (second && d.mode === 1 && d.info[2] < 0.05)) return; var b = []; p.ball.forEach(function (e) { b.push(e[0], e[1], e[2], e[3]); }); while (b.length < 64) b.push(0, 0, -9, 0); gl.uniform4fv(u.uP, b); gl.uniform4f(u.uQ, p.x, p.y, 1.15, 0); gl.uniform1f(u.uFl, (L.h.floor || 0) + 0.003); gl.uniform1f(u.uOn, p.on); gl.uniform2f(u.uGk, L.h.shade ? L.h.shade[0] : 1.2, L.h.shade ? L.h.shade[1] : 0.8); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); });
      gl.disable(gl.POLYGON_OFFSET_FILL); gl.depthMask(true); gl.disable(gl.BLEND);
      u = P.man.u; h = L.light.h; gl.useProgram(P.man.p); X.eye(u, cam, k, X.lens, cam.j); X.over(u, d, second); X.bind3(6, L.light.t); X.bind3(7, tone); gl.uniform3fv(u.uLo, h.lo); gl.uniform3fv(u.uLs, h.step); gl.uniform4f(u.uLn, h.n[0], h.n[1], h.n[2], h.max); gl.uniform1f(u.uEx, Math.pow(2, L.h.exposure || 0));
      // hair: the edge of every strand becomes part of the smooth edges of the picture; inside the opening iris it is cut instead
      function body(p, i) { var m = p.m, h = m.h, n = i ? h.ni - h.solid : h.solid; if (!n) return; gl.uniform1i(u.uHair, i); gl.uniform1f(u.uOn, p.on); X.bind(0, m.t[0]); X.bind(1, m.t[1]); X.bind(2, m.m); gl.uniform4fv(u.uB, p.B); gl.uniform3fv(u.uBo, h.lo); gl.uniform1f(u.uSt, h.step); gl.uniform1i(u.uCl, h.K ? h.cloth : 0); if (h.K) { gl.uniform1fv(u.uC, p.co); gl.uniform1fv(u.uS, h.vs.concat(h.ns)); } gl.bindVertexArray(m.a); gl.drawElements(gl.TRIANGLES, n, gl.UNSIGNED_SHORT, i ? h.solid * 2 : 0); }
      for (i = 0; i < 2; i++) {
        var cover = i === 1 && !second; if (cover) gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE); gl.uniform1i(u.uCover, cover ? 1 : 0); if (second) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); }
        list.forEach(function (p) { if (p.on > 0.996) { p.on = 1; body(p, i); } });
        if (cover) gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE); gl.disable(gl.BLEND);
      }
      // half seen: first only where this body stands, so that nothing of its far side shines through, then its colours. The nearest comes last
      gl.uniform1i(u.uCover, 0); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      list.filter(function (p) { return p.on < 1; }).sort(function (a, b) { return b.far - a.far; }).forEach(function (p) {
        gl.colorMask(false, false, false, false); body(p, 0); body(p, 1); gl.colorMask(true, true, true, true); gl.enable(gl.BLEND); body(p, 0); body(p, 1); gl.disable(gl.BLEND);
      });
      gl.bindVertexArray(null);
    };
    C.lost = function () { P = tone = null; Object.keys(who).forEach(function (n) { who[n].ready = false; }); Object.keys(C.places).forEach(function (n) { if (C.places[n].light) C.places[n].light.t = null; }); };
    C.back = function () { Object.keys(who).forEach(function (n) { if (who[n].raw) load(who[n]); }); };
    C.who = who; boot(); return C;
  };
})();
