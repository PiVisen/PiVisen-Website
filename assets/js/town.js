/* =====================================================================
   PiVisen AI: the living 3D town
   ---------------------------------------------------------------------
   Plain WebGL 2, no library. The town was modelled for this site; its day
   and night light is already stored in /assets/town/, so a phone or a cheap
   laptop only has to draw it. How the files are made: docs/TOWN.md.
     1. Set-up                  6. Cameras that look around, and labels
     2. Small maths helpers     7. Drawing one frame
     3. Shaders                 8. Where are we on the page?
     4. Views                   9. Loading the files
     5. People, traffic, story 10. Start, resize, pause
   Plan coordinates everywhere: x = east, y = north, h = height.

   HTML: <div class="town" data-town> holds a still picture, a <canvas> and
   one or more [data-chapter="view name" data-light="day|night"]. With no
   chapter inside, the element itself is the only chapter.
   Without WebGL 2, with data saver, or when the visitor prefers less motion,
   the still picture stays and a button offers to start the 3D view.
   Add #3d to the address to start it on any computer.
   ===================================================================== */
(() => {
  "use strict";
  const root = document.querySelector("[data-town]");
  if (!root) return;

  /* 1. SET-UP ----------------------------------------------------------- */
  const FILES = "/assets/town/v1/";
  const stage = root.querySelector(".town-stage");
  const canvas = root.querySelector("canvas");
  const labelBox = root.querySelector(".town-labels");
  const camBox = root.querySelector(".town-cam");
  const startBtn = root.querySelector("[data-town-start]");
  const pauseBtn = root.querySelector("[data-town-pause]");
  const chapters = [...root.querySelectorAll("[data-chapter]")];
  if (!chapters.length) chapters.push(root);
  const names = chapters.map((c) => c.dataset.chapter), suns = chapters.map((c) => (c.dataset.light === "day" ? 1 : 0));
  const small = Math.min(screen.width, screen.height) < 700;
  const split = matchMedia("(max-width: 899px)"); /* phones and small tablets: town above, words below */
  const D = Math.PI / 180;
  let gl = null, forced = location.hash === "#3d";

  /* 2. SMALL MATHS HELPERS --------------------------------------------- */
  const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
  const mix = (a, b, t) => a + (b - a) * t;
  const ease = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
  const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  let seed = 11;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const VP = new Float32Array(16);
  const eye = [0, 0, 0], rig = { r: [1, 0, 0], u: [0, 1, 0], f: [0, 0, -1], tx: 1, ty: 1, sx: 0, sy: 0 };
  /* e = the eye, f = the way it looks (three numbers each: east, height, south) */
  function look(e, f, fov, aspect, sx, sy, near) {
    const l = Math.hypot(f[0], f[2]) || 1, r = [-f[2] / l, 0, f[0] / l];
    const u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
    const ty = Math.tan(fov * D / 2), tx = ty * aspect, far = 260, zz = (far + near) / (far - near), zw = (2 * far * near) / (far - near);
    for (let i = 0; i < 3; i++) eye[i] = e[i];
    rig.r = r; rig.u = u; rig.f = f; rig.tx = tx; rig.ty = ty; rig.sx = sx; rig.sy = sy;
    const dot = (a) => -(a[0] * e[0] + a[1] * e[1] + a[2] * e[2]);
    for (let c = 0; c < 4; c++) {
      const X = c < 3 ? r[c] : dot(r), Y = c < 3 ? u[c] : dot(u), Z = c < 3 ? f[c] : dot(f);
      VP[c * 4] = X / tx + sx * Z; VP[c * 4 + 1] = Y / ty + sy * Z; VP[c * 4 + 2] = zz * Z - (c === 3 ? zw : 0); VP[c * 4 + 3] = Z;
    }
  }
  function orbit(v, aspect) {
    const ce = Math.cos(v.el * D), f = [-ce * Math.sin(v.az * D), -Math.sin(v.el * D), ce * Math.cos(v.az * D)];
    look([v.x - f[0] * v.d, v.h - f[1] * v.d, -v.y - f[2] * v.d], f, v.fov, aspect, v.sx, v.sy, 1);
  }
  /* world point (plan x, y, height) to 0..1 on the screen */
  function toScreen(x, y, h, out) {
    const z = -y, w = VP[3] * x + VP[7] * h + VP[11] * z + VP[15];
    out[0] = (VP[0] * x + VP[4] * h + VP[8] * z + VP[12]) / w * 0.5 + 0.5; out[1] = 0.5 - (VP[1] * x + VP[5] * h + VP[9] * z + VP[13]) / w * 0.5; out[2] = w;
    return out;
  }
  /* screen point to the place on the ground under it */
  function toGround(sx, sy, h) {
    const a = (sx * 2 - 1 - rig.sx) * rig.tx, b = (1 - sy * 2 - rig.sy) * rig.ty;
    const d = [0, 1, 2].map((i) => rig.f[i] + rig.r[i] * a + rig.u[i] * b);
    if (d[1] > -0.02) return null;
    const t = (h - eye[1]) / d[1];
    return [eye[0] + d[0] * t, -(eye[2] + d[2] * t)];
  }

  /* 3. SHADERS --------------------------------------------------------- */
  const COMMON = `
    precision highp float;
    uniform float uDay, uTime; uniform vec3 uEye;
    uniform vec4 uSA[4], uST[4];            // lamp of each camera: lens + strength, ground point + radius
    const vec3 TEAL = vec3(.10,.95,.70), SUN = vec3(-.4801,.6901,.5401);
    #define SHADOW (.40*uDay*smoothstep(.10,.34,dot(vL,vec3(.33))))
    float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
    vec3 lin(vec3 c){ return c*c*(c*.305306011+.682171111)+c*.012522878; }
    vec3 spots(vec3 p, vec3 n){            // the light of the camera beams on whatever they touch
      vec3 s = vec3(0.);
      for(int i=0;i<4;i++){
        float k = uSA[i].w; if(k < .004) continue;
        vec3 a = uSA[i].xyz, t = uST[i].xyz; float q = (a.y-p.y)/(a.y-t.y);
        if(q <= 0.) continue;
        float r = uST[i].w*q, e = distance(p.xz, mix(a.xz, t.xz, q));
        vec3 l = normalize(a-p);
        s += TEAL*k*smoothstep(r, r*.72, e)*(.25+.75*max(dot(n,l),0.))*smoothstep(1.6,1.05,q);
      }
      return s;
    }
    // things that shine by themselves; g is the number stored in the model
    vec3 shine(float g, vec3 alb){
      float n = 1.-uDay;
      if(g < .5 || g > 199.5) return vec3(0.);
      if(g < 100.5){                       // a lit window: each one is switched on at its own moment
        float at = .16+.60*fract(g*.6180339);
        float on = smoothstep(at, at+.05, n);
        return on*(g < 50.5 ? vec3(1.,.55,.20)*1.15 : vec3(.62,.80,.95)*.62);
      }
      if(g < 115.) return vec3(1.,.74,.42)*3.4*smoothstep(.25,.45,n);
      if(g < 125.) return vec3(1.,.90,.74)*(.35+.9*n);
      if(g < 130.5) return vec3(.05,.42,.31)*1.15*n;
      if(g < 135.) return vec3(.95,1.,.97)*.85*n;
      if(g < 145.) return vec3(.13,.75,.60)*(.35+.65*n);
      if(g < 155.) return TEAL*1.5*n;
      if(g < 165.) return vec3(.80,.95,1.)*(.15+.62*n);
      if(g < 170.5) return vec3(1.,.9,.7)*2.2*n;
      if(g < 171.5) return vec3(1.,.10,.06)*1.1*n;
      if(g < 172.5) return TEAL*(1.1+.8*n);
      if(g < 173.5) return TEAL*(1.5+.5*sin(uTime*2.4));
      return vec3(0.);
    }
    vec3 glass(vec3 c, float g, vec3 p, vec3 n, vec3 v){  // sky in the windows by day
      if(!((g > .5 && g < 100.5) || g > 199.5)) return c;
      float f = pow(1.-abs(dot(n,v)), 3.); vec3 r = reflect(-v, n);
      vec3 sky = mix(vec3(.55,.75,.86), vec3(.95,.99,1.), smoothstep(-.2,.7,r.y+.15*sin(p.x*1.7+p.y*.9)));
      return c + sky*(.10+.55*f)*uDay + vec3(.05,.10,.16)*f*(1.-uDay);
    }`;
  /* soft film-like tones and a little grain, so dark areas show no steps */
  const TONE = `
    uniform float uLens;
    vec3 finish(vec3 c){
      c *= mix(1.45, 1.06, uDay);
      c = (c*(1.+c*.10))/(1.+c*.52);
      float g = dot(c, vec3(.3,.59,.11)); c = mix(vec3(g), c, 1.08);
      c = pow(max(c, 0.), vec3(1./2.2));
      if(uLens > .5){ float m = dot(c, vec3(.3,.59,.11)); c = mix(vec3(m)*vec3(.82,1.05,1.), c, .45); c = (c*1.12+.015)*(.955+.045*sin(gl_FragCoord.y*2.6)); }
      return c + (hash(gl_FragCoord.xy + fract(uTime)) - .5)/200.;
    }`;
  const PROBE = `
    uniform sampler2D uPD, uPN;
    vec3 probe(vec2 xz){ vec2 u = vec2(xz.x/30.+.5, .5-xz.y/22.); vec3 d = texture(uPD,u).rgb, n = texture(uPN,u).rgb; return mix(n*n*6., d*d*2., uDay); }`;
  const SRC = {
    town: [`
      layout(location=0) in vec4 aPos; layout(location=1) in vec4 aNor; layout(location=2) in vec4 aCol;
      #ifdef TEX
      layout(location=3) in vec2 aUv; out vec2 vUv;
      #else
      layout(location=4) in vec3 aLd; layout(location=5) in vec3 aLn; out vec3 vL;
      #endif
      uniform mat4 uVP; uniform vec4 uLid; out vec3 vP, vN, vC; flat out float vG;
      void main(){
        vec3 p = aPos.xyz; float c = cos(uLid.w), s = sin(uLid.w); vec3 o = p-vec3(-1.38,2.,-4.5);
        p = vec3(o.x, o.y*c-o.z*s, o.y*s+o.z*c)+vec3(-1.38,2.,-4.5)+uLid.xyz;
        vP = p; vN = aNor.xyz; vC = aCol.rgb; vG = floor(aCol.a*255.+.5);
        #ifdef TEX
        vUv = aUv;
        #else
        vL = mix(aLn*aLn*6., aLd*aLd*2., uDay);
        #endif
        gl_Position = uVP*vec4(p,1.);
      }`, `
      in vec3 vP, vN, vC; flat in float vG; out vec4 o;
      #ifdef TEX
      in vec2 vUv; uniform sampler2D uLD, uLN;
      #else
      in vec3 vL;
      #endif
      void main(){
        #ifdef TEX
        vec3 d = texture(uLD,vUv).rgb, m = texture(uLN,vUv).rgb; vec3 L = mix(m*m*6., d*d*2., uDay);
        #else
        vec3 L = vL;
        #endif
        vec3 n = normalize(vN), v = normalize(uEye-vP), a = lin(vC);
        float dusk = uDay*(1.-uDay)*4.; L = mix(L, L*vec3(1.35,1.02,.80), dusk);
        L += vec3(.012,.026,.050)*(1.-uDay)*(.6+.4*n.y);
        vec3 c = a*(L+spots(vP,n)*(1.-.62*uDay)*1.5);
        c = glass(c, vG, vP, n, v)+shine(vG, a);
        o = vec4(finish(c),1.);
      }`],
    actor: [PROBE + `
      layout(location=0) in vec4 aPos; layout(location=1) in vec4 aNor; layout(location=2) in vec4 aCol;
      layout(location=6) in vec4 iA; layout(location=7) in vec4 iB; layout(location=8) in vec4 iC; layout(location=9) in vec4 iT;
      uniform mat4 uVP; out vec3 vP, vN, vC, vL; flat out float vG;
      void main(){
        vec4 q = vec4(aPos.xyz,1.); vP = vec3(dot(iA,q),dot(iB,q),dot(iC,q));
        vN = vec3(dot(iA.xyz,aNor.xyz),dot(iB.xyz,aNor.xyz),dot(iC.xyz,aNor.xyz));
        vG = floor(aCol.a*255.+.5); vC = vG > 254. ? iT.rgb : aCol.rgb; if(vG > 254.) vG = 0.;
        vL = probe(vec2(iA.w,iC.w));
        #ifdef CAST
        vP -= SUN*max(0.,vP.y/SUN.y); vP.y = .016;
        #endif
        gl_Position = uVP*vec4(vP,1.);
        #ifdef CAST
        gl_Position.z -= .0004*gl_Position.w;
        #endif
      }`, `
      in vec3 vP, vN, vC, vL; flat in float vG; out vec4 o;
      void main(){
        #ifdef CAST
        o = vec4(0.,0.,0.,SHADOW); return;
        #endif
        vec3 n = normalize(vN), v = normalize(uEye-vP), a = lin(vC);
        float up = n.y*.5+.5, sun = max(dot(n,SUN),0.);
        vec3 L = vL*mix(.62+.42*up, .52+.34*up+.42*sun, uDay);
        L += vec3(.10,.17,.30)*pow(max(dot(n, normalize(vec3(-.45,.7,-.6))),0.),1.5)*(1.-uDay)*.8+vec3(.03,.05,.08)*(1.-uDay);
        vec3 c = a*(L+spots(vP,n)*(1.-.62*uDay)*1.7);
        c = glass(c, vG, vP, n, v)+shine(vG, a);
        c += TEAL*.05*pow(1.-max(dot(n,v),0.),3.)*(1.-uDay);
        o = vec4(finish(c),1.);
      }`],
    /* leaves: many small cards scattered over every tree crown, each one turned half towards the viewer */
    leaf: [`
      layout(location=0) in vec4 iP; layout(location=1) in vec4 iN; layout(location=2) in vec4 iC; layout(location=4) in vec4 iD; layout(location=5) in vec4 iE;
      uniform mat4 uVP; out vec3 vP, vN, vC, vL; out vec2 vUv;
      void main(){
        vec2 q = vec2(gl_VertexID%2==0?-1.:1., gl_VertexID<2?-1.:1.); float t = iN.w*3.1415927+sin(uTime*1.1+iP.x*2.1+iP.z*1.7)*.11, c = cos(t), s = sin(t);
        vec3 n = normalize(iN.xyz), f = normalize(uEye-iP.xyz), w = normalize(n*.55+f), r = normalize(cross(vec3(.001,1.,0.),w)), u = cross(w,r); vec2 p = vec2(q.x*c-q.y*s, q.x*s+q.y*c)*iP.w;
        vP = iP.xyz+r*p.x+u*p.y+vec3(sin(uTime*.8+iP.x*.7+iP.z*.4),0.,cos(uTime*.6+iP.z*.8))*.010*iP.y; vUv = q*.5+.5; vC = iC.rgb;
        vN = normalize(n+(r*p.x+u*p.y)/iP.w*.55); vL = mix(iE.rgb*iE.rgb*6., iD.rgb*iD.rgb*2., uDay)*(.62+.76*iC.a); gl_Position = uVP*vec4(vP,1.);
      }`, `
      in vec3 vP, vN, vC, vL; in vec2 vUv; out vec4 o; uniform sampler2D uLeaf;
      void main(){
        vec4 t = texture(uLeaf, vUv); vec2 dx = dFdx(vUv)*128., dy = dFdy(vUv)*128.; float far = max(0., .5*log2(max(dot(dx,dx),dot(dy,dy))));
        float a = t.r*(1.+far*.30); a = clamp((a-.5)/max(fwidth(a),.001)+.5, 0., 1.); if(a < .06) discard;
        vec3 n = normalize(vN), v = normalize(uEye-vP), c = lin(vC)*(.30+1.15*t.g); float back = pow(max(dot(-v,SUN),0.),3.);
        vec3 L = vL*mix(.80+.30*n.y, .74+.52*max(dot(n,SUN),0.)+.45*back, uDay); L += vec3(.016,.034,.050)*(1.-uDay);
        c *= mix(vec3(1.), vec3(1.10,1.04,.72), uDay*.8); o = vec4(finish(c*(L+spots(vP,n)*(1.-.62*uDay)*1.3)), a);
      }`],
    /* the people: skin and cloth from one picture, bones from a small number table (one row per person) */
    human: [PROBE + `
      layout(location=0) in vec3 aPos; layout(location=1) in vec4 aNor; layout(location=2) in float aAo; layout(location=3) in vec2 aUv; layout(location=4) in uvec4 aBone; layout(location=5) in vec4 aWei;
      layout(location=6) in vec4 iA; layout(location=7) in vec4 iB; layout(location=8) in uvec4 iC;
      uniform mat4 uVP; uniform sampler2D uBones; out vec3 vP, vN, vL, vT; out vec2 vUv; out float vA;
      mat3x4 bone(uint b){ int c = int(b)*3, r = int(iB.y); return mat3x4(texelFetch(uBones,ivec2(c,r),0), texelFetch(uBones,ivec2(c+1,r),0), texelFetch(uBones,ivec2(c+2,r),0)); }
      vec3 dye(uint c){ return vec3(float(c>>16u), float((c>>8u)&255u), float(c&255u))/255.; }
      void main(){
        mat3x4 m = bone(aBone.x)*aWei.x+bone(aBone.y)*aWei.y+bone(aBone.z)*aWei.z+bone(aBone.w)*aWei.w;
        int k = int(aNor.w*127.+.5); vec3 p = vec4(k == 3 && iB.w > .5 ? vec3(0.,.5,0.) : aPos,1.)*m*iB.x, n = vec4(aNor.xyz,0.)*m; float c = cos(iA.w), s = sin(iA.w);
        vP = vec3(p.x*c+p.z*s, p.y, -p.x*s+p.z*c)+iA.xyz; vN = vec3(n.x*c+n.z*s, n.y, -n.x*s+n.z*c);
        #ifdef CAST
        vP -= SUN*max(0.,(vP.y-iA.y)/SUN.y); vP.y = iA.y+.014;
        #endif
        vT = k == 1 ? dye(iC.x) : k == 2 ? dye(iC.y) : k == 3 ? dye(iC.z) : k == 4 ? dye(iC.w) : vec3(iB.z);
        vA = aAo; vUv = aUv; vL = probe(iA.xz); gl_Position = uVP*vec4(vP,1.);
        #ifdef CAST
        gl_Position.z -= .0004*gl_Position.w;
        #endif
      }`, `
      in vec3 vP, vN, vL, vT; in vec2 vUv; in float vA; out vec4 o; uniform sampler2D uSkin;
      void main(){
        #ifdef CAST
        o = vec4(0.,0.,0.,SHADOW);
        #else
        vec4 t = texture(uSkin, vUv); if(t.a < .42) discard;
        vec3 n = normalize(vN), v = normalize(uEye-vP), a = lin(t.rgb)*lin(vT); n = gl_FrontFacing ? n : -n;
        float up = n.y*.5+.5, sun = max(dot(n,SUN)*.86+.14,0.), ao = mix(.30, 1., vA);
        vec3 L = vL*mix(.60+.55*up, .50+.32*up+.62*sun, uDay)*ao;
        L += (vec3(.10,.17,.30)*pow(max(dot(n, normalize(vec3(-.45,.7,-.6))),0.),1.5)*.9+vec3(.035,.055,.085))*(1.-uDay)*ao;
        vec3 c = a*(L+spots(vP,n)*(1.-.62*uDay)*1.5*ao);
        c += (vec3(.10,.30,.30)*(1.-uDay)+vec3(.20)*uDay)*a*pow(1.-max(dot(n,v),0.),3.)*ao;
        o = vec4(finish(c),1.);
        #endif
      }`],
    sky: [`
      out vec2 vQ; void main(){ vec2 p = vec2(gl_VertexID==1?3.:-1., gl_VertexID==2?3.:-1.); vQ = p; gl_Position = vec4(p,.9999,1.); }`, `
      in vec2 vQ; out vec4 o; uniform vec4 uSky; uniform vec3 uF, uR, uU;   // centre of the light, aspect; the way the viewer looks
      const vec3 MOON = vec3(-.9085,.2650,-.3231);
      void main(){
        vec2 p = (vQ-uSky.xy)*vec2(uSky.z,1.); float r = length(p*vec2(.62,.92));
        vec3 n = mix(vec3(.043,.180,.205), vec3(.020,.066,.112), smoothstep(0.,.85,r)); n = mix(n, vec3(.012,.036,.066), smoothstep(.7,1.75,r));
        vec3 g = normalize(uF+uR*vQ.x+uU*vQ.y); float up = smoothstep(-.10,.015,g.y);
        if(up > 0.){                          // the night sky above the roofs: haze, stars and a moon
          vec3 s = mix(vec3(.050,.150,.190), vec3(.020,.062,.112), smoothstep(-.02,.16,g.y)); s = mix(s, vec3(.010,.030,.062), smoothstep(.10,.55,g.y));
          s += vec3(.34,.20,.08)*.16*exp(-max(g.y,0.)*17.);
          vec2 q = vec2(atan(g.x,-g.z), g.y)*46., c = floor(q), w = max(fwidth(q),.0001); float h = hash(c); vec2 m = c+.2+.6*vec2(hash(c+3.1),hash(c+8.7));
          s += mix(vec3(.62,.85,1.),vec3(1.,.93,.80),hash(c+5.))*step(.78,h)*smoothstep(1.5,.3,length((q-m)/w))*(.25+.75*hash(c+1.7))*(.8+.2*sin(uTime*1.6+h*90.))*smoothstep(.02,.16,g.y);
          float d = acos(clamp(dot(g,MOON),-1.,1.)), e = fwidth(d); vec3 k = (g-MOON*dot(g,MOON))*26.;
          s += vec3(.55,.78,.86)*(.24*exp(-d*13.)+.10*exp(-d*4.));
          s = mix(s, vec3(.97,.98,.93)*(.90-.13*smoothstep(.35,.0,length(k.yz-vec2(.25,.2)))-.10*smoothstep(.28,.0,length(k.yz-vec2(-.30,-.15)))-.08*smoothstep(.2,.0,length(k.yz-vec2(.05,-.42)))), smoothstep(.034+e,.034-e,d));
          n = mix(n, s, up);
        }
        vec3 d = mix(vec3(1.), vec3(.918,.955,.955), smoothstep(0.,.75,r)); d = mix(d, vec3(.795,.875,.885), smoothstep(.6,1.7,r));
        d = mix(d, mix(vec3(.93,.97,.98), vec3(.46,.72,.86), smoothstep(0.,.5,g.y)), up);
        vec3 k = mix(vec3(.98,.80,.62), vec3(.55,.66,.72), smoothstep(-.9,.7,vQ.y));
        vec3 c = mix(n, d, uDay); c = mix(c, k, uDay*(1.-uDay)*1.6);
        o = vec4(c+(hash(gl_FragCoord.xy)-.5)/200.,1.);
      }`],
    floor: [`
      uniform mat4 uVP; out vec2 vX; void main(){ vec2 p = vec2(gl_VertexID%2==0?-1.:1., gl_VertexID<2?-1.:1.)*60.; vX = p; gl_Position = uVP*vec4(p.x,-1.32,p.y,1.); }`, `
      in vec2 vX; out vec4 o;
      float box(vec2 p, vec2 b, float r){ vec2 q = abs(p)-b+r; return length(max(q,0.))+min(max(q.x,q.y),0.)-r; }
      void main(){
        float d = max(box(vX,vec2(15.,11.),1.6),0.), s = max(box(vX-vec2(1.5,-1.4),vec2(15.,11.),1.8),0.);
        float sh = (.30*exp(-s*.42)+.22*exp(-d*2.2))*uDay; vec3 g = vec3(.05,.50,.40)*(.62*exp(-d*1.05)+.16*exp(-d*.26))*(1.-uDay);
        float f = smoothstep(58.,30.,length(vX)); o = vec4((g+vec3(.10,.17,.19)*sh)*f, sh*f);
      }`],
    beam: [`
      uniform mat4 uVP; uniform vec4 uCA[18], uCT[18]; uniform vec3 uCC[18]; out float vT, vE; flat out vec3 vC;
      void main(){
        int k = gl_InstanceID; float t = float(gl_VertexID&1), a = float(gl_VertexID/2)/30.*6.2831853; vec3 r = vec3(cos(a),0.,sin(a));
        vec3 A = uCA[k].xyz, T = uCT[k].xyz, B = T+r*uCT[k].w, p = mix(A+r*.03, B, t), g = normalize(B-A);
        vec3 n = normalize(r-g*dot(r,g)); vE = abs(dot(n, normalize(uEye-p))); vT = t; vC = uCC[k]*uCA[k].w; gl_Position = uVP*vec4(p,1.);
      }`, `
      in float vT, vE; flat in vec3 vC; out vec4 o;
      void main(){ float a = pow(1.-vT*.86,1.5)*smoothstep(.0,.75,vE); o = vec4(vC*a*(.9+.1*hash(gl_FragCoord.xy)),0.); }`],
    decal: [`
      layout(location=0) in vec4 iP; layout(location=1) in vec4 iS; layout(location=2) in vec4 iC; uniform mat4 uVP; out vec2 vQ; flat out vec4 vC; flat out float vK;
      void main(){
        vec2 q = vec2(gl_VertexID%2==0?-1.:1., gl_VertexID<2?-1.:1.); vQ = q; vC = iC; vK = iS.z; float c = cos(iP.w), s = sin(iP.w); vec2 p = q*iS.xy; vec3 w;
        if(iS.z > 3.5){ vec3 f = normalize(uEye-iP.xyz), r = normalize(cross(vec3(0.,1.,0.),f)), u = cross(f,r); w = iP.xyz+r*p.x+u*p.y; }
        else w = iP.xyz+vec3(p.x*c+p.y*s,0.,-p.x*s+p.y*c);
        gl_Position = uVP*vec4(w,1.); gl_Position.z -= .0006*gl_Position.w;
      }`, `
      in vec2 vQ; flat in vec4 vC; flat in float vK; out vec4 o;
      void main(){
        float r = length(vQ);
        if(vK < .5){ float a = vC.a*pow(clamp(1.-r,0.,1.),1.25); o = vec4(0.,0.,0.,a); }                     // soft shadow
        else if(vK < 1.5){                                                                                   // what a camera looks at
          float w = fwidth(r)*1.3, ring = smoothstep(w,0.,abs(r-.94)), a = atan(vQ.y,vQ.x), sweep = fract((a+uTime*1.7)/6.2831853);
          float ticks = smoothstep(w*1.2,0.,abs(r-.985))*step(.93,cos(a*4.));
          o = vec4(vC.rgb*vC.a*(ring*.85+ticks*.9+step(r,.94)*(.07+.30*pow(sweep,7.))),0.);
        }
        else if(vK < 2.5){ float y = vQ.y*.5+.5, w = .32+.62*y; o = vec4(vC.rgb*vC.a*smoothstep(w,w*.25,abs(vQ.x))*smoothstep(0.,.18,y)*pow(1.-y,1.4),0.); } // headlights
        else if(vK < 3.5){ float e = smoothstep(1.,.86,abs(vQ.x)); o = vec4(vC.rgb*vC.a*e*(pow(1.-abs(vQ.y),3.)*.55+smoothstep(.16,.05,abs(vQ.y))),0.); }          // a line on the ground
        else o = vec4(vC.rgb*vC.a*(pow(clamp(1.-r,0.,1.),2.6)),0.);                                            // glow around a lamp
      }`],
    pane: [`
      layout(location=0) in vec4 aPos; layout(location=1) in vec4 aNor; uniform mat4 uVP; out vec3 vP, vN; void main(){ vP = aPos.xyz; vN = aNor.xyz; gl_Position = uVP*vec4(vP,1.); }`, `
      in vec3 vP, vN; out vec4 o;
      void main(){ vec3 v = normalize(uEye-vP); float f = pow(1.-abs(dot(vN,v)),2.5), s = smoothstep(.02,.0,abs(fract((vP.x-vP.y*.7+vP.z*.3)*.42)-.5)-.10)*.10; vec3 c = mix(vec3(.10,.24,.27),vec3(.86,.95,.97),uDay); float a = (.05+.45*f+s)*mix(.55,1.,uDay); o = vec4(c*a,a*.55); }`]
  };
  function program(name, def = "") {
    const p = gl.createProgram();
    SRC[name].forEach((s, i) => {
      const h = gl.createShader(i ? gl.FRAGMENT_SHADER : gl.VERTEX_SHADER);
      gl.shaderSource(h, "#version 300 es\n" + def + COMMON + (i ? TONE : "") + s); gl.compileShader(h);
      if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw new Error(name + ": " + gl.getShaderInfoLog(h));
      gl.attachShader(p, h);
    });
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(name + ": " + gl.getProgramInfoLog(p));
    const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const k = gl.getActiveUniform(p, i).name.replace("[0]", ""); u[k] = gl.getUniformLocation(p, k); }
    return { p, u };
  }

  const state = { day: 0, lid: 0, near: 0, p: 0, scene: names[0], v: null, dpr: 1, w: 1, h: 1, paused: false };

  /* 4. VIEWS ------------------------------------------------------------
     x, y, h = the point we look at; az = where the viewer stands (180 = south),
     el = angle above the ground, d = distance, sx/sy = shift on the screen
     (0.27 leaves the left side free for words). On phones the town has its own
     box above the words, so there is no shift and "p" gives the distance.   */
  const VIEWS = {
    far: { x: 0.4, y: -0.6, h: 0.7, az: 232, el: 30, d: 62, p: 78, fov: 27, sx: 0.24 }, /* the first look, before the camera glides down to the street */
    hero: { x: 0.9, y: -0.6, h: 0.9, az: 205, el: 13, d: 15, px: 0.1, py: -1.7, p: 11.4, fov: 30, sx: 0.27 },
    watch: { x: -3.3, y: 0.35, h: 0.85, az: 96, el: 7.5, d: 6.8, p: 6.6, fov: 34, sx: 0.27 },
    rule0: { x: 0.9, y: 3.2, h: 0.8, az: 133, el: 27, d: 12.5, p: 13, fov: 28, sx: 0.24 },
    rule1: { x: -11.2, y: 1.6, h: 0.7, az: 172, el: 25, d: 13.5, p: 14, fov: 28, sx: 0.24 },
    rule2: { x: 12.9, y: 1.5, h: 0.9, az: 197, el: 24, d: 13.5, p: 14.5, fov: 28, sx: 0.24 },
    pilens: { x: -0.9, y: 2.6, h: 0.75, az: 171, el: 42, d: 12.2, p: 12.5, fov: 28, sx: 0.29 },
    day: { x: 0, y: 0, h: 0.4, az: 156, el: 33, d: 60, p: 76, fov: 27, sx: 0.29 },
    place0: { x: -1.4, y: 1.8, h: 1.0, az: 168, el: 24, d: 15, p: 16, fov: 28, sx: 0.25 },
    place1: { x: -5.1, y: 1.6, h: 1.3, az: 190, el: 22, d: 15, p: 16, fov: 28, sx: 0.25 },
    place2: { x: 7.3, y: 2.0, h: 3.0, az: 203, el: 20, d: 24, p: 25, fov: 28, sx: 0.25 },
    place3: { x: -10.3, y: -8.0, h: 1.0, az: 165, el: 25, d: 18, p: 19, fov: 28, sx: 0.25 },
    place4: { x: 12.0, y: 2.6, h: 1.3, az: 202, el: 24, d: 18, p: 19, fov: 28, sx: 0.25 },
    place5: { x: 7.2, y: -8.2, h: 0.9, az: 194, el: 21, d: 14.5, p: 15.5, fov: 28, sx: 0.25 },
    /* inner pages */
    crossing: { x: 2.0, y: 0.6, h: 1.0, az: 214, el: 25, d: 26, p: 27, fov: 28, sx: 0.30 },
    box: { x: 0.12, y: 1.95, h: 0.82, az: 188, el: 19, d: 3.9, p: 4.4, fov: 30, sx: 0.31 },
    studio: { x: 7.2, y: -8.4, h: 0.85, az: 199, el: 20, d: 15.5, p: 16, fov: 28, sx: 0.33 },
    park: { x: -2.6, y: -6.2, h: 0.6, az: 152, el: 27, d: 18, p: 19, fov: 28, sx: 0.33 },
    gate: { x: 2.8, y: 7.6, h: 1.9, az: 186, el: 15, d: 20, p: 20, fov: 28, sx: 0.29 },
    cat: { x: 1.0, y: 1.6, h: 0.3, az: 118, el: 20, d: 6, p: 6.4, fov: 28, sx: 0.24 }
  };
  function view(name) {
    const v = VIEWS[name], wide = state.w / state.h;
    if (split.matches) return { ...v, x: v.px ?? v.x, y: v.py ?? v.y, d: v.p * clamp(0.92 / wide, 0.66, 1.2), sx: 0, sy: 0 }; /* px, py = another point to look at on phones */
    return { ...v, d: v.d * clamp(1.72 / wide, 1, 1.5), sy: 0 };
  }

  /* 5. PEOPLE, TRAFFIC AND THE STORY SCENES ----------------------------- */
  /* A route is a list of [x, y, height, seconds to wait, "ew"/"ns" = wait for that road to be free]. */
  const R = {
    shopper: { loop: 1, p: [[-0.2, 0.9], [-0.25, 1.42, 0.15], [-1.0, 1.5, 0.15], [-1.15, 2.25, 0.15, 3], [-1.0, 1.5, 0.15], [-0.25, 1.42, 0.15], [-0.2, 0.9], [0.55, 0.4], [0.85, -0.22, 0.1, 0, "ew"], [0.85, -0.5, 0], [0.85, -3.1, 0], [0.85, -3.4], [0.35, -3.72], [0.05, -4.05, 0.16, 5], [0.35, -3.72], [0.85, -3.4, 0.1, 0, "ew"], [0.85, -3.1, 0], [0.85, -0.5, 0], [0.85, -0.22], [0.55, 0.4]] },
    pharmacy: { p: [[-7.7, 0.45], [-5.5, 0.55], [-5.1, 0.85, 0.1, 3], [-4.6, 0.5], [-4.05, 0.42, 0.1, 1]] },
    pupil: { p: [[-8.7, -0.05], [-11.3, -0.12, 0.1, 1], [-11.3, 0.95, 0.12], [-9.55, 1.15, 0.12], [-9.55, 4.7, 0.12], [-11.3, 5.0, 0.12, 3]] },
    office: { loop: 1, p: [[7.35, 0.95, 0.1, 2], [5.9, 0.62], [4.55, 0.27, 0.1, 0, "ns"], [4.0, 0.25, 0], [1.6, 0.25, 0], [1.3, 0.27], [-0.1, 0.55, 0.1, 3], [1.3, 0.27, 0.1, 0, "ns"], [1.6, 0.25, 0], [4.0, 0.25, 0], [4.55, 0.27], [5.9, 0.62]] },
    home: { p: [[-12.65, -9.35, 0.1, 2], [-9.85, -9.3], [-9.85, -5.2], [-9.3, -4.4, 0.165], [-9.1, -3.62], [-6.2, -3.62, 0.1, 1], [-5.85, -5.6, 0.1, 2]] },
    path: { p: [[0.95, -5.03, 0.165], [-1.25, -6.4, 0.165], [-1.38, -8.0, 0.165], [-0.62, -10.3, 0.165, 2]] },
    loader: { p: [[12.86, 2.6, 0.12, 2], [13.2, 2.25, 0.12], [13.2, 1.35, 0.12], [13.6, 0.72, 0.12, 2]] },
    cat: { p: [[0.95, 0.75, 0.1, 3], [1.02, 1.5, 0.1, 4], [0.98, 2.5, 0.1, 5]] },
    lane: { p: [[4.45, 1.2], [4.45, 5.6, 0.1, 1]] },
    corner: { p: [[5.2, -3.6, 0.1, 1], [9.2, -3.62], [10.0, -3.6, 0.1, 2]] }
  };
  Object.values(R).forEach((r) => { r.p = r.p.map((q) => [q[0], q[1], q[2] === undefined ? 0.1 : q[2], q[3] || 0, q[4]]); if (!r.loop) r.p = [...r.p, ...r.p.slice(1, -1).reverse()]; });
  const C = { white: "#f3f1ea", cream: "#e4d8c0", sky: "#a8c4d8", blue: "#86a8c6", slate: "#7a8d9e", navy: "#2e3d55", ink: "#343d49", dark: "#272e37", teal: "#2f8f84", mint: "#a9d2c6", green: "#1f8a74", olive: "#6b7458", sand: "#cbb48e", brown: "#8a7156", rust: "#b0563f", rose: "#a84a5e", plum: "#6f5a7a", grey: "#c3cacc", black: "#23272e", amber: "#e9ae45" };
  /* m = body and clothes, c = colours of the upper cloth, the lower cloth, and the scarf / waistcoat / cap / bag */
  const people = [
    { r: "shopper", m: "m_kameez", c: ["cream", "cream"] }, { r: "pharmacy", m: "f_scarf", c: ["teal", "white", "cream"] },
    { r: "pupil", m: "b_school", c: ["white", "slate", "green"] }, { r: "pupil", m: "g_school", c: ["sky", "white", "rose"], at: 5 },
    { r: "office", m: "m_shirt", c: ["blue", "ink"] }, { r: "home", m: "f_hair", c: ["rose", "cream"], v: 0.47, at: 6 }, { r: "home", m: "b_school", c: ["amber", "navy", "navy"], v: 0.47, at: 6, off: 0.27, bare: 1 },
    { r: "path", m: "m_old", c: ["grey", "grey"], v: 0.36 }, { r: "loader", m: "m_work", c: ["white", "teal", "amber"], parcel: 1 },
    { r: "lane", m: "m_jacket", c: ["olive", "navy"], at: 2, hands: "phone" }, { r: "corner", m: "m_vest", c: ["white", "white", "ink"], at: 1 }, { r: "corner", m: "m_kameez", c: ["slate", "slate"], at: 1, off: 0.29 },
    { ring: [-2.4, -7.1, 1.13, 0.30], m: "m_tee", c: ["rust", "navy"] }, { ring: [-2.4, -7.1, 1.05, 0.30], m: "f_abaya", c: ["black", "black", "black"], at: 0.45 }, { ring: [-2.4, -7.1, 1.09, -0.28], m: "f_scarf", c: ["plum", "cream", "mint"], at: 2.6 },
    { ring: [-11.85, 2.98, 0.95, 0.75], m: "b_school", c: ["white", "slate"], run: 1, bare: 1, ball: 1 }, { ring: [-11.6, 2.9, 0.75, -0.65], m: "g_school", c: ["sky", "white"], run: 1, bare: 1, at: 2.2, ball: 1 },
    { still: [-0.2, 2.45, 0.15, 0], m: "m_vest", c: ["mint", "mint", "ink"], pose: "serve" }, { still: [-0.2, -4.12, 0.165, 0], m: "m_old", c: ["white", "white"], pose: "serve" },
    { still: [-1.15, -4.75, 0.165, 80], seat: 0.20, m: "m_tee", c: ["blue", "ink"], pose: "tea" }, { still: [-1.35, -5.2, 0.165, 110], seat: 0.20, m: "m_kameez", c: ["sand", "sand"], pose: "sit" },
    { still: [5.57, -8.08, 0.16, 180], seat: 0.22, m: "m_shirt", c: ["white", "ink"], pose: "type" }, { still: [6.33, -8.08, 0.16, 180], seat: 0.22, m: "f_scarf", c: ["mint", "white", "navy"], pose: "type" },
    { still: [7.57, -8.08, 0.16, 180], seat: 0.22, m: "m_jacket", c: ["ink", "navy"], pose: "type" }, { still: [8.75, -7.0, 0.16, 235], m: "f_hair", c: ["green", "white"], pose: "talk" },
    { still: [6.05, 0.95, 0.1, 0], m: "m_shirt", c: ["slate", "dark"], pose: "arms" }, { still: [-5.1, 1.95, 0.15, 0], m: "m_shirt", c: ["white", "ink"], pose: "serve" },
    { still: [-2.95, 0.52, 0.1, 78], m: "m_kameez", c: ["white", "white"], pose: "talk" }, { still: [-2.52, 0.60, 0.1, -98], m: "m_tee", c: ["olive", "navy"], pose: "arms" }
  ];
  const visitor = { m: "m_jacket", c: ["dark", "ink"], hidden: 1, x: 0, y: 0, h: 0.1, yaw: 0, ph: 0, label: "Person" };
  people.push(visitor);
  const pet = { r: "cat", v: 0.35, label: "Cat" };
  const LANES = [{ ax: 0, s: 1, y: -1.1, stop: 0.18 }, { ax: 0, s: -1, y: -2.5, stop: -5.42 }, { ax: 1, s: 1, y: 2.15, stop: -4.5 }, { ax: 1, s: -1, y: 3.45, stop: -0.9 }];
  const cars = [
    { m: "rickshaw", lane: 0, at: -6, v: 1.5, len: 1.2, w: 0.62, name: "Rickshaw" }, { m: "car", t: "white", lane: 0, at: -13, v: 2.1, len: 1.65, w: 0.7, name: "Car" }, { m: "bike", t: "rust", lane: 0, at: 6, v: 1.9, len: 0.85, w: 0.35, name: "Motorbike", rider: { m: "m_kameez", c: ["cream", "cream"] } },
    { m: "pickup", t: "white", lane: 1, at: -11, v: 1.7, len: 1.75, w: 0.7, name: "Pickup" }, { m: "car", t: "slate", lane: 1, at: 1, v: 2.0, len: 1.65, w: 0.7, name: "Car" }, { m: "bike", t: "navy", lane: 1, at: 7, v: 2.1, len: 0.85, w: 0.35, name: "Motorbike", rider: { m: "m_tee", c: ["blue", "navy"] } },
    { m: "car", t: "sand", lane: 2, at: -7, v: 1.7, len: 1.65, w: 0.7, name: "Car" }, { m: "rickshaw", lane: 3, at: -8, v: 1.4, len: 1.2, w: 0.62, name: "Rickshaw" }
  ].map((c) => ({ ...c, u: c.v }));
  /* the crossing: the main road moves, then the side road, with a gap in between */
  let clock = 0;
  const phase = () => clock % 26;
  const green = (ax) => (ax === 0 ? phase() < 13 : phase() > 15 && phase() < 23.5);
  const free = (road) => (road === "ew" ? phase() > 14.2 && phase() < 20.5 : phase() < 8.5 && phase() > 0.6);

  function initWalkers() {
    const dress = (p) => { const m = men[p.m]; p.k = 0.975 + 0.05 * rnd(); p.tone = 0.90 + 0.14 * rnd(); p.dye = [...p.c, "white", "white"].slice(0, 3).map((n) => parseInt(C[n].slice(1), 16)).concat(p.m === "m_old" ? 0xb9b4ad : 0x2b2320); p.leg = m.leg * p.k; p.tall = m.tall * p.k; p.ph = rnd(); p.mood = rnd() * 60; };
    people.forEach(dress); cars.forEach((c) => { c.tint = hex(C[c.t] || "#ffffff"); if (c.rider) { dress(c.rider); c.rider.pose = "ride"; } });
    people.concat(pet).forEach((p, i) => {
      p.v = p.v || 0.46 + 0.10 * rnd(); p.label = p.label || "Person"; p.i = 0; p.f = 0; p.wait = 0; p.go = 0; p.leg = p.leg || 0.4; p.ph = p.ph || 0;
      if (p.r) for (let n = 0; n < 60 * (p.at || i * 1.7); n++) walk(p, 1 / 12);
      if (p.still) { [p.x, p.y, p.h] = p.still; p.yaw = p.still[3] * D; }
    });
  }
  function turn(p, a, dt) { let d = (a - p.yaw) % (2 * Math.PI); if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; p.yaw = (p.yaw || 0) + d * Math.min(1, dt * 7); }
  /* the walk moves on by the way really covered, so the feet do not slide */
  function stride(p, way) { if (CLIPS.walk) p.ph += way / ((p.run ? CLIPS.run : CLIPS.walk).len * p.leg); }
  function walk(p, dt) {
    if (p.ring) {
      const [cx, cy, r, w] = p.ring; const v = p.run ? 1.15 : p.v * Math.abs(w) * 3; p.f += dt * v * Math.sign(w) / r; const a = p.f + (p.at || 0) * 1.4;
      p.x = cx + r * Math.cos(a); p.y = cy + r * Math.sin(a); p.h = r > 1 ? 0.165 : 0.13; p.yaw = a + (w > 0 ? Math.PI : 0); p.go = 1; stride(p, v * dt); return;
    }
    if (!p.r) return;
    const q = R[p.r].p, a = q[p.i], b = q[(p.i + 1) % q.length];
    if (p.yaw === undefined) p.yaw = 0;
    if (p.wait > 0 || (p.f === 0 && a[4] && !free(a[4]))) { p.wait -= dt; p.go = Math.max(0, p.go - dt * 5); p.x = a[0]; p.y = a[1]; p.h = a[2]; return; }
    const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1e-3;
    p.go = Math.min(1, p.go + dt * 5); p.f += p.v * dt / L; stride(p, p.v * dt); turn(p, Math.atan2(dx, -dy), dt);
    const t = Math.min(1, p.f); p.x = a[0] + dx * t; p.y = a[1] + dy * t; p.h = mix(a[2], b[2], t);
    if (p.f >= 1) { p.i = (p.i + 1) % q.length; p.f = 0; p.wait = b[3]; }
  }
  function drive(dt) {
    cars.forEach((c) => {
      const L = LANES[c.lane], end = L.ax ? 11 : 15; let room = 99;
      if (!green(L.ax)) { const d = L.stop - c.at - c.len / 2; if (d > -0.25) room = d; }
      cars.forEach((o) => { if (o !== c && o.lane === c.lane && o.at > c.at) room = Math.min(room, o.at - c.at - (o.len + c.len) / 2 - 0.45); });
      const want = Math.min(c.v, Math.sqrt(Math.max(0, 2 * 1.5 * (room - 0.05))));
      c.u += clamp(want - c.u, -4 * dt, 1.1 * dt); if (c.u < 0.01) c.u = 0; c.at += c.u * dt;
      if (c.at > end) { const first = Math.min(...cars.filter((o) => o !== c && o.lane === c.lane).map((o) => o.at)); c.at = Math.min(-end, first - 3); }
      const s = c.at * L.s; c.x = L.ax ? L.y : s; c.y = L.ax ? s : L.y; c.yaw = L.ax ? (L.s > 0 ? Math.PI : 0) : L.s * Math.PI / 2;
      c.pop = c.at < -end ? 0 : ease(0, 1.1, end - Math.abs(c.at) - 0.12); c.h = 0; c.label = c.name;
    });
  }
  /* The three example rules. "at" is when the thing the rule asks about happens (seconds). */
  const RULES = [
    { cam: "store", at: 5.2, p: [[1.02, 6.9], [1.02, 3.72], [0.2, 3.72, 0.15]], alert: [0.72, 3.72] },
    { cam: "school", at: 5.0, p: [[-8.6, -0.1], [-11.3, -0.12], [-11.3, 2.0, 0.12]], alert: [-11.3, 0.55], line: [-11.3, 0.55, 0.62] },
    { cam: "factory", at: 4.2, smoke: [13.65, 1.45], alert: [13.75, 1.5] }
  ];
  const story = { rule: 0, t: 0, on: 0, step: -1, alert: 0 };
  function playStory(dt) {
    const r = RULES[story.rule]; story.t += dt * (story.on > 0.5 ? 1 : 0); visitor.hidden = 1;
    if (r.p && story.on > 0.3) {
      let total = 0; const seg = r.p.slice(1).map((q, i) => { const l = Math.hypot(q[0] - r.p[i][0], q[1] - r.p[i][1]); total += l; return l; });
      let hit = 0; r.p.slice(1).some((q, i) => { const a = r.p[i]; const d = Math.hypot(r.alert[0] - a[0], r.alert[1] - a[1]) + Math.hypot(q[0] - r.alert[0], q[1] - r.alert[1]) - seg[i]; if (d < 0.02) { hit += Math.hypot(r.alert[0] - a[0], r.alert[1] - a[1]); return true; } hit += seg[i]; return false; });
      const v = hit / r.at; let s = clamp(story.t * v, 0, total); const moving = s < total;
      let i = 0; while (i < seg.length - 1 && s > seg[i]) s -= seg[i++];
      const a = r.p[i], b = r.p[i + 1], f = s / seg[i]; visitor.x = mix(a[0], b[0], f); visitor.y = mix(a[1], b[1], f); visitor.h = mix(a[2] || 0.1, b[2] || 0.1, f);
      turn(visitor, Math.atan2(b[0] - a[0], -(b[1] - a[1])), story.t < 0.1 ? 9 : dt); visitor.go = moving ? 1 : Math.max(0, visitor.go - dt * 5); if (moving) stride(visitor, v * dt); visitor.hidden = 0;
    }
    story.alert = ease(r.at, r.at + 0.25, story.t) * story.on;
    const step = story.t < r.at ? 0 : story.t < r.at + 1.1 ? 1 : story.t < r.at + 2.4 ? 2 : 3;
    if (step !== story.step) { story.step = step; root.dispatchEvent(new CustomEvent("town:step", { detail: { rule: story.rule, step } })); }
  }

  const batch = {};
  const put = (part, m, t) => { const b = batch[part]; if (!b || b.n >= b.max) return; b.data.set(m, b.n * 16); b.data[b.n * 16 + 12] = t[0]; b.data[b.n * 16 + 13] = t[1]; b.data[b.n * 16 + 14] = t[2]; b.data[b.n * 16 + 15] = 1; b.n++; };
  const M = new Float32Array(12), W3 = [1, 1, 1];
  /* place a part: base position and turn (cy, sy), size k, then an offset and a swing around its own top */
  function place(x, h, z, cy, sy, k, ox, oy, oz, a) {
    const c = Math.cos(a), s = Math.sin(a), X = cy, Z = sy;
    M[0] = k * X; M[1] = k * Z * s; M[2] = k * Z * c; M[3] = x + k * (X * ox + Z * oz);
    M[4] = 0; M[5] = k * c; M[6] = -k * s; M[7] = h + k * oy;
    M[8] = -k * Z; M[9] = k * X * s; M[10] = k * X * c; M[11] = z + k * (-Z * ox + X * oz);
    return M;
  }

  /* The people. Each has 13 bones: hips, chest, head, right thigh / shin / foot / upper arm / forearm, then the same on the left.
     Walking and running are recordings of real people; standing, sitting and working are set by hand below, in degrees:
     [bend forward (-) or back (+) for arms and legs, turn, lean]. */
  const PARENT = [-1, 0, 1, 0, 3, 4, 1, 6, 0, 8, 9, 1, 11], CLIPS = {}, men = {}, POSES = {};
  const SEATED = { 3: [-84, -8, 0], 4: [84, 0, 0], 8: [-84, 8, 0], 9: [84, 0, 0] };
  const SET = {
    stand: { 1: [2, 0, 0], 2: [2, 0, 0], 3: [-3, -5, -3], 4: [5, 0, 0], 8: [1, 6, 4], 9: [2, 0, 0], 6: [4, 0, -2], 7: [-18, 12, 0], 11: [1, 0, 2], 12: [-14, -12, 0] },
    talk: { 1: [3, -4, 0], 2: [-1, 0, 0], 3: [-3, -6, -4], 4: [5, 0, 0], 8: [1, 8, 5], 9: [2, 0, 0], 6: [-20, 0, -7], 7: [-74, 14, 0], 11: [3, 0, 3], 12: [-34, -14, 0] },
    arms: { 1: [-2, 0, 0], 2: [3, 0, 0], 3: [-2, -7, -5], 4: [3, 0, 0], 8: [1, 8, 6], 9: [2, 0, 0], 6: [-20, 0, -6], 7: [-92, 58, 0], 11: [-16, 0, 6], 12: [-84, -58, 0] },
    serve: { 1: [7, 0, 0], 2: [9, 0, 0], 3: [-2, -4, -3], 4: [3, 0, 0], 8: [0, 5, 3], 9: [2, 0, 0], 6: [-26, 0, -4], 7: [-50, 14, 0], 11: [-20, 0, 4], 12: [-62, -14, 0] },
    phone: { 2: [24, 5, 0], 6: [-20, 0, -4], 7: [-96, 30, 0], 11: [2, 0, 2], 12: [-16, 0, 0] },
    carry: { 6: [-12, 0, -4], 7: [-76, 4, 0], 11: [-12, 0, 4], 12: [-76, -4, 0] },
    type: { ...SEATED, 1: [9, 0, 0], 2: [6, 0, 0], 6: [-34, 0, -3], 7: [-52, 9, 0], 11: [-34, 0, 3], 12: [-52, -9, 0] },
    sit: { ...SEATED, 0: [-5, 0, 0], 3: [-79, -12, 0], 8: [-79, 14, 0], 1: [4, 0, 0], 2: [2, 0, 0], 6: [-10, 0, -5], 7: [-58, 20, 0], 11: [-10, 0, 5], 12: [-58, -20, 0] },
    tea: { ...SEATED, 1: [7, 0, 0], 2: [3, 0, 0], 6: [-24, 0, -6], 7: [-96, 22, 0], 11: [-10, 0, 5], 12: [-60, -20, 0] },
    ride: { 0: [10, 0, 0], 1: [3, 0, 0], 2: [-10, 0, 0], 3: [-74, -14, 0], 4: [92, 0, 0], 8: [-74, 14, 0], 9: [92, 0, 0], 6: [-58, 0, -9], 7: [-16, 0, 0], 11: [-58, 0, 9], 12: [-16, 0, 0] }
  };
  const times = (a, b) => [a[0] * b[0] - a[1] * b[1] - a[2] * b[2] - a[3] * b[3], a[0] * b[1] + a[1] * b[0] + a[2] * b[3] - a[3] * b[2], a[0] * b[2] - a[1] * b[3] + a[2] * b[0] + a[3] * b[1], a[0] * b[3] + a[1] * b[2] - a[2] * b[1] + a[3] * b[0]];
  const spin = (i, deg) => { const q = [Math.cos(deg * D / 2), 0, 0, 0]; q[i + 1] = Math.sin(deg * D / 2); return q; };
  for (const n in SET) {
    const g = []; PARENT.forEach((up, b) => { const [x, y, z] = SET[n][b] || [0, 0, 0], l = times(spin(1, y), times(spin(2, z), spin(0, x))); g[b] = b === 5 || b === 10 ? [1, 0, 0, 0] : up < 0 ? l : times(g[up], l); });
    POSES[n] = new Float32Array(g.flat());
  }
  const ROWS = 48, BW = 39, bones = new Float32Array(ROWS * BW * 4), q4 = new Float32Array(52), rot = new Float32Array(117), at3 = new Float32Array(39);
  let rows = 0;
  const lead = (k, q) => { const g = times(q, [q4[k], q4[k + 1], q4[k + 2], q4[k + 3]]); for (let c = 0; c < 4; c++) q4[k + c] = g[c]; };
  function drawPerson(p, x, y, h, yaw, grow = 1) {
    const m = men[p.m]; if (rows >= ROWS || m.n >= m.max) return;
    const go = p.go || 0, clip = p.run ? CLIPS.run : CLIPS.walk, f = (p.ph - Math.floor(p.ph)) * clip.n, i = Math.floor(f) % clip.n * 52, j = (Math.floor(f) + 1) % clip.n * 52, t = f - Math.floor(f), rest = POSES[p.pose || "stand"], busy = p.hands || (p.parcel && p.i < 3 ? "carry" : ""), T = clock + p.mood;
    for (let b = 0, k = 0; b < 13; b++, k += 4) {
      const own = busy && (b === 6 || b === 7 || b === 11 || b === 12 || (b === 2 && busy === "phone")) ? POSES[busy] : null; let dot = 0, l = 0;
      for (let c = 0; c < 4; c++) dot += (q4[k + c] = clip.q[i + k + c] * (1 - t) + clip.q[j + k + c] * t) * rest[k + c];
      for (let c = 0; c < 4; c++) { const r = rest[k + c] * (dot < 0 ? -1 : 1), v = own ? own[k + c] : q4[k + c] * go + r * (1 - go); q4[k + c] = v; l += v * v; }
      l = 1 / Math.sqrt(l); for (let c = 0; c < 4; c++) q4[k + c] *= l;
    }
    /* breathing, looking around, moving the hands while talking or typing */
    const calmly = 1 - go; lead(4, spin(0, calmly * 1.1 * Math.sin(T * 1.7))); lead(8, spin(1, (Math.sin(T * 0.41) + Math.sin(T * 0.27 + 2)) * (p.pose === "type" || busy === "phone" ? 4 : 7 + 9 * calmly)));
    if (p.pose === "talk") { lead(28, spin(0, 13 * Math.sin(T * 2.3) * Math.sin(T * 0.6))); lead(28, spin(1, 12 * Math.sin(T * 1.5))); lead(48, spin(0, 9 * Math.sin(T * 1.9 + 1))); }
    if (p.pose === "type" || p.pose === "serve") { lead(28, spin(0, 2.4 * Math.sin(T * 9))); lead(48, spin(0, 2.4 * Math.sin(T * 8 + 1))); }
    if (p.pose === "tea") { const s = 26 * ease(0.55, 0.95, Math.sin(T * 0.5)); lead(28, spin(0, -s)); lead(24, spin(0, -s * 0.6)); }
    const H = m.h; let low = 9;
    for (let b = 0, k = 0, r = 0, o = 0; b < 13; b++, k += 4, r += 9, o += 3) {
      const w = q4[k], X = q4[k + 1], Y = q4[k + 2], Z = q4[k + 3], u = PARENT[b];
      rot[r] = 1 - 2 * (Y * Y + Z * Z); rot[r + 1] = 2 * (X * Y - Z * w); rot[r + 2] = 2 * (X * Z + Y * w); rot[r + 3] = 2 * (X * Y + Z * w); rot[r + 4] = 1 - 2 * (X * X + Z * Z); rot[r + 5] = 2 * (Y * Z - X * w); rot[r + 6] = 2 * (X * Z - Y * w); rot[r + 7] = 2 * (Y * Z + X * w); rot[r + 8] = 1 - 2 * (X * X + Y * Y);
      if (u < 0) { at3[0] = at3[1] = at3[2] = 0; } else { const d0 = H[o] - H[u * 3], d1 = H[o + 1] - H[u * 3 + 1], d2 = H[o + 2] - H[u * 3 + 2], q = u * 9; for (let c = 0; c < 3; c++) at3[o + c] = at3[u * 3 + c] + rot[q + c * 3] * d0 + rot[q + c * 3 + 1] * d1 + rot[q + c * 3 + 2] * d2; }
      if (b === 5 || b === 10) for (let e = b === 5 ? 0 : 6, n = 0; n < 2; n++, e += 3) low = Math.min(low, at3[o + 1] + rot[r + 3] * (m.f[e] - H[o]) + rot[r + 4] * (m.f[e + 1] - H[o + 1]) + rot[r + 5] * (m.f[e + 2] - H[o + 2]));
    }
    const n3 = i / 52 * 3, s = m.leg * go, sx = clip.r[n3] * s, sz = clip.r[n3 + 1] * s, lift = p.seat ? p.seat / (p.k * grow) + 0.045 : -low + (p.run ? clip.r[n3 + 2] * m.leg : 0);
    for (let b = 0, o = rows * BW * 4, r = 0, a = 0; b < 13; b++, r += 9, a += 3) for (let c = 0; c < 3; c++, o += 4) {
      bones[o] = rot[r + c * 3]; bones[o + 1] = rot[r + c * 3 + 1]; bones[o + 2] = rot[r + c * 3 + 2];
      bones[o + 3] = at3[a + c] + (c === 0 ? sx : c === 1 ? lift : sz) - (rot[r + c * 3] * H[a] + rot[r + c * 3 + 1] * H[a + 1] + rot[r + c * 3 + 2] * H[a + 2]);
    }
    const w = m.n * 12; m.data[w] = x; m.data[w + 1] = h; m.data[w + 2] = -y; m.data[w + 3] = yaw; m.data[w + 4] = p.k * grow; m.data[w + 5] = rows; m.data[w + 6] = p.tone; m.data[w + 7] = p.bare ? 1 : 0; m.ints.set(p.dye, w + 8); m.n++; rows++;
    if (busy === "carry") put("p_parcel", place(x, h, -y, Math.cos(yaw), Math.sin(yaw), 1, 0, m.leg * 0.98, 0.02, 0), W3);
  }

  /* 6. CAMERAS THAT LOOK AROUND, AND LABELS ------------------------------ */
  const cams = [];
  const beams = [0, 1, 2, 3].map(() => ({ cam: null, k: 0, x: 0, y: 0, r: 0.9 }));
  const lens = { cam: null, hold: 0, name: "" };
  const PLACE = { store: "Store room door", shopfront: "General store", school: "School gate", office: "Office", factory: "Warehouse yard", home: "Front gate", studio: "Our studio", cross1: "Main crossing", cross2: "Main crossing", park: "Park", north: "City gate", parking: "Car park", west: "Main road" };
  const mouse = { x: 0, y: 0, sx: 0, sy: 0, on: 0, last: -99 };
  const things = () => cars.filter((c) => c.pop > 0.9).concat(people.filter((p) => !p.hidden && !p.still), pet);
  const FOCUS = {
    hero: ["cross1", "cross2", "west", "park"], watch: ["cross1", "shopfront", "cross2", "west"], pilens: ["shopfront", "cross1", "store"], day: ["cross1", "cross2", "park", "west"],
    crossing: ["cross1", "cross2", "shopfront"], box: ["shopfront"], studio: ["studio", "parking"], park: ["park", "west"], gate: ["north", "cross1"], cat: ["store"]
  };
  function aimCameras(dt, scene) {
    const list = things(); let names = FOCUS[scene] || FOCUS.day, rule = null;
    if (scene === "rule") { rule = RULES[story.rule]; names = [rule.cam]; }
    let ptr = null;
    if (clock - mouse.last < 6 && !rule && scene !== "pilens" && scene !== "box") { ptr = toGround(mouse.x, mouse.y, 0.1); if (ptr && (Math.abs(ptr[0]) > 15.5 || Math.abs(ptr[1]) > 11.5)) ptr = null; }
    if (ptr) names = cams.map((c) => [Math.hypot(c.x - ptr[0], c.y - ptr[1]), c.name]).sort((a, b) => a[0] - b[0]).slice(0, 3).map((q) => q[1]);
    cams.forEach((c) => {
      const active = names.includes(c.name); let tx, ty, r = 0.85;
      if (scene === "cat" && active) { c.look = pet; c.hold = 9; }
      if (active && rule) { const q = rule.smoke || (visitor.hidden ? rule.p[0] : [visitor.x, visitor.y]); tx = q[0]; ty = q[1]; if (!rule.smoke && story.t > rule.at + 1.4 && rule.cam === "store") { tx = rule.alert[0]; ty = rule.alert[1]; } r = 0.8; }
      else if (active && ptr) { tx = ptr[0]; ty = ptr[1]; r = 1.0; }
      else {
        c.hold -= dt; const o = c.look; let best = null, bd = 6.5;
        if (!o || c.hold < 0 || Math.hypot(o.x - c.x, o.y - c.y) > 7.5 || o.pop < 0.9 || o.hidden) {
          list.forEach((q) => { const dx = q.x - c.x, dy = q.y - c.y, d = Math.hypot(dx, dy); let a = Math.atan2(dx, -dy) - c.base; a = Math.atan2(Math.sin(a), Math.cos(a)); if (Math.abs(a) < 1.75 && d > 0.9 && d + (q === o ? 2 : 0) + (cams.some((k) => k !== c && k.look === q) ? 3 : 0) < bd) { bd = d; best = q; } });
          c.look = best; c.hold = 4 + 3 * rnd();
        }
        if (c.look) { tx = c.look.x; ty = c.look.y; r = c.look.name ? 1.0 : 0.72; } else { const a = c.base + Math.sin(clock * 0.35 + c.x) * 0.7; tx = c.x + Math.sin(a) * 3; ty = c.y - Math.cos(a) * 3; }
      }
      const d = Math.hypot(tx - c.x, ty - c.y); if (d < 0.7) { tx = c.x + (tx - c.x) / (d + 1e-6) * 0.7; ty = c.y + (ty - c.y) / (d + 1e-6) * 0.7; }
      const f = 1 - Math.exp(-dt * (ptr && active ? 6 : 3.4)); c.tx += (tx - c.tx) * f; c.ty += (ty - c.ty) * f; c.r += (r - c.r) * f; c.on += ((active ? 1 : 0) - c.on) * (1 - Math.exp(-dt * 5));
      const yaw = Math.atan2(c.tx - c.x, -(c.ty - c.y)), pitch = Math.atan2(c.h - 0.12, Math.hypot(c.tx - c.x, c.ty - c.y)), cy = Math.cos(yaw), sy = Math.sin(yaw);
      put("a_camhead", place(c.x, c.h, -c.y, cy, sy, 1, 0, 0, 0, pitch), W3);
    });
    const show = cams.filter((c) => c.on > 0.02).sort((a, b) => b.on - a.on).slice(0, 4);
    beams.forEach((b, i) => { b.cam = show[i] || null; });
    /* the small picture "through the camera": stay with one camera for a while */
    lens.hold -= dt; const now = names.map((n) => cams.find((c) => c.name === n)).filter((c) => c.look || rule || ptr);
    if (now.length && (!now.includes(lens.cam) || (lens.hold < 0 && !lens.cam.look))) { lens.cam = now[0]; lens.hold = 6; }
  }
  const tags = (box, n) => Array.from({ length: box ? n : 0 }, () => { const e = document.createElement("div"), t = document.createElement("span"); e.className = "det"; e.append(t); box.append(e); return { e, t, on: 0, txt: "", cls: "" }; });
  const labels = tags(labelBox, 5), lensLabels = tags(camBox && camBox.querySelector(".town-cam-view"), 3);
  const P0 = [0, 0, 0], P1 = [0, 0, 0];
  /* thin corner brackets round whatever a working camera can see */
  function findSeen(beam) {
    const hits = [], add = (o, hh, ww) => { const b = beam.find((c) => Math.hypot(o.x - c.tx, o.y - c.ty) < c.r + 0.05); if (b) hits.push({ o, hh, ww, bad: o === visitor ? 1 : 0, far: Math.hypot(o.x - b.tx, o.y - b.ty) }); };
    if (story.on && RULES[story.rule].smoke) { if (story.t > 1.2) hits.push({ o: { x: 13.7, y: 1.5, h: 0.5, label: "Smoke" }, hh: 1.25, ww: 0.75, bad: 1, far: 0 }); return hits; }
    people.forEach((p) => { if (!p.hidden && !p.still) add(p, p.tall, 0.34); }); cars.forEach((c) => { if (c.pop > 0.95) add(c, c.rider ? 0.8 : 0.72, c.len * 0.62); }); add(pet, 0.26, 0.26);
    return hits.sort((a, b) => b.bad - a.bad || a.far - b.far);
  }
  function drawLabels(set, hits, w, h, min, left = 0.02) {
    set.forEach((l, i) => {
      const q = hits[i]; let ok = !!q;
      if (ok) { toScreen(q.o.x, q.o.y, q.o.h, P0); toScreen(q.o.x, q.o.y, q.o.h + q.hh, P1); ok = P0[2] > 0.3 && P0[0] > left && P0[0] < 0.98 && P1[1] > 0.10 && P0[1] < 1.05; }
      if (!ok) { if (l.on) { l.on = 0; l.e.className = "det"; } return; }
      const hot = q.bad && story.alert > 0.5, hp = Math.max(min, (P0[1] - P1[1]) * h * 1.12), wp = Math.max(min * 0.8, hp * (q.ww / q.hh) * 1.25), cls = "det on" + (hot ? " alert" : "");
      l.e.style.width = wp.toFixed(1) + "px"; l.e.style.height = hp.toFixed(1) + "px"; l.e.style.transform = `translate(${(P0[0] * w - wp / 2).toFixed(1)}px,${(P1[1] * h - hp * 0.06).toFixed(1)}px)`;
      if (l.txt !== q.o.label) l.t.textContent = l.txt = q.o.label;
      if (l.cls !== cls || !l.on) l.e.className = l.cls = cls;
      l.on = 1;
    });
  }

  /* 7. DRAWING ONE FRAME ------------------------------------------------ */
  let G = null; /* everything on the graphics card */
  const decals = { n: 0, data: new Float32Array(12 * 160) };
  const decal = (x, h, y, rot, w, l, kind, c, a) => { if (decals.n < 160) decals.data.set([x, h, -y, rot, w, l, kind, 0, c[0], c[1], c[2], a], decals.n++ * 12); };
  const TEAL = [0.10, 0.80, 0.62], AMBER = [1.0, 0.55, 0.12], WARM = [1.0, 0.72, 0.40], BOX = [0.12, 1.94, 1.02];

  /* move everything by dt seconds and write down where each part goes */
  function simulate(dt) {
    clock += dt;
    const { day, scene } = state, night = 1 - day, rule = RULES[story.rule];
    Object.values(batch).forEach((b) => (b.n = 0)); Object.values(men).forEach((m) => (m.n = 0)); decals.n = rows = 0;
    drive(dt); people.forEach((p) => walk(p, dt)); walk(pet, dt); playStory(dt); aimCameras(dt, scene);
    const sh = mix(0.55, 0.42, day), lean = day * 0.10;
    people.forEach((p) => { if (p.hidden) return; const x = p.x + (p.off || 0) * Math.cos(p.yaw), y = p.y - (p.off || 0) * Math.sin(p.yaw); drawPerson(p, x, y, p.h, p.yaw); decal(x, p.h + 0.012, y, p.yaw, 0.17, 0.15, 0, W3, sh); });
    put("a_cat", place(pet.x, pet.h, -pet.y, Math.cos(pet.yaw), Math.sin(pet.yaw), 1, 0, 0, 0, 0), W3); decal(pet.x, pet.h + 0.012, pet.y, 0, 0.12, 0.12, 0, W3, sh);
    cars.forEach((c) => {
      const s = c.pop; if (s <= 0.001) return;
      const cy = Math.cos(c.yaw), sy = Math.sin(c.yaw), bob = Math.sin(clock * 21 + c.v * 9) * 0.0035 * Math.min(1, c.u);
      put("a_" + c.m, place(c.x, bob, -c.y, cy, sy, s, 0, 0, 0, 0), c.tint);
      if (c.rider) { c.rider.seat = 0.36 * s; drawPerson(c.rider, c.x - sy * 0.10 * s, c.y + cy * 0.10 * s, bob, c.yaw, s); }
      decal(c.x + lean, 0.016, c.y + lean, c.yaw, c.w * 0.72 * s, c.len * 0.60 * s, 0, W3, sh * 1.35);
      if (night > 0.05) { const f = c.len / 2 + 0.95; decal(c.x + sy * f, 0.02, c.y - cy * f, c.yaw, c.w * 0.85, 1.0, 2, WARM, 0.55 * night * s); }
    });
    /* football between the two children in the school yard */
    const t = clock * 0.55, b = t % 1, e = Math.floor(t) % 2 ? 1 - b : b, [k1, k2] = people.filter((p) => p.ball);
    put("a_ball", place(mix(k1.x, k2.x, e), 0.17 + 0.5 * Math.sin(Math.PI * b), -mix(k1.y, k2.y, e), 1, 0, 1, 0, 0, 0, 0), W3);
    /* the PiLENS box on the shop counter */
    put("a_pilens", place(0.12, 0.69, -1.94, Math.cos(-0.18), Math.sin(-0.18), 0.80, 0, 0, 0, 0), W3);
    if (state.near > 0.02) {
      decal(BOX[0], BOX[2] - 0.1, BOX[1], 0, 0.62, 0.62, 4, TEAL, 0.55 * state.near * (0.8 + 0.2 * Math.sin(clock * 2.4)));
      /* small lights run from three cameras to the box: all the work is done there */
      ["store", "shopfront", "cross1"].forEach((n, i) => { const c = cams.find((q) => q.name === n); for (let j = 0; j < 9; j++) { const f = (clock * 0.22 + j / 9 + i * 0.13) % 1, g = f * f * (3 - 2 * f); decal(mix(c.x, BOX[0], g), mix(c.h, BOX[2] - 0.08, g) + Math.sin(Math.PI * g) * 0.75, mix(c.y, BOX[1], g), 0, 0.10, 0.10, 4, TEAL, 1.7 * state.near * Math.sin(Math.PI * f)); } });
    }
    if (story.on && rule.smoke) for (let i = 0; i < 12; i++) {
      if (story.t < i * 0.22) continue;
      const f = (story.t * 0.34 + i / 12) % 1, k = (0.25 + 1.15 * f) * ease(0, 0.12, f) * (1 - ease(0.72, 1, f));
      put("a_puff", place(rule.smoke[0] + Math.sin(i * 2.4) * 0.14 + f * 0.35, 0.55 + f * 1.75, -(rule.smoke[1] + Math.cos(i * 1.9) * 0.12), Math.cos(i), Math.sin(i), k, 0, 0, 0, 0), W3);
    }
    /* light beams of the working cameras, and the street lamps */
    G.ca.fill(0); G.sa.fill(0);
    beams.forEach((q, i) => {
      const c = q.cam; if (!c) return;
      const hot = scene === "rule" ? story.alert : 0, g = c.on * mix(1, 0.55, day);
      G.sa.set([c.x, c.h, -c.y, g * 0.9], i * 4); G.st.set([c.tx, 0.12, -c.ty, c.r], i * 4);
      G.ca.set([c.x, c.h, -c.y, g * mix(0.34, 0.16, day)], i * 4); G.ct.set([c.tx, 0.12, -c.ty, c.r], i * 4); G.cc.set([mix(0.12, 0.9, hot * 0.6), mix(0.85, 0.62, hot * 0.6), mix(0.66, 0.25, hot * 0.6)], i * 3);
      decal(c.tx, 0.185, c.ty, 0, c.r * 1.04, c.r * 1.04, 1, hot > 0.5 ? AMBER : TEAL, g * mix(1, 0.9, day));
    });
    G.lamps.forEach((l, i) => { const o = (i + 4) * 4; G.ca.set([l[0], l[1] - 0.03, l[2], 0.085 * night], o); G.ct.set([l[0], 0.12, l[2], 1.15], o); G.cc.set(WARM, (i + 4) * 3); if (night > 0.05) decal(l[0], l[1], -l[2], 0, 0.52, 0.52, 4, WARM, 0.75 * night); });
    if (story.on && rule.line) decal(rule.line[0], 0.20, rule.line[1], 0, rule.line[2], 0.13, 3, story.alert > 0.5 ? AMBER : TEAL, 1.25);
    Object.values(batch).forEach((q) => { if (q.n) { gl.bindBuffer(gl.ARRAY_BUFFER, q.buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, q.data, 0, q.n * 16); } });
    Object.values(men).forEach((m) => { if (m.n) { gl.bindBuffer(gl.ARRAY_BUFFER, m.buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, m.data, 0, m.n * 12); } });
    bind(3, G.bones); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, BW, rows, gl.RGBA, gl.FLOAT, bones);
    gl.bindBuffer(gl.ARRAY_BUFFER, G.dbuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, decals.data, 0, decals.n * 12);
  }

  let throughLens = 0;
  function use(q) {
    gl.useProgram(q.p); const u = q.u;
    if (u.uVP) gl.uniformMatrix4fv(u.uVP, false, VP); if (u.uDay) gl.uniform1f(u.uDay, state.day); if (u.uTime) gl.uniform1f(u.uTime, clock % 600); if (u.uEye) gl.uniform3fv(u.uEye, eye); if (u.uLens) gl.uniform1f(u.uLens, throughLens);
    if (u.uSA) { gl.uniform4fv(u.uSA, G.sa); gl.uniform4fv(u.uST, G.st); }
    if (u.uPD) { gl.uniform1i(u.uPD, 4); gl.uniform1i(u.uPN, 5); }
    return u;
  }
  const bind = (unit, tex) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, tex); };
  const drawActors = () => Object.values(batch).forEach((q) => { if (q.n) { gl.bindVertexArray(q.vao); gl.drawElementsInstanced(gl.TRIANGLES, q.i, q.type, 0, q.n); } });
  const drawPeople = (q) => { const u = use(q); gl.uniform1i(u.uBones, 3); if (u.uSkin) gl.uniform1i(u.uSkin, 2); Object.values(men).forEach((m) => { if (m.n) { gl.bindVertexArray(m.vao); gl.drawElementsInstanced(gl.TRIANGLES, m.i, gl.UNSIGNED_SHORT, 0, m.n); } }); };
  const drawPart = (p) => { gl.bindVertexArray(p.vao); gl.drawElements(gl.TRIANGLES, p.i, p.type, 0); };
  /* draw the whole town into one rectangle of the canvas (x, y from the lower left corner, in canvas pixels) */
  function paint(x, y, w, h, sky) {
    gl.viewport(x, y, w, h); gl.scissor(x, y, w, h); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT);
    gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); gl.depthFunc(gl.LEQUAL);
    /* solid things; the shop's roof lifts off to show the inside */
    const lid = [0, state.lid * 3.4, -state.lid * 1.2, state.lid * 0.18], lidOn = state.lid < 0.98, T = G.tex;
    let u = use(G.townT); gl.uniform1i(u.uLD, 0); gl.uniform1i(u.uLN, 1); gl.uniform4f(u.uLid, 0, 0, 0, 0);
    bind(0, T.dA); bind(1, T.nA); drawPart(G.part.ground); drawPart(G.part.marks);
    bind(0, T.dB); bind(1, T.nB); drawPart(G.part.townT); gl.uniform4fv(u.uLid, lid); if (lidOn) drawPart(G.part.roofT);
    u = use(G.townV); gl.uniform4f(u.uLid, 0, 0, 0, 0); drawPart(G.part.townV); gl.uniform4fv(u.uLid, lid); if (lidOn) drawPart(G.part.roofV);
    use(G.actor); drawActors(); gl.disable(gl.CULL_FACE); drawPeople(G.human);
    u = use(G.leaf); gl.uniform1i(u.uLeaf, 6); gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE); gl.bindVertexArray(G.leafVao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, G.leafN); gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    /* the sky behind, then everything you can see through */
    u = use(G.sky); gl.uniform4f(u.uSky, sky[0], sky[1], w / h, 0); const S = (a, k) => [a[0] * k, a[1] * k, a[2] * k]; gl.uniform3fv(u.uR, S(rig.r, rig.tx)); gl.uniform3fv(u.uU, S(rig.u, rig.ty)); gl.uniform3fv(u.uF, rig.f.map((f, i) => f - rig.r[i] * rig.sx * rig.tx - rig.u[i] * rig.sy * rig.ty)); gl.bindVertexArray(G.none); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
    if (state.day > 0.05) { /* sun shadows of everything that moves; the stencil keeps overlapping ones from getting darker */
      gl.enable(gl.STENCIL_TEST); gl.stencilFunc(gl.EQUAL, 0, 255); gl.stencilOp(gl.KEEP, gl.KEEP, gl.INCR); drawPeople(G.humanCast); use(G.actorCast); drawActors(); gl.disable(gl.STENCIL_TEST);
    }
    use(G.floor); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    use(G.decal); gl.bindVertexArray(G.dvao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, decals.n);
    use(G.pane); drawPart(G.part.glass);
    u = use(G.beam); gl.uniform4fv(u.uCA, G.ca); gl.uniform4fv(u.uCT, G.ct); gl.uniform3fv(u.uCC, G.cc); gl.bindVertexArray(G.none); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 62, 18);
    gl.bindVertexArray(null);
  }
  function drawFrame() {
    const { w, h, scene, v } = state, working = beams.map((b) => b.cam).filter((c) => c && c.on > 0.6), words = scene !== "pilens" && scene !== "box";
    orbit({ ...v, az: v.az - mouse.sx * 5 + Math.sin(clock * 0.13) * 1.1, el: v.el + mouse.sy * 2.4 }, w / h);
    throughLens = 0; paint(0, 0, canvas.width, canvas.height, [v.sx, v.sy + 0.02]);
    drawLabels(labels, words ? findSeen(working) : [], w, h, 11, split.matches ? 0.02 : 0.24 + v.sx);
    /* the small picture: the same town, seen through one of its cameras */
    const r = state.cam, c = lens.cam;
    if (r && c && (scene === "watch" || scene === "rule")) {
      const tx = c.tx - c.x, ty = c.ty - c.y, dh = 0.38 - c.h, l = Math.hypot(tx, ty, dh), i = beams.findIndex((b) => b.cam === c); let f = [tx / l, dh / l, -ty / l];
      let q = [c.x + f[0] * 0.3, c.h + f[1] * 0.3, -c.y + f[2] * 0.3];
      if (c.name === "store") { /* this one hangs over a small roof: look past its edge */ const o = [1.05, c.h, -c.y + 1.15], a = [0.75 - o[0], 0.45 - o[1], -4.0 - o[2]], n = Math.hypot(...a); q = o; f = a.map((e) => e / n); }
      look(q, f, c.name === "store" ? 58 : 44, r.w / r.h, 0, 0, 0.12);
      if (i >= 0) G.ca[i * 4 + 3] = 0;
      throughLens = 1; const k = state.dpr; paint(Math.round(r.x * k), Math.round((h - r.y - r.h) * k), Math.round(r.w * k), Math.round(r.h * k), [0, 0.4]);
      drawLabels(lensLabels, findSeen([c]), r.w, r.h, 16);
      if (lens.name !== PLACE[c.name]) camBox.querySelector(".town-cam-name").textContent = lens.name = PLACE[c.name];
    }
  }

  /* 8. WHERE ARE WE ON THE PAGE? ----------------------------------------- */
  const GLIDE = 5; /* seconds of the first flight from above the town down to the street */
  let spot = 0, inView = true, glide = names[0] === "hero" && !forced ? 0 : GLIDE;
  const KEYS = ["x", "y", "h", "az", "el", "d", "fov", "sx", "sy"];
  function readPage(dt) {
    /* 0 = first chapter in the middle of its space, 1 = the second ... */
    const line = split.matches ? innerHeight * 0.74 : innerHeight / 2, q = chapters.map((c) => { const r = c.getBoundingClientRect(); return r.top + r.height / 2 - line; }); let p = 0;
    for (let i = 0; i < q.length; i++) if (q[i] <= 0) p = i + (i + 1 < q.length ? clamp(-q[i] / (q[i + 1] - q[i])) : 0);
    state.p = state.v ? state.p + (p - state.p) * (1 - Math.exp(-dt * 9)) : p;
    const i = Math.floor(state.p), j = Math.min(i + 1, names.length - 1), part = state.p - i, f = ease(0.24, 0.76, part), goal = {};
    const key = (n) => (n === "rule" ? "rule" + story.rule : n === "day" && spot ? "place" + (spot - 1) : n), a = view(key(names[i])), b = view(key(names[j]));
    for (const k of KEYS) goal[k] = k === "d" ? Math.exp(mix(Math.log(a[k]), Math.log(b[k]), f)) : mix(a[k], b[k], f);
    if (glide < GLIDE) {
      if (!state.v && p > 0.3) glide = GLIDE;
      glide += dt; const w = 1 - ease(0, GLIDE, glide), o = view("far"); for (const k of KEYS) goal[k] = k === "d" ? Math.exp(mix(Math.log(goal[k]), Math.log(o[k]), w)) : mix(goal[k], o[k], w);
    }
    mouse.sx += (mouse.x - 0.5 - mouse.sx) * Math.min(1, dt * 3); mouse.sy += (mouse.y - 0.5 - mouse.sy) * Math.min(1, dt * 3);
    if (!state.v) state.v = { ...goal }; const g = 1 - Math.exp(-dt * 3.6); for (const k in goal) state.v[k] += (goal[k] - state.v[k]) * g;
    const near = (n) => { const k = names.indexOf(n); return k < 0 ? 0 : 1 - ease(0.12, 0.55, Math.abs(state.p - k)); };
    const want = mix(suns[i], suns[j], ease(0.26, 0.86, part)); state.day = !G.tex.day ? 0 : !G.tex.night ? 1 : want;
    state.near = Math.max(near("pilens"), near("box")); state.lid = state.near > 0 ? ease(0.05, 0.9, state.near) : 0;
    const on = near("rule") > 0.45 ? 1 : 0; if (on && !story.on) root.dispatchEvent(new CustomEvent("town:rule")); story.on = on;
    const now = names[Math.round(state.p)]; if (now !== state.scene || root.dataset.now !== now) { state.scene = now; root.dataset.now = now; }
    const sun = Math.round(state.day * 50) / 50; if (sun !== state.sun) { state.sun = sun; root.style.setProperty("--day", sun); }
    const tone = state.day > 0.52 ? "light" : "dark"; if (root.dataset.tone !== tone) { root.dataset.tone = tone; root.dispatchEvent(new CustomEvent("town:tone")); }
  }

  /* 9. LOADING THE FILES -------------------------------------------------- */
  const picture = async (name, sizes = true) => createImageBitmap(await (await fetch(FILES + name + (!sizes ? "" : small ? "-1k" : "-2k") + ".webp")).blob(), { colorSpaceConversion: "none", premultiplyAlpha: "none" });
  function texture(img, clear) {
    const t = gl.createTexture(); bind(7, t);
    if (img.data) { gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB8, img.w, img.h, 0, gl.RGB, gl.UNSIGNED_BYTE, img.data); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); }
    else gl.texImage2D(gl.TEXTURE_2D, 0, clear ? gl.RGBA8 : gl.RGB8, clear ? gl.RGBA : gl.RGB, gl.UNSIGNED_BYTE, img);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const an = gl.getExtension("EXT_texture_filter_anisotropic"); if (an && !img.data) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, small ? 2 : 6);
    return t;
  }
  /* town.bin keeps each value as the difference from the one before it, low bytes and high bytes apart (tools/town/squeeze.py) */
  function reader(bin) {
    const dv = new DataView(bin), n = dv.getUint32(4, true), H = JSON.parse(new TextDecoder().decode(new Uint8Array(bin, 8, n))), B = new Uint8Array(bin, 8 + n);
    const values = (o, count, comps, Out, stride, wide, scale) => {
      const out = new Out(count * stride);
      for (let c = 0; c < comps; c++, o += wide ? count * 2 : count) for (let i = 0, v = 0; i < count; i++) {
        if (wide) { const z = B[o + i] | (B[o + count + i] << 8); v = (v + ((z >>> 1) ^ -(z & 1))) & 65535; } else v = (v + B[o + i]) & 255;
        out[i * stride + c] = scale ? ((v << 16) >> 16) / scale : v;
      }
      return out;
    };
    const corners = (o, count) => { const out = new Uint16Array(count); for (let i = 0, top = 0; i < count; i++) { const d = B[o + i] | (B[o + count + i] << 8); out[i] = top - d; if (!d) top++; } return out; };
    return { H, values, corners };
  }
  /* TREES. The model holds only the rough shape of each crown. Here it becomes the dark inside of the tree,
     and small cards with leaves are scattered over its surface, lit by the light stored in the crown. */
  const CROWN = [0x3f9079, 0x5bae91, 0x2e7565, 0x86b88a];
  function leaves({ idx, pos, nor, col, ld, ln }) {
    const P = [], N = [], C = [], A = [], B = [], isTree = (i) => CROWN.includes((col[i * 4] << 16) | (col[i * 4 + 1] << 8) | col[i * 4 + 2]); seed = 77;
    const cover = small ? 2.3 : 3.4, e1 = [0, 0, 0], e2 = [0, 0, 0];
    for (let i = 0; i < idx.length; i += 3) {
      const a = idx[i], b = idx[i + 1], c = idx[i + 2]; if (!isTree(a)) continue;
      for (let j = 0; j < 3; j++) { e1[j] = pos[b * 3 + j] - pos[a * 3 + j]; e2[j] = pos[c * 3 + j] - pos[a * 3 + j]; }
      const area = Math.hypot(e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]) / 2, size = clamp(Math.sqrt(area) * 1.12, 0.055, 0.12) * (small ? 1.18 : 1);
      for (let n = cover * area / (size * size * 2.1) + rnd(); n >= 1; n--) {
        let u = rnd(), v = rnd(); if (u + v > 1) { u = 1 - u; v = 1 - v; } const w = 1 - u - v, out = (rnd() * 0.75 - 0.22) * size, s = size * (0.72 + 0.55 * rnd()), old = rnd(), q = (arr, st, j) => arr[a * st + j] * w + arr[b * st + j] * u + arr[c * st + j] * v;
        const nn = [0, 1, 2].map((j) => q(nor, 4, j)), l = Math.hypot(...nn) || 1;
        for (let j = 0; j < 3; j++) { P.push(q(pos, 3, j) + nn[j] / l * out); N.push(Math.round(nn[j] / l * 127)); A.push(q(ld, 4, j)); B.push(q(ln, 4, j)); }
        P.push(s); N.push(Math.round((rnd() * 2 - 1) * 127)); A.push(0); B.push(0);
        C.push(clamp(col[a * 4] * (0.86 + 0.42 * old), 0, 255), clamp(col[a * 4 + 1] * (0.90 + 0.20 * old), 0, 255), clamp(col[a * 4 + 2] * (0.96 - 0.34 * old), 0, 255), rnd() * 255);
      }
    }
    for (let i = 0; i < col.length / 4; i++) if (isTree(i)) { for (let j = 0; j < 3; j++) { pos[i * 3 + j] -= nor[i * 4 + j] / 127 * 0.045; col[i * 4 + j] *= 0.62; } }
    G.leafN = P.length / 4; G.leafVao = gl.createVertexArray(); gl.bindVertexArray(G.leafVao);
    [[0, new Float32Array(P), gl.FLOAT, false], [1, new Int8Array(N), gl.BYTE, true], [2, new Uint8Array(C), gl.UNSIGNED_BYTE, true], [4, new Uint8Array(A), gl.UNSIGNED_BYTE, true], [5, new Uint8Array(B), gl.UNSIGNED_BYTE, true]].forEach(([loc, data, type, norm]) => { gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 4, type, norm, 0, 0); gl.vertexAttribDivisor(loc, 1); });
    /* one twig with leaves, drawn once: red = where there is a leaf, green = how light it is */
    const cv = document.createElement("canvas"), x = cv.getContext("2d"), S = 128; cv.width = cv.height = S; x.fillStyle = "rgb(0,120,0)"; x.fillRect(0, 0, S, S);
    for (let i = 0; i < 13; i++) {
      const a = i * 2.39996 + rnd() * 0.5, r = 6 + 36 * Math.sqrt(i / 13), L = 21 + rnd() * 9, W = 7.5 + rnd() * 3, g = Math.round(95 + 140 * (i / 13) * (0.7 + 0.3 * rnd()));
      x.save(); x.translate(S / 2 + Math.cos(a) * r * 0.62, S / 2 + Math.sin(a) * r * 0.62); x.rotate(a + (rnd() - 0.5) * 0.9);
      x.fillStyle = `rgb(255,${g},0)`; x.beginPath(); x.moveTo(-L * 0.35, 0); x.quadraticCurveTo(L * 0.25, -W * 1.5, L, 0); x.quadraticCurveTo(L * 0.25, W * 1.5, -L * 0.35, 0); x.fill();
      x.fillStyle = `rgb(255,${Math.round(g * 0.78)},0)`; x.beginPath(); x.moveTo(-L * 0.35, 0); x.quadraticCurveTo(L * 0.25, W * 1.5, L, 0); x.closePath(); x.fill(); x.restore();
    }
    G.leafPic = texture(cv, true); bind(6, G.leafPic); gl.bindVertexArray(null);
  }
  async function load() {
    const sunny = suns[0] === 1, pair = (sun) => Promise.all([picture((sun ? "day" : "night") + "-ground"), picture((sun ? "day" : "night") + "-town")]);
    const open = async (n) => new Response((await fetch(FILES + n)).body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
    const [bin, folk, looks, first] = await Promise.all([open("town.bin"), open("people.bin"), picture("people", false), pair(sunny)]);
    const { H, values, corners } = reader(bin);
    G = { part: {}, tex: {}, sa: new Float32Array(16), st: new Float32Array(16), ca: new Float32Array(72), ct: new Float32Array(72), cc: new Float32Array(54), lamps: H.lamps, none: gl.createVertexArray() };
    G.townT = program("town", "#define TEX\n"); G.townV = program("town"); ["actor", "human", "leaf", "sky", "floor", "beam", "decal", "pane"].forEach((n) => (G[n] = program(n))); G.actorCast = program("actor", "#define CAST\n"); G.humanCast = program("human", "#define CAST\n");
    const attr = (loc, data, n, type, norm) => { gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, n, type, norm, 0, 0); };
    for (const k in H.parts) {
      const d = H.parts[k], vao = gl.createVertexArray(), idx = corners(d.idx, d.i), pos = values(d.pos, d.v, 3, Float32Array, 3, true, H.q), nor = values(d.nor, d.v, 3, Int8Array, 4), col = values(d.col, d.v, 4, Uint8Array, 4);
      const ld = d.ld === undefined ? null : values(d.ld, d.v, 3, Uint8Array, 4), ln = ld && values(d.ln, d.v, 3, Uint8Array, 4);
      if (k === "townV") leaves({ idx, pos, nor, col, ld, ln });
      gl.bindVertexArray(vao); attr(0, pos, 3, gl.FLOAT, false); attr(1, nor, 4, gl.BYTE, true); attr(2, col, 4, gl.UNSIGNED_BYTE, true);
      if (d.uv !== undefined) attr(3, values(d.uv, d.v, 2, Uint16Array, 2, true), 2, gl.UNSIGNED_SHORT, true);
      if (ld) { attr(4, ld, 4, gl.UNSIGNED_BYTE, true); attr(5, ln, 4, gl.UNSIGNED_BYTE, true); }
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
      const part = { vao, i: d.i, type: gl.UNSIGNED_SHORT };
      if (/^[ap]_/.test(k)) { /* things that move are drawn many times from one copy */
        const max = /arm|leg/.test(k) ? 72 : /^p_/.test(k) ? 36 : 16, buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, max * 64, gl.DYNAMIC_DRAW);
        for (let i = 0; i < 4; i++) { gl.enableVertexAttribArray(6 + i); gl.vertexAttribPointer(6 + i, 4, gl.FLOAT, false, 64, i * 16); gl.vertexAttribDivisor(6 + i, 1); }
        batch[k] = { ...part, buf, max, n: 0, data: new Float32Array(max * 16) };
      } else G.part[k] = part;
    }
    /* the people */
    const F = reader(folk); G.skin = texture(looks, true); bind(2, G.skin);
    for (const k in F.H.clips) { const c = F.H.clips[k]; CLIPS[k] = { n: c.n, len: c.len / 0.86, r: c.r.map((v) => v / 0.86), q: F.values(c.q, c.n, 52, Float32Array, 52, true, 32767) }; }
    for (const k in F.H.men) {
      const d = F.H.men[k], vao = gl.createVertexArray(), max = 10, data = new Float32Array(max * 12), buf = gl.createBuffer(); gl.bindVertexArray(vao);
      attr(0, F.values(d.pos, d.v, 3, Float32Array, 3, true, F.H.q), 3, gl.FLOAT, false); attr(1, F.values(d.nor, d.v, 4, Int8Array, 4), 4, gl.BYTE, true); attr(2, F.values(d.ao, d.v, 1, Uint8Array, 1), 1, gl.UNSIGNED_BYTE, true); attr(3, F.values(d.uv, d.v, 2, Uint16Array, 2, true), 2, gl.UNSIGNED_SHORT, true); attr(5, F.values(d.wei, d.v, 4, Uint8Array, 4), 4, gl.UNSIGNED_BYTE, true);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, F.values(d.bone, d.v, 4, Uint8Array, 4), gl.STATIC_DRAW); gl.enableVertexAttribArray(4); gl.vertexAttribIPointer(4, 4, gl.UNSIGNED_BYTE, 0, 0);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, F.corners(d.idx, d.i), gl.STATIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW);
      [6, 7, 8].forEach((loc, i) => { gl.enableVertexAttribArray(loc); if (i < 2) gl.vertexAttribPointer(loc, 4, gl.FLOAT, false, 48, i * 16); else gl.vertexAttribIPointer(loc, 4, gl.UNSIGNED_INT, 48, 32); gl.vertexAttribDivisor(loc, 1); });
      men[k] = { vao, i: d.i, h: d.h, f: d.f, tall: d.tall, leg: d.h[1], buf, max, n: 0, data, ints: new Uint32Array(data.buffer) };
    }
    G.bones = gl.createTexture(); bind(3, G.bones); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, BW, ROWS, 0, gl.RGBA, gl.FLOAT, null); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    G.dvao = gl.createVertexArray(); gl.bindVertexArray(G.dvao); G.dbuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, G.dbuf); gl.bufferData(gl.ARRAY_BUFFER, decals.data.byteLength, gl.DYNAMIC_DRAW);
    for (let i = 0; i < 3; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 48, i * 16); gl.vertexAttribDivisor(i, 1); }
    gl.bindVertexArray(null); gl.enable(gl.SCISSOR_TEST);
    const pr = H.probe, soft = (o) => texture({ w: pr.w, h: pr.h, data: values(o, pr.w * pr.h, 3, Uint8Array, 3) }), pd = soft(pr.d), pn = soft(pr.n); bind(4, pd); bind(5, pn);
    const keep = (sun, two) => { const a = texture(two[0]), b = texture(two[1]), T = G.tex; if (sun) { T.dA = a; T.dB = b; T.day = 1; } else { T.nA = a; T.nB = b; T.night = 1; } if (!T.dA) { T.dA = a; T.dB = b; } if (!T.nA) { T.nA = a; T.nB = b; } };
    keep(sunny, first);
    H.cams.forEach(([name, [x, h, z], r]) => cams.push({ name, x, y: -z, h, base: r * D, tx: x + Math.sin(r * D) * 2.5, ty: -z - Math.cos(r * D) * 2.5, r: 0.8, on: 0, look: null, hold: 0 }));
    if (suns.some((x) => (x === 1) !== sunny)) pair(!sunny).then((two) => keep(!sunny, two)).catch(() => {});
  }

  /* 10. START, RESIZE, PAUSE ---------------------------------------------- */
  let running = false, dead = false, last = 0, slow = 0, frames = 0, every = 1;
  function size() {
    const r = stage.getBoundingClientRect(), c = camBox && camBox.querySelector(".town-cam-view").getBoundingClientRect();
    state.w = Math.max(1, r.width); state.h = Math.max(1, r.height); state.cam = c && c.width > 40 ? { x: c.left - r.left, y: c.top - r.top, w: c.width, h: c.height } : null;
    const W = Math.round(state.w * state.dpr), H = Math.round(state.h * state.dpr); if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
  }
  function kick() { if (running || dead || !G) return; running = true; last = 0; requestAnimationFrame(loop); }
  function loop(now) {
    if (!inView || document.hidden || dead) { running = false; return; }
    requestAnimationFrame(loop);
    const ms = last ? now - last : 16; if (ms < 12 * every) return; /* never more than about 80 pictures a second */
    last = now; const dt = Math.min(0.05 * every, ms / 1000);
    readPage(dt); simulate(state.paused ? 0 : dt); drawFrame();
    if (++frames === 2) root.classList.add("is-live");
    /* a slow computer gets a slightly smaller picture first, then fewer pictures, never a jumpy page */
    if (ms < 250) slow = slow * 0.95 + ms * 0.05;
    if (frames % 45 === 0 && !forced && slow > 26 * every) { if (state.dpr > 0.75) { state.dpr = Math.max(0.75, state.dpr * 0.8); size(); } else if (every < 3) every++; slow = 16 * every; }
  }
  async function start() {
    gl = canvas.getContext("webgl2", { antialias: true, alpha: false, stencil: true, powerPreference: "high-performance", failIfMajorPerformanceCaveat: !forced });
    if (!gl) { offer(); return; }
    if (startBtn) startBtn.hidden = true;
    state.dpr = Math.min(window.devicePixelRatio || 1, small ? 1.6 : 1.75);
    await load();
    clock = 3; initWalkers(); clock = 3; size();
    new ResizeObserver(size).observe(stage);
    new IntersectionObserver((e) => { inView = e[0].isIntersecting; if (inView) kick(); }, { rootMargin: "60px" }).observe(stage);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) kick(); });
    const move = (e) => { const r = stage.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height; if (y > 1.02) return; mouse.x = clamp(x); mouse.y = clamp(y); mouse.last = clock; };
    mouse.x = mouse.y = 0.5; root.addEventListener("pointermove", move, { passive: true }); root.addEventListener("pointerdown", move, { passive: true });
    canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); dead = true; root.classList.remove("is-live"); });
    if (pauseBtn) { pauseBtn.hidden = false; pauseBtn.addEventListener("click", () => { state.paused = !state.paused; pauseBtn.setAttribute("aria-pressed", String(state.paused)); }); }
    kick();
  }
  const begin = () => start().catch((e) => { dead = true; console.warn("3D town not shown:", e.message); });
  function offer() { if (startBtn) { startBtn.hidden = false; startBtn.onclick = () => { forced = true; startBtn.disabled = true; begin(); }; } }
  /* the page tells the town which example rule or place the visitor picked */
  root.addEventListener("town:play", (e) => { story.rule = e.detail.rule; story.t = 0; story.step = -1; visitor.yaw = 0; lens.cam = null; });
  root.addEventListener("town:place", (e) => { spot = e.detail.place; });
  if (!canvas || !("DecompressionStream" in window) || !window.WebGL2RenderingContext) return;
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches, saver = navigator.connection && navigator.connection.saveData;
  if ((calm || saver) && !forced) offer();
  else if (document.readyState === "complete") begin(); else window.addEventListener("load", () => setTimeout(begin, 60));
})();
