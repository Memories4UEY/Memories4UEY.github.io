(() => {
  'use strict';

  /* A fresh load always starts at the top, and a stale #hash never survives a refresh. */
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  window.addEventListener('pageshow', () => {
    if (location.hash) {
      try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* ignore */ }
    }
    [0, 60, 200, 450].forEach((d) => setTimeout(() => {
      if (window.scrollY !== 0) window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    }, d));
  });

  const yearEl = document.getElementById('year');
  if (yearEl) yearEl.textContent = new Date().getFullYear();

  /* ---------- storage notice ---------- */
  (() => {
    const banner = document.getElementById('cookie-banner');
    const btn = document.getElementById('cookie-accept');
    if (!banner || !btn) return;
    const KEY = 'm4u-cookie-notice-ack';
    let ack = false;
    try { ack = localStorage.getItem(KEY) === '1'; } catch (e) { /* storage unavailable */ }
    if (!ack) banner.hidden = false;
    btn.addEventListener('click', () => {
      banner.hidden = true;
      try { localStorage.setItem(KEY, '1'); } catch (e) { /* storage unavailable */ }
    });
  })();

  /* ---------- full-screen menu ---------- */
  (() => {
    const btn = document.getElementById('menu-btn');
    const menu = document.getElementById('menu');
    if (!btn || !menu) return;
    let timer = 0;
    const set = (open) => {
      clearTimeout(timer);
      btn.setAttribute('aria-expanded', String(open));
      btn.setAttribute('aria-label', open ? 'סגירת תפריט ניווט' : 'פתיחת תפריט ניווט');
      document.documentElement.classList.toggle('menu-open', open);
      document.querySelectorAll('main, footer, .float-ctl').forEach((el) => { el.inert = open; });
      if (open) {
        menu.hidden = false;
        requestAnimationFrame(() => requestAnimationFrame(() => menu.classList.add('open')));
        const first = menu.querySelector('a');
        if (first) setTimeout(() => first.focus({ preventScroll: true }), 120);
      } else {
        menu.classList.remove('open');
        timer = setTimeout(() => { menu.hidden = true; }, 750);
      }
    };
    btn.addEventListener('click', () => set(btn.getAttribute('aria-expanded') !== 'true'));
    menu.addEventListener('click', (e) => { if (e.target.closest('a')) set(false); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && btn.getAttribute('aria-expanded') === 'true') { set(false); btn.focus(); } });
    window.addEventListener('resize', () => { if (window.innerWidth > 980 && btn.getAttribute('aria-expanded') === 'true') set(false); });
  })();

  /* ---------- floating popovers (only one open at a time) ---------- */
  const pops = [];
  function wirePopover(toggleId, popId) {
    const toggle = document.getElementById(toggleId);
    const pop = document.getElementById(popId);
    if (!toggle || !pop) return;
    const api = {
      close() { pop.hidden = true; toggle.setAttribute('aria-expanded', 'false'); },
      open() { pops.forEach((p) => p.close()); pop.hidden = false; toggle.setAttribute('aria-expanded', 'true'); },
      pop, toggle,
    };
    pops.push(api);
    toggle.addEventListener('click', (e) => { e.stopPropagation(); pop.hidden ? api.open() : api.close(); });
    return api;
  }
  wirePopover('contact-toggle', 'contact-pop');
  wirePopover('a11y-toggle', 'a11y-panel');
  document.addEventListener('click', (e) => {
    pops.forEach((p) => { if (!p.pop.hidden && !p.pop.contains(e.target)) p.close(); });
  });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    pops.forEach((p) => { if (!p.pop.hidden) { p.close(); p.toggle.focus(); } });
  });

  /* ---------- accessibility settings ---------- */
  (() => {
    const panel = document.getElementById('a11y-panel');
    if (!panel) return;
    const KEY = 'm4u-a11y';
    const STEPS = ['100%', '112.5%', '125%', '137.5%'];
    let state = { step: 0, contrast: false, motion: false, underline: false };
    try { const s = JSON.parse(localStorage.getItem(KEY)); if (s) state = Object.assign(state, s); } catch (e) { /* ignore */ }

    function apply() {
      const root = document.documentElement;
      root.style.fontSize = STEPS[state.step] || STEPS[0];
      root.classList.toggle('a11y-contrast', state.contrast);
      root.classList.toggle('a11y-no-motion', state.motion);
      root.classList.toggle('a11y-underline-links', state.underline);
      const tg = document.getElementById('a11y-toggle');
      if (tg) { const active = state.step > 0 || state.contrast || state.motion || state.underline; tg.classList.toggle('is-on', active); tg.setAttribute('aria-label', active ? 'תפריט נגישות, יש הגדרות פעילות' : 'פתיחת תפריט נגישות'); }
      [['contrast', state.contrast], ['motion', state.motion], ['underline', state.underline]].forEach(([k, v]) => {
        const b = panel.querySelector('[data-a11y="' + k + '"]');
        if (b) b.setAttribute('aria-pressed', String(v));
      });
    }
    apply();
    panel.addEventListener('click', (e) => {
      const b = e.target.closest('[data-a11y]');
      if (!b) return;
      const a = b.dataset.a11y;
      if (a === 'text-inc') state.step = Math.min(state.step + 1, STEPS.length - 1);
      else if (a === 'text-dec') state.step = Math.max(state.step - 1, 0);
      else if (a === 'contrast') state.contrast = !state.contrast;
      else if (a === 'motion') state.motion = !state.motion;
      else if (a === 'underline') state.underline = !state.underline;
      else if (a === 'reset') state = { step: 0, contrast: false, motion: false, underline: false };
      apply();
      window.dispatchEvent(new Event('a11y-change'));
      try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e2) { /* ignore */ }
    });
  })();

  /* ---------- lightbox ---------- */
  (() => {
    const box = document.getElementById('lightbox');
    const shots = Array.from(document.querySelectorAll('.shot'));
    if (!box || !shots.length) return;
    const img = document.getElementById('lb-img');
    const cap = document.getElementById('lb-cap');
    let idx = 0;
    let opener = null;

    function show(i) {
      idx = (i + shots.length) % shots.length;
      const s = shots[idx];
      img.src = s.dataset.full;
      img.alt = s.dataset.alt || '';
      cap.textContent = s.dataset.alt || '';
    }
    function open(i, from) {
      opener = from;
      show(i);
      box.hidden = false;
      document.body.style.overflow = 'hidden';
      document.querySelectorAll('main, footer, .float-ctl, #hdr').forEach((el) => { el.inert = true; });
      box.querySelector('.lb-close').focus();
    }
    function close() {
      box.hidden = true;
      document.body.style.overflow = '';
      document.querySelectorAll('main, footer, .float-ctl, #hdr').forEach((el) => { el.inert = false; });
      if (opener) opener.focus();
    }
    shots.forEach((s, i) => s.addEventListener('click', () => open(i, s)));
    box.querySelector('.lb-close').addEventListener('click', close);
    box.querySelector('.lb-prev').addEventListener('click', () => show(idx - 1));
    box.querySelector('.lb-next').addEventListener('click', () => show(idx + 1));
    box.addEventListener('click', (e) => { if (e.target === box) close(); });
    document.addEventListener('keydown', (e) => {
      if (box.hidden) return;
      if (e.key === 'Tab') {
        const f = Array.from(box.querySelectorAll('button')).filter((b) => !b.hidden);
        const first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
        return;
      }
      if (e.key === 'Escape') close();
      else if (e.key === 'ArrowLeft') show(idx + 1);
      else if (e.key === 'ArrowRight') show(idx - 1);
    });
  })();

  /* ---------- contact form, hands off to WhatsApp or Email ---------- */
  (() => {
    const form = document.getElementById('contact-form');
    if (!form) return;
    const summary = document.getElementById('form-summary');
    const summaryList = document.getElementById('form-summary-list');
    const success = document.getElementById('form-success');
    const NUMBER = '972559696120';

    const f = {
      name: { el: document.getElementById('field-name'), label: 'שם מלא' },
      phone: { el: document.getElementById('field-phone'), label: 'טלפון' },
      eventType: { el: document.getElementById('field-event-type'), label: 'סוג האירוע' },
      eventDate: { el: document.getElementById('field-event-date') },
      message: { el: document.getElementById('field-message') },
      consent: { el: document.getElementById('field-consent'), label: 'אישור מדיניות הפרטיות' },
    };

    function setError(key, msg) {
      const el = f[key].el;
      const out = document.getElementById('error-' + key);
      if (msg) { el.setAttribute('aria-invalid', 'true'); out.textContent = msg; out.classList.add('show'); }
      else { el.removeAttribute('aria-invalid'); out.textContent = ''; out.classList.remove('show'); }
    }
    function validate() {
      const errs = [];
      if (!f.name.el.value.trim()) { setError('name', 'נא להזין שם מלא'); errs.push('name'); } else setError('name', '');
      const digits = f.phone.el.value.replace(/\D/g, '');
      if (!f.phone.el.value.trim()) { setError('phone', 'נא להזין מספר טלפון'); errs.push('phone'); }
      else if (digits.length < 9 || digits.length > 10) { setError('phone', 'מספר הטלפון אינו תקין'); errs.push('phone'); }
      else setError('phone', '');
      if (!f.eventType.el.value) { setError('eventType', 'נא לבחור סוג אירוע'); errs.push('eventType'); } else setError('eventType', '');
      if (!f.consent.el.checked) { setError('consent', 'יש לאשר את מדיניות הפרטיות כדי לשלוח את הפנייה'); errs.push('consent'); } else setError('consent', '');
      return errs;
    }
    ['name', 'phone', 'eventType'].forEach((k) => f[k].el.addEventListener('blur', validate));

    function lines() {
      const l = [
        'היי, אשמח לבדוק זמינות לעמדת צילום',
        'שם: ' + f.name.el.value.trim(),
        'טלפון: ' + f.phone.el.value.trim(),
        'סוג אירוע: ' + f.eventType.el.options[f.eventType.el.selectedIndex].text,
      ];
      if (f.eventDate.el.value) l.push('תאריך משוער: ' + f.eventDate.el.value);
      if (f.message.el.value.trim()) l.push('הודעה: ' + f.message.el.value.trim());
      return l;
    }

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      success.classList.remove('show');
      const errs = validate();
      if (errs.length) {
        summaryList.replaceChildren();
        errs.forEach((k) => {
          const li = document.createElement('li');
          const a = document.createElement('a');
          a.href = '#' + f[k].el.id;
          a.textContent = f[k].label;
          a.addEventListener('click', (ev) => { ev.preventDefault(); f[k].el.focus(); });
          li.appendChild(a);
          summaryList.appendChild(li);
        });
        summary.classList.add('show');
        summary.focus();
        return;
      }
      summary.classList.remove('show');
      const channel = (e.submitter && e.submitter.dataset.channel) || 'whatsapp';
      const text = lines().join('\n');
      if (channel === 'email') {
        const subject = encodeURIComponent('בקשה לבדיקת זמינות, ' + f.name.el.value.trim());
        window.location.href = 'mailto:memories4u.photo@gmail.com?subject=' + subject + '&body=' + encodeURIComponent(text);
      } else {
        window.open('https://wa.me/' + NUMBER + '?text=' + encodeURIComponent(text), '_blank', 'noopener');
      }
      success.classList.add('show');
      success.setAttribute('tabindex', '-1');
      success.focus();
    });
  })();

  /* ---------- faq accordion ---------- */
  (() => {
    const root = document.getElementById('qa');
    if (!root) return;
    root.addEventListener('click', (e) => {
      const b = e.target.closest('button[aria-expanded]');
      if (!b) return;
      const open = b.getAttribute('aria-expanded') !== 'true';
      b.setAttribute('aria-expanded', String(open));
      const panel = document.getElementById(b.getAttribute('aria-controls'));
      if (panel) panel.classList.toggle('open', open);
    });
  })();
})();

/* ---------- contact fans: the logo opens on click, "יצירת קשר" opens on hover ---------- */
(() => {
  'use strict';
  const fine = window.matchMedia('(hover: hover) and (pointer: fine)');
  const fans = [];
  const a11yPanel = () => document.getElementById('a11y-panel');
  function closeA11y() {
    const pan = a11yPanel();
    const tg = document.getElementById('a11y-toggle');
    if (pan && !pan.hidden) { pan.hidden = true; if (tg) tg.setAttribute('aria-expanded', 'false'); }
  }
  function wire(wrapId, btnId, fanId, hover, dir) {
    const wrap = document.getElementById(wrapId);
    const btn = document.getElementById(btnId);
    const fan = document.getElementById(fanId);
    if (!wrap || !btn || !fan) return;
    let timer = 0;
    const DX = dir === 'down' ? -1 : 1;
    const DY = dir === 'down' ? 1 : -1;
    /* a symmetric quarter fan: equal steps from straight out to sideways, labels pushed outward by exactly what they need */
    function layout() {
      const items = Array.from(fan.children);
      const n = items.length;
      const small = window.innerWidth < 760;
      const R = small ? 165 : 215;
      const span = (dir === 'down' ? 86 : 88) * Math.PI / 180;
      items.forEach((li, i) => {
        const a = n > 1 ? (i * span) / (n - 1) : 0;
        const nx = Math.sin(a) * DX, ny = Math.cos(a) * DY;
        const icon = li.firstElementChild;
        const ir = (icon ? icon.offsetWidth : 50) / 2;
        const em = icon ? icon.querySelector('em') : null;
        const w = em ? em.offsetWidth : 80, h = em ? em.offsetHeight : 24;
        const dist = ir + 10 + Math.abs(nx) * (w / 2) + Math.abs(ny) * (h / 2);
        li.style.setProperty('--tx', (nx * R).toFixed(1) + 'px');
        li.style.setProperty('--ty', (ny * R).toFixed(1) + 'px');
        if (em) { em.style.setProperty('--ex', (nx * dist).toFixed(1) + 'px'); em.style.setProperty('--ey', (ny * dist).toFixed(1) + 'px'); }
      });
    }
    const api = {
      isOpen: () => fan.classList.contains('open'),
      open() {
        fans.forEach((f) => { if (f !== api) f.close(); });
        closeA11y();
        clearTimeout(timer);
        layout();
        fan.inert = false;
        fan.classList.add('open');
        btn.setAttribute('aria-expanded', 'true');
      },
      close() {
        fan.classList.remove('open');
        fan.inert = true;
        btn.setAttribute('aria-expanded', 'false');
      },
      btn, wrap,
    };
    fans.push(api);
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (hover && fine.matches) api.open(); /* with a mouse the hover already opened it, a click keeps it open */
      else if (api.isOpen()) api.close(); else api.open();
    });
    if (hover) {
      wrap.addEventListener('pointerenter', (e) => { if (e.pointerType === 'touch') return; clearTimeout(timer); const pan = a11yPanel(); if (fine.matches && !(pan && !pan.hidden)) api.open(); });
      wrap.addEventListener('pointerleave', (e) => { if (e.pointerType === 'touch') return; timer = setTimeout(api.close, 350); });
    }
  }
  wire('logo-wrap', 'logo-btn', 'logo-fan', false, 'down');
  /* opening the accessibility panel closes any open fan, so they never overlap */
  const a11yBtn = document.getElementById('a11y-toggle');
  if (a11yBtn) a11yBtn.addEventListener('click', () => fans.forEach((f) => f.close()), true);
  wire('contact-wrap', 'contact-toggle', 'contact-fan', true, 'up');
  document.addEventListener('click', (e) => {
    fans.forEach((f) => { if (f.isOpen() && !f.wrap.contains(e.target)) f.close(); });
  });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    fans.forEach((f) => { if (f.isOpen()) { f.close(); f.btn.focus(); } });
  });
})();
