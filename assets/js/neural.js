// شبكة عصبية حية في خلفية الواجهة: إشارات تنتقل بين الطبقات كما في التمرير الأمامي (Forward pass)
const canvas = document.getElementById('neural-canvas');
if (canvas && canvas.getContext) {
  const ctx = canvas.getContext('2d');
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let W = 0, H = 0, dpr = 1, nodes = [], edges = [], pulses = [], raf = 0, visible = true, last = 0;

  // مولّد أرقام شبه عشوائية ثابت حتى يبقى شكل الشبكة واحدًا في كل زيارة
  let seed = 7;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

  function build() {
    seed = 7;
    const rect = canvas.getBoundingClientRect();
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = rect.width; H = rect.height;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    nodes = []; edges = []; pulses = [];
    const layers = W < 700 ? 5 : 7;
    const sizes = [];
    for (let l = 0; l < layers; l++) sizes.push(3 + Math.round(rand() * (W < 700 ? 3 : 5)));
    sizes.forEach((n, l) => {
      const x = W * (0.04 + 0.92 * (l / (layers - 1)));
      for (let i = 0; i < n; i++) {
        const y = H * (0.14 + 0.78 * ((i + 0.5) / n)) + (rand() - 0.5) * 26;
        nodes.push({ x, y, l, r: 2.2 + rand() * 1.8, glow: 0 });
      }
    });
    for (const a of nodes) for (const b of nodes) {
      if (b.l === a.l + 1 && rand() < 0.62) edges.push({ a, b });
    }
  }

  function spawn() {
    const firstLayer = edges.filter((e) => e.a.l === 0);
    const e = firstLayer[Math.floor(Math.random() * firstLayer.length)];
    if (e) pulses.push({ e, t: 0, gold: Math.random() < 0.3, speed: 0.45 + Math.random() * 0.35 });
  }

  function draw(dt) {
    ctx.clearRect(0, 0, W, H);
    ctx.lineWidth = 1;
    for (const { a, b } of edges) {
      ctx.strokeStyle = 'rgba(143, 209, 207, 0.11)';
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
    // الإشارات
    const next = [];
    for (const p of pulses) {
      p.t += dt * p.speed;
      const { a, b } = p.e;
      if (p.t >= 1) {
        b.glow = 1;
        // تنتقل الإشارة إلى الطبقة التالية عبر وصلة عشوائية
        const outs = edges.filter((e) => e.a === b);
        if (outs.length && Math.random() < 0.85) next.push({ e: outs[Math.floor(Math.random() * outs.length)], t: 0, gold: p.gold, speed: p.speed });
        continue;
      }
      const x = a.x + (b.x - a.x) * p.t, y = a.y + (b.y - a.y) * p.t;
      const col = p.gold ? '217, 174, 79' : '120, 205, 200';
      const g = ctx.createLinearGradient(a.x, a.y, x, y);
      g.addColorStop(Math.max(0, 1 - 0.35 / Math.max(p.t, 0.01)), `rgba(${col}, 0)`);
      g.addColorStop(1, `rgba(${col}, 0.75)`);
      ctx.strokeStyle = g; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(x, y); ctx.stroke();
      ctx.fillStyle = `rgba(${col}, 0.95)`;
      ctx.beginPath(); ctx.arc(x, y, 2.4, 0, Math.PI * 2); ctx.fill();
      next.push(p);
    }
    pulses = next;
    // العقد
    for (const n of nodes) {
      n.glow = Math.max(0, n.glow - dt * 1.4);
      if (n.glow > 0) {
        ctx.fillStyle = `rgba(120, 205, 200, ${0.25 * n.glow})`;
        ctx.beginPath(); ctx.arc(n.x, n.y, n.r + 9 * n.glow, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = `rgba(200, 235, 232, ${0.35 + 0.5 * n.glow})`;
      ctx.beginPath(); ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2); ctx.fill();
    }
  }

  function loop(ts) {
    const dt = Math.min(0.05, (ts - (last || ts)) / 1000);
    last = ts;
    if (Math.random() < dt * 2.2 && pulses.length < 26) spawn();
    draw(dt);
    raf = visible && !document.hidden ? requestAnimationFrame(loop) : 0;
  }
  function start() { if (!raf && !reduce) { last = 0; raf = requestAnimationFrame(loop); } }

  build();
  if (reduce) draw(0); else start();
  new ResizeObserver(() => { build(); if (reduce) draw(0); }).observe(canvas);
  new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) start(); }).observe(canvas);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) start(); });
}
