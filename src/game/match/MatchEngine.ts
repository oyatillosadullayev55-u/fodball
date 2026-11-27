/**
 * 11×11 o'yin dvigateli. DOM va Three.js'dan mustaqil: faqat holat va qoidalar.
 * Render qatlami holatni o'qiydi, ovoz/HUD esa `on()` hodisalariga obuna bo'ladi.
 */
import { clamp, dist3, flatDist, length3, minBy, vec3, type Vec3 } from '../../core/math';
import type { Rng } from '../../core/rng';
import { FORMATIONS } from '../../state/formations';
import {
  bestPassTarget,
  carrierSteering,
  chaseOrder,
  keeperSteering,
  nearestOpponentDistance,
  outfieldSteering,
  type AiView,
  type Steering,
} from './ai';
import { BALL, DIFFICULTY, PITCH, USER_KEEPER, type DifficultyProfile } from './constants';
import { ballisticVelocity, containInNet, groundPassVelocity, stepFreeBall } from './physics';
import {
  attackDir,
  opponentOf,
  type Ball,
  type Commentary,
  type DeadBall,
  type MatchEvent,
  type MatchOptions,
  type MatchPlayer,
  type MatchStats,
  type MoveInput,
  type Phase,
  type RestartKind,
  type Shot,
  type TeamId,
  type TeamSetup,
} from './types';

const KICKOFF_DELAY = 1.4;
const GOAL_DELAY = 3.2;
const HALFTIME_DELAY = 2.6;

const RESTART_LABEL: Record<RestartKind, string> = {
  throwIn: 'Throw-in',
  corner: 'Corner kick',
  goalKick: 'Goal kick',
  freeKick: 'Free kick',
  penalty: 'PENALTY!',
};

export class MatchEngine {
  readonly players: MatchPlayer[] = [];
  readonly ball: Ball = { pos: vec3(0, BALL.radius, 0), vel: vec3() };
  readonly score: [number, number] = [0, 0];
  readonly stats: MatchStats = {
    shots: [0, 0],
    onTarget: [0, 0],
    saves: [0, 0],
    tackles: [0, 0],
    fouls: [0, 0],
    corners: [0, 0],
    possession: [0, 0],
  };
  readonly commentary: Commentary[] = [];
  readonly matchLength: number;
  /** Foydalanuvchi jamoasining golli uzatmalari. */
  assists = 0;

  phase: Phase = 'kickoff';
  phaseTimer = KICKOFF_DELAY;
  time = 0;
  elapsed = 0;
  secondHalf = false;

  owner: MatchPlayer | null = null;
  deadBall: DeadBall | null = null;
  controlled!: MatchPlayer;
  passTarget: MatchPlayer | null = null;
  lastGoal: { team: TeamId; scorer: string; assist: string | null; ownGoal: boolean } | null = null;

  stamina = 1;
  charging = false;
  charge = 0;

  private input: MoveInput = { x: 0, z: 0, sprint: false };
  private receiver: MatchPlayer | null = null;
  private lastTouch: MatchPlayer | null = null;
  private previousTouch: MatchPlayer | null = null;
  private shot: Shot | null = null;
  private kickLock: { player: MatchPlayer; time: number } | null = null;
  private protectTimer = 0;
  private holdTime = 0;
  private decisionTimer = 0;
  private tackleCooldown = 0;
  private tackleResolved = true;
  private skillTimer = 0;
  private skillDir = vec3();
  private manualSwitchTimer = 0;
  private kickoffTeam: TeamId = 0;
  private commentaryId = 0;
  private readonly rng: Rng;
  private readonly profile: DifficultyProfile;
  private readonly listeners = new Set<(e: MatchEvent) => void>();

  constructor(options: MatchOptions) {
    this.rng = options.rng ?? Math.random;
    this.profile = DIFFICULTY[options.difficulty];
    this.matchLength = options.matchLength;
    this.spawn(0, options.home);
    this.spawn(1, options.away);
    this.kickoff(0);
  }

  // ---------------------------------------------------------------------------
  // Ochiq API
  // ---------------------------------------------------------------------------

  on(listener: (e: MatchEvent) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** O'yin soati: 0..90 daqiqa (soniyalar bilan). */
  get clock(): { minute: number; second: number } {
    const total = clamp(this.elapsed / this.matchLength, 0, 1) * 90 * 60;
    return { minute: Math.floor(total / 60), second: Math.floor(total % 60) };
  }

  get userHasBall(): boolean {
    return this.owner?.team === 0;
  }

  get isSkilling(): boolean {
    return this.skillTimer > 0;
  }

  possessionPercent(team: TeamId): number {
    const [a, b] = this.stats.possession;
    if (a + b <= 0) return 50;
    const home = Math.round((a / (a + b)) * 100);
    return team === 0 ? home : 100 - home;
  }

  setInput(input: MoveInput): void {
    const mag = Math.hypot(input.x, input.z);
    const k = mag > 1 ? 1 / mag : 1;
    this.input = { x: input.x * k, z: input.z * k, sprint: input.sprint };
  }

  pass(): void {
    const me = this.userCarrier();
    if (!me) return;
    const target = bestPassTarget(this.view(), me, this.input);
    if (target) this.passTo(me, target);
  }

  longPass(): void {
    const me = this.userCarrier();
    if (!me) return;
    const target =
      bestPassTarget(this.view(), me, this.input, true) ??
      bestPassTarget(this.view(), me, this.input);
    if (target) this.lobTo(me, target);
  }

  startCharge(): void {
    if (!this.userCarrier() || this.charging) return;
    this.charging = true;
    this.charge = 0;
  }

  releaseShot(): void {
    if (!this.charging) return;
    const charge = this.charge;
    this.cancelCharge();
    const me = this.userCarrier();
    if (me) this.shootFrom(me, 0.35 + 0.65 * charge);
  }

  cancelCharge(): void {
    this.charging = false;
    this.charge = 0;
  }

  tackle(): void {
    const me = this.controlled;
    if (this.phase !== 'playing' || this.owner?.team === 0 || this.deadBall) return;
    if (this.tackleCooldown > 0 || me.isKeeper) return;
    me.tackleTimer = 0.42;
    this.tackleCooldown = 1.1;
    this.tackleResolved = false;
  }

  skillMove(): void {
    const me = this.userCarrier();
    if (!me || this.deadBall || this.skillTimer > 0 || this.stamina < 0.2) return;
    const mag = Math.hypot(this.input.x, this.input.z);
    this.skillDir =
      mag > 0.2
        ? vec3(this.input.x / mag, 0, this.input.z / mag)
        : vec3(Math.sin(me.facing), 0, Math.cos(me.facing));
    this.skillTimer = 0.4;
    this.stamina -= 0.2;
    this.say('Skill move!', 0);
  }

  switchPlayer(): void {
    if (this.phase !== 'playing' || this.owner?.team === 0) return;
    const next = chaseOrder(this.view(), 0).find((p) => p !== this.controlled);
    if (!next) return;
    this.controlled = next;
    this.receiver = null;
    this.manualSwitchTimer = 1.6;
  }

  step(dt: number): void {
    dt = clamp(dt, 0, 0.05);
    if (dt === 0 || this.phase === 'fulltime') return;
    this.time += dt;
    this.stepTimers(dt);

    if (this.phase === 'kickoff') {
      this.phaseTimer -= dt;
      if (this.phaseTimer <= 0) this.beginPlay();
      return;
    }
    if (this.phase === 'goal') {
      this.stepCelebration(dt * 0.5);
      this.phaseTimer -= dt;
      if (this.phaseTimer <= 0) this.kickoff(opponentOf(this.lastGoal!.team));
      return;
    }
    if (this.phase === 'halftime') {
      this.phaseTimer -= dt;
      if (this.phaseTimer <= 0) this.kickoff(1);
      return;
    }

    this.elapsed += dt;
    if (this.elapsed >= this.matchLength) {
      this.finish();
      return;
    }
    if (!this.secondHalf && this.elapsed >= this.matchLength / 2) {
      this.secondHalf = true;
      this.phase = 'halftime';
      this.phaseTimer = HALFTIME_DELAY;
      this.cancelCharge();
      this.say('Half time', -1);
      this.emit({ type: 'whistle', kind: 'half' });
      return;
    }

    if (this.owner) this.stats.possession[this.owner.team] += dt;
    this.stepStamina(dt);
    this.resolveTackle();
    this.thinkCarrier(dt);
    this.stepPlayers(dt);
    this.stepBall(dt);
    if (this.checkBounds()) return;
    this.resolvePossession(dt);
    this.selectControlled();
    this.passTarget =
      this.owner?.team === 0 ? bestPassTarget(this.view(), this.owner, this.input) : null;
  }

  // ---------------------------------------------------------------------------
  // Tuzilish va fazalar
  // ---------------------------------------------------------------------------

  private spawn(team: TeamId, setup: TeamSetup): void {
    if (setup.players.length !== 11) throw new Error('Jamoada aynan 11 o‘yinchi bo‘lishi shart');
    const dir = attackDir(team);
    const slots = FORMATIONS[setup.formation];
    setup.players.forEach((info, index) => {
      const slot = slots[index]!;
      const x = index === 0 ? -48 : -slot.y * 36 - 13;
      // +x ga hujum qilayotgan jamoaning o'ng qanoti +z tomonda.
      const home = vec3(x * dir, 0, slot.x * 31 * dir);
      this.players.push({
        team,
        index,
        info,
        isKeeper: index === 0,
        home,
        pos: { ...home },
        vel: vec3(),
        facing: dir > 0 ? Math.PI / 2 : -Math.PI / 2,
        stride: 0,
        kickTimer: 0,
        tackleTimer: 0,
        diveDir: 0,
        diveTimer: 0,
      });
    });
  }

  private kickoff(team: TeamId): void {
    this.kickoffTeam = team;
    for (const p of this.players) {
      const dir = attackDir(p.team);
      // Boshlanishda hamma o'z yarmida turadi.
      const x = Math.min(p.home.x * dir, -1.5) * dir;
      p.pos = vec3(p.isKeeper ? p.home.x : x, 0, p.home.z);
      p.vel = vec3();
      p.facing = dir > 0 ? Math.PI / 2 : -Math.PI / 2;
      p.kickTimer = p.tackleTimer = p.diveTimer = p.diveDir = 0;
    }
    const taker = this.kickoffTaker(team);
    taker.pos = vec3(-attackDir(team) * 0.6, 0, 0);
    this.ball.pos = vec3(0, BALL.radius, 0);
    this.ball.vel = vec3();
    this.resetPlayState();
    this.controlled = team === 0 ? taker : this.kickoffTaker(0);
    this.phase = 'kickoff';
    this.phaseTimer = KICKOFF_DELAY;
  }

  private kickoffTaker(team: TeamId): MatchPlayer {
    const dir = attackDir(team);
    return minBy(
      this.players.filter((p) => p.team === team && !p.isKeeper),
      (p) => -(p.home.x * dir) * 100 + Math.abs(p.home.z),
    )!;
  }

  private resetPlayState(): void {
    this.owner = null;
    this.deadBall = null;
    this.receiver = null;
    this.lastTouch = null;
    this.previousTouch = null;
    this.shot = null;
    this.kickLock = null;
    this.passTarget = null;
    this.skillTimer = 0;
    this.manualSwitchTimer = 0;
    this.tackleResolved = true;
    this.cancelCharge();
  }

  private beginPlay(): void {
    this.phase = 'playing';
    this.gainPossession(this.kickoffTaker(this.kickoffTeam));
    this.emit({ type: 'whistle', kind: 'start' });
  }

  private finish(): void {
    this.elapsed = this.matchLength;
    this.phase = 'fulltime';
    this.cancelCharge();
    this.say('Full time', -1);
    this.emit({ type: 'whistle', kind: 'full' });
  }

  // ---------------------------------------------------------------------------
  // Taymerlar va o'yinchilar
  // ---------------------------------------------------------------------------

  private stepTimers(dt: number): void {
    for (const c of this.commentary) c.age += dt;
    for (const p of this.players) {
      p.kickTimer = Math.max(0, p.kickTimer - dt);
      p.tackleTimer = Math.max(0, p.tackleTimer - dt);
      p.diveTimer = Math.max(0, p.diveTimer - dt);
    }
    this.tackleCooldown = Math.max(0, this.tackleCooldown - dt);
    this.manualSwitchTimer = Math.max(0, this.manualSwitchTimer - dt);
    this.protectTimer = Math.max(0, this.protectTimer - dt);
    this.skillTimer = Math.max(0, this.skillTimer - dt);
    if (this.shot) this.shot.age += dt;
    if (this.deadBall) this.deadBall.age += dt;
    if (this.kickLock) {
      this.kickLock.time -= dt;
      if (this.kickLock.time <= 0) this.kickLock = null;
    }
    if (this.charging) this.charge = clamp(this.charge + dt * 1.25, 0, 1);
  }

  private stepStamina(dt: number): void {
    const running = this.input.sprint && Math.hypot(this.input.x, this.input.z) > 0.1;
    this.stamina = clamp(this.stamina + (running ? -0.14 : 0.09) * dt, 0, 1);
  }

  private view(): AiView {
    return {
      players: this.players,
      ball: this.ball,
      owner: this.owner,
      receiver: this.receiver,
      time: this.time,
    };
  }

  private topSpeed(p: MatchPlayer): number {
    const base = 5.6 + ((p.info.pace - 60) / 40) * 2.4;
    return p.team === 1 ? base * this.profile.speed : base;
  }

  private stepPlayers(dt: number): void {
    const view = this.view();
    const orders = [chaseOrder(view, 0), chaseOrder(view, 1)] as const;
    const mag = Math.hypot(this.input.x, this.input.z);

    for (const p of this.players) {
      if (this.deadBall?.taker === p) {
        // To'p o'lik: ijrochi joyida, faqat yo'nalishini tanlaydi.
        p.vel = vec3();
        if (p === this.controlled && p.team === 0 && mag > 0.2) {
          p.facing = Math.atan2(this.input.x, this.input.z);
        }
        continue;
      }
      if (p === this.controlled) {
        if (this.stepControlled(p, mag, dt)) continue;
      }
      let steering: Steering;
      if (p === this.owner) {
        steering = p.isKeeper ? { target: p.pos, speed: 0 } : carrierSteering(view, p);
      } else if (p.isKeeper) {
        steering = this.keeperPlan(p, view);
      } else {
        steering = outfieldSteering(view, p, orders[p.team]);
      }
      this.moveToward(p, steering, dt);
    }
    this.separate();
    for (const p of this.players) {
      p.pos.x = clamp(p.pos.x, -PITCH.halfLength - 1.5, PITCH.halfLength + 1.5);
      p.pos.z = clamp(p.pos.z, -PITCH.halfWidth - 1.5, PITCH.halfWidth + 1.5);
      p.stride += Math.hypot(p.vel.x, p.vel.z) * dt * 1.9;
    }
  }

  /** Foydalanuvchi boshqaruvi. `false` — bu qadamda AI harakatlantirsin. */
  private stepControlled(p: MatchPlayer, mag: number, dt: number): boolean {
    let vx = 0;
    let vz = 0;
    if (this.skillTimer > 0 && p === this.owner) {
      vx = this.skillDir.x * this.topSpeed(p) * 1.55;
      vz = this.skillDir.z * this.topSpeed(p) * 1.55;
    } else if (p.tackleTimer > 0) {
      const aim = this.owner?.team === 1 ? this.owner.pos : this.ball.pos;
      const d = flatDist(aim, p.pos);
      if (d > 0.05) {
        vx = ((aim.x - p.pos.x) / d) * this.topSpeed(p) * 1.6;
        vz = ((aim.z - p.pos.z) / d) * this.topSpeed(p) * 1.6;
      }
    } else if (mag > 0.08) {
      const sprinting = this.input.sprint && this.stamina > 0.04;
      const speed = this.topSpeed(p) * (sprinting ? 1.38 : 1) * (p === this.owner ? 0.92 : 1);
      const k = 1 - Math.exp(-14 * dt);
      vx = p.vel.x + (this.input.x * speed - p.vel.x) * k;
      vz = p.vel.z + (this.input.z * speed - p.vel.z) * k;
    } else if (!this.owner && p === this.receiver) {
      // Pas qabul qiluvchi boshqaruvsiz qolsa, o'zi to'pga chiqadi.
      return false;
    }
    p.vel = vec3(vx, 0, vz);
    if (Math.hypot(vx, vz) > 0.4) p.facing = Math.atan2(vx, vz);
    p.pos.x += vx * dt;
    p.pos.z += vz * dt;
    return true;
  }

  private moveToward(p: MatchPlayer, steering: Steering, dt: number): void {
    const dx = steering.target.x - p.pos.x;
    const dz = steering.target.z - p.pos.z;
    const d = Math.hypot(dx, dz);
    let speed = this.topSpeed(p) * steering.speed;
    if (p.isKeeper && p.diveTimer > 0) speed = 7.2;
    // Nishonga yaqinlashganda sekinlashadi.
    speed *= clamp(d / 1.5, 0, 1);
    const wantX = d > 0.15 ? (dx / d) * speed : 0;
    const wantZ = d > 0.15 ? (dz / d) * speed : 0;
    const k = 1 - Math.exp(-(p.diveTimer > 0 ? 20 : 7) * dt);
    p.vel.x += (wantX - p.vel.x) * k;
    p.vel.z += (wantZ - p.vel.z) * k;
    p.pos.x += p.vel.x * dt;
    p.pos.z += p.vel.z * dt;
    if (Math.hypot(p.vel.x, p.vel.z) > 0.6) p.facing = Math.atan2(p.vel.x, p.vel.z);
    else if (p !== this.owner) {
      p.facing = Math.atan2(this.ball.pos.x - p.pos.x, this.ball.pos.z - p.pos.z);
    }
  }

  /** O'yinchilar bir-birining ichiga kirib ketmasligi uchun. */
  private separate(): void {
    const min = 0.8;
    for (let i = 0; i < this.players.length; i++) {
      const a = this.players[i]!;
      for (let j = i + 1; j < this.players.length; j++) {
        const b = this.players[j]!;
        const dx = b.pos.x - a.pos.x;
        const dz = b.pos.z - a.pos.z;
        const d = Math.hypot(dx, dz);
        if (d >= min || d === 0) continue;
        const push = (min - d) / 2 / d;
        a.pos.x -= dx * push;
        a.pos.z -= dz * push;
        b.pos.x += dx * push;
        b.pos.z += dz * push;
      }
    }
  }

  private keeperPlan(p: MatchPlayer, view: AiView): Steering {
    const shot = this.shot;
    const reaction = p.team === 1 ? this.profile.keeperReaction : USER_KEEPER.reaction;
    if (shot && shot.team !== p.team && !this.owner && shot.age > reaction) {
      const vx = this.ball.vel.x;
      const eta = Math.abs(vx) > 1 ? (p.pos.x - this.ball.pos.x) / vx : -1;
      if (eta > 0 && eta < 1.5) {
        const z = clamp(
          this.ball.pos.z + this.ball.vel.z * eta,
          -PITCH.goalHalfWidth,
          PITCH.goalHalfWidth,
        );
        if (p.diveTimer === 0 && Math.abs(z - p.pos.z) > 0.9 && eta < 0.6) {
          p.diveDir = Math.sign(z - p.pos.z);
          p.diveTimer = 0.9;
        }
        return { target: vec3(p.pos.x, 0, z), speed: 1 };
      }
    }
    return keeperSteering(view, p);
  }

  // ---------------------------------------------------------------------------
  // To'p egasining qarorlari
  // ---------------------------------------------------------------------------

  private thinkCarrier(dt: number): void {
    const p = this.owner;
    if (!p) return;
    this.holdTime += dt;

    if (this.deadBall) {
      // AI tezroq o'ynaydi; foydalanuvchiga 6 soniya beriladi.
      const limit = p.team === 1 ? 1.2 : 6;
      if (this.deadBall.age >= limit) this.takeDeadBall(p);
      return;
    }
    if (p.isKeeper) {
      if (this.holdTime > (p.team === 1 ? 1.3 : 3.5)) {
        const target = bestPassTarget(this.view(), p);
        if (target) {
          if (flatDist(p.pos, target.pos) > 30) this.lobTo(p, target);
          else this.passTo(p, target);
        }
      }
      return;
    }
    if (p.team === 0) return;

    this.decisionTimer -= dt;
    if (this.decisionTimer > 0) return;
    this.decisionTimer = 0.22;

    const goalX = attackDir(p.team) * PITCH.halfLength;
    const range = Math.hypot(goalX - p.pos.x, p.pos.z);
    if (range < 27 && this.rng() < (range < 16 ? 0.75 : 0.26)) {
      this.shootFrom(p, 0.55 + this.rng() * 0.4);
      return;
    }
    if (this.holdTime < 0.6) return;
    const pressed = nearestOpponentDistance(this.view(), p) < 3.5;
    if (this.rng() < (pressed ? 0.55 : 0.1)) {
      const long = this.rng() < 0.15;
      const target = bestPassTarget(this.view(), p, { x: 0, z: 0 }, long);
      if (target) {
        if (long) this.lobTo(p, target);
        else this.passTo(p, target);
      }
    }
  }

  private takeDeadBall(p: MatchPlayer): void {
    const kind = this.deadBall?.kind;
    if (kind === 'penalty') {
      this.shootFrom(p, 0.8);
      return;
    }
    const long = kind === 'corner' || (kind === 'goalKick' && this.rng() < 0.5);
    const target =
      bestPassTarget(this.view(), p, { x: 0, z: 0 }, long) ?? bestPassTarget(this.view(), p);
    if (!target) return;
    if (long) this.lobTo(p, target);
    else this.passTo(p, target);
  }

  private userCarrier(): MatchPlayer | null {
    return this.phase === 'playing' && this.owner?.team === 0 ? this.owner : null;
  }

  // ---------------------------------------------------------------------------
  // Zarba va pas
  // ---------------------------------------------------------------------------

  private release(from: MatchPlayer, velocity: Vec3, strength: number): void {
    this.ball.vel = velocity;
    this.owner = null;
    this.deadBall = null;
    this.shot = null;
    this.skillTimer = 0;
    this.kickLock = { player: from, time: 0.45 };
    from.kickTimer = 0.35;
    from.facing = Math.atan2(velocity.x, velocity.z);
    this.cancelCharge();
    this.emit({ type: 'kick', strength });
  }

  private spread(p: MatchPlayer): number {
    return ((100 - p.info.passing) / 100) * 0.22 * (this.rng() * 2 - 1);
  }

  private passTo(from: MatchPlayer, to: MatchPlayer): void {
    const d = flatDist(from.pos, to.pos);
    const lead = d / 17;
    const aim = vec3(to.pos.x + to.vel.x * lead * 0.7, BALL.radius, to.pos.z + to.vel.z * lead * 0.7);
    const v = groundPassVelocity(this.ball.pos, aim);
    const angle = this.spread(from);
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    this.release(from, vec3(v.x * cos - v.z * sin, 0, v.x * sin + v.z * cos), 0.35);
    this.receiver = to;
    if (from.team === 0) this.controlled = to;
  }

  private lobTo(from: MatchPlayer, to: MatchPlayer): void {
    const time = clamp(flatDist(from.pos, to.pos) / 17, 0.8, 2.2);
    const error = this.spread(from) * 12;
    const aim = vec3(to.pos.x + to.vel.x * time * 0.7 + error, BALL.radius, to.pos.z + to.vel.z * time * 0.7 + error);
    this.release(from, ballisticVelocity(this.ball.pos, aim, time), 0.65);
    this.receiver = to;
    if (from.team === 0) this.controlled = to;
    this.say(`Long ball to ${to.info.name}`, from.team);
  }

  private shootFrom(p: MatchPlayer, power: number): void {
    const goalX = attackDir(p.team) * (PITCH.halfLength + 0.4);
    const dist = Math.hypot(goalX - p.pos.x, p.pos.z);
    const user = p.team === 0;
    // Burchak: foydalanuvchida joystik tanlaydi, aks holda tasodifiy.
    const aimed = user && Math.abs(this.input.z) > 0.25;
    const corner = aimed ? Math.sign(this.input.z) : this.rng() < 0.5 ? -1 : 1;
    const skill = (100 - p.info.shooting) / 100;
    const sloppiness =
      (user ? (1 - power) * 1.6 + Math.max(0, power - 0.9) * 8 : this.profile.shotError) +
      skill * 2 +
      Math.max(0, dist - 18) * 0.07;
    const z = corner * (2.1 + this.rng() * 1.2) + (this.rng() * 2 - 1) * sloppiness;
    const y = clamp(0.25 + power * 1.4 + (this.rng() - 0.35) * sloppiness * 0.8, 0.15, 3.4);
    const speed = clamp(15 + p.info.shooting / 14 + power * 11, 18, 33);
    const target = vec3(goalX, y, z);
    const time = Math.max(0.15, dist3(this.ball.pos, target) / speed);
    this.release(p, ballisticVelocity(this.ball.pos, target, time), power);
    this.shot = { team: p.team, age: 0, keeperTried: false };
    this.receiver = null;
    this.stats.shots[p.team]++;
    this.say(power > 0.88 ? `Thunderous strike from ${p.info.name}!` : `${p.info.name} shoots!`, p.team);
  }

  // ---------------------------------------------------------------------------
  // Tackle va egalik
  // ---------------------------------------------------------------------------

  private resolveTackle(): void {
    if (this.tackleResolved) return;
    const me = this.controlled;
    const carrier = this.owner;
    if (me.tackleTimer === 0 || (carrier && carrier.team === 0)) {
      this.tackleResolved = true;
      return;
    }
    if (!carrier || carrier.isKeeper || this.deadBall) return;
    if (flatDist(me.pos, carrier.pos) > 1.35) return;
    this.tackleResolved = true;

    // Orqadan kirish faul ehtimolini oshiradi.
    const behind =
      Math.sin(carrier.facing) * (carrier.pos.x - me.pos.x) +
        Math.cos(carrier.facing) * (carrier.pos.z - me.pos.z) >
      0.5;
    if (this.rng() < (behind ? 0.32 : 0.09)) {
      this.foul(me, carrier);
      return;
    }
    const chance = clamp(0.72 + (me.info.defending - carrier.info.pace) / 200, 0.35, 0.92);
    const success = this.rng() < chance;
    if (success) {
      this.stats.tackles[0]++;
      this.gainPossession(me);
      this.say(`Ball won by ${me.info.name}!`, 0);
    } else {
      this.say('Tackle missed', -1);
    }
    this.emit({ type: 'tackle', success });
  }

  private foul(offender: MatchPlayer, victim: MatchPlayer): void {
    this.stats.fouls[offender.team]++;
    offender.tackleTimer = 0;
    const goalX = attackDir(victim.team) * PITCH.halfLength;
    const inBox =
      Math.abs(goalX - victim.pos.x) < PITCH.boxDepth &&
      Math.abs(victim.pos.z) < PITCH.boxHalfWidth;
    this.emit({ type: 'whistle', kind: 'foul' });
    this.say(`FOUL on ${victim.info.name}!`, victim.team);
    if (inBox) {
      this.restart('penalty', victim.team, vec3(goalX - attackDir(victim.team) * PITCH.penaltySpot, 0, 0));
    } else {
      this.restart('freeKick', victim.team, { ...victim.pos }, victim);
    }
  }

  private gainPossession(p: MatchPlayer): void {
    if (this.lastTouch !== p) {
      this.previousTouch = this.lastTouch?.team === p.team ? this.lastTouch : null;
      this.lastTouch = p;
    }
    if (this.owner?.team !== p.team) this.cancelCharge();
    this.owner = p;
    this.receiver = null;
    this.shot = null;
    this.protectTimer = 0.75;
    this.holdTime = 0;
    this.decisionTimer = 0.35;
    if (p.team === 0) this.controlled = p;
    if (p.isKeeper) {
      // Darvozabon to'p bilan o'z darvozasiga burilib qolmasin.
      if (!this.deadBall) p.facing = attackDir(p.team) * (Math.PI / 2);
      p.vel = vec3();
      p.diveTimer = 0;
    }
    this.followOwner();
  }

  private followOwner(): void {
    const p = this.owner;
    if (!p) return;
    const reach = this.deadBall ? 0.5 : 0.55 + Math.abs(Math.sin(p.stride * 1.4)) * 0.18;
    this.ball.pos = vec3(
      p.pos.x + Math.sin(p.facing) * reach,
      p.isKeeper ? 1.05 : BALL.radius,
      p.pos.z + Math.cos(p.facing) * reach,
    );
    this.ball.vel = { ...p.vel };
    if (p.isKeeper) {
      const limit = PITCH.halfLength - 0.1;
      this.ball.pos.x = clamp(this.ball.pos.x, -limit, limit);
    }
  }

  private stepBall(dt: number): void {
    if (this.owner) {
      this.followOwner();
    } else if (stepFreeBall(this.ball, dt)) {
      this.emit({ type: 'post' });
      this.say('Off the woodwork!', -1);
    }
  }

  private resolvePossession(dt: number): void {
    const owner = this.owner;
    if (owner) {
      if (this.deadBall || owner.isKeeper || this.protectTimer > 0) return;
      if (owner.team === 0 && this.skillTimer > 0) return;
      for (const q of this.players) {
        if (q.team === owner.team || flatDist(q.pos, this.ball.pos) > 0.85) continue;
        const duel = clamp(1 + (q.info.defending - owner.info.pace) / 60, 0.4, 1.8);
        // Foydalanuvchining AI sheriklari kamroq tortib oladi — himoya asosan sizda.
        const rate = duel * (q.team === 1 ? 1.35 * this.profile.steal : q === this.controlled ? 1.3 : 0.8);
        if (this.rng() < rate * dt) {
          q.tackleTimer = 0.3;
          this.stats.tackles[q.team]++;
          this.gainPossession(q);
          return;
        }
      }
      return;
    }

    for (const p of this.players) {
      if (this.kickLock?.player === p) continue;
      const shot = this.shot;
      if (p.isKeeper && shot && shot.team !== p.team) {
        if (this.tryKeeperSave(p, shot)) return;
        continue;
      }
      const reach = p.isKeeper ? 1.15 : 0.75;
      const height = p.isKeeper ? 2.4 : 1.5;
      if (this.ball.pos.y > height || flatDist(p.pos, this.ball.pos) > reach) continue;
      // Juda tez to'pni maydon o'yinchisi to'xtata olmay, qaytarib yuboradi.
      if (!p.isKeeper && p !== this.receiver && length3(this.ball.vel) > 23) {
        this.deflect(p);
        return;
      }
      this.gainPossession(p);
      return;
    }
  }

  private tryKeeperSave(p: MatchPlayer, shot: Shot): boolean {
    if (shot.keeperTried) return false;
    const reach = p.diveTimer > 0 ? 1.7 : 1.15;
    const dx = Math.abs(this.ball.pos.x - p.pos.x);
    if (dx > 0.6 || Math.abs(this.ball.pos.z - p.pos.z) > reach || this.ball.pos.y > 2.35) {
      return false;
    }
    shot.keeperTried = true;
    const speed = length3(this.ball.vel);
    const bonus = p.team === 1 ? this.profile.keeperSkill : USER_KEEPER.skill;
    const stretch = Math.abs(this.ball.pos.z - p.pos.z) / reach;
    const chance = clamp(
      0.92 + (p.info.defending - 90) / 80 + bonus - Math.max(0, speed - 20) * 0.02 - stretch * 0.25,
      0.12,
      0.92,
    );
    if (this.rng() >= chance) return false;

    this.stats.saves[p.team]++;
    this.stats.onTarget[shot.team]++;
    this.say(`What a save by ${p.info.name}!`, p.team);
    this.emit({ type: 'save', team: p.team });
    if (speed < 23) {
      this.gainPossession(p);
    } else {
      this.deflect(p);
    }
    return true;
  }

  private deflect(p: MatchPlayer): void {
    const side = Math.sign(this.ball.pos.z - p.pos.z) || (this.rng() < 0.5 ? -1 : 1);
    this.ball.vel = vec3(
      -this.ball.vel.x * 0.22,
      1.5 + this.rng() * 2.5,
      side * (4 + this.rng() * 5),
    );
    this.previousTouch = null;
    // Qaytgan to'p kimga tegsa, aut/burchak hisobi o'shanga yoziladi.
    this.lastTouch = p;
    this.kickLock = { player: p, time: 0.35 };
    this.shot = null;
    this.receiver = null;
  }

  private selectControlled(): void {
    if (this.owner?.team === 0) {
      this.controlled = this.owner;
      return;
    }
    if (!this.owner && this.receiver?.team === 0) {
      this.controlled = this.receiver;
      return;
    }
    if (this.manualSwitchTimer > 0 || this.controlled.tackleTimer > 0) return;
    const nearest = chaseOrder(this.view(), 0)[0]!;
    const current = flatDist(this.controlled.pos, this.ball.pos);
    // Gisterezis: o'yinchi faqat sezilarli ustunlikda almashadi.
    if (this.controlled.isKeeper || current - flatDist(nearest.pos, this.ball.pos) > 3.5) {
      this.controlled = nearest;
    }
  }

  // ---------------------------------------------------------------------------
  // Chiziqlar, gol va restartlar
  // ---------------------------------------------------------------------------

  /** Gol yoki aut bo'lsa `true`. */
  private checkBounds(): boolean {
    const { pos } = this.ball;
    const overGoalLine = Math.abs(pos.x) > PITCH.halfLength + BALL.radius;
    const side = Math.sign(pos.x) || 1;

    if (overGoalLine) {
      const attacker: TeamId = side > 0 ? 0 : 1;
      const defender = opponentOf(attacker);
      if (Math.abs(pos.z) < PITCH.goalHalfWidth && pos.y < PITCH.goalHeight) {
        this.goal(attacker);
        return true;
      }
      if (this.shot && Math.abs(pos.z) < PITCH.goalHalfWidth + 2.5) {
        this.say('So close! Just wide', -1);
      }
      if (this.lastTouch?.team === defender) {
        this.stats.corners[attacker]++;
        this.restart(
          'corner',
          attacker,
          vec3(side * (PITCH.halfLength - 0.4), 0, (Math.sign(pos.z) || 1) * (PITCH.halfWidth - 0.4)),
        );
      } else {
        this.restart(
          'goalKick',
          defender,
          vec3(side * (PITCH.halfLength - PITCH.smallBoxDepth), 0, 0),
        );
      }
      return true;
    }

    if (Math.abs(pos.z) > PITCH.halfWidth + BALL.radius) {
      const team = opponentOf(this.lastTouch?.team ?? 1);
      this.restart(
        'throwIn',
        team,
        vec3(
          clamp(pos.x, -PITCH.halfLength + 1, PITCH.halfLength - 1),
          0,
          Math.sign(pos.z) * (PITCH.halfWidth - 0.2),
        ),
      );
      return true;
    }
    return false;
  }

  private restart(kind: RestartKind, team: TeamId, spot: Vec3, preferred?: MatchPlayer): void {
    const mates = this.players.filter((p) => p.team === team);
    const taker =
      preferred ??
      (kind === 'goalKick'
        ? mates[0]!
        : kind === 'penalty'
          ? mates.slice(1).sort((a, b) => b.info.shooting - a.info.shooting)[0]!
          : minBy(mates.slice(1), (p) => flatDist(p.pos, spot))!);

    this.resetPlayState();
    // Ijrochi to'pning orqasida, maydon markaziga (yoki darvozaga) qarab turadi.
    const aim =
      kind === 'penalty' || kind === 'freeKick' || kind === 'goalKick'
        ? vec3(attackDir(team) * PITCH.halfLength, 0, 0)
        : vec3(spot.x * 0.6, 0, 0);
    taker.facing = Math.atan2(aim.x - spot.x, aim.z - spot.z);
    taker.pos = vec3(spot.x - Math.sin(taker.facing) * 0.5, 0, spot.z - Math.cos(taker.facing) * 0.5);
    taker.vel = vec3();

    if (kind === 'corner') this.crowdTheBox(team, taker);
    this.clearAround(spot, taker, kind);

    this.deadBall = { kind, taker, age: 0 };
    this.gainPossession(taker);
    if (team !== 0) {
      this.controlled = chaseOrder(this.view(), 0)[0]!;
    }
    this.say(RESTART_LABEL[kind], team);
  }

  private crowdTheBox(team: TeamId, taker: MatchPlayer): void {
    const dir = attackDir(team);
    const x = dir * (PITCH.halfLength - 9);
    const spots = [-6, -1.5, 3, 7.5];
    const attackers = this.players
      .filter((p) => p.team === team && !p.isKeeper && p !== taker)
      .sort((a, b) => b.home.x * dir - a.home.x * dir);
    const defenders = this.players.filter((p) => p.team !== team && !p.isKeeper);
    spots.forEach((z, i) => {
      const attacker = attackers[i];
      const defender = defenders[i];
      if (attacker) attacker.pos = vec3(x - dir * (i % 2) * 3, 0, z);
      if (defender) defender.pos = vec3(x + dir * 1.4, 0, z + 0.8);
    });
  }

  private clearAround(spot: Vec3, taker: MatchPlayer, kind: RestartKind): void {
    for (const p of this.players) {
      if (p === taker) continue;
      if (kind === 'penalty') {
        if (p.isKeeper && p.team !== taker.team) {
          p.pos = vec3(attackDir(taker.team) * (PITCH.halfLength - 0.3), 0, 0);
        } else if (
          Math.abs(p.pos.x) > PITCH.halfLength - PITCH.boxDepth - 1 &&
          Math.sign(p.pos.x) === attackDir(taker.team)
        ) {
          p.pos.x = attackDir(taker.team) * (PITCH.halfLength - PITCH.boxDepth - 2);
        }
        continue;
      }
      if (p.team === taker.team) continue;
      const radius = kind === 'throwIn' ? 4 : 8;
      const d = flatDist(p.pos, spot);
      if (d < radius) {
        const dx = d > 0.01 ? (p.pos.x - spot.x) / d : -Math.sign(spot.x) || 1;
        const dz = d > 0.01 ? (p.pos.z - spot.z) / d : -Math.sign(spot.z);
        p.pos.x = clamp(spot.x + dx * radius, -PITCH.halfLength, PITCH.halfLength);
        p.pos.z = clamp(spot.z + dz * radius, -PITCH.halfWidth, PITCH.halfWidth);
      }
    }
  }

  private goal(team: TeamId): void {
    const touch = this.lastTouch;
    const ownGoal = touch !== null && touch.team !== team && !touch.isKeeper;
    const scorerPlayer =
      touch?.team === team || ownGoal ? touch : this.kickoffTaker(team);
    const scorer = scorerPlayer?.info.name ?? '';
    const assist =
      !ownGoal && scorerPlayer === touch ? (this.previousTouch?.info.name ?? null) : null;

    this.score[team]++;
    if (!ownGoal) this.stats.onTarget[team]++;
    if (team === 0 && assist) this.assists++;
    this.lastGoal = { team, scorer, assist, ownGoal };
    this.owner = null;
    this.deadBall = null;
    this.shot = null;
    this.receiver = null;
    this.passTarget = null;
    this.cancelCharge();
    this.phase = 'goal';
    this.phaseTimer = GOAL_DELAY;
    this.say(ownGoal ? `Own goal by ${scorer}` : `GOAL! ${scorer} scores!`, team);
    this.emit({ type: 'goal', team, scorer, assist, ownGoal });
  }

  private stepCelebration(dt: number): void {
    stepFreeBall(this.ball, dt);
    containInNet(this.ball);
    const goal = this.lastGoal!;
    const hero = this.players.find((p) => p.team === goal.team && p.info.name === goal.scorer);
    const corner = vec3(
      attackDir(goal.team) * (PITCH.halfLength - 6),
      0,
      PITCH.halfWidth - 6,
    );
    for (const p of this.players) {
      const celebrating = p.team === goal.team && !p.isKeeper && !goal.ownGoal;
      const target = celebrating ? (p === hero ? corner : (hero?.pos ?? corner)) : p.pos;
      this.moveToward(p, { target, speed: celebrating && p !== hero ? 0.8 : 0.9 }, dt);
      p.stride += Math.hypot(p.vel.x, p.vel.z) * dt * 1.9;
    }
    this.separate();
  }

  // ---------------------------------------------------------------------------

  private say(text: string, team: TeamId | -1): void {
    this.commentary.push({ id: ++this.commentaryId, text, team, age: 0 });
    if (this.commentary.length > 5) this.commentary.shift();
  }

  private emit(event: MatchEvent): void {
    for (const listener of this.listeners) listener(event);
  }
}
