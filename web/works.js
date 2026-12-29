// Reusable field equipment. Every moving link has a physical attachment.
// The clock is the site's paid progress, so scrubbing and interruptions
// leave each hinge, collar and drive carriage in exactly the same place.
import {
  craft,
  black,
  iron,
  edge,
  copper,
  bone,
  lip,
  muscle,
  scar,
  gold,
  garnet,
  point,
  path,
  tau,
  sides,
  voids,
  ash,
} from './expedition/craft.js';
import { ease } from './kinematics.js';

const stage = (p, start, end) => ease((p - start) / (end - start));
const templates = new Map();
const dark = [0x342f2b, 0.6, 0.63];
const ceramic = [0x48474e, 0.53, 0.4];
const ochre = [0xc5873b, 0.45, 0.6];
const ribs = [0xa08063, 0.23, 0.57, 0, 0.8];

function trestles({ body, group, rod, box, paint }) {
  for (const s of sides) {
    const rail = group(body, 'rail' + s);
    box(rail, black, [0, 0.037, 0], [0.182, 0.074, 1.03], null, 0.018);
    for (const d of sides) {
      box(rail, edge, [d * 0.055, 0.081, 0], [0.023, 0.018, 0.88]);
      box(rail, iron, [0, 0.075, 0.47 * d], [0.198, 0.095, 0.128], null, 0.018);
      for (const t of sides) {
        const link = group(rail, 'strut' + s + '/' + d + '/' + t);
        const dx = t * 0.031;
        box(link, d === t ? iron : black, [dx, 0, 0], [0.042, 0.068, 0.87], null, 0.01);
        box(link, ochre, [dx + t * 0.024, 0, 0], [0.012, 0.031, 0.46]);
        for (const z of [-0.426, 0, 0.426]) {
          rod(link, edge, [dx - 0.04, 0, z], [dx + 0.04, 0, z], 0.043);
          rod(link, copper, [dx + t * 0.041, 0, z], [dx + t * 0.051, 0, z], 0.026);
        }
      }
    }
    const top = group(rail, 'head' + s);
    box(top, dark, [0, 0, 0], [0.164, 0.082, 0.978], null, 0.019);
    for (const d of sides) {
      box(top, iron, [0, 0.031, d * 0.435], [0.177, 0.087, 0.122], null, 0.014);
      box(top, ochre, [0, 0.078, d * 0.444], [0.021, 0.013, 0.111]);
    }
    rod(top, edge, [0, 0.069, -0.425], [0, 0.069, 0.425], 0.023);
    const slide = group(top, 'slide' + s);
    box(slide, paint, [0, 0.075, 0], [0.178, 0.145, 0.234], null, 0.02);
    box(slide, black, [0, 0.153, 0], [0.16, 0.041, 0.172]);
    box(slide, gold, [0, 0.177, 0.051], [0.061, 0.012, 0.019]);
    const chuck = group(slide, 'chuck' + s, [0, 0.123, 0]);
    for (const d of sides) {
      rod(chuck, edge, [0, 0, d * 0.052], [-s * 0.196, 0, d * 0.052], 0.019);
      box(chuck, iron, [-s * 0.219, -0.019, d * 0.06], [0.074, 0.085, 0.071], null, 0.01);
    }
    box(chuck, copper, [-s * 0.253, -0.024, 0], [0.019, 0.055, 0.182]);
  }
}
function lift(b, p, plant) {
  for (const s of sides) {
    const q = p - (s > 0 ? 0.028 : 0);
    const deploy = stage(q, 0.084, 0.226) * (1 - stage(q, 0.817, 0.936));
    const h =
      deploy *
      (plant ? 0.61 : 0.89) *
      (0.058 + 0.201 * stage(q, 0.13, 0.43) + 0.129 * stage(q, 0.5, 0.74));
    const rail = b['rail' + s];
    rail.position.set(s * (0.384 + 0.464 * deploy), 0, s * (plant ? 0.08 : 0.14));
    rail.scale.set(
      0.62 + 0.38 * deploy,
      0.165 + 0.835 * deploy,
      0.09 + 0.91 * stage(q, 0.044, 0.146) * (1 - stage(q, 0.86, 0.945)),
    );
    for (const d of sides)
      for (const t of sides) {
        const link = b['strut' + s + '/' + d + '/' + t];
        link.rotation.x = t * d * Math.asin(h / 0.852);
        link.position.y = 0.103 + h * (d < 0 ? 0.5 : 1.5);
      }
    b['head' + s].position.y = 0.123 + h * 2;
    b['slide' + s].position.z = 0.256 * s * Math.cos(q * tau * 2.47);
    b['chuck' + s].position.x = -s * (0.067 + 0.073 * Math.cos(q * tau * 6.5));
  }
}

// A low, layered clay rosette protects the growing centre. Each rib
// rolls back around its own buried lip and recedes into the hardened bed.
function calyx({ body, group, ball, sheet, tube }) {
  const loam = [0x4b3230, 0.1, 0.77, 0, 0.78];
  const clay = [0x846654, 0.13, 0.71, 0, 1];
  ball(body, muscle, [0, 0.054, 0], [0.716, 0.144, 0.716]);
  const heart = group(body, 'heart');
  ball(heart, loam, [0, 0.128, 0], [0.459, 0.164, 0.421]);
  for (let i = 0; i < 12; i++) {
    const a = (i * tau) / 12;
    const arc = (v) => point(0.031 + v * 0.433, a + v * 1.154, 0.305 - 0.131 * v * v);
    tube(heart, i % 3 ? clay : ash, path(11, arc), 0.015, 0.053);
    tube(
      heart,
      lip,
      path(10, (t) => point(0.07 + 0.436 * t, a + 0.2 + 1.12 * t, 0.279 - 0.106 * t * t)),
      0.014,
      0.041,
    );
  }
  for (let i = 0; i < 8; i++) {
    const node = group(body, 'lobe' + i, [0, 0, 0], [0, (i * tau) / 8, 0]);
    ball(node, loam, [0, 0.049, 0.607], [0.255, 0.091, 0.25]);
    for (const s of sides) {
      tube(
        node,
        i % 2 ? lip : muscle,
        [
          [0.214 * s, 0.046, 0.391],
          [0.233 * s, 0.044, 0.64],
          [0.138 * s, 0.021, 0.812],
        ],
        0.066,
        0.029,
      );
      for (let j = 0; j < 3; j++) {
        const z = 0.663 + 0.042 * j;
        tube(
          node,
          j === 1 ? clay : lip,
          [
            [s * 0.109, 0.073, z],
            [s * 0.188, 0.089, z + 0.048],
            [s * (0.219 - 0.04 * j), 0.006, z + 0.13],
          ],
          0.032,
          0.014,
        );
      }
    }
    const valve = group(node, 'valve' + i);
    const shape = (t, v, offset = 0) => {
      const f = (1 - 0.965 * v) ** 0.63;
      const width = (t - 0.5) * (0.574 + 0.038 * Math.sin(2.34 * i));
      const depth = -v * (0.651 + 0.051 * Math.sin(i * 2.15));
      const ridge = 0.016 * Math.cos(53 * v - 2 * Math.cos(6 * t)) * Math.sin(Math.PI * v);
      return [
        width * f + 0.107 * v,
        (0.199 * Math.sin(Math.PI * v * 0.88) + 0.118 * (1 - 4 * (t - 0.5) ** 2) + ridge) * f + offset,
        depth,
      ];
    };
    sheet(valve, i % 3 ? ash : ribs, 10, 24, (t, v) => shape(t, v));
    sheet(valve, lip, 9, 16, (t, v) => shape(t, v, -0.027), [1, 1], true);
    for (const t of [0, 0.41, 0.51, 1])
      tube(
        valve,
        t === 0.51 ? bone : lip,
        path(18, (v) => shape(t, v)),
        t === 0.51 ? 0.036 : 0.021,
        0.009,
      );
    for (let j = 0; j < 7; j++) {
      tube(
        valve,
        j % 3 ? clay : ribs,
        path(10, (t) => shape(t, 0.063 + j * 0.116 + 0.043 * Math.sin(t * Math.PI), 0.007)),
        0.012,
        0.005,
      );
    }
  }
}
function open(b, p) {
  const folded = stage(p, 0.648, 0.946);
  b.heart.rotation.y = -0.46 * stage(p, 0.07, 0.43);
  b.heart.position.y = -0.226 * stage(p, 0.285, 0.58);
  for (let i = 0; i < 8; i++) {
    const q = p - 0.01 * i,
      f = stage(q, 0.127, 0.417);
    const bud = b['valve' + i];
    bud.rotation.x = 0.057 + f * (1.09 + 0.07 * Math.sin(6 * Math.PI * q)) + 0.298 * stage(q, 0.34, 0.67);
    bud.rotation.z = (0.271 + 0.082 * Math.sin(i * 2.17)) * (1 - f);
    bud.scale.z = 1 - 0.91 * folded;
    bud.position.y = 0.079 - folded * 0.054;
    bud.position.z = 0.77 - folded * 0.146;
  }
  return folded;
}

function spindles({ body, group, disc, rod, box, paint }) {
  for (let i = 0; i < 3; i++) {
    const a = (tau * i) / 3 + Math.PI,
      mast = group(body, 'mast' + i, point(0.53, a), [0, a, 0]);
    disc(mast, black, [0, 0.052, 0], 0.153, 0.104, 0.119, 6);
    disc(mast, edge, [0, 0.117, 0], 0.117, 0.031, 0.101, 6);
    for (let j = 0; j < 3; j++) {
      const ram = group(mast, 'ram' + i + '/' + j);
      const r = 0.094 - j * 0.017;
      disc(ram, [iron, black, ceramic][j], [0, 0.178, 0], r, 0.361, r, 6);
      disc(ram, edge, [0, 0.353, 0], r + 0.006, 0.019, r + 0.006, 6);
    }
    const clamp = group(mast, 'clamp' + i);
    disc(clamp, paint, [0, 0, 0], 0.128, 0.104, 0.089, 6);
    box(clamp, black, [0, 0.047, 0.099], [0.099, 0.114, 0.298]);
    for (const s of sides) {
      rod(clamp, iron, [s * 0.078, 0.041, 0.014], [s * 0.078, 0.195, 0.257], 0.035, 0.019, 4);
      box(clamp, garnet, [s * 0.06, 0.045, -0.065], [0.016, 0.02, 0.023]);
    }
  }
}
function press(b, p, plant) {
  for (let i = 0; i < 3; i++) {
    const q = p - (plant ? 0 : i * 0.023);
    const deploy = stage(q, 0.072, 0.226) * (1 - stage(q, 0.77, 0.92));
    const up = stage(q, 0.34, 0.72) * (1 - stage(q, 0.735, 0.911));
    const mast = b['mast' + i];
    // Three nested sleeves stay in contact with the travelling frame.
    const h = (plant ? 0.52 : 0.758) * up;
    const r = (plant ? 0.62 : 0.705) * (0.38 + 0.62 * deploy);
    mast.position.set(...point(r, (i * tau) / 3 + Math.PI, 0));
    // Seat each jack against the underside of its guide.
    mast.scale.y = 0.077 + deploy * (plant ? 0.42 + 0.27 * up : 0.84);
    for (let j = 0; j < 3; j++) b['ram' + i + '/' + j].position.y = 0.104 + (j * h) / 2;
    b['clamp' + i].position.y = 0.447 + h;
  }
}

// Solid couplings sit between the worker's nose and the service apron.
// The three mechanisms share a reach, but move different material.
function dock(c, faction) {
  const { body, group, box, rod, ball, tube, paint } = c;
  const plug = group(body, 'plug');
  if (faction === 'shell') {
    ball(body, muscle, [0, 0.112, 0.491], [0.181, 0.107, 0.387]);
    for (let i = 0; i < 6; i++) {
      const z = 0.31 + 0.077 * i,
        w = 0.121 + 0.054 * Math.sin(i * 0.66);
      tube(
        plug,
        i % 2 ? ash : lip,
        [
          [-w, 0.087, z],
          [-0.101, 0.186, z + 0.021],
          [0, 0.218, z + 0.051],
          [0.101, 0.186, z + 0.021],
          [w, 0.087, z],
        ],
        0.036,
        0.027,
      );
    }
    return;
  }
  const human = faction === 'human';
  box(body, voids, [0, 0.088, 0.521], [0.293, 0.084, 0.48], null, 0.017);
  for (const s of sides) {
    box(body, iron, [s * 0.126, 0.145, 0.531], [0.057, 0.099, 0.55], null, 0.011);
    rod(body, edge, [s * 0.124, 0.194, 0.351], [s * 0.124, 0.179, 0.774], 0.019);
    box(plug, human ? ochre : paint, [s * 0.123, 0.19, 0.643], [0.092, 0.088, 0.147], null, 0.013);
    box(plug, black, [s * 0.112, 0.171, 0.734], [0.058, 0.126, 0.092]);
  }
  box(plug, human ? iron : ceramic, [0, 0.135, 0.613], [0.193, 0.062, 0.236]);
  box(plug, human ? copper : edge, [0, 0.174, 0.693], [0.215, 0.032, 0.062]);
}

// The worker stops at the square collision boundary. The actual walls
// can be inset, round or diagonal. Run a receiving skid IN from that edge
// to the central footing, so the coupling never hangs over bare terrain.
function receivingBed(c, faction) {
  const { body, rod, box, tube, ball, paint } = c;
  if (faction === 'shell') {
    ball(body, muscle, [0, 0.05, 0.49], [0.236, 0.103, 0.513]);
    for (const s of sides) {
      tube(
        body,
        lip,
        [
          [s * 0.099, 0.067, 0.01],
          [s * 0.169, 0.083, 0.23],
          [s * 0.227, 0.067, 0.72],
          [s * 0.125, 0.039, 0.95],
        ],
        0.065,
        0.091,
      );
    }
    for (let j = 0; j < 5; j++) {
      const z = 0.077 + 0.135 * j,
        x = 0.145 + 0.018 * j;
      tube(
        body,
        j % 2 ? ash : bone,
        [
          [-x, 0.081, z],
          [-x * 0.55, 0.147, z + 0.056],
          [0, 0.17, z + 0.073],
          [x * 0.55, 0.147, z + 0.056],
          [x, 0.081, z],
        ],
        0.027,
        0.021,
      );
    }
    return;
  }
  const array = faction === 'array';
  box(body, black, [0, 0.041, 0.52], [0.46, 0.096, 0.989], null, 0.032);
  for (const s of sides) {
    box(body, iron, [s * 0.199, 0.091, 0.515], [0.064, 0.076, 0.928], null, 0.012);
    box(body, paint, [s * 0.194, 0.131, 0.185], [0.055, 0.029, 0.243]);
    rod(body, edge, [s * 0.159, 0.125, 0.054], [s * 0.159, 0.125, 0.922], 0.021);
    for (let j = 0; j < 6; j++) {
      const z = 0.12 + j * 0.135;
      if (array)
        box(
          body,
          j % 2 ? ceramic : black,
          [s * 0.073, 0.121, z],
          [0.158, 0.059, 0.089],
          [0, s * 0.39, 0],
          0.008,
        );
      else if (s === 1) rod(body, j % 2 ? dark : iron, [-0.141, 0.085, z], [0.141, 0.085, z], 0.048);
    }
    box(body, array ? edge : ochre, [s * 0.17, 0.115, 0.049], [0.104, 0.105, 0.072], null, 0.015);
  }
}

// Feed a folded cassette (or germ) along the skid. Its arrival releases
// the floor rails, so the first frame never contains an entire workshop.
function stock(c, faction) {
  const { body, disc, box, tube, ball, paint } = c;
  if (faction === 'shell') {
    ball(body, muscle, [0, 0.11, 0], [0.162, 0.137, 0.193]);
    for (let i = -2; i <= 2; i++) {
      const z = i * 0.064;
      tube(
        body,
        i % 2 ? ash : ribs,
        [
          [-0.153, 0.092, z],
          [0, 0.256 - 0.009 * i * i, z + 0.039],
          [0.153, 0.092, z],
        ],
        0.044,
        0.031,
      );
    }
  } else if (faction === 'human') {
    box(body, black, [0, 0.05, 0], [0.364, 0.108, 0.386], null, 0.016);
    for (let i = -1; i <= 1; i++) {
      box(body, iron, [i * 0.104, 0.133, 0], [0.099, 0.093, 0.341], null, 0.016);
      box(body, i === 0 ? paint : ochre, [i * 0.104, 0.173, 0], [0.079, 0.032, 0.183], null, 0.01);
    }
  } else {
    disc(body, black, [0, 0.043, 0], 0.178, 0.083, 0.211, 6);
    for (let i = 0; i < 3; i++) {
      disc(body, i === 1 ? paint : iron, [0, 0.102 + i * 0.042, 0], 0.184, 0.039, 0.186, 6);
    }
    disc(body, black, [0, 0.222, 0], 0.081, 0.057, 0.054, 6);
  }
}

function equipment(u, type) {
  const key = type + u.faction + u.team;
  if (!templates.has(key)) {
    const c = craft(u.team, true);
    if (type === 'dock') dock(c, u.faction);
    else if (type === 'stock') stock(c, u.faction);
    else if (type === 'apron') receivingBed(c, u.faction);
    else ({ human: trestles, shell: calyx, array: spindles })[u.faction](c);
    templates.set(key, c.finish());
  }
  const body = templates.get(key).clone(),
    joints = { body };
  body.traverse((m) => {
    if (m.isGroup && m.name) joints[m.name] = m;
  });
  return joints;
}

export function equipmentAt(u, r, angle, exhibit) {
  const kit = equipment(u, 'work'),
    link = exhibit ? null : equipment(u, 'dock');
  const apron = link && equipment(u, 'apron').body,
    sled = equipment(u, 'stock').body;
  const shell = u.faction === 'shell';
  kit.body.rotation.y = angle;
  function update(p, worker, base) {
    const paid = stage(p, 0.014, 0.078);
    const drop = 1 - stage(p, 0.108, 0.185);
    const pack = Math.min(1, r * 1.54);
    sled.visible = drop > 0;
    sled.scale.set(pack, 0.01 + 0.99 * drop, pack);
    sled.position.set(0, 0.018, 0);
    kit.body.visible = p < 0.977 && p > 0.047;
    if (u.faction === 'human') lift(kit, p, u.kind === 'factory');
    else if (shell) {
      const root = stage(p, 0.048, 0.211),
        recede = open(kit, p);
      const reach = r * (0.09 + 0.91 * root) * (1 - 0.75 * recede);
      kit.body.scale.set(reach, r * (0.103 + 0.897 * root) * (1 - 0.962 * recede), reach);
      kit.body.position.y = -0.016 * recede * r;
    } else press(kit, p, u.kind === 'factory');
    if (!shell) {
      const span = r * (0.12 + 0.88 * stage(p, 0.05, 0.172)) * (1 - 0.86 * stage(p, 0.888, 0.97));
      kit.body.scale.set(span, r, span);
    }
    if (!link) return;
    link.body.visible = apron.visible = false;
    if (!worker) return;
    const dx = worker.x - u.x,
      dz = worker.y - u.y,
      across = Math.abs(dx) > Math.abs(dz);
    const gap = Math.max(Math.abs(dx), Math.abs(dz)) - r;
    if (gap < 0.48 || gap > 0.68 || Math.min(Math.abs(dx), Math.abs(dz)) > r) return;
    const end = shell ? 0.35 : 1;
    const release = stage(p, end - 0.05, end);
    const locked = stage(p, 0, 0.028) * (1 - release);
    link.body.visible = apron.visible = locked > 0;
    const reach = Math.min(0.647, gap + 0.077);
    const x = dx - (across ? Math.sign(dx) * reach : 0),
      z = dz - (across ? 0 : Math.sign(dz) * reach);
    // Feed track extends from the vehicle inward. On release it slides
    // back into the completed bed without ever dangling above the apron.
    apron.position.set(x * (1 - release), 0, z * (1 - release));
    apron.rotation.y = Math.atan2(-x, -z);
    apron.scale.set(
      pack,
      locked,
      Math.hypot(x, z) * Math.max(0.001, (1 - release) * stage(p, 0.007, 0.064)),
    );
    if (sled.visible) {
      const t = 1 - paid;
      sled.rotation.y = apron.rotation.y;
      sled.position.set(x * t, 0.127 * locked * drop, z * t);
    }
    link.body.position.set(dx, worker.ground - base, dz);
    link.body.rotation.set(
      Math.atan2(worker.ground - base, gap + 0.19),
      across ? (Math.sign(dx) * -Math.PI) / 2 : dz > 0 ? Math.PI : 0,
      0,
      'YXZ',
    );
    link.body.scale.z = 0.41 + 0.59 * locked;
    link.plug.position.z = -0.086 + 0.107 * Math.sin(tau * 7 * p);
  }
  return { root: kit.body, link: link?.body, apron, sled, update };
}

// Folded hardware rides in the truck's two racks, on the mantle or in
// the node's dorsal clamp. It remains distinct from the mine's ore load.
const loads = new Map();
function shipment(u) {
  const key = u.faction + u.team;
  if (!loads.has(key)) {
    const c = craft(u.team, true);
    const { body, box, ball, tube, rod, paint } = c;
    if (u.faction === 'human') {
      for (const s of sides) {
        const x = s * 0.325;
        box(body, black, [x, 0.025, 0], [0.236, 0.146, 0.71], null, 0.02);
        for (let j = 0; j < 4; j++) {
          const z = j * 0.165 - 0.249;
          box(body, iron, [x, 0.114, z], [0.222, 0.138, 0.159], null, 0.022);
          box(body, j % 2 === 0 ? ochre : paint, [x, 0.185, z], [0.185, 0.04, 0.101], null, 0.01);
        }
        for (const d of sides)
          rod(body, edge, [x + d * 0.083, 0.206, -0.347], [x + d * 0.083, 0.206, 0.347], 0.014);
      }
    } else if (u.faction === 'shell') {
      ball(body, scar, [0, 0.119, 0], [0.286, 0.2, 0.224]);
      for (let j = -2; j <= 2; j++) {
        const z = 0.064 * j,
          h = 0.319 - 0.015 * j * j;
        tube(
          body,
          bone,
          [
            [-0.266, 0.084, z],
            [-0.175, h * 0.79, z],
            [0, h, z],
            [0.175, h * 0.8, z],
            [0.266, 0.084, z],
          ],
          0.041,
          0.032,
        );
      }
    } else {
      for (let j = -2; j <= 2; j++) {
        const x = j * 0.067;
        box(body, black, [x, 0.17, 0], [0.058, 0.427, 0.34], [-0.52, 0, 0], 0.014);
        box(body, edge, [x, 0.416, 0.03], [0.044, 0.014, 0.187], [-0.52, 0, 0]);
      }
      box(body, paint, [0, 0.201, -0.244], [0.365, 0.071, 0.058]);
    }
    loads.set(key, c.finish());
  }
  return loads.get(key).clone();
}

export function carry(a, amount) {
  if (!a.shipment && !(amount > 0)) return;
  const u = a.motion.u;
  if (!a.shipment) {
    a.shipment = shipment(u);
    const bay = a.custom?.parts.payload;
    if (bay) bay.parent.add(a.shipment);
    else a.body.add(a.shipment);
  }
  const kit = a.shipment;
  kit.visible = amount > 0;
  if (!kit.visible) return;
  const base = a.custom?.parts.payload?.position;
  if (base) kit.position.copy(base);
  else kit.position.set(0, 0.696, -0.355);
  kit.position.y -= (1 - amount) * (base ? 0.26 : 0.234);
}

// Side sockets use the same low receiver and short, rigid connector as
// installation. The shuttle reciprocates inside the rails after latching.
export function powerFeed(a) {
  const u = a.motion.u,
    plug = equipment(u, 'dock'),
    bed = equipment(u, 'apron').body;
  const tip = plug.body;
  a.root.add(tip, bed);
  function update(v, level, time, fraction) {
    const x = v.x - u.x,
      z = v.y - u.y;
    const side = Math.abs(x) > Math.abs(z);
    const wall = Math.max(Math.abs(x), Math.abs(z));
    if (wall < 2.009 || wall > 2.151) return;
    const sx = side ? Math.sign(x) : 0,
      sz = side ? 0 : Math.sign(z);
    const dx = x - sx * 0.65,
      dz = z - sz * 0.65;
    const latched = ease((v.still - 4 + fraction) / 3);
    tip.visible = bed.visible = true;
    tip.scale.z = 0.44 + 0.56 * latched;
    tip.position.set(x, level, z);
    tip.rotation.set(Math.atan2(level, 0.72), Math.atan2(-sx, -sz), 0, 'YXZ');
    bed.position.set(dx * latched, 0, dz * latched);
    bed.rotation.y = Math.atan2(-dx, -dz);
    bed.scale.set(1, 0.9, Math.max(0.001, latched) * Math.hypot(dx, dz));
    plug.plug.position.z = -0.034 + (a.motion.u.queue?.length ? 0.052 : 0) * Math.sin(time * 7);
  }
  return {
    update,
    hide() {
      tip.visible = bed.visible = false;
    },
  };
}
