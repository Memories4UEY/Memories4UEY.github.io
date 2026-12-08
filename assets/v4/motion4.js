/* Memories4U v4, motion layer.
   Vanilla JS only. One requestAnimationFrame loop reads the (smoothed) scroll position and drives every scene.
   Everything here is progressive: with reduced motion, or the "stop animations" setting, the page is a plain static layout. */
(() => {
  'use strict';

  const root = document.documentElement;
  const $ = (s, c) => (c || document).querySelector(s);
  const $$ = (s, c) => Array.from((c || document).querySelectorAll(s));
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const win = (p, a, b) => clamp((p - a) / (b - a));
  const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
  const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const easeOutExpo = (t) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t));
  const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
  const easeOutBack = (t) => { const c1 = 1.9, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };

  const mqReduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  const mqFine = window.matchMedia('(hover: hover) and (pointer: fine)');
  /* small or zoomed-in viewports (200 to 400 percent zoom) get the plain layout, so nothing is ever cut off */
  const smallView = () => window.innerHeight < 560 || window.innerWidth < 320;
  const motionOn = () => !mqReduce.matches && !root.classList.contains('a11y-no-motion') && !smallView();

  let vw = window.innerWidth;
  let vh = window.innerHeight;
  let vy = window.scrollY; // the scroll position every scene reads
  let vel = 0; // smoothed scroll velocity, px per frame
  let mx = 0, my = 0; // pointer, -1..1
  let px = -100, py = -100; // pointer, pixels
  let introStart = -1;

  /* =====================================================================
     Word splitting for headline reveals
     ===================================================================== */
  function splitWords(el) {
    if (el.dataset.split) return;
    el.dataset.split = '1';
    const label = el.textContent.trim().replace(/\s+/g, ' ');
    el.setAttribute('aria-label', label);
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    let i = 0;
    nodes.forEach((node) => {
      const frag = document.createDocumentFragment();
      node.nodeValue.split(/(\s+)/).forEach((part) => {
        if (!part) return;
        if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(' ')); return; }
        const w = document.createElement('span');
        w.className = 'w';
        w.setAttribute('aria-hidden', 'true');
        const wi = document.createElement('span');
        wi.className = 'wi';
        wi.style.setProperty('--i', String(i++));
        wi.textContent = part;
        w.appendChild(wi);
        frag.appendChild(w);
      });
      node.parentNode.replaceChild(frag, node);
    });
  }
  const splits = $$('.split');
  splits.forEach(splitWords);
  const heroH1 = $('#hero-title');
  if (heroH1) splitWords(heroH1);

  let splitIO = null;
  function armSplits() {
    if (splitIO) { splitIO.disconnect(); splitIO = null; }
    if (!motionOn() || !('IntersectionObserver' in window)) {
      splits.forEach((s) => s.classList.add('in', 'split-static'));
      return;
    }
    splits.forEach((s) => s.classList.remove('split-static'));
    splitIO = new IntersectionObserver((entries) => {
      entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); splitIO.unobserve(e.target); } });
    }, { threshold: 0.35, rootMargin: '0px 0px -8% 0px' });
    splits.forEach((s) => { if (!s.classList.contains('in')) splitIO.observe(s); });
  }

  /* =====================================================================
     Smooth scrolling (wheel and keyboard), native on touch
     ===================================================================== */
  let sTarget = window.scrollY;
  let sCur = window.scrollY;
  let sActive = false;
  let sEnabled = false;
  const maxScroll = () => Math.max(0, root.scrollHeight - window.innerHeight);
  const locked = () => {
    const lb = document.getElementById('lightbox');
    return root.classList.contains('menu-open') || (lb && !lb.hidden) || root.classList.contains('is-loading');
  };

  window.addEventListener('wheel', (e) => {
    if (!sEnabled || e.ctrlKey || e.defaultPrevented || locked()) return;
    if (e.target.closest && e.target.closest('textarea, select, .pop, .lightbox, .menu')) return;
    if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
    e.preventDefault();
    let d = e.deltaY;
    if (e.deltaMode === 1) d *= 34; else if (e.deltaMode === 2) d *= window.innerHeight;
    if (!sActive) { sCur = window.scrollY; sTarget = sCur; }
    sTarget = clamp(sTarget + d, 0, maxScroll());
    sActive = true;
  }, { passive: false });

  window.addEventListener('keydown', (e) => {
    if (!sEnabled || locked() || e.ctrlKey || e.metaKey || e.altKey) return;
    const ae = document.activeElement;
    if (ae && ae !== document.body && ae !== root) return;
    let d = 0;
    switch (e.key) {
      case 'ArrowDown': d = 90; break;
      case 'ArrowUp': d = -90; break;
      case 'PageDown': d = window.innerHeight * 0.88; break;
      case 'PageUp': d = -window.innerHeight * 0.88; break;
      case ' ': d = (e.shiftKey ? -1 : 1) * window.innerHeight * 0.88; break;
      case 'Home': if (!sActive) { sCur = window.scrollY; } sTarget = 0; sActive = true; e.preventDefault(); return;
      case 'End': if (!sActive) { sCur = window.scrollY; } sTarget = maxScroll(); sActive = true; e.preventDefault(); return;
      default: return;
    }
    e.preventDefault();
    if (!sActive) { sCur = window.scrollY; sTarget = sCur; }
    sTarget = clamp(sTarget + d, 0, maxScroll());
    sActive = true;
  });

  window.addEventListener('scroll', () => {
    if (!sActive) { sCur = window.scrollY; sTarget = sCur; }
  }, { passive: true });

  function scrollToY(y) {
    y = clamp(y, 0, maxScroll());
    if (sEnabled) { if (!sActive) sCur = window.scrollY; sTarget = y; sActive = true; }
    else window.scrollTo({ top: y, left: 0, behavior: motionOn() ? 'smooth' : 'auto' });
  }

  document.addEventListener('click', (e) => {
    const a = e.target.closest && e.target.closest('a[href^="#"]');
    if (!a) return;
    const id = a.getAttribute('href');
    if (id === '#') return;
    const target = id === '#top' ? $('#top') : document.querySelector(id);
    if (!target) return;
    e.preventDefault();
    let y = 0;
    if (id !== '#top') y = target.getBoundingClientRect().top + window.scrollY;
    scrollToY(y);
    /* a mouse or touch click must not leave a focus frame behind; keyboard users keep theirs */
    if (e.detail > 0 && document.activeElement === a) a.blur();
    else if (id === '#main' || id === '#contact') { target.setAttribute('tabindex', '-1'); target.focus({ preventScroll: true }); }
  });

  /* =====================================================================
     Measurements
     ===================================================================== */
  const hero = { el: $('#top') };
  const print = { el: $('#print') };
  const fly = { el: $('#moments') };
  const scenes = [hero, print, fly];

  const parEls = $$('[data-par]');
  const evs = $$('.ev');
  const howList = $('#how-steps');
  const howItems = howList ? $$('li', howList) : [];
  const mqTrack = $('#mq-track');
  const mega = $('#mega');
  const megaSpan = mega ? mega.firstElementChild : null;
  const foot = $('.foot');

  const M = { par: [], ev: [], how: { top: 0, h: 1 }, howLi: [], foot: { top: 0, h: 1 }, mq: { g: 1 }, tone: [] };
  let flyDepth = 1;
  let flyPlanes = [];

  function absTop(el) { return el.getBoundingClientRect().top + window.scrollY; }

  function measure() {
    vw = window.innerWidth;
    const on = root.classList.contains('motion');
    /* the pinned stage is always 100svh, so scene maths use its height, not the toolbar-dependent innerHeight */
    const stg = $('.stage');
    vh = (on && stg && stg.clientHeight > 100) ? stg.clientHeight : window.innerHeight;

    /* flight: scale (offsets and widths) and scene length */
    if (fly.el) {
      const small = vw < 720;
      const kx = small ? vw / 1180 : clamp(vw / 1366, 0.6, 1.45);
      const kw = small ? 0.76 : kx;
      fly.el.style.setProperty('--kx', kx.toFixed(3));
      fly.el.style.setProperty('--kw', kw.toFixed(3));
      let minZ = 0;
      flyPlanes = $$('.plane', fly.el).map((el) => {
        const z = parseFloat(el.style.getPropertyValue('--z')) || 0;
        minZ = Math.min(minZ, z);
        return { el, z, op: -1, tabs: el.matches('button, a') ? [el] : $$('a, button', el) };
      });
      flyDepth = -minZ;
      const lenPx = (flyDepth / 2.15) / 0.94;
      const want = Math.round(lenPx + vh) + 'px';
      if (fly.el.style.getPropertyValue('--fly-h') !== want) fly.el.style.setProperty('--fly-h', want);
    }

    scenes.forEach((s) => {
      if (!s.el) return;
      const r = s.el.getBoundingClientRect();
      s.top = r.top + window.scrollY;
      s.len = Math.max(1, s.el.offsetHeight - vh);
    });

    M.par = parEls.map((el) => { const box = el.parentElement; return { el, top: absTop(box), h: box.offsetHeight, k: parseFloat(el.dataset.par) || 0 }; });
    M.ev = evs.map((ev) => { const n = $('.ev-name', ev); return { n, top: absTop(ev), h: ev.offsetHeight }; });
    if (howList) {
      M.how = { top: absTop(howList), h: howList.offsetHeight };
      M.howLi = howItems.map((li) => ({ li, ring: $('.no', li), top: absTop(li), h: li.offsetHeight, rp: -1 }));
    }
    if (foot) M.foot = { top: absTop(foot), h: foot.offsetHeight };
    M.tone = $$('[data-tone]').map((el) => ({ top: absTop(el), bottom: absTop(el) + el.offsetHeight, tone: el.dataset.tone }));

    /* marquee: one group is a third of the track */
    if (mqTrack) M.mq.g = mqTrack.scrollWidth / 3;

    /* footer wordmark: fit to the viewport width, fully visible */
    if (megaSpan) {
      megaSpan.style.fontSize = '100px';
      megaSpan.style.display = 'inline-block';
      const w100 = megaSpan.getBoundingClientRect().width || 1;
      const fs = (mega.clientWidth * 0.94 / w100) * 100;
      megaSpan.style.fontSize = fs.toFixed(1) + 'px';
      megaSpan.style.display = '';
    }

    if (on) sizeHeroCanvas();
  }

  /* =====================================================================
     1. Hero: the booth, and the light that grows out of its ring
     ===================================================================== */
  const hc = $('#hero-canvas');
  const hx = hc ? hc.getContext('2d') : null;
  let hW = 0, hH = 0, dpr = 1;
  const sprites = [];
  const bokeh = [];

  /* the booth cut-out (545 x 1697): where its lit disc sits, in image fractions */
  const BOOTH = { w: 545, h: 1697, dx: (698 - 505) / 545, dy: (405 - 170) / 1697, rx: 136 / 1697, ry: 204 / 1697 };
  const boothImg = new Image();
  let boothReady = false;
  boothImg.onload = () => { boothReady = true; layoutBooth(); };
  boothImg.src = 'assets/img/booth-cutout.webp';
  const bt = document.createElement('canvas'); // booth, darkened while the lamp is off
  const L = { x: 0, y: 0, w: 0, h: 0, cx: 0, cy: 0, rx: 0, ry: 0 };

  function layoutBooth() {
    if (!boothReady || !hW) return;
    const Hb = Math.min(hH * 0.68, (hW * 0.9) * (BOOTH.h / BOOTH.w));
    const Wb = Hb * BOOTH.w / BOOTH.h;
    L.h = Hb; L.w = Wb;
    L.x = hW / 2 - Wb * 0.46;
    L.y = Math.max(96, hH * 0.115); /* clear of the header links */
    L.cx = L.x + BOOTH.dx * Wb;
    L.cy = L.y + BOOTH.dy * Hb;
    L.rx = BOOTH.rx * Hb; L.ry = BOOTH.ry * Hb;
    bt.width = Math.max(2, Math.round(Wb * dpr)); bt.height = Math.max(2, Math.round(Hb * dpr));
  }

  function makeSprites() {
    if (sprites.length) return;
    [[255, 214, 150], [150, 180, 255], [255, 160, 200], [255, 240, 210]].forEach((c) => {
      const s = document.createElement('canvas');
      s.width = s.height = 128;
      const g = s.getContext('2d');
      const grad = g.createRadialGradient(64, 64, 0, 64, 64, 62);
      grad.addColorStop(0, 'rgba(' + c + ',.55)');
      grad.addColorStop(0.72, 'rgba(' + c + ',.42)');
      grad.addColorStop(0.9, 'rgba(' + c + ',.9)');
      grad.addColorStop(1, 'rgba(' + c + ',0)');
      g.fillStyle = grad;
      g.beginPath(); g.arc(64, 64, 62, 0, Math.PI * 2); g.fill();
      sprites.push(s);
    });
    let seed = 7;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (let i = 0; i < 30; i++) {
      bokeh.push({ x: rnd(), y: rnd(), r: 0.018 + rnd() * 0.075, z: 0.25 + rnd() * 0.75, sp: 0.4 + rnd() * 0.9, ph: rnd() * 6.28, c: Math.floor(rnd() * 4), a: 0.1 + rnd() * 0.3, ox: 0, oy: 0 });
    }
  }
  function sizeHeroCanvas() {
    if (!hc) return;
    dpr = Math.min(window.devicePixelRatio || 1, vw < 760 ? 1.5 : 2);
    hW = hc.clientWidth; hH = hc.clientHeight;
    if (!hW || !hH) return;
    hc.width = Math.round(hW * dpr); hc.height = Math.round(hH * dpr);
    makeSprites();
    layoutBooth();
  }

  /* intro flicker: the lamp catches on */
  function lamp(t) {
    if (introStart < 0) return 0;
    const s = (t - introStart) / 1000;
    /* one gentle rise, no flicker (flashing content can be harmful to some people) */
    return easeInOut(clamp((s - 0.4) / 1.4));
  }

  const heroRef = {
    final: $('.hero-final'), a: $('.hero-a'), b: $('.hero-b'), bIn: $('.hb-in'), cue: $('.hero-cue'), flash: $('.hero-flash'),
    words: $$('#hero-title .wi'), strips: $$('.hero-strips .strip'), copy: $('.hero-copy'),
  };
  const stripBase = [{ r: -7, d: 1 }, { r: 6, d: 0.72 }];

  function updateHero(p, t) {
    if (!hx || !hW) return;
    const lm = lamp(t);
    const Lt = clamp((p - 0.06) / 0.34);
    const e = Lt * 0.5 + (Lt * Lt * (3 - 2 * Lt)) * 0.5;

    hx.setTransform(dpr, 0, 0, dpr, 0, 0);
    hx.globalCompositeOperation = 'source-over';
    hx.fillStyle = '#060607';
    hx.fillRect(0, 0, hW, hH);
    if (p > 0.5) return;

    const mn = Math.min(hW, hH);
    const lightAmt = 0.25 + 0.75 * lm;
    const fade = 1 - smooth(0.26, 0.44, p);

    /* bokeh: warm party lights that shy away from the pointer */
    if (fade > 0.01) {
      const ppx = px, ppy = py;
      for (let i = 0; i < bokeh.length; i++) {
        const b = bokeh[i];
        const bx = ((b.x + Math.sin(t / 5200 * b.sp + b.ph) * 0.03 + mx * 0.02 * b.z + 1) % 1) * hW;
        const by = ((b.y - p * 0.35 * b.z + Math.cos(t / 6100 * b.sp + b.ph) * 0.03 + my * 0.02 * b.z + 2) % 1) * hH;
        const r = b.r * mn * (1 + Lt * 1.4 * b.z);
        const dx = bx - ppx, dy = by - ppy;
        const dist = Math.hypot(dx, dy) || 1;
        const reach = 150 + r;
        const push = dist < reach ? (reach - dist) / reach : 0;
        b.ox = lerp(b.ox, (dx / dist) * push * 70, 0.12);
        b.oy = lerp(b.oy, (dy / dist) * push * 70, 0.12);
        hx.globalAlpha = clamp(b.a * lightAmt * fade * (0.55 + Lt), 0, 1);
        hx.drawImage(sprites[b.c], bx + b.ox - r, by + b.oy - r, r * 2, r * 2);
      }
      hx.globalAlpha = 1;
    }

    /* the booth, slowly pushed in as the light grows */
    const zoom = 1 + 0.08 * e;
    if (boothReady && L.w) {
      const g2 = bt.getContext('2d');
      g2.setTransform(1, 0, 0, 1, 0, 0);
      g2.clearRect(0, 0, bt.width, bt.height);
      g2.drawImage(boothImg, 0, 0, bt.width, bt.height);
      g2.globalCompositeOperation = 'source-atop';
      g2.fillStyle = 'rgba(6,6,7,' + (0.9 * (1 - lm)).toFixed(3) + ')';
      g2.fillRect(0, 0, bt.width, bt.height);
      g2.globalCompositeOperation = 'source-over';

      hx.save();
      hx.translate(L.cx, L.cy);
      hx.scale(zoom, zoom);
      hx.translate(-L.cx, -L.cy);
      /* the floor under the legs */
      const fx = L.x + L.w * 0.5, fy = L.y + L.h * 0.985;
      hx.save();
      hx.translate(fx, fy);
      hx.scale(1, 0.28);
      const fg = hx.createRadialGradient(0, 0, 0, 0, 0, L.w * 1.3);
      fg.addColorStop(0, 'rgba(255,214,150,' + (0.16 * lm) + ')');
      fg.addColorStop(1, 'rgba(255,214,150,0)');
      hx.fillStyle = fg;
      hx.beginPath(); hx.arc(0, 0, L.w * 1.3, 0, Math.PI * 2); hx.fill();
      hx.restore();
      /* warm halo around the disc */
      hx.globalCompositeOperation = 'lighter';
      const hg = hx.createRadialGradient(L.cx, L.cy, L.ry * 0.5, L.cx, L.cy, L.ry * 3.1);
      hg.addColorStop(0, 'rgba(255,224,170,' + (0.34 * lm) + ')');
      hg.addColorStop(1, 'rgba(255,214,150,0)');
      hx.fillStyle = hg;
      hx.beginPath(); hx.arc(L.cx, L.cy, L.ry * 3.1, 0, Math.PI * 2); hx.fill();
      hx.globalCompositeOperation = 'source-over';
      hx.drawImage(bt, L.x, L.y, L.w, L.h);
      hx.globalCompositeOperation = 'lighter';
      hx.globalAlpha = 0.3 * lm;
      hx.drawImage(bt, L.x, L.y, L.w, L.h);
      hx.globalAlpha = 1;
      hx.globalCompositeOperation = 'source-over';
      hx.restore();
    }

    /* the circle of light that grows out of the ring */
    if (Lt > 0) {
      const base = (L.ry || mn * 0.1) * 0.22;
      const diag = Math.hypot(hW, hH);
      const K = (diag * 1.4) / base;
      const R = base * Math.pow(K, e);
      const cx = L.cx || hW / 2, cy = L.cy || hH * 0.3;
      hx.globalCompositeOperation = 'lighter';
      const rg = hx.createRadialGradient(cx, cy, 0, cx, cy, R * 1.32);
      const a = lm;
      rg.addColorStop(0, 'rgba(255,252,242,' + a + ')');
      rg.addColorStop(0.7, 'rgba(255,246,224,' + (0.97 * a) + ')');
      rg.addColorStop(0.8, 'rgba(255,234,196,' + (0.5 * a) + ')');
      rg.addColorStop(1, 'rgba(255,222,165,0)');
      hx.fillStyle = rg;
      hx.beginPath(); hx.arc(cx, cy, R * 1.32, 0, Math.PI * 2); hx.fill();
      hx.globalCompositeOperation = 'source-over';
    }
  }

  function updateHeroDom(p) {
    const r = heroRef;
    r.flash.style.opacity = smooth(0.36, 0.47, p).toFixed(3);
    r.final.style.opacity = p > 0.47 ? '1' : '0';

    const aOut = 1 - smooth(0.05, 0.12, p);
    r.a.style.opacity = (aOut * smooth(0, 0.05, p + (introStart > 0 ? 0.05 : 0))).toFixed(3);
    r.a.style.transform = 'translate3d(0,' + (-p * 120).toFixed(1) + 'px,0)';
    r.a.style.fontWeight = String(Math.round(100 + 500 * win(p, 0, 0.1)));

    const bIn = easeOutExpo(win(p, 0.13, 0.22));
    const bOut = 1 - smooth(0.31, 0.38, p);
    r.b.style.opacity = (bIn > 0 ? bOut : 0).toFixed(3);
    r.bIn.style.transform = 'translate3d(0,' + ((1 - bIn) * 165).toFixed(1) + '%,0)';
    r.b.style.fontWeight = String(Math.round(100 + 800 * smooth(0.14, 0.34, p)));
    r.b.style.overflow = 'hidden';
    if (r.cue) r.cue.style.opacity = (1 - smooth(0.0, 0.04, p)).toFixed(3);

    r.words.forEach((w, i) => {
      const t = easeOutExpo(win(p, 0.48 + i * 0.02, 0.6 + i * 0.02));
      w.style.transform = 'translate3d(0,' + ((1 - t) * 135).toFixed(1) + '%,0)';
    });
    r.strips.forEach((s, i) => {
      const b = stripBase[i] || stripBase[0];
      const t = easeOutExpo(win(p, 0.53 + i * 0.05, 0.74 + i * 0.05));
      const drift = 0;
      s.style.transform = 'translate3d(0,' + ((1 - t) * 170 + drift * (p > 0.74 ? 1 : 0)).toFixed(1) + '%,0) rotate(' + (b.r + (1 - t) * (i ? -9 : 9)).toFixed(2) + 'deg)';
    });
    const c = easeOutExpo(win(p, 0.64, 0.78));
    r.copy.style.opacity = c.toFixed(3);
    r.copy.style.transform = 'translate3d(0,' + ((1 - c) * 36).toFixed(1) + 'px,0)';
    hero.el.classList.toggle('h-done', p > 0.72);
  }

  function resetHero() {
    const r = heroRef;
    [r.a, r.b, r.bIn, r.flash, r.copy, r.final].forEach((el) => { if (el) el.removeAttribute('style'); });
    r.words.forEach((w) => w.removeAttribute('style'));
    r.strips.forEach((s) => s.removeAttribute('style'));
    hero.el.classList.add('h-done');
  }

  /* =====================================================================
     2. The three steps
     ===================================================================== */
  const prSteps = $$('#print .step').map((el) => ({
    el,
    word: $('.st-word span', el),
    text: $('.st-text', el),
    ways: $('.st-ways', el),
    media: $$('.st-media', el),
    apps: $$('.app', el),
  }));
  const prFlash = $('.st-flash');
  const prVideo = $('#print-video');
  const prVideoBox = prVideo ? prVideo.parentElement : null;
  const vidBtn = $('.vid-toggle');
  let vidPaused = false;
  if (vidBtn) vidBtn.addEventListener('click', () => { vidPaused = !vidPaused; vidBtn.setAttribute('aria-pressed', String(vidPaused)); vidBtn.setAttribute('aria-label', vidPaused ? 'הפעלת הסרטון' : 'עצירת הסרטון'); if (prVideo) { if (vidPaused) prVideo.pause(); else prVideo.play().catch(() => {}); } });
  const TILT = [-4, 0, 4];

  function updatePrint(p, t) {
    const n = prSteps.length;
    let pulse = 0;
    prSteps.forEach((s, i) => {
      const a = i / n, b = (i + 1) / n;
      /* one continuous hand-over: the old step leaves while the new one is already arriving */
      const t3 = 1 / n; /* windows are fractions of one step, so the hand-over stays smooth however short the scene is */
      const enter = i === 0 ? 1 : easeInOut(win(p, a - 0.2 * t3, a + 0.25 * t3));
      const exit = i < n - 1 ? easeInOut(win(p, b - 0.25 * t3, b + 0.2 * t3)) : 0;
      const u = clamp((p - a) * n); /* progress inside this step, so something always moves while you scroll */
      s.word.style.transform = 'translate3d(' + ((u - 0.5) * -14).toFixed(1) + 'px,' + (((1 - enter) * 150) - exit * 150).toFixed(1) + '%,0)';

      const tin = i === 0 ? 1 : easeInOut(win(p, a - 0.14 * t3, a + 0.3 * t3));
      const to = (i === 0 && p < 0.01 ? 1 : tin) * (1 - smooth(0, 0.8, exit));
      const ty = ((1 - tin) * 22 - exit * 18 + (u - 0.5) * -10).toFixed(1);
      s.text.style.opacity = to.toFixed(3);
      s.text.style.transform = 'translate3d(0,' + ty + 'px,0)';
      if (s.ways) { s.ways.style.opacity = to.toFixed(3); s.ways.style.transform = 'translate3d(0,' + ty + 'px,0)'; }

      /* the photo wipes in quickly, with a soft ease, while the previous one lifts away */
      const m = i === 0 ? 1 : easeInOut(win(p, a - 0.2 * t3, a + 0.2 * t3));
      s.media.forEach((md, k) => {
        const tilt = i === 1 ? (k ? -5 : 2) : (TILT[i] || 0);
        md.style.opacity = (clamp(m * 6) * (1 - smooth(0.2, 1, exit))).toFixed(3);
        md.style.clipPath = 'inset(0 0 ' + ((1 - m) * 100).toFixed(1) + '% 0)';
        md.style.transform = 'translate3d(0,' + (((1 - m) * 36) - exit * 34 + (u - 0.5) * -30).toFixed(1) + 'px,0) rotate(' + (tilt + (u - 0.5) * 2).toFixed(2) + 'deg) scale(' + (0.97 + 0.03 * m + (u - 0.5) * 0.03).toFixed(3) + ')';
      });
      if (i > 0) pulse = Math.max(pulse, 1 - Math.abs((p - a) / (0.16 * t3)));

      s.apps.forEach((ap, j) => {
        const k = win(p, a + 0.07 + j * 0.034, a + 0.125 + j * 0.034);
        const pop = k <= 0 ? 0 : easeOutBack(k);
        const fl = Math.sin(t / 1000 + j * 1.6) * 7 * k;
        const sx = (1 - Math.min(1, k)) * -150; /* they fly out from the photo */
        ap.style.opacity = clamp(k * 4).toFixed(2);
        ap.style.transform = 'translate3d(' + sx.toFixed(1) + 'px,' + fl.toFixed(1) + 'px,0) scale(' + Math.max(0, pop).toFixed(3) + ')';
      });

      s.el.style.pointerEvents = (enter > 0.5 && exit < 0.5) ? 'auto' : 'none';
    });
    if (prFlash) prFlash.style.opacity = (0.12 * clamp(pulse)).toFixed(3);

    if (prVideo && prVideo.dataset.src) {
      const active = p > 1 / 3 - 0.01 && p < 2 / 3 + 0.01;
      if (!prVideo.src) prVideo.src = prVideo.dataset.src;
      if (active && !vidPaused) prVideo.play().catch(() => {}); else prVideo.pause();
    }
  }
  if (prVideo) prVideo.addEventListener('loadeddata', () => { if (prVideoBox) prVideoBox.classList.add('has-video'); });
  function resetPrint() {
    prSteps.forEach((s) => {
      [s.word, s.text, s.ways, s.el].concat(s.media, s.apps).forEach((el) => { if (el) el.removeAttribute('style'); });
    });
    if (prFlash) prFlash.removeAttribute('style');
    if (prVideo) prVideo.pause();
  }

  /* =====================================================================
     3. Flight through the photos
     ===================================================================== */
  const flyWorld = $('#fly-world');
  const flyBar = $('.fly-bar span');
  let flyTilt = { x: 0, y: 0 };
  function updateFly(p) {
    if (!flyWorld) return;
    const Z = clamp(p / 0.94) * flyDepth;
    flyTilt.x = lerp(flyTilt.x, mx, 0.06);
    flyTilt.y = lerp(flyTilt.y, my, 0.06);
    const roll = clamp(vel * 0.05, -2.5, 2.5);
    flyWorld.style.transform = 'translate3d(0,0,' + Z.toFixed(1) + 'px) rotateX(' + (flyTilt.y * -0.5).toFixed(3) + 'deg) rotateY(' + (flyTilt.x * 0.8).toFixed(3) + 'deg) rotateZ(' + roll.toFixed(3) + 'deg)';
    for (let i = 0; i < flyPlanes.length; i++) {
      const pl = flyPlanes[i];
      const dz = pl.z + Z;
      const op = smooth(-3300, -2200, dz) * (1 - smooth(280, 640, dz));
      const q = Math.round(op * 100) / 100;
      if (q === pl.op) continue;
      pl.op = q;
      pl.el.style.opacity = String(q);
      const live = q >= 0.6;
      pl.el.style.pointerEvents = live ? 'auto' : 'none';
      pl.tabs.forEach((f) => { f.tabIndex = live ? 0 : -1; });
    }
    if (flyBar) flyBar.style.transform = 'scaleX(' + p.toFixed(4) + ')';
  }
  function resetFly() {
    if (flyWorld) flyWorld.removeAttribute('style');
    flyPlanes.forEach((pl) => { pl.el.style.opacity = ''; pl.el.style.pointerEvents = ''; pl.tabs.forEach((f) => f.removeAttribute('tabindex')); pl.op = -1; });
  }
  /* decode every flight photo up front so nothing pops in grey while flying */
  window.addEventListener('load', () => {
    $$('.shot img').forEach((im) => { if (im.decode) im.decode().catch(() => {}); });
  });

  /* =====================================================================
     Scroll-linked details outside the pinned scenes
     ===================================================================== */
  let mqX = 0;
  function updateLoose(on, t, dt) {
    /* events: names drift sideways as they cross the screen (wide screens only) */
    M.ev.forEach((e, i) => {
      if (!e.n) return;
      if (!on || vw < 860) { if (e.n.style.transform) e.n.style.transform = ''; return; }
      const rel = e.top + e.h / 2 - vy - vh / 2;
      if (Math.abs(rel) > vh * 1.4) return;
      e.n.style.transform = 'translate3d(' + (rel * (i % 2 ? 0.05 : -0.05)).toFixed(1) + 'px,0,0)';
    });
    /* booking steps: the line fills, and every ring counts up like a camera countdown */
    if (howList) {
      const hp = clamp((vy + vh * 0.58 - M.how.top) / (M.how.h * 0.96));
      howList.style.setProperty('--hp', on ? hp.toFixed(3) : '1');
      M.howLi.forEach((o) => {
        const rp = on ? clamp((vy + vh * 0.8 - o.top) / (vh * 0.26)) : 1;
        o.li.classList.toggle('on', !on || (vy + vh * 0.7) > o.top + 20);
        if (!o.ring) return;
        const q = Math.round(rp * 200) / 200;
        if (q !== o.rp) {
          o.rp = q;
          o.ring.style.setProperty('--rp', q.toFixed(3));
          const done = q >= 0.995;
          if (done && !o.ring.classList.contains('done')) {
            o.ring.classList.add('done');
            if (on) { o.ring.classList.remove('burst'); void o.ring.offsetWidth; o.ring.classList.add('burst'); setTimeout(() => o.ring.classList.remove('burst'), 900); }
          } else if (!done && o.ring.classList.contains('done')) o.ring.classList.remove('done');
        }
      });
    }
    /* glasses arches: slow counter-moves inside the arch */
    M.par.forEach((o) => {
      if (!on) { o.el.style.transform = ''; return; }
      const rel = o.top + o.h / 2 - vy - vh / 2;
      if (Math.abs(rel) > vh * 1.5) return;
      o.el.style.transform = 'translate3d(0,' + (rel * o.k).toFixed(1) + 'px,0)';
    });
    /* marquee: speeds up and leans with the scroll */
    if (mqTrack && on) {
      mqX = (mqX + (0.045 * dt + vel * 0.9)) % M.mq.g;
      mqTrack.style.transform = 'translate3d(' + mqX.toFixed(1) + 'px,0,0) skewX(' + clamp(-vel * 0.35, -9, 9).toFixed(2) + 'deg)';
    } else if (mqTrack) mqTrack.style.transform = '';
    /* footer wordmark rises into place */
    if (megaSpan) {
      const mp = on ? clamp((vy + vh - M.foot.top) / (M.foot.h * 0.9)) : 1;
      megaSpan.style.transform = 'translate3d(0,' + ((1 - easeOutExpo(mp)) * 40).toFixed(1) + '%,0)';
    }
  }

  /* header colour follows whatever section is behind it */
  const hdr = $('#hdr');
  let toneNow = '';
  function updateTone() {
    if (!hdr || !M.tone) return;
    const y = vy + 36;
    let tone = 'dark';
    for (let i = 0; i < M.tone.length; i++) {
      const o = M.tone[i];
      if (y >= o.top && y < o.bottom) {
        tone = o.tone;
        if (tone === 'hero') {
          const motion = root.classList.contains('motion');
          tone = (!motion || (y - o.top) / Math.max(1, hero.len || 1) * 0.85 > 0.42) ? 'light' : 'dark';
        }
        break;
      }
    }
    if (tone !== toneNow) { toneNow = tone; hdr.classList.toggle('tone-light', tone === 'light'); if (lastTarget && typeof cursorFor === 'function' && cursor) cursorFor(lastTarget); }
  }

  /* =====================================================================
     Cursor: one shape per part of the page, replacing the system arrow
     ===================================================================== */
  const cursor = $('#cursor');
  const camFlash = $('#cam-flash');
  let cX = -100, cY = -100;
  let curMode = '', curTone = '';
  function setupCursor() {
    const on = mqFine.matches && motionOn() && !root.classList.contains('a11y-contrast');
    root.classList.toggle('has-cursor', on);
  }
  function applyCursorLook(mode, tone) {
    if (!cursor) return;
    if (mode !== curMode) { curMode = mode; cursor.dataset.mode = mode; }
    if (tone !== curTone) { curTone = tone; cursor.dataset.tone = tone; }
  }
  let lastTarget = null;
  function cursorFor(target) {
    if (!target || !target.closest) return;
    lastTarget = target;
    if (target.closest('input, textarea, select, #lightbox')) { cursor.classList.add('native'); return; }
    cursor.classList.remove('native');
    if (target.closest('.hdr, #menu')) { applyCursorLook('bubble', toneNow === 'light' ? 'ink' : 'white'); return; }
    if (target.closest('.float-ctl, .cookie')) { applyCursorLook('bubble', 'ink'); return; }
    const sec = target.closest('[data-cursor]');
    /* the opening turns white while the light floods: the bubble must go dark there */
    const tone = (sec && sec.id === 'top') ? (toneNow === 'light' ? 'ink' : 'warm') : (sec ? sec.dataset.ct : 'warm');
    applyCursorLook('bubble', tone);
  }
  window.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    px = e.clientX; py = e.clientY;
    mx = (px / vw) * 2 - 1; my = (py / vh) * 2 - 1;
    if (cursor) { cursor.classList.add('on'); cursorFor(e.target); }
  }, { passive: true });
  document.addEventListener('pointerleave', () => { if (cursor) cursor.classList.remove('on'); });
  document.addEventListener('pointerover', (e) => {
    if (!cursor) return;
    const t = e.target.closest && e.target.closest('a, button, .shot, label, summary');
    cursor.classList.toggle('big', !!t);
  });
  document.addEventListener('pointerdown', (e) => {
    if (!cursor) return;
    cursor.classList.add('down');
    if (curMode === 'lens' && e.target.closest && e.target.closest('.shot') && camFlash) {
      camFlash.classList.remove('pop'); void camFlash.offsetWidth; camFlash.classList.add('pop');
    }
  });
  document.addEventListener('pointerup', () => cursor && cursor.classList.remove('down'));

  /* =====================================================================
     Main loop
     ===================================================================== */
  let lastT = 0;
  let prevVy = window.scrollY;

  function frame(t) {
    const dt = Math.min(64, t - lastT || 16);
    lastT = t;
    const on = root.classList.contains('motion');

    if (sActive) {
      sCur += (sTarget - sCur) * (1 - Math.pow(1 - 0.115, dt / 16.67));
      if (Math.abs(sTarget - sCur) < 0.35) { sCur = sTarget; sActive = false; }
      window.scrollTo(0, sCur);
    }
    const y = window.scrollY;
    if (sEnabled) vy = y;
    else vy += (y - vy) * (1 - Math.exp(-dt / 85));
    vel = lerp(vel, (vy - prevVy) / (dt / 16.67), 0.2);
    prevVy = vy;

    if (on) {
      scenes.forEach((s) => {
        if (!s.el) return;
        const p = clamp((vy - s.top) / s.len);
        const near = vy > s.top - vh * 1.2 && vy < s.top + s.len + vh * 1.2;
        if (s === hero && near) { const pT = p * 0.85; updateHeroDom(pT); updateHero(pT, t); }
        else if (s === print && near) updatePrint(p, t);
        else if (s === fly && near) updateFly(p);
      });
    }
    updateLoose(on, t, dt);
    updateTone();

    if (root.classList.contains('has-cursor') && cursor) {
      cX = lerp(cX, px, 0.3); cY = lerp(cY, py, 0.3);
      cursor.style.transform = 'translate3d(' + px.toFixed(1) + 'px,' + py.toFixed(1) + 'px,0)';
      cursor.style.setProperty('--lx', (cX - px).toFixed(1) + 'px');
      cursor.style.setProperty('--ly', (cY - py).toFixed(1) + 'px');
    }
    requestAnimationFrame(frame);
  }

  /* =====================================================================
     Setup, motion toggling, intro
     ===================================================================== */
  function applyMotion() {
    const on = motionOn();
    const was = root.classList.contains('motion');
    root.classList.toggle('motion', on);
    sEnabled = on && mqFine.matches;
    if (!on && was) { resetHero(); resetPrint(); resetFly(); }
    setupCursor();
    armSplits();
    measure();
    if (on) sizeHeroCanvas();
    sTarget = sCur = window.scrollY;
  }

  window.addEventListener('a11y-change', applyMotion);
  if (mqReduce.addEventListener) mqReduce.addEventListener('change', applyMotion);
  if (mqFine.addEventListener) mqFine.addEventListener('change', applyMotion);
  let rT = 0;
  window.addEventListener('resize', () => { clearTimeout(rT); rT = setTimeout(() => { if (motionOn() !== root.classList.contains('motion')) applyMotion(); else measure(); }, 120); });
  if ('ResizeObserver' in window) {
    let roT = 0;
    new ResizeObserver(() => { clearTimeout(roT); roT = setTimeout(measure, 150); }).observe(document.body);
  }
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { measure(); });

  applyMotion();
  requestAnimationFrame(frame);

  /* intro: counter, then the cover lifts and the lamp flickers on */
  (() => {
    const n = document.getElementById('loader-n');
    const t0 = performance.now();
    const MIN = 1300;
    let loaded = document.readyState === 'complete';
    let fontsOk = !document.fonts || document.fonts.status === 'loaded';
    if (!loaded) window.addEventListener('load', () => { loaded = true; });
    if (!fontsOk && document.fonts.ready) document.fonts.ready.then(() => { fontsOk = true; });
    let shown = 0;
    const tick = () => {
      const el = performance.now() - t0;
      const ready = loaded && fontsOk && boothReady;
      const target = ready ? clamp(el / MIN) : Math.min(0.9, clamp(el / (MIN * 1.6)));
      shown = lerp(shown, target, 0.2);
      if (n) n.textContent = String(Math.round(shown * 100));
      if (ready && el >= MIN) {
        if (n) n.textContent = '100';
        measure();
        root.classList.remove('is-loading');
        introStart = performance.now();
        return;
      }
      if (el > 6500) { root.classList.remove('is-loading'); introStart = performance.now(); return; }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  })();
})();
