import * as T from 'three';
import { large } from '../roster.js';
import { clamp, ease, mix } from './kinematics.js';
import { fieldScale } from './footprint.js';
import { assemblies } from './assembly.js';
import { equipmentAt } from './works.js';

function siteOf(a, u) {
  const r = (large(u) ? 1.5 : 0.5) * (a.exhibit ? a.scale / fieldScale(u, a.high) : 1);
  const root = new T.Group(),
    kit = assemblies(a, u);
  const tools = equipmentAt(u, r, a.body.rotation.y, a.exhibit);
  root.name = 'Assembly';
  root.add(kit.model, tools.root, tools.sled);
  if (tools.link) root.add(tools.link, tools.apron);
  a.root.add(root);
  a.body.visible = false;
  const site = { root, model: kit.model, progress: 0, update, release, dispose };
  function update(p, worker) {
    site.progress = p;
    // The shared occlusion decal belongs to the footprint that has
    // actually been laid. Never stamp a full dark pad on empty soil.
    const shadow = a.contactShadow;
    if (shadow) {
      shadow.visible = p > 0.046;
      shadow.scale.setScalar(shadow.userData.diameter * ease((p - 0.045) / 0.202));
    }
    kit.update(p);
    tools.update(p, worker, a.root.position.y);
  }
  function release() {
    if (tools.link) tools.link.visible = tools.apron.visible = false;
  }
  function dispose() {
    if (a.contactShadow) {
      a.contactShadow.visible = true;
      a.contactShadow.scale.setScalar(a.contactShadow.userData.diameter);
    }
    site.wear?.dispose();
    // Temporary fixtures and their scorch marks leave with the rig.
    if (a.marks) a.marks = a.marks.filter((mark) => !mark.site);
    a.body.visible = true;
    root.removeFromParent();
    // The kit, clamps and model own only transforms. Mesh buffers and
    // materials stay on their templates, including during an LOD swap.
  }
  return site;
}

export function construct(a, ratio) {
  const { u, prior } = a.motion;
  // A new foundation (including conversion of a living worker) starts
  // on its first step, even if there was no building in the prior frame.
  const remaining = mix(prior.build || u.build || 0, u.build || 0, ratio);
  if (remaining > 0 || u.constructing) {
    const total = u.duration || prior.duration || 150;
    // Fog exposes just the fact of construction, never its clock or crew.
    const progress = u.constructing ? 0.42 : clamp(1 - remaining / total);
    a.site ??= siteOf(a, u);
    a.site.update(progress, u.builder && a.builder);
  } else if (a.site) {
    a.site.dispose();
    a.site = null;
  }
}
