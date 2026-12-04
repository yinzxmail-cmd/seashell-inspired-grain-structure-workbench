import initialize from "manifold-3d/manifold.js";
import wasmBinary from "manifold-3d/manifold.wasm";
import { strandMesh } from "./strand-volume.mjs";

import { planPhaseB } from "./phase-roads.mjs";

const runtime = initialize({ wasmBinary, locateFile: name => name }).then(module => {
  module.setup();
  return module;
});
let solid, specimen;

function topology(shape) {
  const parts = shape.decompose();
  const count = parts.length;
  for (const part of parts) part.delete();
  return count;
}

function mesh(shape) {
  if (shape.status() !== "NoError") throw Error("The geometry could not be resolved into a closed solid.");
  const { vertProperties, triVerts } = shape.getMesh();
  return { vertices: new Float32Array(vertProperties), indices: new Uint32Array(triVerts) };
}

self.onmessage = async ({ data }) => {
  const { id, geometry, range } = data;
  const temporaries = [];
  const own = shape => (temporaries.push(shape), shape);
  try {
    const { Manifold, Mesh } = await runtime;
    if (geometry) {
      solid?.delete();
      solid = null;
      const { width, height, plan } = geometry;
      const count = plan.layers.reduce((sum, layer) => sum + layer.tracks.length, 0);
      if (count > 12000) throw Error("Volume analysis supports up to 12,000 print roads. Reduce the specimen size or increase rod spacing.");
      const roads = [];
      for (const options of strandMesh({ height }, plan)) roads.push(own(new Manifold(new Mesh(options))));
      const blank = own(Manifold.cube([width, height, plan.stackHeight]));
      const merged = own(Manifold.union(roads));
      const material = merged.intersect(blank);
      if (material.status() !== "NoError") {
        material.delete();
        throw Error("Could not calculate the volume of the printed roads.");
      }
      solid = material;
      specimen = { width, height, thickness: plan.height, layers: plan.layers.length, plan };
    }
    if (!solid) throw Error("Generate a valid print layout first.");
    const { width, height, thickness, layers } = specimen;
    const envelope = width * height * thickness * layers;
    const a = Math.max(0, solid.volume());
    const result = { id, envelope, a };
    if (range) {
      const deposits = planPhaseB(specimen, range);
      const roads = [];
      for (const options of strandMesh({ height }, deposits)) roads.push(own(new Manifold(new Mesh(options))));
      const b = own(Manifold.union(roads));
      const interference = own(Manifold.intersection(solid, b));
      if (interference.status() !== "NoError" || Math.abs(interference.volume()) > 1e-6) {
        throw Error("Material B could not be generated without intersecting material A.");
      }
      result.roads = deposits.count;
      result.roadWidth = deposits.width;
      result.b = Math.max(0, b.volume());
      result.components = [topology(solid), topology(b)];
      result.phaseA = mesh(solid);
      result.phaseB = mesh(b);
    }
    self.postMessage(result);
  } catch (error) {
    self.postMessage({ id, error: error.message });
  } finally {
    for (const shape of temporaries.reverse()) shape.delete();
  }
};

