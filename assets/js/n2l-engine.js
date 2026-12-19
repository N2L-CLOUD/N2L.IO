/* ==========================================================================
   n2l-engine.js — Unified Obsidian Subpage Navigation, 3D Spatial Field,
   Full-Viewport 1-Scroll / 1-Swipe Lab Stage Director, 7 Bespoke 3D Lab
   Animations, Reveals & Formspree AJAX
   ========================================================================== */
(function () {
  'use strict';

  var reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  var prefersReducedMotion = function () { return reducedMotionQuery.matches; };
  var finePointer = function () { return window.matchMedia('(hover: hover) and (pointer: fine)').matches; };

  var clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
  var lerp = function (a, b, t) { return a + (b - a) * t; };
  var smoothstep = function (e0, e1, x) {
    var t = clamp((x - e0) / (e1 - e0), 0, 1);
    return t * t * (3 - 2 * t);
  };

  var subpageState = {
    fieldFrames: 0,
    labFrames: 0,
    labMode: null,
    step: 0,
    totalSteps: 1,
    stepTarget: 0,
    stepSmooth: 0,
    listeners: []
  };

  /* ------------------------------------------------------------------------
     1. Sticky Header Scroll State & Mobile Drawer
     ------------------------------------------------------------------------ */
  function initNavigation() {
    var header = document.getElementById('site-header');
    var menuBtn = document.getElementById('mobile-menu-btn');
    var drawer = document.getElementById('mobile-drawer');

    if (header) {
      var updateScroll = function () {
        header.classList.toggle('is-scrolled', window.scrollY > 24 || subpageState.step > 0);
      };
      updateScroll();
      window.addEventListener('scroll', updateScroll, { passive: true });
      subpageState.listeners.push(updateScroll);
    }

    if (menuBtn && drawer) {
      var closeDrawer = function () {
        drawer.hidden = true;
        menuBtn.setAttribute('aria-expanded', 'false');
        menuBtn.textContent = 'Menu';
        document.body.style.overflow = '';
      };

      var openDrawer = function () {
        drawer.hidden = false;
        menuBtn.setAttribute('aria-expanded', 'true');
        menuBtn.textContent = 'Close';
        document.body.style.overflow = 'hidden';
      };

      menuBtn.addEventListener('click', function () {
        if (drawer.hidden) openDrawer();
        else closeDrawer();
      });

      drawer.querySelectorAll('a').forEach(function (link) {
        link.addEventListener('click', closeDrawer);
      });

      window.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && !drawer.hidden) closeDrawer();
      });

      window.addEventListener('resize', function () {
        if (window.innerWidth > 1099 && !drawer.hidden) closeDrawer();
      });
    }
  }

  /* ------------------------------------------------------------------------
     2. Subtle Scroll Reveals (for non-stage editorial subpages)
     ------------------------------------------------------------------------ */
  function initReveals() {
    var revealEls = document.querySelectorAll('.reveal');
    if (!revealEls.length) return;

    if (!prefersReducedMotion() && 'IntersectionObserver' in window) {
      var obs = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            obs.unobserve(entry.target);
          }
        });
      }, { threshold: 0.06, rootMargin: '0px 0px -20px 0px' });

      revealEls.forEach(function (el) { obs.observe(el); });
    } else {
      revealEls.forEach(function (el) { el.classList.add('is-visible'); });
    }
  }

  /* ------------------------------------------------------------------------
     3. AJAX Formspree Handler
     ------------------------------------------------------------------------ */
  function initForms() {
    document.querySelectorAll('form[data-ajax-form]').forEach(function (form) {
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        var submitBtn = form.querySelector('button[type="submit"]');
        var okMsg = form.parentElement ? form.parentElement.querySelector('[data-form-ok]') : null;
        var errMsg = form.parentElement ? form.parentElement.querySelector('[data-form-err]') : null;
        var origLabel = submitBtn ? submitBtn.textContent : '';

        if (okMsg) okMsg.hidden = true;
        if (errMsg) errMsg.hidden = true;
        if (submitBtn) {
          submitBtn.disabled = true;
          submitBtn.textContent = 'Sending...';
        }

        fetch(form.action, {
          method: 'POST',
          body: new FormData(form),
          headers: { 'Accept': 'application/json' }
        }).then(function (resp) {
          if (resp.ok) {
            form.reset();
            form.hidden = true;
            if (okMsg) okMsg.hidden = false;
          } else {
            if (errMsg) errMsg.hidden = false;
            if (submitBtn) {
              submitBtn.disabled = false;
              submitBtn.textContent = origLabel;
            }
          }
        }).catch(function () {
          if (errMsg) errMsg.hidden = false;
          if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.textContent = origLabel;
          }
        });
      });
    });
  }

  /* ------------------------------------------------------------------------
     4. Full-Viewport 3D Obsidian Perspective Horizon Grid + Starry Depth Field
        (Reacts subtly to scroll AND 1-scroll/1-swipe stage steps!)
     ------------------------------------------------------------------------ */
  function initSubpageObsidianField() {
    if (!document.body || document.body.classList.contains('home-body')) return;
    var cv = document.querySelector('canvas.subpage-obsidian-field');
    if (!cv) {
      cv = document.createElement('canvas');
      cv.className = 'subpage-obsidian-field';
      cv.setAttribute('aria-hidden', 'true');
      document.body.insertBefore(cv, document.body.firstChild);
    }
    var ctx = cv.getContext('2d');
    if (!ctx) return;

    var seed = 88217;
    var rnd = function () {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    var stars = [];
    for (var i = 0; i < 92; i += 1) {
      stars.push({
        x: rnd(),
        y: rnd(),
        vx: (rnd() - 0.5) * 0.009,
        vy: -0.005 - rnd() * 0.012,
        sz: 0.9 + rnd() * 1.5,
        alpha: 0.16 + rnd() * 0.36
      });
    }

    var cw = 1440;
    var ch = 900;
    var syncSize = function () {
      cw = Math.max(300, Math.round(window.innerWidth || 1440));
      ch = Math.max(360, Math.round(window.innerHeight || 900));
      cv.width = cw;
      cv.height = ch;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    };
    syncSize();
    window.addEventListener('resize', syncSize, { passive: true });

    var ptrTX = 0;
    var ptrTY = 0;
    var ptrX = 0;
    var ptrY = 0;
    if (finePointer() && !prefersReducedMotion()) {
      window.addEventListener('pointermove', function (e) {
        ptrTX = clamp((e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2, -1, 1);
        ptrTY = clamp((e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2, -1, 1);
      }, { passive: true });
    }

    var simT = 0;
    var lastNow = performance.now();
    var rafId = null;

    var draw = function () {
      subpageState.fieldFrames += 1;
      ctx.clearRect(0, 0, cw, ch);
      var isNarrow = cw <= 960;
      var scrollShift = (window.scrollY || 0) * 0.00055 + subpageState.stepSmooth * 0.34;
      var scrollZ = (((simT * 0.24 + scrollShift) % 1) + 1) % 1;
      var stepPan = (subpageState.stepSmooth - (subpageState.totalSteps - 1) * 0.5) * 0.024;
      var vpX = cw * (0.50 + ptrX * 0.032 + stepPan) + Math.sin(simT * 0.15) * (cw * 0.022);
      var horizonY = isNarrow ? Math.min(ch * 0.44, 380) : ch * (0.45 + ptrY * 0.015);

      var rows = 13;
      for (var r = 0; r < rows; r += 1) {
        var depth = Math.pow((r + scrollZ) / rows, 2.15);
        var y = horizonY + depth * (ch - horizonY);
        ctx.strokeStyle = 'rgba(245, 245, 243, ' + clamp(depth * 0.18, 0.014, 0.16).toFixed(3) + ')';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(cw, y);
        ctx.stroke();
      }

      var cols = isNarrow ? 12 : 16;
      for (var c = -cols; c <= cols; c += 1) {
        var xBot = vpX + c * (cw * (isNarrow ? 0.15 : 0.125));
        var a = (1 - (Math.abs(c) / cols) * 0.70) * 0.12;
        ctx.strokeStyle = 'rgba(245, 245, 243, ' + a.toFixed(3) + ')';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(vpX, horizonY);
        ctx.lineTo(xBot, ch + 30);
        ctx.stroke();
      }

      var scanX = ((simT * 0.105) % 1.32 - 0.16) * cw;
      var bGrad = ctx.createLinearGradient(scanX - 160, 0, scanX + 160, 0);
      bGrad.addColorStop(0, 'rgba(245, 245, 243, 0)');
      bGrad.addColorStop(0.5, 'rgba(255, 255, 255, 0.055)');
      bGrad.addColorStop(1, 'rgba(245, 245, 243, 0)');
      ctx.fillStyle = bGrad;
      ctx.fillRect(scanX - 160, 0, 320, ch);

      var clearTop = isNarrow ? 132 : 112;
      var count = isNarrow ? 58 : stars.length;
      for (var s = 0; s < count; s += 1) {
        var p = stars[s];
        var px = (((p.x + simT * p.vx - stepPan * 0.35) % 1) + 1) % 1;
        var py = (((p.y + simT * p.vy - scrollShift * 0.18) % 1) + 1) % 1;
        var sx = px * cw;
        var sy = py * ch;
        if (sy < clearTop) continue;
        var near = Math.exp(-Math.pow((sx - scanX) / 140, 2));
        ctx.fillStyle = 'rgba(245, 245, 243, ' + clamp(p.alpha * 0.68 + near * 0.28, 0.04, 0.64).toFixed(3) + ')';
        ctx.beginPath();
        ctx.arc(sx, sy, p.sz * 0.85, 0, Math.PI * 2);
        ctx.fill();
      }

      var topH = isNarrow ? Math.min(ch * 0.26, 190) : Math.min(ch * 0.30, 250);
      var topCush = ctx.createLinearGradient(0, 0, 0, topH);
      topCush.addColorStop(0, 'rgba(5, 6, 8, 0.92)');
      topCush.addColorStop(0.65, 'rgba(5, 6, 8, 0.52)');
      topCush.addColorStop(1, 'rgba(5, 6, 8, 0)');
      ctx.fillStyle = topCush;
      ctx.fillRect(0, 0, cw, topH);
    };

    var tick = function (now) {
      rafId = null;
      if (document.hidden) return;
      var dt = clamp((now - lastNow) / 1000, 0.001, 0.05);
      lastNow = now;
      if (!prefersReducedMotion()) simT += dt;
      ptrX = lerp(ptrX, ptrTX, Math.min(1, dt * 4.5));
      ptrY = lerp(ptrY, ptrTY, Math.min(1, dt * 4.5));
      draw();
      if (!prefersReducedMotion()) rafId = requestAnimationFrame(tick);
    };

    var start = function () {
      if (document.hidden) return;
      if (prefersReducedMotion()) {
        draw();
        return;
      }
      if (rafId === null) {
        lastNow = performance.now();
        rafId = requestAnimationFrame(tick);
      }
    };

    document.addEventListener('visibilitychange', function () {
      if (!document.hidden) start();
    });

    draw();
    start();
  }

  /* ------------------------------------------------------------------------
     5. Full-Viewport 1-Scroll / 1-Swipe Lab Stage Director
        (Matches Homepage Cinema Choreography Across Desktop & Mobile!)
     ------------------------------------------------------------------------ */
  function initLabPageDirector() {
    var viewport = document.getElementById('labpage-viewport');
    if (!viewport) return null;

    var labType = viewport.getAttribute('data-labpage') || 'spatial';
    var railBtns = Array.prototype.slice.call(viewport.querySelectorAll('.labpage-rail-btn[data-lp-btn]'));
    var cards = Array.prototype.slice.call(viewport.querySelectorAll('.labpage-card[data-lp-panel]'));
    var detailBtns = Array.prototype.slice.call(viewport.querySelectorAll('[data-lp-details-toggle]'));
    var telemetryEl = document.getElementById('labpage-telemetry-text');
    var progFill = document.getElementById('labpage-progress-fill');

    var TELEMETRY_MAP = {
      spatial: [
        '01 / 03 \u00B7 SATALYTICS \u00B7 SATELLITE SAR & GLOBAL GRID QUEUES',
        '02 / 03 \u00B7 ORBITARIUM \u00B7 LIVE NASA EPHEMERIS & ORBITAL MECHANICS',
        '03 / 03 \u00B7 ATLAS WORLD MODELS \u00B7 3D SPACE ROBOTICS TRAINING SIM'
      ],
      applied: [
        '01 / 02 \u00B7 ANUBIS \u00B7 CROSS-FIELD NEURAL & PHYSICS PIPELINE',
        '02 / 02 \u00B7 VECTORSCOPE CYBER \u00B7 REAL-TIME AI THREAT MONITORING'
      ],
      media: [
        '01 / 02 \u00B7 TEKBEACON.ORG \u00B7 PLAIN-LANGUAGE SCIENCE VIDEO BROADCASTS',
        '02 / 02 \u00B7 TEKBEACON.ORG \u00B7 ZERO-PAYWALL TECHNICAL REPORTS & SOURCE TRAILS'
      ]
    };

    var total = Math.max(1, cards.length);
    subpageState.totalSteps = total;

    var collapseDetails = function () {
      viewport.querySelectorAll('.labpage-card.is-mob-expanded').forEach(function (c) {
        c.classList.remove('is-mob-expanded');
        c.scrollTop = 0;
      });
      detailBtns.forEach(function (b) {
        b.setAttribute('aria-expanded', 'false');
        b.textContent = 'Details +';
      });
    };

    detailBtns.forEach(function (btn) {
      btn.addEventListener('click', function (e) {
        e.stopPropagation();
        var card = btn.closest('.labpage-card');
        if (!card) return;
        var willOpen = !card.classList.contains('is-mob-expanded');
        if (willOpen) collapseDetails();
        card.classList.toggle('is-mob-expanded', willOpen);
        if (!willOpen) card.scrollTop = 0;
        btn.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
        btn.textContent = willOpen ? 'Less \u2212' : 'Details +';
      });
    });

    var goToStep = function (idx, updateHash) {
      var next = clamp(Math.round(idx), 0, total - 1);
      var changed = next !== subpageState.step;
      subpageState.step = next;
      subpageState.stepTarget = next;
      if (changed) collapseDetails();

      railBtns.forEach(function (btn) {
        var on = Number(btn.getAttribute('data-lp-btn')) === next;
        btn.classList.toggle('is-active', on);
        btn.setAttribute('aria-selected', on ? 'true' : 'false');
        btn.tabIndex = on ? 0 : -1;
      });

      cards.forEach(function (card) {
        var on = Number(card.getAttribute('data-lp-panel')) === next;
        card.classList.toggle('is-active', on);
        card.inert = !on;
      });

      var tList = TELEMETRY_MAP[labType] || [];
      if (telemetryEl && tList[next]) {
        telemetryEl.textContent = tList[next];
      }
      if (progFill) {
        progFill.style.transform = 'scaleX(' + ((next + 1) / total).toFixed(4) + ')';
      }

      if (updateHash && railBtns[next]) {
        var slug = railBtns[next].getAttribute('data-lp-hash');
        if (slug && window.history && window.history.replaceState) {
          window.history.replaceState(null, '', '#' + slug);
        }
      }

      subpageState.listeners.forEach(function (fn) { fn(); });
    };

    railBtns.forEach(function (btn) {
      var idx = Number(btn.getAttribute('data-lp-btn'));
      btn.addEventListener('click', function () {
        goToStep(idx, true);
      });
      btn.addEventListener('keydown', function (e) {
        var next = null;
        if (e.key === 'ArrowRight') next = (idx + 1) % total;
        else if (e.key === 'ArrowLeft') next = (idx - 1 + total) % total;
        if (next !== null) {
          e.preventDefault();
          goToStep(next, true);
          railBtns[next].focus({ preventScroll: true });
        }
      });
    });

    var isShortLandscape = function () {
      return window.innerWidth <= 960 && window.innerHeight < 520;
    };

    // 1-Scroll-Per-Step Desktop Wheel & Trackpad Choreography
    var wheelAccum = 0;
    var lastWheelEvent = 0;
    var lastStepTime = 0;

    window.addEventListener('wheel', function (e) {
      if (isShortLandscape() || e.ctrlKey) return;
      var drawer = document.getElementById('mobile-drawer');
      if (drawer && !drawer.hidden) return;

      var exp = e.target && e.target.closest ? e.target.closest('.labpage-card.is-mob-expanded') : null;
      if (exp && exp.scrollHeight > exp.clientHeight + 2) {
        var atTop = exp.scrollTop <= 0 && e.deltaY < 0;
        var atBot = exp.scrollTop + exp.clientHeight >= exp.scrollHeight - 1 && e.deltaY > 0;
        if (!atTop && !atBot) return;
      }

      e.preventDefault();
      var now = performance.now();
      if (now - lastWheelEvent > 150) wheelAccum = 0;
      lastWheelEvent = now;

      var dy = e.deltaMode === 1 ? e.deltaY * 28 : e.deltaMode === 2 ? e.deltaY * 320 : e.deltaY;
      wheelAccum += dy;

      if (Math.abs(wheelAccum) >= 36 && now - lastStepTime >= 400) {
        var dir = wheelAccum > 0 ? 1 : -1;
        wheelAccum = 0;
        var next = clamp(subpageState.step + dir, 0, total - 1);
        if (next !== subpageState.step) {
          lastStepTime = now;
          goToStep(next, true);
        }
      }
    }, { passive: false });

    // 1-Swipe-Per-Step Mobile Touch Choreography
    var touchStartX = 0;
    var touchStartY = 0;
    var touchLatched = false;
    var touchAllowNative = false;

    window.addEventListener('touchstart', function (e) {
      if (isShortLandscape() || e.touches.length !== 1) return;
      var t = e.target;
      var drawer = document.getElementById('mobile-drawer');
      var inOpenDrawer = drawer && !drawer.hidden && drawer.contains(t);
      var exp = t && t.closest ? t.closest('.labpage-card.is-mob-expanded') : null;
      var inScrollableDetails = exp && exp.scrollHeight > exp.clientHeight + 2;

      touchAllowNative = Boolean(inOpenDrawer || inScrollableDetails);
      touchLatched = false;
      touchStartX = e.touches[0].clientX;
      touchStartY = e.touches[0].clientY;
    }, { passive: true });

    window.addEventListener('touchmove', function (e) {
      if (isShortLandscape() || touchAllowNative || e.touches.length !== 1) return;
      var dx = touchStartX - e.touches[0].clientX;
      var dy = touchStartY - e.touches[0].clientY;
      if (Math.abs(dx) > Math.abs(dy) * 1.25 && Math.abs(dx) > 12) return;
      if (Math.abs(dy) > 8) e.preventDefault();

      var now = performance.now();
      if (!touchLatched && Math.abs(dy) >= 32 && now - lastStepTime >= 240) {
        touchLatched = true;
        var dir = dy > 0 ? 1 : -1;
        var next = clamp(subpageState.step + dir, 0, total - 1);
        if (next !== subpageState.step) {
          lastStepTime = now;
          goToStep(next, true);
        }
      }
    }, { passive: false });

    // Keyboard Arrow / Page / Home / End Stepping
    window.addEventListener('keydown', function (e) {
      var tag = e.target && e.target.tagName ? e.target.tagName : '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      var drawer = document.getElementById('mobile-drawer');
      if (drawer && !drawer.hidden) return;

      if (e.key === 'ArrowDown' || e.key === 'PageDown' || (e.key === ' ' && !e.shiftKey && tag !== 'BUTTON' && tag !== 'A')) {
        e.preventDefault();
        goToStep(subpageState.step + 1, true);
      } else if (e.key === 'ArrowUp' || e.key === 'PageUp' || (e.key === ' ' && e.shiftKey && tag !== 'BUTTON' && tag !== 'A')) {
        e.preventDefault();
        goToStep(subpageState.step - 1, true);
      } else if (e.key === 'Home') {
        e.preventDefault();
        goToStep(0, true);
      } else if (e.key === 'End') {
        e.preventDefault();
        goToStep(total - 1, true);
      }
    });

    var routeHash = function () {
      var h = (window.location.hash || '').replace(/^#/, '').toLowerCase();
      if (!h) return false;
      for (var i = 0; i < railBtns.length; i += 1) {
        if ((railBtns[i].getAttribute('data-lp-hash') || '').toLowerCase() === h) {
          goToStep(i, false);
          subpageState.stepSmooth = i;
          return true;
        }
      }
      return false;
    };

    window.addEventListener('hashchange', routeHash);
    if (!routeHash()) {
      goToStep(0, false);
      subpageState.stepSmooth = 0;
    }

    return { goToStep: goToStep };
  }

  /* ------------------------------------------------------------------------
     6. Bespoke Live Interactive 3D Lab Stages (7 Distinct 3D Sculptures!)
        - Spatial Lab: 01 Satalytics · 02 Orbitarium · 03 ATLAS World Models
        - Applied Lab: 01 Anubis · 02 VectorScope Cyber
        - Media Lab:   01 Video Broadcasts · 02 Zero-Paywall Open Reports
     ------------------------------------------------------------------------ */
  function initSubpageLabStage() {
    var canvas = document.querySelector('canvas[data-subpage-lab]');
    if (!canvas) return;
    var mode = canvas.getAttribute('data-subpage-lab');
    var ctx = canvas.getContext('2d');
    if (!ctx) return;
    subpageState.labMode = mode;

    var stageWrap = canvas.parentElement || canvas;
    var cw = 540;
    var ch = 360;
    var syncSize = function () {
      var r = canvas.getBoundingClientRect();
      var sr = stageWrap.getBoundingClientRect();
      var nw = Math.round(r.width) > 20 ? Math.round(r.width) : Math.max(260, Math.round(sr.width || 520));
      var nh = Math.round(r.height) > 20 ? Math.round(r.height) : Math.max(120, Math.round(sr.height || 320));
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      var tw = Math.round(nw * dpr);
      var th = Math.round(nh * dpr);
      cw = nw;
      ch = nh;
      if (canvas.width !== tw || canvas.height !== th) {
        canvas.width = tw;
        canvas.height = th;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
    };
    syncSize();
    if ('ResizeObserver' in window) {
      new ResizeObserver(syncSize).observe(canvas);
    } else {
      window.addEventListener('resize', syncSize, { passive: true });
    }

    var mouseTX = 0;
    var mouseTY = 0;
    var mouseX = 0;
    var mouseY = 0;
    if (finePointer() && !prefersReducedMotion()) {
      stageWrap.addEventListener('pointermove', function (e) {
        var r = stageWrap.getBoundingClientRect();
        mouseTX = clamp(((e.clientX - r.left) / Math.max(r.width, 1) - 0.5) * 2, -1, 1);
        mouseTY = clamp(((e.clientY - r.top) / Math.max(r.height, 1) - 0.5) * 2, -1, 1);
      }, { passive: true });
      stageWrap.addEventListener('pointerleave', function () {
        mouseTX = 0;
        mouseTY = 0;
      });
    }

    var project = function (x, y, z, yaw, pitch, scale, cx, cy) {
      var cyw = Math.cos(yaw);
      var syw = Math.sin(yaw);
      var x1 = x * cyw - z * syw;
      var z1 = x * syw + z * cyw;
      var cp = Math.cos(pitch);
      var sp = Math.sin(pitch);
      var y2 = y * cp - z1 * sp;
      var z2 = y * sp + z1 * cp;
      var camD = 5.4;
      var persp = camD / (camD - z2);
      return { sx: cx + x1 * scale * persp, sy: cy - y2 * scale * persp, z: z2, persp: persp };
    };

    var drawQuad = function (p0, p1, p2, p3, fillCol, strokeCol, lw, alpha) {
      ctx.save();
      ctx.globalAlpha = alpha === undefined ? 1 : alpha;
      ctx.beginPath();
      ctx.moveTo(p0.sx, p0.sy);
      ctx.lineTo(p1.sx, p1.sy);
      ctx.lineTo(p2.sx, p2.sy);
      ctx.lineTo(p3.sx, p3.sy);
      ctx.closePath();
      if (fillCol) {
        ctx.fillStyle = fillCol;
        ctx.fill();
      }
      if (strokeCol) {
        ctx.strokeStyle = strokeCol;
        ctx.lineWidth = lw || 0.9;
        ctx.stroke();
      }
      ctx.restore();
    };

    var drawHudCallout = function (ax, ay, dx, dy, text, dotCol, alpha) {
      var a = alpha === undefined ? 1 : alpha;
      if (a <= 0.04) return;
      ctx.save();
      ctx.globalAlpha = a;
      var compact = cw < 480;
      ctx.font = (compact ? '500 8.0px' : '500 9.2px') + ' "Geist Mono", monospace';
      var padX = compact ? 5.5 : 8;
      var bh = compact ? 17 : 20;
      var tw = ctx.measureText(text).width;
      var bw = Math.round(tw + padX * 2 + 10);

      var bx = Math.round(ax + dx - (dx < 0 ? bw : 0));
      var by = Math.round(ay + dy - bh * 0.5);
      bx = clamp(bx, 6, Math.max(6, cw - bw - 6));
      by = clamp(by, 8, Math.max(8, ch - bh - 10));

      var attachX = ax < bx + bw * 0.5 ? bx : bx + bw;
      var attachY = by + bh * 0.5;
      var elbowX = lerp(ax, attachX, 0.45);

      ctx.strokeStyle = 'rgba(245, 245, 243, 0.44)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(elbowX, attachY);
      ctx.lineTo(attachX, attachY);
      ctx.stroke();

      ctx.fillStyle = dotCol;
      ctx.beginPath();
      ctx.arc(ax, ay, 2.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(10, 13, 20, 0.92)';
      ctx.strokeStyle = 'rgba(245, 245, 243, 0.28)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(bx, by, bw, bh, 2);
      else ctx.rect(bx, by, bw, bh);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = dotCol;
      ctx.beginPath();
      ctx.arc(bx + padX + 2.3, by + bh * 0.5, 2.3, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#F5F5F3';
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.fillText(text, bx + padX + 8.5, by + bh * 0.5 + 0.5);
      ctx.restore();
    };

    var drawIsoCube3D = function (x, y, z, r, yaw, pitch, sc, cx, cy, pal, alpha) {
      var v = function (dx, dy, dz) {
        return project(x + dx * r, y + dy * r, z + dz * r, yaw, pitch, sc, cx, cy);
      };
      var c000 = v(-1, -1, -1), c100 = v(1, -1, -1), c101 = v(1, -1, 1), c001 = v(-1, -1, 1);
      var c010 = v(-1, 1, -1),  c110 = v(1, 1, -1),  c111 = v(1, 1, 1),  c011 = v(-1, 1, 1);
      var faces = [
        { pts: [c010, c110, c111, c011], col: pal.top },
        { pts: [c000, c001, c011, c010], col: pal.left },
        { pts: [c001, c101, c111, c011], col: pal.front },
        { pts: [c100, c101, c111, c110], col: pal.right },
        { pts: [c000, c100, c110, c010], col: pal.left },
        { pts: [c000, c100, c101, c001], col: pal.right }
      ];
      faces.forEach(function (f) {
        f.z = (f.pts[0].z + f.pts[1].z + f.pts[2].z + f.pts[3].z) * 0.25;
      });
      faces.sort(function (a, b) { return a.z - b.z; });
      faces.slice(3).forEach(function (f) {
        drawQuad(f.pts[0], f.pts[1], f.pts[2], f.pts[3], f.col, pal.stroke, 0.9, alpha === undefined ? 1 : alpha);
      });
    };

    /* --- Precompute Spatial Lab Data --- */
    var EARTH_ALPHA = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz_-';
    var EARTH_PACKED = '2oIs3CIC3CIr3cID3cIp40IO40Iz40u54QIZ4QJ74QJg4Qu-4qIj4qJF4qJo4qvI5EIs5EJN5EJu5EKQ5Epu5EqP5eIV5eI-5eJV5eJ-5eKV5eK_5eWx5eXR5elt5emN5eos5epM5eps5eqM5eqr62Io62JH62Jm62KF62Kk62LD62Li62WN62Ws62XL62Xq62lu62mN62ms62nL62nq62oJ62oo62pH62pm62qF62qk62rD6SJ36SJY6SK06SKU6SKy6SLR6SLv6SWI6SWn6SXF6SXj6SYB6SYg6Slv6SmN6Smr6SnJ6Sno6SoG6Sok6SpC6Sph6Sq96Sqd6Sr56sIt6sJK6sJo6sKF6sKj6sLA6sLe6sM56sWE6sWi6sX96sXd6sY46sYY6slS6slw6smN6smr6snI6snm6soD6soh6sp86spc6sq36sqX6sq_6srS7GJ77GJa7GK17GKU7GKw7GLN7GLq7GMH7GWA7GWd7GX47GXX7GX_7GYQ7GYt7Gag7GlU7Glw7GmN7Gmq7GnH7Gnk7GoA7God7Gp47GpX7Gp_7GqQ7Gqt7gJ47gJW7gJy7gKP7gKr7gLH7gLk7gMA7gMc7gN37gVw7gWM7gWo7gXF7gXh7gY77gYa7gZ07gao7gbE7gls7gmJ7gml7gnB7gne7go47goW7goz7gpP7gpr7gqI7gqk84J084JS84Ju84KK84Km84LC84Le84M484MW84Mx84NN84Vg84W584WX84Wz84XP84Xr84YH84Yj84Z984au84bK84mg84n684nY84n_84oQ84or84pH84pj84q98UIX8UIz8UJO8UJq8UKF8UKh8UL68ULY8ULz8UMP8UMq8UNG8UVr8UWH8UWi8UX88UXZ8UX-8UYQ8UYs8UZH8Ua-8UbR8UnS8Unu8UoJ8Uol8UpA8Upc8Uq18uHm8uIC8uId8uJ28uJT8uJv8uKK8uKl8uLB8uLc8uM18uMS8uMu8uNJ8uNk8uVq8uWG8uWh8uX68uXX8uXz8uYO8uYp8uZF8uZg8uo98uoa8up08ups9IHk9II99IIa9II-9IJQ9IJr9IKG9IKg9IL59ILW9ILx9IMM9IMn9INC9INc9IW09IWR9IWr9IXG9IXh9IY69IYX9IYy9IZN9IZo9iHP9iHq9iIF9iIf9iJ49iJV9iJv9iKK9iKl9iL99iLa9iL-9iMP9iMq9iNF9iNf9iO49iV-9iWP9iWq9iXF9iXf9iY49iYV9iYv9iZK9iZl9ik-9ilP9ipa9ip-9iqP9iqqA6HCA6HdA6I1A6ISA6ItA6JHA6JiA6K7A6KXA6KyA6LNA6LnA6MCA6MdA6N1A6NSA6NtA6VnA6WCA6WdA6X1A6XSA6XtA6YHA6YiA6Z7A6ZXA6ZyA6jyA6oyA6pNA6pnA6qCAWHIAWHiAWI7AWIXAWIyAWJMAWJnAWKBAWKcAWL0AWLRAWLrAWMGAWMgAWVMAWVmAWWBAWWbAWX0AWXQAWXrAWYFAWYgAWZ4AWZVAWZvAWjQAWl4AWlUAWooAwHVAwHwAwIKAwIlAwJ9AwJZAwJ_AwKOAwKpAwLDAwLeAwM2AwV9AwVZAwV_AwWOAwWpAwXDAwXdAwY2AwYSAwYtAwZHAwZiAwa6AwjDAwktAwlHAwlhBKHiBKI7BKIXBKIyBKJMBKJnBKKBBKKcBKL0BKLRBKLrBKVMBKVmBKWBBKWbBKX0BKXQBKXrBKYFBKYgBKZ4BKZVBKZvBKaKBKakBKi-BKl4BKlUBKlvBkHdBkI1BkISBkItBkJHBkJiBkK7BkKXBkKyBkLNBkUyBkVNBkVnBkWCBkWdBkX1BkXSBkXtBkYHBkYiBkZ7BkZXBkZyBkaNBkanBkbCBkjXBkldC8HqC8IFC8IfC8J4C8JVC8JvC8KKC8KlC8SFC8SfC8T4C8TVC8TvC8UKC8UlC8V9C8VaC8V-C8WPC8WqC8XFC8XfC8Y4C8YVC8YvC8ZKC8ZlC8a9C8aaC8a-C8bPC8jKCYGUCYI9CYIaCYI-CYJQCYJrCYRpCYSECYSfCYT4CYTVCYTvCYUKCYUlCYVACYVbCYW0CYWRCYWrCYXGCYXhCYY6CYYXCYYyCYZNCYZoCYaCCYadCYb2CYbTCYjRCYkHCYnDCyFyCyGNCyRNCyRoCySDCySeCyT3CyTUCyTwCyULCyUmCyVBCyVcCyW1CyWSCyWtCyXICyXjCyY8CyYZCyY_CyZPCyZqCyaGCyflCyj8CyjZCyj_CykPCymyDMF6DMFXDMFzDMR7DMRZDMR_DMSQDMSrDMTHDMTiDMU7DMUZDMU_DMVQDMVrDMWHDMWiDMX8DMXZDMX-DMYQDMYsDMZHDMZjDMaaDMa-DMbRDMfIDMfjDMg9DMj9DMjbDMk0DMkSDmEDDmEfDmF5DmFXDmFzDmRJDmRkDmSADmScDmT2DmTUDmTwDmUMDmUoDmVEDmVgDmW5DmWXDmWzDmXPDmXrDmYHDmYjDmZ9DmZbDmaTDmauDmbKDmbmDmcCDmfGDmfhDmg7DmgZDmilDmjBDmjdDmk3DmkUEADmEAECEAEeEAFXEAFzEAGsEAHIEARUEARxEASNEASpEATGEATiEAU8EAUbEAV1EAVTEAVwEAWMEAWoEAXFEAXhEAY7EAYaEAZ0EAZTEAZvEAaLEAaoEAbEEAbgEAc7EAcZEAfDEAffEAg6EAgYEAg_EAiJEAimEAjCEAjeEAk5EAkXEaCqEaDHEaDkEaEAEaRgEaS7EaSaEaT1EaTUEaTwEaUNEaUqEaVHEaVkEaWAEaWdEaX4EaXXEaX_EaYQEaYtEaZKEaZnEaaEEaagEab7EabaEac1EaekEafAEafdEag4EagXEag_EahQEahtEaiKEainEajEEajgEak7EakaEal1EalUEalwE_CPE_CtE_DKE_DoE_EFE_H1E_RdE_S5E_SYE_T0E_TTE_TxE_UOE_UsE_VJE_VnE_WEE_WiE_X9E_XdE_Y4E_YYE_Y-E_ZTE_ZwE_aOE_arE_bJE_cEE_chE_d9E_dcE_e4E_eXE_e-E_fSE_fwE_gNE_grE_hIE_hmE_iEE_ihE_j9E_jcE_k4E_kXE_k-E_lSE_lwE_mNFOBuFOCMFOCqFODIFODmFOEEFOEiFOH2FORqFOSIFOSmFOTEFOTiFOUAFOUeFOV6FOVaFOW2FOWWFOW_FOXSFOXwFOYOFOYsFOZKFOZoFOaGFOakFObCFObgFOc8FOccFOd4FOdYFOe0FOeUFOeyFOfQFOfuFOgMFOgqFOhIFOhmFOiEFOiiFOjAFOjeFOk6FOkaFOl2FOlWFOl_FOmSFoBwFoCOFoCtFoDMFoDrFoEJFoEoFoFHFoFmFoGEFoGjFoSGFoSkFoTDFoTiFoUBFoUgFoV8FoVdFoW6FoWbFoX3FoXYFoY1FoYWFoZTFoZyFoaRFoawFobOFobtFocMFocrFodJFodoFoeHFoemFofEFofjFogCFoghFohAFoheFoi7FoicFoj5FojZFok2FokXFol0FolUFolzFomSGCBXGCC1GCCXGCD1GCDXGCE0GCEWGCF0GCFWGCG0GCGWGCH0GCHVGCSyGCTSGCTyGCUSGCUyGCVSGCZQGCZwGCaQGCawGCbQGCbwGCcQGCcvGCdPGCdvGCePGCevGCfPGCfvGCgOGCguGChOGChuGCiOGCiuGCjOGCjtGCkNGCktGClNGCltGCmNGCoMGcB1GcBYGcC3GcCaGcD4GcDbGcE6GcEdGcF7GcFeGcG9GcGfGcHAGcHhGcSxGcTSGcTyGcUTGcU_GcZ4GcZaGca5GcacGcb7GcbdGcc8GccfGcd9GcdgGceBGceiGcfCGcfjGcgEGcglGchFGchmGciHGcinGcjIGcjpGckKGckqGclLGclsGcmNGcnvGcowGcpRH0AbH0B7H0BfH0CBH0CjH0DFH0DnH0EJH0ErH0FNH0FvH0GRH0GzH0HVH0I1H0SeH0TAH0WuH0XyH0YUH0Z0H0ZYH0a4H0acH0b7H0bfH0cBH0cjH0dFH0dnH0eJH0erH0fNH0fvH0gRH0gzH0hVH0i1H0iZH0j5H0jdH0k9H0khH0lDH0llH0mHH0nLH0ntH0pSHQAgHQBEHQBnHQCKHQCuHQDRHQD_HQEXHQF5HQFeHQGBHQGlHQHIHQHrHQIOHQSKHQStHQTQHQT_HQWBHQWkHQXHHQXrHQYxHQZVHQcFHQcoHQdMHQdvHQeSHQf0HQfZHQg6HQgfHQhDHQhmHQiJHQitHQjQHQjzHQkWHQl4HQldHQmAHQmkHQnHHQnqHqAmHqBKHqBvHqCUHqD3HqDdHqECHqEnHqFMHqFwHqGVHqH4HqHfHqIDHqIoHqTiHqUHHqUrHqVQHqV-HqWaHqX8HqXjHqcuHqdSHqe1HqecHqfBHqflHqgKHqgvHqhUHqi2HqidHqjCHqjnHqkLHqkwHqlVHqm4HqmeHqnDHqnoHqoMHqoxIEALIEAyIEBZIEC9IECmIEDNIED_IEEaIEFBIEFoIEGOIEG-IEHcIEIDIEIpIEJQIEK1IET5IETiIEUJIEUvIEVWIEW7IEWkIEXKIEXxIEYYIEZ8IEZlIEaMIEazIEcnIEdNIEd_IEebIEfBIEfoIEgPIEh0IEhcIEiDIEiqIEjQIEk1IEkeIElFIElrIEmSIEn3IEnfIEoGIEotIEpUIeAQIeB3IeBhIeCKIeCyIeDbIeEDIeErIeFUIeG6IeGlIeHNIeI0IeIeIeJHIeJvIeKXIeTOIeU0IeUfIeVHIeVwIeWYIeXAIeXpIeYRIeZ4IeZiIeaLIeazIebcIecEIedVIee7IeemIefOIeg1IegfIehIIehwIeiZIejBIejpIekSIel4IeljIemLIem_IencIeoFIeotIepWJ29yJ2AdJ2BHJ2ByJ2CdJ2DIJ2DzJ2EeJ2FJJ2FzJ2GeJ2HJJ2H_J2IfJ2JKJ2J-J2KfJ2TNJ2UiJ2VNJ2W2J2WjJ2XOJ2Y3J2YjJ2ZOJ2a3J2akJ2bPJ2c4J2clJ2dPJ2e4J2elJ2fQJ2g5J2gmJ2hRJ2i5J2imJ2jRJ2k6J2knJ2lSJ2m7J2mnJ2nSJ2o7J2ooJ2pTJ2s8JS9PJSA7JSAqJSBYJSCGJSCzJSDhJSEOJSF6JSFpJSGXJSHFJSHyJSIgJSJNJSK5JSSeJSTLJSVUJSWBJSWvJSXdJSYKJSZ2JSZlJSaTJSbAJSbuJSccJSdJJSe1JSekJSfSJSg9JSgtJShbJSiIJSj0JSjjJSkRJSl8JSlsJSmaJSnHJSn-JSoiJSpQJSq7JSqrJSrZJSsGJs4EJs4-Js8oJs9ZJsAJJsB4JsBrJsCbJsDMJsE7JsEtJsFeJsGPJsH9JsHwJsIhJsJRJsKCJsTKJsX7JsXuJsYeJsZPJsaAJsawJsbhJscRJsdCJsdzJsejJsfUJsgFJsg-JshmJsiXJsjHJsk2JskpJslZJsmKJsn5JsnrJsocJspMJsq7JsquJsreJssPJstAKG41KG4rKG5fKG85KG8wKG9kKGAYKGBMKGCAKGC_KGDpKGEdKGFRKGGFKGH3KGHtKGIiKGJWKGUwKGXNKGYBKGY-KGZpKGadKGbSKGcGKGduKGeiKGfXKGgLKGh9KGhzKGinKGjbKGkQKGlEKGm2KGmsKGngKGoUKGpJKGq7KGqxKGrlKGsZKGtNKg3pKg4iKg5bKg6UKg7NKg8HKg9AKgA3KgAyKgBrKgCkKgDdKgEXKgFQKgGJKgHCKgI5KgI_KgLgKgMZKgUbKgVUKgXHKgYAKgZ3KgZyKgarKgbkKgcdKgdXKgeQKgfJKggCKgh5Kgh_KgitKgjnKgkgKglZKgmSKgnLKgoEKgp7Kgq1KgqwKgrpKgsiKgtbKguUL44UL45SL46QL47OL48ML49LL4AJL4BHL4CFL4DDL4EBL4F9L4G7L4H5L4I3L4J1L4LxL4MwL4NuL4VeL4WcL4XaL4YYL4ZWL4aUL4bTL4cRL4dPL4eNL4fLL4gJL4hHL4iFL4jDL4kBL4l9L4m7L4n5L4o3L4p2L4q0L4q_L4ryL4swL4tuL4usLU4HLU5MLU6SLU7XLU8cLU9hLUAmLUBsLUCxLUE0LUF5LUGBLUHGLUILLULbLUMgLUNlLUWPLUXULUYaLUZfLUbpLUcuLUd_LUf3LUg8LUhDLUiJLUjOLUkTLUlYLUmeLUnjLUooLUptLUqyLUs2LUt7LUuCLu5ALu6MLu7ZLuB9LuCLLuDYLuElLuFxLuH8LuLwLuN7LuOJLuPWLuXuLuf4LugGLuhTLuifLujsLul3LumFLunSLuoeLuprLur2LusEMIDEMIEcMIF_MILTMIMrMIODMIPbMIg2MIhQMIioMIkAMIlXMImvMiKsMiMTMiO4MiPhN6J-N6LxN6NuN6Pq';
    var earthLandDots = [];
    if (mode === 'spatial') {
      for (var ei = 0; ei < EARTH_PACKED.length; ei += 4) {
        var ea = (EARTH_ALPHA.indexOf(EARTH_PACKED[ei]) << 6) | EARTH_ALPHA.indexOf(EARTH_PACKED[ei + 1]);
        var eb = (EARTH_ALPHA.indexOf(EARTH_PACKED[ei + 2]) << 6) | EARTH_ALPHA.indexOf(EARTH_PACKED[ei + 3]);
        var elat = ((ea - 700) / 10) * (Math.PI / 180);
        var elon = ((eb - 1900) / 10) * (Math.PI / 180);
        earthLandDots.push({ cl: Math.cos(elat), sl: Math.sin(elat), lon: elon });
      }
    }

    var deg2rad = Math.PI / 180;
    var earthHotspots = [
      { lat: 39.04 * deg2rad, lon: -77.49 * deg2rad, label: 'N. VIRGINIA \u00B7 4.5+ GW DC CLUSTER', short: 'N. VIRGINIA \u00B7 4.5GW', col: '#4FD1FF', isDC: true, prio: 5 },
      { lat: 32.78 * deg2rad, lon: -96.80 * deg2rad, label: 'TEXAS ERCOT \u00B7 GW GRID QUEUE', short: 'TEXAS \u00B7 ERCOT QUEUE', col: '#FFB547', isDC: false, prio: 4 },
      { lat: 33.45 * deg2rad, lon: -112.07 * deg2rad, label: 'PHOENIX \u00B7 300+ MW GRID QUEUE', short: 'PHOENIX \u00B7 GRID QUEUE', col: '#FFB547', isDC: false, prio: 3 },
      { lat: 39.96 * deg2rad, lon: -82.99 * deg2rad, label: 'OHIO PJM \u00B7 HYPERSCALE BUILDOUT', short: 'OHIO \u00B7 DC BUILDOUT', col: '#4FD1FF', isDC: true, prio: 3 },
      { lat: -23.55 * deg2rad, lon: -46.63 * deg2rad, label: 'S\u00C3O PAULO \u00B7 LATAM DC CORRIDOR', short: 'S\u00C3O PAULO \u00B7 DC HUB', col: '#4FD1FF', isDC: true, prio: 4 },
      { lat: 53.35 * deg2rad, lon: -6.26 * deg2rad, label: 'DUBLIN \u00B7 EIRGRID CONNECTION CAP', short: 'DUBLIN \u00B7 GRID CAP', col: '#FFB547', isDC: false, prio: 4 },
      { lat: 50.11 * deg2rad, lon: 8.68 * deg2rad, label: 'FRANKFURT \u00B7 FLAP-D POWER LIMIT', short: 'FRANKFURT \u00B7 FLAP-D', col: '#FFB547', isDC: false, prio: 4 },
      { lat: 19.08 * deg2rad, lon: 72.88 * deg2rad, label: 'MUMBAI \u00B7 1+ GW DC EXPANSION', short: 'MUMBAI \u00B7 1+ GW DC', col: '#4FD1FF', isDC: true, prio: 4 },
      { lat: 1.49 * deg2rad, lon: 103.74 * deg2rad, label: 'JOHOR / SG \u00B7 APAC DC SPILLOVER', short: 'JOHOR \u00B7 APAC DC HUB', col: '#4FD1FF', isDC: true, prio: 4 },
      { lat: 35.68 * deg2rad, lon: 139.77 * deg2rad, label: 'TOKYO \u00B7 TEPCO GRID BOTTLENECK', short: 'TOKYO \u00B7 TEPCO QUEUE', col: '#FFB547', isDC: false, prio: 4 }
    ];
    var earthGridLinks = [[0, 3], [3, 1], [1, 2], [0, 4], [0, 5], [5, 6], [6, 7], [7, 8], [8, 9]];

    /* --- Precompute Applied Lab Data --- */
    var nnLayers = [];
    var nnEdges = [];
    var patentFolios = [];
    var cyberVectors = [];
    if (mode === 'applied') {
      var layerSpecs = [
        { x: -0.78, count: 7, ry: 0.40, rz: 0.42 },
        { x: -0.26, count: 9, ry: 0.50, rz: 0.50 },
        { x: 0.22, count: 6, ry: 0.40, rz: 0.40 },
        { x: 1.06, count: 3, ry: 0.34, rz: 0.22 }
      ];
      layerSpecs.forEach(function (sp, lIdx) {
        var nodes = [];
        for (var ni = 0; ni < sp.count; ni += 1) {
          var a = (ni / sp.count) * Math.PI * 2 + lIdx * 0.48;
          var ring = sp.count > 6 && ni % 3 === 0 ? 0.52 : 1.0;
          nodes.push({
            layer: lIdx,
            idx: ni,
            x: sp.x,
            y: lIdx === 3 ? (1 - ni) * 0.34 : Math.sin(a) * sp.ry * ring,
            z: lIdx === 3 ? (ni - 1) * 0.14 : Math.cos(a) * sp.rz * ring,
            survivor: lIdx === 3 || (lIdx === 2 && ni % 2 === 0) || (lIdx < 2 && ni % 2 === 0)
          });
        }
        nnLayers.push(nodes);
      });

      for (var l = 0; l < 3; l += 1) {
        var srcL = nnLayers[l];
        var dstL = nnLayers[l + 1];
        srcL.forEach(function (sn, si) {
          dstL.forEach(function (dn, di) {
            var distYZ = Math.hypot(sn.y - dn.y, sn.z - dn.z);
            if (l < 2) {
              if (distYZ < 0.68 || (si + di) % 4 === 0) {
                nnEdges.push({
                  a: sn, b: dn, layer: l,
                  survivesGate: false,
                  activePath: sn.survivor && dn.survivor,
                  phase: ((si * 7 + di * 13 + l * 5) % 19) / 19
                });
              }
            } else if (sn.survivor && Math.abs(Math.floor(si / 2) - di) <= 1) {
              nnEdges.push({
                a: sn, b: dn, layer: 2,
                survivesGate: true,
                activePath: true,
                phase: ((si * 5 + di * 11) % 13) / 13
              });
            }
          });
          if (l === 2 && !sn.survivor) {
            nnEdges.push({
              a: sn,
              b: { x: 0.52, y: sn.y * 0.86, z: sn.z * 0.86, rejectedStop: true },
              layer: 2,
              survivesGate: false,
              rejected: true,
              activePath: false,
              phase: (si * 0.31 + 0.12) % 1
            });
          }
        });
      }

      var folioAccents = ['#0284C7', '#D97706', '#64748B', '#0D9488'];
      for (var f = 0; f < 8; f += 1) {
        var ang = (f / 8) * Math.PI * 2 + 0.25;
        patentFolios.push({
          y: Math.sin(ang) * 0.38,
          z: Math.cos(ang) * 0.36,
          phase: f / 8,
          accent: folioAccents[f % folioAccents.length],
          targetNode: nnLayers[0][f % nnLayers[0].length]
        });
      }

      // VectorScope Cyber incoming trajectories (6 adversarial attacks intercepted at shield dome + 3 verified safe streams)
      for (var cvIdx = 0; cvIdx < 9; cvIdx += 1) {
        var az = (cvIdx / 9) * Math.PI * 2 + 0.35;
        var el = ((cvIdx % 3) - 1) * 0.36 + (cvIdx === 0 ? 0.22 : 0);
        var isAttack = cvIdx % 3 !== 2;
        cyberVectors.push({
          dx: Math.cos(az) * Math.cos(el),
          dy: Math.sin(el),
          dz: Math.sin(az) * Math.cos(el),
          isAttack: isAttack,
          phase: (cvIdx * 0.19) % 1,
          speed: isAttack ? 0.42 + (cvIdx % 3) * 0.08 : 0.30
        });
      }
    }

    var simT = 0;

    /* =====================================================================
       SPATIAL 01 — SATALYTICS: Volumetric 3D Real-Geography Earth & 10 Hubs
       ===================================================================== */
    var renderSatalytics = function (w, baseScale, cx, cy) {
      var compact = cw < 480 || ch < 210;
      var sc = baseScale * (compact ? 1.12 : 1.02) * lerp(0.90, 1.0, w);
      var yaw = (0.34 + Math.sin(simT * 0.22) * 0.14 + mouseX * 0.22) * 0.42;
      var pitch = 0.30 - mouseY * 0.10;
      var rEarth = 0.77;
      var earthSpin = 0.74 + simT * 0.14;

      var geo3D = function (cl, sl, lon, alt) {
        var rad = rEarth * (alt || 1.0);
        var a = lon + earthSpin;
        return { x: rad * cl * Math.sin(a), y: rad * sl, z: rad * cl * Math.cos(a) };
      };

      var spherePt = function (lat, lon, alt) {
        var p3 = geo3D(Math.cos(lat), Math.sin(lat), lon, alt || 1.0);
        return project(p3.x, p3.y, p3.z, yaw, pitch, sc, cx, cy);
      };

      var orbitPos = function (orbIdx, ang) {
        var rad = orbIdx === 0 ? 1.14 : orbIdx === 1 ? 1.06 : 1.24;
        var inc = orbIdx === 0 ? 0.56 : orbIdx === 1 ? -0.66 : 0.14;
        var node = orbIdx === 0 ? 0.24 : orbIdx === 1 ? 1.88 : -0.35;
        var x0 = Math.cos(ang) * rad;
        var z0 = Math.sin(ang) * rad;
        var y1 = -z0 * Math.sin(inc);
        var z1 = z0 * Math.cos(inc);
        var cn = Math.cos(node);
        var sn = Math.sin(node);
        return { x: x0 * cn - z1 * sn, y: y1, z: x0 * sn + z1 * cn };
      };

      var satAngles = [simT * 0.46 + 0.62, -simT * 0.37 + 2.38];
      var sat3D = [orbitPos(0, satAngles[0]), orbitPos(1, satAngles[1])];

      var drawOrbitHalf = function (frontHalf) {
        [2, 1, 0].forEach(function (oIdx) {
          ctx.save();
          var isRefRing = oIdx === 2;
          ctx.strokeStyle = oIdx === 0 ? '#4FD1FF' : isRefRing ? 'rgba(79, 209, 255, 0.52)' : 'rgba(245, 245, 243, 0.42)';
          ctx.lineWidth = oIdx === 0 ? 1.45 : isRefRing ? 1.0 : 1.05;
          var segs = 72;
          for (var s = 0; s < segs; s += 1) {
            var p0 = orbitPos(oIdx, (s / segs) * Math.PI * 2);
            var p1 = orbitPos(oIdx, ((s + 1) / segs) * Math.PI * 2);
            var pr0 = project(p0.x, p0.y, p0.z, yaw, pitch, sc, cx, cy);
            var pr1 = project(p1.x, p1.y, p1.z, yaw, pitch, sc, cx, cy);
            var isFront = (pr0.z + pr1.z) * 0.5 >= 0;
            if (isFront !== frontHalf) continue;
            ctx.globalAlpha = w * (frontHalf ? (oIdx === 0 ? 0.84 : 0.48) : (isRefRing ? 0.14 : 0.18));
            ctx.beginPath();
            ctx.moveTo(pr0.sx, pr0.sy);
            ctx.lineTo(pr1.sx, pr1.sy);
            ctx.stroke();
          }
          if (isRefRing) {
            ctx.strokeStyle = '#4FD1FF';
            ctx.lineWidth = 1.1;
            for (var tk = 0; tk < 24; tk += 1) {
              var ang = (tk / 24) * Math.PI * 2 + simT * 0.08;
              var pIn = orbitPos(2, ang);
              var scaleOut = tk % 3 === 0 ? 1.048 : 1.026;
              var prIn = project(pIn.x * 0.985, pIn.y * 0.985, pIn.z * 0.985, yaw, pitch, sc, cx, cy);
              var prOut = project(pIn.x * scaleOut, pIn.y * scaleOut, pIn.z * scaleOut, yaw, pitch, sc, cx, cy);
              if ((prIn.z >= 0) !== frontHalf) continue;
              ctx.globalAlpha = w * (frontHalf ? (tk % 3 === 0 ? 0.78 : 0.42) : 0.14);
              ctx.beginPath();
              ctx.moveTo(prIn.sx, prIn.sy);
              ctx.lineTo(prOut.sx, prOut.sy);
              ctx.stroke();
            }
          }
          ctx.restore();
        });
      };

      var projHubs = earthHotspots.map(function (hs, idx) {
        var p3Top = geo3D(Math.cos(hs.lat), Math.sin(hs.lat), hs.lon, 1.095);
        return { hs: hs, idx: idx, pt: spherePt(hs.lat, hs.lon, 1.012), pinTop: project(p3Top.x, p3Top.y, p3Top.z, yaw, pitch, sc, cx, cy), p3Top: p3Top };
      });

      var drawSatellite = function (oIdx) {
        var pos = sat3D[oIdx];
        var posNext = orbitPos(oIdx, satAngles[oIdx] + 0.06);
        var prSat = project(pos.x, pos.y, pos.z, yaw, pitch, sc, cx, cy);

        var len = Math.hypot(pos.x, pos.y, pos.z) || 1;
        var tx3 = (pos.x / len) * rEarth;
        var ty3 = (pos.y / len) * rEarth;
        var tz3 = (pos.z / len) * rEarth;
        var prTarget = project(tx3, ty3, tz3, yaw, pitch, sc, cx, cy);
        var lockedHub = null;
        projHubs.forEach(function (h) {
          if (h.pt.z > 0.10) {
            var d = Math.hypot(h.pt.sx - prTarget.sx, h.pt.sy - prTarget.sy);
            if (d < 78 * prTarget.persp && (!lockedHub || d < lockedHub.d)) lockedHub = { h: h, d: d };
          }
        });
        if (lockedHub) {
          var hp3 = geo3D(Math.cos(lockedHub.h.hs.lat), Math.sin(lockedHub.h.hs.lat), lockedHub.h.hs.lon, 1.008);
          tx3 = hp3.x; ty3 = hp3.y; tz3 = hp3.z;
          prTarget = lockedHub.h.pt;
        }

        if (prTarget.z > -0.04) {
          var nLen = Math.hypot(tx3, ty3, tz3) || 1;
          var nx = tx3 / nLen, ny = ty3 / nLen, nz = tz3 / nLen;
          var ux = -nz, uy = 0, uz = nx;
          var uLen = Math.hypot(ux, uy, uz) || 1;
          ux /= uLen; uy /= uLen; uz /= uLen;
          var vx = ny * uz - nz * uy, vy = nz * ux - nx * uz, vz = nx * uy - ny * ux;
          var swHalf = oIdx === 0 ? 0.115 : 0.088;
          var corners3D = [
            [-swHalf, -swHalf * 0.72],
            [swHalf, -swHalf * 0.72],
            [swHalf, swHalf * 0.72],
            [-swHalf, swHalf * 0.72]
          ].map(function (pair) {
            var px3 = tx3 + (ux * pair[0] + vx * pair[1]) * rEarth;
            var py3 = ty3 + (uy * pair[0] + vy * pair[1]) * rEarth;
            var pz3 = tz3 + (uz * pair[0] + vz * pair[1]) * rEarth;
            var pL = Math.hypot(px3, py3, pz3) || 1;
            var sRad = rEarth * 1.012;
            return { x: (px3 / pL) * sRad, y: (py3 / pL) * sRad, z: (pz3 / pL) * sRad };
          });
          var cProj = corners3D.map(function (c) { return project(c.x, c.y, c.z, yaw, pitch, sc, cx, cy); });
          ctx.save();
          ctx.globalAlpha = w;
          var beamCol = lockedHub && !lockedHub.h.hs.isDC ? '255, 181, 71' : '79, 209, 255';
          for (var f = 0; f < 4; f += 1) {
            var cA = cProj[f], cB = cProj[(f + 1) % 4];
            var grad = ctx.createLinearGradient(prSat.sx, prSat.sy, (cA.sx + cB.sx) * 0.5, (cA.sy + cB.sy) * 0.5);
            grad.addColorStop(0, 'rgba(' + beamCol + ', 0.24)');
            grad.addColorStop(1, 'rgba(' + beamCol + ', 0.05)');
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.moveTo(prSat.sx, prSat.sy);
            ctx.lineTo(cA.sx, cA.sy);
            ctx.lineTo(cB.sx, cB.sy);
            ctx.closePath();
            ctx.fill();
          }
          ctx.strokeStyle = 'rgba(' + beamCol + ', 0.62)';
          ctx.lineWidth = 0.9;
          cProj.forEach(function (cp) {
            ctx.beginPath();
            ctx.moveTo(prSat.sx, prSat.sy);
            ctx.lineTo(cp.sx, cp.sy);
            ctx.stroke();
          });
          ctx.fillStyle = 'rgba(' + beamCol + ', 0.22)';
          ctx.strokeStyle = lockedHub && !lockedHub.h.hs.isDC ? '#FFB547' : '#4FD1FF';
          ctx.lineWidth = 1.3;
          ctx.beginPath();
          ctx.moveTo(cProj[0].sx, cProj[0].sy);
          ctx.lineTo(cProj[1].sx, cProj[1].sy);
          ctx.lineTo(cProj[2].sx, cProj[2].sy);
          ctx.lineTo(cProj[3].sx, cProj[3].sy);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }

        var tx = posNext.x - pos.x, ty = posNext.y - pos.y, tz = posNext.z - pos.z;
        var tLen = Math.hypot(tx, ty, tz) || 1;
        tx /= tLen; ty /= tLen; tz /= tLen;
        var rx = pos.x / len, ry = pos.y / len, rz = pos.z / len;
        var wx = ry * tz - rz * ty, wy = rz * tx - rx * tz, wz = rx * ty - ry * tx;
        var wLen = Math.hypot(wx, wy, wz) || 1;
        wx /= wLen; wy /= wLen; wz /= wLen;

        [-1, 1].forEach(function (side) {
          var rInner = 0.06, rOuter = 0.255, halfChord = 0.045;
          var p0 = project(pos.x + wx * side * rInner - tx * halfChord, pos.y + wy * side * rInner - ty * halfChord, pos.z + wz * side * rInner - tz * halfChord, yaw, pitch, sc, cx, cy);
          var p1 = project(pos.x + wx * side * rOuter - tx * halfChord, pos.y + wy * side * rOuter - ty * halfChord, pos.z + wz * side * rOuter - tz * halfChord, yaw, pitch, sc, cx, cy);
          var p2 = project(pos.x + wx * side * rOuter + tx * halfChord, pos.y + wy * side * rOuter + ty * halfChord, pos.z + wz * side * rOuter + tz * halfChord, yaw, pitch, sc, cx, cy);
          var p3 = project(pos.x + wx * side * rInner + tx * halfChord, pos.y + wy * side * rInner + ty * halfChord, pos.z + wz * side * rInner + tz * halfChord, yaw, pitch, sc, cx, cy);
          drawQuad(p0, p1, p2, p3, '#0284C7', 'rgba(245, 245, 243, 0.65)', 0.95, w);
        });

        drawIsoCube3D(pos.x, pos.y, pos.z, 0.038, yaw, pitch, sc, cx, cy, {
          top: '#FFFFFF', left: '#CBD5E1', front: '#E2E8F0', right: '#94A3B8', stroke: '#0F172A'
        }, w);
      };

      drawOrbitHalf(false);
      [0, 1].forEach(function (oIdx) {
        if (project(sat3D[oIdx].x, sat3D[oIdx].y, sat3D[oIdx].z, yaw, pitch, sc, cx, cy).z < 0) drawSatellite(oIdx);
      });

      var pCenter = project(0, 0, 0, yaw, pitch, sc, cx, cy);
      var rPx = rEarth * sc * pCenter.persp;
      ctx.save();
      ctx.globalAlpha = w;
      var atm = ctx.createRadialGradient(pCenter.sx - rPx * 0.14, pCenter.sy - rPx * 0.16, rPx * 0.84, pCenter.sx, pCenter.sy, rPx * 1.24);
      atm.addColorStop(0, 'rgba(79, 209, 255, 0.34)');
      atm.addColorStop(0.55, 'rgba(56, 189, 248, 0.12)');
      atm.addColorStop(1, 'rgba(79, 209, 255, 0)');
      ctx.fillStyle = atm;
      ctx.beginPath();
      ctx.arc(pCenter.sx, pCenter.sy, rPx * 1.24, 0, Math.PI * 2);
      ctx.fill();

      var sph = ctx.createRadialGradient(pCenter.sx - rPx * 0.38, pCenter.sy - rPx * 0.38, rPx * 0.05, pCenter.sx + rPx * 0.12, pCenter.sy + rPx * 0.14, rPx * 1.06);
      sph.addColorStop(0, '#243D5C');
      sph.addColorStop(0.38, '#132338');
      sph.addColorStop(0.74, '#08101C');
      sph.addColorStop(1, '#03060B');
      ctx.fillStyle = sph;
      ctx.beginPath();
      ctx.arc(pCenter.sx, pCenter.sy, rPx, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.beginPath();
      ctx.arc(pCenter.sx, pCenter.sy, rPx - 0.5, 0, Math.PI * 2);
      ctx.clip();

      for (var m = 0; m < 12; m += 1) {
        var mLon = (m / 12) * Math.PI * 2;
        ['back', 'front'].forEach(function (pass) {
          ctx.strokeStyle = pass === 'front' ? (m % 3 === 0 ? 'rgba(79, 209, 255, 0.24)' : 'rgba(245, 245, 243, 0.11)') : 'rgba(79, 209, 255, 0.05)';
          ctx.lineWidth = pass === 'front' && m % 3 === 0 ? 0.9 : 0.65;
          ctx.beginPath();
          var pen = false;
          for (var s = 0; s <= 36; s += 1) {
            var lat = -Math.PI * 0.48 + (s / 36) * Math.PI * 0.96;
            var pt = spherePt(lat, mLon);
            var ok = pass === 'front' ? pt.z >= -0.01 : pt.z < 0.01;
            if (ok) {
              if (!pen) { ctx.moveTo(pt.sx, pt.sy); pen = true; }
              else ctx.lineTo(pt.sx, pt.sy);
            } else pen = false;
          }
          ctx.stroke();
        });
      }

      var cyw = Math.cos(yaw), syw = Math.sin(yaw);
      var cp = Math.cos(pitch), sp = Math.sin(pitch);
      var dotBrightSz = clamp(rPx * 0.021, 1.05, 2.2);
      var dotMidSz = clamp(rPx * 0.018, 0.92, 1.85);
      var dotLimbSz = clamp(rPx * 0.014, 0.80, 1.45);
      var dotBackSz = clamp(rPx * 0.012, 0.72, 1.25);
      var backDots = [], limbDots = [], midDots = [], brightDots = [];
      for (var di = 0; di < earthLandDots.length; di += 1) {
        var d = earthLandDots[di];
        var da = d.lon + earthSpin;
        var dx3 = rEarth * d.cl * Math.sin(da);
        var dy3 = rEarth * d.sl;
        var dz3 = rEarth * d.cl * Math.cos(da);
        var x1 = dx3 * cyw - dz3 * syw;
        var z1 = dx3 * syw + dz3 * cyw;
        var y2 = dy3 * cp - z1 * sp;
        var z2 = dy3 * sp + z1 * cp;
        var persp = 5.4 / (5.4 - z2);
        var sx = cx + x1 * sc * persp;
        var sy = cy - y2 * sc * persp;
        if (z2 <= 0.01) {
          if (!compact || (di & 1) === 0) backDots.push(sx, sy);
          continue;
        }
        var nl = -0.45 * (x1 / rEarth) + 0.50 * (y2 / rEarth) + 0.74 * (z2 / rEarth);
        if (z2 / rEarth > 0.34 && nl > 0.52) brightDots.push(sx, sy);
        else if (z2 / rEarth > 0.18) midDots.push(sx, sy);
        else limbDots.push(sx, sy);
      }

      var paintDots = function (arr, sz, col) {
        ctx.fillStyle = col;
        ctx.beginPath();
        for (var k = 0; k < arr.length; k += 2) ctx.rect(arr[k] - sz * 0.5, arr[k + 1] - sz * 0.5, sz, sz);
        ctx.fill();
      };
      paintDots(backDots, dotBackSz, 'rgba(79, 209, 255, 0.115)');
      paintDots(limbDots, dotLimbSz, 'rgba(79, 209, 255, 0.44)');
      paintDots(midDots, dotMidSz, '#CBD5E1');
      paintDots(brightDots, dotBrightSz, '#F8FAFC');
      ctx.restore();

      earthGridLinks.forEach(function (pair, gIdx) {
        var ha = earthHotspots[pair[0]];
        var hb = earthHotspots[pair[1]];
        ctx.strokeStyle = 'rgba(79, 209, 255, 0.88)';
        ctx.lineWidth = 1.35;
        ctx.beginPath();
        var pen = false;
        var arcPts = [];
        for (var s = 0; s <= 22; s += 1) {
          var u = s / 22;
          var pt = spherePt(lerp(ha.lat, hb.lat, u) + Math.sin(u * Math.PI) * 0.07, lerp(ha.lon, hb.lon, u), 1.012 + Math.sin(u * Math.PI) * 0.085);
          arcPts.push(pt);
          if (pt.z >= 0.01) {
            if (!pen) { ctx.moveTo(pt.sx, pt.sy); pen = true; }
            else ctx.lineTo(pt.sx, pt.sy);
          } else pen = false;
        }
        ctx.stroke();
        var uPulse = (simT * 0.58 + gIdx * 0.19) % 1;
        var pSlot = arcPts[Math.min(arcPts.length - 1, Math.floor(uPulse * arcPts.length))];
        if (pSlot && pSlot.z >= 0.03) {
          ctx.fillStyle = '#FFB547';
          ctx.beginPath();
          ctx.arc(pSlot.sx, pSlot.sy, 2.2 * pSlot.persp, 0, Math.PI * 2);
          ctx.fill();
        }
      });

      projHubs.forEach(function (item) {
        if (item.pt.z < 0.05) return;
        var pulse = 0.5 + 0.5 * Math.sin(simT * 3.1 + item.idx * 1.3);
        ctx.strokeStyle = item.hs.col;
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.moveTo(item.pt.sx, item.pt.sy);
        ctx.lineTo(item.pinTop.sx, item.pinTop.sy);
        ctx.stroke();

        if (item.hs.isDC) {
          drawIsoCube3D(item.p3Top.x, item.p3Top.y, item.p3Top.z, compact ? 0.025 : 0.030, yaw, pitch, sc, cx, cy, {
            top: '#E0F7FF', left: '#4FD1FF', front: '#0EA5E9', right: '#0369A1', stroke: '#082F49'
          }, w);
        } else {
          ctx.fillStyle = item.hs.col;
          ctx.strokeStyle = '#FFFFFF';
          ctx.lineWidth = 1.0;
          ctx.beginPath();
          ctx.arc(item.pinTop.sx, item.pinTop.sy, (compact ? 2.5 : 3.3) * item.pinTop.persp, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }

        ctx.save();
        ctx.strokeStyle = item.hs.col;
        ctx.lineWidth = 1.0;
        ctx.globalAlpha = w * (0.34 + 0.44 * pulse);
        ctx.beginPath();
        ctx.arc(item.pt.sx, item.pt.sy, (compact ? 3.8 + pulse * 3.4 : 5.2 + pulse * 4.8) * item.pt.persp, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      });

      ctx.strokeStyle = 'rgba(79, 209, 255, 0.34)';
      ctx.lineWidth = 1.15;
      ctx.beginPath();
      ctx.arc(pCenter.sx, pCenter.sy, rPx, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(186, 230, 253, 0.78)';
      ctx.lineWidth = 1.65;
      ctx.beginPath();
      ctx.arc(pCenter.sx, pCenter.sy, rPx, -Math.PI * 0.92, -Math.PI * 0.18);
      ctx.stroke();
      ctx.restore();

      drawOrbitHalf(true);
      [0, 1].forEach(function (oIdx) {
        if (project(sat3D[oIdx].x, sat3D[oIdx].y, sat3D[oIdx].z, yaw, pitch, sc, cx, cy).z >= 0) drawSatellite(oIdx);
      });

      if (w > 0.25) {
        var hudA = smoothstep(0.25, 0.75, w);
        var visibleHubs = projHubs
          .filter(function (h) { return h.pt.z > 0.14; })
          .sort(function (a, b) { return (b.hs.prio * 0.32 + b.pt.z) - (a.hs.prio * 0.32 + a.pt.z); });
        var leftPool = visibleHubs.filter(function (h) { return h.pinTop.sx < cx; });
        var rightPool = visibleHubs.filter(function (h) { return h.pinTop.sx >= cx; });
        var useShort = cw < 560;
        var pickSideTwo = function (pool) {
          if (pool.length <= 1) return pool.slice();
          var first = pool[0];
          var candidates = pool.filter(function (h) {
            return (
              h !== first &&
              Math.abs(h.pinTop.sy - first.pinTop.sy) > (compact ? 18 : 28) &&
              Math.max(first.pinTop.sy, h.pinTop.sy) >= cy - rPx * 0.24
            );
          });
          if (!candidates.length) return [first];
          var second = null;
          for (var i = 0; i < candidates.length; i += 1) {
            if (candidates[i].hs.isDC !== first.hs.isDC) { second = candidates[i]; break; }
          }
          if (!second) second = candidates[0];
          var pair = [first, second];
          pair.sort(function (a, b) { return a.pinTop.sy - b.pinTop.sy; });
          return pair;
        };
        var leftPicked = pickSideTwo(leftPool);
        var rightPicked = pickSideTwo(rightPool);

        var drawSlotCallout = function (h, sideSign, slotIdx, slotCount) {
          var text = useShort ? h.hs.short : h.hs.label;
          ctx.save();
          ctx.globalAlpha = hudA;
          ctx.font = (compact ? '500 7.9px' : '500 9.0px') + ' "Geist Mono", monospace';
          var padX = compact ? 5 : 8;
          var bh = compact ? 17 : 20;
          var tw = ctx.measureText(text).width;
          var bw = Math.round(tw + padX * 2 + 10);
          var bx = sideSign < 0
            ? (compact ? 6 : Math.round(clamp(cx - rPx * 1.04 - bw, 8, Math.max(8, cx - rPx * 0.78 - bw))))
            : (compact ? Math.max(6, cw - bw - 6) : Math.round(clamp(cx + rPx * 0.78, Math.min(cw - bw - 8, cx + rPx * 0.78), cw - bw - 8)));
          var targetY;
          if (slotCount === 1) targetY = clamp(h.pinTop.sy - bh * 0.5, 10, ch - bh - 12);
          else if (slotIdx === 0) targetY = compact ? clamp(cy - rPx * 0.90, 8, cy - bh - 8) : clamp(Math.min(h.pinTop.sy - 16, cy - rPx * 0.52), 12, cy - bh - 10);
          else targetY = compact ? clamp(Math.max(h.pinTop.sy + 8, cy + rPx * 0.36), cy + 8, ch - bh - 10) : clamp(Math.max(h.pinTop.sy + 10, cy + rPx * 0.32), cy + 10, ch - bh - 14);
          var by = Math.round(targetY);
          var attachX = sideSign < 0 ? bx + bw : bx;
          var attachY = by + bh * 0.5;
          var elbowX = Math.round(lerp(h.pinTop.sx, attachX, 0.52));

          ctx.strokeStyle = 'rgba(245, 245, 243, 0.42)';
          ctx.lineWidth = 0.95;
          ctx.beginPath();
          ctx.moveTo(h.pinTop.sx, h.pinTop.sy);
          ctx.lineTo(elbowX, attachY);
          ctx.lineTo(attachX, attachY);
          ctx.stroke();

          ctx.fillStyle = 'rgba(10, 13, 20, 0.92)';
          ctx.strokeStyle = h.hs.isDC ? 'rgba(79, 209, 255, 0.36)' : 'rgba(255, 181, 71, 0.38)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          if (ctx.roundRect) ctx.roundRect(bx, by, bw, bh, 2);
          else ctx.rect(bx, by, bw, bh);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = h.hs.col;
          ctx.beginPath();
          ctx.arc(bx + padX + 2.2, by + bh * 0.5, 2.3, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = '#F5F5F3';
          ctx.textBaseline = 'middle';
          ctx.textAlign = 'left';
          ctx.fillText(text, bx + padX + 8, by + bh * 0.5 + 0.5);
          ctx.restore();
        };

        leftPicked.forEach(function (h, idx) { drawSlotCallout(h, -1, idx, leftPicked.length); });
        rightPicked.forEach(function (h, idx) { drawSlotCallout(h, 1, idx, rightPicked.length); });
      }
    };

    /* =====================================================================
       SPATIAL 02 — ORBITARIUM: 3D NASA Solar System Ephemeris & Mars Transfer
       ===================================================================== */
    var orbitariumAsteroidBelt = (function () {
      var pts = [];
      var s = 41923;
      var rnd = function () { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
      for (var i = 0; i < 86; i += 1) {
        pts.push({
          r: 0.68 + rnd() * 0.10,
          ang: rnd() * Math.PI * 2,
          y: (rnd() - 0.5) * 0.032,
          sz: 0.60 + rnd() * 0.80,
          a: 0.18 + rnd() * 0.24,
          spd: 0.16 + rnd() * 0.08
        });
      }
      return pts;
    })();

    var orbitariumKuiperBelt = (function () {
      var pts = [];
      var s = 92717;
      var rnd = function () { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
      for (var i = 0; i < 185; i += 1) {
        pts.push({
          r: 1.49 + rnd() * 0.19,
          ang: rnd() * Math.PI * 2,
          y: (rnd() - 0.5) * 0.090,
          sz: 0.65 + rnd() * 1.00,
          a: 0.16 + rnd() * 0.28,
          icy: rnd() > 0.35,
          spd: 0.025 + rnd() * 0.025
        });
      }
      return pts;
    })();

    var renderOrbitarium = function (w, baseScale, cx, cy) {
      var compact = cw < 480 || ch < 210;
      var sc = baseScale * (compact ? 0.90 : 0.89) * lerp(0.90, 1.0, w);
      var yaw = 0.28 + Math.sin(simT * 0.10) * 0.12 + mouseX * 0.22;
      var pitch = 0.50 - mouseY * 0.10;

      // Full 8-planet + Pluto (tilted Kuiper Belt dwarf planet) J2000 solar system
      var planets = [
        { name: 'MERCURY', r: 0.24, inc: 0.11,  speed: 1.38, phase: 1.05, sz: 2.8, col: '#E2E8F0', rim: '#64748B', glow: 'rgba(226, 232, 240, 0.22)' },
        { name: 'VENUS',   r: 0.35, inc: 0.055, speed: 0.98, phase: 2.65, sz: 3.6, col: '#FEF08A', rim: '#B45309', glow: 'rgba(254, 240, 138, 0.26)' },
        { name: 'EARTH',   r: 0.47, inc: 0.00,  speed: 0.52, phase: 3.55, sz: 4.5, col: '#38BDF8', rim: '#0369A1', hasMoon: true, glow: 'rgba(79, 209, 255, 0.34)' },
        { name: 'MARS',    r: 0.60, inc: 0.032, speed: 0.34, phase: 5.05, sz: 3.6, col: '#FB923C', rim: '#9A3412', glow: 'rgba(251, 146, 60, 0.28)' },
        { name: 'JUPITER', r: 0.91, inc: -0.025, speed: 0.15, phase: 0.42, sz: 7.4, col: '#FDBA74', rim: '#7C2D12', isJupiter: true, glow: 'rgba(253, 186, 116, 0.24)' },
        { name: 'SATURN',  r: 1.12, inc: 0.045, speed: 0.095, phase: 2.15, sz: 5.8, col: '#FDE68A', rim: '#92400E', hasRings: true, glow: 'rgba(253, 230, 138, 0.22)' },
        { name: 'URANUS',  r: 1.29, inc: -0.018, speed: 0.060, phase: 4.10, sz: 4.6, col: '#67E8F9', rim: '#0E7490', hasUranusRing: true, glow: 'rgba(103, 232, 249, 0.38)' },
        { name: 'NEPTUNE', r: 1.43, inc: 0.030, speed: 0.042, phase: 5.45, sz: 4.5, col: '#60A5FA', rim: '#1D4ED8', glow: 'rgba(96, 165, 250, 0.44)' },
        { name: 'PLUTO',   r: 1.56, inc: 0.22,  speed: 0.028, phase: 1.35, sz: 2.7, col: '#F1F5F9', rim: '#64748B', isDwarf: true, glow: 'rgba(226, 232, 240, 0.28)' }
      ];

      var orbPt3 = function (p, ang) {
        var x = Math.cos(ang) * p.r;
        var z = Math.sin(ang) * p.r;
        var y = -z * Math.sin(p.inc);
        return { x: x, y: y, z: z * Math.cos(p.inc) };
      };

      // 1. Calibrated J2000 Ecliptic Coordinate Reticle + Outer Degree Ticks (Kuiper Boundary)
      ctx.save();
      ctx.globalAlpha = w * 0.20;
      ctx.strokeStyle = '#4FD1FF';
      ctx.lineWidth = 0.75;
      [0, Math.PI * 0.5].forEach(function (axA) {
        var pA = project(Math.cos(axA) * 1.66, 0, Math.sin(axA) * 1.66, yaw, pitch, sc, cx, cy);
        var pB = project(-Math.cos(axA) * 1.66, 0, -Math.sin(axA) * 1.66, yaw, pitch, sc, cx, cy);
        ctx.beginPath();
        ctx.moveTo(pA.sx, pA.sy);
        ctx.lineTo(pB.sx, pB.sy);
        ctx.stroke();
      });
      // Outer J2000 ring + 36 degree ticks
      for (var tIdx = 0; tIdx < 36; tIdx += 1) {
        var ta0 = (tIdx / 36) * Math.PI * 2;
        var ta1 = ((tIdx + 1) / 36) * Math.PI * 2;
        var tr0 = project(Math.cos(ta0) * 1.64, 0, Math.sin(ta0) * 1.64, yaw, pitch, sc, cx, cy);
        var tr1 = project(Math.cos(ta1) * 1.64, 0, Math.sin(ta1) * 1.64, yaw, pitch, sc, cx, cy);
        ctx.globalAlpha = w * 0.16;
        ctx.beginPath();
        ctx.moveTo(tr0.sx, tr0.sy);
        ctx.lineTo(tr1.sx, tr1.sy);
        ctx.stroke();

        var isMajor = tIdx % 9 === 0;
        var tickIn = isMajor ? 1.56 : 1.60;
        var tk0 = project(Math.cos(ta0) * tickIn, 0, Math.sin(ta0) * tickIn, yaw, pitch, sc, cx, cy);
        ctx.globalAlpha = w * (isMajor ? 0.50 : 0.22);
        ctx.beginPath();
        ctx.moveTo(tk0.sx, tk0.sy);
        ctx.lineTo(tr0.sx, tr0.sy);
        ctx.stroke();
      }
      ctx.restore();

      // 2. Depth-shaded Main Asteroid Belt + Outer Kuiper Belt (30-50 AU)
      ctx.save();
      orbitariumAsteroidBelt.forEach(function (ab) {
        var a = ab.ang + simT * ab.spd * 0.18;
        var pr = project(Math.cos(a) * ab.r, ab.y, Math.sin(a) * ab.r, yaw, pitch, sc, cx, cy);
        var dA = clamp((pr.z + 1.7) / 3.4, 0.22, 1.0);
        ctx.globalAlpha = w * ab.a * dA;
        ctx.fillStyle = '#CBD5E1';
        ctx.beginPath();
        ctx.arc(pr.sx, pr.sy, ab.sz * pr.persp, 0, Math.PI * 2);
        ctx.fill();
      });
      orbitariumKuiperBelt.forEach(function (kb) {
        var a = kb.ang + simT * kb.spd * 0.20;
        var pr = project(Math.cos(a) * kb.r, kb.y, Math.sin(a) * kb.r, yaw, pitch, sc, cx, cy);
        var dA = clamp((pr.z + 1.8) / 3.6, 0.20, 1.0);
        ctx.globalAlpha = w * kb.a * dA;
        ctx.fillStyle = kb.icy ? '#7DD3FC' : '#E2E8F0';
        ctx.beginPath();
        ctx.arc(pr.sx, pr.sy, (compact ? kb.sz * 0.85 : kb.sz) * pr.persp, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.restore();

      // 3. Draw all 8 planetary orbits + Pluto's tilted Kuiper Belt orbit (depth-shaded back -> front)
      planets.forEach(function (p, pIdx) {
        var segs = compact ? 52 : 68;
        var isEarth = pIdx === 2;
        var isJupiter = pIdx === 4;
        var isUranus = pIdx === 6;
        var isNeptune = pIdx === 7;
        var isPluto = pIdx === 8;
        for (var s = 0; s < segs; s += 1) {
          if (isPluto && s % 2 === 1) continue;
          var a0 = (s / segs) * Math.PI * 2;
          var a1 = ((s + 1) / segs) * Math.PI * 2;
          var q0 = orbPt3(p, a0);
          var q1 = orbPt3(p, a1);
          var pr0 = project(q0.x, q0.y, q0.z, yaw, pitch, sc, cx, cy);
          var pr1 = project(q1.x, q1.y, q1.z, yaw, pitch, sc, cx, cy);
          var depthA = clamp(((pr0.z + pr1.z) * 0.5 + 1.6) / 3.2, 0.16, 0.92);
          ctx.save();
          ctx.globalAlpha = w * depthA * (isEarth ? 0.78 : isJupiter ? 0.64 : isNeptune ? 0.54 : isUranus ? 0.48 : isPluto ? 0.34 : 0.32);
          ctx.strokeStyle = isEarth ? '#4FD1FF' : isJupiter ? '#FFB547' : isUranus ? '#67E8F9' : isNeptune ? '#60A5FA' : isPluto ? '#CBD5E1' : 'rgba(245, 245, 243, 0.48)';
          ctx.lineWidth = isEarth ? 1.25 : isJupiter ? 1.10 : (isUranus || isNeptune) ? 0.95 : 0.75;
          ctx.beginPath();
          ctx.moveTo(pr0.sx, pr0.sy);
          ctx.lineTo(pr1.sx, pr1.sy);
          ctx.stroke();
          ctx.restore();
        }
      });

      // 4. Compute current 3D positions for all 8 planets
      var pStates = planets.map(function (p) {
        var ang = p.phase + simT * p.speed * 0.28;
        var pos = orbPt3(p, ang);
        return { p: p, ang: ang, pos: pos, pr: project(pos.x, pos.y, pos.z, yaw, pitch, sc, cx, cy) };
      });

      var earthSt = pStates[2];
      var jupSt = pStates[4];

      // 5. Autonomous Space-Robotics Multi-Body Gravity-Assist Trajectory:
      //    Earth -> Jupiter Hyperbolic Gravity-Assist Slingshot -> Outer System / Kuiper Belt
      //    Plus 3 faint Monte Carlo policy rollout candidates converging onto Jupiter!
      var jupRadDir = { x: Math.cos(jupSt.ang), z: Math.sin(jupSt.ang) };
      var jupTanDir = { x: -Math.sin(jupSt.ang), z: Math.cos(jupSt.ang) };
      // Periapsis point just outside Jupiter's trailing limb so gravity visibly bends the path
      var pStart = { x: earthSt.pos.x, y: earthSt.pos.y, z: earthSt.pos.z };
      var pFlyby = {
        x: jupSt.pos.x + jupRadDir.x * 0.11 - jupTanDir.x * 0.08,
        y: jupSt.pos.y + 0.035,
        z: jupSt.pos.z + jupRadDir.z * 0.11 - jupTanDir.z * 0.08
      };
      // Outbound deep-space Kuiper Belt target swung forward along Jupiter's velocity boost
      var outAng = jupSt.ang + 0.78;
      var pKuiper = {
        x: Math.cos(outAng) * 1.56,
        y: 0.09,
        z: Math.sin(outAng) * 1.56
      };

      // Smooth C1 piecewise quadratic Bezier spline: Leg 1 (Earth -> Jupiter), Leg 2 (Jupiter -> Kuiper Belt)
      // Tangent at pFlyby aligned with Jupiter's prograde boost vector
      var c1 = {
        x: (pStart.x + pFlyby.x) * 0.5 - jupTanDir.x * 0.24 + jupRadDir.x * 0.06,
        y: 0.10,
        z: (pStart.z + pFlyby.z) * 0.5 - jupTanDir.z * 0.24 + jupRadDir.z * 0.06
      };
      // Reflect c1 across pFlyby for exact C1 continuity through the hyperbolic gravity-assist bend!
      var c2 = {
        x: pFlyby.x + (pFlyby.x - c1.x) * 0.92,
        y: pFlyby.y + (pFlyby.y - c1.y) * 0.70 + 0.04,
        z: pFlyby.z + (pFlyby.z - c1.z) * 0.92
      };

      var evalAssist = function (u, jitterA, jitterB) {
        var jA = jitterA || 0;
        var jB = jitterB || 0;
        if (u <= 0.5) {
          var t = u * 2;
          var mt = 1 - t;
          var cx1 = c1.x + jA;
          var cz1 = c1.z - jA * 0.8;
          return {
            x: mt * mt * pStart.x + 2 * mt * t * cx1 + t * t * (pFlyby.x + jB * 0.35),
            y: mt * mt * pStart.y + 2 * mt * t * (c1.y + jA * 0.3) + t * t * pFlyby.y,
            z: mt * mt * pStart.z + 2 * mt * t * cz1 + t * t * (pFlyby.z + jB * 0.35)
          };
        } else {
          var t2 = (u - 0.5) * 2;
          var mt2 = 1 - t2;
          var cx2 = c2.x + jB;
          var cz2 = c2.z + jA * 0.9;
          return {
            x: mt2 * mt2 * (pFlyby.x + jB * 0.35) + 2 * mt2 * t2 * cx2 + t2 * t2 * (pKuiper.x + jB * 1.4),
            y: mt2 * mt2 * pFlyby.y + 2 * mt2 * t2 * c2.y + t2 * t2 * (pKuiper.y + jA * 0.4),
            z: mt2 * mt2 * (pFlyby.z + jB * 0.35) + 2 * mt2 * t2 * cz2 + t2 * t2 * (pKuiper.z - jB * 1.1)
          };
        }
      };

      // Draw 3 faint Monte Carlo robotics policy rollout arcs (evaluating alternate delta-v burns)
      ctx.save();
      [[-0.14, 0.11], [0.13, -0.10], [0.06, 0.15]].forEach(function (jt) {
        ctx.globalAlpha = w * 0.24;
        ctx.strokeStyle = '#4FD1FF';
        ctx.setLineDash([2, 4]);
        ctx.lineWidth = 0.85;
        ctx.beginPath();
        for (var ms = 0; ms <= 36; ms += 1) {
          var mp3 = evalAssist(ms / 36, jt[0], jt[1]);
          var mpr = project(mp3.x, mp3.y, mp3.z, yaw, pitch, sc, cx, cy);
          if (ms === 0) ctx.moveTo(mpr.sx, mpr.sy);
          else ctx.lineTo(mpr.sx, mpr.sy);
        }
        ctx.stroke();
      });
      ctx.setLineDash([]);

      // Sample optimal selected autonomous guidance trajectory
      var trajPts = [];
      for (var ts = 0; ts <= 54; ts += 1) {
        var u = ts / 54;
        var q3 = evalAssist(u, 0, 0);
        trajPts.push({ u: u, x: q3.x, y: q3.y, z: q3.z, pr: project(q3.x, q3.y, q3.z, yaw, pitch, sc, cx, cy) });
      }

      // Planned future dashed corridor
      ctx.globalAlpha = w * 0.44;
      ctx.strokeStyle = '#34D399';
      ctx.setLineDash([4, 3]);
      ctx.lineWidth = 1.15;
      ctx.beginPath();
      trajPts.forEach(function (tp, idx) {
        if (idx === 0) ctx.moveTo(tp.pr.sx, tp.pr.sy);
        else ctx.lineTo(tp.pr.sx, tp.pr.sy);
      });
      ctx.stroke();
      ctx.setLineDash([]);

      // Active flown emerald telemetry trail behind probe
      var uProbe = (simT * 0.145) % 1;
      var activeEnd = Math.max(1, Math.floor(uProbe * (trajPts.length - 1)));
      ctx.globalAlpha = w * 0.94;
      ctx.strokeStyle = '#34D399';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      for (var k = 0; k <= activeEnd; k += 1) {
        if (k === 0) ctx.moveTo(trajPts[k].pr.sx, trajPts[k].pr.sy);
        else ctx.lineTo(trajPts[k].pr.sx, trajPts[k].pr.sy);
      }
      ctx.stroke();

      // Jupiter Gravity-Assist delta-v periapsis burn ring + velocity boost vector
      var flybyPr = project(pFlyby.x, pFlyby.y, pFlyby.z, yaw, pitch, sc, cx, cy);
      var nearSlingshot = Math.exp(-Math.pow((uProbe - 0.50) / 0.13, 2));
      var dvPulse = 0.55 + 0.45 * Math.sin(simT * 4.2);
      ctx.globalAlpha = w * (0.42 + 0.50 * nearSlingshot);
      ctx.strokeStyle = '#FFB547';
      ctx.lineWidth = 1.3 + nearSlingshot * 0.9;
      ctx.beginPath();
      ctx.arc(flybyPr.sx, flybyPr.sy, (5.5 + dvPulse * 3.5 + nearSlingshot * 4.5) * flybyPr.persp, 0, Math.PI * 2);
      ctx.stroke();

      // Gravity-well contour rings around Jupiter
      [0.10, 0.155].forEach(function (gwR, gIdx) {
        ctx.globalAlpha = w * (gIdx === 0 ? 0.36 : 0.18) * (0.75 + 0.25 * nearSlingshot);
        ctx.strokeStyle = gIdx === 0 ? '#FFB547' : '#4FD1FF';
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        for (var gs = 0; gs <= 28; gs += 1) {
          var ga = (gs / 28) * Math.PI * 2;
          var gpr = project(jupSt.pos.x + Math.cos(ga) * gwR, jupSt.pos.y, jupSt.pos.z + Math.sin(ga) * gwR, yaw, pitch, sc, cx, cy);
          if (gs === 0) ctx.moveTo(gpr.sx, gpr.sy);
          else ctx.lineTo(gpr.sx, gpr.sy);
        }
        ctx.stroke();
      });
      ctx.restore();

      var probeNode = trajPts[activeEnd];
      var probeAhead = trajPts[Math.min(trajPts.length - 1, activeEnd + 2)];

      // 6. Depth-sort Sun + all 8 Planets + Autonomous Probe back-to-front in Z
      var sunPr = project(0, 0, 0, yaw, pitch, sc, cx, cy);
      var bodies = [{ kind: 'sun', z: sunPr.z, pr: sunPr }];
      pStates.forEach(function (st) { bodies.push({ kind: 'planet', z: st.pr.z, st: st }); });
      bodies.push({ kind: 'probe', z: probeNode.pr.z, node: probeNode, ahead: probeAhead });
      bodies.sort(function (a, b) { return a.z - b.z; });

      bodies.forEach(function (b) {
        if (b.kind === 'sun') {
          var sunR = (compact ? 8.2 : 11.8) * b.pr.persp;
          ctx.save();
          ctx.globalAlpha = w;
          var corona = ctx.createRadialGradient(b.pr.sx, b.pr.sy, sunR * 0.25, b.pr.sx, b.pr.sy, sunR * 2.35);
          corona.addColorStop(0, 'rgba(255, 251, 235, 0.98)');
          corona.addColorStop(0.32, 'rgba(255, 196, 92, 0.50)');
          corona.addColorStop(0.68, 'rgba(249, 115, 22, 0.12)');
          corona.addColorStop(1, 'rgba(255, 181, 71, 0)');
          ctx.fillStyle = corona;
          ctx.beginPath();
          ctx.arc(b.pr.sx, b.pr.sy, sunR * 2.35, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = '#FFFBEB';
          ctx.beginPath();
          ctx.arc(b.pr.sx, b.pr.sy, sunR * 0.66, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
          return;
        }

        if (b.kind === 'probe') {
          var pn = b.node;
          var pa = b.ahead;
          // Forward autonomous optical navigation sensor cone pointing along velocity vector
          var vdx = pa.pr.sx - pn.pr.sx;
          var vdy = pa.pr.sy - pn.pr.sy;
          var vLen = Math.hypot(vdx, vdy) || 1;
          var ux = vdx / vLen;
          var uy = vdy / vLen;
          var coneLen = compact ? 18 : 26;
          var coneSpread = compact ? 7 : 10;
          ctx.save();
          var coneGrad = ctx.createLinearGradient(pn.pr.sx, pn.pr.sy, pn.pr.sx + ux * coneLen, pn.pr.sy + uy * coneLen);
          coneGrad.addColorStop(0, 'rgba(79, 209, 255, 0.42)');
          coneGrad.addColorStop(1, 'rgba(79, 209, 255, 0)');
          ctx.globalAlpha = w;
          ctx.fillStyle = coneGrad;
          ctx.beginPath();
          ctx.moveTo(pn.pr.sx, pn.pr.sy);
          ctx.lineTo(pn.pr.sx + ux * coneLen - uy * coneSpread, pn.pr.sy + uy * coneLen + ux * coneSpread);
          ctx.lineTo(pn.pr.sx + ux * coneLen + uy * coneSpread, pn.pr.sy + uy * coneLen - ux * coneSpread);
          ctx.closePath();
          ctx.fill();
          ctx.restore();

          // Gold robotic spacecraft bus
          drawIsoCube3D(pn.x, pn.y, pn.z, compact ? 0.028 : 0.034, yaw, pitch, sc, cx, cy, {
            top: '#FEF3C7', left: '#FBBF24', front: '#34D399', right: '#047857', stroke: '#064E3B'
          }, w);

          // Twin cyan solar / RTG booms + white high-gain antenna dish
          var wL = project(pn.x - 0.075, pn.y, pn.z, yaw, pitch, sc, cx, cy);
          var wR = project(pn.x + 0.075, pn.y, pn.z, yaw, pitch, sc, cx, cy);
          var dish = project(pn.x, pn.y + 0.036, pn.z, yaw, pitch, sc, cx, cy);
          ctx.save();
          ctx.globalAlpha = w * 0.94;
          ctx.strokeStyle = '#4FD1FF';
          ctx.lineWidth = 2.0;
          ctx.beginPath();
          ctx.moveTo(wL.sx, wL.sy);
          ctx.lineTo(wR.sx, wR.sy);
          ctx.stroke();

          ctx.fillStyle = '#F8FAFC';
          ctx.beginPath();
          ctx.arc(dish.sx, dish.sy, (compact ? 2.1 : 2.7) * dish.persp, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
          return;
        }

        var st = b.st;
        var p = st.p;
        var pr = st.pr;
        var radPx = (compact ? p.sz * 0.84 : p.sz) * pr.persp;

        ctx.save();
        ctx.globalAlpha = w;

        // Subtle atmospheric limb halo so every world (especially Uranus & Neptune) pops cleanly
        if (p.glow) {
          var halo = ctx.createRadialGradient(pr.sx, pr.sy, radPx * 0.7, pr.sx, pr.sy, radPx * 2.4);
          halo.addColorStop(0, p.glow);
          halo.addColorStop(1, 'rgba(5, 6, 8, 0)');
          ctx.fillStyle = halo;
          ctx.beginPath();
          ctx.arc(pr.sx, pr.sy, radPx * 2.4, 0, Math.PI * 2);
          ctx.fill();
        }

        // Uranus signature tilted vertical ice ring (back half)
        if (p.hasUranusRing) {
          ctx.strokeStyle = 'rgba(165, 243, 252, 0.55)';
          ctx.lineWidth = compact ? 0.9 : 1.15;
          ctx.beginPath();
          ctx.ellipse(pr.sx, pr.sy, radPx * 1.75, radPx * 0.55, 1.15, 0, Math.PI * 2);
          ctx.stroke();
        }

        // Saturn BACK ring half (behind planet sphere)
        if (p.hasRings) {
          ctx.strokeStyle = 'rgba(253, 230, 138, 0.52)';
          ctx.lineWidth = compact ? 1.8 : 2.5;
          ctx.beginPath();
          ctx.ellipse(pr.sx, pr.sy, radPx * 2.35, radPx * 0.84, -0.30, Math.PI, Math.PI * 2);
          ctx.stroke();
        }

        // True Sun-facing directional planetary shading!
        var sdx = sunPr.sx - pr.sx;
        var sdy = sunPr.sy - pr.sy;
        var sLen = Math.hypot(sdx, sdy) || 1;
        var litX = pr.sx + (sdx / sLen) * radPx * 0.38;
        var litY = pr.sy + (sdy / sLen) * radPx * 0.38;
        var pg = ctx.createRadialGradient(litX, litY, radPx * 0.08, pr.sx, pr.sy, radPx);
        pg.addColorStop(0, '#FFFFFF');
        pg.addColorStop(0.36, p.col);
        pg.addColorStop(0.78, p.rim);
        pg.addColorStop(1, '#07090E');
        ctx.fillStyle = pg;
        ctx.beginPath();
        ctx.arc(pr.sx, pr.sy, radPx, 0, Math.PI * 2);
        ctx.fill();

        // Subtle atmospheric/equatorial bands on Jupiter
        if (p.isJupiter) {
          ctx.save();
          ctx.beginPath();
          ctx.arc(pr.sx, pr.sy, radPx, 0, Math.PI * 2);
          ctx.clip();
          ctx.strokeStyle = 'rgba(180, 83, 9, 0.45)';
          ctx.lineWidth = Math.max(1.0, radPx * 0.18);
          ctx.beginPath();
          ctx.moveTo(pr.sx - radPx, pr.sy - radPx * 0.25);
          ctx.lineTo(pr.sx + radPx, pr.sy - radPx * 0.18);
          ctx.moveTo(pr.sx - radPx, pr.sy + radPx * 0.24);
          ctx.lineTo(pr.sx + radPx, pr.sy + radPx * 0.30);
          ctx.stroke();
          ctx.restore();

          // 2 Galilean moons orbiting Jupiter
          [0, 1].forEach(function (gm) {
            var gAng = simT * (gm === 0 ? 1.55 : 0.95) + gm * 2.6;
            var gR = gm === 0 ? 0.088 : 0.128;
            var gPr = project(st.pos.x + Math.cos(gAng) * gR, st.pos.y + 0.01, st.pos.z + Math.sin(gAng) * gR, yaw, pitch, sc, cx, cy);
            ctx.fillStyle = gm === 0 ? '#FEF3C7' : '#BAE6FD';
            ctx.beginPath();
            ctx.arc(gPr.sx, gPr.sy, (compact ? 1.15 : 1.45) * gPr.persp, 0, Math.PI * 2);
            ctx.fill();
          });
        }

        // Saturn FRONT ring half (drawn in front of planet sphere for true 3D occlusion!)
        if (p.hasRings) {
          ctx.strokeStyle = 'rgba(253, 230, 138, 0.82)';
          ctx.lineWidth = compact ? 1.9 : 2.6;
          ctx.beginPath();
          ctx.ellipse(pr.sx, pr.sy, radPx * 2.35, radPx * 0.84, -0.30, 0, Math.PI);
          ctx.stroke();
          ctx.strokeStyle = 'rgba(245, 158, 11, 0.45)';
          ctx.lineWidth = compact ? 0.9 : 1.2;
          ctx.beginPath();
          ctx.ellipse(pr.sx, pr.sy, radPx * 1.85, radPx * 0.66, -0.30, 0, Math.PI);
          ctx.stroke();
        }

        // Earth's orbiting Moon
        if (p.hasMoon) {
          var mAng = simT * 1.85;
          var mPr = project(st.pos.x + Math.cos(mAng) * 0.085, st.pos.y + 0.015, st.pos.z + Math.sin(mAng) * 0.085, yaw, pitch, sc, cx, cy);
          ctx.strokeStyle = 'rgba(245, 245, 243, 0.24)';
          ctx.lineWidth = 0.7;
          ctx.beginPath();
          ctx.ellipse(pr.sx, pr.sy, 0.085 * sc * pr.persp, 0.085 * sc * pr.persp * Math.sin(pitch), 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = '#F8FAFC';
          ctx.beginPath();
          ctx.arc(mPr.sx, mPr.sy, 1.35 * mPr.persp, 0, Math.PI * 2);
          ctx.fill();
        }
        // Subtle NASA-Eyes-style telemetry micro-labels on Desktop for unmistakable planetary recognition
        if (!compact && w > 0.45 && p.name !== 'MERCURY' && p.name !== 'VENUS') {
          ctx.save();
          ctx.globalAlpha = w * 0.62;
          ctx.font = '500 8px "Geist Mono", monospace';
          ctx.fillStyle = p.name === 'EARTH' ? '#7DD3FC' : p.name === 'JUPITER' ? '#FDBA74' : p.name === 'URANUS' ? '#A5F3FC' : p.name === 'NEPTUNE' ? '#93C5FD' : 'rgba(245, 245, 243, 0.72)';
          ctx.textAlign = pr.sx < cx ? 'right' : 'left';
          ctx.fillText(p.name, pr.sx + (pr.sx < cx ? -(radPx + 6) : (radPx + 6)), pr.sy + 3);
          ctx.restore();
        }
        ctx.restore();
      });

      // 7. Grounded, Non-Overlapping HUD Callouts
      if (w > 0.25) {
        var hudA = smoothstep(0.25, 0.75, w);
        var kuiperAng = compact ? -0.38 : -0.62;
        var kuiperAnchor = project(Math.cos(kuiperAng) * 1.56, 0, Math.sin(kuiperAng) * 1.56, yaw, pitch, sc, cx, cy);
        drawHudCallout(
          kuiperAnchor.sx,
          kuiperAnchor.sy,
          compact ? 14 : 20,
          compact ? -24 : -22,
          compact ? 'KUIPER BELT \u00B7 J2000' : 'KUIPER BELT \u00B7 30\u201350 AU (J2000)',
          '#4FD1FF',
          hudA
        );
        drawHudCallout(
          jupSt.pr.sx,
          jupSt.pr.sy,
          jupSt.pr.sx < cx ? -20 : 20,
          compact ? 22 : 24,
          compact ? 'JUPITER GRAVITY ASSIST' : 'JUPITER GRAVITY ASSIST (\u0394v)',
          '#FFB547',
          hudA
        );
        if (!compact) {
          var probeSide = probeNode.pr.sx < cx ? -24 : 24;
          var probeYOff = probeNode.pr.sy > cy ? 24 : -24;
          if (Math.abs(probeNode.pr.sx - jupSt.pr.sx) < 110 && Math.abs(probeNode.pr.sy - jupSt.pr.sy) < 70) {
            probeSide = jupSt.pr.sx < cx ? 28 : -28;
            probeYOff = -28;
          }
          drawHudCallout(
            probeNode.pr.sx,
            probeNode.pr.sy,
            probeSide,
            probeYOff,
            'AUTONOMOUS PROBE \u00B7 POLICY ROLLOUT',
            '#34D399',
            hudA
          );
        }
      }
    };

    /* =====================================================================
       SPATIAL 03 — ATLAS WORLD MODELS: 3D Crater Terrain & Space Robotics Sim
       ===================================================================== */
    var renderAtlasWorldModel = function (w, baseScale, cx, cy) {
      var compact = cw < 480 || ch < 210;
      var sc = baseScale * (compact ? 1.06 : 1.0) * lerp(0.90, 1.0, w);
      var yaw = 0.46 + Math.sin(simT * 0.16) * 0.12 + mouseX * 0.20;
      var pitch = 0.48 - mouseY * 0.10;

      // Deterministic 3D Lunar/Martian Crater & Ridge Heightfield Function
      var terrainH = function (x, z) {
        var r = Math.hypot(x + 0.08, z - 0.06);
        // Classic impact crater ring at r = 0.56 with depressed floor & central peak
        var rim = 0.22 * Math.exp(-Math.pow((r - 0.58) / 0.20, 2));
        var bowl = -0.20 * Math.exp(-Math.pow(r / 0.42, 2));
        var peak = 0.09 * Math.exp(-Math.pow(r / 0.13, 2));
        var ridge = 0.06 * Math.sin(x * 2.6 + 0.4) * Math.cos(z * 2.2 - 0.3);
        return bowl + rim + peak + ridge - 0.12;
      };

      var N = compact ? 13 : 16;
      var span = 1.20;
      var grid = [];
      for (var iz = 0; iz <= N; iz += 1) {
        var row = [];
        var vz = -span + (iz / N) * (span * 2);
        for (var ix = 0; ix <= N; ix += 1) {
          var vx = -span + (ix / N) * (span * 2);
          var vy = terrainH(vx, vz);
          row.push({ x: vx, y: vy, z: vz, pr: project(vx, vy, vz, yaw, pitch, sc, cx, cy) });
        }
        grid.push(row);
      }

      // Painter-sort 3D terrain quads back-to-front for solid sculptural relief!
      var quads = [];
      for (var qz = 0; qz < N; qz += 1) {
        for (var qx = 0; qx < N; qx += 1) {
          var p00 = grid[qz][qx];
          var p10 = grid[qz][qx + 1];
          var p11 = grid[qz + 1][qx + 1];
          var p01 = grid[qz + 1][qx];
          var avgZ = (p00.pr.z + p10.pr.z + p11.pr.z + p01.pr.z) * 0.25;
          var avgH = (p00.y + p10.y + p11.y + p01.y) * 0.25;
          quads.push({ p00: p00, p10: p10, p11: p11, p01: p01, z: avgZ, h: avgH });
        }
      }
      quads.sort(function (a, b) { return a.z - b.z; });

      quads.forEach(function (q) {
        var elev = clamp((q.h + 0.30) / 0.52, 0, 1);
        var rC = Math.round(lerp(9, 28, elev));
        var gC = Math.round(lerp(15, 58, elev));
        var bC = Math.round(lerp(26, 88, elev));
        var edgeA = (0.14 + elev * 0.34).toFixed(2);
        drawQuad(
          q.p00.pr, q.p10.pr, q.p11.pr, q.p01.pr,
          'rgba(' + rC + ',' + gC + ',' + bC + ', 0.86)',
          'rgba(79, 209, 255, ' + edgeA + ')',
          0.75,
          w
        );
      });

      // Two 3D Physics-Classified Boulder Hazards with Amber Voxel Bounding Cages
      var hazards = [
        { x: -0.44, z: -0.32, sz: 0.085 },
        { x: 0.36, z: 0.42, sz: 0.075 }
      ];
      var firstHazardTop = null;
      hazards.forEach(function (hz, hIdx) {
        var hy = terrainH(hz.x, hz.z) + hz.sz * 0.85;
        drawIsoCube3D(hz.x, hy, hz.z, hz.sz * 0.72, yaw, pitch, sc, cx, cy, {
          top: '#94A3B8', left: '#475569', front: '#334155', right: '#1E293B', stroke: '#FFB547'
        }, w);
        // 3D wireframe physics bounding box around hazard
        var bR = hz.sz * 1.15;
        var cTop = project(hz.x, hy + bR, hz.z, yaw, pitch, sc, cx, cy);
        if (hIdx === 0) firstHazardTop = cTop;
        ctx.save();
        ctx.globalAlpha = w * 0.75;
        ctx.strokeStyle = '#FFB547';
        ctx.setLineDash([2, 2]);
        ctx.lineWidth = 1.0;
        ctx.strokeRect(cTop.sx - bR * sc * cTop.persp, cTop.sy - bR * 0.35 * sc * cTop.persp, bR * 2 * sc * cTop.persp, bR * 1.75 * sc * cTop.persp);
        ctx.setLineDash([]);
        ctx.restore();
      });

      // Autonomous Rover Pathfinding Trajectory curving along the crater rim
      var pathPts = [];
      for (var ps = 0; ps <= 36; ps += 1) {
        var u = ps / 36;
        var ang = -2.35 + u * 3.15;
        var rad = 0.62 + Math.sin(u * Math.PI * 2) * 0.08;
        var px = -0.06 + Math.cos(ang) * rad;
        var pz = 0.05 + Math.sin(ang) * rad;
        var py = terrainH(px, pz) + 0.032;
        pathPts.push({ x: px, y: py, z: pz, pr: project(px, py, pz, yaw, pitch, sc, cx, cy) });
      }

      ctx.save();
      ctx.globalAlpha = w * 0.88;
      ctx.strokeStyle = '#34D399';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      pathPts.forEach(function (pt, idx) {
        if (idx === 0) ctx.moveTo(pt.pr.sx, pt.pr.sy);
        else ctx.lineTo(pt.pr.sx, pt.pr.sy);
      });
      ctx.stroke();
      ctx.restore();

      // 3D Autonomous Space Rover traversing the planned trajectory + Forward LiDAR Scan Fan
      var uRov = 0.18 + ((simT * 0.11) % 0.68);
      var rIdx = Math.min(pathPts.length - 2, Math.floor(uRov * (pathPts.length - 1)));
      var rov = pathPts[rIdx];
      var rovAhead = pathPts[Math.min(pathPts.length - 1, rIdx + 5)];

      // 3D Volumetric LiDAR terrain-probing fan ahead of rover
      ctx.save();
      ctx.globalAlpha = w * 0.72;
      for (var lf = -2; lf <= 2; lf += 1) {
        var fanX = rovAhead.x + lf * 0.09;
        var fanZ = rovAhead.z - lf * 0.07;
        var fanY = terrainH(fanX, fanZ) + 0.015;
        var fPr = project(fanX, fanY, fanZ, yaw, pitch, sc, cx, cy);
        var mastPr = project(rov.x, rov.y + 0.13, rov.z, yaw, pitch, sc, cx, cy);
        ctx.strokeStyle = 'rgba(79, 209, 255, 0.58)';
        ctx.lineWidth = 0.95;
        ctx.beginPath();
        ctx.moveTo(mastPr.sx, mastPr.sy);
        ctx.lineTo(fPr.sx, fPr.sy);
        ctx.stroke();

        ctx.fillStyle = '#4FD1FF';
        ctx.beginPath();
        ctx.arc(fPr.sx, fPr.sy, 1.7 * fPr.persp, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // Rover chassis + Mast head
      drawIsoCube3D(rov.x, rov.y + 0.042, rov.z, compact ? 0.068 : 0.074, yaw, pitch, sc, cx, cy, {
        top: '#F8FAFC', left: '#CBD5E1', front: '#94A3B8', right: '#475569', stroke: '#0F172A'
      }, w);
      drawIsoCube3D(rov.x + 0.02, rov.y + 0.125, rov.z + 0.02, compact ? 0.028 : 0.032, yaw, pitch, sc, cx, cy, {
        top: '#FEF3C7', left: '#FFB547', front: '#F59E0B', right: '#B45309', stroke: '#451A03'
      }, w);

      var rovMastPr = project(rov.x, rov.y + 0.15, rov.z, yaw, pitch, sc, cx, cy);
      var craterRimPr = grid[Math.floor(N * 0.82)][Math.floor(N * 0.82)].pr;

      if (w > 0.25) {
        var hudA = smoothstep(0.25, 0.75, w);
        drawHudCallout(rovMastPr.sx, rovMastPr.sy, rovMastPr.sx >= cx ? 24 : -24, -26, compact ? 'ROVER LIDAR POLICY' : 'AUTONOMOUS ROVER + LIDAR SIM', '#34D399', hudA);
        if (firstHazardTop) {
          drawHudCallout(firstHazardTop.sx, firstHazardTop.sy, -22, 22, compact ? 'HAZARD ROLLOUT' : 'PHYSICS HAZARD BOUNDING', '#FFB547', hudA);
        }
        if (!compact) {
          drawHudCallout(craterRimPr.sx, craterRimPr.sy, 18, 18, '3D CRATER WORLD MODEL', '#4FD1FF', hudA);
        }
      }
    };

    /* =====================================================================
       APPLIED 01 — ANUBIS: 3D Patent Folios -> Neural Lattice -> Physics Gate
       ===================================================================== */
    var renderAnubis = function (w, baseScale, cx, cy) {
      var compact = cw < 480 || ch < 210;
      var sc = baseScale * lerp(0.90, 1.0, w);
      var yaw = 0.28 + Math.sin(simT * 0.22) * 0.10 + mouseX * 0.16;
      var pitch = 0.23 - mouseY * 0.10;

      patentFolios.forEach(function (pf) {
        var u = (simT * 0.24 + pf.phase) % 1;
        var fx = lerp(-1.40, -0.84, u);
        var fy = lerp(pf.y * 1.15, pf.targetNode.y, smoothstep(0.35, 1.0, u));
        var fz = lerp(pf.z * 1.10, pf.targetNode.z, smoothstep(0.35, 1.0, u));
        var fade = Math.sin(u * Math.PI);
        var hw = 0.082, hh = 0.105, tiltZ = 0.032;
        var cTL = project(fx - hw, fy + hh, fz + tiltZ, yaw, pitch, sc, cx, cy);
        var cTR = project(fx + hw, fy + hh, fz - tiltZ, yaw, pitch, sc, cx, cy);
        var cBR = project(fx + hw, fy - hh, fz - tiltZ, yaw, pitch, sc, cx, cy);
        var cBL = project(fx - hw, fy - hh, fz + tiltZ, yaw, pitch, sc, cx, cy);
        var fAlpha = w * clamp(fade * 1.4, 0.16, 0.96);
        drawQuad(cTL, cTR, cBR, cBL, '#171C28', 'rgba(245, 245, 243, 0.48)', 0.95, fAlpha);
        var hBL = project(fx - hw, fy + hh - 0.032, fz + tiltZ, yaw, pitch, sc, cx, cy);
        var hBR = project(fx + hw, fy + hh - 0.032, fz - tiltZ, yaw, pitch, sc, cx, cy);
        drawQuad(cTL, cTR, hBR, hBL, pf.accent, null, 0, fAlpha);
      });

      var projNodes = new Map();
      nnLayers.forEach(function (layer) {
        layer.forEach(function (n) {
          var yBob = Math.sin(simT * 1.4 + n.layer * 0.8 + n.idx) * 0.016;
          projNodes.set(n, project(n.x, n.y + yBob, n.z, yaw, pitch, sc, cx, cy));
        });
      });

      var edgeItems = nnEdges.map(function (ed) {
        var pa = projNodes.get(ed.a);
        var pb = ed.b.rejectedStop ? project(ed.b.x, ed.b.y, ed.b.z, yaw, pitch, sc, cx, cy) : projNodes.get(ed.b);
        return { ed: ed, pa: pa, pb: pb, z: (pa.z + pb.z) * 0.5 };
      });
      edgeItems.sort(function (a, b) { return a.z - b.z; });

      var waveClock = (simT * 0.46) % 1;
      var drawEdgeItem = function (it) {
        var ed = it.ed, pa = it.pa, pb = it.pb;
        ctx.save();
        var depthA = clamp((pa.z + pb.z + 2.2) / 4.4, 0.28, 1.0);
        if (ed.survivesGate) {
          ctx.strokeStyle = 'rgba(52, 211, 153, 0.72)';
          ctx.lineWidth = 1.65;
        } else if (ed.rejected) {
          ctx.strokeStyle = 'rgba(239, 68, 68, 0.34)';
          ctx.setLineDash([3, 3]);
          ctx.lineWidth = 1.0;
        } else if (ed.activePath) {
          ctx.strokeStyle = 'rgba(255, 181, 71, 0.54)';
          ctx.lineWidth = 1.3;
        } else {
          ctx.strokeStyle = 'rgba(245, 245, 243, 0.16)';
          ctx.lineWidth = 0.85;
        }
        ctx.globalAlpha = w * depthA;
        ctx.beginPath();
        ctx.moveTo(pa.sx, pa.sy);
        ctx.lineTo(pb.sx, pb.sy);
        ctx.stroke();
        ctx.setLineDash([]);

        if (ed.activePath) {
          var u = (waveClock * 1.4 + ed.phase) % 1;
          ctx.globalAlpha = w * Math.sin(u * Math.PI) * 0.96;
          ctx.fillStyle = ed.survivesGate ? '#34D399' : '#FFB547';
          ctx.beginPath();
          ctx.arc(lerp(pa.sx, pb.sx, u), lerp(pa.sy, pb.sy, u), (ed.survivesGate ? 3.2 : 2.5) * lerp(pa.persp, pb.persp, u), 0, Math.PI * 2);
          ctx.fill();
        } else if (ed.rejected) {
          var ur = (waveClock * 1.15 + ed.phase) % 1;
          if (ur < 0.58) {
            var kr = ur / 0.58;
            ctx.globalAlpha = w * 0.88;
            ctx.fillStyle = '#FFB547';
            ctx.beginPath();
            ctx.arc(lerp(pa.sx, pb.sx, kr), lerp(pa.sy, pb.sy, kr), 2.3 * pb.persp, 0, Math.PI * 2);
            ctx.fill();
          } else {
            var kd = (ur - 0.58) / 0.42;
            var dropPt = project(ed.b.x - kd * 0.14, ed.b.y - kd * kd * 0.62, ed.b.z, yaw, pitch, sc, cx, cy);
            ctx.globalAlpha = w * (1 - kd) * 0.92;
            ctx.fillStyle = '#EF4444';
            ctx.beginPath();
            ctx.arc(dropPt.sx, dropPt.sy, 2.4 * dropPt.persp, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        ctx.restore();
      };

      edgeItems.filter(function (it) { return !it.ed.survivesGate; }).forEach(drawEdgeItem);

      var gxA = 0.52, gxB = 0.62, gy = 0.60, gz = 0.54;
      var frameA = [
        project(gxA, -gy, -gz, yaw, pitch, sc, cx, cy),
        project(gxA, -gy, gz, yaw, pitch, sc, cx, cy),
        project(gxA, gy, gz, yaw, pitch, sc, cx, cy),
        project(gxA, gy, -gz, yaw, pitch, sc, cx, cy)
      ];
      var frameB = [
        project(gxB, -gy, -gz, yaw, pitch, sc, cx, cy),
        project(gxB, -gy, gz, yaw, pitch, sc, cx, cy),
        project(gxB, gy, gz, yaw, pitch, sc, cx, cy),
        project(gxB, gy, -gz, yaw, pitch, sc, cx, cy)
      ];
      drawQuad(frameB[0], frameB[1], frameB[2], frameB[3], 'rgba(255, 181, 71, 0.06)', 'rgba(255, 181, 71, 0.48)', 1.1, w);
      drawQuad(frameA[0], frameA[1], frameA[2], frameA[3], 'rgba(255, 181, 71, 0.12)', '#FFB547', 1.45, w);

      var scanY = Math.sin(simT * 1.85) * gy * 0.86;
      var sA = project(gxA, scanY, -gz, yaw, pitch, sc, cx, cy);
      var sB = project(gxA, scanY, gz, yaw, pitch, sc, cx, cy);
      ctx.save();
      ctx.globalAlpha = w;
      ctx.strokeStyle = '#FFB547';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(sA.sx, sA.sy);
      ctx.lineTo(sB.sx, sB.sy);
      ctx.stroke();
      ctx.restore();

      edgeItems.filter(function (it) { return it.ed.survivesGate; }).forEach(drawEdgeItem);

      var allNodes = [];
      nnLayers.forEach(function (layer) {
        layer.forEach(function (n) { allNodes.push({ n: n, pr: projNodes.get(n) }); });
      });
      allNodes.sort(function (a, b) { return a.pr.z - b.pr.z; });
      allNodes.forEach(function (item) {
        var n = item.n, pr = item.pr;
        if (n.layer === 3) {
          var yBob = Math.sin(simT * 1.4 + n.layer * 0.8 + n.idx) * 0.016;
          drawIsoCube3D(n.x, n.y + yBob, n.z, 0.082, yaw, pitch, sc, cx, cy, {
            top: '#CCFBF1', left: '#2DD4BF', front: '#14B8A6', right: '#0F766E', stroke: '#064E3B'
          }, w);
          var pulse = 0.5 + 0.5 * Math.sin(simT * 2.6 + n.idx);
          var ringR = Math.max(compact ? 7 : 12, sc * 0.088) + pulse * Math.max(2, sc * 0.022);
          ctx.save();
          ctx.globalAlpha = w * (0.36 + 0.36 * pulse);
          ctx.strokeStyle = '#34D399';
          ctx.lineWidth = 1.15;
          ctx.beginPath();
          ctx.arc(pr.sx, pr.sy, ringR * pr.persp, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
          return;
        }
        var baseR = Math.max(compact ? 2.3 : 3.8, sc * (n.survivor ? 0.036 : 0.027)) * pr.persp;
        ctx.save();
        ctx.globalAlpha = w;
        if (n.survivor) {
          ctx.fillStyle = 'rgba(255, 181, 71, 0.20)';
          ctx.beginPath();
          ctx.arc(pr.sx, pr.sy, baseR * 1.85, 0, Math.PI * 2);
          ctx.fill();
        }
        var grad = ctx.createRadialGradient(pr.sx - baseR * 0.3, pr.sy - baseR * 0.3, baseR * 0.1, pr.sx, pr.sy, baseR);
        if (n.survivor) {
          grad.addColorStop(0, '#FFFBEB');
          grad.addColorStop(0.5, '#FFB547');
          grad.addColorStop(1, '#B45309');
        } else {
          grad.addColorStop(0, '#FFFFFF');
          grad.addColorStop(0.65, '#94A3B8');
          grad.addColorStop(1, '#475569');
        }
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(pr.sx, pr.sy, baseR, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });

      if (w > 0.25) {
        var hudA = smoothstep(0.25, 0.75, w);
        var pFolioTag = project(-1.18, 0.44, 0, yaw, pitch, sc, cx, cy);
        var pSurvTop = projNodes.get(nnLayers[3][0]);
        drawHudCallout(pFolioTag.sx, pFolioTag.sy, compact ? -8 : -18, compact ? -22 : -24, 'PATENTS & PAPERS', '#4FD1FF', hudA);
        drawHudCallout(frameA[0].sx, frameA[0].sy, -14, 20, 'PYTHON PHYSICS FILTER', '#FFB547', hudA);
        drawHudCallout(pSurvTop.sx, pSurvTop.sy, compact ? 8 : 20, -30, compact ? 'VERIFIED MATCH' : 'VERIFIED BREAKTHROUGHS', '#34D399', hudA);
      }
    };

    /* =====================================================================
       APPLIED 02 — VECTORSCOPE CYBER: 3D Threat-Vector Radar & Neural Shield
       ===================================================================== */
    // Deterministic 12-vertex Geodesic Icosahedron for VectorScope AI Defense Perimeter
    var vectorScopeMesh = (function () {
      var phi = (1 + Math.sqrt(5)) / 2;
      var rawV = [
        [-1, phi, 0], [1, phi, 0], [-1, -phi, 0], [1, -phi, 0],
        [0, -1, phi], [0, 1, phi], [0, -1, -phi], [0, 1, -phi],
        [phi, 0, -1], [phi, 0, 1], [-phi, 0, -1], [-phi, 0, 1]
      ];
      var verts = rawV.map(function (v) {
        var len = Math.hypot(v[0], v[1], v[2]) || 1;
        return { x: v[0] / len, y: v[1] / len, z: v[2] / len };
      });
      var edges = [];
      for (var i = 0; i < verts.length; i += 1) {
        for (var j = i + 1; j < verts.length; j += 1) {
          var d = Math.hypot(verts[i].x - verts[j].x, verts[i].y - verts[j].y, verts[i].z - verts[j].z);
          if (d < 1.15) edges.push([i, j]);
        }
      }
      var faces = [
        [0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11],
        [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
        [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9],
        [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]
      ];
      return { verts: verts, edges: edges, faces: faces };
    })();

    // Deterministic curved adversarial attack vectors + verified clean telemetry streams
    var vectorScopeAttacks = [
      { az: 2.68, el: 0.28, curve: 0.34, speed: 0.36, phase: 0.05, tag: 'PROMPT INJECTION' },
      { az: 3.45, el: -0.18, curve: -0.30, speed: 0.31, phase: 0.38, tag: 'MODEL EXTRACTION' },
      { az: 0.42, el: 0.32, curve: 0.28, speed: 0.34, phase: 0.64, tag: 'DRIFT ANOMALY' },
      { az: 5.55, el: 0.22, curve: -0.32, speed: 0.29, phase: 0.22, tag: 'TOOL HIJACK' },
      { az: 1.92, el: -0.26, curve: 0.26, speed: 0.33, phase: 0.80, tag: 'BOUNDARY PROBE' },
      { az: 4.55, el: 0.34, curve: -0.28, speed: 0.38, phase: 0.50, tag: 'WEIGHT EXFIL' }
    ];
    var vectorScopeClean = [
      { az: 0.95, el: 0.14, curve: 0.18, speed: 0.34, phase: 0.12 },
      { az: 2.25, el: -0.10, curve: -0.16, speed: 0.29, phase: 0.48 },
      { az: 4.10, el: 0.16, curve: 0.15, speed: 0.32, phase: 0.74 },
      { az: 5.15, el: -0.14, curve: -0.18, speed: 0.36, phase: 0.91 }
    ];

    var renderVectorScope = function (w, baseScale, cx, cy) {
      var compact = cw < 480 || ch < 210;
      var sc = baseScale * (compact ? 1.00 : 1.06) * lerp(0.90, 1.0, w);
      var yaw = 0.26 + Math.sin(simT * 0.14) * 0.16 + mouseX * 0.20;
      var pitch = 0.44 - mouseY * 0.10;
      var rShield = 0.66;
      var pOrig = project(0, 0, 0, yaw, pitch, sc, cx, cy);

      // 1. Calibrated 3D Polar Attack-Surface Scope Grid (3 range rings + 36 ticks + crosshairs)
      ctx.save();
      [0.68, 1.04, 1.40].forEach(function (rad, rIdx) {
        ctx.globalAlpha = w * (rIdx === 1 ? 0.46 : rIdx === 2 ? 0.34 : 0.26);
        ctx.strokeStyle = rIdx === 1 ? '#FFB547' : rIdx === 2 ? '#4FD1FF' : '#94A3B8';
        ctx.lineWidth = rIdx === 1 ? 1.2 : 0.9;
        ctx.beginPath();
        for (var s = 0; s <= 64; s += 1) {
          var a = (s / 64) * Math.PI * 2;
          var pt = project(Math.cos(a) * rad, 0, Math.sin(a) * rad, yaw, pitch, sc, cx, cy);
          if (s === 0) ctx.moveTo(pt.sx, pt.sy);
          else ctx.lineTo(pt.sx, pt.sy);
        }
        ctx.stroke();
      });
      // Outer degree ticks & polar crosshairs
      ctx.strokeStyle = '#FFB547';
      for (var tk = 0; tk < 36; tk += 1) {
        var ta = (tk / 36) * Math.PI * 2;
        var isMaj = tk % 9 === 0;
        var pIn = project(Math.cos(ta) * (isMaj ? 1.30 : 1.35), 0, Math.sin(ta) * (isMaj ? 1.30 : 1.35), yaw, pitch, sc, cx, cy);
        var pOut = project(Math.cos(ta) * 1.40, 0, Math.sin(ta) * 1.40, yaw, pitch, sc, cx, cy);
        ctx.globalAlpha = w * (isMaj ? 0.52 : 0.20);
        ctx.lineWidth = isMaj ? 1.1 : 0.7;
        ctx.beginPath();
        ctx.moveTo(pIn.sx, pIn.sy);
        ctx.lineTo(pOut.sx, pOut.sy);
        ctx.stroke();
      }
      [0, Math.PI * 0.5].forEach(function (axA) {
        var pA = project(Math.cos(axA) * 1.42, 0, Math.sin(axA) * 1.42, yaw, pitch, sc, cx, cy);
        var pB = project(-Math.cos(axA) * 1.42, 0, -Math.sin(axA) * 1.42, yaw, pitch, sc, cx, cy);
        ctx.globalAlpha = w * 0.14;
        ctx.strokeStyle = '#94A3B8';
        ctx.lineWidth = 0.75;
        ctx.beginPath();
        ctx.moveTo(pA.sx, pA.sy);
        ctx.lineTo(pB.sx, pB.sy);
        ctx.stroke();
      });

      // 2. Smooth 14-Slice Curved Volumetric Radar Sweep Fan (zero flat Dorito triangle!)
      var sweepAng = simT * 0.92;
      var sweepSpan = 0.68;
      var slices = 14;
      for (var sl = 0; sl < slices; sl += 1) {
        var f0 = sl / slices;
        var f1 = (sl + 1) / slices;
        var ang0 = sweepAng - f0 * sweepSpan;
        var ang1 = sweepAng - f1 * sweepSpan;
        var qA = project(Math.cos(ang0) * 1.40, 0, Math.sin(ang0) * 1.40, yaw, pitch, sc, cx, cy);
        var qB = project(Math.cos(ang1) * 1.40, 0, Math.sin(ang1) * 1.40, yaw, pitch, sc, cx, cy);
        var sliceAlpha = Math.pow(1 - f0, 1.85) * 0.24;
        ctx.globalAlpha = w * sliceAlpha;
        ctx.fillStyle = '#FFB547';
        ctx.beginPath();
        ctx.moveTo(pOrig.sx, pOrig.sy);
        ctx.lineTo(qA.sx, qA.sy);
        ctx.lineTo(qB.sx, qB.sy);
        ctx.closePath();
        ctx.fill();
      }
      var pLead = project(Math.cos(sweepAng) * 1.40, 0, Math.sin(sweepAng) * 1.40, yaw, pitch, sc, cx, cy);
      ctx.globalAlpha = w * 0.85;
      ctx.strokeStyle = '#FDE68A';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(pOrig.sx, pOrig.sy);
      ctx.lineTo(pLead.sx, pLead.sy);
      ctx.stroke();
      ctx.restore();

      // 3. Compute Active Adversarial Attack Impact Energy per Geodesic Vertex
      var spinMesh = simT * 0.16;
      var cosS = Math.cos(spinMesh), sinS = Math.sin(spinMesh);
      var shieldVerts = vectorScopeMesh.verts.map(function (v) {
        var rx = v.x * cosS - v.z * sinS;
        var rz = v.x * sinS + v.z * cosS;
        var p3 = { x: rx * rShield, y: v.y * rShield, z: rz * rShield };
        return { p3: p3, pr: project(p3.x, p3.y, p3.z, yaw, pitch, sc, cx, cy), alert: 0 };
      });

      var activeImpacts = [];
      var maxSpike = 0;
      var strongestImpact = null;
      vectorScopeAttacks.forEach(function (av, aIdx) {
        var u = (simT * av.speed + av.phase) % 1;
        var ce = Math.cos(av.el), se = Math.sin(av.el);
        var dx = ce * Math.cos(av.az), dy = se, dz = ce * Math.sin(av.az);
        var impact3 = { x: dx * rShield, y: dy * rShield, z: dz * rShield };
        var isImpacting = u >= 0.56;
        var kImp = isImpacting ? (u - 0.56) / 0.44 : 0;
        var impEnergy = isImpacting ? Math.pow(1 - kImp, 1.25) : 0;
        var item = { av: av, idx: aIdx, u: u, dx: dx, dy: dy, dz: dz, impact3: impact3, isImpacting: isImpacting, kImp: kImp, impEnergy: impEnergy };
        if (impEnergy > maxSpike) {
          maxSpike = impEnergy;
          strongestImpact = item;
        }
        if (impEnergy > 0.05) {
          shieldVerts.forEach(function (sv) {
            var dist = Math.hypot(sv.p3.x - impact3.x, sv.p3.y - impact3.y, sv.p3.z - impact3.z);
            if (dist < 0.60) {
              sv.alert = Math.max(sv.alert, impEnergy * (1 - dist / 0.60));
            }
          });
        }
        activeImpacts.push(item);
      });

      // Helper to draw back or front half of Geodesic AI Defense Perimeter (nodes + edges + impact facets)
      var drawPerimeterHalf = function (frontHalf) {
        ctx.save();
        // Highlighted impact triangular facets
        vectorScopeMesh.faces.forEach(function (fc) {
          var v0 = shieldVerts[fc[0]], v1 = shieldVerts[fc[1]], v2 = shieldVerts[fc[2]];
          var avgZ = (v0.pr.z + v1.pr.z + v2.pr.z) / 3;
          if ((frontHalf && avgZ < 0) || (!frontHalf && avgZ >= 0)) return;
          var fAlert = Math.max(v0.alert, v1.alert, v2.alert);
          if (fAlert > 0.10) {
            ctx.globalAlpha = w * fAlert * (frontHalf ? 0.48 : 0.16);
            ctx.fillStyle = fAlert > 0.42 ? '#F43F5E' : '#FFB547';
            ctx.beginPath();
            ctx.moveTo(v0.pr.sx, v0.pr.sy);
            ctx.lineTo(v1.pr.sx, v1.pr.sy);
            ctx.lineTo(v2.pr.sx, v2.pr.sy);
            ctx.closePath();
            ctx.fill();
          }
        });

        // Geodesic lattice edges
        vectorScopeMesh.edges.forEach(function (ed) {
          var vA = shieldVerts[ed[0]], vB = shieldVerts[ed[1]];
          var avgZ = (vA.pr.z + vB.pr.z) * 0.5;
          if ((frontHalf && avgZ < 0) || (!frontHalf && avgZ >= 0)) return;
          var eAlert = Math.max(vA.alert, vB.alert);
          ctx.globalAlpha = w * (frontHalf ? (0.44 + eAlert * 0.54) : (0.13 + eAlert * 0.24));
          ctx.strokeStyle = eAlert > 0.26 ? '#FB7185' : eAlert > 0.10 ? '#FFB547' : '#34D399';
          ctx.lineWidth = frontHalf ? (1.1 + eAlert * 1.3) : 0.7;
          ctx.beginPath();
          ctx.moveTo(vA.pr.sx, vA.pr.sy);
          ctx.lineTo(vB.pr.sx, vB.pr.sy);
          ctx.stroke();
        });

        // Protected AI Surface Nodes (12 geodesic nodes)
        shieldVerts.forEach(function (sv) {
          if ((frontHalf && sv.pr.z < 0) || (!frontHalf && sv.pr.z >= 0)) return;
          var rN = (compact ? 2.0 : 2.5) * sv.pr.persp * (1 + sv.alert * 0.55);
          ctx.globalAlpha = w * (frontHalf ? 0.92 : 0.32);
          ctx.fillStyle = sv.alert > 0.26 ? '#FB7185' : sv.alert > 0.10 ? '#FFB547' : '#6EE7B7';
          ctx.beginPath();
          ctx.arc(sv.pr.sx, sv.pr.sy, rN, 0, Math.PI * 2);
          ctx.fill();
        });
        ctx.restore();
      };

      drawPerimeterHalf(false);

      // 4. Inner Protected Neural Model Core (Radiant Layered Sphere + 2 Counter-Tilted Gimbal Rings — ZERO CUBE!)
      ctx.save();
      var coreR = (compact ? 14 : 19) * pOrig.persp;
      var coreHalo = ctx.createRadialGradient(pOrig.sx, pOrig.sy, coreR * 0.2, pOrig.sx, pOrig.sy, coreR * 2.4);
      coreHalo.addColorStop(0, 'rgba(204, 251, 241, 0.92)');
      coreHalo.addColorStop(0.32, 'rgba(45, 212, 191, 0.42)');
      coreHalo.addColorStop(0.72, 'rgba(79, 209, 255, 0.12)');
      coreHalo.addColorStop(1, 'rgba(5, 6, 8, 0)');
      ctx.globalAlpha = w;
      ctx.fillStyle = coreHalo;
      ctx.beginPath();
      ctx.arc(pOrig.sx, pOrig.sy, coreR * 2.4, 0, Math.PI * 2);
      ctx.fill();

      // Solid luminous neural core nucleus
      var nucG = ctx.createRadialGradient(pOrig.sx - coreR * 0.22, pOrig.sy - coreR * 0.22, coreR * 0.08, pOrig.sx, pOrig.sy, coreR * 0.72);
      nucG.addColorStop(0, '#FFFFFF');
      nucG.addColorStop(0.45, '#5EEAD4');
      nucG.addColorStop(1, '#0F766E');
      ctx.fillStyle = nucG;
      ctx.beginPath();
      ctx.arc(pOrig.sx, pOrig.sy, coreR * 0.72, 0, Math.PI * 2);
      ctx.fill();

      // 2 Counter-tilted precision gimbal defense rings around the neural core
      [
        { r: 0.34, tiltX: 0.58, tiltZ: 0.32, spd: 0.72, col: '#4FD1FF' },
        { r: 0.44, tiltX: -0.52, tiltZ: 0.65, spd: -0.54, col: '#34D399' }
      ].forEach(function (gm) {
        var cT = Math.cos(gm.tiltX), sT = Math.sin(gm.tiltX);
        var phase = simT * gm.spd;
        ctx.globalAlpha = w * 0.72;
        ctx.strokeStyle = gm.col;
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        for (var s = 0; s <= 40; s += 1) {
          var a = phase + (s / 40) * Math.PI * 1.55;
          var lx = Math.cos(a) * gm.r;
          var lz = Math.sin(a) * gm.r;
          var ly = -lz * sT;
          var pt = project(lx, ly, lz * cT, yaw, pitch, sc, cx, cy);
          if (s === 0) ctx.moveTo(pt.sx, pt.sy);
          else ctx.lineTo(pt.sx, pt.sy);
        }
        ctx.stroke();
      });
      ctx.restore();

      drawPerimeterHalf(true);

      // 5. Verified Clean Telemetry Streams (smooth emerald arcs entering the protected neural core)
      vectorScopeClean.forEach(function (cs) {
        var ce = Math.cos(cs.el), se = Math.sin(cs.el);
        var dx = ce * Math.cos(cs.az), dy = se, dz = ce * Math.sin(cs.az);
        var tx = -Math.sin(cs.az), tz = Math.cos(cs.az);
        var p0 = { x: dx * 1.42, y: dy * 1.42, z: dz * 1.42 };
        var pC = { x: dx * 0.72 + tx * cs.curve, y: dy * 0.72 + 0.08, z: dz * 0.72 + tz * cs.curve };
        var evalClean = function (t) {
          var mt = 1 - t;
          return {
            x: mt * mt * p0.x + 2 * mt * t * pC.x,
            y: mt * mt * p0.y + 2 * mt * t * pC.y,
            z: mt * mt * p0.z + 2 * mt * t * pC.z
          };
        };
        ctx.save();
        ctx.globalAlpha = w * 0.34;
        ctx.strokeStyle = '#34D399';
        ctx.lineWidth = 1.0;
        ctx.beginPath();
        for (var s = 0; s <= 20; s += 1) {
          var q = evalClean(s / 20);
          var pr = project(q.x, q.y, q.z, yaw, pitch, sc, cx, cy);
          if (s === 0) ctx.moveTo(pr.sx, pr.sy);
          else ctx.lineTo(pr.sx, pr.sy);
        }
        ctx.stroke();

        var us = (simT * cs.speed + cs.phase) % 1;
        var qHead = evalClean(us * 0.88);
        var prH = project(qHead.x, qHead.y, qHead.z, yaw, pitch, sc, cx, cy);
        ctx.globalAlpha = w * 0.92;
        ctx.fillStyle = '#34D399';
        ctx.beginPath();
        ctx.arc(prH.sx, prH.sy, 2.3 * prH.persp, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });

      // 6. Curved Adversarial Attack Vectors -> Real-Time Lock-On & Tangent Quarantine Deflection!
      activeImpacts.forEach(function (ai) {
        var av = ai.av;
        var tx = -Math.sin(av.az), tz = Math.cos(av.az);
        var pOuter = { x: ai.dx * 1.46, y: ai.dy * 1.46, z: ai.dz * 1.46 };
        var pCtrl = { x: ai.dx * 1.06 + tx * av.curve, y: ai.dy * 1.06 + 0.12, z: ai.dz * 1.06 + tz * av.curve };
        var pImp = ai.impact3;
        var evalIn = function (t) {
          var mt = 1 - t;
          return {
            x: mt * mt * pOuter.x + 2 * mt * t * pCtrl.x + t * t * pImp.x,
            y: mt * mt * pOuter.y + 2 * mt * t * pCtrl.y + t * t * pImp.y,
            z: mt * mt * pOuter.z + 2 * mt * t * pCtrl.z + t * t * pImp.z
          };
        };

        ctx.save();
        // Dashed inbound threat trajectory curve
        ctx.globalAlpha = w * 0.34;
        ctx.strokeStyle = '#F43F5E';
        ctx.setLineDash([3, 3]);
        ctx.lineWidth = 1.0;
        ctx.beginPath();
        for (var s = 0; s <= 18; s += 1) {
          var q = evalIn(s / 18);
          var pr = project(q.x, q.y, q.z, yaw, pitch, sc, cx, cy);
          if (s === 0) ctx.moveTo(pr.sx, pr.sy);
          else ctx.lineTo(pr.sx, pr.sy);
        }
        ctx.stroke();
        ctx.setLineDash([]);

        if (!ai.isImpacting) {
          // Inbound crimson comet head + glowing multi-segment tail
          var kIn = ai.u / 0.56;
          ctx.globalAlpha = w * 0.96;
          ctx.strokeStyle = '#FB7185';
          ctx.lineWidth = compact ? 2.2 : 2.5;
          ctx.beginPath();
          for (var ts = 0; ts <= 10; ts += 1) {
            var kt = Math.max(0, kIn - (10 - ts) * 0.030);
            var qt = evalIn(kt);
            var prt = project(qt.x, qt.y, qt.z, yaw, pitch, sc, cx, cy);
            if (ts === 0) ctx.moveTo(prt.sx, prt.sy);
            else ctx.lineTo(prt.sx, prt.sy);
          }
          ctx.stroke();

          var qHead = evalIn(kIn);
          var prH = project(qHead.x, qHead.y, qHead.z, yaw, pitch, sc, cx, cy);
          var hRad = (compact ? 3.2 : 3.6) * prH.persp;
          var hGlow = ctx.createRadialGradient(prH.sx, prH.sy, hRad * 0.2, prH.sx, prH.sy, hRad * 2.8);
          hGlow.addColorStop(0, 'rgba(255, 228, 230, 0.98)');
          hGlow.addColorStop(0.4, 'rgba(244, 63, 94, 0.65)');
          hGlow.addColorStop(1, 'rgba(244, 63, 94, 0)');
          ctx.fillStyle = hGlow;
          ctx.beginPath();
          ctx.arc(prH.sx, prH.sy, hRad * 2.8, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#FFF1F2';
          ctx.beginPath();
          ctx.arc(prH.sx, prH.sy, hRad * 0.72, 0, Math.PI * 2);
          ctx.fill();
        } else {
          // Intercepted! Tactical lock-on diamond + expanding ripple + curved tangent quarantine deflection arc
          var prImp = project(pImp.x, pImp.y, pImp.z, yaw, pitch, sc, cx, cy);
          var fade = 1 - ai.kImp;

          // Expanding containment ring
          ctx.globalAlpha = w * fade * 0.94;
          ctx.strokeStyle = '#FFB547';
          ctx.lineWidth = 1.7;
          ctx.beginPath();
          ctx.arc(prImp.sx, prImp.sy, (4.5 + ai.kImp * 16) * prImp.persp, 0, Math.PI * 2);
          ctx.stroke();

          // Tactical diamond lock-on reticle
          var br = (6.5 + ai.kImp * 2.5) * prImp.persp;
          ctx.strokeStyle = '#F43F5E';
          ctx.lineWidth = 1.45;
          ctx.beginPath();
          ctx.moveTo(prImp.sx, prImp.sy - br);
          ctx.lineTo(prImp.sx + br, prImp.sy);
          ctx.lineTo(prImp.sx, prImp.sy + br);
          ctx.lineTo(prImp.sx - br, prImp.sy);
          ctx.closePath();
          ctx.stroke();

          // Curved tangent quarantine deflection arc bending visibly OUTWARD past the outer polar ring
          var qCtrl = {
            x: pImp.x + tx * 0.34 + ai.dx * 0.16,
            y: pImp.y + 0.22,
            z: pImp.z + tz * 0.34 + ai.dz * 0.16
          };
          var qEnd = {
            x: pImp.x + tx * 0.62 + ai.dx * 0.56,
            y: pImp.y + 0.32,
            z: pImp.z + tz * 0.62 + ai.dz * 0.56
          };
          var evalDef = function (t) {
            var mt = 1 - t;
            return {
              x: mt * mt * pImp.x + 2 * mt * t * qCtrl.x + t * t * qEnd.x,
              y: mt * mt * pImp.y + 2 * mt * t * qCtrl.y + t * t * qEnd.y,
              z: mt * mt * pImp.z + 2 * mt * t * qCtrl.z + t * t * qEnd.z
            };
          };
          ctx.globalAlpha = w * fade * 0.92;
          ctx.strokeStyle = '#FFB547';
          ctx.lineWidth = compact ? 1.9 : 2.2;
          ctx.beginPath();
          for (var ds = 0; ds <= 12; ds += 1) {
            var dt = (ds / 12) * ai.kImp;
            var qd = evalDef(dt);
            var prd = project(qd.x, qd.y, qd.z, yaw, pitch, sc, cx, cy);
            if (ds === 0) ctx.moveTo(prd.sx, prd.sy);
            else ctx.lineTo(prd.sx, prd.sy);
          }
          ctx.stroke();
          var qTip = evalDef(ai.kImp);
          var prTip = project(qTip.x, qTip.y, qTip.z, yaw, pitch, sc, cx, cy);
          ctx.fillStyle = '#FEF3C7';
          ctx.beginPath();
          ctx.arc(prTip.sx, prTip.sy, 2.7 * prTip.persp, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      });

      // 7. Tactical VectorScope Live Dual-Channel Oscilloscope Monitor (Desktop bottom-left)
      if (!compact && w > 0.35) {
        var scopeW = 196, scopeH = 42;
        var sx0 = 16, sy0 = ch - 74;
        ctx.save();
        ctx.globalAlpha = smoothstep(0.35, 0.8, w) * 0.92;
        ctx.fillStyle = 'rgba(7, 10, 15, 0.86)';
        ctx.strokeStyle = maxSpike > 0.32 ? 'rgba(244, 63, 94, 0.50)' : 'rgba(245, 245, 243, 0.18)';
        ctx.lineWidth = 0.95;
        ctx.fillRect(sx0, sy0, scopeW, scopeH);
        ctx.strokeRect(sx0, sy0, scopeW, scopeH);

        // Micro-header inside VectorScope monitor
        ctx.font = '500 7.5px "Geist Mono", monospace';
        ctx.textAlign = 'left';
        ctx.fillStyle = '#FFB547';
        ctx.fillText('VECTORSCOPE', sx0 + 7, sy0 + 11);
        ctx.textAlign = 'right';
        var activeTag = strongestImpact && maxSpike > 0.18 ? (strongestImpact.av.tag + ' \u00B7 BLOCKED') : 'SURFACE NOMINAL';
        ctx.fillStyle = strongestImpact && maxSpike > 0.18 ? '#FDA4AF' : '#34D399';
        ctx.fillText(activeTag, sx0 + scopeW - 7, sy0 + 11);

        // Subtle baseline rule
        ctx.strokeStyle = 'rgba(245, 245, 243, 0.08)';
        ctx.lineWidth = 0.7;
        ctx.beginPath();
        ctx.moveTo(sx0 + 6, sy0 + 28);
        ctx.lineTo(sx0 + scopeW - 6, sy0 + 28);
        ctx.stroke();

        // Channel A: Calm emerald clean-traffic wave
        ctx.strokeStyle = 'rgba(52, 211, 153, 0.58)';
        ctx.lineWidth = 1.05;
        ctx.beginPath();
        for (var c = 0; c <= 32; c += 1) {
          var cxp = c / 32;
          var wy = Math.sin(cxp * 16 + simT * 4.2) * 1.6;
          var px = sx0 + 6 + cxp * (scopeW - 12);
          var py = sy0 + 29 - wy;
          if (c === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();

        // Channel B: Real-time crimson/amber adversarial anomaly spike trace
        ctx.strokeStyle = maxSpike > 0.34 ? '#FB7185' : '#FFB547';
        ctx.lineWidth = 1.45;
        ctx.beginPath();
        for (var i = 0; i <= 36; i += 1) {
          var fx = i / 36;
          var wave = Math.sin(fx * 20 + simT * 7.8) * 1.8
            + Math.sin(fx * 42 - simT * 12) * (1.4 + maxSpike * 7.8) * Math.exp(-Math.pow((fx - 0.58) / 0.20, 2));
          var px2 = sx0 + 6 + fx * (scopeW - 12);
          var py2 = sy0 + 28 - wave;
          if (i === 0) ctx.moveTo(px2, py2);
          else ctx.lineTo(px2, py2);
        }
        ctx.stroke();
        ctx.restore();
      }

      // 8. Guaranteed Zero-Overlap Fixed-Quadrant Tactical HUD Callouts
      if (w > 0.25) {
        var hudA = smoothstep(0.25, 0.75, w);
        var impAnchor = compact
          ? project(-1.12, 0.26, 0.14, yaw, pitch, sc, cx, cy)
          : project(-0.68, 0.36, 0.18, yaw, pitch, sc, cx, cy);
        var perimAnchor = compact
          ? project(1.06, -0.14, 0.22, yaw, pitch, sc, cx, cy)
          : project(0.58, 0.44, -0.10, yaw, pitch, sc, cx, cy);
        var scopeAnchor = project(1.18, 0, 0.62, yaw, pitch, sc, cx, cy);

        drawHudCallout(
          impAnchor.sx,
          impAnchor.sy,
          compact ? -8 : -24,
          compact ? -22 : -24,
          compact ? 'VECTOR INTERCEPTED' : 'ADVERSARIAL VECTOR INTERCEPTED',
          '#F43F5E',
          hudA
        );
        drawHudCallout(
          perimAnchor.sx,
          perimAnchor.sy,
          compact ? 8 : 24,
          compact ? 22 : -22,
          compact ? 'NEURAL PERIMETER' : 'NEURAL DEFENSE PERIMETER',
          '#34D399',
          hudA
        );
        if (!compact) {
          drawHudCallout(
            scopeAnchor.sx,
            scopeAnchor.sy,
            22,
            24,
            'AI ATTACK-SURFACE SCOPE',
            '#FFB547',
            hudA
          );
        }
      }
    };

    /* =====================================================================
       MEDIA 01 — VIDEO BROADCASTS: 3D TekBeacon Cinema Explainer & Timeline
       ===================================================================== */
    var renderMediaBroadcasts = function (w, baseScale, cx, cy) {
      var compact = cw < 480 || ch < 210;
      var sc = baseScale * (compact ? 1.05 : 1.0) * lerp(0.90, 1.0, w);
      var yaw = 0.26 + Math.sin(simT * 0.20) * 0.09 + mouseX * 0.16;
      var pitch = 0.22 - mouseY * 0.09;

      // Left Source: Verified Mission Finding Crystal feeding the Broadcast Studio
      var srcX = -1.16, srcY = 0.06 + Math.sin(simT * 1.4) * 0.025, srcZ = 0.08;
      drawIsoCube3D(srcX, srcY, srcZ, 0.115, yaw, pitch, sc, cx, cy, {
        top: '#CCFBF1', left: '#2DD4BF', front: '#14B8A6', right: '#0F766E', stroke: '#064E3B'
      }, w);

      // Large Sculptural 3D Glass Widescreen Broadcast Monitor
      var vmX = 0.18, vmY = 0.14 + Math.sin(simT * 1.1) * 0.015, vmZ = 0.04;
      var vmHW = 0.84, vmHH = 0.45;
      var vTL = project(vmX - vmHW, vmY + vmHH, vmZ, yaw, pitch, sc, cx, cy);
      var vTR = project(vmX + vmHW, vmY + vmHH, vmZ, yaw, pitch, sc, cx, cy);
      var vBR = project(vmX + vmHW, vmY - vmHH, vmZ, yaw, pitch, sc, cx, cy);
      var vBL = project(vmX - vmHW, vmY - vmHH, vmZ, yaw, pitch, sc, cx, cy);

      // Curved luminous feed arc from Verified Crystal -> Broadcast Monitor
      ctx.save();
      ctx.globalAlpha = w * 0.85;
      ctx.strokeStyle = '#D46BFF';
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      for (var fa = 0; fa <= 24; fa += 1) {
        var uf = fa / 24;
        var pArc = project(lerp(srcX + 0.14, vmX - vmHW, uf), lerp(srcY, vmY, uf) + Math.sin(uf * Math.PI) * 0.18, lerp(srcZ, vmZ, uf), yaw, pitch, sc, cx, cy);
        if (fa === 0) ctx.moveTo(pArc.sx, pArc.sy);
        else ctx.lineTo(pArc.sx, pArc.sy);
      }
      ctx.stroke();
      ctx.restore();

      // Concentric Open-Broadcast Signal Waves radiating from right edge of monitor
      for (var bwIdx = 0; bwIdx < 3; bwIdx += 1) {
        var uW = ((simT * 0.45 + bwIdx * 0.33) % 1);
        var wPr = project(vmX + vmHW + 0.05 + uW * 0.36, vmY + 0.05, vmZ, yaw, pitch, sc, cx, cy);
        ctx.save();
        ctx.globalAlpha = w * (1 - uW) * 0.65;
        ctx.strokeStyle = '#D46BFF';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.arc(wPr.sx, wPr.sy, (10 + uW * 26) * wPr.persp, -0.68, 0.68);
        ctx.stroke();
        ctx.restore();
      }

      // Outer glass bezel + inner screen frame
      drawQuad(vTL, vTR, vBR, vBL, 'rgba(12, 15, 25, 0.94)', '#D46BFF', 1.6, w);

      // Glowing Violet Play Emblem on Left of Screen
      var playC = project(vmX - 0.46, vmY + 0.06, vmZ + 0.02, yaw, pitch, sc, cx, cy);
      var playR = sc * 0.125 * playC.persp;
      ctx.save();
      ctx.globalAlpha = w;
      ctx.fillStyle = 'rgba(147, 51, 234, 0.88)';
      ctx.strokeStyle = '#F3E8FF';
      ctx.lineWidth = 1.35;
      ctx.beginPath();
      ctx.arc(playC.sx, playC.sy, playR, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      var triR = playR * 0.45;
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.moveTo(playC.sx - triR * 0.58, playC.sy - triR * 0.86);
      ctx.lineTo(playC.sx + triR * 0.98, playC.sy);
      ctx.lineTo(playC.sx - triR * 0.58, playC.sy + triR * 0.86);
      ctx.closePath();
      ctx.fill();

      // Live Animated 3D Physics Harmonic Wave & Bar Telemetry Inside Screen (Right 2/3)
      ['#D46BFF', '#4FD1FF'].forEach(function (wCol, cIdx) {
        ctx.strokeStyle = wCol;
        ctx.lineWidth = cIdx === 0 ? 1.75 : 1.25;
        ctx.globalAlpha = w * (cIdx === 0 ? 0.94 : 0.72);
        ctx.beginPath();
        for (var ws = 0; ws <= 28; ws += 1) {
          var uw = ws / 28;
          var wx = lerp(vmX - 0.18, vmX + vmHW - 0.10, uw);
          var wy = vmY + 0.08 + Math.sin(uw * Math.PI * 3.2 - simT * 2.6 + cIdx * 1.3) * (0.14 - cIdx * 0.04) * Math.sin(uw * Math.PI);
          var wPt = project(wx, wy, vmZ + 0.02, yaw, pitch, sc, cx, cy);
          if (ws === 0) ctx.moveTo(wPt.sx, wPt.sy);
          else ctx.lineTo(wPt.sx, wPt.sy);
        }
        ctx.stroke();
      });

      // Video Scrub Bar & Advancing Playhead
      var scrubY = vmY - vmHH + 0.09;
      var sx0 = vmX - vmHW + 0.09, sx1 = vmX + vmHW - 0.09;
      var uScrub = 0.20 + ((simT * 0.09) % 0.68);
      var pS0 = project(sx0, scrubY, vmZ + 0.02, yaw, pitch, sc, cx, cy);
      var pS1 = project(sx1, scrubY, vmZ + 0.02, yaw, pitch, sc, cx, cy);
      var pSH = project(lerp(sx0, sx1, uScrub), scrubY, vmZ + 0.025, yaw, pitch, sc, cx, cy);

      ctx.globalAlpha = w * 0.24;
      ctx.strokeStyle = '#F8FAFC';
      ctx.lineWidth = 2.8;
      ctx.beginPath(); ctx.moveTo(pS0.sx, pS0.sy); ctx.lineTo(pS1.sx, pS1.sy); ctx.stroke();

      ctx.globalAlpha = w * 0.95;
      ctx.strokeStyle = '#D46BFF';
      ctx.beginPath(); ctx.moveTo(pS0.sx, pS0.sy); ctx.lineTo(pSH.sx, pSH.sy); ctx.stroke();

      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath(); ctx.arc(pSH.sx, pSH.sy, 3.2 * pSH.persp, 0, Math.PI * 2); ctx.fill();
      ctx.restore();

      // Floating 3D Nonlinear Multi-Track Broadcast Timeline Deck Below Monitor
      var dkY = -0.56;
      var dTL = project(vmX - vmHW, dkY + 0.14, vmZ + 0.12, yaw, pitch, sc, cx, cy);
      var dTR = project(vmX + vmHW, dkY + 0.14, vmZ + 0.12, yaw, pitch, sc, cx, cy);
      var dBR = project(vmX + vmHW, dkY - 0.14, vmZ + 0.12, yaw, pitch, sc, cx, cy);
      var dBL = project(vmX - vmHW, dkY - 0.14, vmZ + 0.12, yaw, pitch, sc, cx, cy);
      drawQuad(dTL, dTR, dBR, dBL, 'rgba(18, 22, 33, 0.90)', 'rgba(245, 245, 243, 0.30)', 1.0, w);

      [
        { ty: 0.06, segs: [[0.04, 0.42], [0.46, 0.94]], col: '#D46BFF' },
        { ty: 0.0,  segs: [[0.08, 0.58], [0.62, 0.90]], col: '#4FD1FF' },
        { ty: -0.06, segs: [[0.04, 0.32], [0.36, 0.84]], col: '#34D399' }
      ].forEach(function (tr) {
        ctx.save();
        ctx.globalAlpha = w * 0.82;
        ctx.strokeStyle = tr.col;
        ctx.lineWidth = compact ? 2.2 : 3.0;
        tr.segs.forEach(function (sg) {
          var a = project(lerp(sx0, sx1, sg[0]), dkY + tr.ty, vmZ + 0.13, yaw, pitch, sc, cx, cy);
          var b = project(lerp(sx0, sx1, sg[1]), dkY + tr.ty, vmZ + 0.13, yaw, pitch, sc, cx, cy);
          ctx.beginPath(); ctx.moveTo(a.sx, a.sy); ctx.lineTo(b.sx, b.sy); ctx.stroke();
        });
        ctx.restore();
      });

      if (w > 0.25) {
        var hudA = smoothstep(0.25, 0.75, w);
        var pSrcTop = project(srcX, srcY + 0.17, srcZ, yaw, pitch, sc, cx, cy);
        drawHudCallout(pSrcTop.sx, pSrcTop.sy, compact ? -8 : -16, -24, 'VERIFIED FINDING', '#34D399', hudA);
        drawHudCallout(vTR.sx, vTR.sy, compact ? 10 : 14, compact ? -22 : -20, compact ? 'VIDEO BROADCAST' : 'TEKBEACON \u00B7 VIDEO EXPLAINER', '#D46BFF', hudA);
        drawHudCallout(dBR.sx, dBR.sy, compact ? 8 : 12, compact ? 17 : 16, compact ? 'OPEN STREAM' : 'PLAIN-ENGLISH OPEN STREAM', '#4FD1FF', hudA);
      }
    };

    /* =====================================================================
       MEDIA 02 — OPEN REPORTS: 3D Zero-Paywall Dossier, Patent Trail & IP Seal
       ===================================================================== */
    var renderMediaReports = function (w, baseScale, cx, cy) {
      var compact = cw < 480 || ch < 210;
      var sc = baseScale * (compact ? 1.05 : 1.0) * lerp(0.90, 1.0, w);
      var yaw = 0.28 + Math.sin(simT * 0.18) * 0.09 + mouseX * 0.16;
      var pitch = 0.26 - mouseY * 0.09;

      // Left Column: 3 Stacked 3D Public Patent & Physics Source Folios Feeding Citations
      var folios = [
        { y: 0.42, col: '#4FD1FF' },
        { y: 0.04, col: '#FFB547' },
        { y: -0.34, col: '#D46BFF' }
      ];
      var topFolioPr = null;
      folios.forEach(function (fl, idx) {
        var fx = -1.16, fy = fl.y + Math.sin(simT * 1.3 + idx) * 0.02, fz = 0.08;
        var hw = 0.14, hh = 0.13;
        var fTL = project(fx - hw, fy + hh, fz + 0.04, yaw, pitch, sc, cx, cy);
        var fTR = project(fx + hw, fy + hh, fz - 0.04, yaw, pitch, sc, cx, cy);
        var fBR = project(fx + hw, fy - hh, fz - 0.04, yaw, pitch, sc, cx, cy);
        var fBL = project(fx - hw, fy - hh, fz + 0.04, yaw, pitch, sc, cx, cy);
        if (idx === 0) topFolioPr = fTL;
        drawQuad(fTL, fTR, fBR, fBL, '#161B28', 'rgba(245, 245, 243, 0.48)', 1.0, w);
        var hBL = project(fx - hw, fy + hh - 0.038, fz + 0.04, yaw, pitch, sc, cx, cy);
        var hBR = project(fx + hw, fy + hh - 0.038, fz - 0.04, yaw, pitch, sc, cx, cy);
        drawQuad(fTL, fTR, hBR, hBL, fl.col, null, 0, w);

        // Citation leader curve into the Open Report spine
        ctx.save();
        ctx.globalAlpha = w * 0.62;
        ctx.strokeStyle = fl.col;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        for (var s = 0; s <= 18; s += 1) {
          var u = s / 18;
          var pt = project(lerp(fx + hw, -0.44, u), lerp(fy, 0.08 + (1 - idx) * 0.18, u), lerp(fz, 0.14, u), yaw, pitch, sc, cx, cy);
          if (s === 0) ctx.moveTo(pt.sx, pt.sy);
          else ctx.lineTo(pt.sx, pt.sy);
        }
        ctx.stroke();
        ctx.restore();
      });

      // Center-Right: Large Sculptural 3D Open Double-Page Technical Report Spread
      var spX = 0.24, spY = 0.10 + Math.sin(simT * 1.1) * 0.015, spZ = -0.02;
      var pgW = 0.72, pgH = 0.48, foldZ = 0.16;
      var pL_TL = project(spX - pgW, spY + pgH, spZ + foldZ, yaw, pitch, sc, cx, cy);
      var pM_T  = project(spX,       spY + pgH, spZ,         yaw, pitch, sc, cx, cy);
      var pR_TR = project(spX + pgW, spY + pgH, spZ + foldZ, yaw, pitch, sc, cx, cy);
      var pR_BR = project(spX + pgW, spY - pgH, spZ + foldZ, yaw, pitch, sc, cx, cy);
      var pM_B  = project(spX,       spY - pgH, spZ,         yaw, pitch, sc, cx, cy);
      var pL_BL = project(spX - pgW, spY - pgH, spZ + foldZ, yaw, pitch, sc, cx, cy);

      drawQuad(pL_TL, pM_T, pM_B, pL_BL, '#161C2A', 'rgba(212, 107, 255, 0.58)', 1.25, w);
      drawQuad(pM_T, pR_TR, pR_BR, pM_B, '#121724', 'rgba(212, 107, 255, 0.58)', 1.25, w);

      // Left Page: Architectural Plain-Language Summary Rules & Failure-Mode Callout Block
      ctx.save();
      ctx.globalAlpha = w * 0.80;
      [0.32, 0.20, 0.10, 0.0, -0.16, -0.26].forEach(function (ry, rIdx) {
        var wFrac = rIdx === 0 ? 0.52 : rIdx === 3 ? 0.64 : 0.78;
        var a = project(lerp(spX - pgW, spX, 0.12), spY + ry, lerp(spZ + foldZ, spZ, 0.12), yaw, pitch, sc, cx, cy);
        var b = project(lerp(spX - pgW, spX, 0.12 + wFrac * 0.76), spY + ry, lerp(spZ + foldZ, spZ, 0.12 + wFrac * 0.76), yaw, pitch, sc, cx, cy);
        ctx.strokeStyle = rIdx === 0 ? '#D46BFF' : rIdx >= 4 ? '#FFB547' : '#CBD5E1';
        ctx.lineWidth = rIdx === 0 ? 2.4 : 1.3;
        ctx.beginPath(); ctx.moveTo(a.sx, a.sy); ctx.lineTo(b.sx, b.sy); ctx.stroke();
      });

      // Right Page: Live Animated Hard-Physics Envelope Gauges (0 ppm PFAS, >=38 kV/mm, Failure Limits)
      [
        { y: 0.24, fill: 0.96, col: '#34D399' },
        { y: 0.06, fill: 0.90, col: '#4FD1FF' },
        { y: -0.12, fill: 0.84, col: '#D46BFF' },
        { y: -0.28, fill: 0.78, col: '#FFB547' }
      ].forEach(function (bar, bIdx) {
        var live = bar.fill * (0.94 + 0.06 * Math.sin(simT * 2.1 + bIdx));
        var pA = project(lerp(spX, spX + pgW, 0.12), spY + bar.y, lerp(spZ, spZ + foldZ, 0.12), yaw, pitch, sc, cx, cy);
        var pFull = project(lerp(spX, spX + pgW, 0.88), spY + bar.y, lerp(spZ, spZ + foldZ, 0.88), yaw, pitch, sc, cx, cy);
        var pVal = project(lerp(spX, spX + pgW, 0.12 + live * 0.76), spY + bar.y, lerp(spZ, spZ + foldZ, 0.12 + live * 0.76), yaw, pitch, sc, cx, cy);

        ctx.globalAlpha = w * 0.20;
        ctx.strokeStyle = '#F8FAFC';
        ctx.lineWidth = compact ? 3.0 : 4.0;
        ctx.beginPath(); ctx.moveTo(pA.sx, pA.sy); ctx.lineTo(pFull.sx, pFull.sy); ctx.stroke();

        ctx.globalAlpha = w * 0.92;
        ctx.strokeStyle = bar.col;
        ctx.beginPath(); ctx.moveTo(pA.sx, pA.sy); ctx.lineTo(pVal.sx, pVal.sy); ctx.stroke();
      });
      ctx.restore();

      // Lower-Right Sealed Core-IP Titanium Monolith (Core formulas remain blinded!)
      var vaultX = 0.62, vaultY = -0.60, vaultZ = 0.22;
      drawIsoCube3D(vaultX, vaultY, vaultZ, 0.095, yaw + simT * 0.2, pitch, sc, cx, cy, {
        top: '#64748B', left: '#334155', front: '#1E293B', right: '#0F172A', stroke: '#F8FAFC'
      }, w);
      var vaultPr = project(vaultX, vaultY - (compact ? 0.085 : 0.02), vaultZ, yaw, pitch, sc, cx, cy);

      if (w > 0.25) {
        var hudA = smoothstep(0.25, 0.75, w);
        if (topFolioPr) {
          drawHudCallout(topFolioPr.sx, topFolioPr.sy, compact ? -8 : -14, -20, compact ? 'PATENT TRAIL' : 'PUBLIC PATENT & SOURCE TRAIL', '#4FD1FF', hudA);
        }
        drawHudCallout(pR_TR.sx, pR_TR.sy, compact ? 10 : 14, compact ? -22 : -18, compact ? 'ZERO-PAYWALL REPORT' : 'ZERO-PAYWALL OPEN REPORT', '#34D399', hudA);
        drawHudCallout(vaultPr.sx, vaultPr.sy, compact ? 10 : 16, compact ? 16 : 16, compact ? 'CORE IP SEALED' : 'CORE RECIPES BLINDED & SEALED', '#D46BFF', hudA);
      }
    };

    var inView = true;
    var rafId = null;
    var lastNow = performance.now();

    var drawFrame = function (dt) {
      subpageState.labFrames += 1;
      subpageState.stepSmooth = lerp(subpageState.stepSmooth, subpageState.stepTarget, Math.min(1, dt * 6.8));
      mouseX = lerp(mouseX, mouseTX, Math.min(1, dt * 5.0));
      mouseY = lerp(mouseY, mouseTY, Math.min(1, dt * 5.0));
      if (!prefersReducedMotion()) simT += dt;

      ctx.clearRect(0, 0, cw, ch);
      var isCompact = cw < 480 || ch < 260;
      var cx = cw * 0.50;
      var cy = ch * 0.50;
      var scale = isCompact ? Math.min(cw * 0.265, ch * 0.348) : Math.min(cw * 0.30, ch * 0.35);

      // Subtle floor reflection halo
      var shY = Math.min(ch - scale * 0.20, cy + scale * 0.96);
      var shGrad = ctx.createRadialGradient(cx, shY, 8, cx, shY, scale * 0.98);
      shGrad.addColorStop(0, 'rgba(245, 245, 243, 0.042)');
      shGrad.addColorStop(0.55, 'rgba(245, 245, 243, 0.012)');
      shGrad.addColorStop(1, 'rgba(245, 245, 243, 0)');
      ctx.fillStyle = shGrad;
      ctx.beginPath();
      ctx.ellipse(cx, shY, scale * 0.98, scale * 0.17, 0, 0, Math.PI * 2);
      ctx.fill();

      var s = subpageState.stepSmooth;
      if (mode === 'spatial') {
        var t01 = smoothstep(0, 1, s);
        var t12 = smoothstep(1, 2, s);
        var w0 = 1 - t01;
        var w1 = t01 * (1 - t12);
        var w2 = t12;
        if (w0 > 0.015) renderSatalytics(w0, scale, cx, cy);
        if (w1 > 0.015) renderOrbitarium(w1, scale, cx, cy);
        if (w2 > 0.015) renderAtlasWorldModel(w2, scale, cx, cy);
      } else if (mode === 'applied') {
        var ta = smoothstep(0, 1, s);
        var wa0 = 1 - ta;
        var wa1 = ta;
        if (wa0 > 0.015) renderAnubis(wa0, scale, cx, cy);
        if (wa1 > 0.015) renderVectorScope(wa1, scale, cx, cy);
      } else if (mode === 'media') {
        var tm = smoothstep(0, 1, s);
        var wm0 = 1 - tm;
        var wm1 = tm;
        if (wm0 > 0.015) renderMediaBroadcasts(wm0, scale, cx, cy);
        if (wm1 > 0.015) renderMediaReports(wm1, scale, cx, cy);
      }
      ctx.globalAlpha = 1;
    };

    var tick = function (now) {
      rafId = null;
      if (!inView || document.hidden) return;
      var dt = clamp((now - lastNow) / 1000, 0.001, 0.05);
      lastNow = now;
      drawFrame(dt);
      if (!prefersReducedMotion()) rafId = requestAnimationFrame(tick);
    };

    var start = function () {
      if (rafId !== null || !inView || document.hidden) return;
      lastNow = performance.now();
      if (prefersReducedMotion()) drawFrame(0.016);
      else rafId = requestAnimationFrame(tick);
    };

    subpageState.listeners.push(function () {
      syncSize();
      if (prefersReducedMotion()) drawFrame(0.016);
      else start();
    });

    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        inView = entries[0].isIntersecting;
        if (inView) start();
      }, { threshold: 0.01 }).observe(stageWrap);
    }

    document.addEventListener('visibilitychange', function () {
      if (!document.hidden && inView) start();
    });

    drawFrame(0.016);
    start();
  }

  function boot() {
    initNavigation();
    initReveals();
    initForms();
    var director = initLabPageDirector();
    initSubpageObsidianField();
    initSubpageLabStage();
    window.__N2L_SUBPAGE = {
      goToStep: function (idx) { if (director) director.goToStep(idx, true); },
      getState: function () {
        return {
          fieldFrames: subpageState.fieldFrames,
          labFrames: subpageState.labFrames,
          labMode: subpageState.labMode,
          step: subpageState.step,
          totalSteps: subpageState.totalSteps,
          stepSmooth: subpageState.stepSmooth
        };
      }
    };
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
