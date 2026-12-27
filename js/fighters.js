// The roster. Every fighter has stats, four specials and a sprite.
//
// Special moves: nb = special, sb = side + special, ub = up + special, db = down + special.
// Numbers: s startup, a active, r recovery (60 ticks = 1 second), d damage, b base knockback,
//   g growth per damage %, ang launch angle, x/y/w/h hitbox centre and size, both = hits both sides.
// Extras: c hold to charge (cm = longest charge, ca = also in the air), shot = fires a projectile,
//   stream = keeps firing while held, vx/vy = lunge/rise speed, float = ignores gravity,
//   aim = dash the way you are holding, free = can still act after an up special, plunge = dive speed,
//   hop = little jump first, multi = hits again every n ticks, reflect, counter, armor, pull, crack = shield damage.
(function (root) {
  const FIGHTERS = [
    { name: 'MARVO', desc: 'All-round handyman', specials: ['Fireball', 'Wrench (reflects)', 'Hard-hat jump', 'Drill spin'],
      weight: 0.97, run: 2.0, jump: 5.3, power: 0.96, reach: 1.0, moves: {
        nb: { s: 11, a: 1, r: 16, d: 0, shot: 'fire' },
        sb: { s: 8, a: 8, r: 14, d: 9, b: 2.4, g: 0.034, ang: 50, x: 20, y: -12, w: 30, h: 28, reflect: 1 },
        ub: { s: 3, a: 18, r: 6, d: 3, b: 1.6, g: 0.01, ang: 85, x: 4, y: -20, w: 28, h: 32, vy: 6.8, multi: 5, both: 1, last: { d: 5, b: 2.8, g: 0.036, ang: 70 } },
        db: { s: 8, a: 26, r: 14, d: 3, b: 1.3, g: 0.006, ang: 80, x: 0, y: -11, w: 46, h: 24, multi: 7, both: 1, slide: 1.6, last: { d: 5, b: 2.6, g: 0.035, ang: 55 } } } },

    { name: 'LINUS', desc: 'Sword and gadgets', specials: ['Bow (charge)', 'Boomerang', 'Spin slash', 'Bomb'], sword: 1,
      weight: 1.03, run: 1.75, jump: 5.1, power: 0.95, reach: 1.22, moves: {
        nb: { s: 12, a: 1, r: 16, d: 0, shot: 'arrow', c: 1, ca: 1, cm: 45 },
        sb: { s: 12, a: 1, r: 18, d: 0, shot: 'boomer' },
        ub: { s: 6, a: 22, r: 8, d: 9, b: 2.7, g: 0.034, ang: 65, x: 0, y: -12, w: 58, h: 24, vy: 6.6, both: 1 },
        db: { s: 14, a: 1, r: 16, d: 0, shot: 'bomb' } } },

    { name: 'KIPPY', desc: 'Floaty, five jumps', specials: ['Gulp (pulls in)', 'Big hammer', 'Rising chop', 'Boulder drop'], near: 1,
      weight: 0.88, run: 1.75, jump: 4.6, jumps: 5, size: 0.86, fall: 2.6, power: 1.0, reach: 1.0, moves: {
        nb: { s: 8, a: 26, r: 12, d: 10, b: 2.6, g: 0.036, ang: 48, x: 13, y: -10, w: 22, h: 22, pull: 85, late: 14 },
        sb: { s: 16, a: 6, r: 20, d: 15, b: 3, g: 0.052, ang: 45, x: 20, y: -16, w: 34, h: 36, c: 1, ca: 1, cm: 40 },
        ub: { s: 6, a: 24, r: 8, d: 8, b: 2.5, g: 0.032, ang: 75, x: 10, y: -14, w: 34, h: 40, vy: 6.4 },
        db: { s: 9, a: 34, r: 16, d: 13, b: 2.8, g: 0.04, ang: 60, x: 0, y: -8, w: 32, h: 26, both: 1, armor: 1, plunge: 6 } } },

    { name: 'ZAPPI', desc: 'Tiny, fast, electric', specials: ['Ground spark', 'Rocket headbutt', 'Zip (aim it)', 'Lightning'],
      weight: 0.94, run: 2.3, jump: 5.5, size: 0.86, power: 1.1, reach: 0.95, moves: {
        nb: { s: 9, a: 1, r: 15, d: 0, shot: 'zap' },
        sb: { s: 10, a: 16, r: 18, d: 9, b: 2.5, g: 0.036, ang: 40, x: 8, y: -10, w: 28, h: 20, vx: 4, float: 1, c: 1, ca: 1, cm: 45 },
        ub: { s: 5, a: 13, r: 6, d: 5, b: 2, g: 0.02, ang: 70, x: 0, y: -10, w: 28, h: 26, aim: 8, float: 1, both: 1 },
        db: { s: 14, a: 9, r: 20, d: 12, b: 2.8, g: 0.044, ang: 82, x: 0, y: -66, w: 26, h: 136, both: 1, bolt: 1 } } },

    { name: 'DUNKY', desc: 'Huge ape, huge hits', specials: ['Wind-up punch (charge)', 'Skull bonk (cracks shields)', 'Spinning arms', 'Ground slap'], near: 1,
      weight: 1.19, run: 1.85, jump: 5.2, size: 1.22, power: 1.05, reach: 1.1, slow: 2, moves: {
        nb: { s: 14, a: 6, r: 20, d: 12, b: 2.7, g: 0.045, ang: 40, x: 24, y: -14, w: 34, h: 26, c: 1, ca: 1, cm: 75 },
        sb: { s: 14, a: 6, r: 18, d: 10, b: 2.6, g: 0.03, ang: -60, x: 18, y: -16, w: 28, h: 32, crack: 3 },
        ub: { s: 5, a: 30, r: 8, d: 4, b: 1.9, g: 0.012, ang: 45, x: 0, y: -14, w: 62, h: 22, vy: 5.6, drift: 3.4, multi: 8, both: 1, last: { d: 5, b: 2.6, g: 0.032, ang: 45 } },
        db: { s: 12, a: 8, r: 18, d: 11, b: 2.8, g: 0.036, ang: 80, x: 0, y: -5, w: 104, h: 16, both: 1 } } },

    { name: 'SAMIRA', desc: 'Armoured blaster', specials: ['Charge cannon', 'Homing missile', 'Corkscrew', 'Mini bomb'],
      weight: 1.04, run: 1.8, jump: 5.5, fall: 3, power: 0.92, reach: 1.1, moves: {
        nb: { s: 9, a: 1, r: 18, d: 0, shot: 'plasma', c: 1, ca: 1, cm: 75 },
        sb: { s: 13, a: 1, r: 18, d: 0, shot: 'missile' },
        ub: { s: 3, a: 22, r: 6, d: 2.5, b: 1.5, g: 0.006, ang: 86, x: 0, y: -12, w: 36, h: 34, vy: 6.9, multi: 4, both: 1, last: { d: 4, b: 2.6, g: 0.034, ang: 70 } },
        db: { s: 6, a: 1, r: 14, d: 0, shot: 'mine', lift: 2.4 } } },

    { name: 'FENN', desc: 'Quick fox pilot', specials: ['Rapid laser', 'Blur dash', 'Fire dive (aim it)', 'Flash shield (reflects)'],
      weight: 0.89, run: 2.4, jump: 5.7, fall: 3.6, power: 1.06, reach: 1.0, moves: {
        nb: { s: 6, a: 1, r: 8, d: 0, shot: 'laser' },
        sb: { s: 12, a: 9, r: 16, d: 7, b: 2.4, g: 0.026, ang: 75, x: 0, y: -11, w: 32, h: 22, vx: 9, float: 1 },
        ub: { s: 14, a: 18, r: 8, d: 11, b: 2.7, g: 0.036, ang: 60, x: 0, y: -11, w: 34, h: 34, aim: 6.8, float: 1, both: 1, stall: 1 },
        db: { s: 2, a: 12, r: 12, d: 5, b: 2.4, g: 0.016, ang: 35, x: 0, y: -11, w: 42, h: 36, both: 1, reflect: 1, hang: 1 } } },

    { name: 'SONNY', desc: 'Fastest on foot', specials: ['Dive ball', 'Spin dash (charge)', 'Spring', 'Spin in place'], near: 1,
      weight: 0.96, run: 3.0, jump: 5.4, power: 0.99, reach: 0.98, moves: {
        nb: { s: 12, a: 16, r: 14, d: 8, b: 2.4, g: 0.032, ang: 55, x: 0, y: -11, w: 30, h: 28, vx: 4.6, dive: 2.6, both: 1 },
        sb: { s: 9, a: 26, r: 12, d: 8, b: 2.4, g: 0.03, ang: 62, x: 0, y: -10, w: 30, h: 24, vx: 3.6, slide: 1, both: 1, c: 1, cm: 45 },
        ub: { s: 3, a: 6, r: 4, d: 4, b: 2, g: 0.01, ang: 80, x: 0, y: -4, w: 28, h: 20, vy: 7.6, both: 1, free: 1 },
        db: { s: 6, a: 24, r: 10, d: 3, b: 1.4, g: 0.008, ang: 70, x: 0, y: -11, w: 38, h: 26, multi: 6, both: 1, slide: 2.4, last: { d: 5, b: 2.5, g: 0.034, ang: 50 } } } },

    { name: 'BRUZER', desc: 'Super-heavy horned brute', specials: ['Fire breath (hold)', 'Claw toss', 'Shell spin', 'Belly crash'], near: 1,
      weight: 1.35, run: 1.6, jump: 5.0, size: 1.28, power: 1.1, reach: 1.08, slow: 4, moves: {
        nb: { s: 12, a: 1, r: 16, d: 0, shot: 'flame', stream: 4, cm: 80 },
        sb: { s: 11, a: 5, r: 20, d: 13, b: 3, g: 0.044, ang: 72, x: 22, y: -14, w: 32, h: 30, crack: 2 },
        ub: { s: 5, a: 28, r: 10, d: 4, b: 1.9, g: 0.012, ang: 50, x: 0, y: -12, w: 48, h: 28, vy: 6.1, multi: 8, both: 1, last: { d: 5, b: 2.7, g: 0.034, ang: 50 } },
        db: { s: 18, a: 26, r: 22, d: 16, b: 3.2, g: 0.045, ang: 65, x: 0, y: -6, w: 58, h: 28, both: 1, hop: 4.6, plunge: 6.5 } } },

    { name: 'MARTIN', desc: 'Fencer: hit with the tip', specials: ['Shield splitter (charge)', 'Blade flurry', 'Dolphin leap', 'Counter'], sword: 1, near: 1, tip: 1,
      weight: 0.95, run: 2.15, jump: 5.3, power: 0.96, reach: 1.3, moves: {
        nb: { s: 14, a: 5, r: 18, d: 10, b: 2.5, g: 0.042, ang: 35, x: 26, y: -12, w: 38, h: 16, c: 1, ca: 1, cm: 60, crack: 3 },
        sb: { s: 5, a: 26, r: 12, d: 3, b: 1, g: 0.002, ang: 40, x: 22, y: -13, w: 36, h: 30, multi: 7, last: { d: 6, b: 2.6, g: 0.036, ang: 45 } },
        ub: { s: 3, a: 10, r: 14, d: 10, b: 2.9, g: 0.032, ang: 72, x: 8, y: -20, w: 34, h: 42, vy: 7.2 },
        db: { s: 4, a: 26, r: 18, d: 0, counter: 1, hang: 1 } } },
  ];

  // Projectiles: v speed, vy starting lift, grav, r size, life in ticks, boom = blast radius.
  const SHOTS = {
    fire: { v: 3.2, vy: -1, grav: 0.07, r: 5, d: 6, b: 2, g: 0.018, life: 80, bounce: 1.6 },
    arrow: { v: 3.6, vy: -0.6, grav: 0.035, r: 4, d: 5, b: 1.8, g: 0.018, life: 90, chargeSpeed: 1 },
    boomer: { v: 4.4, vy: 0, grav: 0, r: 6, d: 7, b: 2, g: 0.014, life: 78, back: 0.115 },
    bomb: { v: 2.2, vy: -3, grav: 0.16, r: 5, d: 9, b: 2.6, g: 0.032, life: 90, boom: 24 },
    zap: { v: 2.7, vy: 0.8, grav: 0.12, r: 5, d: 6, b: 1.7, g: 0.012, life: 85, bounce: 0.9 },
    plasma: { v: 3.8, vy: 0, grav: 0, r: 4, d: 4, b: 1.6, g: 0.02, life: 80, chargeSize: 1 },
    missile: { v: 2.3, vy: 0, grav: 0, r: 5, d: 7, b: 2.2, g: 0.022, life: 100, home: 0.09 },
    mine: { v: 0, vy: 0, grav: 0.14, r: 5, d: 7, b: 2.5, g: 0.02, life: 50, boom: 22, rest: 1 },
    laser: { v: 7, vy: 0, grav: 0, r: 3, d: 2, b: 0, g: 0, life: 40, light: 1 },
    flame: { v: 2.7, vy: 0, grav: -0.012, r: 6, d: 1.4, b: 0.9, g: 0.004, life: 22 },
  };

  // 12x10 pixels, facing right. k outline, w white; the other letters are each fighter's own colours.
  const ART = [
    { a: '#f59a23', b: '#b8651a', c: '#3f6fd1', d: '#f5c08f', e: '#5a3420', r: ['....kkkkk...', '..kkaaaaakk.', '.kaaaaaaaaak', '.kkddddddk..', '.kedwkdwkdk.', '.kddddddddk.', '.kddeeeeeek.', '..kddddddk..', '.kaccccccak.', '..kkkkkkkk..'] },
    { a: '#3f9e5a', b: '#276b3c', c: '#c79a55', d: '#f5c9a0', e: '#e8c04a', r: ['...kkkkk....', '..kaaaaakk..', '.kaaaaaaaak.', 'kaaeeeeeeak.', 'kakeddddeek.', '.kkdwkdwkdk.', '..kddddddk..', '.kaakkkkaak.', '.kaaccccaak.', '..kkkkkkkk..'] },
    { a: '#b79bf2', b: '#7f63bd', c: '#ffd23f', e: '#f27fb2', r: ['.....cc.....', '...kkkkkk...', '..kaaaaaak..', '.kaaaaaaaak.', '.kaaawkawkk.', '.kaaakkakkk.', '.kaeaaaaaek.', '.kaaaakkaak.', '.kbaaaaaabk.', '..kkkkkkkk..'] },
    { a: '#e9e04a', b: '#b39a24', c: '#fff6b8', e: '#3fb6e8', r: ['.kk......kk.', '.kek....kek.', '.kaakkkkaak.', '.kaaaaaaaak.', '.kaakwakwak.', '.kaakkakkak.', '.keaaakaaek.', '.kbaaaaaabk.', '.kbaccccabk.', '..kkkkkkkk..'] },
    { a: '#7d4f30', b: '#55331d', c: '#3f8fe0', d: '#dba877', e: '#a8744a', r: ['...kkkkkk...', '..kaaaaaak..', '.kccccccccck', '.kaddddddak.', 'kakdwkdwkdak', 'kaadddddddak', 'kaadkkkkkdak', 'kaaaddddaaak', 'kbaaeeeeaabk', '.kkkkkkkkkk.'] },
    { a: '#2fa8a0', b: '#c9508a', c: '#ffb03a', e: '#ffe27a', r: ['...kkkkkk...', '..kaaaaaak..', '.kaaaaaaaak.', '.kakkkkkkkk.', '.kakccccwck.', '.kakkcccckk.', 'kbbkkkkkkbbk', 'kbbaaeeaabbk', '.kkaaaaaakk.', '..kkkkkkkk..'] },
    { a: '#cf5b2e', b: '#8f3a1b', c: '#fff0dc', e: '#4f8f5a', r: ['.kk.....kk..', '.kak...kak..', '.kaakkkaakk.', '.kaaaaaaaak.', '.kaawkaawkk.', '.kaaaaaaaakk', '.kacccccckk.', '.kkccccckk..', '.keeaaaaeek.', '..kkkkkkkk..'] },
    { a: '#5468e0', b: '#36459c', d: '#f2cfa2', c: '#e8423f', r: ['.kk..kkkk...', 'kaakkaaaakk.', '.kaaaaaaaak.', 'kkaaawwwwwk.', 'kaaaawkwkwk.', '.kaadddddddk', 'kkaadddkkdk.', 'kaaaadddkk..', '.kkbadddbk..', '..kkkkkkk...'] },
    { a: '#8a5fc0', b: '#5d3c8a', c: '#3f7f4f', d: '#e8cf8f', e: '#e0402f', r: ['wk..eeee..kw', 'wwkeeeeeekww', '.kkaaaaaakk.', 'ckaawkaawkak', 'ckaaaaaaaaak', 'wkaddddddddk', 'ckadwkwkwkdk', 'ckaaddddddak', 'wkbaddddabbk', '.kkkkkkkkkk.'] },
    { a: '#3d5fb8', b: '#28407f', c: '#ffd23f', d: '#f7d3b4', e: '#a8324a', r: ['...kkkkkk...', '..kaaaaaakk.', '.kaaaaaaaaak', '.kacccccccak', 'kaadwkdwkdk.', 'kaaddddddak.', '.kakddddkk..', '.keeaaaaeek.', '.keaaccaaek.', '..kkkkkkkk..'] },
  ];

  root.Roster = { FIGHTERS, SHOTS, ART };
  if (typeof module !== 'undefined') module.exports = root.Roster;
})(typeof window !== 'undefined' ? window : globalThis);
