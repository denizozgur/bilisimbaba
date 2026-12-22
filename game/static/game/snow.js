// One light 2D canvas: snow, and a burst of paper on a win. Capped at 30 fps.
export function createSnow(canvas, lightArea, reduced) {
  const ctx = canvas.getContext("2d");
  const css = getComputedStyle(document.documentElement), v = (n) => css.getPropertyValue(n).trim();
  const cold = v("--snow"), warm = v("--gold"), paper = ["--gold", "--red", "--glow", "--cyan", "--fir"].map(v);
  let W = 0, H = 0, flakes = [], bits = [], last = 0, raf = 0, gust = false, wind = 0, indoors = false;
  const flake = (y) => {
    const z = Math.random();
    return { x: Math.random() * W, y: y ?? Math.random() * H, z, r: 0.7 + z * z * 2.6, v: 18 + z * 46, p: Math.random() * 6.3, star: z > 0.93 };
  };
  function size() {
    W = canvas.width = innerWidth; H = canvas.height = innerHeight;
    flakes = Array.from({ length: Math.min(120, Math.round((W * H) / 9500)) }, () => flake());
    if (reduced.matches) draw(0);
  }
  function draw(dt) {
    ctx.clearRect(0, 0, W, H);
    const L = lightArea();
    wind += ((gust ? 120 : 9) - wind) * Math.min(1, dt * 0.8);
    for (const f of indoors ? [] : flakes) {
      f.p += dt; f.y += f.v * dt * (gust ? 1.5 : 1); f.x += (Math.sin(f.p) * 9 + wind * (0.3 + f.z)) * dt;
      if (f.y > H + 6) Object.assign(f, flake(-6));
      if (f.x > W + 6) f.x = -6;
      const lit = Math.hypot(f.x - L.x, f.y - L.y) < L.r;
      ctx.globalAlpha = lit ? 0.95 : 0.25 + f.z * 0.55;
      ctx.fillStyle = ctx.strokeStyle = lit ? warm : cold;
      ctx.beginPath();
      if (f.star) {
        ctx.lineWidth = 1.1;
        for (let a = 0; a < 3; a++) {
          const c = Math.cos(a * 1.047 + f.p * 0.3) * 6, s = Math.sin(a * 1.047 + f.p * 0.3) * 6;
          ctx.moveTo(f.x - c, f.y - s); ctx.lineTo(f.x + c, f.y + s);
        }
        ctx.stroke();
      } else { ctx.arc(f.x, f.y, f.r, 0, 6.3); ctx.fill(); }
    }
    ctx.globalAlpha = 1;
    bits = bits.filter((b) => b.y < H + 20);
    for (const b of bits) {
      b.vy += 420 * dt; b.vx *= 1 - dt * 0.9; b.vy *= 1 - dt * 1.1; b.x += b.vx * dt; b.y += b.vy * dt; b.a += b.s * dt;
      ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.a); ctx.scale(1, Math.cos(b.a * 1.7));
      ctx.fillStyle = b.c; ctx.fillRect(-b.w / 2, -4, b.w, 8); ctx.restore();
    }
  }
  function frame(now) {
    raf = requestAnimationFrame(frame);
    if (now - last < 31) return;
    draw(Math.min(0.06, (now - last) / 1000));
    last = now;
  }
  addEventListener("resize", size);
  document.addEventListener("visibilitychange", () => {
    cancelAnimationFrame(raf);
    if (!document.hidden && !reduced.matches) { last = performance.now(); raf = requestAnimationFrame(frame); }
  });
  size();
  if (!reduced.matches) raf = requestAnimationFrame(frame);
  return {
    gust(on) { gust = on; },
    indoors(on) { indoors = on; if (!on) bits = []; if (reduced.matches) draw(0); },
    burst(x, y) {
      if (reduced.matches) return;
      for (let i = 0; i < 110; i++) {
        const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.2, v = 260 + Math.random() * 620;
        bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, a: Math.random() * 6, s: (Math.random() - 0.5) * 14, w: 6 + Math.random() * 9, c: paper[i % paper.length] });
      }
    },
  };
}
