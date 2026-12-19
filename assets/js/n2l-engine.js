/* ==========================================================================
   n2l-engine.js — Unified Obsidian Subpage Navigation, 3D Spatial Field,
   Bespoke Interactive 3D Lab Stages, Reveals & Formspree AJAX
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
    labMode: null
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
        header.classList.toggle('is-scrolled', window.scrollY > 24);
      };
      updateScroll();
      window.addEventListener('scroll', updateScroll, { passive: true });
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
     2. Subtle Scroll Reveals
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
        (Matches index.html All-Obsidian Spatial Backdrop 100%)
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
      var scrollShift = (window.scrollY || 0) * 0.00055;
      var scrollZ = (simT * 0.24 + scrollShift) % 1;
      var vpX = cw * (0.50 + ptrX * 0.032) + Math.sin(simT * 0.15) * (cw * 0.022);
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
        var px = (((p.x + simT * p.vx) % 1) + 1) % 1;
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
     5. Bespoke Live Interactive 3D Lab Hero Stages on Subpages
        (spatial-lab.html, applied-intelligence-lab.html, media-lab.html)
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
      ctx.globalAlpha = typeof alpha === 'number' ? alpha : 1;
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
        ctx.lineWidth = lw || 0.85;
        ctx.stroke();
      }
      ctx.restore();
    };

    var drawHudCallout = function (ax, ay, dx, dy, text, dotCol, alpha) {
      var a = typeof alpha === 'number' ? alpha : 1;
      if (a <= 0.04) return;
      ctx.save();
      ctx.globalAlpha = a;
      var compact = cw < 480;
      ctx.font = (compact ? '500 8.5px' : '500 9.5px') + ' "Geist Mono", monospace';
      var padX = compact ? 6 : 8;
      var bh = compact ? 18 : 20;
      var tw = ctx.measureText(text).width;
      var bw = Math.round(tw + padX * 2 + 11);

      var bx = Math.round(ax + dx - (dx < 0 ? bw : 0));
      var by = Math.round(ay + dy - bh * 0.5);
      bx = clamp(bx, 8, Math.max(8, cw - bw - 8));
      by = clamp(by, 8, Math.max(8, ch - bh - 10));

      var attachX = ax < bx + bw * 0.5 ? bx : bx + bw;
      var attachY = by + bh * 0.5;
      var elbowX = lerp(ax, attachX, 0.45);

      ctx.strokeStyle = 'rgba(245, 245, 243, 0.46)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(elbowX, attachY);
      ctx.lineTo(attachX, attachY);
      ctx.stroke();

      ctx.fillStyle = dotCol;
      ctx.beginPath();
      ctx.arc(ax, ay, 2.3, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(11, 14, 21, 0.92)';
      ctx.strokeStyle = 'rgba(245, 245, 243, 0.28)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(bx, by, bw, bh, 2);
      else ctx.rect(bx, by, bw, bh);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = dotCol;
      ctx.beginPath();
      ctx.arc(bx + padX + 2.5, by + bh * 0.5, 2.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#F5F5F3';
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.fillText(text, bx + padX + 9, by + bh * 0.5 + 0.5);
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
        drawQuad(f.pts[0], f.pts[1], f.pts[2], f.pts[3], f.col, pal.stroke, 0.95, alpha);
      });
    };

    // Real-geography 1,605 continent land dots (for Spatial Lab)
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

    // Precompute Applied Lab 3D Neural Lattice
    var nnLayers = [];
    var nnEdges = [];
    var patentFolios = [];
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
    }

    var simT = 0;

    var renderSpatial = function (baseScale, cx, cy) {
      var compact = cw < 480 || ch < 210;
      var sc = baseScale * (compact ? 1.12 : 1.02);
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
            ctx.globalAlpha = frontHalf ? (oIdx === 0 ? 0.84 : 0.48) : (isRefRing ? 0.14 : 0.18);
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
              ctx.globalAlpha = frontHalf ? (tk % 3 === 0 ? 0.78 : 0.42) : 0.14;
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

      var frontSatScreen = null;
      var drawSatellite = function (oIdx) {
        var pos = sat3D[oIdx];
        var posNext = orbitPos(oIdx, satAngles[oIdx] + 0.06);
        var prSat = project(pos.x, pos.y, pos.z, yaw, pitch, sc, cx, cy);
        if (oIdx === 0 && prSat.z >= 0) frontSatScreen = prSat;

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
          drawQuad(p0, p1, p2, p3, '#0284C7', 'rgba(245, 245, 243, 0.65)', 0.95, 1);
        });

        drawIsoCube3D(pos.x, pos.y, pos.z, 0.038, yaw, pitch, sc, cx, cy, {
          top: '#FFFFFF', left: '#CBD5E1', front: '#E2E8F0', right: '#94A3B8', stroke: '#0F172A'
        }, 1);
      };

      drawOrbitHalf(false);
      [0, 1].forEach(function (oIdx) {
        if (project(sat3D[oIdx].x, sat3D[oIdx].y, sat3D[oIdx].z, yaw, pitch, sc, cx, cy).z < 0) drawSatellite(oIdx);
      });

      var pCenter = project(0, 0, 0, yaw, pitch, sc, cx, cy);
      var rPx = rEarth * sc * pCenter.persp;
      ctx.save();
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
          }, 1);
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
        ctx.globalAlpha = 0.34 + 0.44 * pulse;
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
    };

    var renderApplied = function (sc, cx, cy) {
      var compact = cw < 480;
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
        var fAlpha = clamp(fade * 1.4, 0.16, 0.96);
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
        ctx.globalAlpha = depthA;
        ctx.beginPath();
        ctx.moveTo(pa.sx, pa.sy);
        ctx.lineTo(pb.sx, pb.sy);
        ctx.stroke();
        ctx.setLineDash([]);

        if (ed.activePath) {
          var u = (waveClock * 1.4 + ed.phase) % 1;
          ctx.globalAlpha = Math.sin(u * Math.PI) * 0.96;
          ctx.fillStyle = ed.survivesGate ? '#34D399' : '#FFB547';
          ctx.beginPath();
          ctx.arc(lerp(pa.sx, pb.sx, u), lerp(pa.sy, pb.sy, u), (ed.survivesGate ? 3.2 : 2.5) * lerp(pa.persp, pb.persp, u), 0, Math.PI * 2);
          ctx.fill();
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
      drawQuad(frameB[0], frameB[1], frameB[2], frameB[3], 'rgba(255, 181, 71, 0.06)', 'rgba(255, 181, 71, 0.48)', 1.1, 1);
      drawQuad(frameA[0], frameA[1], frameA[2], frameA[3], 'rgba(255, 181, 71, 0.12)', '#FFB547', 1.45, 1);

      var scanY = Math.sin(simT * 1.85) * gy * 0.86;
      var sA = project(gxA, scanY, -gz, yaw, pitch, sc, cx, cy);
      var sB = project(gxA, scanY, gz, yaw, pitch, sc, cx, cy);
      ctx.save();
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
          }, 1);
          var pulse = 0.5 + 0.5 * Math.sin(simT * 2.6 + n.idx);
          var ringR = Math.max(compact ? 7 : 12, sc * 0.088) + pulse * Math.max(2, sc * 0.022);
          ctx.save();
          ctx.globalAlpha = 0.36 + 0.36 * pulse;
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

      var pFolioTag = project(-1.18, 0.44, 0, yaw, pitch, sc, cx, cy);
      var pSurvTop = projNodes.get(nnLayers[3][0]);
      drawHudCallout(pFolioTag.sx, pFolioTag.sy, compact ? -8 : -18, compact ? -22 : -24, 'PATENTS & PAPERS', '#4FD1FF', 1);
      drawHudCallout(frameA[0].sx, frameA[0].sy, -14, 20, 'PYTHON PHYSICS FILTER', '#FFB547', 1);
      drawHudCallout(pSurvTop.sx, pSurvTop.sy, compact ? 8 : 20, -30, compact ? 'VERIFIED MATCH' : 'VERIFIED BREAKTHROUGHS', '#34D399', 1);
    };

    var renderMedia = function (sc, cx, cy) {
      var compact = cw < 480;
      var yaw = 0.25 + Math.sin(simT * 0.22) * 0.08 + mouseX * 0.14;
      var pitch = 0.21 - mouseY * 0.08;
      var srcX = -1.06;
      var srcY = 0.02 + Math.sin(simT * 1.4) * 0.025;
      var srcZ = 0.06;

      drawIsoCube3D(srcX, srcY, srcZ, 0.115, yaw, pitch, sc, cx, cy, {
        top: '#CCFBF1', left: '#2DD4BF', front: '#14B8A6', right: '#0F766E', stroke: '#064E3B'
      }, 1);

      var vidCenter = { x: 0.48, y: 0.30 + Math.sin(simT * 1.15) * 0.018, z: 0.10 };
      var docCenter = { x: 0.50, y: -0.49 + Math.sin(simT * 1.15 + 1.3) * 0.018, z: 0.02 };

      [
        { dst: { x: vidCenter.x - 0.64, y: vidCenter.y - 0.02, z: vidCenter.z }, lift: 0.24, col: '#D46BFF', lw: 1.7 },
        { dst: { x: docCenter.x - 0.46, y: docCenter.y + 0.02, z: docCenter.z }, lift: -0.16, col: '#A855F7', lw: 1.3 }
      ].forEach(function (arc) {
        ctx.save();
        ctx.strokeStyle = arc.col;
        ctx.lineWidth = arc.lw;
        ctx.beginPath();
        for (var s = 0; s <= 24; s += 1) {
          var u = s / 24;
          var pt = project(lerp(srcX + 0.16, arc.dst.x, u), lerp(srcY, arc.dst.y, u) + Math.sin(u * Math.PI) * arc.lift, lerp(srcZ, arc.dst.z, u), yaw, pitch, sc, cx, cy);
          if (s === 0) ctx.moveTo(pt.sx, pt.sy);
          else ctx.lineTo(pt.sx, pt.sy);
        }
        ctx.stroke();
        ctx.restore();
      });

      var vmX = vidCenter.x, vmY = vidCenter.y, vmZ = vidCenter.z, vmHW = 0.64, vmHH = 0.34;
      var vTL = project(vmX - vmHW, vmY + vmHH, vmZ, yaw, pitch, sc, cx, cy);
      var vTR = project(vmX + vmHW, vmY + vmHH, vmZ, yaw, pitch, sc, cx, cy);
      var vBR = project(vmX + vmHW, vmY - vmHH, vmZ, yaw, pitch, sc, cx, cy);
      var vBL = project(vmX - vmHW, vmY - vmHH, vmZ, yaw, pitch, sc, cx, cy);
      drawQuad(vTL, vTR, vBR, vBL, '#0C101A', '#D46BFF', 1.45, 1);

      var playC = project(vmX - 0.31, vmY + 0.06, vmZ + 0.016, yaw, pitch, sc, cx, cy);
      var playR = sc * 0.10 * playC.persp;
      ctx.save();
      ctx.fillStyle = 'rgba(147, 51, 234, 0.88)';
      ctx.strokeStyle = '#F3E8FF';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.arc(playC.sx, playC.sy, playR, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      var triR = playR * 0.46;
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.moveTo(playC.sx - triR * 0.62, playC.sy - triR * 0.86);
      ctx.lineTo(playC.sx + triR * 0.98, playC.sy);
      ctx.lineTo(playC.sx - triR * 0.62, playC.sy + triR * 0.86);
      ctx.closePath();
      ctx.fill();

      var scrubY = vmY - vmHH + 0.065;
      var scrubX0 = vmX - vmHW + 0.07;
      var scrubX1 = vmX + vmHW - 0.07;
      var uScrub = 0.24 + ((simT * 0.085) % 0.64);
      var sStart = project(scrubX0, scrubY, vmZ + 0.015, yaw, pitch, sc, cx, cy);
      var sEnd = project(scrubX1, scrubY, vmZ + 0.015, yaw, pitch, sc, cx, cy);
      var sHead = project(lerp(scrubX0, scrubX1, uScrub), scrubY, vmZ + 0.018, yaw, pitch, sc, cx, cy);
      ctx.strokeStyle = 'rgba(248, 250, 252, 0.22)';
      ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.moveTo(sStart.sx, sStart.sy); ctx.lineTo(sEnd.sx, sEnd.sy); ctx.stroke();
      ctx.strokeStyle = '#D46BFF';
      ctx.beginPath(); ctx.moveTo(sStart.sx, sStart.sy); ctx.lineTo(sHead.sx, sHead.sy); ctx.stroke();
      ctx.restore();

      var spX = docCenter.x, spY = docCenter.y, spZ = docCenter.z, pgW = 0.46, pgH = 0.22, foldZ = 0.095;
      var pL_TL = project(spX - pgW, spY + pgH, spZ + foldZ, yaw, pitch, sc, cx, cy);
      var pM_T  = project(spX,       spY + pgH, spZ,         yaw, pitch, sc, cx, cy);
      var pR_TR = project(spX + pgW, spY + pgH, spZ + foldZ, yaw, pitch, sc, cx, cy);
      var pR_BR = project(spX + pgW, spY - pgH, spZ + foldZ, yaw, pitch, sc, cx, cy);
      var pM_B  = project(spX,       spY - pgH, spZ,         yaw, pitch, sc, cx, cy);
      var pL_BL = project(spX - pgW, spY - pgH, spZ + foldZ, yaw, pitch, sc, cx, cy);
      drawQuad(pL_TL, pM_T, pM_B, pL_BL, '#181E2B', 'rgba(245, 245, 243, 0.42)', 1.05, 1);
      drawQuad(pM_T, pR_TR, pR_BR, pM_B, '#141925', 'rgba(245, 245, 243, 0.42)', 1.05, 1);

      var pSrcTop = project(srcX, srcY + 0.18, srcZ, yaw, pitch, sc, cx, cy);
      drawHudCallout(pSrcTop.sx, pSrcTop.sy, compact ? -8 : -18, -26, 'VERIFIED FINDING', '#34D399', 1);
      drawHudCallout(vTR.sx, vTR.sy, compact ? -8 : 14, -20, compact ? 'VIDEO BROADCAST' : 'TEKBEACON \u00B7 VIDEO BROADCAST', '#D46BFF', 1);
      drawHudCallout(pR_BR.sx, pR_BR.sy, compact ? -10 : 14, 16, compact ? 'ZERO-PAYWALL REPORT' : 'ZERO-PAYWALL OPEN REPORT', '#34D399', 1);
    };

    var inView = true;
    var rafId = null;
    var lastNow = performance.now();

    var drawFrame = function (dt) {
      subpageState.labFrames += 1;
      mouseX = lerp(mouseX, mouseTX, Math.min(1, dt * 5.0));
      mouseY = lerp(mouseY, mouseTY, Math.min(1, dt * 5.0));
      if (!prefersReducedMotion()) simT += dt;
      ctx.clearRect(0, 0, cw, ch);
      var cx = cw * 0.5;
      var cy = ch * 0.5;
      var scale = Math.min(cw * 0.30, ch * 0.35);
      if (mode === 'spatial') renderSpatial(scale, cx, cy);
      else if (mode === 'applied') renderApplied(scale, cx, cy);
      else if (mode === 'media') renderMedia(scale, cx, cy);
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
    initSubpageObsidianField();
    initSubpageLabStage();
    window.__N2L_SUBPAGE = {
      getState: function () { return { fieldFrames: subpageState.fieldFrames, labFrames: subpageState.labFrames, labMode: subpageState.labMode }; }
    };
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
