// The lake: every site is a small island, every check of it a stone. Scrolling flies from one to the next.
import * as T from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';

const cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const io = (k) => ((k = cl(k)), k * k * (3 - 2 * k));
const out = (k) => 1 - Math.pow(1 - cl(k), 4);
const MIST = '#8c6a62', GAP = 34, RINGS = 8;
const random = (s) => () => (s = (s * 16807) % 2147483647) / 2147483647;

function skyTexture(w) {
  const rnd = random(41), h = w / 2, k = w / 4096, c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d'); g.scale(k, k);
  const l = g.createLinearGradient(0, 0, 0, 2048);
  [[0, '#121419'], [0.26, '#23252c'], [0.37, '#3d3e48'], [0.43, '#655a60'], [0.468, '#a07a6e'], [0.492, '#e0a888'], [0.506, MIST], [1, MIST]].forEach(([a, b]) => l.addColorStop(a, b));
  g.fillStyle = l; g.fillRect(0, 0, 4096, 2048);
  const s = g.createRadialGradient(1500, 975, 0, 1500, 975, 760);
  [[0, 'rgba(255,240,214,1)'], [0.03, 'rgba(255,230,196,.95)'], [0.05, 'rgba(255,205,156,.55)'], [0.3, 'rgba(255,180,130,.22)'], [1, 'rgba(255,160,110,0)']].forEach(([a, b]) => s.addColorStop(a, b));
  g.fillStyle = s; g.fillRect(0, 0, 4096, 1060);
  for (let i = 0; i < 46; i++) {
    const x = rnd() * 4096, y = 560 + rnd() * 330, a = 240 + rnd() * 620, b = 4 + rnd() * 13, e = g.createRadialGradient(0, 0, 0, 0, 0, 1);
    e.addColorStop(0, y > 740 ? `rgba(255,190,150,${0.1 + rnd() * 0.16})` : `rgba(150,130,134,${0.07 + rnd() * 0.1})`); e.addColorStop(1, 'rgba(200,150,130,0)');
    for (const o of [-4096, 0, 4096]) { g.save(); g.translate(x + o, y); g.scale(a, b); g.fillStyle = e; g.fillRect(-1, -1, 2, 2); g.restore(); }
  }
  [[86, '#6f5552', 1.3], [60, '#4b3f42', 4.1], [34, '#2d2a2f', 2.2]].forEach(([k, col, o]) => {
    const m = g.createLinearGradient(0, 1024 - k * 1.7, 0, 1036); m.addColorStop(0, col); m.addColorStop(1, MIST);
    g.fillStyle = m; g.beginPath(); g.moveTo(0, 1042);
    for (let x = 0; x <= 4096; x += 2) { const u = (x / 4096) * 6.28318; g.lineTo(x, 1032 - Math.max(0, k * (0.72 + 0.4 * Math.sin(u * 3 + o) + 0.28 * Math.sin(u * 7 + o * 2) + 0.13 * Math.sin(u * 19 + o) + 0.06 * Math.sin(u * 47 + o * 3) + 0.03 * Math.sin(u * 131 + o)))); }
    g.lineTo(4096, 1042); g.fill();
  });
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t;
}

// stone: strata, pores and a wet foot, worked out from the place in the block
function stone(o) {
  const m = new T.MeshStandardMaterial({ roughness: 0.82, ...o });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO;varying float vS;varying float vY;').replace('#include <begin_vertex>', `#include <begin_vertex>
 vec4 ww=vec4(position,1.);vec3 sc=vec3(1.);vS=0.;
 #ifdef USE_INSTANCING
 vS=instanceMatrix[3][0]*7.3+instanceMatrix[3][2]*3.1;ww=instanceMatrix*ww;sc=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
 #endif
 ww=modelMatrix*ww;sc*=vec3(length(modelMatrix[0].xyz),length(modelMatrix[1].xyz),length(modelMatrix[2].xyz));vO=position*sc;vY=ww.y;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vO;varying float vS;varying float vY;
float h3(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
float gr(vec3 p){vec3 q=p+fract(vS)*9.;float f=n3(q*2.2)*.5+n3(q*4.6)*.3+n3(q*9.5)*.2;return f*.75+n3(vec3(q.x*1.4,q.y*9.+f*3.,q.z*1.4))*.35-smoothstep(.72,.9,n3(q*13.))*.35;}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
 float G=gr(vO);diffuseColor.rgb*=.7+.56*G;float wet=1.-smoothstep(0.,.34,vY);diffuseColor.rgb*=(1.-.5*wet)*(.72+.28*smoothstep(0.,2.2,vY));`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor=mix(roughnessFactor,.3,wet);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
 {vec3 dx=dFdx(vViewPosition),dy=dFdy(vViewPosition);vec3 R1=cross(dy,normal),R2=cross(normal,dx);float dt=dot(dx,R1);vec3 gg=sign(dt)*(dFdx(G)*R1+dFdy(G)*R2);normal=normalize(abs(dt)*normal+.03*clamp(gg,-5.,5.));}`);
  };
  return m;
}

const hexagon = (R, b) => {
  const p = [[0, 0], [R - b, 0], [R - b * 0.3, -b * 0.25], [R, -b], [R, -1]].map(([x, y]) => new T.Vector2(x, y)).reverse();
  const g = new T.LatheGeometry(p, 6).toNonIndexed(); g.computeVertexNormals(); return g;
};

export function lake({ canvas, sites, onHover, onReady }) {
  const small = Math.min(innerWidth, innerHeight) < 600;
  const r = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 0.78;
  r.shadowMap.enabled = true; r.shadowMap.type = T.PCFSoftShadowMap;
  let ratio = Math.min(devicePixelRatio, small ? 1.6 : 1.75);
  const S = new T.Scene(); S.fog = new T.Fog(MIST, 44, 150);
  const sky = new T.Mesh(new T.SphereGeometry(300, 64, 32), new T.MeshBasicMaterial({ map: skyTexture(small ? 2048 : 4096), side: T.BackSide, fog: false }));
  sky.rotation.y = -Math.PI / 2; S.add(sky);
  const DIR = new T.Vector3(-0.72, 0.5, 0.42).normalize();
  const sun = new T.DirectionalLight('#ffb27c', 5.4); sun.castShadow = true; sun.shadow.mapSize.setScalar(small ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 11, bottom: -11, near: 1, far: 90 }); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.04; sun.shadow.radius = 5;
  S.add(sun, sun.target, new T.HemisphereLight('#a9b0c6', '#8a5a48', 2.1));

  const water = new Reflector(new T.PlaneGeometry(900, 700), {
    textureWidth: 512, textureHeight: 512, clipBias: 0.002, multisample: 0,
    shader: {
      name: 'lake',
      uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, uT: { value: 0 }, uRing: { value: Array.from({ length: RINGS }, () => new T.Vector4(0, 0, 0, 0)) }, uM: { value: new T.Color(MIST) } },
      vertexShader: 'uniform mat4 textureMatrix;varying vec4 vU;varying vec3 vP;void main(){vU=textureMatrix*vec4(position,1.);vP=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);}',
      fragmentShader: `uniform sampler2D tDiffuse;uniform float uT;uniform vec4 uRing[${RINGS}];uniform vec3 uM;varying vec4 vU;varying vec3 vP;
void main(){vec2 p=vP.xz;float d=length(cameraPosition-vP),t=uT;vec2 n=vec2(.8,.6)*cos(dot(p,vec2(1.3,.9))+t*.9);n+=vec2(-.5,.86)*cos(dot(p,vec2(-.8,2.3))+1.-t*1.1)*.9;n+=vec2(.2,.98)*cos(dot(p,vec2(.6,4.7))+2.+t*1.5)*.6;n+=vec2(.9,-.3)*cos(dot(p,vec2(3.7,-1.9))-t*1.3)*.45;n+=vec2(.4,.9)*cos(dot(p,vec2(2.1,8.3))+sin(p.x)+t*2.)*.3;n*=.55;
float gl=0.;for(int i=0;i<${RINGS};i++){vec4 R=uRing[i];if(R.w<=0.)continue;vec2 q=p-R.xy;float l=length(q),w=exp(-pow((l-R.z)*1.25,2.))*R.w;n+=q/(l+1e-3)*sin((l-R.z)*5.5)*w*6.;gl+=w;}
vec2 u=vU.xy/vU.w+n*vec2(.0022,.0068)*clamp(16./d,.1,1.2);vec3 c=texture2D(tDiffuse,u).rgb;
float f=.04+.96*pow(1.-clamp(normalize(cameraPosition-vP).y,0.,1.),4.);c=mix(vec3(.010,.012,.015),c,clamp(.26+f*.8,0.,1.));c+=vec3(1.,.55,.3)*gl*.12;c=mix(c,uM,smoothstep(50.,200.,d));gl_FragColor=vec4(c,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,
    },
  });
  water.rotation.x = -Math.PI / 2; water.position.x = (sites.length * GAP) / 2; S.add(water);

  // rings on the water: a few slots, the oldest goes first
  const rings = Array.from({ length: RINGS }, () => ({ t: 1e3, a: 0 })); let slot = 0;
  const ring = (x, z, a = 1, speed = 4.5) => { rings[slot] = { x, z, t: 0, a, speed }; slot = (slot + 1) % RINGS; };

  const M = new T.Matrix4(), Q = new T.Quaternion(), P = new T.Vector3(), Z = new T.Vector3(1, 12, 1), C = new T.Color();
  const RAMP = ['#dcc0ab', '#d67f60', '#c94a2f', '#b83a22'].map((c) => new T.Color(c)), LAST = new T.Color('#f6ecdd'), DOWN = new T.Color('#ffd0a8');
  const geo = hexagon(0.555, 0.05), all = [];
  const isles = sites.map((site, i) => {
    const rnd = random(97 + i * 61), n = site.checks.length, top = Math.max(...site.checks.map((c) => c.ms)), low = Math.min(...site.checks.map((c) => c.ms)) * 0.72, cells = new Set(), L = [], half = Math.ceil(n / 2);
    site.checks.forEach((c, k) => {
      const w = (k + 2) % 8, b = w < 4 ? w - 2 : 6 - w, o = Math.abs(b % 2), a = (k - o) / 2 - Math.floor(half / 2); cells.add(`${a},${b}`);
      L.push({ x: (a + o / 2) * 0.985, z: b * 0.853, H: 0.7 + Math.pow((c.ms - low) / (top - low), 0.8) * 4.5, v: (c.ms - low) / (top - low), k, check: c, on: 1, hot: 0, last: k === n - 1, w: rnd() });
    });
    for (let b = -5; b <= 6; b++) for (let a = -11; a <= 11; a++) {
      const o = Math.abs(b % 2), x = (a + o / 2) * 0.985, z = b * 0.853;
      if (cells.has(`${a},${b}`) || Math.hypot(x / (half * 0.56 + 1.5), (z - 0.2) / 3.7) > 1 + (rnd() - 0.5) * 0.34) continue;
      L.push({ x, z, H: 0.08 + rnd() * rnd() * 0.55, k: rnd() * n, w: rnd(), hot: 0, on: 1 });
    }
    const im = new T.InstancedMesh(geo, stone(), L.length);
    im.castShadow = im.receiveShadow = true; im.frustumCulled = false; im.boundingSphere = new T.Sphere(new T.Vector3(), 1e4); im.position.x = i * GAP;
    L.forEach((c, j) => { im.setMatrixAt(j, M.makeScale(1, 12, 1)); im.setColorAt(j, C.set('#fff')); });
    S.add(im); const o = { im, L, x: i * GAP, n, rise: -1, site, top }; all.push(o); return o;
  });
  // loose stones between the islands, so the flight has something to pass
  { const rnd = random(7), im = new T.InstancedMesh(geo, stone(), sites.length * 14); im.castShadow = true; im.frustumCulled = false;
    for (let i = 0; i < im.count; i++) { const x = (i / 14) * GAP - GAP * 0.1, m = Math.abs(((x / GAP) % 1) - 0.5) * 2; im.setMatrixAt(i, M.compose(P.set(x, m > 0.42 ? -1 : 0.1 + rnd() * 0.5, -9 + rnd() * 17), Q, Z)); im.setColorAt(i, C.set('#8a7d74').multiplyScalar(0.7 + rnd() * 0.5)); } S.add(im); }

  // the logo, asleep under the lake
  const logo = new T.Group(), clay = stone({ color: '#c94a2f' });
  [[[0, 0], [10, 0], [41, 103], [0, 103]], [[100, 0], [90, 0], [59, 103], [100, 103]], [[34, 0], [66, 0], [50, 51.6]]].forEach((p) => {
    const s = new T.Shape(); p.forEach(([x, y], i) => s[i ? 'lineTo' : 'moveTo'](((x - 50) / 100) * 6.6, ((100 - y) / 100) * 6.6));
    const m = new T.Mesh(new T.ExtrudeGeometry(s, { depth: 1.5, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 2 }), clay); m.castShadow = m.receiveShadow = true; logo.add(m);
  });
  logo.visible = false; logo.position.z = -0.4; S.add(logo); let logoT = 1e3;

  // skipping stones
  const pebble = new T.Mesh(new T.CylinderGeometry(0.2, 0.24, 0.11, 7), new T.MeshStandardMaterial({ color: '#f1eadf', roughness: 0.6 })); pebble.castShadow = true; pebble.visible = false; S.add(pebble);
  let toss = null;

  const cam = new T.PerspectiveCamera(30, 1, 0.5, 700), ray = new T.Raycaster(), ptr = new T.Vector2(9, 9), look = new T.Vector2(), plane = new T.Plane(new T.Vector3(0, 1, 0), 0);
  let W = 0, H = 0, tall = false, dist = 28;
  const size = () => {
    W = canvas.clientWidth; H = canvas.clientHeight; if (!W || !H) return;
    r.setPixelRatio(ratio); r.setSize(W, H, false); water.getRenderTarget().setSize(Math.round(W * ratio * 0.6), Math.round(H * ratio * 0.6));
    tall = W / H < 1; cam.aspect = W / H; cam.fov = tall ? 38 : 30; const tan = Math.tan((cam.fov * Math.PI) / 360);
    dist = tall ? 8.3 / (tan * cam.aspect) : Math.max(29.5, 14.2 / (tan * cam.aspect)); cam.updateProjectionMatrix(); dirty = 2;
  };

  let u = -1, goal = -1, cur = 0, days = 1e4, clock = 0, before = 0, raf = 0, awake = false, dirty = 2, slow = 0, count = 0, hovered = null, active = 0, half = 0, first = true;
  const place = () => {
    const k = cl(Math.floor(u - 0.5), 0, sites.length - 1), f = cl(u - 0.5 - k), go = k < sites.length - 1 ? io((f - 0.24) / 0.52) : 0, x = (k + go) * GAP, fly = Math.sin(go * Math.PI);
    const ex = look.x * (tall ? 0.5 : 1.5), ey = look.y * 0.7;
    if (tall) { cam.position.set(x + ex, 13 + ey - fly * 5, dist + fly * 4); cam.lookAt(x, -4.6 + fly * 2, 0); }
    else { cam.position.set(x - 4.5 + ex, 8.6 + ey - fly * 3.4, dist + fly * 5); cam.lookAt(x - 4.5, 1.5, 0); }
    sun.target.position.set(x, 0, 0); sun.position.set(x, 0, 0).addScaledVector(DIR, 40); sky.position.x = x;
  };
  const top = new T.Vector3();
  const frame = (now) => {
    raf = awake ? requestAnimationFrame(frame) : 0;
    const dt = Math.min(0.05, (now - before) / 1000 || 0.016); before = now; clock += dt;
    u += (goal - u) * (1 - Math.exp(-dt * 9)); if (Math.abs(goal - u) < 1e-4) u = goal;
    look.x += ((Math.abs(ptr.x) > 1 ? 0 : ptr.x) - look.x) * (1 - Math.exp(-dt * 4)); look.y += ((Math.abs(ptr.y) > 1 ? 0 : ptr.y) - look.y) * (1 - Math.exp(-dt * 4));
    place(); active = cl(Math.floor(u), 0, sites.length - 1);

    logoT += dt; const lg = io(logoT / 1.3) * (1 - io((logoT - 6) / 1.4)); logo.visible = logoT < 7.5;
    if (logo.visible) { logo.position.set(active * GAP, -7.2 + lg * 7.4, 0.3); const o = io((logoT - 1.5) / 0.9) * (1 - io((logoT - 4.8) / 0.9)); logo.children[0].position.x = -o * 0.7; logo.children[1].position.x = o * 0.7; logo.children[2].position.y = o * 0.8; }

    all.forEach((o, i) => {
      const d = u - (i + 0.5); let rise = 1 - io((Math.abs(d) - 0.3) / 0.3);
      if (i === 0 && d < 0) rise = io((u + 0.62) / 0.62); if (i === all.length - 1 && d > 0) rise = 1;
      o.im.visible = rise > 0.001; if (!o.im.visible) return;
      let moving = Math.abs(rise - o.rise) > 1e-4 || dirty > 0 || o.busy || (logo.visible && i === active); o.busy = false; if (!moving) return; o.rise = rise;
      o.L.forEach((c, j) => {
        const want = c.check ? (c.age <= days ? 1 : 0) : 1; c.on += (want - c.on) * (1 - Math.exp(-dt * 7)); if (Math.abs(want - c.on) > 1e-3) o.busy = true;
        const hot = hovered === c ? 1 : 0; c.hot += (hot - c.hot) * (1 - Math.exp(-dt * 12)); if (Math.abs(hot - c.hot) > 1e-3) o.busy = true;
        const q = out(rise * 1.7 - (c.k / o.n) * 0.7); let h = c.check ? 0.2 + (c.H - 0.2) * c.on : c.H; if (i === active && lg > 0) h *= 1 - lg * (c.check ? 0.94 : 0.3);
        c.y = -0.4 + (h + 0.4) * q + c.hot * 0.42; o.im.setMatrixAt(j, M.compose(P.set(c.x, c.y, c.z), Q, Z));
        if (!c.check) C.set('#a3978d').multiplyScalar(0.55 + c.w * 0.34);
        else { const s = Math.pow(c.v, 1.1) * 3, a = Math.min(2, Math.floor(s)); if (c.last) C.copy(o.site.up ? LAST : DOWN); else C.copy(RAMP[a]).lerp(RAMP[a + 1], cl(s - a)); C.multiplyScalar((0.88 + c.w * 0.2) * (0.45 + 0.55 * c.on) * (1 + c.hot * 1.1)); }
        o.im.setColorAt(j, C);
      });
      o.im.instanceMatrix.needsUpdate = o.im.instanceColor.needsUpdate = true; r.shadowMap.needsUpdate = true;
    });
    if (dirty > 0) dirty--;

    if (toss) {
      toss.t += dt; const s = toss.steps[toss.i]; const k = toss.t / s.d; P.lerpVectors(s.a, s.b, cl(k)); P.y += Math.sin(cl(k) * Math.PI) * s.h; pebble.position.copy(P); pebble.rotation.y += dt * 22; pebble.rotation.x = 0.14;
      if (k >= 1) { ring(s.b.x, s.b.z, s.w); toss.t = 0; if (++toss.i >= toss.steps.length) { toss = null; pebble.visible = false; } }
    }
    const R = water.material.uniforms.uRing.value; rings.forEach((g, i) => { g.t += dt; const a = g.t > 5 ? 0 : g.a * cl(1 - g.t / 4.5) * io(g.t / 0.15); R[i].set(g.x || 0, g.z || 0, g.t * (g.speed || 1), a); });
    water.material.uniforms.uT.value = clock;
    half ^= 1; r.shadowMap.autoUpdate = Math.abs(goal - u) > 1e-3 || !!toss || logo.visible;
    r.render(S, cam);
    if (first) { first = false; onReady?.(); }

    // the label sits on a stone: the hovered one, else the latest check
    const o = all[active], c = hovered || o.L.find((c) => c.last);
    if (c && o.rise > 0.9 && c.on > 0.5 && !logo.visible) { top.set(o.x + c.x, c.y, c.z).project(cam); onHover({ x: ((top.x + 1) / 2) * W, y: ((1 - top.y) / 2) * H, check: c.check, last: c.last, site: active }); } else onHover(null);
    // keep it smooth on weak machines: give up pixels, never frames
    if (dt > 0.0225) slow++; if (++count >= 90) { if (slow > 36 && ratio > 0.8) { ratio = Math.max(0.8, ratio * 0.8); size(); } slow = count = 0; }
  };
  const newest = Math.max(...sites.flatMap((s) => s.checks.map((c) => +new Date(c.at))));
  all.forEach((o) => o.L.forEach((c) => c.check && (c.age = (newest - new Date(c.check.at)) / 864e5)));

  const cast = (e) => { const b = canvas.getBoundingClientRect(); ptr.set(((e.clientX - b.left) / b.width) * 2 - 1, 1 - ((e.clientY - b.top) / b.height) * 2); ray.setFromCamera(ptr, cam); const o = all[active], h = ray.intersectObject(o.im)[0]; return h ? o.L[h.instanceId] : null; };
  const over = (e) => { const c = cast(e), next = c && c.check ? c : null; if (next !== hovered) { hovered = next; all[active].busy = true; all.forEach((o) => (o.busy = true)); if (next) ring(all[active].x + next.x, next.z, 0.5, 3); canvas.style.cursor = next ? 'pointer' : ''; } return c; };
  const api = {
    size, over,
    leave() { ptr.set(9, 9); hovered = null; all.forEach((o) => (o.busy = true)); },
    tap(e) {
      const c = over(e); if (c) { ring(all[active].x + c.x, c.z, 1.1, 6); return 'stone'; }
      const p = new T.Vector3(); if (toss || !ray.ray.intersectPlane(plane, p) || p.distanceTo(cam.position) > 90) return null;
      const from = cam.position.clone().add(new T.Vector3(2.4, -2.2, -5)), dir = p.clone().sub(from).setY(0).normalize(), steps = [{ a: from, b: p.clone(), d: 0.5, h: 0.6, w: 1 }]; let a = p.clone(), len = 4.4;
      for (let i = 0; i < 4; i++) { const b = a.clone().addScaledVector(dir, len); steps.push({ a, b, d: 0.4 - i * 0.05, h: 0.95 - i * 0.2, w: 0.85 - i * 0.16 }); a = b; len *= 0.72; }
      toss = { t: 0, i: 0, steps }; pebble.visible = true; return 'water';
    },
    logo() { if (logoT < 7.5) return; logoT = 0; const x = active * GAP; ring(x, 0.4, 1.2, 5); setTimeout(() => ring(x, 0.4, 1, 5), 700); setTimeout(() => ring(x, 0.4, 0.8, 5), 1400); },
    go(v) { goal = v; if (u < -0.9) u = v; }, range(d) { days = d; all.forEach((o) => (o.busy = true)); }, wake() { if (!awake) { awake = true; before = performance.now(); raf = requestAnimationFrame(frame); } }, sleep() { awake = false; cancelAnimationFrame(raf); },
    get ratio() { return ratio; }, get awake() { return awake; }, jump(v) { u = goal = v; dirty = 2; }, stats: () => r.info.render,
  };
  r.compile(S, cam); size(); return api;
}
