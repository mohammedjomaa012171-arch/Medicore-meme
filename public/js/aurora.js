// MediCore - animated sign-in backdrop: scrolling heartbeat traces over a drifting device network.
// Self-mounting (any .auth / .mc-login element), pauses when hidden, static for reduced motion.
(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const beat = x => { // one ECG cycle in [0,1) -> amplitude
    const p = x % 1;
    if (p < .10) return Math.sin(p / .10 * Math.PI) * .10;           // P wave
    if (p > .18 && p < .21) return -(1 - (p - .18) / .03) * .14;     // Q
    if (p >= .21 && p < .26) return Math.sin((p - .21) / .05 * Math.PI) * 1;   // R spike
    if (p >= .26 && p < .30) return -Math.sin((p - .26) / .04 * Math.PI) * .30; // S
    if (p > .42 && p < .60) return Math.sin((p - .42) / .18 * Math.PI) * .22;   // T wave
    return 0;
  };
  function mount(host) {
    if (host.querySelector(':scope > canvas.aurora')) return;
    const cv = document.createElement('canvas'); cv.className = 'aurora'; cv.setAttribute('aria-hidden', 'true');
    host.prepend(cv); const g = cv.getContext('2d');
    let W = 0, H = 0, t = 0, raf = 0, dots = [];
    const fit = () => {
      const r = host.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 2);
      W = r.width; H = r.height; cv.width = W * dpr; cv.height = H * dpr; g.setTransform(dpr, 0, 0, dpr, 0, 0);
      dots = Array.from({ length: Math.round(Math.min(46, W * H / 22000)) }, () => ({ x: Math.random() * W, y: Math.random() * H, vx: (Math.random() - .5) * .25, vy: (Math.random() - .5) * .25 }));
    };
    const frame = () => {
      g.clearRect(0, 0, W, H); t += reduce ? 0 : 1;
      // drifting network
      for (const d of dots) { d.x += d.vx; d.y += d.vy; if (d.x < 0 || d.x > W) d.vx *= -1; if (d.y < 0 || d.y > H) d.vy *= -1; }
      g.lineWidth = 1;
      for (let i = 0; i < dots.length; i++) for (let j = i + 1; j < dots.length; j++) {
        const dx = dots[i].x - dots[j].x, dy = dots[i].y - dots[j].y, d2 = dx * dx + dy * dy;
        if (d2 < 22000) { g.strokeStyle = `rgba(120,170,255,${(1 - d2 / 22000) * .22})`; g.beginPath(); g.moveTo(dots[i].x, dots[i].y); g.lineTo(dots[j].x, dots[j].y); g.stroke(); }
      }
      for (const d of dots) { g.fillStyle = 'rgba(160,200,255,.55)'; g.beginPath(); g.arc(d.x, d.y, 1.6, 0, 7); g.fill(); }
      // heartbeat traces
      [[.30, .7, 1], [.62, 1, .55], [.82, 1.3, .35]].forEach(([yy, speed, alpha], k) => {
        const base = H * yy, amp = H * .09, cyc = 260 + k * 70; g.beginPath();
        for (let x = 0; x <= W; x += 3) { const y = base - beat((x + t * speed * 1.6) / cyc) * amp; x ? g.lineTo(x, y) : g.moveTo(x, y); }
        const grd = g.createLinearGradient(0, 0, W, 0); grd.addColorStop(0, 'rgba(244,122,31,0)'); grd.addColorStop(.5, `rgba(255,150,60,${alpha})`); grd.addColorStop(1, 'rgba(244,122,31,0)');
        g.strokeStyle = grd; g.lineWidth = 2.2 - k * .5; g.shadowColor = 'rgba(244,122,31,.8)'; g.shadowBlur = 10; g.stroke(); g.shadowBlur = 0;
      });
      if (!reduce && document.visibilityState === 'visible') raf = requestAnimationFrame(frame);
    };
    fit(); frame();
    new ResizeObserver(() => { fit(); if (reduce) frame(); }).observe(host);
    document.addEventListener('visibilitychange', () => { cancelAnimationFrame(raf); if (document.visibilityState === 'visible' && !reduce) frame(); });
  }
  const scan = () => document.querySelectorAll('.auth, .mc-login').forEach(mount);
  new MutationObserver(scan).observe(document.documentElement, { childList: true, subtree: true });
  scan();
})();
