import { printProfile, profileFraction, strandIndices } from "./print-mesh.mjs";

export function* strandMesh(model, plan) {
  const count = plan.layers.reduce((sum, layer) => sum + layer.tracks.length, 0);
  const profile = printProfile(plan.width, plan.height, count);
  const triVerts = new Uint32Array(strandIndices(profile.length));
  for (const [layerIndex, layer] of plan.layers.entries()) {
    const bottom = (plan.layers.length - 1 - layerIndex) * plan.pitch;
    for (const { startFace, endFace, width } of layer.tracks) {
      const xyz = [];
      for (const [[ax, ay], [bx, by]] of [startFace, endFace]) {
        for (const sample of profile) {
          const t = profileFraction(sample, width, plan.height);
          xyz.push(ax + (bx - ax) * t, model.height - (ay + (by - ay) * t), bottom + sample.y);
        }
      }
      yield { numProp: 3, vertProperties: new Float32Array(xyz), triVerts };
    }
  }
}
