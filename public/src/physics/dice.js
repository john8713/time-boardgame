import R from '../../vendor/rapier.js'
const speed = ({ x, y, z }) => Math.hypot(x, y, z)
const axes = [1, 6, 2, 5, 3, 4]
export function outcome({ x, y, z, w }) {
  const a = 2 * (x * y + w * z),
    b = 1 - 2 * (x * x + z * z),
    c = 2 * (y * z - w * x)
  const up = [a, -a, b, -b, c, -c]
  return axes[up.indexOf(Math.max(...up))]
}
export async function createDice() {
  await R.init()
  const world = new R.World({ x: 0, y: -30, z: 0 })
  world.timestep = 1 / 90
  const wall = (x, y, z, w, h, d) =>
    world.createCollider(
      R.ColliderDesc.cuboid(w, h, d).setTranslation(x, y, z).setRestitution(0.26).setFriction(0.65),
    )
  wall(0, -0.1, 0, 20, 0.1, 20)
  for (const i of [-1, 1]) {
    wall(6.19 + 1.31 * i, 1, 1.55, 0.06, 4, 1.67)
    wall(6.19, 1, 1.55 + 1.6 * i, 1.34, 4, 0.06)
  }
  const bodies = [0, 1].map((i) => {
    const b = world.createRigidBody(
      R.RigidBodyDesc.dynamic()
        .setTranslation(5.78 + i * 0.95, 0.39, 1.36 + i * 0.52)
        .setCcdEnabled(true)
        .setAngularDamping(0.32),
    )
    world.createCollider(
      R.ColliderDesc.roundCuboid(0.29, 0.29, 0.29, 0.065).setRestitution(0.35).setFriction(0.69),
      b,
    )
    b.sleep()
    return b
  })
  let age = -1,
    acc = 0
  return {
    get active() {
      return age >= 0
    },
    roll() {
      age = 0
      acc = 0
      bodies.forEach((b, i) => {
        const rand = () => Math.random() - 0.5
        b.setTranslation({ x: 5.55 + i * 1.16, y: 1.51 + i * 0.72, z: 1.3 + rand() }, true)
        b.setLinvel({ x: rand() * 8, y: 2 + Math.random() * 3, z: rand() * 8 }, true)
        b.setAngvel({ x: rand() * 34, y: rand() * 28, z: rand() * 32 }, true)
      })
    },
    step(dt, display, done) {
      if (age < 0) return
      acc += Math.min(dt, 0.12)
      while (acc >= world.timestep) {
        world.step()
        acc -= world.timestep
        age += world.timestep
      }
      bodies.forEach((b, i) => display(i, b.translation(), b.rotation()))
      if (
        (age > 0.65 &&
          bodies.every(
            (b) => b.isSleeping() || (speed(b.linvel()) < 0.025 && speed(b.angvel()) < 0.025),
          )) ||
        age > 7
      ) {
        age = -1
        done(bodies.map((b) => outcome(b.rotation())))
      }
    },
  }
}
