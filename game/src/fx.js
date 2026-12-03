// fx.js — the marks a race leaves behind: drift sparks, gravel dust, and skid
// lines that fade slowly off the asphalt. All of it is drawn in code, nothing
// is loaded, and the lists are capped so a long race cannot grow without bound.

const MAX_PARTICLES = 420;
const MAX_SKIDS = 600;

export function createFx() {
  const sparks = [];
  const dust = [];
  const skids = [];

  function addSpark(x, y, angle, big = 1) {
    if (sparks.length >= MAX_PARTICLES) sparks.shift();
    const spread = (Math.random() - 0.5) * 1.4;
    const speed = 120 + Math.random() * 220;
    sparks.push({
      x, y,
      vx: Math.cos(angle + Math.PI + spread) * speed,
      vy: Math.sin(angle + Math.PI + spread) * speed,
      life: 0.35 + Math.random() * 0.3,
      age: 0,
      size: (1.5 + Math.random() * 2) * big,
    });
  }

  function addDust(x, y) {
    if (dust.length >= MAX_PARTICLES) dust.shift();
    dust.push({
      x: x + (Math.random() - 0.5) * 14,
      y: y + (Math.random() - 0.5) * 14,
      vx: (Math.random() - 0.5) * 40,
      vy: (Math.random() - 0.5) * 40,
      life: 0.6 + Math.random() * 0.5,
      age: 0,
      size: 5 + Math.random() * 9,
    });
  }

  function addSkid(x1, y1, x2, y2) {
    if (skids.length >= MAX_SKIDS) skids.shift();
    skids.push({ x1, y1, x2, y2, age: 0, life: 9 });
  }

  function update(dt) {
    for (let i = sparks.length - 1; i >= 0; i--) {
      const p = sparks[i];
      p.age += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 1 - 3 * dt;
      p.vy *= 1 - 3 * dt;
      if (p.age >= p.life) sparks.splice(i, 1);
    }
    for (let i = dust.length - 1; i >= 0; i--) {
      const p = dust[i];
      p.age += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.size += 14 * dt;
      if (p.age >= p.life) dust.splice(i, 1);
    }
    for (let i = skids.length - 1; i >= 0; i--) {
      skids[i].age += dt;
      if (skids[i].age >= skids[i].life) skids.splice(i, 1);
    }
  }

  function draw(ctx) {
    // Skid lines first: they lie on the asphalt, under the cars.
    ctx.lineCap = 'round';
    for (const s of skids) {
      const alpha = 0.5 * (1 - s.age / s.life);
      ctx.strokeStyle = `rgba(18, 10, 24, ${alpha.toFixed(3)})`;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(s.x1, s.y1);
      ctx.lineTo(s.x2, s.y2);
      ctx.stroke();
    }
    // Dust puffs.
    for (const p of dust) {
      const alpha = 0.28 * (1 - p.age / p.life);
      ctx.fillStyle = `rgba(214, 186, 140, ${alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    // Sparks: bright cores with a warm glow.
    for (const p of sparks) {
      const alpha = 1 - p.age / p.life;
      ctx.fillStyle = `rgba(255, 190, 60, ${(alpha * 0.9).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = `rgba(255, 240, 180, ${alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * 0.45, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  return { addSpark, addDust, addSkid, update, draw };
}
