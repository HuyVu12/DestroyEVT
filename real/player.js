// First-person body: where you look, how you walk. Collisions are done by World.movePlayer.
import { EYE } from './destruction.js';

const WALK = 3.4, RUN = 6.5, CROUCH = 1.6, JUMP = 4.4, GRAVITY = 12, EDGE = 110;
const GRIP = 14, AIR = 3; // how fast the feet reach the wanted speed, on the ground and in the air (1/s)
const COYOTE = 0.1, EARLY = 0.13; // a jump still counts this long after leaving an edge, or this long before landing
const MOVE_KEYS = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight', 'ShiftLeft', 'ShiftRight', 'Space', 'KeyC'];

export class Player {
  constructor(camera) {
    this.camera = camera;
    camera.rotation.order = 'YXZ';
    this.keys = new Set();
    this.stick = { x: 0, y: 0 }; // touch joystick, -1..1
    this.yaw = this.pitch = this.fall = 0;
    this.vx = this.vz = 0;
    this.height = EYE;
    this.airborne = 0;
    this.wantJump = 9;
    this.dip = 0; // knees bending after a landing
    this.stride = 0;
    this.running = false;
    this.moving = 0;
    this.onStep = this.onLand = () => {};
    addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || !MOVE_KEYS.includes(e.code)) return;
      e.preventDefault(); // Space and arrows would otherwise press buttons or scroll
      if (e.code === 'Space' && !e.repeat) this.jump();
      this.keys.add(e.code);
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());
  }

  spawn(world, { x, z, aimY, aimX = 0, aimZ = 0 }) {
    world.spawnPlayer(x, z);
    this.fall = this.vx = this.vz = this.dip = 0;
    this.airborne = 0;
    this.wantJump = 9;
    this.camera.position.set(x, 0.9 + EYE, z);
    this.lookAt(aimX, aimY, aimZ);
  }

  lookAt(x, y, z) {
    const p = this.camera.position;
    this.yaw = Math.atan2(p.x - x, p.z - z);
    this.pitch = Math.atan2(y - p.y, Math.hypot(x - p.x, z - p.z));
    this.camera.rotation.set(this.pitch, this.yaw, 0);
  }

  look(dx, dy) {
    this.yaw -= dx;
    this.pitch = Math.max(-1.45, Math.min(1.45, this.pitch - dy));
  }

  jump() {
    this.wantJump = 0;
  }

  update(dt, world) {
    const down = (...codes) => codes.some((c) => this.keys.has(c));
    let side = this.stick.x + (down('KeyD', 'ArrowRight') ? 1 : 0) - (down('KeyA', 'ArrowLeft') ? 1 : 0);
    let ahead = -this.stick.y + (down('KeyW', 'ArrowUp') ? 1 : 0) - (down('KeyS', 'ArrowDown') ? 1 : 0);
    const length = Math.hypot(side, ahead);
    if (length > 1) { side /= length; ahead /= length; }
    const crouching = down('KeyC');
    // pushing the joystick all the way out runs; nobody runs backwards
    this.running = !crouching && ahead > 0.2 && (down('ShiftLeft', 'ShiftRight') || Math.hypot(this.stick.x, this.stick.y) > 0.95);
    const speed = crouching ? CROUCH : this.running ? RUN : WALK;

    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw), ground = this.airborne === 0;
    const k = 1 - Math.exp(-dt * (ground ? GRIP : AIR));
    this.vx += ((side * cos - ahead * sin) * speed - this.vx) * k;
    this.vz += ((-side * sin - ahead * cos) * speed - this.vz) * k;

    this.wantJump += dt;
    if (this.wantJump < EARLY && this.airborne < COYOTE) {
      this.fall = JUMP;
      this.wantJump = 9;
      this.airborne = COYOTE;
    }
    this.fall -= GRAVITY * dt;

    const was = world.player.translation();
    const at = world.movePlayer({ x: this.vx * dt, y: this.fall * dt, z: this.vz * dt });
    // a wall takes the speed away, so you do not stick to it or shoot off its end
    if (dt > 0) {
      const rx = (at.x - was.x) / dt, rz = (at.z - was.z) / dt;
      if (Math.abs(rx) < Math.abs(this.vx) * 0.5) this.vx = rx;
      if (Math.abs(rz) < Math.abs(this.vz) * 0.5) this.vz = rz;
    }
    if (at.grounded && this.fall <= 0) {
      if (this.airborne > 0.15) { this.dip = Math.min(0.16, -this.fall * 0.022); this.onLand(-this.fall); }
      this.airborne = 0;
      this.fall = -1;
    } else this.airborne += dt;
    if (this.fall > 0 && at.y - was.y < this.fall * dt * 0.2) this.fall = 0; // bumped the ceiling

    const far = Math.hypot(at.x, at.z);
    if (far > EDGE || at.y < -3) {
      const s = Math.min(1, EDGE / far);
      world.player.setTranslation({ x: at.x * s, y: Math.max(at.y, 0.9), z: at.z * s });
    }
    const pace = Math.hypot(this.vx, this.vz);
    this.moving = this.airborne === 0 ? pace / WALK : 0;
    const before = Math.floor(this.stride);
    if (this.airborne === 0) this.stride += (pace * dt) / (this.running ? 1.15 : 0.75); // metres per step
    if (Math.floor(this.stride) !== before && pace > 1) this.onStep(this.running);

    this.dip *= Math.exp(-dt * 9);
    this.height += ((crouching ? 0.15 : EYE) - this.height) * (1 - Math.exp(-dt * 12));
    this.camera.position.set(at.x, at.y + this.height - this.dip, at.z);
    this.camera.rotation.set(this.pitch, this.yaw, 0);
  }
}
