// First-person body: where you look, how you walk and climb. Collisions are done by World.movePlayer.
import { EYE } from './destruction.js';

const WALK = 3.4, RUN = 6.5, CROUCH = 1.6, JUMP = 4.4, GRAVITY = 12, EDGE = 110;
const GRIP = 14, AIR = 3; // how fast the feet reach the wanted speed, on the ground and in the air (1/s)
const COYOTE = 0.1, EARLY = 0.13; // a jump still counts this long after leaving an edge, or this long before landing
const CLIMB = 2.5, STAND = 0.5, CENTRE = 0.85; // ladder speed (m/s); the body stands this far in front of the ladder; the capsule centre is this far above the feet
const MOVE_KEYS = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight', 'ShiftLeft', 'ShiftRight', 'Space', 'KeyC'];
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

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
    this.ladder = null; // the ladder being climbed, see World.ladders
    this.feet = 0; // height of the feet on the ladder
    this.lat = 0; // sideways place on the ladder, from its middle
    this.climbV = 0; // climbing speed, eased
    this.noGrab = 0; // no new grab for a moment after letting go of one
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
    this.ladder = null;
    this.noGrab = 0;
    this.camera.position.set(x, world.player.translation().y + EYE, z);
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

  held(...codes) {
    return codes.some((c) => this.keys.has(c));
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

    this.noGrab = Math.max(0, this.noGrab - dt);
    this.wantJump += dt;
    const pressed = this.wantJump <= dt + 1e-9; // Space went down this frame
    if (!this.ladder && !this.noGrab && (ahead > 0.3 || pressed)) this.grab(world, ahead, pressed);

    let at = this.ladder ? this.climb(dt, world, side, ahead, crouching) : null;
    if (!at) at = this.walk(dt, world, side, ahead, crouching, speed);

    const far = Math.hypot(at.x, at.z);
    if (far > EDGE || at.y < -3) {
      const s = Math.min(1, EDGE / far);
      world.player.setTranslation({ x: at.x * s, y: Math.max(at.y, 0.9), z: at.z * s });
    }
    const pace = Math.hypot(this.vx, this.vz);
    this.moving = this.airborne === 0 && !this.ladder ? pace / WALK : 0;
    const before = Math.floor(this.stride);
    if (this.airborne === 0 && !this.ladder) this.stride += (pace * dt) / (this.running ? 1.15 : 0.75); // metres per step
    if (Math.floor(this.stride) !== before && pace > 1) this.onStep(this.running);

    this.dip *= Math.exp(-dt * 9);
    this.height += ((crouching ? 0.15 : EYE) - this.height) * (1 - Math.exp(-dt * 12));
    // on stairs the body goes up a step at a time; the eyes glide
    const glide = this.airborne === 0 && !this.ladder && Math.abs(at.y - (this.eyeY ?? at.y)) < 0.5;
    this.eyeY = glide ? this.eyeY + (at.y - this.eyeY) * (1 - Math.exp(-dt * 16)) : at.y;
    this.camera.position.set(at.x, this.eyeY + this.height - this.dip, at.z);
    this.camera.rotation.set(this.pitch, this.yaw, 0);
  }

  /** Walking, falling and jumping: the body is moved by the world, which stops it at walls and floors. */
  walk(dt, world, side, ahead, crouching, speed) {
    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw), ground = this.airborne === 0;
    const k = 1 - Math.exp(-dt * (ground ? GRIP : AIR));
    this.vx += ((side * cos - ahead * sin) * speed - this.vx) * k;
    this.vz += ((-side * sin - ahead * cos) * speed - this.vz) * k;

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
      // (judged against what was really asked for: water slows the step, and a steep bank takes some of it)
      const lost = 0.3 * (world.wadeSlow ?? 1);
      if (Math.abs(rx) < Math.abs(this.vx) * lost) this.vx = rx;
      if (Math.abs(rz) < Math.abs(this.vz) * lost) this.vz = rz;
    }
    if (at.grounded && this.fall <= 0) {
      if (this.airborne > 0.15) { this.dip = Math.min(0.16, -this.fall * 0.022); this.onLand(-this.fall); }
      this.airborne = 0;
      this.fall = -1;
    } else this.airborne += dt;
    if (this.fall > 0 && at.y - was.y < this.fall * dt * 0.2) this.fall = 0; // bumped the ceiling
    return at;
  }

  /** Take hold of a ladder that is close in front of you, when you push towards it (or jump) while facing it. */
  grab(world, ahead, pressed) {
    if (!(ahead > 0.3 || pressed)) return;
    const p = world.player.translation(), feet = p.y - CENTRE;
    for (const L of world.ladders) {
      if (!world.ladderOk(L)) continue;
      const sn = Math.sin(L.yaw), cs = Math.cos(L.yaw), dx = p.x - L.x, dz = p.z - L.z;
      const n = dx * sn + dz * cs, s = dx * cs - dz * sn; // in front of the ladder, and along it
      if (n < 0 || n > 1.1 || Math.abs(s) > 0.6 || feet < L.bottom - 1 || feet > L.top - 0.5) continue;
      if (Math.cos(this.yaw - L.yaw) < 0.5) continue; // you have to face it
      if (L.owner && !L.owner.awake) world.rouse(L.owner); // a sleeping building wakes before you touch it
      this.ladder = L;
      this.feet = feet;
      this.lat = clamp(s, -0.35, 0.35);
      this.climbV = 0;
      this.fall = this.vx = this.vz = 0;
      this.airborne = 0;
      this.wantJump = 9;
      return;
    }
  }

  /** Let go of the ladder: the body is free again, the next grab waits a moment. */
  leave() {
    this.ladder = null;
    this.climbV = 0;
    this.fall = 0;
    this.airborne = 0;
    this.noGrab = 0.6;
  }

  /** On a ladder: no gravity, the body moves with the rungs. Returns where it is, or null once it has let go. */
  climb(dt, world, side, ahead, crouching) {
    const L = this.ladder, sn = Math.sin(L.yaw), cs = Math.cos(L.yaw);
    this.wantJump = 9;
    if (!world.ladderOk(L)) { this.leave(); return null; } // what held it has come loose
    if (this.held('Space') && ahead < -0.2) { // jump away from the ladder
      this.leave();
      this.vx = sn * 3;
      this.vz = cs * 3;
      this.fall = JUMP * 0.7;
      this.airborne = 0.05;
      return null;
    }
    const lookDown = this.pitch < -0.3;
    const up = (ahead > 0.2 && !lookDown) || this.held('Space');
    const back = ahead < -0.2 || crouching || (ahead > 0.2 && lookDown);
    const dir = up === back ? 0 : up ? 1 : -1;
    this.climbV += (dir * CLIMB - this.climbV) * (1 - Math.exp(-dt * 10));
    this.feet += this.climbV * dt;
    this.lat = clamp(this.lat + side * dt * 1.2, -0.35, 0.35);
    if (this.feet >= L.top) { this.leave(); return null; } // up on the landing: walk on from there
    if (dir < 0 && this.feet < L.bottom - 0.5) { this.leave(); return null; } // off the bottom rung
    this.vx = this.vz = 0;
    const x = L.x + cs * this.lat + sn * STAND, z = L.z - sn * this.lat + cs * STAND, y = this.feet + CENTRE;
    world.player.setTranslation({ x, y, z });
    return { x, y, z, grounded: false };
  }
}
