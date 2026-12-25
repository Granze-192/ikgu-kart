import RAPIER from '@dimforge/rapier3d-compat';

/** Collision groups: high 16 bits = membership, low 16 = filter. */
const G = { GROUND: 1, WALL: 2, KART: 4, SOLID: 8 };
const groups = (member, filter) => ((member << 16) | filter) >>> 0;
export const RAY_GROUND = groups(0xffff, G.GROUND);
export const RAY_WALL = groups(0xffff, G.WALL | G.SOLID);

let ready = null;
export const initPhysics = () => (ready ??= RAPIER.init());

/**
 * Thin wrapper round a Rapier world.
 * The road is only ever ray-cast (suspension), so karts never catch on
 * triangle edges. Walls, solid props and other karts are real contacts.
 */
export class PhysicsWorld {
  constructor() {
    this.world = new RAPIER.World({ x: 0, y: 0, z: 0 }); // gravity is applied by the kart controller
    this.world.timestep = 1 / 60;
    this.ray = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 });
    this.hit = { d: 0, nx: 0, ny: 1, nz: 0 };
  }

  addTrack(track) {
    const { ground, walls } = track.collisionMeshes();
    const fixed = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    const mk = (m, group, filter) => {
      if (!m.i.length) return;
      const d = RAPIER.ColliderDesc.trimesh(new Float32Array(m.v), new Uint32Array(m.i), RAPIER.TriMeshFlags.FIX_INTERNAL_EDGES)
        .setFriction(0).setRestitution(0.25).setCollisionGroups(groups(group, filter));
      this.world.createCollider(d, fixed);
    };
    mk(ground, G.GROUND, 0xffff); // karts filter GROUND out, rays let it in
    mk(walls, G.WALL, G.KART);
    for (const s of track.solids) {
      const d = RAPIER.ColliderDesc.cylinder(1.6, s.r).setTranslation(s.pos.x, s.pos.y + 1, s.pos.z)
        .setFriction(0).setRestitution(0.45).setCollisionGroups(groups(G.SOLID, G.KART));
      this.world.createCollider(d, fixed);
    }
    this.step(); // build the query BVH before the first ray
  }

  addKart(pos, radius, mass) {
    const body = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic().setTranslation(pos.x, pos.y, pos.z).lockRotations().setCcdEnabled(true).setCanSleep(false));
    const d = RAPIER.ColliderDesc.ball(radius).setMass(mass).setFriction(0).setRestitution(0.35)
      .setCollisionGroups(groups(G.KART, G.WALL | G.SOLID | G.KART));
    this.world.createCollider(d, body);
    return body;
  }

  /** Distance to ground below a point, with the surface normal in `this.hit`. */
  groundRay(x, y, z, max) {
    const o = this.ray.origin; o.x = x; o.y = y; o.z = z;
    const r = this.world.castRayAndGetNormal(this.ray, max, true, undefined, RAY_GROUND);
    if (!r) return -1;
    const h = this.hit;
    h.d = r.timeOfImpact ?? r.toi; h.nx = r.normal.x; h.ny = r.normal.y; h.nz = r.normal.z;
    if (h.ny < 0) { h.nx = -h.nx; h.ny = -h.ny; h.nz = -h.nz; }
    return h.d;
  }

  /** Horizontal ray against walls/solids; returns distance or -1. */
  wallRay(x, y, z, dx, dz, max) {
    const ray = (this.sideRay ??= new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }));
    ray.origin.x = x; ray.origin.y = y; ray.origin.z = z; ray.dir.x = dx; ray.dir.y = 0; ray.dir.z = dz;
    const r = this.world.castRayAndGetNormal(ray, max, true, undefined, RAY_WALL);
    if (!r) return -1;
    this.hit.nx = r.normal.x; this.hit.ny = 0; this.hit.nz = r.normal.z;
    return r.timeOfImpact ?? r.toi;
  }

  step() { this.world.step(); }
  dispose() { this.world.free(); this.world = null; }
}
