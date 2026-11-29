/* ==========================================================================
   n2l-engine.js — Centered 3D Neural Core, Stats Counter, Domain Ticker & 3D Cards
   ========================================================================== */
(function () {
  'use strict';

  var reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var coarsePointer = window.matchMedia('(pointer: coarse)').matches;

  /* ------------------------------------------------------------------------
     1. Sticky Header Scroll State & Full-Screen Mobile Drawer
     ------------------------------------------------------------------------ */
  function initNavigation() {
    var header = document.getElementById('site-header');
    var menuBtn = document.getElementById('mobile-menu-btn');
    var drawer = document.getElementById('mobile-drawer');

    if (header) {
      var updateScroll = function () {
        header.classList.toggle('is-scrolled', window.scrollY > 28);
      };
      updateScroll();
      window.addEventListener('scroll', updateScroll, { passive: true });
    }

    if (menuBtn && drawer) {
      var closeDrawer = function () {
        drawer.hidden = true;
        menuBtn.setAttribute('aria-expanded', 'false');
        menuBtn.textContent = 'MENU';
        document.body.style.overflow = '';
      };

      var openDrawer = function () {
        drawer.hidden = false;
        menuBtn.setAttribute('aria-expanded', 'true');
        menuBtn.textContent = 'CLOSE';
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
        if (window.innerWidth > 860 && !drawer.hidden) closeDrawer();
      });
    }
  }

  /* ------------------------------------------------------------------------
     2. Centered 3D Geodesic Neural Core (Hero) + Multi-Plane 3D Neural Field
     ------------------------------------------------------------------------ */
  function initNeuralField() {
    var canvas = document.createElement('canvas');
    canvas.className = 'neural-field-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    document.body.prepend(canvas);

    var vignette = document.createElement('div');
    vignette.className = 'site-vignette';
    vignette.setAttribute('aria-hidden', 'true');
    canvas.insertAdjacentElement('afterend', vignette);

    var ctx = canvas.getContext('2d');
    if (!ctx) return;

    var isHome = Boolean(document.querySelector('.hero-stage'));
    var labAttr = document.documentElement.getAttribute('data-lab') || 'spatial';
    var accentMap = {
      spatial: [79, 209, 255],
      media:   [212, 107, 255],
      applied: [255, 181, 71]
    };
    var accentRGB = accentMap[labAttr] || accentMap.spatial;

    var width = 0;
    var height = 0;
    var dpr = 1;
    var nodes = [];
    var pulses = [];
    var DEPTH = 900;
    var FOCAL = 640;

    /* 3D Fibonacci Geodesic Sphere vertices & edges */
    var sphereNodes = [];
    var sphereEdges = [];
    var spherePulses = [];
    var SPHERE_COUNT = 88;
    var goldenAngle = Math.PI * (3 - Math.sqrt(5));

    for (var s = 0; s < SPHERE_COUNT; s++) {
      var sy = 1 - (s / (SPHERE_COUNT - 1)) * 2;
      var sr = Math.sqrt(Math.max(0, 1 - sy * sy));
      var theta = goldenAngle * s;
      var labTone = s % 9 === 0 ? [212, 107, 255] : (s % 7 === 0 ? [255, 181, 71] : [79, 209, 255]);
      sphereNodes.push({
        ux: Math.cos(theta) * sr,
        uy: sy,
        uz: Math.sin(theta) * sr,
        isSignal: s % 4 === 0,
        rgb: labTone,
        px: 0,
        py: 0,
        pz: 0,
        scale: 1
      });
    }

    for (var i = 0; i < SPHERE_COUNT; i++) {
      for (var j = i + 1; j < SPHERE_COUNT; j++) {
        var dx0 = sphereNodes[i].ux - sphereNodes[j].ux;
        var dy0 = sphereNodes[i].uy - sphereNodes[j].uy;
        var dz0 = sphereNodes[i].uz - sphereNodes[j].uz;
        var dist0 = Math.sqrt(dx0 * dx0 + dy0 * dy0 + dz0 * dz0);
        if (dist0 < 0.46) {
          sphereEdges.push([i, j, dist0]);
        }
      }
    }

    var pointer = { x: 0, y: 0, tx: 0, ty: 0, nx: 0, ny: 0, cx: -999, cy: -999, active: false };
    var scrollZ = 0;
    var lastScrollY = window.scrollY || 0;
    var rotY = 0.4;
    var rotX = -0.22;

    function getTargetNodeCount() {
      var area = width * height;
      var scaled = Math.round(180 * (area / (1920 * 1080)));
      return Math.max(58, Math.min(195, scaled));
    }

    function createNode(randomZ) {
      var spread = 1.4;
      return {
        x: (Math.random() - 0.5) * width * spread,
        y: (Math.random() - 0.5) * height * spread,
        z: randomZ ? Math.random() * DEPTH : DEPTH,
        vx: (Math.random() - 0.5) * 0.25,
        vy: (Math.random() - 0.5) * 0.25,
        vz: -0.20 - Math.random() * 0.24,
        isAccent: Math.random() < 0.36,
        baseRadius: 1.2 + Math.random() * 1.55,
        px: 0,
        py: 0,
        scale: 1
      };
    }

    function resize() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      var target = getTargetNodeCount();
      while (nodes.length < target) nodes.push(createNode(true));
      while (nodes.length > target) nodes.pop();
    }

    resize();
    window.addEventListener('resize', resize);

    window.addEventListener('pointermove', function (e) {
      pointer.tx = (e.clientX - width * 0.5) * 0.055;
      pointer.ty = (e.clientY - height * 0.5) * 0.055;
      pointer.nx = (e.clientX / Math.max(1, width)) * 2 - 1;
      pointer.ny = (e.clientY / Math.max(1, height)) * 2 - 1;
      pointer.cx = e.clientX;
      pointer.cy = e.clientY;
      pointer.active = true;
    }, { passive: true });

    window.addEventListener('pointerleave', function () {
      pointer.active = false;
    });

    window.addEventListener('scroll', function () {
      var sy = window.scrollY || 0;
      var dy = sy - lastScrollY;
      lastScrollY = sy;
      scrollZ += Math.max(-24, Math.min(24, dy * 0.35));
    }, { passive: true });

    function drawOrbitalRing(cx, cy, radius, tiltX, tiltZ, alpha, rgb) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(tiltZ);
      ctx.beginPath();
      ctx.ellipse(0, 0, radius, Math.max(12, radius * Math.abs(Math.sin(tiltX))), 0, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',' + alpha.toFixed(3) + ')';
      ctx.lineWidth = 0.85;
      ctx.stroke();
      ctx.restore();
    }

    function renderHeroGeodesicCore() {
      if (!isHome) return;
      var sy = window.scrollY || 0;
      var heroFade = Math.max(0, Math.min(1, 1 - sy / (height * 0.92)));
      if (heroFade <= 0.02) return;

      var isDesktop = width > 860;
      var coreX = width * 0.5;
      var coreY = Math.min(height * 0.44, 390) - sy * 0.22;
      var radius = isDesktop ? Math.min(width * 0.22, 280) : Math.min(width * 0.42, 165);
      var masterAlpha = heroFade * (isDesktop ? 0.72 : 0.55);

      if (!reducedMotion) {
        rotY += 0.0024 + pointer.nx * 0.0016;
        rotX += ((-0.22 + pointer.ny * 0.20) - rotX) * 0.04;
      }

      var cosY = Math.cos(rotY), sinY = Math.sin(rotY);
      var cosX = Math.cos(rotX), sinX = Math.sin(rotX);

      drawOrbitalRing(coreX, coreY, radius * 1.24, 0.34 + rotX * 0.4, -0.36, 0.14 * masterAlpha, [215, 228, 245]);
      drawOrbitalRing(coreX, coreY, radius * 1.40, 0.24 - rotX * 0.3, 0.40, 0.10 * masterAlpha, [79, 209, 255]);

      for (var i = 0; i < SPHERE_COUNT; i++) {
        var sn = sphereNodes[i];
        var x1 = sn.ux * cosY - sn.uz * sinY;
        var z1 = sn.ux * sinY + sn.uz * cosY;
        var y2 = sn.uy * cosX - z1 * sinX;
        var z2 = sn.uy * sinX + z1 * cosX;

        var persp = 540 / (540 - z2 * radius * 0.68);
        sn.px = coreX + x1 * radius * persp;
        sn.py = coreY + y2 * radius * persp;
        sn.pz = z2;
        sn.scale = persp;
      }

      for (var e = 0; e < sphereEdges.length; e++) {
        var edge = sphereEdges[e];
        var a = sphereNodes[edge[0]];
        var b = sphereNodes[edge[1]];
        var avgZ = (a.pz + b.pz) * 0.5;
        var depthShade = 0.22 + (avgZ + 1) * 0.39;
        var eAlpha = (1 - edge[2] / 0.48) * 0.38 * depthShade * masterAlpha;

        ctx.beginPath();
        if (a.isSignal && b.isSignal) {
          ctx.strokeStyle = 'rgba(79, 209, 255,' + (eAlpha * 1.25).toFixed(3) + ')';
        } else {
          ctx.strokeStyle = 'rgba(215, 228, 245,' + eAlpha.toFixed(3) + ')';
        }
        ctx.lineWidth = avgZ > 0 ? 0.9 : 0.55;
        ctx.moveTo(a.px, a.py);
        ctx.lineTo(b.px, b.py);
        ctx.stroke();

        if (!reducedMotion && spherePulses.length < 5 && avgZ > -0.1 && Math.random() < 0.002) {
          spherePulses.push({ a: a, b: b, t: 0, speed: 0.016 + Math.random() * 0.014, rgb: a.rgb });
        }
      }

      for (var sp = spherePulses.length - 1; sp >= 0; sp--) {
        var spItem = spherePulses[sp];
        spItem.t += spItem.speed;
        if (spItem.t >= 1) {
          spherePulses.splice(sp, 1);
          continue;
        }
        var px = spItem.a.px + (spItem.b.px - spItem.a.px) * spItem.t;
        var py = spItem.a.py + (spItem.b.py - spItem.a.py) * spItem.t;
        var pa = Math.sin(spItem.t * Math.PI) * 0.92 * masterAlpha;
        ctx.beginPath();
        ctx.fillStyle = 'rgba(' + spItem.rgb[0] + ',' + spItem.rgb[1] + ',' + spItem.rgb[2] + ',' + pa.toFixed(3) + ')';
        ctx.arc(px, py, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }

      for (var v = 0; v < SPHERE_COUNT; v++) {
        var vn = sphereNodes[v];
        var vDepth = 0.25 + (vn.pz + 1) * 0.42;
        var vr = (vn.isSignal ? 2.2 : 1.4) * vn.scale;
        var va = Math.min(0.90, vDepth * 0.85) * masterAlpha;

        if (vn.isSignal && vn.pz > 0.15) {
          ctx.beginPath();
          ctx.fillStyle = 'rgba(' + vn.rgb[0] + ',' + vn.rgb[1] + ',' + vn.rgb[2] + ',' + (va * 0.18).toFixed(3) + ')';
          ctx.arc(vn.px, vn.py, vr * 3.0, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.beginPath();
        if (vn.isSignal) {
          ctx.fillStyle = 'rgba(' + vn.rgb[0] + ',' + vn.rgb[1] + ',' + vn.rgb[2] + ',' + va.toFixed(3) + ')';
        } else {
          ctx.fillStyle = 'rgba(242, 245, 250,' + (va * 0.82).toFixed(3) + ')';
        }
        ctx.arc(vn.px, vn.py, vr, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    function renderFrame() {
      ctx.clearRect(0, 0, width, height);

      pointer.x += (pointer.tx - pointer.x) * 0.06;
      pointer.y += (pointer.ty - pointer.y) * 0.06;
      var zStep = scrollZ * 0.14;
      scrollZ *= 0.86;

      var cx = width * 0.5;
      var cy = height * 0.5;
      var spreadW = width * 0.78;
      var spreadH = height * 0.78;

      for (var i = 0; i < nodes.length; i++) {
        var n = nodes[i];
        if (!reducedMotion) {
          n.x += n.vx;
          n.y += n.vy;
          n.z += n.vz - zStep;
        }

        if (n.x < -spreadW) n.x = spreadW;
        else if (n.x > spreadW) n.x = -spreadW;
        if (n.y < -spreadH) n.y = spreadH;
        else if (n.y > spreadH) n.y = -spreadH;

        if (n.z < 40) n.z += DEPTH;
        else if (n.z > DEPTH + 40) n.z -= DEPTH;

        var perspective = FOCAL / (FOCAL + n.z);
        n.scale = perspective;
        n.px = cx + (n.x - pointer.x * (1.2 - perspective)) * perspective;
        n.py = cy + (n.y - pointer.y * (1.2 - perspective)) * perspective;

        if (pointer.active && !coarsePointer) {
          var mdx = pointer.cx - n.px;
          var mdy = pointer.cy - n.py;
          var mDistSq = mdx * mdx + mdy * mdy;
          if (mDistSq < 32400 && mDistSq > 1) {
            var mDist = Math.sqrt(mDistSq);
            var pull = (1 - mDist / 180) * 6.5 * perspective;
            n.px += (mdx / mDist) * pull;
            n.py += (mdy / mDist) * pull;
          }
        }
      }

      var maxConnect = Math.min(168, Math.max(100, width * 0.11));
      var maxConnectSq = maxConnect * maxConnect;

      for (var a = 0; a < nodes.length; a++) {
        var na = nodes[a];
        if (na.px < -40 || na.px > width + 40 || na.py < -40 || na.py > height + 40) continue;

        for (var b = a + 1; b < nodes.length; b++) {
          var nb = nodes[b];
          if (Math.abs(na.z - nb.z) > 280) continue;
          var dx = na.px - nb.px;
          var dy = na.py - nb.py;
          var dSq = dx * dx + dy * dy;

          if (dSq < maxConnectSq) {
            var d = Math.sqrt(dSq);
            var depthAlpha = Math.min(na.scale, nb.scale);
            var lineAlpha = (1 - d / maxConnect) * 0.36 * depthAlpha;

            if (pointer.active && !coarsePointer) {
              var mx = (na.px + nb.px) * 0.5 - pointer.cx;
              var my = (na.py + nb.py) * 0.5 - pointer.cy;
              if (mx * mx + my * my < 48400) {
                lineAlpha = Math.min(0.72, lineAlpha * 1.9);
              }
            }

            ctx.beginPath();
            if (na.isAccent || nb.isAccent) {
              ctx.strokeStyle = 'rgba(' + accentRGB[0] + ',' + accentRGB[1] + ',' + accentRGB[2] + ',' + lineAlpha.toFixed(3) + ')';
            } else {
              ctx.strokeStyle = 'rgba(210, 224, 242,' + (lineAlpha * 0.82).toFixed(3) + ')';
            }
            ctx.lineWidth = 0.8 * depthAlpha + 0.22;
            ctx.moveTo(na.px, na.py);
            ctx.lineTo(nb.px, nb.py);
            ctx.stroke();

            if (!reducedMotion && pulses.length < 6 && Math.random() < 0.0008) {
              pulses.push({ a: na, b: nb, t: 0, speed: 0.011 + Math.random() * 0.013 });
            }
          }
        }
      }

      for (var pIdx = pulses.length - 1; pIdx >= 0; pIdx--) {
        var pulse = pulses[pIdx];
        pulse.t += pulse.speed;
        if (pulse.t >= 1) {
          pulses.splice(pIdx, 1);
          continue;
        }
        var sx = pulse.a.px + (pulse.b.px - pulse.a.px) * pulse.t;
        var sy = pulse.a.py + (pulse.b.py - pulse.a.py) * pulse.t;
        var sAlpha = Math.sin(pulse.t * Math.PI) * 0.88;
        ctx.beginPath();
        ctx.fillStyle = 'rgba(' + accentRGB[0] + ',' + accentRGB[1] + ',' + accentRGB[2] + ',' + sAlpha.toFixed(3) + ')';
        ctx.arc(sx, sy, 2.3, 0, Math.PI * 2);
        ctx.fill();
      }

      for (var k = 0; k < nodes.length; k++) {
        var nk = nodes[k];
        if (nk.px < -20 || nk.px > width + 20 || nk.py < -20 || nk.py > height + 20) continue;
        var r = Math.max(0.8, nk.baseRadius * nk.scale * 1.2);
        var nodeAlpha = Math.min(0.82, Math.max(0.16, nk.scale * 0.78));

        ctx.beginPath();
        if (nk.isAccent) {
          ctx.fillStyle = 'rgba(' + accentRGB[0] + ',' + accentRGB[1] + ',' + accentRGB[2] + ',' + nodeAlpha.toFixed(3) + ')';
        } else {
          ctx.fillStyle = 'rgba(242, 245, 250,' + (nodeAlpha * 0.85).toFixed(3) + ')';
        }
        ctx.arc(nk.px, nk.py, r, 0, Math.PI * 2);
        ctx.fill();
      }

      renderHeroGeodesicCore();

      if (!reducedMotion) {
        window.requestAnimationFrame(renderFrame);
      }
    }

    renderFrame();
  }

  /* ------------------------------------------------------------------------
     3. Tactile 3D Floating Cards (Desktop Tilt + Mobile Zero-G Drift)
     ------------------------------------------------------------------------ */
  function initFloatingCards() {
    var cards = Array.prototype.slice.call(document.querySelectorAll('.card-3d'));
    if (!cards.length || reducedMotion) return;

    var states = cards.map(function (el, idx) {
      var st = {
        el: el,
        phase: idx * 1.45,
        hover: false,
        targetRX: 0,
        targetRY: 0,
        currRX: 0,
        currRY: 0,
        currY: 0,
        currZ: 0
      };

      if (!coarsePointer) {
        el.addEventListener('pointerenter', function () {
          st.hover = true;
        });

        el.addEventListener('pointermove', function (e) {
          var rect = el.getBoundingClientRect();
          var x = e.clientX - rect.left;
          var y = e.clientY - rect.top;
          var nx = (x / Math.max(1, rect.width)) * 2 - 1;
          var ny = (y / Math.max(1, rect.height)) * 2 - 1;

          st.targetRY = nx * 6.4;
          st.targetRX = -ny * 5.8;
          el.style.setProperty('--mx', x.toFixed(1) + 'px');
          el.style.setProperty('--my', y.toFixed(1) + 'px');
        });

        el.addEventListener('pointerleave', function () {
          st.hover = false;
          st.targetRX = 0;
          st.targetRY = 0;
        });
      }

      return st;
    });

    function tickCards(now) {
      var t = now * 0.001;
      for (var i = 0; i < states.length; i++) {
        var s = states[i];
        var amp = coarsePointer ? 2.6 : 5.2;
        var floatY = s.hover ? -8 : Math.sin(t * 0.82 + s.phase) * amp;
        var floatZ = s.hover ? 18 : 0;
        var idleRX = s.hover ? s.targetRX : Math.cos(t * 0.65 + s.phase) * (coarsePointer ? 0.45 : 1.05);
        var idleRY = s.hover ? s.targetRY : Math.sin(t * 0.58 + s.phase) * (coarsePointer ? 0.55 : 1.25);

        s.currY += (floatY - s.currY) * 0.09;
        s.currZ += (floatZ - s.currZ) * 0.10;
        s.currRX += (idleRX - s.currRX) * 0.11;
        s.currRY += (idleRY - s.currRY) * 0.11;

        s.el.style.transform =
          'translate3d(0,' + s.currY.toFixed(2) + 'px,' + s.currZ.toFixed(1) + 'px) ' +
          'rotateX(' + s.currRX.toFixed(2) + 'deg) ' +
          'rotateY(' + s.currRY.toFixed(2) + 'deg)';
      }
      window.requestAnimationFrame(tickCards);
    }

    window.requestAnimationFrame(tickCards);
  }

  /* ------------------------------------------------------------------------
     4. Fast Hero Stats Bar Counter (1300ms Cubic Ease-Out)
     ------------------------------------------------------------------------ */
  function initStatsCounters() {
    var statsEl = document.getElementById('stats');
    if (!statsEl) return;

    var nums = statsEl.querySelectorAll('.stat-number[data-target]');
    if (!nums.length) return;

    function runCounters() {
      if (reducedMotion) {
        nums.forEach(function (el) {
          el.textContent = el.getAttribute('data-target');
        });
        return;
      }

      var duration = 1300;
      var start = performance.now();

      function step(now) {
        var progress = Math.min((now - start) / duration, 1);
        var eased = 1 - Math.pow(1 - progress, 3);
        nums.forEach(function (el) {
          var target = parseInt(el.getAttribute('data-target'), 10) || 0;
          el.textContent = String(Math.round(eased * target));
        });
        if (progress < 1) {
          window.requestAnimationFrame(step);
        } else {
          nums.forEach(function (el) {
            el.textContent = el.getAttribute('data-target');
          });
        }
      }

      window.requestAnimationFrame(step);
    }

    runCounters();
  }

  /* ------------------------------------------------------------------------
     5. Solari Board 'Currently Mapping' Flip Ticker
     ------------------------------------------------------------------------ */
  function initDomainTicker() {
    var el = document.getElementById('domain-text');
    if (!el) return;

    var domains = [
      'AGI & Autonomous Intelligence',
      'Quantum Compute & Digital Trust',
      'Fusion, Fission & The AI Grid',
      'Space Infrastructure',
      'Physical AI & Robotics',
      'Applied AI & 4IR'
    ];
    if (reducedMotion) {
      el.textContent = domains[0];
      return;
    }

    var glyphs = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789/+-';
    var currentIndex = 1;
    var started = false;

    function scramble(target, done) {
      var len = target.length;
      var chars = target.split('');
      var DURATION = 750;
      var start = null;

      function tick(ts) {
        if (!start) start = ts;
        var progress = Math.min((ts - start) / DURATION, 1);
        var resolveUpTo = Math.floor(progress * len);

        for (var i = 0; i < len; i++) {
          if (i < resolveUpTo) {
            chars[i] = target[i];
          } else {
            chars[i] = target[i] === ' ' ? ' ' : glyphs[Math.floor(Math.random() * glyphs.length)];
          }
        }
        el.textContent = chars.join('');

        if (progress < 1) {
          window.requestAnimationFrame(tick);
        } else {
          el.textContent = target;
          if (done) done();
        }
      }

      window.requestAnimationFrame(tick);
    }

    function cycle() {
      scramble(domains[currentIndex], function () {
        currentIndex = (currentIndex + 1) % domains.length;
        setTimeout(cycle, 2600);
      });
    }

    var missionEl = document.getElementById('mission');
    if (missionEl && 'IntersectionObserver' in window) {
      var obs = new IntersectionObserver(function (entries) {
        if (entries[0].isIntersecting && !started) {
          started = true;
          setTimeout(cycle, 1200);
          obs.disconnect();
        }
      }, { threshold: 0.25 });
      obs.observe(missionEl);
    } else {
      setTimeout(cycle, 1600);
    }
  }

  /* ------------------------------------------------------------------------
     6. Crisp Scroll Reveals
     ------------------------------------------------------------------------ */
  function initReveals() {
    var revealEls = document.querySelectorAll('.reveal');
    if (!revealEls.length) return;

    if ('IntersectionObserver' in window && !reducedMotion) {
      var obs = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            obs.unobserve(entry.target);
          }
        });
      }, { threshold: 0.08, rootMargin: '0px 0px -24px 0px' });

      revealEls.forEach(function (el) { obs.observe(el); });
    } else {
      revealEls.forEach(function (el) { el.classList.add('is-visible'); });
    }
  }

  /* ------------------------------------------------------------------------
     7. Telemetry Countdown Clock (24h & 30d Live Windows)
     ------------------------------------------------------------------------ */
  function initCountdowns() {
    var ledger = document.querySelector('[data-countdown-target]');
    if (!ledger) return;

    var targetIso = ledger.getAttribute('data-countdown-target');
    var fallbackHours = parseFloat(ledger.getAttribute('data-countdown-hours') || '720');
    var targetMs = Date.parse(targetIso);
    if (isNaN(targetMs) || targetMs <= Date.now()) {
      targetMs = Date.now() + fallbackHours * 3600 * 1000;
    }

    var dEl = document.getElementById('cd-days');
    var hEl = document.getElementById('cd-hours');
    var mEl = document.getElementById('cd-mins');
    var sEl = document.getElementById('cd-secs');
    if (!dEl || !hEl || !mEl || !sEl) return;

    function pad(n) {
      return String(Math.max(0, n)).padStart(2, '0');
    }

    function tick() {
      var diff = Math.max(0, targetMs - Date.now());
      var days = Math.floor(diff / 86400000);
      var hours = Math.floor((diff % 86400000) / 3600000);
      var mins = Math.floor((diff % 3600000) / 60000);
      var secs = Math.floor((diff % 60000) / 1000);

      dEl.textContent = pad(days);
      hEl.textContent = pad(hours);
      mEl.textContent = pad(mins);
      sEl.textContent = pad(secs);
    }

    tick();
    setInterval(tick, 1000);
  }

  /* ------------------------------------------------------------------------
     8. AJAX Formspree Handler
     ------------------------------------------------------------------------ */
  function initForms() {
    document.querySelectorAll('form[data-ajax-form]').forEach(function (form) {
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        var submitBtn = form.querySelector('button[type="submit"]');
        var okMsg = form.parentElement.querySelector('[data-form-ok]');
        var errMsg = form.parentElement.querySelector('[data-form-err]');
        var origLabel = submitBtn ? submitBtn.textContent : '';

        if (errMsg) errMsg.hidden = true;
        if (submitBtn) {
          submitBtn.disabled = true;
          submitBtn.textContent = 'SENDING...';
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

  function boot() {
    initNavigation();
    initNeuralField();
    initFloatingCards();
    initStatsCounters();
    initDomainTicker();
    initReveals();
    initCountdowns();
    initForms();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
