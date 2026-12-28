import * as T from 'three';
import { tileSight, W, H } from '../../engine.js';
import { flying } from '../../roster.js';

// One observer, never the whole team's fog. Match Game::see's target cell
// test even when the unit stands on a slope or a flying scout looks across it.
export function sightTiles(game, u) {
  const pixels = new Uint8Array(W * H);
  if (u.down || u.vacant || u.hp <= 0) return pixels;
  const r = Math.ceil(u.build ? 3 : u.sight + 2.5);
  for (let y = Math.max(0, Math.round(u.y) - r); y <= Math.min(H - 1, Math.round(u.y) + r); y++) {
    for (let x = Math.max(0, Math.round(u.x) - r); x <= Math.min(W - 1, Math.round(u.x) + r); x++) {
      if (tileSight(game, u, { x, y }).seen) pixels[y * W + x] = 255;
    }
  }
  return pixels;
}

// Tile centres in the current firing envelope, independent of fog. No
// target queries. The siege dead zone and cliffs are both visible.
export function fireTiles(game, u, reach, lens = 'fire') {
  const pixels = new Uint8Array(W * H);
  if (!reach) return pixels;
  const rule = game.catalog?.[u.faction]?.[u.kind];
  // A ridge can break a direct surface shot. Aircraft and lobbed
  // shells only need team sight and a valid firing distance.
  const direct = lens !== 'air' && !u.siege && !rule?.indirect && !flying(u.kind);
  const inner = u.siege ? 2.5 : (rule?.minRange ?? 0);
  const r = Math.ceil(reach);
  for (let y = Math.max(0, Math.round(u.y) - r); y <= Math.min(H - 1, Math.round(u.y) + r); y++)
    for (let x = Math.max(0, Math.round(u.x) - r); x <= Math.min(W - 1, Math.round(u.x) + r); x++) {
      const d = Math.hypot(x - u.x, y - u.y);
      if (d > reach || d < inner || (direct && !game.clear(u, { x, y }))) continue;
      pixels[y * W + x] = 255;
    }
  return pixels;
}

// Share the displaced terrain mesh so the outline bends over a ridge and
// disappears behind vehicles, structures and rocks at grazing angles.
export function sightLayer(scene, ground) {
  const mask = new T.DataTexture(new Uint8Array(W * H), W, H, T.RedFormat);
  const material = new T.ShaderMaterial({
    uniforms: { mode: { value: 0 }, mask: { value: mask }, size: { value: new T.Vector2(W, H) } },
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
    vertexShader: `varying vec2 cell;
      void main(){
        cell=position.xz+0.5;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `uniform sampler2D mask;
      uniform int mode;
      uniform vec2 size;
      varying vec2 cell;
      float spot(vec2 p){
        if(any(lessThan(p,vec2(0.)))||any(greaterThanEqual(p,size)))return 0.;
        return texture2D(mask,p/size).r;
      }
      void main(){
        float here=spot(cell);
        vec2 part=fract(cell);
        vec2 delta=abs(part-0.5);
        vec2 edge=sign(part-0.5);
        vec2 borders=vec2(spot(cell+vec2(edge.x,0.)),spot(cell+vec2(0.,edge.y)));
        vec2 gap=(0.5-delta)/max(fwidth(cell),vec2(.0001));
        vec2 difference=abs(borders-here)*(1.-smoothstep(.15,1.8,gap));
        float line=max(difference.x,difference.y);
        float grid=1.-smoothstep(0.,1.,min(gap.x,gap.y));
        vec3 tint=mix(vec3(.005,.016,.028),mode==2?vec3(.21,.33,.75):mode==1?vec3(.68,.29,.042):vec3(.02,.47,.35),here);
        gl_FragColor=vec4(mix(tint,mode==2?vec3(.54,.72,1.):mode==1?vec3(1.,.73,.23):vec3(.28,1.,.83),line),.16+here*(grid*.14-.05)+line*.68);
        #include <colorspace_fragment>
      }`,
  });
  const overlay = new T.Mesh(ground, material);
  overlay.visible = false;
  scene.add(overlay);
  return (pixels, lens) => {
    material.uniforms.mode.value = lens === 'air' ? 2 : lens === 'fire' ? 1 : 0;
    overlay.visible = !!pixels;
    if (pixels && pixels !== mask.image.data) {
      mask.image.data = pixels;
      mask.needsUpdate = true;
    }
  };
}
