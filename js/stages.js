// The maps. y = 0 is the main floor, up is negative, x = 0 is the middle.
//   blocks  solid ground as [left, right], deep = how thick it is
//   plats   jump-through platforms as [left, right, y]
//   grav    gravity (1 = normal), ice = slippery, belt = floor pushes you this fast
//   pads    bounce pads at these x positions
//   hazard  'lava' or 'bolt', striking at one of the `at` positions every `every` ticks
//   spawns  where players 1-4 start
(function (root) {
  const STAGES = [
    { name: 'SKY CASTLE', deep: 46, blocks: [[-135, 135]], plats: [[-100, -40, -46], [40, 100, -46], [-32, 32, -90]] },
    { name: 'TREETOPS', deep: 60, blocks: [[-120, 120]], plats: [[-88, -20, -44], [20, 88, -44]] },
    { name: 'MOON BASE', deep: 38, blocks: [[-145, 145]], plats: [], grav: 0.72, about: 'low gravity' },
    { name: 'LAVA FORGE', deep: 50, blocks: [[-140, 140]], plats: [[-120, -62, -48], [62, 120, -48]], hazard: 'lava', every: 420, at: [-90, -45, 0, 45, 90], about: 'erupting lava' },
    { name: 'FROZEN LAKE', deep: 40, blocks: [[-145, 145]], plats: [[-45, 45, -50]], ice: 1, about: 'slippery ice' },
    { name: 'TWIN ISLES', deep: 54, blocks: [[-155, -34], [34, 155]], plats: [[-30, 30, -40], [-125, -70, -56], [70, 125, -56]], spawns: [-100, 100, -60, 60], about: 'gap in the middle' },
    { name: 'TOY FACTORY', deep: 44, blocks: [[-130, 130]], plats: [[-95, -35, -46], [35, 95, -46]], belt: 0.7, about: 'moving floor' },
    { name: 'NEON ROOFTOP', deep: 60, blocks: [[-125, 125]], plats: [[-36, 36, -62], [-122, -78, -96], [78, 122, -96]], pads: [-100, 100], about: 'bounce pads' },
    { name: 'STORM TEMPLE', deep: 48, blocks: [[-130, 130]], plats: [[-105, -60, -40], [60, 105, -40], [-40, 40, -78]], hazard: 'bolt', every: 380, at: [-100, -50, 0, 50, 100], about: 'lightning strikes' },
    { name: 'CLOUD NINE', deep: 30, blocks: [[-70, 70]], plats: [[-150, -98, -20], [98, 150, -20], [-90, -40, -64], [40, 90, -64], [-24, 24, -104]], spawns: [-50, 50, -18, 18], about: 'tiny floor' },
  ];
  root.Stages = STAGES;
  if (typeof module !== 'undefined') module.exports = STAGES;
})(typeof window !== 'undefined' ? window : globalThis);
