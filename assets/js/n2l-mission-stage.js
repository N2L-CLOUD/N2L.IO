(function () {
  'use strict';

  const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const prefersReducedMotion = () => reducedMotionQuery.matches;
  const finePointer = () => window.matchMedia('(hover: hover) and (pointer: fine)').matches;

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const smoothstep = (e0, e1, x) => {
    const t = clamp((x - e0) / (e1 - e0), 0, 1);
    return t * t * (3 - 2 * t);
  };

  // Shared QA & runtime state
  // Unified Desktop + Mobile In-Place 1-Gesture-Per-Beat Cinema Mode (Zero Scroll Seams, Deterministic Jumps)
  const isCinemaMode = () => true;
  const isMobileSticky = () => window.innerWidth <= 960 && window.innerHeight >= 520;
  const scrollToSectionProgress = (actEl, pTarget, immediate = false) => {
    if (!actEl) return;
    const rect = actEl.getBoundingClientRect();
    const docTop = rect.top + window.scrollY;
    const span = Math.max(0, actEl.offsetHeight - window.innerHeight);
    window.scrollTo({
      top: Math.round(docTop + clamp(pTarget, 0, 1) * span),
      behavior: immediate || prefersReducedMotion() ? 'instant' : 'smooth',
    });
  };

  const CINEMA_ACTS = [
    { id: 'control', nav: 'control', theme: 'dark', entryBeat: 0 },
    { id: 'manifesto', nav: 'control', theme: 'dark', entryBeat: 2 },
    { id: 'pipeline', nav: 'control', theme: 'dark', entryBeat: 3 },
    { id: 'missions', nav: 'missions', theme: 'dark', entryBeat: 7 },
    { id: 'findings', nav: 'findings', theme: 'dark', entryBeat: 10 },
    { id: 'labs', nav: 'labs', theme: 'dark', entryBeat: 13 },
    { id: 'crew', nav: 'crew', theme: 'dark', entryBeat: 16 },
  ];

  // 19 deterministic 1-scroll/swipe-per-beat chapters across Desktop & Mobile
  const CINEMA_BEATS = [
    { act: 0, heroProg: 0.00 }, // 00: Hero Landing
    { act: 0, heroProg: 0.50 }, // 01: Hero Center Portal Bridge (Inside 3D Circle)
    { act: 1, heroProg: 1.00 }, // 02: The Blind Spot (Manifesto)
    { act: 2, pipeStep: 0 },    // 03: Pipeline 01 · Gather
    { act: 2, pipeStep: 1 },    // 04: Pipeline 02 · Filter
    { act: 2, pipeStep: 2 },    // 05: Pipeline 03 · Connect
    { act: 2, pipeStep: 3 },    // 06: Pipeline 04 · Prove
    { act: 3, missIdx: 0 },     // 07: Mission 01 · Server Cooling
    { act: 3, missIdx: 1 },     // 08: Mission 02 · Power Grid
    { act: 3, missIdx: 2 },     // 09: Mission 03 · Scarce Metals
    { act: 4, findIdx: 0 },     // 10: Findings 01 · Plain English
    { act: 4, findIdx: 1 },     // 11: Findings 02 · Technical Specs
    { act: 4, findIdx: 2 },     // 12: Findings 03 · Peer Challenge
    { act: 5, labIdx: 0 },      // 13: Lab 01 · Spatial
    { act: 5, labIdx: 1 },      // 14: Lab 02 · Applied
    { act: 5, labIdx: 2 },      // 15: Lab 03 · Media
    { act: 6, crewIdx: 0 },     // 16: Crew 01 · Founder
    { act: 6, crewIdx: 1 },     // 17: Crew 02 · Specialist Vetting
    { act: 6, crewIdx: 2 },     // 18: Crew 03 · Direct Inquiry
  ];

  const cinemaState = {
    beat: 0,
    totalBeats: CINEMA_BEATS.length,
    activeAct: 0,
    underlayAct: -1,
    headerFlipDelay: 0,
    heroTarget: 0,
    pipeTarget: 0,
    missTarget: 0,
    findTarget: 0,
    labTarget: 0,
    crewTarget: 0,
    actEnteredAt: [performance.now(), 0, 0, 0, 0, 0, 0],
    actVisible: [true, false, false, false, false, false, false],
    listeners: [],
    goToBeat: () => {},
    routeHash: () => false,
    setMobileCrewIdx: null,
    scrollToAct: (actIdx) => {
      const cfg = CINEMA_ACTS[clamp(actIdx, 0, CINEMA_ACTS.length - 1)];
      if (!isCinemaMode()) {
        cinemaState.routeHash('#' + cfg.id, false);
        return;
      }
      cinemaState.goToBeat(cfg.entryBeat);
    },
  };

  const runtimeState = {
    cinemaMode: false,
    beat: 0,
    activeAct: 0,
    underlayAct: -1,
    heroProgress: 0,
    heroOverride: null,
    pipelineStage: 0,
    pipelineOverride: null,
    missionsIdx: 0,
    findingsTab: 0,
    labsIdx: 0,
    crewIdx: 0,
    webglActive: false,
    heroFrames: 0,
    manifestoFrames: 0,
    pipelineFrames: 0,
    missionsFrames: 0,
    findingsFrames: 0,
    labsFrames: 0,
    finaleFrames: 0,
    ambientFrames: 0,
  };

  let kineticApi = {
    triggerScope: () => {},
    rollText: (el, nextText) => {
      if (el) el.textContent = nextText;
    },
  };

  // =========================================================================
  // 0. Desktop 1-Scroll-Per-Beat In-Place Cinema Director (Zero Black Screens)
  // =========================================================================
  function initCinemaDirector() {
    const actEls = CINEMA_ACTS.map((c) => document.getElementById(c.id));
    const rail = document.getElementById('cinema-rail');
    const railBtns = rail ? Array.from(rail.querySelectorAll('.cinema-rail-btn[data-cinema-jump]')) : [];
    let underlayTimer = null;
    let wasCinemaMode = null;

    const updateRail = (actIdx) => {
      if (!rail) return;
      rail.classList.toggle('is-dark', CINEMA_ACTS[actIdx].theme === 'dark');
      railBtns.forEach((btn, idx) => {
        btn.classList.toggle('is-active', idx === actIdx);
      });
    };

    const applyBeat = (nextBeat, forceImmediate = false) => {
      const targetBeat = clamp(nextBeat, 0, CINEMA_BEATS.length - 1);
      const prevBeat = cinemaState.beat;
      const b = CINEMA_BEATS[targetBeat];
      const prevAct = cinemaState.activeAct;
      const nextAct = b.act;

      cinemaState.beat = targetBeat;
      runtimeState.beat = targetBeat;
      cinemaState.headerFlipDelay = 0;

      // Update sub-state targets deterministically
      if (typeof b.heroProg === 'number') {
        cinemaState.heroTarget = b.heroProg;
      } else if (nextAct > 0) {
        cinemaState.heroTarget = 1.0;
      }
      if (typeof b.pipeStep === 'number') {
        cinemaState.pipeTarget = b.pipeStep;
      } else if (nextAct < 2) {
        cinemaState.pipeTarget = 0;
      } else if (nextAct > 2) {
        cinemaState.pipeTarget = 3;
      }
      if (typeof b.missIdx === 'number') {
        cinemaState.missTarget = b.missIdx;
      } else if (nextAct < 3) {
        cinemaState.missTarget = 0;
      } else if (nextAct > 3) {
        cinemaState.missTarget = 2;
      }
      if (typeof b.findIdx === 'number') {
        cinemaState.findTarget = b.findIdx;
      } else if (nextAct < 4) {
        cinemaState.findTarget = 0;
      } else if (nextAct > 4) {
        cinemaState.findTarget = 2;
      }
      if (typeof b.labIdx === 'number') {
        cinemaState.labTarget = b.labIdx;
      } else if (nextAct < 5) {
        cinemaState.labTarget = 0;
      } else if (nextAct > 5) {
        cinemaState.labTarget = 2;
      }
      if (typeof b.crewIdx === 'number') {
        cinemaState.crewTarget = b.crewIdx;
      } else if (nextAct < 6) {
        cinemaState.crewTarget = 0;
      } else if (nextAct > 6) {
        cinemaState.crewTarget = 2;
      }

      if (!isCinemaMode()) {
        cinemaState.activeAct = nextAct;
        runtimeState.activeAct = nextAct;
        cinemaState.listeners.forEach((fn) => fn());
        return;
      }

      if (nextAct !== prevAct || forceImmediate) {
        if (underlayTimer) {
          clearTimeout(underlayTimer);
          underlayTimer = null;
        }

        const now = performance.now();
        cinemaState.actEnteredAt[nextAct] = now;
        cinemaState.activeAct = nextAct;
        runtimeState.activeAct = nextAct;

        if (forceImmediate || prefersReducedMotion()) {
          cinemaState.underlayAct = -1;
          runtimeState.underlayAct = -1;
          actEls.forEach((el, i) => {
            if (!el) return;
            const on = i === nextAct;
            el.classList.remove('is-staging', 'is-underlay', 'is-wipe-underlay', 'is-wipe-up', 'is-wipe-down');
            el.classList.toggle('is-current', on);
            cinemaState.actVisible[i] = on;
          });
        } else {
          // Unified sequenced full-bleed surface + foreground dissolve (zero ghost text, zero hard horizontal guillotine bars)
          const polarityFlip = CINEMA_ACTS[prevAct].theme !== CINEMA_ACTS[nextAct].theme;
          cinemaState.headerFlipDelay = polarityFlip ? 165 : 0;

          cinemaState.underlayAct = prevAct;
          runtimeState.underlayAct = prevAct;

          actEls.forEach((el, i) => {
            if (!el) return;
            if (i !== prevAct && i !== nextAct) {
              el.classList.remove('is-current', 'is-underlay', 'is-wipe-underlay', 'is-staging', 'is-wipe-up', 'is-wipe-down');
              cinemaState.actVisible[i] = false;
            }
          });

          const prevEl = actEls[prevAct];
          const nextEl = actEls[nextAct];

          if (prevEl) {
            prevEl.classList.remove('is-current', 'is-staging', 'is-wipe-up', 'is-wipe-down', 'is-wipe-underlay');
            prevEl.classList.add('is-underlay');
            cinemaState.actVisible[prevAct] = true;
          }

          if (nextEl) {
            nextEl.classList.remove('is-underlay', 'is-wipe-underlay', 'is-current', 'is-wipe-up', 'is-wipe-down');
            nextEl.classList.add('is-staging');
            cinemaState.actVisible[nextAct] = true;
            void nextEl.offsetWidth; // Guarantee frame-0 staging state before transition starts
            nextEl.classList.remove('is-staging');
            nextEl.classList.add('is-current');
          }

          underlayTimer = setTimeout(() => {
            underlayTimer = null;
            const uIdx = cinemaState.underlayAct;
            if (uIdx >= 0 && uIdx !== cinemaState.activeAct && actEls[uIdx]) {
              actEls[uIdx].classList.remove('is-underlay', 'is-wipe-underlay');
              cinemaState.actVisible[uIdx] = false;
            }
            cinemaState.underlayAct = -1;
            runtimeState.underlayAct = -1;
          }, 580);
        }
      }

      updateRail(nextAct);
      const vp = document.querySelector('.cinema-viewport');
      if (vp && vp.scrollTop !== 0) vp.scrollTop = 0;
      if (actEls[nextAct] && actEls[nextAct].scrollTop !== 0) actEls[nextAct].scrollTop = 0;
      cinemaState.listeners.forEach((fn) => fn());
    };

    cinemaState.goToBeat = (bIdx) => applyBeat(bIdx, false);

    const syncLayoutMode = () => {
      const active = isCinemaMode();
      runtimeState.cinemaMode = active;
      if (active === wasCinemaMode) return;
      wasCinemaMode = active;

      if (!active) {
        if (underlayTimer) {
          clearTimeout(underlayTimer);
          underlayTimer = null;
        }
        actEls.forEach((el, i) => {
          if (!el) return;
          el.classList.remove('is-staging', 'is-underlay', 'is-wipe-underlay', 'is-wipe-up', 'is-wipe-down');
          el.classList.add('is-current');
          cinemaState.actVisible[i] = true;
        });
        cinemaState.listeners.forEach((fn) => fn());
      } else {
        window.scrollTo(0, 0);
        applyBeat(cinemaState.beat, true);
      }
    };

    // Precision 1-Scroll-Per-Beat Wheel & Trackpad Inertia Engine
    let wheelAccum = 0;
    let wheelLatch = false;
    let lastWheelTime = 0;
    let lastStepTime = 0;
    let lastWheelDir = 0;
    let lastAbsD = 0;

    window.addEventListener(
      'wheel',
      (e) => {
        if (!isCinemaMode() || e.ctrlKey) return;

        // Allow native scrolling ONLY inside a multi-line user-typed textarea that overflows
        const t = e.target;
        if (t && t.tagName === 'TEXTAREA' && t.scrollHeight > t.clientHeight + 2) {
          const atTop = t.scrollTop <= 0 && e.deltaY < 0;
          const atBot = t.scrollTop + t.clientHeight >= t.scrollHeight - 1 && e.deltaY > 0;
          if (!atTop && !atBot) return;
        }

        e.preventDefault();

        let dy = e.deltaY;
        if (e.deltaMode === 1) dy *= 36;
        else if (e.deltaMode === 2) dy *= 360;
        if (Math.abs(dy) < 0.5) return;

        const now = performance.now();
        const dtEvent = now - lastWheelTime;
        const dir = dy > 0 ? 1 : -1;
        const absD = Math.abs(dy);
        const isDiscreteWheelNotch =
          e.deltaMode === 1 ||
          (dtEvent >= 90 && absD >= 88 && Math.abs(absD - Math.round(absD)) < 0.05);

        // Detect new intentional gesture vs decaying trackpad momentum tail
        if (dtEvent > 140 || dir !== lastWheelDir) {
          wheelLatch = false;
          wheelAccum = 0;
        } else if (wheelLatch) {
          const isNewTrackpadFlick = now - lastStepTime > 210 && absD > lastAbsD * 1.38 && absD > 20;
          const isNextMouseWheelClick = isDiscreteWheelNotch && now - lastStepTime >= 150;
          if (isNewTrackpadFlick || isNextMouseWheelClick) {
            wheelLatch = false;
            wheelAccum = 0;
          }
        }

        lastWheelTime = now;
        lastWheelDir = dir;
        lastAbsD = absD;

        if (wheelLatch) return;

        wheelAccum += dy;
        const minStepGap = isDiscreteWheelNotch ? 150 : 250;
        if (Math.abs(wheelAccum) >= 38 && now - lastStepTime >= minStepGap) {
          wheelLatch = true;
          wheelAccum = 0;
          lastStepTime = now;
          const next = clamp(cinemaState.beat + dir, 0, CINEMA_BEATS.length - 1);
          if (next !== cinemaState.beat) {
            applyBeat(next, false);
          }
        }
      },
      { passive: false }
    );

    // Precision 1-Swipe-Per-Beat Mobile & Tablet Touch Choreography
    // (Steps cleanly through tabs AND jumps cleanly into the next section at the end of the last tab!)
    let touchStartX = 0;
    let touchStartY = 0;
    let touchLatched = false;
    let touchAllowNative = false;

    window.addEventListener(
      'touchstart',
      (e) => {
        if (!isCinemaMode() || e.touches.length !== 1) return;
        const t = e.target;
        const drawer = document.getElementById('mobile-drawer');
        const inOpenDrawer = drawer && !drawer.hidden && drawer.contains(t);
        const inScrollableTextarea = t && t.tagName === 'TEXTAREA' && t.scrollHeight > t.clientHeight + 2;
        const expCard = t && t.closest ? t.closest('.findings-open-copy, .is-mob-expanded') : null;
        const inScrollableDetails = expCard && expCard.scrollHeight > expCard.clientHeight + 2;
        const activeTag = document.activeElement && document.activeElement.tagName ? document.activeElement.tagName : '';
        const keyboardCompact =
          window.innerWidth <= 960 &&
          window.innerHeight < 520 &&
          (activeTag === 'INPUT' || activeTag === 'TEXTAREA' || activeTag === 'SELECT');

        touchAllowNative = Boolean(inOpenDrawer || inScrollableTextarea || inScrollableDetails || keyboardCompact);
        touchLatched = false;
        touchStartX = e.touches[0].clientX;
        touchStartY = e.touches[0].clientY;
      },
      { passive: true }
    );

    window.addEventListener(
      'touchmove',
      (e) => {
        if (!isCinemaMode() || touchAllowNative || e.touches.length !== 1) return;
        const dx = touchStartX - e.touches[0].clientX;
        const dy = touchStartY - e.touches[0].clientY;
        if (Math.abs(dx) > Math.abs(dy) * 1.25 && Math.abs(dx) > 12) return;
        if (Math.abs(dy) > 8) {
          e.preventDefault();
        }
        const now = performance.now();
        if (!touchLatched && Math.abs(dy) >= 34 && now - lastStepTime >= 220) {
          touchLatched = true;
          lastStepTime = now;
          const dir = dy > 0 ? 1 : -1;
          const next = clamp(cinemaState.beat + dir, 0, CINEMA_BEATS.length - 1);
          if (next !== cinemaState.beat) {
            applyBeat(next, false);
          }
        }
      },
      { passive: false }
    );

    // Clean Keyboard Chapter Stepping (ArrowUp/Down, PageUp/Down, Space, Home, End)
    window.addEventListener('keydown', (e) => {
      if (!isCinemaMode()) return;
      const tag = e.target && e.target.tagName ? e.target.tagName : '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (e.target && e.target.isContentEditable)) {
        return;
      }
      if (e.key === 'ArrowDown' || e.key === 'PageDown' || (e.key === ' ' && !e.shiftKey)) {
        if (tag === 'BUTTON' && e.key === ' ') return;
        e.preventDefault();
        applyBeat(cinemaState.beat + 1, false);
      } else if (e.key === 'ArrowUp' || e.key === 'PageUp' || (e.key === ' ' && e.shiftKey)) {
        e.preventDefault();
        applyBeat(cinemaState.beat - 1, false);
      } else if (e.key === 'Home') {
        e.preventDefault();
        applyBeat(0, false);
      } else if (e.key === 'End') {
        e.preventDefault();
        applyBeat(CINEMA_BEATS.length - 1, false);
      }
    });

    // Right-edge chapter rail clicks
    railBtns.forEach((btn) => {
      const idx = Number(btn.getAttribute('data-cinema-jump'));
      btn.addEventListener('click', () => cinemaState.scrollToAct(idx));
    });

    // Unified #hash routing (Desktop + Mobile beats + cross-page arrival)
    const hashToBeat = {
      '#control': 0,
      '#manifesto': 2,
      '#pipeline': 3,
      '#missions': 7,
      '#findings': 10,
      '#labs': 13,
      '#crew': 16,
      '#vetting': 17,
      '#contact': 18,
      '#explore-crew': 18,
    };

    const routeHash = (rawHash, immediate = false) => {
      if (!rawHash || !Object.prototype.hasOwnProperty.call(hashToBeat, rawHash)) return false;
      if (isCinemaMode()) {
        applyBeat(hashToBeat[rawHash], immediate);
        return true;
      }
      const performMobileJump = () => {
        const beh = immediate || prefersReducedMotion() ? 'instant' : 'smooth';
        const sticky = isMobileSticky();
        if (rawHash === '#control') {
          window.scrollTo({ top: 0, behavior: beh });
          return;
        }
        if (rawHash === '#manifesto') {
          const el = document.getElementById('manifesto');
          if (sticky) scrollToSectionProgress(el, 0.85, immediate);
          else if (el) el.scrollIntoView({ behavior: beh });
          return;
        }
        if (rawHash === '#pipeline' || rawHash === '#missions' || rawHash === '#labs') {
          const el = document.getElementById(rawHash.slice(1));
          if (sticky) scrollToSectionProgress(el, 0.05, immediate);
          else if (el) el.scrollIntoView({ behavior: beh });
          return;
        }
        if (rawHash === '#findings') {
          const el = document.getElementById('findings');
          if (el) el.scrollIntoView({ behavior: beh });
          return;
        }
        if (rawHash === '#crew' || rawHash === '#vetting' || rawHash === '#contact' || rawHash === '#explore-crew') {
          const targetIdx = rawHash === '#contact' || rawHash === '#explore-crew' ? 2 : rawHash === '#vetting' ? 1 : 0;
          if (cinemaState.setMobileCrewIdx) cinemaState.setMobileCrewIdx(targetIdx);
          const track = document.getElementById('crew-sticky-track') || document.getElementById('crew');
          if (sticky && track) {
            const plateaus = [0.05, 0.50, 0.92];
            scrollToSectionProgress(track, plateaus[targetIdx], immediate);
          } else if (track) {
            track.scrollIntoView({ behavior: beh });
          }
        }
      };
      if (document.body.style.overflow === 'hidden') {
        requestAnimationFrame(performMobileJump);
      } else {
        performMobileJump();
      }
      return true;
    };

    cinemaState.routeHash = routeHash;

    document.querySelectorAll('a[href^="#"]').forEach((a) => {
      const href = a.getAttribute('href');
      if (href && Object.prototype.hasOwnProperty.call(hashToBeat, href)) {
        a.addEventListener('click', (e) => {
          e.preventDefault();
          if (window.history && window.history.replaceState) {
            window.history.replaceState(null, '', href);
          }
          routeHash(href, false);
        });
      }
    });

    syncLayoutMode();
    window.addEventListener('resize', syncLayoutMode, { passive: true });
    return { syncCinema: () => applyBeat(cinemaState.beat, true) };
  }

  // =========================================================================
  // 1. Adaptive Auto-Hiding Header, Theme Flip, Scroll-Spy & Mobile Drawer
  // =========================================================================
  function initNavigation() {
    const header = document.getElementById('site-header');
    const menuBtn = document.getElementById('mobile-menu-btn');
    const drawer = document.getElementById('mobile-drawer');
    const navLinks = Array.from(document.querySelectorAll('.nav-link[data-section]'));
    const themedSections = Array.from(document.querySelectorAll('[data-theme]'));
    const spySections = [
      { id: 'control', nav: 'control' },
      { id: 'manifesto', nav: 'control' },
      { id: 'pipeline', nav: 'control' },
      { id: 'missions', nav: 'missions' },
      { id: 'findings', nav: 'findings' },
      { id: 'labs', nav: 'labs' },
      { id: 'crew', nav: 'crew' },
    ]
      .map((item) => ({ el: document.getElementById(item.id), nav: item.nav }))
      .filter((item) => item.el);

    let lastY = window.scrollY;
    let isDrawerOpen = false;
    let headerFlipTimer = null;

    const syncHeaderAndNav = () => {
      const y = window.scrollY;
      const dy = y - lastY;
      lastY = y;

      if (isCinemaMode()) {
        const cfg = CINEMA_ACTS[cinemaState.activeAct] || CINEMA_ACTS[0];
        const darkTheme = cfg.theme === 'dark';
        if (headerFlipTimer) {
          clearTimeout(headerFlipTimer);
          headerFlipTimer = null;
        }
        if (header) {
          header.classList.toggle('is-at-top', cinemaState.beat === 0);
          header.classList.toggle('is-scrolled', cinemaState.beat !== 0);
          header.classList.remove('is-hidden');
          const delay = cinemaState.headerFlipDelay || 0;
          cinemaState.headerFlipDelay = 0;
          if (delay > 0 && header.classList.contains('is-dark') !== darkTheme) {
            headerFlipTimer = setTimeout(() => {
              headerFlipTimer = null;
              header.classList.toggle('is-dark', darkTheme);
            }, delay);
          } else {
            header.classList.toggle('is-dark', darkTheme);
          }
        }
        if (drawer) drawer.classList.toggle('is-dark', darkTheme);
        navLinks.forEach((link) => {
          link.classList.toggle('is-active', link.getAttribute('data-section') === cfg.nav);
        });
        return;
      }

      if (header) {
        header.classList.toggle('is-at-top', y < 24);
        header.classList.toggle('is-scrolled', y >= 24);

        // Theme probe at y = 56px from top of viewport
        let darkTheme = y < 40;
        const probeY = 56;
        for (let i = 0; i < themedSections.length; i += 1) {
          const r = themedSections[i].getBoundingClientRect();
          if (r.top <= probeY && r.bottom > probeY) {
            darkTheme = themedSections[i].getAttribute('data-theme') === 'dark';
            break;
          }
        }
        header.classList.toggle('is-dark', darkTheme);
        if (drawer) drawer.classList.toggle('is-dark', darkTheme);

        // Auto-hide on downward scroll, reveal on upward scroll, locked when drawer open
        if (isDrawerOpen || y <= 140) {
          header.classList.remove('is-hidden');
        } else if (dy > 6) {
          header.classList.add('is-hidden');
        } else if (dy < -4) {
          header.classList.remove('is-hidden');
        }
      }

      // Deterministic scroll-spy using viewport 38% probe line
      if (navLinks.length && spySections.length) {
        const navProbe = window.innerHeight * 0.38;
        let activeNav = 'control';
        for (let i = 0; i < spySections.length; i += 1) {
          const r = spySections[i].el.getBoundingClientRect();
          if (r.top <= navProbe && r.bottom > navProbe) {
            activeNav = spySections[i].nav;
            break;
          }
        }
        navLinks.forEach((link) => {
          link.classList.toggle('is-active', link.getAttribute('data-section') === activeNav);
        });
      }
    };

    syncHeaderAndNav();
    cinemaState.listeners.push(syncHeaderAndNav);
    window.addEventListener('scroll', syncHeaderAndNav, { passive: true });
    window.addEventListener('resize', syncHeaderAndNav, { passive: true });

    // Subtle desktop-only hover glyph-decode on nav links
    if (finePointer() && !prefersReducedMotion()) {
      const glyphs = '0123456789ABCDEF/·-';
      document.querySelectorAll('[data-decode]').forEach((el) => {
        const orig = el.textContent;
        let timer = null;
        el.addEventListener('mouseenter', () => {
          if (timer) clearInterval(timer);
          let step = 0;
          const total = 7;
          timer = setInterval(() => {
            step += 1;
            const reveal = Math.floor((step / total) * orig.length);
            let out = '';
            for (let i = 0; i < orig.length; i += 1) {
              if (orig[i] === ' ' || i < reveal) {
                out += orig[i];
              } else {
                out += glyphs[(i * 7 + step * 3) % glyphs.length];
              }
            }
            el.textContent = out;
            if (step >= total) {
              clearInterval(timer);
              timer = null;
              el.textContent = orig;
            }
          }, 26);
        });
        el.addEventListener('mouseleave', () => {
          if (timer) {
            clearInterval(timer);
            timer = null;
          }
          el.textContent = orig;
        });
      });
    }

    if (menuBtn && drawer) {
      const closeDrawer = () => {
        isDrawerOpen = false;
        drawer.hidden = true;
        menuBtn.setAttribute('aria-expanded', 'false');
        menuBtn.textContent = 'Menu';
        document.body.style.overflow = '';
        if (header) header.classList.remove('is-drawer-open');
        syncHeaderAndNav();
      };

      const openDrawer = () => {
        isDrawerOpen = true;
        drawer.hidden = false;
        menuBtn.setAttribute('aria-expanded', 'true');
        menuBtn.textContent = 'Close';
        document.body.style.overflow = 'hidden';
        if (header) {
          header.classList.add('is-drawer-open');
          header.classList.remove('is-hidden');
        }
        syncHeaderAndNav();
      };

      menuBtn.addEventListener('click', () => {
        if (drawer.hidden) openDrawer();
        else closeDrawer();
      });

      drawer.querySelectorAll('a').forEach((link) => link.addEventListener('click', closeDrawer));
      window.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && !drawer.hidden) closeDrawer();
      });
      window.addEventListener('resize', () => {
        if (window.innerWidth > 1099 && !drawer.hidden) closeDrawer();
      });
    }

    window.addEventListener('hashchange', () => {
      if (window.location.hash) cinemaState.routeHash(window.location.hash, false);
    });

    return { syncHeaderAndNav };
  }

  // =========================================================================
  // 2. Scroll Reveals, Findings Tabs, Physics Gauges & Formspree AJAX
  // =========================================================================
  function initReveals() {
    const revealEls = document.querySelectorAll('.reveal');
    if (!revealEls.length) return;
    if (!prefersReducedMotion() && 'IntersectionObserver' in window) {
      const obs = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              entry.target.classList.add('is-visible');
              obs.unobserve(entry.target);
            }
          });
        },
        { threshold: 0.06, rootMargin: '0px 0px -24px 0px' }
      );
      revealEls.forEach((el) => obs.observe(el));
    } else {
      revealEls.forEach((el) => el.classList.add('is-visible'));
    }
  }

  function initFindingsTabs(onTabChange) {
    const lists = Array.from(document.querySelectorAll('[role="tablist"].findings-tabs'));
    lists.forEach((list) => {
      const tabs = Array.from(list.querySelectorAll('[role="tab"]'));
      const ink = list.querySelector('.findings-tab-ink');
      if (ink) list.classList.add('has-ink');

      const moveInk = (tab) => {
        if (!ink || !tab) return;
        ink.style.width = `${tab.offsetWidth}px`;
        ink.style.transform = `translate3d(${tab.offsetLeft}px, 0, 0)`;
      };

      const progFill = document.getElementById('findings-progress-fill');
      const activate = (tab) => {
        if (!tab) return;
        const tabIdx = Number(tab.getAttribute('data-finding-tab') || tabs.indexOf(tab));
        runtimeState.findingsTab = tabIdx;
        if (progFill) progFill.style.transform = `scaleX(${((tabIdx + 1) / 3).toFixed(4)})`;
        tabs.forEach((t) => {
          const on = t === tab;
          t.classList.toggle('is-active', on);
          t.setAttribute('aria-selected', on ? 'true' : 'false');
          t.tabIndex = on ? 0 : -1;
          const panel = document.getElementById(t.getAttribute('aria-controls'));
          if (panel) {
            panel.hidden = !on;
            if (on) {
              panel.querySelectorAll('[data-telemetry-roll]').forEach((el) => {
                kineticApi.rollText(el, el.getAttribute('data-telemetry-roll'));
              });
              panel.querySelectorAll('.gauge-fill').forEach((g) => {
                g.classList.remove('is-filled');
                requestAnimationFrame(() => g.classList.add('is-filled'));
              });
              panel.querySelectorAll('[data-stagger-group]').forEach((grp) => {
                grp.classList.remove('is-stagger-in');
                void grp.offsetWidth;
                requestAnimationFrame(() => grp.classList.add('is-stagger-in'));
              });
            }
          }
        });
        moveInk(tab);
        if (typeof onTabChange === 'function') onTabChange(tabIdx);
      };

      const initialActive = tabs.find((t) => t.classList.contains('is-active')) || tabs[0];
      requestAnimationFrame(() => moveInk(initialActive));
      cinemaState.listeners.push(() => {
        if (isCinemaMode()) {
          const targetTab = tabs[clamp(cinemaState.findTarget || 0, 0, tabs.length - 1)] || tabs[0];
          if (targetTab && !targetTab.classList.contains('is-active')) {
            activate(targetTab);
          } else if (cinemaState.activeAct === 4) {
            if (progFill) progFill.style.transform = `scaleX(${(((cinemaState.findTarget || 0) + 1) / 3).toFixed(4)})`;
            moveInk(targetTab);
          }
        } else if (cinemaState.activeAct === 4) {
          const cur = tabs.find((t) => t.classList.contains('is-active')) || tabs[0];
          moveInk(cur);
        }
      });
      window.addEventListener('resize', () => {
        const cur = tabs.find((t) => t.classList.contains('is-active')) || tabs[0];
        moveInk(cur);
      }, { passive: true });

      tabs.forEach((tab, idx) => {
        tab.addEventListener('click', () => {
          if (isCinemaMode()) {
            cinemaState.goToBeat(10 + idx);
          } else {
            activate(tab);
          }
        });
        tab.addEventListener('keydown', (e) => {
          let nextIdx = null;
          if (e.key === 'ArrowRight') nextIdx = (idx + 1) % tabs.length;
          else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + tabs.length) % tabs.length;
          else if (e.key === 'Home') nextIdx = 0;
          else if (e.key === 'End') nextIdx = tabs.length - 1;
          if (nextIdx !== null) {
            e.preventDefault();
            tabs[nextIdx].click();
            tabs[nextIdx].focus({ preventScroll: true });
          }
        });
      });
    });
  }

  function initPhysicsGauges() {
    const containers = Array.from(document.querySelectorAll('.screening-envelope, .findings-tabpanel'));
    if (!containers.length) return;
    const fillGroup = (box) => {
      const fills = Array.from(box.querySelectorAll('.gauge-fill'));
      fills.forEach((fill, idx) => {
        fill.style.transitionDelay = `${idx * 70}ms`;
        fill.classList.add('is-filled');
      });
    };
    if (prefersReducedMotion() || !('IntersectionObserver' in window)) {
      containers.forEach(fillGroup);
      return;
    }
    const obs = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            fillGroup(entry.target);
            obs.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.08 }
    );
    containers.forEach((c) => obs.observe(c));
  }

  function initForms() {
    document.querySelectorAll('form[data-ajax-form]').forEach((form) => {
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const btn = form.querySelector('button[type="submit"]');
        const okMsg = form.parentElement ? form.parentElement.querySelector('[data-form-ok]') : null;
        const errMsg = form.parentElement ? form.parentElement.querySelector('[data-form-err]') : null;
        const origLabel = btn ? btn.textContent : 'Send';
        if (okMsg) okMsg.hidden = true;
        if (errMsg) errMsg.hidden = true;
        if (btn) {
          btn.disabled = true;
          btn.textContent = 'Sending...';
        }
        try {
          const resp = await fetch(form.action, {
            method: 'POST',
            body: new FormData(form),
            headers: { Accept: 'application/json' },
          });
          if (resp.ok) {
            form.reset();
            if (okMsg) okMsg.hidden = false;
          } else if (errMsg) {
            errMsg.hidden = false;
          }
        } catch (_) {
          if (errMsg) errMsg.hidden = false;
        } finally {
          if (btn) {
            btn.disabled = false;
            btn.textContent = origLabel;
          }
        }
      });
    });
  }

  // =========================================================================
  // 3. ACT 00 — Unboxed Obsidian WebGL 3D Discovery Horizon + 900-Point Field
  // =========================================================================
  function initHeroHorizon() {
    const act = document.getElementById('control');
    const stage = document.getElementById('obs-hero-stage');
    const glCanvas = document.getElementById('hero-horizon-gl');
    const ptCanvas = document.getElementById('hero-field-pts');
    const copyEl = document.getElementById('obs-hero-copy');
    const bridgeEl = document.getElementById('obs-hero-bridge');
    const cueEl = document.getElementById('obs-scroll-cue');
    const depthValEl = document.getElementById('hero-depth-val');
    const telemetryEl = stage ? stage.querySelector('.hero-telemetry') : null;
    if (!act || !stage || !glCanvas || !ptCanvas) return null;

    const pctx = ptCanvas.getContext('2d');
    let gl = null;
    let uniforms = null;
    let renderScale = window.innerWidth <= 960 ? 0.86 : 0.88;
    let lastAllocW = 0;

    // Compile custom WebGL 1.0 fragment shader
    try {
      gl = glCanvas.getContext('webgl', {
        antialias: false,
        alpha: false,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: true,
      });
    } catch (_) {
      gl = null;
    }

    if (gl) {
      const vsSrc = `
        attribute vec2 aPos;
        void main() {
          gl_Position = vec4(aPos, 0.0, 1.0);
        }
      `;
      const fsSrc = `
        precision highp float;
        uniform vec2 uRes;
        uniform float uTime;
        uniform float uProg;
        uniform vec2 uMouse;
        uniform float uNarrow;

        float hash12(vec2 p) {
          vec3 p3 = fract(vec3(p.xyx) * 0.1031);
          p3 += dot(p3, p3.yzx + 33.33);
          return fract((p3.x + p3.y) * p3.z);
        }

        float noise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          float a = hash12(i);
          float b = hash12(i + vec2(1.0, 0.0));
          float c = hash12(i + vec2(0.0, 1.0));
          float d = hash12(i + vec2(1.0, 1.0));
          return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
        }

        float fbm(vec2 p) {
          float v = 0.0;
          float a = 0.5;
          mat2 m = mat2(0.80, -0.60, 0.60, 0.80);
          for (int i = 0; i < 4; i++) {
            v += a * noise(p);
            p = m * p * 2.04 + vec2(1.7, 9.2);
            a *= 0.5;
          }
          return v;
        }

        mat2 rot2(float a) {
          float c = cos(a), s = sin(a);
          return mat2(c, -s, s, c);
        }

        void main() {
          vec2 uv = (gl_FragCoord.xy - 0.5 * uRes) / min(uRes.x, uRes.y);
          float prog = smoothstep(0.0, 1.0, uProg);

          // Center glides from right-offset (desktop) or upper-third (mobile) into dead-center (0, 0) so text sits right inside the circle
          vec2 startCenter = mix(vec2(0.30, 0.01), vec2(0.0, 0.42), uNarrow);
          vec2 endCenter = vec2(0.0, 0.0);
          float centerT = mix(smoothstep(0.0, 0.46, prog), smoothstep(0.02, 0.36, prog), uNarrow);
          vec2 center = mix(startCenter, endCenter, centerT) + uMouse * 0.038 * (1.0 - smoothstep(0.65, 0.95, prog));

          // Deep portal dive: frame the text cleanly inside the centered circle, then zoom ALL THE WAY THROUGH past all 4 corners into pure obsidian
          float deskZoom = mix(1.02, 0.072, pow(prog, 1.55));
          float mobOpen = mix(1.24, 0.63, smoothstep(0.0, 0.38, prog));
          float mobDive = mix(mobOpen, 0.055, pow(smoothstep(0.56, 0.91, prog), 1.42));
          float zoom = mix(deskZoom, mobDive, uNarrow);
          vec2 q = (uv - center) * zoom;
          float r = length(q);
          float ang = atan(q.y, q.x);

          // Pure obsidian central dark aperture expanding cleanly past viewport borders
          float rHole = mix(mix(0.225, 0.20, uNarrow), 0.295, prog);
          float apertureMask = smoothstep(rHole - 0.008, rHole + 0.010, r);

          // 1. Razor-sharp primary Fresnel photon ring around aperture
          float ringDist = abs(r - rHole);
          float photonRim = exp(-pow(ringDist / 0.0095, 2.0)) * 1.18;
          float innerGlow = exp(-pow((r - (rHole + 0.018)) / 0.048, 2.0)) * 0.36 * apertureMask;

          // 2. Sculpted tilted equatorial laminated signal disk (monochrome silver-graphite)
          vec2 dq = rot2(-0.19 + uMouse.x * 0.06) * q;
          vec2 diskCoord = vec2(dq.x, dq.y * 3.85);
          float dr = length(diskCoord);
          float dang = atan(diskCoord.y, diskCoord.x);

          // Procedural swirling filaments along concentric bands
          float swirl = fbm(vec2(dr * 9.5 - uTime * 0.14, dang * 2.0 + dr * 3.4 - uTime * 0.22));
          float fineBands = 0.5 + 0.5 * sin(dr * 46.0 - uTime * 0.7 + swirl * 4.2);
          float diskEnvelope = smoothstep(rHole * 0.96, rHole * 1.24, dr) * exp(-max(0.0, dr - rHole * 1.15) * 3.05);
          // Front of disk crosses slightly over lower edge; back masked by dark sphere
          float frontBand = smoothstep(-0.08, 0.04, -dq.y) * smoothstep(rHole * 0.78, rHole * 1.02, dr);
          float diskMask = max(apertureMask, frontBand * 0.72);
          float diskLum = diskEnvelope * (0.48 + 0.52 * fineBands) * (0.62 + 0.55 * swirl) * diskMask;

          // 3. Gravitationally lensed overhead & underside thin silver halo arcs
          float haloR = rHole * 1.26 + 0.028 * sin(ang * 2.0 + uTime * 0.18);
          float haloArc = exp(-pow((r - haloR) / 0.024, 2.0)) * (0.28 + 0.35 * pow(abs(sin(ang)), 1.6)) * apertureMask;
          float outerRipple = exp(-pow((r - rHole * 1.62) / 0.055, 2.0)) * 0.16 * (0.5 + 0.5 * sin(ang * 3.0 - uTime * 0.25)) * apertureMask;

          // Combine crisp monochrome luminance
          float lum = photonRim + innerGlow + diskLum * 0.92 + haloArc + outerRipple;

          // Subtle Doppler asymmetry (brighter left/upper-right edge like real optical lensing)
          float asym = 0.82 + 0.26 * smoothstep(-0.5, 0.6, cos(ang - 0.65));
          lum *= asym;

          // Protective obsidian falloff behind left-aligned hero typography at scroll = 0
          float leftGuard = mix(smoothstep(-0.74, -0.02, uv.x), 1.0, smoothstep(0.15, 0.65, prog));
          leftGuard = mix(leftGuard, 1.0, uNarrow);
          lum *= mix(0.28, 1.0, leftGuard);

          // Pure monochrome silver-white + crisp specular rim glint
          vec3 baseCol = vec3(0.0196, 0.0235, 0.0314); // #050608
          vec3 silver = vec3(0.94, 0.945, 0.955);
          vec3 specGlint = vec3(0.99, 0.992, 1.0);
          float glintMask = exp(-pow(ringDist / 0.018, 2.0)) * smoothstep(0.15, 0.95, cos(ang - 0.78)) * 0.20;

          vec3 col = baseCol + silver * lum + specGlint * glintMask;

          // Crisp soft tonemap + subtle monochrome anti-banding grain
          col = col / (1.0 + col * 0.38);
          float grain = (hash12(gl_FragCoord.xy + fract(uTime) * 67.0) - 0.5) * 0.022;
          col += grain;

          gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
        }
      `;

      const compile = (type, src) => {
        const s = gl.createShader(type);
        gl.shaderSource(s, src);
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
          gl.deleteShader(s);
          return null;
        }
        return s;
      };

      const vs = compile(gl.VERTEX_SHADER, vsSrc);
      const fs = compile(gl.FRAGMENT_SHADER, fsSrc);
      if (vs && fs) {
        const prog = gl.createProgram();
        gl.attachShader(prog, vs);
        gl.attachShader(prog, fs);
        gl.linkProgram(prog);
        if (gl.getProgramParameter(prog, gl.LINK_STATUS)) {
          gl.useProgram(prog);
          const buf = gl.createBuffer();
          gl.bindBuffer(gl.ARRAY_BUFFER, buf);
          gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
          const loc = gl.getAttribLocation(prog, 'aPos');
          gl.enableVertexAttribArray(loc);
          gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
          uniforms = {
            uRes: gl.getUniformLocation(prog, 'uRes'),
            uTime: gl.getUniformLocation(prog, 'uTime'),
            uProg: gl.getUniformLocation(prog, 'uProg'),
            uMouse: gl.getUniformLocation(prog, 'uMouse'),
            uNarrow: gl.getUniformLocation(prog, 'uNarrow'),
          };
          runtimeState.webglActive = true;
        }
      }
    }

    // 900 deterministic 3D-projected orbital discovery particles (6 brightness buckets)
    const PT_COUNT = 900;
    let seed = 13379;
    const rnd = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    const pts = [];
    for (let i = 0; i < PT_COUNT; i += 1) {
      const band = i < 620;
      const radius = band ? 0.27 + Math.pow(rnd(), 1.45) * 0.56 : 0.30 + rnd() * 0.72;
      const angle = rnd() * Math.PI * 2;
      const speed = (0.045 + (0.14 / (radius + 0.25))) * (i % 19 === 0 ? -0.5 : 1.0);
      const ySpread = band ? (rnd() - 0.5) * 0.085 : (rnd() - 0.5) * 0.52;
      const size = band ? 0.75 + rnd() * 1.15 : 0.65 + rnd() * 1.0;
      pts.push({ radius, angle, speed, ySpread, size, cyan: i % 31 === 0 });
    }
    const bucketStyles = [
      'rgba(245,245,243,0.12)',
      'rgba(245,245,243,0.22)',
      'rgba(245,245,243,0.36)',
      'rgba(245,245,243,0.54)',
      'rgba(245,245,243,0.76)',
      'rgba(255,255,255,0.95)',
    ];

    let viewW = 1440;
    let viewH = 900;
    let drawFrame = null;
    const sizeCanvases = (force = false) => {
      const rect = stage.getBoundingClientRect();
      const nw = Math.max(300, Math.round(rect.width));
      const nh = Math.max(400, Math.round(rect.height));
      if (!force && Math.abs(nw - lastAllocW) <= 1 && Math.abs(nh - viewH) <= 1) return;
      lastAllocW = nw;
      viewW = nw;
      viewH = nh;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      ptCanvas.width = Math.round(nw * dpr);
      ptCanvas.height = Math.round(nh * dpr);
      if (pctx) pctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      glCanvas.width = Math.max(240, Math.round(nw * renderScale * dpr));
      glCanvas.height = Math.max(240, Math.round(nh * renderScale * dpr));
      if (gl) gl.viewport(0, 0, glCanvas.width, glCanvas.height);

      // Synchronous immediate redraw so iOS Safari toolbar collapse maintains 1:1 circular aspect with 0 blank frames
      if (typeof drawFrame === 'function' && runtimeState.heroFrames > 0) {
        drawFrame(0, true);
      }
    };
    sizeCanvases(true);

    window.addEventListener('resize', () => sizeCanvases(false), { passive: true });
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', () => sizeCanvases(false), { passive: true });
    }
    if ('ResizeObserver' in window) {
      const stageRO = new ResizeObserver(() => sizeCanvases(false));
      stageRO.observe(stage);
    }
    window.addEventListener('orientationchange', () => setTimeout(() => sizeCanvases(true), 120));

    let mouseTX = 0;
    let mouseTY = 0;
    let mouseX = 0;
    let mouseY = 0;
    if (finePointer()) {
      window.addEventListener(
        'pointermove',
        (e) => {
          mouseTX = (e.clientX / Math.max(window.innerWidth, 1) - 0.5) * 2;
          mouseTY = -(e.clientY / Math.max(window.innerHeight, 1) - 0.5) * 2;
        },
        { passive: true }
      );
    }

    const computeScrollProgress = () => {
      if (runtimeState.heroOverride !== null) return clamp(runtimeState.heroOverride, 0, 1);
      if (isCinemaMode()) return cinemaState.heroTarget;
      if (window.innerWidth <= 960 && !isMobileSticky()) return 0;
      const r = act.getBoundingClientRect();
      const stgH = stage.getBoundingClientRect().height || window.innerHeight;
      const total = Math.max(1, r.height - stgH);
      return clamp(-r.top / total, 0, 1);
    };

    const updateDOMCopy = (prog) => {
      const mobile = window.innerWidth <= 960;
      if (depthValEl) {
        const mult = (1.0 + prog * 4.5).toFixed(2);
        depthValEl.textContent = `${mult}\u00D7`;
      }
      if (mobile && !isCinemaMode() && !isMobileSticky()) {
        stage.style.setProperty('--hero-copy-fade', '1');
        if (copyEl) {
          copyEl.style.opacity = '1';
          copyEl.style.transform = 'none';
          copyEl.style.pointerEvents = 'auto';
        }
        if (bridgeEl) bridgeEl.style.opacity = '0';
        if (telemetryEl) telemetryEl.style.opacity = '1';
        return;
      }
      if (mobile) {
        const fade = 1 - smoothstep(0.03, 0.25, prog);
        stage.style.setProperty('--hero-copy-fade', fade.toFixed(3));
        if (copyEl) {
          copyEl.style.opacity = fade.toFixed(3);
          copyEl.style.transform = `translate3d(0, ${(-prog * 28).toFixed(1)}px, 0)`;
          copyEl.style.pointerEvents = fade > 0.15 ? 'auto' : 'none';
        }
        if (bridgeEl) {
          const bin = smoothstep(0.26, 0.38, prog) * (1 - smoothstep(0.58, 0.70, prog));
          const lift = 12 * (1 - smoothstep(0.26, 0.38, prog));
          const flyScale = 1 + 0.06 * smoothstep(0.56, 0.71, prog);
          bridgeEl.style.opacity = bin.toFixed(3);
          bridgeEl.style.transform = `translate3d(0, ${lift.toFixed(1)}px, 0) scale(${flyScale.toFixed(3)})`;
        }
        if (telemetryEl) {
          telemetryEl.style.opacity = (1 - smoothstep(0.70, 0.88, prog)).toFixed(3);
        }
        return;
      }
      stage.style.setProperty('--hero-copy-fade', '1');
      if (telemetryEl) telemetryEl.style.opacity = '1';
      if (copyEl) {
        const fade = 1 - smoothstep(0.05, 0.34, prog);
        copyEl.style.opacity = fade.toFixed(3);
        copyEl.style.transform = `translate3d(0, ${(-prog * 38).toFixed(1)}px, 0)`;
        copyEl.style.pointerEvents = fade > 0.15 ? 'auto' : 'none';
      }
      if (bridgeEl) {
        const bin = smoothstep(0.30, 0.44, prog) * (1 - smoothstep(0.72, 0.86, prog));
        bridgeEl.style.opacity = bin.toFixed(3);
        bridgeEl.style.transform = `translate3d(0, ${(14 * (1 - smoothstep(0.30, 0.44, prog))).toFixed(1)}px, 0)`;
      }
      if (cueEl) {
        cueEl.style.opacity = (1 - smoothstep(0.0, 0.12, prog)).toFixed(3);
      }
    };

    let simTime = 0;
    let smoothProg = 0;
    let inView = true;
    let rafId = null;
    let lastNow = performance.now();

    drawFrame = (dt, immediate = false) => {
      runtimeState.heroFrames += 1;
      const targetProg = computeScrollProgress();
      runtimeState.heroProgress = targetProg;
      smoothProg = immediate ? targetProg : lerp(smoothProg, targetProg, Math.min(1, dt * 8.5));
      mouseX = lerp(mouseX, mouseTX, Math.min(1, dt * 5.0));
      mouseY = lerp(mouseY, mouseTY, Math.min(1, dt * 5.0));
      if (!prefersReducedMotion()) simTime += dt;

      const narrow = window.innerWidth <= 960 ? 1.0 : 0.0;
      updateDOMCopy(smoothProg);

      // 1. Render WebGL Discovery Horizon shader
      if (gl && uniforms) {
        gl.uniform2f(uniforms.uRes, glCanvas.width, glCanvas.height);
        gl.uniform1f(uniforms.uTime, simTime);
        gl.uniform1f(uniforms.uProg, smoothProg);
        gl.uniform2f(uniforms.uMouse, mouseX, mouseY);
        gl.uniform1f(uniforms.uNarrow, narrow);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }

      // 2. Render 900 crisp 3D orbital discovery particles + subtle trajectory arcs
      if (pctx) {
        pctx.clearRect(0, 0, viewW, viewH);
        const minDim = Math.min(viewW, viewH);
        const progE = smoothstep(0, 1, smoothProg);
        const portalFade = 1 - smoothstep(0.70, 0.89, progE);
        if (portalFade > 0.01) {
        pctx.save();
        pctx.globalAlpha = portalFade;
        const centerT = narrow > 0.5 ? smoothstep(0.02, 0.36, progE) : smoothstep(0, 0.46, progE);
        const cxUV = lerp(narrow > 0.5 ? 0.0 : 0.30, 0.0, centerT) + mouseX * 0.038 * portalFade;
        const cyUV = lerp(narrow > 0.5 ? 0.42 : 0.01, 0.0, centerT) + mouseY * 0.038 * portalFade;
        const cx = viewW * 0.5 + cxUV * minDim;
        const cy = viewH * 0.5 - cyUV * minDim;
        const deskZoom = lerp(1.02, 0.072, Math.pow(progE, 1.55));
        const mobOpen = lerp(1.24, 0.63, smoothstep(0.0, 0.38, progE));
        const mobDive = lerp(mobOpen, 0.055, Math.pow(smoothstep(0.56, 0.91, progE), 1.42));
        const zoom = narrow > 0.5 ? mobDive : deskZoom;
        const unit = minDim / zoom;
        const rHolePx = lerp(narrow > 0.5 ? 0.20 : 0.225, 0.295, progE) * unit;
        const mobileBridgeActive = narrow > 0.5 && progE > 0.23 && progE < 0.74;

        // Subtle elliptical orbital guide arcs
        pctx.save();
        pctx.translate(cx, cy);
        pctx.rotate(-0.19 + mouseX * 0.05);
        pctx.strokeStyle = 'rgba(245, 245, 243, 0.09)';
        pctx.lineWidth = 1;
        [0.40, 0.58, 0.78].forEach((mult, idx) => {
          pctx.beginPath();
          pctx.ellipse(0, 0, mult * unit, mult * unit * (0.25 + idx * 0.035), 0, 0, Math.PI * 2);
          pctx.stroke();
        });
        pctx.restore();

        // Batch 900 3D particles into 6 brightness buckets
        const buckets = [[], [], [], [], [], []];
        const cyanPts = [];
        const tiltCos = Math.cos(-0.19 + mouseX * 0.06);
        const tiltSin = Math.sin(-0.19 + mouseX * 0.06);

        for (let i = 0; i < PT_COUNT; i += 1) {
          const pt = pts[i];
          const a = pt.angle + simTime * pt.speed;
          const pull = 1 - progE * 0.12;
          const r3 = pt.radius * pull;
          const x3 = Math.cos(a) * r3;
          const z3 = Math.sin(a) * r3;
          const y3 = pt.ySpread + Math.sin(a * 2.0 + i) * 0.015;

          const rx = x3;
          const ry = y3 * 0.92 + z3 * 0.255;
          const tx = rx * tiltCos - ry * tiltSin;
          const ty = rx * tiltSin + ry * tiltCos;

          const sx = cx + tx * unit;
          const sy = cy - ty * unit;
          if (sx < -4 || sx > viewW + 4 || sy < -4 || sy > viewH + 4) continue;
          if (narrow > 0.5 && sx > viewW - 175 && sy < 148) continue;

          // Keep central dark aperture crisp for centered bridge text
          const distCenter = Math.hypot(sx - cx, sy - cy);
          if (distCenter < rHolePx * 0.94 && z3 < 0) continue;
          if (mobileBridgeActive && Math.abs(sx - cx) < 130 && Math.abs(sy - cy) < 88) continue;

          // Depth + left-copy guard
          const depth = clamp((z3 + 0.85) / 1.7, 0, 1);
          const leftFade = narrow > 0.5 ? 1 : lerp(smoothstep(viewW * 0.05, viewW * 0.48, sx), 1, smoothstep(0.15, 0.6, progE));
          const bIdx = clamp(Math.floor(depth * leftFade * 5.99), 0, 5);
          const pr = pt.size * (0.7 + depth * 0.65);

          if (pt.cyan && leftFade > 0.45) {
            cyanPts.push(sx, sy, pr * 1.15);
          } else {
            buckets[bIdx].push(sx, sy, pr);
          }
        }

        for (let b = 0; b < 6; b += 1) {
          const arr = buckets[b];
          if (!arr.length) continue;
          pctx.fillStyle = bucketStyles[b];
          pctx.beginPath();
          for (let k = 0; k < arr.length; k += 3) {
            pctx.moveTo(arr[k] + arr[k + 2], arr[k + 1]);
            pctx.arc(arr[k], arr[k + 1], arr[k + 2], 0, Math.PI * 2);
          }
          pctx.fill();
        }
        if (cyanPts.length) {
          pctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
          pctx.beginPath();
          for (let k = 0; k < cyanPts.length; k += 3) {
            pctx.moveTo(cyanPts[k] + cyanPts[k + 2], cyanPts[k + 1]);
            pctx.arc(cyanPts[k], cyanPts[k + 1], cyanPts[k + 2], 0, Math.PI * 2);
          }
          pctx.fill();
        }
        pctx.restore();
        }
      }
    };

    const isActVisible = () => (isCinemaMode() ? cinemaState.actVisible[0] : inView);

    const tick = (now) => {
      rafId = null;
      if (!isActVisible() || document.hidden) return;
      const dt = clamp((now - lastNow) / 1000, 0.001, 0.05);
      lastNow = now;
      drawFrame(dt, false);
      if (!prefersReducedMotion()) {
        rafId = requestAnimationFrame(tick);
      }
    };

    const start = () => {
      if (rafId !== null || !isActVisible() || document.hidden) return;
      lastNow = performance.now();
      if (prefersReducedMotion()) {
        drawFrame(0.016, true);
      } else {
        rafId = requestAnimationFrame(tick);
      }
    };

    cinemaState.listeners.push(() => {
      if (cinemaState.actVisible[0]) start();
    });

    if ('IntersectionObserver' in window) {
      new IntersectionObserver(
        (entries) => {
          inView = entries[0].isIntersecting;
          if (inView) start();
        },
        { threshold: 0.01 }
      ).observe(act);
    }
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && inView) start();
    });
    window.addEventListener(
      'scroll',
      () => {
        if (prefersReducedMotion() && inView) drawFrame(0.016, true);
      },
      { passive: true }
    );

    drawFrame(0.016, true);
    start();

    return {
      forceProgress: (p) => {
        runtimeState.heroOverride = p;
        drawFrame(0.016, true);
      },
      clearOverride: () => {
        runtimeState.heroOverride = null;
        drawFrame(0.016, true);
      },
    };
  }

  // =========================================================================
  // 4. ACT 01 — Dynamic Continuous Manifesto Word Wave
  // =========================================================================
  function initManifestoReveal() {
    const band = document.getElementById('manifesto');
    const textEl = document.getElementById('manifesto-text');
    const progFill = document.getElementById('manifesto-progress-fill');
    if (!band || !textEl) return;

    const raw = textEl.textContent.trim().replace(/\s+/g, ' ');
    const words = raw.split(' ');
    textEl.textContent = '';
    const spans = words.map((w) => {
      const sp = document.createElement('span');
      sp.className = 'manifesto-word';
      sp.textContent = w;
      textEl.appendChild(sp);
      return sp;
    });

    let manifestoAnimRaf = null;
    let manifestoCinemaProg = 0;

    const applyWordsProg = (prog) => {
      if (progFill) progFill.style.transform = `scaleX(${prog.toFixed(4)})`;
      const n = spans.length;
      const windowSpan = 4.6;
      const head = prog * (n + windowSpan);
      for (let i = 0; i < n; i += 1) {
        const w = smoothstep(0, 1, clamp((head - i) / windowSpan, 0, 1));
        const op = 0.14 + 0.86 * w;
        const ty = (1 - w) * 10;
        const bl = (1 - w) * 1.8;
        spans[i].style.opacity = op.toFixed(3);
        spans[i].style.transform = `translate3d(0, ${ty.toFixed(2)}px, 0)`;
        spans[i].style.filter = bl > 0.05 ? `blur(${bl.toFixed(2)}px)` : 'none';
      }
    };

    const syncWords = () => {
      if (prefersReducedMotion()) {
        spans.forEach((s) => {
          s.style.opacity = '1';
          s.style.transform = 'none';
          s.style.filter = 'none';
        });
        if (progFill) progFill.style.transform = 'scaleX(1)';
        return;
      }

      if (isCinemaMode()) {
        if (cinemaState.activeAct === 1) {
          if (manifestoAnimRaf) cancelAnimationFrame(manifestoAnimRaf);
          const t0 = cinemaState.actEnteredAt[1] || performance.now();
          const stepAnim = (now) => {
            manifestoAnimRaf = null;
            if (!isCinemaMode() || cinemaState.activeAct !== 1) return;
            const p = clamp((now - t0) / 600, 0, 1);
            manifestoCinemaProg = smoothstep(0, 1, p);
            applyWordsProg(manifestoCinemaProg);
            if (p < 1) manifestoAnimRaf = requestAnimationFrame(stepAnim);
          };
          manifestoAnimRaf = requestAnimationFrame(stepAnim);
        } else if (cinemaState.activeAct < 1) {
          manifestoCinemaProg = 0;
          applyWordsProg(0);
        } else {
          manifestoCinemaProg = 1;
          applyWordsProg(1);
        }
        return;
      }

      const r = band.getBoundingClientRect();
      const vh = window.innerHeight || 900;
      if (isMobileSticky()) {
        const stickySpan = Math.max(1, r.height - vh);
        const prog = clamp((-r.top + vh * 0.44) / (stickySpan * 0.86 + vh * 0.34), 0, 1);
        applyWordsProg(prog);
        return;
      }
      const prog = clamp((vh * 0.94 - r.top) / Math.max(1, r.height * 0.42 + vh * 0.14), 0, 1);
      applyWordsProg(prog);
    };

    syncWords();
    cinemaState.listeners.push(syncWords);
    window.addEventListener('scroll', syncWords, { passive: true });
    window.addEventListener('resize', syncWords, { passive: true });
  }

  // =========================================================================
  // 4B. ACT 01 — Live Continuous 3D Perspective Field & Optical Scan Beam
  // =========================================================================
  function initManifestoField() {
    const band = document.getElementById('manifesto');
    const canvas = document.getElementById('manifesto-field-canvas');
    if (!band || !canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let cw = 1440;
    let ch = 900;
    const syncSize = () => {
      const r = canvas.parentElement.getBoundingClientRect();
      cw = Math.max(300, Math.round(r.width));
      ch = Math.max(360, Math.round(r.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(cw * dpr);
      canvas.height = Math.round(ch * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    syncSize();
    if ('ResizeObserver' in window) {
      new ResizeObserver(syncSize).observe(canvas.parentElement);
    } else {
      window.addEventListener('resize', syncSize, { passive: true });
    }

    let seed = 41209;
    const rnd = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    const dust = [];
    for (let i = 0; i < 160; i += 1) {
      dust.push({
        x: rnd(),
        y: rnd(),
        vx: (rnd() - 0.5) * 0.012,
        vy: -0.008 - rnd() * 0.016,
        sz: 0.9 + rnd() * 1.6,
        alpha: 0.16 + rnd() * 0.44,
        cyan: i % 11 === 0,
      });
    }

    let simT = 0;
    let inView = false;
    let rafId = null;
    let lastNow = performance.now();

    const draw = (dt) => {
      runtimeState.manifestoFrames += 1;
      if (!prefersReducedMotion()) simT += dt;
      ctx.clearRect(0, 0, cw, ch);

      const horizonY = ch * 0.44;
      const vpX = cw * 0.52 + Math.sin(simT * 0.18) * (cw * 0.04);

      // 1. Continuous 3D perspective architectural floor plane drifting toward viewer
      ctx.save();
      const rows = 14;
      const scrollZ = (simT * 0.34) % 1;
      for (let i = 0; i < rows; i += 1) {
        const t = (i + scrollZ) / rows;
        const depth = Math.pow(t, 2.2);
        const y = horizonY + depth * (ch - horizonY);
        const a = clamp(depth * 0.30, 0.015, 0.28);
        ctx.strokeStyle = `rgba(245, 245, 243, ${a.toFixed(3)})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(cw, y);
        ctx.stroke();
      }

      const cols = 18;
      for (let c = -cols; c <= cols; c += 1) {
        const xBottom = vpX + c * (cw * 0.125);
        const distNorm = Math.abs(c) / cols;
        const a = (1 - distNorm * 0.68) * 0.19;
        ctx.strokeStyle = `rgba(245, 245, 243, ${a.toFixed(3)})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(vpX, horizonY);
        ctx.lineTo(xBottom, ch + 40);
        ctx.stroke();
      }
      ctx.restore();

      // 2. Smooth sweeping optical discovery scan beam across the dark field (pure monochrome)
      const scanX = ((simT * 0.14) % 1.32 - 0.16) * cw;
      const beamGrad = ctx.createLinearGradient(scanX - 180, 0, scanX + 180, 0);
      beamGrad.addColorStop(0, 'rgba(245, 245, 243, 0)');
      beamGrad.addColorStop(0.45, 'rgba(245, 245, 243, 0.045)');
      beamGrad.addColorStop(0.50, 'rgba(255, 255, 255, 0.145)');
      beamGrad.addColorStop(0.55, 'rgba(245, 245, 243, 0.045)');
      beamGrad.addColorStop(1, 'rgba(245, 245, 243, 0)');
      ctx.fillStyle = beamGrad;
      ctx.fillRect(scanX - 180, 0, 360, ch);

      // Razor-thin silver-white vertical optical telemetry hairline inside sweep
      ctx.strokeStyle = 'rgba(245, 245, 243, 0.28)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(scanX, 0);
      ctx.lineTo(scanX, ch);
      ctx.stroke();

      // Subtle horizon pulse line
      const hGrad = ctx.createLinearGradient(0, horizonY, cw, horizonY);
      hGrad.addColorStop(0, 'rgba(245, 245, 243, 0)');
      hGrad.addColorStop(0.30, 'rgba(245, 245, 243, 0.20)');
      hGrad.addColorStop(0.52, 'rgba(255, 255, 255, 0.42)');
      hGrad.addColorStop(0.75, 'rgba(245, 245, 243, 0.18)');
      hGrad.addColorStop(1, 'rgba(245, 245, 243, 0)');
      ctx.strokeStyle = hGrad;
      ctx.lineWidth = 1.15;
      ctx.beginPath();
      ctx.moveTo(0, horizonY);
      ctx.lineTo(cw, horizonY);
      ctx.stroke();

      // 3. Continuously drifting discovery particles (illuminated when near scan beam, suppressed behind manifesto letters)
      const textEl = document.getElementById('manifesto-text');
      let tx0 = -1, ty0 = -1, tx1 = -1, ty1 = -1;
      if (textEl) {
        const cr = canvas.getBoundingClientRect();
        const tr = textEl.getBoundingClientRect();
        tx0 = tr.left - cr.left - 14;
        ty0 = tr.top - cr.top - 26;
        tx1 = tr.right - cr.left + 14;
        ty1 = tr.bottom - cr.top + 14;
      }
      for (let i = 0; i < dust.length; i += 1) {
        const d = dust[i];
        let px = ((d.x + simT * d.vx) % 1 + 1) % 1;
        let py = ((d.y + simT * d.vy) % 1 + 1) % 1;
        const sx = px * cw;
        const sy = py * ch;
        const inText = sx >= tx0 && sx <= tx1 && sy >= ty0 && sy <= ty1;
        if (inText && cw <= 960) continue;
        const nearBeam = Math.exp(-Math.pow((sx - scanX) / 140, 2));
        const alpha = clamp((d.alpha + nearBeam * 0.42) * (inText ? 0.22 : 1), 0, 0.95);
        ctx.fillStyle = d.cyan || nearBeam > 0.55
          ? `rgba(255, 255, 255, ${alpha.toFixed(3)})`
          : `rgba(245, 245, 243, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(sx, sy, d.sz * (1 + nearBeam * 0.45), 0, Math.PI * 2);
        ctx.fill();
      }

      // Soft obsidian vignette protecting left/center manifesto copy contrast
      const vig = ctx.createRadialGradient(cw * 0.40, ch * 0.46, cw * 0.08, cw * 0.50, ch * 0.50, cw * 0.76);
      vig.addColorStop(0, cw <= 960 ? 'rgba(5, 6, 8, 0.72)' : 'rgba(5, 6, 8, 0.44)');
      vig.addColorStop(0.65, cw <= 960 ? 'rgba(5, 6, 8, 0.34)' : 'rgba(5, 6, 8, 0.14)');
      vig.addColorStop(1, 'rgba(5, 6, 8, 0.78)');
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, cw, ch);
    };

    const isActVisible = () => (isCinemaMode() ? cinemaState.actVisible[1] : inView);

    const tick = (now) => {
      rafId = null;
      if (!isActVisible() || document.hidden) return;
      const dt = clamp((now - lastNow) / 1000, 0.001, 0.05);
      lastNow = now;
      draw(dt);
      if (!prefersReducedMotion()) rafId = requestAnimationFrame(tick);
    };

    const start = () => {
      if (rafId !== null || !isActVisible() || document.hidden) return;
      lastNow = performance.now();
      if (prefersReducedMotion()) draw(0.016);
      else rafId = requestAnimationFrame(tick);
    };

    cinemaState.listeners.push(() => {
      if (cinemaState.actVisible[1]) start();
    });

    if ('IntersectionObserver' in window) {
      new IntersectionObserver(
        (entries) => {
          inView = entries[0].isIntersecting;
          if (inView) start();
        },
        { threshold: 0.01 }
      ).observe(band);
    } else {
      inView = true;
      start();
    }
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && inView) start();
    });
    draw(0.016);
  }


  // =========================================================================
  // 5. ACT 02 — Unified 420-Element Continuous Z-Sorted Lit 3D Pipeline
  // =========================================================================
  function initPipeline3D() {
    const act = document.getElementById('pipeline');
    const canvas = document.getElementById('pipeline-3d-canvas');
    const steps = Array.from(document.querySelectorAll('.pipe-step[data-step]'));
    const panels = Array.from(document.querySelectorAll('.pipe-spotlight-card[data-step-panel]'));
    const telemetryEl = document.getElementById('pipeline-telemetry-text');
    const progressFill = document.getElementById('pipeline-progress-fill');
    if (!act || !canvas) return null;

    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    const TELEMETRY = [
      '01 / 04 \u00B7 gather \u00B7 420 global sources',
      '02 / 04 \u00B7 filter \u00B7 physics gate active',
      '03 / 04 \u00B7 connect \u00B7 32 cross-field bridges',
      '04 / 04 \u00B7 prove \u00B7 3 isolated blinded tests',
    ];

    // Precompute deterministic 420-element unified 3D choreography across all 4 states
    const TOTAL = 420;
    const SURVIVORS = 32;
    let seed = 88421;
    const rnd = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    const disciplineColors = [
      { top: '#B8EEFF', left: '#4FD1FF', right: '#0369A1', edge: '#4FD1FF' }, // Spatial Cyan
      { top: '#FFE1B3', left: '#FFB547', right: '#B45309', edge: '#FFB547' }, // Applied Amber
      { top: '#F0CCFF', left: '#D46BFF', right: '#7E22CE', edge: '#D46BFF' }, // Media Violet
      { top: '#F5F5F3', left: '#A4ABB8', right: '#3E4554', edge: 'rgba(245, 245, 243, 0.72)' }, // Core Silver-Graphite
    ];

    const elements = [];
    const survivorIdx = [];

    // 32 exact interlocking 4x4x2 monolith grid slots for State 3 (Prove)
    const monolithSlots = [];
    for (let ix = 0; ix < 4; ix += 1) {
      for (let iy = 0; iy < 4; iy += 1) {
        for (let iz = 0; iz < 2; iz += 1) {
          monolithSlots.push({
            x: (ix - 1.5) * 0.24,
            y: (iy - 1.5) * 0.24,
            z: (iz - 0.5) * 0.24,
          });
        }
      }
    }

    let survCount = 0;
    for (let i = 0; i < TOTAL; i += 1) {
      const isSurvivor = survCount < SURVIVORS && (i % 13 === 0 || TOTAL - i <= SURVIVORS - survCount);
      const sSlot = isSurvivor ? survCount : -1;
      if (isSurvivor) {
        survivorIdx.push(i);
        survCount += 1;
      }

      // State 0: Gather — swirling 3D spherical cloud of architectural paper/patent tablets
      const phi0 = Math.acos(1 - (2 * (i + 0.5)) / TOTAL);
      const theta0 = Math.PI * (1 + Math.sqrt(5)) * i;
      const r0 = 0.82 + Math.pow(rnd(), 0.7) * 0.74;
      const gPos = {
        x: r0 * Math.sin(phi0) * Math.cos(theta0),
        y: r0 * Math.cos(phi0),
        z: r0 * Math.sin(phi0) * Math.sin(theta0),
      };

      // State 1: Filter — 32 solid survivors condense above screening plane (y > 0.16); 388 drop below (y < -0.25)
      let fPos;
      if (isSurvivor) {
        const fPhi = Math.acos(1 - (2 * (sSlot + 0.5)) / SURVIVORS);
        const fTheta = Math.PI * (1 + Math.sqrt(5)) * sSlot;
        const fr = 0.28 + (sSlot % 3) * 0.16;
        fPos = {
          x: fr * Math.sin(fPhi) * Math.cos(fTheta),
          y: 0.22 + Math.abs(fr * Math.cos(fPhi)) * 0.72 + (sSlot % 4) * 0.08,
          z: fr * Math.sin(fPhi) * Math.sin(fTheta),
        };
      } else {
        const spreadR = 0.35 + rnd() * 1.18;
        const ang = rnd() * Math.PI * 2;
        fPos = {
          x: Math.cos(ang) * spreadR,
          y: -0.28 - Math.pow(rnd(), 0.85) * 1.05,
          z: Math.sin(ang) * spreadR,
        };
      }

      // State 2: Connect — 32 survivors form a 2-shell 3D geodesic neural constellation (8 inner hubs + 24 outer nodes)
      let cPos;
      if (isSurvivor) {
        if (sSlot < 8) {
          const iPhi = Math.acos(1 - (2 * (sSlot + 0.5)) / 8);
          const iTheta = Math.PI * (1 + Math.sqrt(5)) * sSlot;
          const ir = 0.54;
          cPos = {
            x: ir * Math.sin(iPhi) * Math.cos(iTheta),
            y: ir * Math.cos(iPhi) * 0.92,
            z: ir * Math.sin(iPhi) * Math.sin(iTheta),
          };
        } else {
          const oIdx = sSlot - 8;
          const oPhi = Math.acos(1 - (2 * (oIdx + 0.5)) / (SURVIVORS - 8));
          const oTheta = Math.PI * (1 + Math.sqrt(5)) * oIdx * 1.15;
          const or = 1.15;
          cPos = {
            x: or * Math.sin(oPhi) * Math.cos(oTheta),
            y: or * Math.cos(oPhi) * 0.92,
            z: or * Math.sin(oPhi) * Math.sin(oTheta),
          };
        }
      } else {
        cPos = { x: fPos.x * 1.25, y: -2.2 - rnd() * 0.6, z: fPos.z * 1.25 };
      }

      // State 3: Prove — 32 survivors interlock seamlessly into one faceted 4x4x2 monolith
      const pPos = isSurvivor ? monolithSlots[sSlot] : { x: cPos.x, y: -2.6, z: cPos.z };

      elements.push({
        isSurvivor,
        sSlot,
        disc: isSurvivor ? sSlot % 4 : 3,
        orbitSpeed: (0.14 + rnd() * 0.22) * (i % 2 === 0 ? 1 : -1),
        tilt: (rnd() - 0.5) * 1.4,
        gPos,
        fPos,
        cPos,
        pPos,
      });
    }

    // Guaranteed-connected Cross-Field Bridge Network (State 2: 0 orphan nodes; every node gets >= 3 cross-discipline links!)
    const bridges = [];
    const bridgeSet = new Set();
    const addBridge = (sa, sb) => {
      const lo = Math.min(sa, sb);
      const hi = Math.max(sa, sb);
      const key = `${lo}:${hi}`;
      if (lo === hi || bridgeSet.has(key)) return;
      bridgeSet.add(key);
      const ia = survivorIdx[sa];
      const ib = survivorIdx[sb];
      bridges.push({
        ia,
        ib,
        discA: elements[ia].disc,
        discB: elements[ib].disc,
        phase: ((sa * 7 + sb * 13) % 29) / 29,
        speed: 0.42 + ((sa + sb) % 5) * 0.08,
        hasPulse: (sa + sb) % 2 === 0,
      });
    };
    for (let a = 0; a < SURVIVORS; a += 1) {
      const pa = elements[survivorIdx[a]].cPos;
      const discA = elements[survivorIdx[a]].disc;
      const candidates = [];
      for (let b = 0; b < SURVIVORS; b += 1) {
        if (b === a) continue;
        const pb = elements[survivorIdx[b]].cPos;
        const discB = elements[survivorIdx[b]].disc;
        const d = Math.hypot(pa.x - pb.x, pa.y - pb.y, pa.z - pb.z);
        candidates.push({ b, d, cross: discA !== discB, inner: b < 8 });
      }
      // 1. Connect outer nodes to nearest cross-discipline inner hub so core & shell interlock in 3D
      if (a >= 8) {
        const hubChoices = candidates.filter((c) => c.inner && c.cross).sort((u, v) => u.d - v.d);
        if (hubChoices.length) addBridge(a, hubChoices[0].b);
      } else {
        // Inner core cross-bracing
        const coreChoices = candidates.filter((c) => c.inner).sort((u, v) => u.d - v.d);
        coreChoices.slice(0, 2).forEach((c) => addBridge(a, c.b));
      }
      // 2. Connect every node to its 2 nearest cross-discipline neighbors + 1 nearest spatial neighbor
      const crossNearest = candidates.filter((c) => c.cross).sort((u, v) => u.d - v.d);
      crossNearest.slice(0, 2).forEach((c) => addBridge(a, c.b));
      const anyNearest = candidates.slice().sort((u, v) => u.d - v.d);
      if (anyNearest.length) addBridge(a, anyNearest[0].b);
    }

    let cw = 640;
    let ch = 560;
    const syncSize = () => {
      const r = canvas.getBoundingClientRect();
      const pr = canvas.parentElement ? canvas.parentElement.getBoundingClientRect() : r;
      const nw = Math.round(r.width) > 20 ? Math.round(r.width) : Math.max(260, Math.round(pr.width));
      const nh = Math.round(r.height) > 20 ? Math.round(r.height) : Math.max(110, Math.round(pr.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const tw = Math.round(nw * dpr);
      const th = Math.round(nh * dpr);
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

    let hoverStage = null;
    let mobileStage = 0;
    let activeStepIdx = 0;
    let smoothS = 0;
    let simTime = 0;
    let inView = true;
    let rafId = null;
    let lastNow = performance.now();

    const syncStepButtons = (idx) => {
      if (idx === activeStepIdx && telemetryEl && telemetryEl.textContent) return;
      activeStepIdx = idx;
      steps.forEach((btn) => {
        const bIdx = Number(btn.getAttribute('data-step'));
        const on = bIdx === idx;
        btn.classList.toggle('is-active', on);
        btn.setAttribute('aria-selected', on ? 'true' : 'false');
        btn.tabIndex = on ? 0 : -1;
      });
      panels.forEach((card) => {
        const cIdx = Number(card.getAttribute('data-step-panel'));
        const on = cIdx === idx;
        card.classList.toggle('is-active', on);
        card.inert = !on;
        if (on) {
          kineticApi.triggerScope(card);
          const rollSpan = card.querySelector('[data-pipe-roll]');
          if (rollSpan) kineticApi.rollText(rollSpan, rollSpan.getAttribute('data-pipe-roll'));
        }
      });
      if (telemetryEl) kineticApi.rollText(telemetryEl, TELEMETRY[idx]);
    };

    // Clear hoverStage immediately whenever user scrolls or wheels so a resting cursor NEVER blocks scrolling!
    const clearHoverOnScroll = () => {
      if (hoverStage !== null) hoverStage = null;
    };
    window.addEventListener('scroll', clearHoverOnScroll, { passive: true });
    window.addEventListener('wheel', clearHoverOnScroll, { passive: true });

    steps.forEach((btn) => {
      const idx = Number(btn.getAttribute('data-step'));
      btn.addEventListener('click', () => {
        if (!isCinemaMode() && window.innerWidth <= 960) {
          mobileStage = idx;
          if (isMobileSticky()) {
            const plateaus = [0.04, 0.36, 0.64, 0.92];
            scrollToSectionProgress(act, plateaus[idx] || 0);
          } else {
            syncStepButtons(idx);
            if (prefersReducedMotion()) drawFrame(0.016, true);
          }
        } else {
          hoverStage = null;
          cinemaState.goToBeat(3 + idx);
        }
      });
      btn.addEventListener('keydown', (e) => {
        let next = null;
        if (e.key === 'ArrowRight') next = (idx + 1) % steps.length;
        else if (e.key === 'ArrowLeft') next = (idx - 1 + steps.length) % steps.length;
        else if (e.key === 'Home') next = 0;
        else if (e.key === 'End') next = steps.length - 1;
        if (next !== null) {
          e.preventDefault();
          steps[next].click();
          steps[next].focus({ preventScroll: true });
        }
      });
    });

    // Plateau-hold easing curve: hold cleanly on 0, 1, 2, 3 and morph smoothly between them
    const mapScrollToStage = (p) => {
      if (p <= 0.16) return 0.0;
      if (p < 0.28) return smoothstep(0.16, 0.28, p);
      if (p <= 0.44) return 1.0;
      if (p < 0.56) return 1.0 + smoothstep(0.44, 0.56, p);
      if (p <= 0.72) return 2.0;
      if (p < 0.84) return 2.0 + smoothstep(0.72, 0.84, p);
      return 3.0;
    };

    const computeTargetS = () => {
      if (runtimeState.pipelineOverride !== null) return clamp(runtimeState.pipelineOverride, 0, 3);
      if (hoverStage !== null) return hoverStage;
      if (isCinemaMode()) {
        const s = cinemaState.pipeTarget;
        if (progressFill) progressFill.style.transform = `scaleX(${((s + 1) / 4).toFixed(4)})`;
        return s;
      }
      if (window.innerWidth <= 960 && !isMobileSticky()) return mobileStage;
      const p = clamp(-act.getBoundingClientRect().top / Math.max(1, act.getBoundingClientRect().height - window.innerHeight), 0, 1);
      if (progressFill) progressFill.style.transform = `scaleX(${(0.05 + p * 0.95).toFixed(4)})`;
      return mapScrollToStage(p);
    };

    const project = (x, y, z, yaw, pitch, scale, cx, cy) => {
      const cyaw = Math.cos(yaw);
      const syaw = Math.sin(yaw);
      const x1 = x * cyaw - z * syaw;
      const z1 = x * syaw + z * cyaw;
      const cp = Math.cos(pitch);
      const sp = Math.sin(pitch);
      const y2 = y * cp - z1 * sp;
      const z2 = y * sp + z1 * cp;
      const camD = 5.0;
      const persp = camD / (camD - z2);
      return {
        sx: cx + x1 * scale * persp,
        sy: cy - y2 * scale * persp,
        z: z2,
        persp,
      };
    };

    const drawLitCube = (sx, sy, sz, alpha, palette, strokeAlpha) => {
      const r = sz;
      const dx = r * 0.866;
      const dy = r * 0.5;
      ctx.globalAlpha = alpha;
      // Top face (brightest)
      ctx.fillStyle = palette.top;
      ctx.beginPath();
      ctx.moveTo(sx, sy - r);
      ctx.lineTo(sx + dx, sy - dy);
      ctx.lineTo(sx, sy);
      ctx.lineTo(sx - dx, sy - dy);
      ctx.closePath();
      ctx.fill();
      // Left face (mid tone)
      ctx.fillStyle = palette.left;
      ctx.beginPath();
      ctx.moveTo(sx - dx, sy - dy);
      ctx.lineTo(sx, sy);
      ctx.lineTo(sx, sy + r);
      ctx.lineTo(sx - dx, sy + dy);
      ctx.closePath();
      ctx.fill();
      // Right face (deep shadow)
      ctx.fillStyle = palette.right;
      ctx.beginPath();
      ctx.moveTo(sx + dx, sy - dy);
      ctx.lineTo(sx, sy);
      ctx.lineTo(sx, sy + r);
      ctx.lineTo(sx + dx, sy + dy);
      ctx.closePath();
      ctx.fill();
      if (strokeAlpha > 0.04) {
        ctx.strokeStyle = palette.edge;
        ctx.globalAlpha = alpha * strokeAlpha;
        ctx.lineWidth = 0.85;
        ctx.beginPath();
        ctx.moveTo(sx, sy - r);
        ctx.lineTo(sx + dx, sy - dy);
        ctx.lineTo(sx + dx, sy + dy);
        ctx.lineTo(sx, sy + r);
        ctx.lineTo(sx - dx, sy + dy);
        ctx.lineTo(sx - dx, sy - dy);
        ctx.closePath();
        ctx.stroke();
      }
    };

    const drawFrame = (dt, immediate = false) => {
      runtimeState.pipelineFrames += 1;
      const targetS = computeTargetS();
      smoothS = immediate ? targetS : lerp(smoothS, targetS, Math.min(1, dt * 7.5));
      runtimeState.pipelineStage = smoothS;
      if (!prefersReducedMotion()) simTime += dt;

      const nearestIdx = clamp(Math.round(targetS), 0, 3);
      syncStepButtons(nearestIdx);

      // Compute clean stage blend weights
      const t01 = smoothstep(0.0, 1.0, smoothS);
      const t12 = smoothstep(1.0, 2.0, smoothS);
      const t23 = smoothstep(2.0, 3.0, smoothS);

      const wFilter = t01 * (1 - t12);
      const wConnect = t12 * (1 - t23);
      const wProve = t23;

      ctx.clearRect(0, 0, cw, ch);

      const cx = cw * 0.5;
      const cy = ch * 0.455;
      const scale = Math.min(cw, ch) * 0.292;
      const yaw = simTime * 0.24 + smoothS * 0.55;
      const pitch = 0.36 - wFilter * 0.08 + wProve * 0.06;

      // Contained subtle floor reflection halo (strictly inside canvas bounds, zero bottom-edge clip)
      const pipeShY = Math.min(ch - scale * 0.22, cy + scale * 1.05);
      const shGrad = ctx.createRadialGradient(cx, pipeShY, 6, cx, pipeShY, scale * 0.92);
      shGrad.addColorStop(0, 'rgba(245, 245, 243, 0.042)');
      shGrad.addColorStop(0.55, 'rgba(245, 245, 243, 0.014)');
      shGrad.addColorStop(1, 'rgba(245, 245, 243, 0)');
      ctx.fillStyle = shGrad;
      ctx.beginPath();
      ctx.ellipse(cx, pipeShY, scale * 0.92, scale * 0.18, 0, 0, Math.PI * 2);
      ctx.fill();

      // State 1 (Filter): Bold 3D isometric architectural screening plane at y = -0.04
      if (wFilter > 0.02) {
        ctx.save();
        const planeY = -0.04;
        const pHalf = 1.38;
        const corners = [
          project(-pHalf, planeY, -pHalf, yaw, pitch, scale, cx, cy),
          project(pHalf, planeY, -pHalf, yaw, pitch, scale, cx, cy),
          project(pHalf, planeY, pHalf, yaw, pitch, scale, cx, cy),
          project(-pHalf, planeY, pHalf, yaw, pitch, scale, cx, cy),
        ];
        ctx.globalAlpha = wFilter * 0.14;
        ctx.fillStyle = '#FFB547';
        ctx.beginPath();
        ctx.moveTo(corners[0].sx, corners[0].sy);
        for (let k = 1; k < 4; k += 1) ctx.lineTo(corners[k].sx, corners[k].sy);
        ctx.closePath();
        ctx.fill();

        // Calibrated grid lines across screening plane
        const gridN = 8;
        ctx.lineWidth = 1;
        ctx.strokeStyle = '#FFB547';
        ctx.globalAlpha = wFilter * 0.44;
        for (let g = 0; g <= gridN; g += 1) {
          const u = -pHalf + (g / gridN) * (pHalf * 2);
          const a1 = project(u, planeY, -pHalf, yaw, pitch, scale, cx, cy);
          const a2 = project(u, planeY, pHalf, yaw, pitch, scale, cx, cy);
          ctx.beginPath();
          ctx.moveTo(a1.sx, a1.sy);
          ctx.lineTo(a2.sx, a2.sy);
          ctx.stroke();

          const b1 = project(-pHalf, planeY, u, yaw, pitch, scale, cx, cy);
          const b2 = project(pHalf, planeY, u, yaw, pitch, scale, cx, cy);
          ctx.beginPath();
          ctx.moveTo(b1.sx, b1.sy);
          ctx.lineTo(b2.sx, b2.sy);
          ctx.stroke();
        }

        // Crisp luminous outer frame on screening plane
        ctx.strokeStyle = '#F5F5F3';
        ctx.lineWidth = 1.5;
        ctx.globalAlpha = wFilter * 0.82;
        ctx.beginPath();
        ctx.moveTo(corners[0].sx, corners[0].sy);
        for (let k = 1; k < 4; k += 1) ctx.lineTo(corners[k].sx, corners[k].sy);
        ctx.closePath();
        ctx.stroke();
        ctx.restore();
      }

      // Compute interpolated 3D position for every one of the 420 elements
      const renderList = [];
      const projMap = new Array(TOTAL);

      for (let i = 0; i < TOTAL; i += 1) {
        const el = elements[i];
        // Continuous position interpolation 0 -> 1 -> 2 -> 3
        let x = lerp(el.gPos.x, el.fPos.x, t01);
        let y = lerp(el.gPos.y, el.fPos.y, t01);
        let z = lerp(el.gPos.z, el.fPos.z, t01);

        x = lerp(x, el.cPos.x, t12);
        y = lerp(y, el.cPos.y, t12);
        z = lerp(z, el.cPos.z, t12);

        x = lerp(x, el.pPos.x, t23);
        y = lerp(y, el.pPos.y, t23);
        z = lerp(z, el.pPos.z, t23);

        // Gentle orbital swirl in Gather state
        const gWeight = 1 - t01;
        if (gWeight > 0.01) {
          const sw = simTime * el.orbitSpeed * 0.45 * gWeight;
          const cs = Math.cos(sw);
          const sn = Math.sin(sw);
          const nx = x * cs - z * sn;
          const nz = x * sn + z * cs;
          x = nx;
          z = nz;
        }

        let alpha = 1.0;
        if (!el.isSurvivor) {
          alpha = lerp(0.84, 0.22, t01) * (1 - smoothstep(0.0, 0.55, t12));
        }
        if (alpha <= 0.015) continue;

        const pr = project(x, y, z, yaw, pitch, scale, cx, cy);
        projMap[i] = pr;
        renderList.push({ el, pr, alpha });
      }

      // Painter's algorithm back-to-front Z-sort across BOTH cubes and 3D cross-field neural bridges!
      const bridgePalette = ['#4FD1FF', '#FFB547', '#D46BFF', '#E2E8F0'];
      const drawables = renderList.map((item) => ({ kind: 'node', z: item.pr.z, item }));

      if (wConnect > 0.02) {
        for (let k = 0; k < bridges.length; k += 1) {
          const br = bridges[k];
          const pa = projMap[br.ia];
          const pb = projMap[br.ib];
          if (!pa || !pb) continue;
          drawables.push({
            kind: 'bridge',
            // Bias slightly behind endpoint centers so beams tuck cleanly into 3D cube cores
            z: (pa.z + pb.z) * 0.5 - 0.04,
            br,
            pa,
            pb,
          });
        }
      }

      drawables.sort((a, b) => a.z - b.z);
      const isCompactPipe = Math.min(cw, ch) < 230;

      for (let i = 0; i < drawables.length; i += 1) {
        const dItem = drawables[i];
        if (dItem.kind === 'bridge') {
          const { br, pa, pb } = dItem;
          const avgZ = (pa.z + pb.z) * 0.5;
          const depthA = clamp((avgZ + 1.45) / 2.9, 0.30, 1.0);
          const colA = bridgePalette[br.discA];
          const colB = bridgePalette[br.discB];

          ctx.save();
          // Soft outer luminous filament halo
          const grad = ctx.createLinearGradient(pa.sx, pa.sy, pb.sx, pb.sy);
          grad.addColorStop(0, colA);
          grad.addColorStop(1, colB);
          ctx.strokeStyle = grad;
          ctx.lineCap = 'round';
          ctx.globalAlpha = wConnect * depthA * 0.30;
          ctx.lineWidth = (isCompactPipe ? 2.4 : 3.4) * ((pa.persp + pb.persp) * 0.5);
          ctx.beginPath();
          ctx.moveTo(pa.sx, pa.sy);
          ctx.lineTo(pb.sx, pb.sy);
          ctx.stroke();

          // Crisp high-contrast inner structural beam
          ctx.globalAlpha = wConnect * depthA * 0.88;
          ctx.lineWidth = (isCompactPipe ? 1.15 : 1.55) * ((pa.persp + pb.persp) * 0.5);
          ctx.beginPath();
          ctx.moveTo(pa.sx, pa.sy);
          ctx.lineTo(pb.sx, pb.sy);
          ctx.stroke();

          // Live traveling cross-discipline signal packet gliding from Node A -> Node B
          if (br.hasPulse) {
            const u = (simTime * br.speed + br.phase) % 1;
            const uTail = Math.max(0, u - 0.16);
            const px = lerp(pa.sx, pb.sx, u);
            const py = lerp(pa.sy, pb.sy, u);
            const tx = lerp(pa.sx, pb.sx, uTail);
            const ty = lerp(pa.sy, pb.sy, uTail);
            const pPersp = lerp(pa.persp, pb.persp, u);

            ctx.globalAlpha = wConnect * depthA * Math.sin(u * Math.PI) * 0.95;
            ctx.strokeStyle = '#FFFFFF';
            ctx.lineWidth = (isCompactPipe ? 1.5 : 2.1) * pPersp;
            ctx.beginPath();
            ctx.moveTo(tx, ty);
            ctx.lineTo(px, py);
            ctx.stroke();

            ctx.fillStyle = '#FFFFFF';
            ctx.beginPath();
            ctx.arc(px, py, (isCompactPipe ? 1.65 : 2.35) * pPersp, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
          continue;
        }

        const { el, pr, alpha } = dItem.item;
        const depthShade = clamp((pr.z + 1.6) / 3.2, 0.22, 1.0);

        if (el.isSurvivor && t01 > 0.15) {
          // Proportional scale-locked 3D cube size so mobile & desktop share identical open constellation spacing!
          const gatherSz = Math.max(3.2, scale * 0.048);
          const filterSz = Math.max(4.0, scale * 0.072);
          const connectSz = Math.max(4.4, scale * 0.076);
          const baseSz = lerp(gatherSz, filterSz, t01);
          const cubeSz = lerp(baseSz, connectSz, t12);
          const finalSz = lerp(cubeSz, scale * 0.158, t23) * pr.persp;
          const pal =
            wProve > 0.55
              ? disciplineColors[3]
              : wFilter > 0.45
                ? disciplineColors[1]
                : disciplineColors[el.disc];
          drawLitCube(pr.sx, pr.sy, finalSz, alpha, pal, 0.52);

          // Glowing neural bridge socket pinpoint on each connected cube in State 2
          if (wConnect > 0.12) {
            ctx.save();
            ctx.globalAlpha = alpha * wConnect * 0.85;
            ctx.fillStyle = '#FFFFFF';
            ctx.beginPath();
            ctx.arc(pr.sx, pr.sy, Math.max(1.2, finalSz * 0.18), 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }
        } else {
          // Rotated 3D miniature architectural paper/patent slab (proportionally scaled for mobile & desktop)
          const slabBase = Math.max(3.6, scale * (el.isSurvivor ? 0.070 : 0.054));
          const wSlab = slabBase * pr.persp * lerp(1.0, 0.72, t01);
          const hSlab = wSlab * 0.68;
          const angle = el.tilt + simTime * el.orbitSpeed * 0.5 + t01 * 0.9;
          ctx.save();
          ctx.translate(pr.sx, pr.sy);
          ctx.rotate(angle);
          ctx.globalAlpha = alpha * (0.45 + 0.55 * depthShade);
          const tone = Math.round(lerp(24, 96, depthShade));
          ctx.fillStyle = `rgb(${tone},${tone + 3},${tone + 9})`;
          ctx.strokeStyle = el.isSurvivor ? '#F5F5F3' : 'rgba(245, 245, 243, 0.56)';
          ctx.lineWidth = el.isSurvivor ? 1.15 : 0.8;
          ctx.fillRect(-wSlab * 0.5, -hSlab * 0.5, wSlab, hSlab);
          ctx.strokeRect(-wSlab * 0.5, -hSlab * 0.5, wSlab, hSlab);
          ctx.restore();
        }
      }

      // State 3 (Prove): Three orthogonal precision-calibrated verification caliper rings
      if (wProve > 0.02) {
        const ringDefs = [
          { r: 1.08, axis: 'x', color: '#34D399', speed: 0.32 },
          { r: 1.24, axis: 'y', color: '#F5F5F3', speed: -0.24 },
          { r: 1.38, axis: 'z', color: '#4FD1FF', speed: 0.18 },
        ];
        ringDefs.forEach((rd) => {
          const segs = 72;
          const rotA = simTime * rd.speed;
          ctx.save();
          ctx.strokeStyle = rd.color;
          ctx.lineWidth = rd.axis === 'x' ? 2.0 : 1.35;
          ctx.globalAlpha = wProve * (rd.axis === 'x' ? 0.85 : 0.52);
          ctx.beginPath();
          for (let s = 0; s <= segs; s += 1) {
            const a = (s / segs) * Math.PI * 2 + rotA;
            let rx = 0, ry = 0, rz = 0;
            if (rd.axis === 'x') {
              rx = Math.cos(a) * rd.r;
              ry = Math.sin(a) * rd.r * 0.35;
              rz = Math.sin(a) * rd.r * 0.93;
            } else if (rd.axis === 'y') {
              rx = Math.cos(a) * rd.r * 0.88;
              ry = Math.sin(a) * rd.r;
              rz = Math.cos(a) * rd.r * 0.46;
            } else {
              rx = Math.cos(a) * rd.r * 0.55;
              ry = Math.sin(a) * rd.r * 0.92;
              rz = Math.cos(a) * rd.r * -0.82;
            }
            const pt = project(rx, ry, rz, yaw, pitch, scale, cx, cy);
            if (s === 0) ctx.moveTo(pt.sx, pt.sy);
            else ctx.lineTo(pt.sx, pt.sy);
          }
          ctx.stroke();

          // Calibrated verification tick marks along each caliper ring
          ctx.lineWidth = 1.4;
          ctx.globalAlpha = wProve * 0.82;
          for (let tk = 0; tk < 12; tk += 1) {
            const a = (tk / 12) * Math.PI * 2 + rotA;
            const rIn = rd.r * 0.94;
            const rOut = rd.r * 1.05;
            const mk = (rad) => {
              if (rd.axis === 'x') return project(Math.cos(a) * rad, Math.sin(a) * rad * 0.35, Math.sin(a) * rad * 0.93, yaw, pitch, scale, cx, cy);
              if (rd.axis === 'y') return project(Math.cos(a) * rad * 0.88, Math.sin(a) * rad, Math.cos(a) * rad * 0.46, yaw, pitch, scale, cx, cy);
              return project(Math.cos(a) * rad * 0.55, Math.sin(a) * rad * 0.92, Math.cos(a) * rad * -0.82, yaw, pitch, scale, cx, cy);
            };
            const p1 = mk(rIn);
            const p2 = mk(rOut);
            ctx.beginPath();
            ctx.moveTo(p1.sx, p1.sy);
            ctx.lineTo(p2.sx, p2.sy);
            ctx.stroke();
          }
          ctx.restore();
        });
      }

      ctx.globalAlpha = 1;
    };

    const isPipeVisible = () => (isCinemaMode() ? cinemaState.actVisible[2] : inView);

    const tick = (now) => {
      rafId = null;
      if (!isPipeVisible() || document.hidden) return;
      const dt = clamp((now - lastNow) / 1000, 0.001, 0.05);
      lastNow = now;
      drawFrame(dt, false);
      if (!prefersReducedMotion()) {
        rafId = requestAnimationFrame(tick);
      }
    };

    const start = () => {
      if (rafId !== null || !isPipeVisible() || document.hidden) return;
      lastNow = performance.now();
      if (prefersReducedMotion()) {
        drawFrame(0.016, true);
      } else {
        rafId = requestAnimationFrame(tick);
      }
    };

    let wasPipeActActive = cinemaState.activeAct === 2;
    cinemaState.listeners.push(() => {
      if (hoverStage !== null) hoverStage = null;
      const nowActive = cinemaState.activeAct === 2;
      syncStepButtons(clamp(Math.round(computeTargetS()), 0, 3));
      if (nowActive && !wasPipeActActive) {
        syncSize();
        drawFrame(0.016, true);
      }
      wasPipeActActive = nowActive;
      if (cinemaState.actVisible[2]) start();
    });

    if ('IntersectionObserver' in window) {
      new IntersectionObserver(
        (entries) => {
          inView = entries[0].isIntersecting;
          if (inView) start();
        },
        { threshold: 0.01 }
      ).observe(act);
    }
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && inView) start();
    });
    window.addEventListener(
      'scroll',
      () => {
        if (prefersReducedMotion() && inView) drawFrame(0.016, true);
      },
      { passive: true }
    );

    drawFrame(0.016, true);
    start();

    return {
      forceStage: (s) => {
        runtimeState.pipelineOverride = s;
        drawFrame(0.016, true);
      },
      clearOverride: () => {
        runtimeState.pipelineOverride = null;
        drawFrame(0.016, true);
      },
    };
  }

  // =========================================================================
  // 6A. ACT 03 — Unified Morphing 3D Architectural Physics Sculpture (#missions)
  // =========================================================================
  function initMissionsReel() {
    const act = document.getElementById('missions');
    const canvas = document.getElementById('missions-3d-canvas');
    const panels = Array.from(document.querySelectorAll('.mission-copy-panel[data-mission-copy]'));
    const btns = Array.from(document.querySelectorAll('.mission-jump-btn[data-mission-btn]'));
    const counterEl = document.getElementById('missions-counter');
    const telemetryEl = document.getElementById('missions-telemetry-text');
    const progFill = document.getElementById('missions-progress-fill');
    const ambientEl = document.getElementById('missions-ambient');
    const visualStage = document.getElementById('missions-visual-stage');
    if (!act || !panels.length) return;

    const AMBIENT = [
      'radial-gradient(56% 52% at 28% 52%, rgba(79, 209, 255, 0.07) 0%, rgba(5, 6, 8, 0) 74%)',
      'radial-gradient(56% 52% at 28% 52%, rgba(255, 181, 71, 0.065) 0%, rgba(5, 6, 8, 0) 74%)',
      'radial-gradient(56% 52% at 28% 52%, rgba(212, 107, 255, 0.065) 0%, rgba(5, 6, 8, 0) 74%)',
    ];

    const TELEMETRY = [
      '01 / 03 \u00B7 THERMAL \u00B7 PFAS-FREE IMMERSION TANK',
      '02 / 03 \u00B7 GRID \u00B7 HIGH-LOAD TRANSMISSION CORRIDOR',
      '03 / 03 \u00B7 MATERIALS \u00B7 STATOR & RARE-EARTH ROTOR SWAP',
    ];

    let activeIdx = -1;
    let mobileIdx = 0;
    let targetM = 0;

    const setActive = (idx) => {
      targetM = idx;
      if (idx === activeIdx) return;
      activeIdx = idx;
      runtimeState.missionsIdx = idx;

      panels.forEach((p) => {
        const pIdx = Number(p.getAttribute('data-mission-copy'));
        const on = pIdx === idx;
        p.classList.toggle('is-active', on);
        p.classList.toggle('is-prev', pIdx < idx);
        p.inert = !on;
        if (on) {
          kineticApi.triggerScope(p);
          p.querySelectorAll('[data-telemetry-roll]').forEach((el) => {
            kineticApi.rollText(el, el.getAttribute('data-telemetry-roll'));
          });
          p.querySelectorAll('.gauge-fill').forEach((g, gi) => {
            g.classList.remove('is-filled');
            g.style.transitionDelay = `${gi * 65}ms`;
            requestAnimationFrame(() => g.classList.add('is-filled'));
          });
        }
      });

      btns.forEach((b) => {
        const bIdx = Number(b.getAttribute('data-mission-btn'));
        const on = bIdx === idx;
        b.classList.toggle('is-active', on);
        b.setAttribute('aria-selected', on ? 'true' : 'false');
        b.tabIndex = on ? 0 : -1;
      });

      if (counterEl) kineticApi.rollText(counterEl, `0${idx + 1} \u2014 03`);
      if (telemetryEl) kineticApi.rollText(telemetryEl, TELEMETRY[idx]);
      if (ambientEl) ambientEl.style.background = AMBIENT[idx];
    };

    const syncScroll = () => {
      if (isCinemaMode()) {
        const idx = cinemaState.missTarget;
        if (progFill) progFill.style.transform = `scaleX(${((idx + 1) / 3).toFixed(4)})`;
        setActive(idx);
        return;
      }
      if (window.innerWidth <= 960 && !isMobileSticky()) {
        setActive(mobileIdx);
        return;
      }
      const p = clamp(-act.getBoundingClientRect().top / Math.max(1, act.getBoundingClientRect().height - window.innerHeight), 0, 1);
      if (progFill) progFill.style.transform = `scaleX(${(0.06 + p * 0.94).toFixed(4)})`;

      let idx = 0;
      if (p >= 0.67) idx = 2;
      else if (p >= 0.33) idx = 1;
      mobileIdx = idx;
      setActive(idx);
    };

    btns.forEach((btn) => {
      const idx = Number(btn.getAttribute('data-mission-btn'));
      btn.addEventListener('click', () => {
        if (!isCinemaMode() && window.innerWidth <= 960) {
          mobileIdx = idx;
          if (isMobileSticky()) {
            const plateaus = [0.05, 0.50, 0.95];
            scrollToSectionProgress(act, plateaus[idx] || 0);
          } else {
            setActive(idx);
          }
        } else {
          cinemaState.goToBeat(7 + idx);
        }
      });
      btn.addEventListener('keydown', (e) => {
        let next = null;
        if (e.key === 'ArrowRight') next = (idx + 1) % btns.length;
        else if (e.key === 'ArrowLeft') next = (idx - 1 + btns.length) % btns.length;
        else if (e.key === 'Home') next = 0;
        else if (e.key === 'End') next = btns.length - 1;
        if (next !== null) {
          e.preventDefault();
          btns[next].click();
          btns[next].focus({ preventScroll: true });
        }
      });
    });

    syncScroll();
    cinemaState.listeners.push(syncScroll);
    window.addEventListener('scroll', syncScroll, { passive: true });
    window.addEventListener('resize', syncScroll, { passive: true });

    // -----------------------------------------------------------------------
    // Bespoke Colored 3D Engineering Assemblies (Zero Generic Cube Clouds!)
    //   M0: 3D Immersion Server Tank — 5 solid compute blades, warm CPU dies, rippling cyan liquid & cooling plumes
    //   M1: 3D High-Voltage Power Grid — Twin steel lattice transmission towers, circular disc insulators, amber load & emerald sheath
    //   M2: 3D Cutaway Electric Motor — Cylindrical steel stator, 12 copper coil windings, cyan flux & rotor magnet swap
    // -----------------------------------------------------------------------
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let seed = 71029;
    const rnd = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    const tracers = [];
    for (let t = 0; t < 88; t += 1) {
      tracers.push({
        ch: t % 4, // 4 open fluid channels between 5 solid server blades
        zOff: (rnd() - 0.5) * 0.92,
        phase: rnd(),
        speed: 0.24 + rnd() * 0.22,
      });
    }

    let cw = 640;
    let ch = 520;
    const syncSize = () => {
      const r = canvas.getBoundingClientRect();
      const pr = canvas.parentElement ? canvas.parentElement.getBoundingClientRect() : r;
      const nw = Math.round(r.width) > 20 ? Math.round(r.width) : Math.max(260, Math.round(pr.width));
      const nh = Math.round(r.height) > 20 ? Math.round(r.height) : Math.max(96, Math.round(pr.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const tw = Math.round(nw * dpr);
      const th = Math.round(nh * dpr);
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

    let mouseTX = 0;
    let mouseTY = 0;
    let mouseX = 0;
    let mouseY = 0;
    if (visualStage && finePointer() && !prefersReducedMotion()) {
      visualStage.addEventListener('pointermove', (e) => {
        const r = visualStage.getBoundingClientRect();
        mouseTX = clamp(((e.clientX - r.left) / Math.max(r.width, 1) - 0.5) * 2, -1, 1);
        mouseTY = clamp(((e.clientY - r.top) / Math.max(r.height, 1) - 0.5) * 2, -1, 1);
      }, { passive: true });
      visualStage.addEventListener('pointerleave', () => {
        mouseTX = 0;
        mouseTY = 0;
      });
    }

    const project = (x, y, z, yaw, pitch, scale, cx, cy) => {
      const cyaw = Math.cos(yaw);
      const syaw = Math.sin(yaw);
      const x1 = x * cyaw - z * syaw;
      const z1 = x * syaw + z * cyaw;
      const cp = Math.cos(pitch);
      const sp = Math.sin(pitch);
      const y2 = y * cp - z1 * sp;
      const z2 = y * sp + z1 * cp;
      const camD = 5.4;
      const persp = camD / (camD - z2);
      return { sx: cx + x1 * scale * persp, sy: cy - y2 * scale * persp, z: z2, persp };
    };

    // True 3D Solid Rectangular Box Renderer (Z-sorted visible faces — for solid server blades, manifolds, plinths, magnets)
    const drawBox3D = (cx0, cy0, cz0, hx, hy, hz, yaw, pitch, scale, cx, cy, fills, alpha = 1) => {
      const pts = [
        project(cx0 - hx, cy0 - hy, cz0 - hz, yaw, pitch, scale, cx, cy),
        project(cx0 + hx, cy0 - hy, cz0 - hz, yaw, pitch, scale, cx, cy),
        project(cx0 + hx, cy0 - hy, cz0 + hz, yaw, pitch, scale, cx, cy),
        project(cx0 - hx, cy0 - hy, cz0 + hz, yaw, pitch, scale, cx, cy),
        project(cx0 - hx, cy0 + hy, cz0 - hz, yaw, pitch, scale, cx, cy),
        project(cx0 + hx, cy0 + hy, cz0 - hz, yaw, pitch, scale, cx, cy),
        project(cx0 + hx, cy0 + hy, cz0 + hz, yaw, pitch, scale, cx, cy),
        project(cx0 - hx, cy0 + hy, cz0 + hz, yaw, pitch, scale, cx, cy),
      ];
      const faces = [
        { idx: [0, 1, 2, 3], col: fills.bottom || fills.right },
        { idx: [4, 5, 6, 7], col: fills.top },
        { idx: [0, 3, 7, 4], col: fills.left },
        { idx: [1, 2, 6, 5], col: fills.right },
        { idx: [3, 2, 6, 7], col: fills.front },
        { idx: [0, 1, 5, 4], col: fills.back || fills.left },
      ];
      faces.forEach((f) => {
        f.avgZ = (pts[f.idx[0]].z + pts[f.idx[1]].z + pts[f.idx[2]].z + pts[f.idx[3]].z) * 0.25;
      });
      faces.sort((a, b) => a.avgZ - b.avgZ);
      ctx.save();
      ctx.globalAlpha = alpha;
      for (let i = 3; i < 6; i += 1) {
        const f = faces[i];
        ctx.fillStyle = f.col;
        ctx.beginPath();
        ctx.moveTo(pts[f.idx[0]].sx, pts[f.idx[0]].sy);
        for (let k = 1; k < 4; k += 1) ctx.lineTo(pts[f.idx[k]].sx, pts[f.idx[k]].sy);
        ctx.closePath();
        ctx.fill();
        if (fills.edge) {
          ctx.strokeStyle = fills.edge;
          ctx.lineWidth = fills.lw || 0.9;
          ctx.stroke();
        }
      }
      ctx.restore();
    };

    const drawQuad3D = (p0, p1, p2, p3, fillCol, strokeCol, lw = 1, alpha = 1) => {
      ctx.save();
      ctx.globalAlpha = alpha;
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
        ctx.lineWidth = lw;
        ctx.stroke();
      }
      ctx.restore();
    };

    // -----------------------------------------------------------------------
    // SCENE 0: Mission 01 — Open 3D Immersion Server Cooling Tank
    // -----------------------------------------------------------------------
    const renderCoolingScene = (w, yawBase, pitchBase, baseScale, cx, cy) => {
      const sc = baseScale * lerp(0.88, 1.0, w);
      const yaw = yawBase;
      const pitch = pitchBase;

      const tx = 1.08;
      const tz = 0.70;
      const yBot = -0.54;
      const yFluid = 0.40;
      const yRim = 0.56;

      // 1. Stainless-steel lower manifold base plinth
      drawBox3D(0, yBot - 0.06, 0, tx + 0.05, 0.06, tz + 0.05, yaw, pitch, sc, cx, cy, {
        top: '#475063',
        left: '#2F3645',
        front: '#202531',
        right: '#151922',
        edge: 'rgba(245,245,243,0.45)',
        lw: 0.9,
      }, w);

      // 2. Flanged 90-Degree L-Bend Coolant Manifold Pipes (Left Cool Inlet #0284C7, Right Warm Return #D97706)
      const drawManifoldPipe = (side, yPipe, col) => {
        const xWall = side * tx;
        const xElbow = side * (tx + 0.24);
        const yDrop = yBot - 0.04;
        const pW = project(xWall, yPipe, 0, yaw, pitch, sc, cx, cy);
        const pE = project(xElbow, yPipe, 0, yaw, pitch, sc, cx, cy);
        const pD = project(xElbow, yDrop, 0, yaw, pitch, sc, cx, cy);
        ctx.save();
        ctx.globalAlpha = w;
        // Bolted stainless flange collar on tank wall
        ctx.fillStyle = '#475569';
        ctx.strokeStyle = 'rgba(245, 245, 243, 0.78)';
        ctx.lineWidth = 1.0;
        ctx.beginPath();
        ctx.ellipse(pW.sx, pW.sy, 4.2 * pW.persp, 7.2 * pW.persp, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Outer steel pipe casing (90-degree L-bend into base plinth)
        ctx.strokeStyle = '#64748B';
        ctx.lineWidth = 6.8 * pW.persp;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(pW.sx, pW.sy);
        ctx.lineTo(pE.sx, pE.sy);
        ctx.lineTo(pD.sx, pD.sy);
        ctx.stroke();

        // Inner thermal fluid channel stripe
        ctx.strokeStyle = col;
        ctx.lineWidth = 2.8 * pW.persp;
        ctx.beginPath();
        ctx.moveTo(pW.sx, pW.sy);
        ctx.lineTo(pE.sx, pE.sy);
        ctx.lineTo(pD.sx, pD.sy);
        ctx.stroke();

        // Flowing tracer bead traveling around the 90-degree elbow
        const u = side < 0 ? 1 - ((simT * 0.55) % 1) : (simT * 0.55) % 1;
        let bxP = xElbow;
        let byP = yPipe;
        if (u < 0.5) {
          bxP = lerp(xWall, xElbow, u * 2);
          byP = yPipe;
        } else {
          bxP = xElbow;
          byP = lerp(yPipe, yDrop, (u - 0.5) * 2);
        }
        const pb = project(bxP, byP, 0, yaw, pitch, sc, cx, cy);
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(pb.sx, pb.sy, 2.0 * pb.persp, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      };
      drawManifoldPipe(-1, yBot + 0.16, '#0284C7');
      drawManifoldPipe(1, yFluid - 0.10, '#D97706');

      // 3. Back & Inner Tinted Crystal-Cyan Dielectric Fluid Walls
      const b0 = project(-tx, yBot, -tz, yaw, pitch, sc, cx, cy);
      const b1 = project(tx, yBot, -tz, yaw, pitch, sc, cx, cy);
      const b2 = project(tx, yBot, tz, yaw, pitch, sc, cx, cy);
      const b3 = project(-tx, yBot, tz, yaw, pitch, sc, cx, cy);
      const f0 = project(-tx, yFluid, -tz, yaw, pitch, sc, cx, cy);
      const f1 = project(tx, yFluid, -tz, yaw, pitch, sc, cx, cy);
      const f2 = project(tx, yFluid, tz, yaw, pitch, sc, cx, cy);
      const f3 = project(-tx, yFluid, tz, yaw, pitch, sc, cx, cy);
      const r0 = project(-tx, yRim, -tz, yaw, pitch, sc, cx, cy);
      const r1 = project(tx, yRim, -tz, yaw, pitch, sc, cx, cy);
      const r2 = project(tx, yRim, tz, yaw, pitch, sc, cx, cy);
      const r3 = project(-tx, yRim, tz, yaw, pitch, sc, cx, cy);

      drawQuad3D(b0, b1, b2, b3, 'rgba(0, 136, 184, 0.16)', 'rgba(0, 119, 158, 0.35)', 1, w);
      drawQuad3D(b0, b1, f1, f0, 'rgba(0, 148, 198, 0.12)', null, 0, w);
      drawQuad3D(b0, b3, f3, f0, 'rgba(0, 148, 198, 0.10)', null, 0, w);

      // 4. Five Solid Continuous 3D Server Compute Blades + Glowing Warm CPU Dies (Z-sorted back-to-front!)
      const bladeXs = [-0.74, -0.37, 0.0, 0.37, 0.74];
      const bladeItems = bladeXs.map((bx, idx) => ({
        bx,
        idx,
        zSort: project(bx, -0.06, 0, yaw, pitch, sc, cx, cy).z,
      }));
      bladeItems.sort((a, b) => a.zSort - b.zSort);

      bladeItems.forEach(({ bx, idx }) => {
        // Golden bottom PCIe connector edge
        drawBox3D(bx, yBot + 0.04, 0, 0.032, 0.035, 0.48, yaw, pitch, sc, cx, cy, {
          top: '#F5B95F',
          left: '#D97706',
          front: '#B56300',
          right: '#92400E',
          edge: 'rgba(17,19,24,0.5)',
          lw: 0.7,
        }, w);

        // Main solid dark-anodized server compute blade PCB + heatsink body
        drawBox3D(bx, -0.06, 0, 0.052, 0.41, 0.52, yaw, pitch, sc, cx, cy, {
          top: '#E8E6DF',
          left: '#4A5368',
          front: '#2A3140',
          right: '#1B202B',
          edge: 'rgba(245, 245, 243, 0.48)',
          lw: 1.0,
        }, w);

        // Top brushed-aluminum extraction handle bar with emerald status LED
        drawBox3D(bx, 0.365, 0, 0.058, 0.028, 0.53, yaw, pitch, sc, cx, cy, {
          top: '#FAF9F5',
          left: '#CBD5E1',
          front: '#94A3B8',
          right: '#64748B',
          edge: 'rgba(245, 245, 243, 0.65)',
          lw: 0.8,
        }, w);

        // Precision silicon package substrate + glowing satin copper-amber IHS die lids on blade face
        const faceSign = Math.cos(yaw) >= 0 ? 1 : -1;
        const xFace = bx + faceSign * 0.055;
        [-0.20, 0.20].forEach((zDie, dIdx) => {
          const pulse = 0.76 + 0.24 * Math.sin(simT * 2.6 + idx * 0.9 + dIdx);
          // Outer dark silicon package substrate
          const s0 = project(xFace, -0.27, zDie - 0.115, yaw, pitch, sc, cx, cy);
          const s1 = project(xFace, -0.27, zDie + 0.115, yaw, pitch, sc, cx, cy);
          const s2 = project(xFace, -0.03, zDie + 0.115, yaw, pitch, sc, cx, cy);
          const s3 = project(xFace, -0.03, zDie - 0.115, yaw, pitch, sc, cx, cy);
          drawQuad3D(s0, s1, s2, s3, '#11151C', 'rgba(207, 212, 223, 0.36)', 0.75, w);

          // Inner warm satin copper-gold processor heat spreader
          const d0 = project(xFace + faceSign * 0.003, -0.235, zDie - 0.082, yaw, pitch, sc, cx, cy);
          const d1 = project(xFace + faceSign * 0.003, -0.235, zDie + 0.082, yaw, pitch, sc, cx, cy);
          const d2 = project(xFace + faceSign * 0.003, -0.065, zDie + 0.082, yaw, pitch, sc, cx, cy);
          const d3 = project(xFace + faceSign * 0.003, -0.065, zDie - 0.082, yaw, pitch, sc, cx, cy);
          drawQuad3D(
            d0, d1, d2, d3,
            `rgba(217, 119, 6, ${(0.90 * pulse).toFixed(3)})`,
            '#FDE68A',
            0.8,
            w
          );
        });

        // Machined vertical heatsink fin grooves above processor dies
        ctx.save();
        ctx.globalAlpha = w * 0.36;
        ctx.strokeStyle = '#CFD4DF';
        ctx.lineWidth = 0.85;
        for (let f = -3; f <= 3; f += 1) {
          const zFin = f * 0.12;
          const pLo = project(xFace, 0.02, zFin, yaw, pitch, sc, cx, cy);
          const pHi = project(xFace, 0.31, zFin, yaw, pitch, sc, cx, cy);
          ctx.beginPath();
          ctx.moveTo(pLo.sx, pLo.sy);
          ctx.lineTo(pHi.sx, pHi.sy);
          ctx.stroke();
        }
        ctx.restore();

        // Crisp emerald board-health LED on front top corner
        const pLed = project(bx, 0.365, 0.46, yaw, pitch, sc, cx, cy);
        ctx.save();
        ctx.globalAlpha = w;
        ctx.fillStyle = '#10B981';
        ctx.beginPath();
        ctx.arc(pLed.sx, pLed.sy, 2.3 * pLed.persp, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });

      // 5. Color-Shifting Laminar Thermal Plumes Rising Between Blades (Hot Amber -> Cool Cyan -> Emerald)
      ctx.save();
      for (let chIdx = 0; chIdx < 4; chIdx += 1) {
        const xCh = -0.555 + chIdx * 0.37;
        [-0.22, 0.22].forEach((zStr, sIdx) => {
          ctx.beginPath();
          for (let k = 0; k <= 20; k += 1) {
            const u = k / 20;
            const yv = yBot + 0.08 + u * (yFluid - yBot - 0.10);
            const wx = xCh + Math.sin(u * Math.PI * 2.4 - simT * 2.5 + chIdx) * 0.032;
            const wz = zStr + Math.cos(u * Math.PI * 2.0 - simT * 2.1 + sIdx) * 0.035;
            const pt = project(wx, yv, wz, yaw, pitch, sc, cx, cy);
            if (k === 0) ctx.moveTo(pt.sx, pt.sy);
            else ctx.lineTo(pt.sx, pt.sy);
          }
          ctx.strokeStyle = 'rgba(0, 136, 184, 0.34)';
          ctx.lineWidth = 1.15;
          ctx.globalAlpha = w;
          ctx.stroke();
        });
      }

      for (let t = 0; t < tracers.length; t += 1) {
        const tr = tracers[t];
        const prog = (tr.phase + simT * tr.speed) % 1;
        const xCh = -0.555 + tr.ch * 0.37;
        const yv = yBot + 0.08 + prog * (yFluid - yBot - 0.10);
        const sway = Math.sin(prog * Math.PI * 2.5 - simT * 2.4 + tr.ch) * 0.038;
        const pt = project(xCh + sway, yv, tr.zOff * 0.52, yaw, pitch, sc, cx, cy);
        // Smooth thermal color shift: Hot Amber (#EA580C) -> Cool Cyan (#0284C7) -> Cooled Emerald (#0D9488)
        let col = '#0284C7';
        if (prog < 0.34) col = '#EA580C';
        else if (prog < 0.56) col = '#D97706';
        else if (prog > 0.82) col = '#0D9488';
        ctx.globalAlpha = w * Math.sin(prog * Math.PI) * 0.92;
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(pt.sx, pt.sy, (2.1 + prog * 1.1) * pt.persp, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // 6. Live Rippling Translucent Crystal-Cyan Liquid Surface Mesh + Front Glass Walls
      const gridX = 14;
      const gridZ = 8;
      const surfPts = [];
      for (let iz = 0; iz <= gridZ; iz += 1) {
        const row = [];
        const zv = -tz + (iz / gridZ) * (tz * 2);
        for (let ix = 0; ix <= gridX; ix += 1) {
          const u = ix / gridX;
          const xv = -tx + u * (tx * 2);
          const wave =
            Math.sin(u * Math.PI * 3.2 + simT * 2.2 + iz * 0.55) * 0.022 +
            Math.cos((iz / gridZ) * Math.PI * 2.0 - simT * 1.7) * 0.014;
          row.push(project(xv, yFluid + wave, zv, yaw, pitch, sc, cx, cy));
        }
        surfPts.push(row);
      }

      for (let iz = 0; iz < gridZ; iz += 1) {
        for (let ix = 0; ix < gridX; ix += 1) {
          drawQuad3D(
            surfPts[iz][ix],
            surfPts[iz][ix + 1],
            surfPts[iz + 1][ix + 1],
            surfPts[iz + 1][ix],
            (ix + iz) % 2 === 0 ? 'rgba(14, 165, 233, 0.16)' : 'rgba(6, 182, 212, 0.12)',
            'rgba(0, 119, 158, 0.22)',
            0.65,
            w
          );
        }
      }

      // Front glass dielectric walls & crisp luminous stainless tank frame
      drawQuad3D(b3, b2, f2, f3, 'rgba(56, 189, 248, 0.14)', 'rgba(79, 209, 255, 0.45)', 1.0, w);
      drawQuad3D(b2, b1, f1, f2, 'rgba(14, 165, 233, 0.17)', 'rgba(79, 209, 255, 0.45)', 1.0, w);

      ctx.save();
      ctx.globalAlpha = w * 0.86;
      ctx.strokeStyle = 'rgba(245, 245, 243, 0.82)';
      ctx.lineWidth = 1.45;
      ctx.beginPath();
      // Top stainless enclosure rim
      ctx.moveTo(r0.sx, r0.sy);
      ctx.lineTo(r1.sx, r1.sy);
      ctx.lineTo(r2.sx, r2.sy);
      ctx.lineTo(r3.sx, r3.sy);
      ctx.closePath();
      // 4 vertical corner posts
      [
        [b0, r0],
        [b1, r1],
        [b2, r2],
        [b3, r3],
      ].forEach(([pLo, pHi]) => {
        ctx.moveTo(pLo.sx, pLo.sy);
        ctx.lineTo(pHi.sx, pHi.sy);
      });
      ctx.stroke();
      ctx.restore();
    };

    // -----------------------------------------------------------------------
    // SCENE 1: Mission 02 — Twin 3D Steel Lattice High-Voltage Power Towers & Protected Grid Span
    // -----------------------------------------------------------------------
    const renderGridScene = (w, yawBase, pitchBase, baseScale, cx, cy) => {
      const sc = baseScale * lerp(0.88, 1.0, w);
      const yaw = yawBase;
      const pitch = pitchBase;
      const yGround = -0.68;

      // 1. Subtle 3D Regional Utility Corridor Terrain Grid + Concrete Tower Footings
      ctx.save();
      ctx.strokeStyle = 'rgba(245, 245, 243, 0.13)';
      ctx.lineWidth = 0.9;
      ctx.globalAlpha = w;
      for (let ix = -6; ix <= 6; ix += 1) {
        const xv = (ix / 6) * 1.55;
        const p1 = project(xv, yGround, -0.78, yaw, pitch, sc, cx, cy);
        const p2 = project(xv, yGround, 0.78, yaw, pitch, sc, cx, cy);
        ctx.beginPath();
        ctx.moveTo(p1.sx, p1.sy);
        ctx.lineTo(p2.sx, p2.sy);
        ctx.stroke();
      }
      for (let iz = -3; iz <= 3; iz += 1) {
        const zv = (iz / 3) * 0.78;
        const p1 = project(-1.55, yGround, zv, yaw, pitch, sc, cx, cy);
        const p2 = project(1.55, yGround, zv, yaw, pitch, sc, cx, cy);
        ctx.beginPath();
        ctx.moveTo(p1.sx, p1.sy);
        ctx.lineTo(p2.sx, p2.sy);
        ctx.stroke();
      }
      ctx.restore();

      // 1B. 3D Step-Up Substation Transformer Unit Anchored Between Towers at Rear-Center
      const subX = -0.34;
      const subZ = -0.38;
      // Substation concrete pad
      drawBox3D(subX, yGround - 0.02, subZ, 0.28, 0.025, 0.20, yaw, pitch, sc, cx, cy, {
        top: '#475063',
        left: '#323947',
        front: '#232834',
        right: '#171B24',
        edge: 'rgba(245,245,243,0.40)',
        lw: 0.75,
      }, w);
      // Brushed-steel step-up transformer tank + cooling radiator bank
      drawBox3D(subX, yGround + 0.13, subZ, 0.19, 0.13, 0.13, yaw, pitch, sc, cx, cy, {
        top: '#CBD5E1',
        left: '#64748B',
        front: '#475569',
        right: '#334155',
        edge: 'rgba(245, 245, 243, 0.65)',
        lw: 0.9,
      }, w);
      // 3 High-voltage porcelain transformer bushings on top
      [-0.10, 0, 0.10].forEach((bxOff) => {
        const pB0 = project(subX + bxOff, yGround + 0.26, subZ, yaw, pitch, sc, cx, cy);
        const pB1 = project(subX + bxOff, yGround + 0.36, subZ, yaw, pitch, sc, cx, cy);
        ctx.save();
        ctx.globalAlpha = w;
        ctx.strokeStyle = '#0284C7';
        ctx.lineWidth = 3.2 * pB0.persp;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(pB0.sx, pB0.sy);
        ctx.lineTo(pB1.sx, pB1.sy);
        ctx.stroke();
        ctx.restore();
      });

      const towerXs = [-0.94, 0.94];
      const armLevels = [
        { y: 0.16, spanZ: 0.56 },
        { y: 0.46, spanZ: 0.44 },
      ];

      // 2. Draw Two True 3D Tapered Steel Lattice High-Voltage Transmission Towers + Circular Ceramic Disc Insulators
      const drawTransmissionTower = (tx) => {
        // Concrete foundation pad
        drawBox3D(tx, yGround - 0.03, 0, 0.24, 0.035, 0.24, yaw, pitch, sc, cx, cy, {
          top: '#475063',
          left: '#323947',
          front: '#232834',
          right: '#171B24',
          edge: 'rgba(245,245,243,0.45)',
          lw: 0.8,
        }, w);

        const levels = [
          { y: yGround, hw: 0.20, hz: 0.20 },
          { y: -0.34, hw: 0.145, hz: 0.145 },
          { y: -0.04, hw: 0.105, hz: 0.105 },
          { y: 0.24, hw: 0.082, hz: 0.082 },
          { y: 0.54, hw: 0.062, hz: 0.062 },
        ];
        const peak = project(tx, 0.74, 0, yaw, pitch, sc, cx, cy);

        ctx.save();
        ctx.globalAlpha = w;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        // 4 corner steel angles + horizontal collars + X-bracing trusses on all 4 faces
        const corners = levels.map((lv) => [
          project(tx - lv.hw, lv.y, -lv.hz, yaw, pitch, sc, cx, cy),
          project(tx + lv.hw, lv.y, -lv.hz, yaw, pitch, sc, cx, cy),
          project(tx + lv.hw, lv.y, lv.hz, yaw, pitch, sc, cx, cy),
          project(tx - lv.hw, lv.y, lv.hz, yaw, pitch, sc, cx, cy),
        ]);

        // Diagonal X-bracing trusses
        ctx.strokeStyle = 'rgba(203, 213, 225, 0.52)';
        ctx.lineWidth = 1.0;
        ctx.beginPath();
        for (let b = 0; b < levels.length - 1; b += 1) {
          const lo = corners[b];
          const hi = corners[b + 1];
          for (let c = 0; c < 4; c += 1) {
            const nc = (c + 1) % 4;
            ctx.moveTo(lo[c].sx, lo[c].sy);
            ctx.lineTo(hi[nc].sx, hi[nc].sy);
            ctx.moveTo(lo[nc].sx, lo[nc].sy);
            ctx.lineTo(hi[c].sx, hi[c].sy);
            // Horizontal ring girt
            ctx.moveTo(hi[c].sx, hi[c].sy);
            ctx.lineTo(hi[nc].sx, hi[nc].sy);
          }
        }
        ctx.stroke();

        // Main 4 corner structural steel legs + spire peak
        ctx.strokeStyle = '#E2E8F0';
        ctx.lineWidth = 1.85;
        ctx.beginPath();
        for (let c = 0; c < 4; c += 1) {
          ctx.moveTo(corners[0][c].sx, corners[0][c].sy);
          for (let b = 1; b < levels.length; b += 1) {
            ctx.lineTo(corners[b][c].sx, corners[b][c].sy);
          }
          ctx.lineTo(peak.sx, peak.sy);
        }
        ctx.stroke();

        // Double 3D Horizontal Cross-Arms (extending in -Z and +Z) + Hanging Circular Ceramic Disc Insulator Strings
        armLevels.forEach((arm) => {
          const pCenterLo = project(tx, arm.y, 0, yaw, pitch, sc, cx, cy);
          const pCenterHi = project(tx, arm.y + 0.08, 0, yaw, pitch, sc, cx, cy);
          [-arm.spanZ, arm.spanZ].forEach((zTip) => {
            const pTip = project(tx, arm.y, zTip, yaw, pitch, sc, cx, cy);
            ctx.strokeStyle = '#E2E8F0';
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            ctx.moveTo(pCenterLo.sx, pCenterLo.sy);
            ctx.lineTo(pTip.sx, pTip.sy);
            ctx.stroke();

            ctx.strokeStyle = 'rgba(203, 213, 225, 0.64)';
            ctx.lineWidth = 1.1;
            ctx.beginPath();
            ctx.moveTo(pCenterHi.sx, pCenterHi.sy);
            ctx.lineTo(pTip.sx, pTip.sy);
            ctx.stroke();

            // Hanging 4-Disc Circular Ceramic/Polymer Suspension Insulator String
            const pHangEnd = project(tx, arm.y - 0.13, zTip, yaw, pitch, sc, cx, cy);
            ctx.strokeStyle = '#94A3B8';
            ctx.lineWidth = 1.3;
            ctx.beginPath();
            ctx.moveTo(pTip.sx, pTip.sy);
            ctx.lineTo(pHangEnd.sx, pHangEnd.sy);
            ctx.stroke();

            for (let d = 0; d < 4; d += 1) {
              const yd = arm.y - 0.028 - d * 0.031;
              const pd = project(tx, yd, zTip, yaw, pitch, sc, cx, cy);
              ctx.fillStyle = d % 2 === 0 ? '#E0F2FE' : '#38BDF8';
              ctx.strokeStyle = 'rgba(15, 23, 42, 0.75)';
              ctx.lineWidth = 0.75;
              ctx.beginPath();
              ctx.ellipse(pd.sx, pd.sy, 5.2 * pd.persp, 2.1 * pd.persp, 0, 0, Math.PI * 2);
              ctx.fill();
              ctx.stroke();
            }
          });
        });

        ctx.restore();
      };

      // Sort towers back-to-front by camera yaw
      const orderedTowers = towerXs
        .map((tx) => ({ tx, z: project(tx, 0, 0, yaw, pitch, sc, cx, cy).z }))
        .sort((a, b) => a.z - b.z);

      // Draw far tower first, then catenary spans, then near tower? Actually conductors attach to insulator tips across both towers — draw towers then foreground glow!
      drawTransmissionTower(orderedTowers[0].tx);
      drawTransmissionTower(orderedTowers[1].tx);

      // 3. Overhead Lightning Shield Wire + 4 Suspended 3D Catenary Power Conductors
      ctx.save();
      ctx.globalAlpha = w * 0.48;
      ctx.strokeStyle = '#94A3B8';
      ctx.lineWidth = 0.95;
      ctx.beginPath();
      for (let s = 0; s <= 24; s += 1) {
        const u = s / 24;
        const xv = lerp(towerXs[0], towerXs[1], u);
        const yv = 0.74 - Math.sin(u * Math.PI) * 0.08;
        const pt = project(xv, yv, 0, yaw, pitch, sc, cx, cy);
        if (s === 0) ctx.moveTo(pt.sx, pt.sy);
        else ctx.lineTo(pt.sx, pt.sy);
      }
      ctx.stroke();
      ctx.restore();

      // 4 Main High-Load Power Lines + Protective Polymer Durability Sheath + Live Amber Load Waves
      const attachments = [];
      armLevels.forEach((arm, aIdx) => {
        [-arm.spanZ, arm.spanZ].forEach((zTip, sIdx) => {
          attachments.push({ yAttach: arm.y - 0.13, zTip, phaseOff: aIdx * 0.35 + sIdx * 0.5 });
        });
      });

      attachments.forEach((att, cIdx) => {
        const sagAmp = 0.21 + Math.sin(simT * 1.8 + cIdx) * 0.016;

        // Outer continuation spans extending beyond both towers toward horizon
        [
          [-1.56, towerXs[0], 0.10],
          [towerXs[1], 1.56, 0.10],
        ].forEach(([xStart, xEnd, outerDrop]) => {
          ctx.save();
          ctx.globalAlpha = w * 0.45;
          ctx.strokeStyle = '#94A3B8';
          ctx.lineWidth = 1.25;
          ctx.beginPath();
          for (let s = 0; s <= 14; s += 1) {
            const u = s / 14;
            const xv = lerp(xStart, xEnd, u);
            const yv = att.yAttach - (xStart < 0 ? (1 - u) : u) * outerDrop - Math.sin(u * Math.PI) * 0.05;
            const pt = project(xv, yv, att.zTip, yaw, pitch, sc, cx, cy);
            if (s === 0) ctx.moveTo(pt.sx, pt.sy);
            else ctx.lineTo(pt.sx, pt.sy);
          }
          ctx.stroke();
          ctx.restore();
        });

        // Protective Emerald/Cyan Polymer Durability Sheath wrapping high-stress center span (u = 0.20..0.80)
        ctx.save();
        ctx.globalAlpha = w * 0.30;
        ctx.strokeStyle = '#0D9488';
        ctx.lineWidth = 5.4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        for (let s = 6; s <= 26; s += 1) {
          const u = s / 32;
          const xv = lerp(towerXs[0], towerXs[1], u);
          const yv = att.yAttach - Math.sin(u * Math.PI) * sagAmp;
          const pt = project(xv, yv, att.zTip, yaw, pitch, sc, cx, cy);
          if (s === 6) ctx.moveTo(pt.sx, pt.sy);
          else ctx.lineTo(pt.sx, pt.sy);
        }
        ctx.stroke();

        // Main High-Voltage Conductor Cable
        ctx.globalAlpha = w * 0.92;
        ctx.strokeStyle = '#CBD5E1';
        ctx.lineWidth = 1.75;
        ctx.beginPath();
        for (let s = 0; s <= 32; s += 1) {
          const u = s / 32;
          const xv = lerp(towerXs[0], towerXs[1], u);
          const yv = att.yAttach - Math.sin(u * Math.PI) * sagAmp;
          const pt = project(xv, yv, att.zTip, yaw, pitch, sc, cx, cy);
          if (s === 0) ctx.moveTo(pt.sx, pt.sy);
          else ctx.lineTo(pt.sx, pt.sy);
        }
        ctx.stroke();

        // Live High-Load Amber Electrical Surge Pulses calmed into Emerald at Mid-Span Coating
        for (let p = 0; p < 2; p += 1) {
          const u = (simT * 0.38 + p * 0.5 + att.phaseOff) % 1;
          const xv = lerp(towerXs[0], towerXs[1], u);
          const yv = att.yAttach - Math.sin(u * Math.PI) * sagAmp;
          const pt = project(xv, yv, att.zTip, yaw, pitch, sc, cx, cy);
          const inProtectedZone = u > 0.26 && u < 0.74;
          ctx.globalAlpha = w * 0.96;
          ctx.fillStyle = inProtectedZone ? '#0D9488' : '#EA580C';
          ctx.beginPath();
          ctx.arc(pt.sx, pt.sy, 3.3 * pt.persp, 0, Math.PI * 2);
          ctx.fill();

          ctx.globalAlpha = w * 0.38;
          ctx.strokeStyle = inProtectedZone ? '#0284C7' : '#F59E0B';
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.arc(pt.sx, pt.sy, 7.6 * pt.persp, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      });
    };

    // -----------------------------------------------------------------------
    // SCENE 2: Mission 03 — True Z-Sorted 3D Cutaway Electric Motor Stator, Copper Coils & Rare-Earth Magnet Swap
    // -----------------------------------------------------------------------
    const renderMotorScene = (w, yawBase, pitchBase, baseScale, cx, cy) => {
      const sc = baseScale * lerp(0.88, 1.0, w);
      const yaw = yawBase * 0.42;
      const pitch = 0.68 - mouseY * 0.11;

      const rOut = 1.15;
      const rIn = 0.88;
      const rTooth = 0.71;
      const hStator = 0.22;
      const segs = 60;
      const rotorAngle = simT * 0.52;

      // 1. Recessed Dark Machined-Steel Motor End-Bell Floor (y = -hStator) so bore has true enclosed 3D depth!
      ctx.save();
      ctx.globalAlpha = w;
      ctx.fillStyle = '#1E232E';
      ctx.beginPath();
      for (let s = 0; s <= segs; s += 1) {
        const a = (s / segs) * Math.PI * 2;
        const pt = project(Math.cos(a) * (rOut - 0.02), -hStator, Math.sin(a) * (rOut - 0.02), yaw, pitch, sc, cx, cy);
        if (s === 0) ctx.moveTo(pt.sx, pt.sy);
        else ctx.lineTo(pt.sx, pt.sy);
      }
      ctx.closePath();
      ctx.fill();

      // Subtle concentric machined end-bell ring inside bore floor
      ctx.strokeStyle = 'rgba(244, 242, 236, 0.14)';
      ctx.lineWidth = 1;
      [0.58, 0.72].forEach((rFloor) => {
        ctx.beginPath();
        for (let s = 0; s <= 48; s += 1) {
          const a = (s / 48) * Math.PI * 2;
          const pt = project(Math.cos(a) * rFloor, -hStator + 0.005, Math.sin(a) * rFloor, yaw, pitch, sc, cx, cy);
          if (s === 0) ctx.moveTo(pt.sx, pt.sy);
          else ctx.lineTo(pt.sx, pt.sy);
        }
        ctx.stroke();
      });
      ctx.restore();

      // 2. Unified Painter's Z-Sorted 3D Polygon List (Stator Walls + 12 Copper Windings + Rotor + Top Annular Ring!)
      //    Guarantees front stator rim ALWAYS occludes the lower bodies of front copper coils cleanly!
      const polys = [];
      const pushPoly = (pts, fill, stroke = null, lw = 0.6, zBias = 0) => {
        let sumZ = 0;
        for (let i = 0; i < pts.length; i += 1) sumZ += pts[i].z;
        polys.push({ z: sumZ / pts.length + zBias, pts, fill, stroke, lw });
      };

      // 2A. Stator Outer Wall, Inner Bore Wall, and Brushed-Steel Top Annular Ring
      for (let s = 0; s < segs; s += 1) {
        const a0 = (s / segs) * Math.PI * 2;
        const a1 = ((s + 1) / segs) * Math.PI * 2;
        const c0 = Math.cos(a0), s0 = Math.sin(a0);
        const c1 = Math.cos(a1), s1 = Math.sin(a1);

        const oB0 = project(c0 * rOut, -hStator, s0 * rOut, yaw, pitch, sc, cx, cy);
        const oB1 = project(c1 * rOut, -hStator, s1 * rOut, yaw, pitch, sc, cx, cy);
        const oT1 = project(c1 * rOut, hStator, s1 * rOut, yaw, pitch, sc, cx, cy);
        const oT0 = project(c0 * rOut, hStator, s0 * rOut, yaw, pitch, sc, cx, cy);
        const shadeO = 0.5 + 0.5 * Math.cos(a0 - 0.85);
        const vO = Math.round(lerp(46, 128, shadeO));
        pushPoly([oB0, oB1, oT1, oT0], `rgb(${vO},${vO + 4},${vO + 12})`);

        const iB0 = project(c0 * rIn, -hStator, s0 * rIn, yaw, pitch, sc, cx, cy);
        const iB1 = project(c1 * rIn, -hStator, s1 * rIn, yaw, pitch, sc, cx, cy);
        const iT1 = project(c1 * rIn, hStator, s1 * rIn, yaw, pitch, sc, cx, cy);
        const iT0 = project(c0 * rIn, hStator, s0 * rIn, yaw, pitch, sc, cx, cy);
        const shadeI = 0.5 + 0.5 * Math.cos(a0 + Math.PI - 0.85);
        const vI = Math.round(lerp(34, 92, shadeI));
        pushPoly([iB0, iB1, iT1, iT0], `rgb(${vI},${vI + 3},${vI + 9})`);

        // Top laminated steel ring (slight +0.025 Z-bias on top cap so it cleanly caps vertical walls)
        pushPoly(
          [oT0, oT1, iT1, iT0],
          s % 2 === 0 ? '#EAE7DF' : '#DDD9CF',
          'rgba(17,19,24,0.14)',
          0.5,
          0.025
        );
      }

      // 2B. Twelve Inward 3D Copper Stator Windings (satin architectural copper #F0BD7A / #C66F10 / #7C4006)
      //     Seated strictly inside the bore (rIn -> rTooth, y = -hStator+0.03 .. hStator-0.015) so they NEVER poke over outer rim!
      const poleCount = 12;
      for (let p = 0; p < poleCount; p += 1) {
        const aC = (p / poleCount) * Math.PI * 2;
        const da = 0.135;
        const aL = aC - da;
        const aR = aC + da;
        const rBack = rIn - 0.008;
        const rFront = rTooth;
        const yHi = hStator - 0.012;
        const yLo = -hStator + 0.03;

        const t0 = project(Math.cos(aL) * rBack, yHi, Math.sin(aL) * rBack, yaw, pitch, sc, cx, cy);
        const t1 = project(Math.cos(aR) * rBack, yHi, Math.sin(aR) * rBack, yaw, pitch, sc, cx, cy);
        const t2 = project(Math.cos(aR) * rFront, yHi, Math.sin(aR) * rFront, yaw, pitch, sc, cx, cy);
        const t3 = project(Math.cos(aL) * rFront, yHi, Math.sin(aL) * rFront, yaw, pitch, sc, cx, cy);

        const b0 = project(Math.cos(aL) * rBack, yLo, Math.sin(aL) * rBack, yaw, pitch, sc, cx, cy);
        const b1 = project(Math.cos(aR) * rBack, yLo, Math.sin(aR) * rBack, yaw, pitch, sc, cx, cy);
        const b2 = project(Math.cos(aR) * rFront, yLo, Math.sin(aR) * rFront, yaw, pitch, sc, cx, cy);
        const b3 = project(Math.cos(aL) * rFront, yLo, Math.sin(aL) * rFront, yaw, pitch, sc, cx, cy);

        // Inner pole face, two side cheeks, and top satin-copper winding face
        pushPoly([t3, t2, b2, b3], '#B85E0B', '#5C2D04', 0.75);
        pushPoly([t0, t3, b3, b0], '#9A4B07', '#5C2D04', 0.65);
        pushPoly([t1, t2, b2, b1], '#9A4B07', '#5C2D04', 0.65);
        pushPoly([t0, t1, t2, t3], '#E89B42', '#6E3605', 0.85, 0.018);
      }

      // 2C. Spinning 3D Cylindrical Slotted Rotor Core (r = 0.49)
      const rRotor = 0.49;
      const hRotor = 0.23;
      const rotorSegs = 40;
      const pRotorCenter = project(0, hRotor, 0, yaw, pitch, sc, cx, cy);
      for (let s = 0; s < rotorSegs; s += 1) {
        const a0 = rotorAngle + (s / rotorSegs) * Math.PI * 2;
        const a1 = rotorAngle + ((s + 1) / rotorSegs) * Math.PI * 2;
        const pB0 = project(Math.cos(a0) * rRotor, -hStator + 0.02, Math.sin(a0) * rRotor, yaw, pitch, sc, cx, cy);
        const pB1 = project(Math.cos(a1) * rRotor, -hStator + 0.02, Math.sin(a1) * rRotor, yaw, pitch, sc, cx, cy);
        const pT1 = project(Math.cos(a1) * rRotor, hRotor, Math.sin(a1) * rRotor, yaw, pitch, sc, cx, cy);
        const pT0 = project(Math.cos(a0) * rRotor, hRotor, Math.sin(a0) * rRotor, yaw, pitch, sc, cx, cy);
        const sh = 0.5 + 0.5 * Math.cos(a0 - 0.8);
        const vr = Math.round(lerp(54, 140, sh));
        pushPoly([pB0, pB1, pT1, pT0], `rgb(${vr},${vr + 4},${vr + 11})`);
        pushPoly([pT0, pT1, pRotorCenter], '#EFECE4', null, 0, 0.022);
      }

      // 2D. Eight Embedded Rotor Permanent Magnets Actively Swapping:
      //     Scarce Rare-Earth (Muted Amethyst #B983DC) -> Abundant Alloy (Satin Emerald-Teal #149E7A)
      for (let m = 0; m < 8; m += 1) {
        const aM = rotorAngle + (m / 8) * Math.PI * 2;
        const cycle = (simT * 0.34 + m / 8) % 1;
        const isSwapped = cycle > 0.34;
        const swapPulse = Math.exp(-Math.pow((cycle - 0.34) / 0.085, 2));
        const liftY = swapPulse * 0.15;

        const da = 0.135;
        const rInM = 0.27;
        const rOutM = 0.44;
        const yTopM = hRotor + 0.022 + liftY;
        const yBotM = hRotor - 0.05 + liftY;

        const mT0 = project(Math.cos(aM - da) * rInM, yTopM, Math.sin(aM - da) * rInM, yaw, pitch, sc, cx, cy);
        const mT1 = project(Math.cos(aM + da) * rInM, yTopM, Math.sin(aM + da) * rInM, yaw, pitch, sc, cx, cy);
        const mT2 = project(Math.cos(aM + da) * rOutM, yTopM, Math.sin(aM + da) * rOutM, yaw, pitch, sc, cx, cy);
        const mT3 = project(Math.cos(aM - da) * rOutM, yTopM, Math.sin(aM - da) * rOutM, yaw, pitch, sc, cx, cy);

        const mB0 = project(Math.cos(aM - da) * rInM, yBotM, Math.sin(aM - da) * rInM, yaw, pitch, sc, cx, cy);
        const mB1 = project(Math.cos(aM + da) * rInM, yBotM, Math.sin(aM + da) * rInM, yaw, pitch, sc, cx, cy);
        const mB2 = project(Math.cos(aM + da) * rOutM, yBotM, Math.sin(aM + da) * rOutM, yaw, pitch, sc, cx, cy);
        const mB3 = project(Math.cos(aM - da) * rOutM, yBotM, Math.sin(aM - da) * rOutM, yaw, pitch, sc, cx, cy);

        const topCol = isSwapped ? '#34D399' : '#D46BFF';
        const sideCol = isSwapped ? '#0D9488' : '#7E22CE';
        pushPoly([mT3, mT2, mB2, mB3], sideCol, 'rgba(245, 245, 243, 0.45)', 0.7, 0.03);
        pushPoly([mT0, mT3, mB3, mB0], sideCol, 'rgba(245, 245, 243, 0.45)', 0.65, 0.03);
        pushPoly([mT1, mT2, mB2, mB1], sideCol, 'rgba(245, 245, 243, 0.45)', 0.65, 0.03);
        pushPoly([mT0, mT1, mT2, mT3], topCol, 'rgba(245, 245, 243, 0.70)', 0.85, 0.042);
      }

      // Execute single unified back-to-front Z-sorted paint pass!
      polys.sort((a, b) => a.z - b.z);
      ctx.save();
      ctx.globalAlpha = w;
      for (let i = 0; i < polys.length; i += 1) {
        const q = polys[i];
        ctx.beginPath();
        ctx.moveTo(q.pts[0].sx, q.pts[0].sy);
        for (let k = 1; k < q.pts.length; k += 1) ctx.lineTo(q.pts[k].sx, q.pts[k].sy);
        ctx.closePath();
        ctx.fillStyle = q.fill;
        ctx.fill();
        if (q.stroke) {
          ctx.strokeStyle = q.stroke;
          ctx.lineWidth = q.lw;
          ctx.stroke();
        }
      }
      ctx.restore();

      // 3. Crisp Machined Rim Outlines on Top Faces (Stator Outer, Stator Bore, Rotor Top)
      [
        { rad: rOut, y: hStator, lw: 1.45, al: 0.86 },
        { rad: rIn, y: hStator, lw: 1.15, al: 0.72 },
        { rad: rRotor, y: hRotor, lw: 1.25, al: 0.82 },
      ].forEach((rim) => {
        ctx.save();
        ctx.globalAlpha = w * rim.al;
        ctx.strokeStyle = 'rgba(245, 245, 243, 0.55)';
        ctx.lineWidth = rim.lw;
        ctx.beginPath();
        for (let s = 0; s <= segs; s += 1) {
          const a = (s / segs) * Math.PI * 2;
          const pt = project(Math.cos(a) * rim.rad, rim.y, Math.sin(a) * rim.rad, yaw, pitch, sc, cx, cy);
          if (s === 0) ctx.moveTo(pt.sx, pt.sy);
          else ctx.lineTo(pt.sx, pt.sy);
        }
        ctx.stroke();
        ctx.restore();
      });

      // 4. Sculpted 3D Cyan Magnetic Dipole Flux Loops Arching Across the Air Gap (#0284C7)
      ctx.save();
      for (let f = 0; f < 8; f += 1) {
        const aMag = rotorAngle + (f / 8) * Math.PI * 2;
        [-0.08, 0.08].forEach((aOff, sIdx) => {
          ctx.strokeStyle = sIdx === 0 ? 'rgba(2, 132, 199, 0.68)' : 'rgba(13, 148, 136, 0.46)';
          ctx.lineWidth = sIdx === 0 ? 1.35 : 0.95;
          ctx.globalAlpha = w;
          ctx.beginPath();
          for (let s = 0; s <= 18; s += 1) {
            const u = s / 18;
            const ang = aMag + aOff + Math.sin(u * Math.PI) * 0.20;
            const rad = lerp(0.42, 0.77, u);
            const yArc = hRotor + 0.02 + Math.sin(u * Math.PI) * 0.16;
            const pt = project(Math.cos(ang) * rad, yArc, Math.sin(ang) * rad, yaw, pitch, sc, cx, cy);
            if (s === 0) ctx.moveTo(pt.sx, pt.sy);
            else ctx.lineTo(pt.sx, pt.sy);
          }
          ctx.stroke();
        });

        // Flowing cyan magnetic flux bead bridging rotor magnet -> copper stator pole
        const uB = (simT * 0.72 + f / 8) % 1;
        const angB = aMag + Math.sin(uB * Math.PI) * 0.20;
        const radB = lerp(0.42, 0.77, uB);
        const yB = hRotor + 0.02 + Math.sin(uB * Math.PI) * 0.16;
        const pb = project(Math.cos(angB) * radB, yB, Math.sin(angB) * radB, yaw, pitch, sc, cx, cy);
        ctx.globalAlpha = w * Math.sin(uB * Math.PI) * 0.95;
        ctx.fillStyle = '#0284C7';
        ctx.beginPath();
        ctx.arc(pb.sx, pb.sy, 2.3 * pb.persp, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // 5. Central Machined Steel Drive Shaft Spindle & Keyway Cap
      const rShaft = 0.125;
      const pShBot = project(0, hRotor, 0, yaw, pitch, sc, cx, cy);
      const pShTop = project(0, hRotor + 0.22, 0, yaw, pitch, sc, cx, cy);
      ctx.save();
      ctx.globalAlpha = w;
      ctx.strokeStyle = '#2B313E';
      ctx.lineWidth = rShaft * 2 * sc * pShTop.persp;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(pShBot.sx, pShBot.sy);
      ctx.lineTo(pShTop.sx, pShTop.sy);
      ctx.stroke();

      ctx.fillStyle = '#FAF9F5';
      ctx.strokeStyle = 'rgba(245, 245, 243, 0.75)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(pShTop.sx, pShTop.sy, rShaft * sc * pShTop.persp, rShaft * 0.58 * sc * pShTop.persp, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    };

    let smoothM = 0;
    let simT = 0;
    let inView = false;
    let rafId = null;
    let lastNow = performance.now();

    const drawFrame = (dt, immediate = false) => {
      runtimeState.missionsFrames += 1;
      smoothM = immediate ? targetM : lerp(smoothM, targetM, Math.min(1, dt * 6.5));
      mouseX = lerp(mouseX, mouseTX, Math.min(1, dt * 5.0));
      mouseY = lerp(mouseY, mouseTY, Math.min(1, dt * 5.0));
      if (!prefersReducedMotion()) simT += dt;

      const t01 = smoothstep(0.0, 1.0, smoothM);
      const t12 = smoothstep(1.0, 2.0, smoothM);
      const w0 = 1 - t01;
      const w1 = t01 * (1 - t12);
      const w2 = t12;

      ctx.clearRect(0, 0, cw, ch);

      const cx = cw * 0.50;
      const cy = ch * 0.49;
      const scale = Math.min(cw, ch) * (cw > ch * 1.35 ? 0.342 : 0.305);
      const baseYaw = lerp(lerp(0.54, 0.38, t01), 0.30, t12);
      const yaw = baseYaw + Math.sin(simT * 0.28) * 0.16 + mouseX * 0.22;
      const pitch = lerp(lerp(0.42, 0.32, t01), 0.68, t12) - mouseY * 0.12;

      // Contained subtle floor reflection halo (strictly inside canvas bounds)
      const shY = Math.min(ch - scale * 0.22, cy + scale * 0.98);
      const shGrad = ctx.createRadialGradient(cx, shY, 8, cx, shY, scale * 1.05);
      shGrad.addColorStop(0, 'rgba(245, 245, 243, 0.045)');
      shGrad.addColorStop(0.55, 'rgba(245, 245, 243, 0.014)');
      shGrad.addColorStop(1, 'rgba(245, 245, 243, 0)');
      ctx.fillStyle = shGrad;
      ctx.beginPath();
      ctx.ellipse(cx, shY, scale * 1.05, scale * 0.18, 0, 0, Math.PI * 2);
      ctx.fill();

      if (w0 > 0.015) renderCoolingScene(w0, yaw, pitch, scale, cx, cy);
      if (w1 > 0.015) renderGridScene(w1, yaw, pitch, scale, cx, cy);
      if (w2 > 0.015) renderMotorScene(w2, yaw, pitch, scale, cx, cy);

      ctx.globalAlpha = 1;
    };

    const isActVisible = () => (isCinemaMode() ? cinemaState.actVisible[3] : inView);

    const tick = (now) => {
      rafId = null;
      if (!isActVisible() || document.hidden) return;
      const dt = clamp((now - lastNow) / 1000, 0.001, 0.05);
      lastNow = now;
      drawFrame(dt, false);
      if (!prefersReducedMotion()) rafId = requestAnimationFrame(tick);
    };

    const start = () => {
      if (rafId !== null || !isActVisible() || document.hidden) return;
      lastNow = performance.now();
      if (prefersReducedMotion()) drawFrame(0.016, true);
      else rafId = requestAnimationFrame(tick);
    };

    let wasMissionsActActive = false;
    cinemaState.listeners.push(() => {
      const nowActive = cinemaState.activeAct === 3;
      if (cinemaState.actVisible[3]) {
        syncSize();
        if (nowActive && !wasMissionsActActive) {
          drawFrame(0.016, true);
        }
        start();
      }
      wasMissionsActActive = nowActive;
    });

    if ('IntersectionObserver' in window) {
      new IntersectionObserver(
        (entries) => {
          inView = entries[0].isIntersecting;
          if (inView) start();
        },
        { threshold: 0.01 }
      ).observe(act);
    } else {
      inView = true;
      start();
    }
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && isActVisible()) start();
    });
    drawFrame(0.016, true);
  }

  // =========================================================================
  // 6B. ACT 04 — Live 3D Isometric Architectural Blueprints (#findings-diagram-canvas)
  // =========================================================================
  function initFindingsDiagram() {
    const band = document.getElementById('findings');
    const canvas = document.getElementById('findings-diagram-canvas');
    const captionEl = document.getElementById('findings-diagram-caption');
    if (!band || !canvas) return null;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    const CAPTIONS = [
      'FIG 01 \u00B7 3D isometric dielectric immersion flow \u00B7 20\u201395 \u00B0C',
      'FIG 02 \u00B7 3D physics screening prism \u00B7 0 ppm PFAS \u00B7 \u226538 kV/mm',
      'FIG 03 \u00B7 3D blinded verification vault \u00B7 sealed core IP isolation',
    ];

    let cw = 520;
    let ch = 430;
    const syncSize = () => {
      const r = canvas.getBoundingClientRect();
      cw = Math.round(r.width) > 20 ? Math.round(r.width) : 340;
      ch = Math.round(r.height) > 20 ? Math.round(r.height) : 180;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(cw * dpr);
      canvas.height = Math.round(ch * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    syncSize();
    if ('ResizeObserver' in window) {
      new ResizeObserver(syncSize).observe(canvas);
    } else {
      window.addEventListener('resize', syncSize, { passive: true });
    }

    let mouseTX = 0;
    let mouseTY = 0;
    let mouseX = 0;
    let mouseY = 0;
    if (finePointer() && !prefersReducedMotion()) {
      canvas.addEventListener('pointermove', (e) => {
        const r = canvas.getBoundingClientRect();
        mouseTX = clamp(((e.clientX - r.left) / Math.max(r.width, 1) - 0.5) * 2, -1, 1);
        mouseTY = clamp(((e.clientY - r.top) / Math.max(r.height, 1) - 0.5) * 2, -1, 1);
      }, { passive: true });
      canvas.addEventListener('pointerleave', () => {
        mouseTX = 0;
        mouseTY = 0;
      });
    }

    let currentTab = 0;
    let simT = 0;
    let inView = false;
    let rafId = null;
    let lastNow = performance.now();

    const proj3 = (x, y, z, yaw, pitch, scale, cx, cy) => {
      const cyw = Math.cos(yaw);
      const syw = Math.sin(yaw);
      const x1 = x * cyw - z * syw;
      const z1 = x * syw + z * cyw;
      const cp = Math.cos(pitch);
      const sp = Math.sin(pitch);
      const y2 = y * cp - z1 * sp;
      const z2 = y * sp + z1 * cp;
      const camD = 5.4;
      const persp = camD / (camD - z2);
      return { sx: cx + x1 * scale * persp, sy: cy - y2 * scale * persp, z: z2, persp };
    };

    const drawIsoPrism = (cx0, cy0, cz0, hx, hy, hz, yaw, pitch, scale, cx, cy, fills) => {
      const pts = [
        proj3(cx0 - hx, cy0 - hy, cz0 - hz, yaw, pitch, scale, cx, cy), // 0: ---
        proj3(cx0 + hx, cy0 - hy, cz0 - hz, yaw, pitch, scale, cx, cy), // 1: +--
        proj3(cx0 + hx, cy0 - hy, cz0 + hz, yaw, pitch, scale, cx, cy), // 2: +-+
        proj3(cx0 - hx, cy0 - hy, cz0 + hz, yaw, pitch, scale, cx, cy), // 3: --+
        proj3(cx0 - hx, cy0 + hy, cz0 - hz, yaw, pitch, scale, cx, cy), // 4: -+-
        proj3(cx0 + hx, cy0 + hy, cz0 - hz, yaw, pitch, scale, cx, cy), // 5: ++-
        proj3(cx0 + hx, cy0 + hy, cz0 + hz, yaw, pitch, scale, cx, cy), // 6: +++
        proj3(cx0 - hx, cy0 + hy, cz0 + hz, yaw, pitch, scale, cx, cy), // 7: -++
      ];
      const faces = [
        { idx: [4, 5, 6, 7], col: fills.top },
        { idx: [0, 3, 7, 4], col: fills.left },
        { idx: [3, 2, 6, 7], col: fills.front },
        { idx: [1, 2, 6, 5], col: fills.right },
        { idx: [0, 1, 5, 4], col: fills.back },
      ];
      faces.forEach((f) => {
        f.avgZ = (pts[f.idx[0]].z + pts[f.idx[1]].z + pts[f.idx[2]].z + pts[f.idx[3]].z) * 0.25;
      });
      faces.sort((a, b) => a.avgZ - b.avgZ);
      // Draw front-most 3 visible faces cleanly
      for (let i = 2; i < faces.length; i += 1) {
        const f = faces[i];
        ctx.fillStyle = f.col;
        ctx.strokeStyle = fills.edge;
        ctx.lineWidth = 0.85;
        ctx.beginPath();
        ctx.moveTo(pts[f.idx[0]].sx, pts[f.idx[0]].sy);
        for (let k = 1; k < 4; k += 1) ctx.lineTo(pts[f.idx[k]].sx, pts[f.idx[k]].sy);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    };

    const drawGridBackdrop = () => {
      ctx.save();
      ctx.strokeStyle = 'rgba(245, 245, 243, 0.05)';
      ctx.lineWidth = 1;
      const step = 32;
      for (let x = step; x < cw; x += step) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, ch);
        ctx.stroke();
      }
      for (let y = step; y < ch; y += step) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(cw, y);
        ctx.stroke();
      }
      // Corner architectural registration ticks
      ctx.strokeStyle = 'rgba(245, 245, 243, 0.36)';
      ctx.lineWidth = 1.2;
      const m = 12;
      const tl = 10;
      [
        [m, m, 1, 1],
        [cw - m, m, -1, 1],
        [m, ch - m, 1, -1],
        [cw - m, ch - m, -1, -1],
      ].forEach(([x, y, dx, dy]) => {
        ctx.beginPath();
        ctx.moveTo(x, y + dy * tl);
        ctx.lineTo(x, y);
        ctx.lineTo(x + dx * tl, y);
        ctx.stroke();
      });
      ctx.restore();
    };

    const drawTab0Thermal = () => {
      const cx = cw * 0.49;
      const cy = ch * 0.53;
      const scale = Math.min(cw, ch) * 0.34;
      const yaw = 0.54 + Math.sin(simT * 0.28) * 0.12 + mouseX * 0.14;
      const pitch = 0.44 - mouseY * 0.10;

      // Subtle luminous floor reflection
      const sh = ctx.createRadialGradient(cx, cy + scale * 0.92, 6, cx, cy + scale * 0.92, scale * 1.15);
      sh.addColorStop(0, 'rgba(79, 209, 255, 0.09)');
      sh.addColorStop(1, 'rgba(79, 209, 255, 0)');
      ctx.fillStyle = sh;
      ctx.beginPath();
      ctx.ellipse(cx, cy + scale * 0.92, scale * 1.15, scale * 0.24, 0, 0, Math.PI * 2);
      ctx.fill();

      const bx = 0.96;
      const bz = 0.62;
      const yB = -0.52;
      const yT = 0.52;
      const bot = [
        proj3(-bx, yB, -bz, yaw, pitch, scale, cx, cy),
        proj3(bx, yB, -bz, yaw, pitch, scale, cx, cy),
        proj3(bx, yB, bz, yaw, pitch, scale, cx, cy),
        proj3(-bx, yB, bz, yaw, pitch, scale, cx, cy),
      ];
      const top = [
        proj3(-bx, yT, -bz, yaw, pitch, scale, cx, cy),
        proj3(bx, yT, -bz, yaw, pitch, scale, cx, cy),
        proj3(bx, yT, bz, yaw, pitch, scale, cx, cy),
        proj3(-bx, yT, bz, yaw, pitch, scale, cx, cy),
      ];

      // Subtle crystal-cyan dielectric bath base wash
      ctx.fillStyle = 'rgba(2, 132, 199, 0.11)';
      ctx.beginPath();
      ctx.moveTo(bot[0].sx, bot[0].sy);
      for (let k = 1; k < 4; k += 1) ctx.lineTo(bot[k].sx, bot[k].sy);
      ctx.closePath();
      ctx.fill();

      // Back enclosure struts
      ctx.strokeStyle = 'rgba(245, 245, 243, 0.32)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      for (let k = 0; k < 4; k += 1) {
        const nk = (k + 1) % 4;
        ctx.moveTo(bot[k].sx, bot[k].sy);
        ctx.lineTo(bot[nk].sx, bot[nk].sy);
        ctx.moveTo(bot[k].sx, bot[k].sy);
        ctx.lineTo(top[k].sx, top[k].sy);
      }
      ctx.stroke();

      // 6 Lit 3D Isometric Submerged Server Blades (sorted back-to-front)
      const bladeOrder = [];
      for (let i = 0; i < 6; i += 1) {
        const xPos = (i - 2.5) * 0.30;
        const pCenter = proj3(xPos, -0.04, 0, yaw, pitch, scale, cx, cy);
        bladeOrder.push({ i, xPos, z: pCenter.z });
      }
      bladeOrder.sort((a, b) => a.z - b.z);
      const bladeFills = {
        top: '#F7F6F2',
        left: '#A6B0C2',
        front: '#495266',
        right: '#262C38',
        back: '#323846',
        edge: 'rgba(245, 245, 243, 0.45)',
      };
      bladeOrder.forEach((b) => {
        drawIsoPrism(b.xPos, -0.05, 0, 0.045, 0.36, 0.44, yaw, pitch, scale, cx, cy, bladeFills);
      });

      // Rising 3D laminar thermal streamlines + color-shifting tracer beads (Warm Amber -> Cool Cyan)
      for (let s = 0; s < 5; s += 1) {
        const sx0 = (s - 2.0) * 0.30;
        ctx.strokeStyle = 'rgba(2, 132, 199, 0.34)';
        ctx.lineWidth = 1.0;
        ctx.beginPath();
        for (let k = 0; k <= 18; k += 1) {
          const u = k / 18;
          const yv = -0.44 + u * 0.88;
          const zv = Math.sin(u * Math.PI * 2.4 - simT * 2.5 + s) * 0.14;
          const pt = proj3(sx0, yv, zv, yaw, pitch, scale, cx, cy);
          if (k === 0) ctx.moveTo(pt.sx, pt.sy);
          else ctx.lineTo(pt.sx, pt.sy);
        }
        ctx.stroke();

        for (let p = 0; p < 2; p += 1) {
          const prog = (simT * 0.42 + s * 0.18 + p * 0.5) % 1;
          const yv = -0.44 + prog * 0.88;
          const zv = Math.sin(prog * Math.PI * 2.4 - simT * 2.5 + s) * 0.14;
          const pt = proj3(sx0, yv, zv, yaw, pitch, scale, cx, cy);
          ctx.fillStyle = prog < 0.42 ? '#EA580C' : prog > 0.78 ? '#0D9488' : '#0284C7';
          ctx.beginPath();
          ctx.arc(pt.sx, pt.sy, 2.6 * pt.persp, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 3D undulating cyan liquid meniscus plane at y = +0.42
      ctx.strokeStyle = 'rgba(2, 132, 199, 0.46)';
      ctx.lineWidth = 1.0;
      for (let rz = -2; rz <= 2; rz += 1) {
        const zv = (rz / 2.6) * bz;
        ctx.beginPath();
        for (let k = 0; k <= 20; k += 1) {
          const u = k / 20;
          const xv = -bx + u * (bx * 2);
          const wv = Math.sin(u * Math.PI * 3 + simT * 2.1 + rz) * 0.024;
          const pt = proj3(xv, 0.42 + wv, zv, yaw, pitch, scale, cx, cy);
          if (k === 0) ctx.moveTo(pt.sx, pt.sy);
          else ctx.lineTo(pt.sx, pt.sy);
        }
        ctx.stroke();
      }

      // Crisp foreground top rim
      ctx.strokeStyle = 'rgba(245, 245, 243, 0.85)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(top[0].sx, top[0].sy);
      for (let k = 1; k < 4; k += 1) ctx.lineTo(top[k].sx, top[k].sy);
      ctx.closePath();
      ctx.stroke();

      // 3D External Return Manifold on Right Face
      const mPts = [
        proj3(bx, 0.34, 0, yaw, pitch, scale, cx, cy),
        proj3(bx + 0.30, 0.34, 0, yaw, pitch, scale, cx, cy),
        proj3(bx + 0.30, -0.34, 0, yaw, pitch, scale, cx, cy),
        proj3(bx, -0.34, 0, yaw, pitch, scale, cx, cy),
      ];
      ctx.strokeStyle = 'rgba(245, 245, 243, 0.48)';
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(mPts[0].sx, mPts[0].sy);
      for (let k = 1; k < 4; k += 1) ctx.lineTo(mPts[k].sx, mPts[k].sy);
      ctx.stroke();
      ctx.setLineDash([]);

      const retP = (simT * 0.38) % 1;
      const rBead = proj3(bx + 0.30, 0.34 - retP * 0.68, 0, yaw, pitch, scale, cx, cy);
      ctx.fillStyle = '#4FD1FF';
      ctx.beginPath();
      ctx.arc(rBead.sx, rBead.sy, 3.0, 0, Math.PI * 2);
      ctx.fill();

      // Corner blueprint labels (responsive on narrow mobile canvases)
      const narrowCv = cw < 430;
      const padX = 22;
      ctx.font = narrowCv ? '500 8.8px "Geist Mono", monospace' : '500 10px "Geist Mono", monospace';
      ctx.fillStyle = '#F5F5F3';
      ctx.textAlign = 'left';
      ctx.fillText('SINGLE-PHASE ESTER BATH', padX, 25);
      ctx.fillStyle = 'rgba(245, 245, 243, 0.68)';
      ctx.textAlign = 'right';
      ctx.fillText(narrowCv ? '0 PPM PFAS' : '0 PPM PFAS \u00B7 ISO VIEW', cw - padX, 25);
      ctx.fillStyle = 'rgba(245, 245, 243, 0.56)';
      ctx.textAlign = 'left';
      ctx.fillText('20 \u00B0C COOL RETURN', padX, ch - 16);
      ctx.textAlign = 'right';
      ctx.fillText(narrowCv ? 'COMPUTE ARRAY' : 'SUBMERGED COMPUTE ARRAY', cw - padX, ch - 16);
    };

    const drawTab1Specs = () => {
      const narrowCv = cw < 430;
      const cx = cw * 0.50;
      const cy = ch * 0.56;
      const scale = Math.min(cw, ch) * (narrowCv ? 0.282 : 0.285);
      const yaw = simT * 0.14 + mouseX * 0.18;
      const pitch = 0.54 - mouseY * 0.10;

      const axes = [
        { label: '0 PPM PFAS', val: 1.0, h: 0.62 },
        { label: '\u226538 kV/MM', val: 0.94, h: 0.56 },
        { label: '\u2265165 \u00B0C FLASH', val: 0.90, h: 0.52 },
        { label: 'SEAL COMP.', val: 0.88, h: 0.48 },
        { label: 'SCALE COST', val: 0.84, h: 0.44 },
      ];

      // 3D Isometric Polar Calibration Floor Rings (y = -0.26)
      const yFloor = -0.26;
      [0.36, 0.68, 1.0].forEach((mult, idx) => {
        ctx.strokeStyle = idx === 2 ? 'rgba(245, 245, 243, 0.38)' : 'rgba(245, 245, 243, 0.16)';
        ctx.lineWidth = idx === 2 ? 1.3 : 0.95;
        ctx.beginPath();
        for (let s = 0; s <= 48; s += 1) {
          const a = (s / 48) * Math.PI * 2;
          const pt = proj3(Math.cos(a) * mult, yFloor, Math.sin(a) * mult, yaw, pitch, scale, cx, cy);
          if (s === 0) ctx.moveTo(pt.sx, pt.sy);
          else ctx.lineTo(pt.sx, pt.sy);
        }
        ctx.stroke();
      });

      const floorOrigin = proj3(0, yFloor, 0, yaw, pitch, scale, cx, cy);
      const basePts = [];
      const topPts = [];

      axes.forEach((ax, i) => {
        const a = (i / axes.length) * Math.PI * 2;
        const r = ax.val * (0.96 + Math.sin(simT * 1.7 + i) * 0.02);
        const px = Math.cos(a) * r;
        const pz = Math.sin(a) * r;
        const pEdge = proj3(Math.cos(a) * 1.02, yFloor, Math.sin(a) * 1.02, yaw, pitch, scale, cx, cy);
        ctx.strokeStyle = 'rgba(245, 245, 243, 0.20)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(floorOrigin.sx, floorOrigin.sy);
        ctx.lineTo(pEdge.sx, pEdge.sy);
        ctx.stroke();

        basePts.push(proj3(px, yFloor, pz, yaw, pitch, scale, cx, cy));
        topPts.push(proj3(px, yFloor + ax.h, pz, yaw, pitch, scale, cx, cy));
      });

      // Extruded 3D Side Facets of the Passing Physics Prism (sorted back-to-front)
      const sideFaces = [];
      for (let i = 0; i < axes.length; i += 1) {
        const ni = (i + 1) % axes.length;
        const avgZ = (basePts[i].z + basePts[ni].z + topPts[i].z + topPts[ni].z) * 0.25;
        sideFaces.push({ i, ni, avgZ });
      }
      sideFaces.sort((a, b) => a.avgZ - b.avgZ);

      sideFaces.forEach((sf) => {
        const shade = clamp((sf.avgZ + 1.0) / 2.0, 0, 1);
        ctx.fillStyle = `rgba(2, 132, 199, ${(0.07 + shade * 0.11).toFixed(3)})`;
        ctx.strokeStyle = 'rgba(2, 132, 199, 0.42)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(basePts[sf.i].sx, basePts[sf.i].sy);
        ctx.lineTo(basePts[sf.ni].sx, basePts[sf.ni].sy);
        ctx.lineTo(topPts[sf.ni].sx, topPts[sf.ni].sy);
        ctx.lineTo(topPts[sf.i].sx, topPts[sf.i].sy);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      });

      // Crisp Elevated Top Face of the Passing Envelope
      ctx.fillStyle = 'rgba(79, 209, 255, 0.22)';
      ctx.strokeStyle = '#4FD1FF';
      ctx.lineWidth = 1.65;
      ctx.beginPath();
      ctx.moveTo(topPts[0].sx, topPts[0].sy);
      for (let i = 1; i < topPts.length; i += 1) ctx.lineTo(topPts[i].sx, topPts[i].sy);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Sweeping 3D laser calibration plane
      const sweepA = simT * 0.82;
      const pSweepB = proj3(Math.cos(sweepA) * 1.0, yFloor, Math.sin(sweepA) * 1.0, yaw, pitch, scale, cx, cy);
      const pSweepT = proj3(Math.cos(sweepA) * 1.0, yFloor + 0.62, Math.sin(sweepA) * 1.0, yaw, pitch, scale, cx, cy);
      const pAxisTop = proj3(0, yFloor + 0.62, 0, yaw, pitch, scale, cx, cy);
      ctx.fillStyle = 'rgba(245, 245, 243, 0.09)';
      ctx.beginPath();
      ctx.moveTo(floorOrigin.sx, floorOrigin.sy);
      ctx.lineTo(pSweepB.sx, pSweepB.sy);
      ctx.lineTo(pSweepT.sx, pSweepT.sy);
      ctx.lineTo(pAxisTop.sx, pAxisTop.sy);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(245, 245, 243, 0.72)';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(floorOrigin.sx, floorOrigin.sy);
      ctx.lineTo(pSweepB.sx, pSweepB.sy);
      ctx.lineTo(pSweepT.sx, pSweepT.sy);
      ctx.stroke();

      // Vertices & crisp architectural callouts (guaranteed clear of prism & canvas margins)
      ctx.font = narrowCv ? '500 8.5px "Geist Mono", monospace' : '500 9.5px "Geist Mono", monospace';
      axes.forEach((ax, i) => {
        const tp = topPts[i];
        ctx.fillStyle = '#F5F5F3';
        ctx.beginPath();
        ctx.arc(tp.sx, tp.sy, 3.0, 0, Math.PI * 2);
        ctx.fill();

        const a = (i / axes.length) * Math.PI * 2;
        const outR = narrowCv ? 1.30 : 1.32;
        const pOut = proj3(Math.cos(a) * outR, yFloor + ax.h * 0.55, Math.sin(a) * outR, yaw, pitch, scale, cx, cy);
        const dx = pOut.sx - cx;
        const dy = pOut.sy - cy;
        let lx, ly;
        if (narrowCv) {
          ctx.font = '500 8.2px "Geist Mono", monospace';
          const twHalf = Math.ceil(ctx.measureText(ax.label).width * 0.5) + 10;
          lx = clamp(pOut.sx + (dx > 14 ? 8 : dx < -14 ? -8 : 0), twHalf, cw - twHalf);
          // Push side labels cleanly below/above the 3D prism equator so text never crosses prism edges
          const yPush = Math.abs(dy) < 22 ? (dy >= -2 ? 24 : -18) : (dy > 0 ? 16 : -12);
          ly = clamp(pOut.sy + yPush, 42, ch - 22);
          ctx.textAlign = 'center';
        } else {
          lx = clamp(pOut.sx + (dx > 12 ? 6 : dx < -12 ? -6 : 0), 26, cw - 26);
          ly = clamp(pOut.sy + (dy > 16 ? 18 : dy < -16 ? -12 : 4), 48, ch - 22);
          ctx.textAlign = dx > 16 ? 'left' : dx < -16 ? 'right' : 'center';
          if (lx <= 36) ctx.textAlign = 'left';
          if (lx >= cw - 36) ctx.textAlign = 'right';
        }
        // Subtle architectural leader line from top vertex to perimeter callout
        ctx.strokeStyle = 'rgba(245, 245, 243, 0.30)';
        ctx.lineWidth = 0.85;
        ctx.beginPath();
        ctx.moveTo(tp.sx, tp.sy);
        ctx.lineTo(lx, ly - 3);
        ctx.stroke();

        ctx.fillStyle = '#F5F5F3';
        ctx.fillText(ax.label, lx, ly);
      });

      const padX = narrowCv ? 22 : 22;
      ctx.font = narrowCv ? '500 8.8px "Geist Mono", monospace' : '500 10px "Geist Mono", monospace';
      ctx.fillStyle = '#F5F5F3';
      ctx.textAlign = 'left';
      ctx.fillText(narrowCv ? 'HARD PHYSICS ENVELOPE' : 'HARD PHYSICS GATE \u00B7 3D ENVELOPE', padX, 24);
      ctx.fillStyle = 'rgba(245, 245, 243, 0.62)';
      ctx.textAlign = 'right';
      ctx.fillText(narrowCv ? 'ASTM / IEC' : 'ASTM D877 / IEC 60156', cw - padX, 24);
    };

    const drawTab2Challenge = () => {
      const cx = cw * 0.50;
      const cy = ch * 0.54;
      const scale = Math.min(cw, ch) * 0.36;
      const yaw = 0.42 + simT * 0.12 + mouseX * 0.16;
      const pitch = 0.48 - mouseY * 0.10;

      // Subtle luminous floor reflection
      const sh = ctx.createRadialGradient(cx, cy + scale * 0.88, 6, cx, cy + scale * 0.88, scale * 0.95);
      sh.addColorStop(0, 'rgba(245, 245, 243, 0.08)');
      sh.addColorStop(1, 'rgba(245, 245, 243, 0)');
      ctx.fillStyle = sh;
      ctx.beginPath();
      ctx.ellipse(cx, cy + scale * 0.88, scale * 0.95, scale * 0.22, 0, 0, Math.PI * 2);
      ctx.fill();

      const tracks = [
        { r: 0.70, y: 0.28, col: '#4FD1FF', speed: 0.46, label: 'TRACK A \u00B7 SEALS', start: 0.2 },
        { r: 0.92, y: 0.00, col: '#FFB547', speed: -0.34, label: 'TRACK B \u00B7 THERMAL', start: 2.3 },
        { r: 1.12, y: -0.28, col: '#34D399', speed: 0.26, label: 'TRACK C \u00B7 COST', start: 4.4 },
      ];

      // Subtle 3D guide rings behind and around vault
      tracks.forEach((tr) => {
        ctx.strokeStyle = 'rgba(245, 245, 243, 0.16)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let s = 0; s <= 56; s += 1) {
          const a = (s / 56) * Math.PI * 2;
          const pt = proj3(Math.cos(a) * tr.r, tr.y, Math.sin(a) * tr.r, yaw, pitch, scale, cx, cy);
          if (s === 0) ctx.moveTo(pt.sx, pt.sy);
          else ctx.lineTo(pt.sx, pt.sy);
        }
        ctx.stroke();
      });

      // Central Lit 3D Sealed Titanium-Obsidian Monolith Core (Zero full-recipe exposure)
      const coreFills = {
        top: '#525A6B',
        left: '#323846',
        front: '#212530',
        right: '#13161D',
        back: '#1A1E27',
        edge: 'rgba(245, 245, 243, 0.65)',
      };
      drawIsoPrism(0, 0, 0, 0.24, 0.34, 0.24, yaw + simT * 0.18, pitch, scale, cx, cy, coreFills);

      // Isolated 1/3 Specialist Verification Arcs & Inward Caliper Probes
      tracks.forEach((tr) => {
        const a0 = tr.start + simT * tr.speed;
        const segs = 22;
        ctx.strokeStyle = tr.col;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        for (let s = 0; s <= segs; s += 1) {
          const a = a0 + (s / segs) * 1.45;
          const pt = proj3(Math.cos(a) * tr.r, tr.y, Math.sin(a) * tr.r, yaw, pitch, scale, cx, cy);
          if (s === 0) ctx.moveTo(pt.sx, pt.sy);
          else ctx.lineTo(pt.sx, pt.sy);
        }
        ctx.stroke();

        // Inward test probe stopping strictly outside sealed core boundary
        const midA = a0 + 0.725;
        const innerR = Math.max(0.42, tr.r - 0.24 - Math.sin(simT * 2.8 + tr.start) * 0.06);
        const pOut = proj3(Math.cos(midA) * tr.r, tr.y, Math.sin(midA) * tr.r, yaw, pitch, scale, cx, cy);
        const pIn = proj3(Math.cos(midA) * innerR, tr.y * 0.55, Math.sin(midA) * innerR, yaw, pitch, scale, cx, cy);
        ctx.strokeStyle = tr.col;
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.moveTo(pOut.sx, pOut.sy);
        ctx.lineTo(pIn.sx, pIn.sy);
        ctx.stroke();

        ctx.fillStyle = tr.col;
        ctx.beginPath();
        ctx.arc(pOut.sx, pOut.sy, 3.6, 0, Math.PI * 2);
        ctx.fill();
      });

      // Sealed Core Caption cleanly below obsidian monolith with subtle vertical tick
      const pTickTop = proj3(0, -0.44, 0, yaw, pitch, scale, cx, cy);
      const pLbl = proj3(0, -0.82, 0, yaw, pitch, scale, cx, cy);
      ctx.strokeStyle = 'rgba(245, 245, 243, 0.38)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(pTickTop.sx, pTickTop.sy);
      ctx.lineTo(pLbl.sx, pLbl.sy - 12);
      ctx.stroke();
      ctx.font = '500 9.5px "Geist Mono", monospace';
      ctx.fillStyle = '#F5F5F3';
      ctx.textAlign = 'center';
      ctx.fillText('SEALED CORE IP', pLbl.sx, pLbl.sy);

      // Corner track legend (zero overlap on narrow mobile canvases)
      const narrowCv = cw < 430;
      const padX = 22;
      ctx.font = narrowCv ? '500 8.8px "Geist Mono", monospace' : '500 10px "Geist Mono", monospace';
      ctx.textAlign = 'left';
      tracks.forEach((tr, idx) => {
        ctx.fillStyle = tr.col;
        ctx.fillText(tr.label, padX, 25 + idx * (narrowCv ? 13 : 16));
      });
      ctx.fillStyle = 'rgba(245, 245, 243, 0.72)';
      ctx.textAlign = 'right';
      ctx.fillText(narrowCv ? 'ZERO RECIPE EXPOSURE' : 'ZERO FULL-RECIPE EXPOSURE', cw - padX, narrowCv ? ch - 16 : 25);
    };

    const draw = (dt) => {
      runtimeState.findingsFrames += 1;
      mouseX = lerp(mouseX, mouseTX, Math.min(1, dt * 5.0));
      mouseY = lerp(mouseY, mouseTY, Math.min(1, dt * 5.0));
      if (!prefersReducedMotion()) simT += dt;
      ctx.clearRect(0, 0, cw, ch);
      drawGridBackdrop();
      if (currentTab === 0) drawTab0Thermal();
      else if (currentTab === 1) drawTab1Specs();
      else drawTab2Challenge();
    };

    const isActVisible = () => (isCinemaMode() ? cinemaState.actVisible[4] : inView);

    const tick = (now) => {
      rafId = null;
      if (!isActVisible() || document.hidden) return;
      const dt = clamp((now - lastNow) / 1000, 0.001, 0.05);
      lastNow = now;
      draw(dt);
      if (!prefersReducedMotion()) rafId = requestAnimationFrame(tick);
    };

    const start = () => {
      if (rafId !== null || !isActVisible() || document.hidden) return;
      lastNow = performance.now();
      if (prefersReducedMotion()) draw(0.016);
      else rafId = requestAnimationFrame(tick);
    };

    cinemaState.listeners.push(() => {
      if (cinemaState.actVisible[4]) start();
    });

    if ('IntersectionObserver' in window) {
      new IntersectionObserver(
        (entries) => {
          inView = entries[0].isIntersecting;
          if (inView) start();
        },
        { threshold: 0.01 }
      ).observe(band);
    } else {
      inView = true;
      start();
    }
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && inView) start();
    });

    draw(0.016);

    return {
      setTab: (idx) => {
        currentTab = clamp(idx, 0, 2);
        if (captionEl) kineticApi.rollText(captionEl, CAPTIONS[currentTab]);
        draw(0.016);
      },
    };
  }

  // =========================================================================
  // 6C. ACT 05 — Bespoke Functional 3D Animations for The Three Labs (#labs)
  //     Lab 00 (Spatial #4FD1FF / #0284C7): 3D Orbital Earth Globe, Topographic Power Grid & Dual Solar-Wing Satellites
  //     Lab 01 (Applied #FFB547 / #D97706): 4-Layer 3D Deep Neural Network Firing Through Python Physics Filter Gate
  //     Lab 02 (Media   #D46BFF / #8928C8): 3D Optical Glass Prism Dispersing Into Floating Open Publications & Live Cinema Score
  // =========================================================================
  function initLabsShowcase() {
    const act = document.getElementById('labs');
    const canvas = document.getElementById('labs-3d-canvas');
    const visualCol = document.getElementById('labs-visual-col') || (canvas ? canvas.parentElement : null);
    const railBtns = Array.from(document.querySelectorAll('.labs-rail-btn[data-lab-btn]'));
    const spotlightCards = Array.from(document.querySelectorAll('.lab-spotlight-card[data-lab-panel]'));
    const telemetryEl = document.getElementById('labs-telemetry');
    const progFill = document.getElementById('labs-progress-fill');
    if (!act || (!railBtns.length && !spotlightCards.length)) return;

    const TELEMETRY = [
      '01 / 03 \u00B7 SPATIAL LAB \u00B7 SATALYTICS \u00B7 ORBITARIUM \u00B7 ATLAS',
      '02 / 03 \u00B7 APPLIED LAB \u00B7 ANUBIS \u00B7 VECTORSCOPE CYBER',
      '03 / 03 \u00B7 MEDIA LAB \u00B7 TEKBEACON.ORG \u00B7 VIDEO & OPEN REPORTS',
    ];

    let activeIdx = -1;
    let hoverIdx = null;
    let mobileIdx = 0;
    let targetL = 0;

    const setActive = (idx) => {
      targetL = idx;
      if (idx === activeIdx) return;
      activeIdx = idx;
      runtimeState.labsIdx = idx;
      railBtns.forEach((tb) => {
        const on = Number(tb.getAttribute('data-lab-btn')) === idx;
        tb.classList.toggle('is-active', on);
        tb.setAttribute('aria-selected', on ? 'true' : 'false');
        tb.tabIndex = on ? 0 : -1;
      });
      spotlightCards.forEach((card) => {
        const on = Number(card.getAttribute('data-lab-panel')) === idx;
        card.classList.toggle('is-active', on);
        card.inert = !on;
        if (on) kineticApi.triggerScope(card);
      });
      if (telemetryEl) kineticApi.rollText(telemetryEl, TELEMETRY[idx]);
    };

    const syncScroll = () => {
      if (hoverIdx !== null) {
        setActive(hoverIdx);
        return;
      }
      if (isCinemaMode()) {
        const idx = cinemaState.labTarget;
        if (progFill) progFill.style.transform = `scaleX(${((idx + 1) / 3).toFixed(4)})`;
        setActive(idx);
        return;
      }
      if (window.innerWidth <= 960 && !isMobileSticky()) {
        setActive(mobileIdx);
        return;
      }
      const p = clamp(-act.getBoundingClientRect().top / Math.max(1, act.getBoundingClientRect().height - window.innerHeight), 0, 1);
      if (progFill) progFill.style.transform = `scaleX(${(0.06 + p * 0.94).toFixed(4)})`;

      let idx = 0;
      if (p >= 0.67) idx = 2;
      else if (p >= 0.33) idx = 1;
      mobileIdx = idx;
      setActive(idx);
    };

    const clearHoverOnScroll = () => {
      if (hoverIdx !== null) {
        hoverIdx = null;
        syncScroll();
      }
    };
    cinemaState.listeners.push(() => {
      hoverIdx = null;
      syncScroll();
    });
    window.addEventListener('scroll', () => {
      hoverIdx = null;
      syncScroll();
    }, { passive: true });
    window.addEventListener('wheel', clearHoverOnScroll, { passive: true });
    window.addEventListener('resize', syncScroll, { passive: true });

    railBtns.forEach((btn) => {
      const idx = Number(btn.getAttribute('data-lab-btn'));
      btn.addEventListener('click', () => {
        if (!isCinemaMode() && window.innerWidth <= 960) {
          mobileIdx = idx;
          if (isMobileSticky()) {
            const plateaus = [0.05, 0.50, 0.92];
            scrollToSectionProgress(act, plateaus[idx] || 0);
          } else {
            setActive(idx);
          }
        } else {
          hoverIdx = null;
          cinemaState.goToBeat(13 + idx);
        }
      });
      btn.addEventListener('keydown', (e) => {
        let next = null;
        if (e.key === 'ArrowRight') next = (idx + 1) % railBtns.length;
        else if (e.key === 'ArrowLeft') next = (idx - 1 + railBtns.length) % railBtns.length;
        else if (e.key === 'Home') next = 0;
        else if (e.key === 'End') next = railBtns.length - 1;
        if (next !== null) {
          e.preventDefault();
          railBtns[next].click();
          railBtns[next].focus({ preventScroll: true });
        }
      });
    });

    syncScroll();

    // -----------------------------------------------------------------------
    // Real-Time 60fps Bespoke 3D Lab Functional Stage
    // -----------------------------------------------------------------------
    if (!canvas || !visualCol) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let cw = 640;
    let ch = 540;
    const syncSize = () => {
      const r = canvas.getBoundingClientRect();
      const vr = visualCol.getBoundingClientRect();
      const nw = Math.round(r.width) > 20 ? Math.round(r.width) : Math.max(260, Math.round(vr.width));
      const nh = Math.round(r.height) > 20 ? Math.round(r.height) : Math.max(108, Math.round(vr.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const tw = Math.round(nw * dpr);
      const th = Math.round(nh * dpr);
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

    let mouseTX = 0;
    let mouseTY = 0;
    let mouseX = 0;
    let mouseY = 0;
    if (finePointer() && !prefersReducedMotion()) {
      visualCol.addEventListener('pointermove', (e) => {
        const r = visualCol.getBoundingClientRect();
        mouseTX = clamp(((e.clientX - r.left) / Math.max(r.width, 1) - 0.5) * 2, -1, 1);
        mouseTY = clamp(((e.clientY - r.top) / Math.max(r.height, 1) - 0.5) * 2, -1, 1);
      }, { passive: true });
      visualCol.addEventListener('pointerleave', () => {
        mouseTX = 0;
        mouseTY = 0;
      });
    }

    const project = (x, y, z, yaw, pitch, scale, cx, cy) => {
      const cyw = Math.cos(yaw);
      const syw = Math.sin(yaw);
      const x1 = x * cyw - z * syw;
      const z1 = x * syw + z * cyw;
      const cp = Math.cos(pitch);
      const sp = Math.sin(pitch);
      const y2 = y * cp - z1 * sp;
      const z2 = y * sp + z1 * cp;
      const camD = 5.4;
      const persp = camD / (camD - z2);
      return { sx: cx + x1 * scale * persp, sy: cy - y2 * scale * persp, z: z2, persp };
    };

    const drawQuad = (p0, p1, p2, p3, fillCol, strokeCol, lw = 0.85, alpha = 1) => {
      ctx.save();
      ctx.globalAlpha = alpha;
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
        ctx.lineWidth = lw;
        ctx.stroke();
      }
      ctx.restore();
    };

    // Decode 1,605 Equal-Area Real-World Earth Continent Land Dots Once on Boot (< 0.2ms)
    const EARTH_ALPHA = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz_-';
    const EARTH_PACKED = '2oIs3CIC3CIr3cID3cIp40IO40Iz40u54QIZ4QJ74QJg4Qu-4qIj4qJF4qJo4qvI5EIs5EJN5EJu5EKQ5Epu5EqP5eIV5eI-5eJV5eJ-5eKV5eK_5eWx5eXR5elt5emN5eos5epM5eps5eqM5eqr62Io62JH62Jm62KF62Kk62LD62Li62WN62Ws62XL62Xq62lu62mN62ms62nL62nq62oJ62oo62pH62pm62qF62qk62rD6SJ36SJY6SK06SKU6SKy6SLR6SLv6SWI6SWn6SXF6SXj6SYB6SYg6Slv6SmN6Smr6SnJ6Sno6SoG6Sok6SpC6Sph6Sq96Sqd6Sr56sIt6sJK6sJo6sKF6sKj6sLA6sLe6sM56sWE6sWi6sX96sXd6sY46sYY6slS6slw6smN6smr6snI6snm6soD6soh6sp86spc6sq36sqX6sq_6srS7GJ77GJa7GK17GKU7GKw7GLN7GLq7GMH7GWA7GWd7GX47GXX7GX_7GYQ7GYt7Gag7GlU7Glw7GmN7Gmq7GnH7Gnk7GoA7God7Gp47GpX7Gp_7GqQ7Gqt7gJ47gJW7gJy7gKP7gKr7gLH7gLk7gMA7gMc7gN37gVw7gWM7gWo7gXF7gXh7gY77gYa7gZ07gao7gbE7gls7gmJ7gml7gnB7gne7go47goW7goz7gpP7gpr7gqI7gqk84J084JS84Ju84KK84Km84LC84Le84M484MW84Mx84NN84Vg84W584WX84Wz84XP84Xr84YH84Yj84Z984au84bK84mg84n684nY84n_84oQ84or84pH84pj84q98UIX8UIz8UJO8UJq8UKF8UKh8UL68ULY8ULz8UMP8UMq8UNG8UVr8UWH8UWi8UX88UXZ8UX-8UYQ8UYs8UZH8Ua-8UbR8UnS8Unu8UoJ8Uol8UpA8Upc8Uq18uHm8uIC8uId8uJ28uJT8uJv8uKK8uKl8uLB8uLc8uM18uMS8uMu8uNJ8uNk8uVq8uWG8uWh8uX68uXX8uXz8uYO8uYp8uZF8uZg8uo98uoa8up08ups9IHk9II99IIa9II-9IJQ9IJr9IKG9IKg9IL59ILW9ILx9IMM9IMn9INC9INc9IW09IWR9IWr9IXG9IXh9IY69IYX9IYy9IZN9IZo9iHP9iHq9iIF9iIf9iJ49iJV9iJv9iKK9iKl9iL99iLa9iL-9iMP9iMq9iNF9iNf9iO49iV-9iWP9iWq9iXF9iXf9iY49iYV9iYv9iZK9iZl9ik-9ilP9ipa9ip-9iqP9iqqA6HCA6HdA6I1A6ISA6ItA6JHA6JiA6K7A6KXA6KyA6LNA6LnA6MCA6MdA6N1A6NSA6NtA6VnA6WCA6WdA6X1A6XSA6XtA6YHA6YiA6Z7A6ZXA6ZyA6jyA6oyA6pNA6pnA6qCAWHIAWHiAWI7AWIXAWIyAWJMAWJnAWKBAWKcAWL0AWLRAWLrAWMGAWMgAWVMAWVmAWWBAWWbAWX0AWXQAWXrAWYFAWYgAWZ4AWZVAWZvAWjQAWl4AWlUAWooAwHVAwHwAwIKAwIlAwJ9AwJZAwJ_AwKOAwKpAwLDAwLeAwM2AwV9AwVZAwV_AwWOAwWpAwXDAwXdAwY2AwYSAwYtAwZHAwZiAwa6AwjDAwktAwlHAwlhBKHiBKI7BKIXBKIyBKJMBKJnBKKBBKKcBKL0BKLRBKLrBKVMBKVmBKWBBKWbBKX0BKXQBKXrBKYFBKYgBKZ4BKZVBKZvBKaKBKakBKi-BKl4BKlUBKlvBkHdBkI1BkISBkItBkJHBkJiBkK7BkKXBkKyBkLNBkUyBkVNBkVnBkWCBkWdBkX1BkXSBkXtBkYHBkYiBkZ7BkZXBkZyBkaNBkanBkbCBkjXBkldC8HqC8IFC8IfC8J4C8JVC8JvC8KKC8KlC8SFC8SfC8T4C8TVC8TvC8UKC8UlC8V9C8VaC8V-C8WPC8WqC8XFC8XfC8Y4C8YVC8YvC8ZKC8ZlC8a9C8aaC8a-C8bPC8jKCYGUCYI9CYIaCYI-CYJQCYJrCYRpCYSECYSfCYT4CYTVCYTvCYUKCYUlCYVACYVbCYW0CYWRCYWrCYXGCYXhCYY6CYYXCYYyCYZNCYZoCYaCCYadCYb2CYbTCYjRCYkHCYnDCyFyCyGNCyRNCyRoCySDCySeCyT3CyTUCyTwCyULCyUmCyVBCyVcCyW1CyWSCyWtCyXICyXjCyY8CyYZCyY_CyZPCyZqCyaGCyflCyj8CyjZCyj_CykPCymyDMF6DMFXDMFzDMR7DMRZDMR_DMSQDMSrDMTHDMTiDMU7DMUZDMU_DMVQDMVrDMWHDMWiDMX8DMXZDMX-DMYQDMYsDMZHDMZjDMaaDMa-DMbRDMfIDMfjDMg9DMj9DMjbDMk0DMkSDmEDDmEfDmF5DmFXDmFzDmRJDmRkDmSADmScDmT2DmTUDmTwDmUMDmUoDmVEDmVgDmW5DmWXDmWzDmXPDmXrDmYHDmYjDmZ9DmZbDmaTDmauDmbKDmbmDmcCDmfGDmfhDmg7DmgZDmilDmjBDmjdDmk3DmkUEADmEAECEAEeEAFXEAFzEAGsEAHIEARUEARxEASNEASpEATGEATiEAU8EAUbEAV1EAVTEAVwEAWMEAWoEAXFEAXhEAY7EAYaEAZ0EAZTEAZvEAaLEAaoEAbEEAbgEAc7EAcZEAfDEAffEAg6EAgYEAg_EAiJEAimEAjCEAjeEAk5EAkXEaCqEaDHEaDkEaEAEaRgEaS7EaSaEaT1EaTUEaTwEaUNEaUqEaVHEaVkEaWAEaWdEaX4EaXXEaX_EaYQEaYtEaZKEaZnEaaEEaagEab7EabaEac1EaekEafAEafdEag4EagXEag_EahQEahtEaiKEainEajEEajgEak7EakaEal1EalUEalwE_CPE_CtE_DKE_DoE_EFE_H1E_RdE_S5E_SYE_T0E_TTE_TxE_UOE_UsE_VJE_VnE_WEE_WiE_X9E_XdE_Y4E_YYE_Y-E_ZTE_ZwE_aOE_arE_bJE_cEE_chE_d9E_dcE_e4E_eXE_e-E_fSE_fwE_gNE_grE_hIE_hmE_iEE_ihE_j9E_jcE_k4E_kXE_k-E_lSE_lwE_mNFOBuFOCMFOCqFODIFODmFOEEFOEiFOH2FORqFOSIFOSmFOTEFOTiFOUAFOUeFOV6FOVaFOW2FOWWFOW_FOXSFOXwFOYOFOYsFOZKFOZoFOaGFOakFObCFObgFOc8FOccFOd4FOdYFOe0FOeUFOeyFOfQFOfuFOgMFOgqFOhIFOhmFOiEFOiiFOjAFOjeFOk6FOkaFOl2FOlWFOl_FOmSFoBwFoCOFoCtFoDMFoDrFoEJFoEoFoFHFoFmFoGEFoGjFoSGFoSkFoTDFoTiFoUBFoUgFoV8FoVdFoW6FoWbFoX3FoXYFoY1FoYWFoZTFoZyFoaRFoawFobOFobtFocMFocrFodJFodoFoeHFoemFofEFofjFogCFoghFohAFoheFoi7FoicFoj5FojZFok2FokXFol0FolUFolzFomSGCBXGCC1GCCXGCD1GCDXGCE0GCEWGCF0GCFWGCG0GCGWGCH0GCHVGCSyGCTSGCTyGCUSGCUyGCVSGCZQGCZwGCaQGCawGCbQGCbwGCcQGCcvGCdPGCdvGCePGCevGCfPGCfvGCgOGCguGChOGChuGCiOGCiuGCjOGCjtGCkNGCktGClNGCltGCmNGCoMGcB1GcBYGcC3GcCaGcD4GcDbGcE6GcEdGcF7GcFeGcG9GcGfGcHAGcHhGcSxGcTSGcTyGcUTGcU_GcZ4GcZaGca5GcacGcb7GcbdGcc8GccfGcd9GcdgGceBGceiGcfCGcfjGcgEGcglGchFGchmGciHGcinGcjIGcjpGckKGckqGclLGclsGcmNGcnvGcowGcpRH0AbH0B7H0BfH0CBH0CjH0DFH0DnH0EJH0ErH0FNH0FvH0GRH0GzH0HVH0I1H0SeH0TAH0WuH0XyH0YUH0Z0H0ZYH0a4H0acH0b7H0bfH0cBH0cjH0dFH0dnH0eJH0erH0fNH0fvH0gRH0gzH0hVH0i1H0iZH0j5H0jdH0k9H0khH0lDH0llH0mHH0nLH0ntH0pSHQAgHQBEHQBnHQCKHQCuHQDRHQD_HQEXHQF5HQFeHQGBHQGlHQHIHQHrHQIOHQSKHQStHQTQHQT_HQWBHQWkHQXHHQXrHQYxHQZVHQcFHQcoHQdMHQdvHQeSHQf0HQfZHQg6HQgfHQhDHQhmHQiJHQitHQjQHQjzHQkWHQl4HQldHQmAHQmkHQnHHQnqHqAmHqBKHqBvHqCUHqD3HqDdHqECHqEnHqFMHqFwHqGVHqH4HqHfHqIDHqIoHqTiHqUHHqUrHqVQHqV-HqWaHqX8HqXjHqcuHqdSHqe1HqecHqfBHqflHqgKHqgvHqhUHqi2HqidHqjCHqjnHqkLHqkwHqlVHqm4HqmeHqnDHqnoHqoMHqoxIEALIEAyIEBZIEC9IECmIEDNIED_IEEaIEFBIEFoIEGOIEG-IEHcIEIDIEIpIEJQIEK1IET5IETiIEUJIEUvIEVWIEW7IEWkIEXKIEXxIEYYIEZ8IEZlIEaMIEazIEcnIEdNIEd_IEebIEfBIEfoIEgPIEh0IEhcIEiDIEiqIEjQIEk1IEkeIElFIElrIEmSIEn3IEnfIEoGIEotIEpUIeAQIeB3IeBhIeCKIeCyIeDbIeEDIeErIeFUIeG6IeGlIeHNIeI0IeIeIeJHIeJvIeKXIeTOIeU0IeUfIeVHIeVwIeWYIeXAIeXpIeYRIeZ4IeZiIeaLIeazIebcIecEIedVIee7IeemIefOIeg1IegfIehIIehwIeiZIejBIejpIekSIel4IeljIemLIem_IencIeoFIeotIepWJ29yJ2AdJ2BHJ2ByJ2CdJ2DIJ2DzJ2EeJ2FJJ2FzJ2GeJ2HJJ2H_J2IfJ2JKJ2J-J2KfJ2TNJ2UiJ2VNJ2W2J2WjJ2XOJ2Y3J2YjJ2ZOJ2a3J2akJ2bPJ2c4J2clJ2dPJ2e4J2elJ2fQJ2g5J2gmJ2hRJ2i5J2imJ2jRJ2k6J2knJ2lSJ2m7J2mnJ2nSJ2o7J2ooJ2pTJ2s8JS9PJSA7JSAqJSBYJSCGJSCzJSDhJSEOJSF6JSFpJSGXJSHFJSHyJSIgJSJNJSK5JSSeJSTLJSVUJSWBJSWvJSXdJSYKJSZ2JSZlJSaTJSbAJSbuJSccJSdJJSe1JSekJSfSJSg9JSgtJShbJSiIJSj0JSjjJSkRJSl8JSlsJSmaJSnHJSn-JSoiJSpQJSq7JSqrJSrZJSsGJs4EJs4-Js8oJs9ZJsAJJsB4JsBrJsCbJsDMJsE7JsEtJsFeJsGPJsH9JsHwJsIhJsJRJsKCJsTKJsX7JsXuJsYeJsZPJsaAJsawJsbhJscRJsdCJsdzJsejJsfUJsgFJsg-JshmJsiXJsjHJsk2JskpJslZJsmKJsn5JsnrJsocJspMJsq7JsquJsreJssPJstAKG41KG4rKG5fKG85KG8wKG9kKGAYKGBMKGCAKGC_KGDpKGEdKGFRKGGFKGH3KGHtKGIiKGJWKGUwKGXNKGYBKGY-KGZpKGadKGbSKGcGKGduKGeiKGfXKGgLKGh9KGhzKGinKGjbKGkQKGlEKGm2KGmsKGngKGoUKGpJKGq7KGqxKGrlKGsZKGtNKg3pKg4iKg5bKg6UKg7NKg8HKg9AKgA3KgAyKgBrKgCkKgDdKgEXKgFQKgGJKgHCKgI5KgI_KgLgKgMZKgUbKgVUKgXHKgYAKgZ3KgZyKgarKgbkKgcdKgdXKgeQKgfJKggCKgh5Kgh_KgitKgjnKgkgKglZKgmSKgnLKgoEKgp7Kgq1KgqwKgrpKgsiKgtbKguUL44UL45SL46QL47OL48ML49LL4AJL4BHL4CFL4DDL4EBL4F9L4G7L4H5L4I3L4J1L4LxL4MwL4NuL4VeL4WcL4XaL4YYL4ZWL4aUL4bTL4cRL4dPL4eNL4fLL4gJL4hHL4iFL4jDL4kBL4l9L4m7L4n5L4o3L4p2L4q0L4q_L4ryL4swL4tuL4usLU4HLU5MLU6SLU7XLU8cLU9hLUAmLUBsLUCxLUE0LUF5LUGBLUHGLUILLULbLUMgLUNlLUWPLUXULUYaLUZfLUbpLUcuLUd_LUf3LUg8LUhDLUiJLUjOLUkTLUlYLUmeLUnjLUooLUptLUqyLUs2LUt7LUuCLu5ALu6MLu7ZLuB9LuCLLuDYLuElLuFxLuH8LuLwLuN7LuOJLuPWLuXuLuf4LugGLuhTLuifLujsLul3LumFLunSLuoeLuprLur2LusEMIDEMIEcMIF_MILTMIMrMIODMIPbMIg2MIhQMIioMIkAMIlXMImvMiKsMiMTMiO4MiPhN6J-N6LxN6NuN6Pq';
    const earthLandDots = [];
    for (let i = 0; i < EARTH_PACKED.length; i += 4) {
      const a = (EARTH_ALPHA.indexOf(EARTH_PACKED[i]) << 6) | EARTH_ALPHA.indexOf(EARTH_PACKED[i + 1]);
      const b = (EARTH_ALPHA.indexOf(EARTH_PACKED[i + 2]) << 6) | EARTH_ALPHA.indexOf(EARTH_PACKED[i + 3]);
      const lat = ((a - 700) / 10) * (Math.PI / 180);
      const lon = ((b - 1900) / 10) * (Math.PI / 180);
      earthLandDots.push({ cl: Math.cos(lat), sl: Math.sin(lat), lon });
    }

    // Crisp Clamped Architectural 3D HUD Callout Helper (Zero Edge Clipping on Desktop or Mobile!)
    const drawHudCallout = (ax, ay, dx, dy, text, dotCol, alpha = 1) => {
      if (alpha <= 0.04) return;
      ctx.save();
      ctx.globalAlpha = alpha;
      const compact = cw < 480;
      ctx.font = `${compact ? '500 8.5px' : '500 9.5px'} "Geist Mono", monospace`;
      const padX = compact ? 6 : 8;
      const bh = compact ? 18 : 20;
      const tw = ctx.measureText(text).width;
      const bw = Math.round(tw + padX * 2 + 11);

      let bx = Math.round(ax + dx - (dx < 0 ? bw : 0));
      let by = Math.round(ay + dy - bh * 0.5);
      bx = clamp(bx, 8, Math.max(8, cw - bw - 8));
      by = clamp(by, 8, Math.max(8, ch - bh - 10));

      const attachX = ax < bx + bw * 0.5 ? bx : bx + bw;
      const attachY = by + bh * 0.5;
      const elbowX = lerp(ax, attachX, 0.45);

      // 1px architectural leader hairline + anchor ring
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

      // Sharp 2px-corner frosted obsidian callout plate
      ctx.fillStyle = 'rgba(11, 14, 21, 0.90)';
      ctx.strokeStyle = 'rgba(245, 245, 243, 0.28)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(bx, by, bw, bh, 2);
      else ctx.rect(bx, by, bw, bh);
      ctx.fill();
      ctx.stroke();

      // Signal status dot + crisp uppercase monospace readout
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

    // Helper to draw a lit 3D isometric faceted monolith cube
    const drawIsoCube3D = (x, y, z, r, yaw, pitch, sc, cx, cy, pal, alpha = 1) => {
      const v = (dx, dy, dz) => project(x + dx * r, y + dy * r, z + dz * r, yaw, pitch, sc, cx, cy);
      const c000 = v(-1, -1, -1), c100 = v(1, -1, -1), c101 = v(1, -1, 1), c001 = v(-1, -1, 1);
      const c010 = v(-1, 1, -1),  c110 = v(1, 1, -1),  c111 = v(1, 1, 1),  c011 = v(-1, 1, 1);
      const faces = [
        { pts: [c010, c110, c111, c011], col: pal.top },
        { pts: [c000, c001, c011, c010], col: pal.left },
        { pts: [c001, c101, c111, c011], col: pal.front },
        { pts: [c100, c101, c111, c110], col: pal.right },
        { pts: [c000, c100, c110, c010], col: pal.left },
        { pts: [c000, c100, c101, c001], col: pal.right },
      ];
      faces.forEach((f) => {
        f.z = (f.pts[0].z + f.pts[1].z + f.pts[2].z + f.pts[3].z) * 0.25;
      });
      faces.sort((a, b) => a.z - b.z);
      // Draw front-most 3 faces
      faces.slice(3).forEach((f) => {
        drawQuad(f.pts[0], f.pts[1], f.pts[2], f.pts[3], f.col, pal.stroke, 0.95, alpha);
      });
    };

    // Real-World 2025–2026 Global Hyperscale Data-Center Buildout Clusters (#4FD1FF) & Utility Grid Queue Bottlenecks (#FFB547)
    const deg2rad = Math.PI / 180;
    const earthHotspots = [
      { lat: 39.04 * deg2rad, lon: -77.49 * deg2rad, label: 'N. VIRGINIA · 4.5+ GW DC CLUSTER', short: 'N. VIRGINIA · 4.5GW', col: '#4FD1FF', isDC: true, prio: 5 },
      { lat: 32.78 * deg2rad, lon: -96.80 * deg2rad, label: 'TEXAS ERCOT · GW GRID QUEUE', short: 'TEXAS · ERCOT QUEUE', col: '#FFB547', isDC: false, prio: 4 },
      { lat: 33.45 * deg2rad, lon: -112.07 * deg2rad, label: 'PHOENIX · 300+ MW GRID QUEUE', short: 'PHOENIX · GRID QUEUE', col: '#FFB547', isDC: false, prio: 3 },
      { lat: 39.96 * deg2rad, lon: -82.99 * deg2rad, label: 'OHIO PJM · HYPERSCALE BUILDOUT', short: 'OHIO · DC BUILDOUT', col: '#4FD1FF', isDC: true, prio: 3 },
      { lat: -23.55 * deg2rad, lon: -46.63 * deg2rad, label: 'S\u00C3O PAULO · LATAM DC CORRIDOR', short: 'S\u00C3O PAULO · DC HUB', col: '#4FD1FF', isDC: true, prio: 4 },
      { lat: 53.35 * deg2rad, lon: -6.26 * deg2rad, label: 'DUBLIN · EIRGRID CONNECTION CAP', short: 'DUBLIN · GRID CAP', col: '#FFB547', isDC: false, prio: 4 },
      { lat: 50.11 * deg2rad, lon: 8.68 * deg2rad, label: 'FRANKFURT · FLAP-D POWER LIMIT', short: 'FRANKFURT · FLAP-D', col: '#FFB547', isDC: false, prio: 4 },
      { lat: 19.08 * deg2rad, lon: 72.88 * deg2rad, label: 'MUMBAI · 1+ GW DC EXPANSION', short: 'MUMBAI · 1+ GW DC', col: '#4FD1FF', isDC: true, prio: 4 },
      { lat: 1.49 * deg2rad, lon: 103.74 * deg2rad, label: 'JOHOR / SG · APAC DC SPILLOVER', short: 'JOHOR · APAC DC HUB', col: '#4FD1FF', isDC: true, prio: 4 },
      { lat: 35.68 * deg2rad, lon: 139.77 * deg2rad, label: 'TOKYO · TEPCO GRID BOTTLENECK', short: 'TOKYO · TEPCO QUEUE', col: '#FFB547', isDC: false, prio: 4 },
    ];
    const earthGridLinks = [
      [0, 3], [3, 1], [1, 2], [0, 4], [0, 5], [5, 6], [6, 7], [7, 8], [8, 9],
    ];

    // Precompute Applied Lab 3D Neural Lattice (7 -> 9 -> 6 -> Twin Physics Gate -> 3 Verified Monoliths)
    const nnLayers = [];
    const layerSpecs = [
      { x: -0.78, count: 7, ry: 0.40, rz: 0.42 },
      { x: -0.26, count: 9, ry: 0.50, rz: 0.50 },
      { x: 0.22, count: 6, ry: 0.40, rz: 0.40 },
      { x: 1.06, count: 3, ry: 0.34, rz: 0.22 },
    ];
    layerSpecs.forEach((sp, lIdx) => {
      const nodes = [];
      for (let i = 0; i < sp.count; i += 1) {
        const a = (i / sp.count) * Math.PI * 2 + lIdx * 0.48;
        const ring = sp.count > 6 && i % 3 === 0 ? 0.52 : 1.0;
        nodes.push({
          layer: lIdx,
          idx: i,
          x: sp.x,
          y: lIdx === 3 ? (1 - i) * 0.34 : Math.sin(a) * sp.ry * ring,
          z: lIdx === 3 ? (i - 1) * 0.14 : Math.cos(a) * sp.rz * ring,
          survivor: lIdx === 3 || (lIdx === 2 && i % 2 === 0) || (lIdx < 2 && i % 2 === 0),
        });
      }
      nnLayers.push(nodes);
    });

    const nnEdges = [];
    for (let l = 0; l < 3; l += 1) {
      const srcL = nnLayers[l];
      const dstL = nnLayers[l + 1];
      srcL.forEach((sn, si) => {
        dstL.forEach((dn, di) => {
          const distYZ = Math.hypot(sn.y - dn.y, sn.z - dn.z);
          if (l < 2) {
            if (distYZ < 0.68 || (si + di) % 4 === 0) {
              nnEdges.push({
                a: sn,
                b: dn,
                layer: l,
                survivesGate: false,
                activePath: sn.survivor && dn.survivor,
                phase: ((si * 7 + di * 13 + l * 5) % 19) / 19,
              });
            }
          } else if (sn.survivor && Math.abs(Math.floor(si / 2) - di) <= 1) {
            nnEdges.push({
              a: sn,
              b: dn,
              layer: 2,
              survivesGate: true,
              activePath: true,
              phase: ((si * 5 + di * 11) % 13) / 13,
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
            phase: (si * 0.31 + 0.12) % 1,
          });
        }
      });
    }

    // Precompute 8 Streaming 3D Patent & Research Folios Entering the Left of Applied Lab
    const patentFolios = [];
    const folioAccents = ['#0284C7', '#D97706', '#64748B', '#0D9488'];
    for (let f = 0; f < 8; f += 1) {
      const ang = (f / 8) * Math.PI * 2 + 0.25;
      patentFolios.push({
        y: Math.sin(ang) * 0.38,
        z: Math.cos(ang) * 0.36,
        phase: f / 8,
        accent: folioAccents[f % folioAccents.length],
        targetNode: nnLayers[0][f % nnLayers[0].length],
      });
    }

    // -----------------------------------------------------------------------
    // LAB 00: Spatial Intelligence Lab — Volumetric 3D Glass-Obsidian Earth, Orbitarium Calibrated Ring & 3D SAR Swaths
    // -----------------------------------------------------------------------
    const renderSpatialLab = (w, yawBase, pitchBase, baseScale, cx, cy) => {
      const compact = cw < 480 || ch < 210;
      const sc = baseScale * (compact ? 1.12 : 1.02) * lerp(0.90, 1.0, w);
      const yaw = yawBase * 0.42;
      const pitch = 0.30 - mouseY * 0.10;
      const rEarth = 0.77;
      // Initial spin centers Mid-Atlantic (-38°W) so Americas + Europe/Africa are BOTH visible immediately!
      const earthSpin = 0.74 + simT * 0.14;

      // Right-handed geographic sphere point (+lon = East = +X when facing Prime Meridian +Z)
      const geo3D = (cl, sl, lon, alt = 1.0) => {
        const rad = rEarth * alt;
        const a = lon + earthSpin;
        return {
          x: rad * cl * Math.sin(a),
          y: rad * sl,
          z: rad * cl * Math.cos(a),
        };
      };

      const spherePt = (lat, lon, alt = 1.0) => {
        const p3 = geo3D(Math.cos(lat), Math.sin(lat), lon, alt);
        return project(p3.x, p3.y, p3.z, yaw, pitch, sc, cx, cy);
      };

      // Two inclined 3D Satalytics LEO orbits + One calibrated Orbitarium equatorial reference ring (oIdx === 2)
      const orbitPos = (orbIdx, ang) => {
        const rad = orbIdx === 0 ? 1.14 : orbIdx === 1 ? 1.06 : 1.24;
        const inc = orbIdx === 0 ? 0.56 : orbIdx === 1 ? -0.66 : 0.14;
        const node = orbIdx === 0 ? 0.24 : orbIdx === 1 ? 1.88 : -0.35;
        const x0 = Math.cos(ang) * rad;
        const z0 = Math.sin(ang) * rad;
        const y1 = -z0 * Math.sin(inc);
        const z1 = z0 * Math.cos(inc);
        const cn = Math.cos(node);
        const sn = Math.sin(node);
        return { x: x0 * cn - z1 * sn, y: y1, z: x0 * sn + z1 * cn };
      };

      const satAngles = [simT * 0.46 + 0.62, -simT * 0.37 + 2.38];
      const sat3D = [orbitPos(0, satAngles[0]), orbitPos(1, satAngles[1])];

      const drawOrbitHalf = (frontHalf) => {
        [2, 1, 0].forEach((oIdx) => {
          ctx.save();
          const isRefRing = oIdx === 2;
          ctx.strokeStyle =
            oIdx === 0
              ? '#4FD1FF'
              : isRefRing
                ? 'rgba(79, 209, 255, 0.52)'
                : 'rgba(245, 245, 243, 0.42)';
          ctx.lineWidth = oIdx === 0 ? 1.45 : isRefRing ? 1.0 : 1.05;
          const segs = 72;
          for (let s = 0; s < segs; s += 1) {
            const a0 = (s / segs) * Math.PI * 2;
            const a1 = ((s + 1) / segs) * Math.PI * 2;
            const p0 = orbitPos(oIdx, a0);
            const p1 = orbitPos(oIdx, a1);
            const pr0 = project(p0.x, p0.y, p0.z, yaw, pitch, sc, cx, cy);
            const pr1 = project(p1.x, p1.y, p1.z, yaw, pitch, sc, cx, cy);
            const isFront = (pr0.z + pr1.z) * 0.5 >= 0;
            if (isFront !== frontHalf) continue;
            ctx.globalAlpha =
              w *
              (frontHalf
                ? oIdx === 0
                  ? 0.84
                  : isRefRing
                    ? 0.48
                    : 0.50
                : isRefRing
                  ? 0.14
                  : 0.18);
            ctx.beginPath();
            ctx.moveTo(pr0.sx, pr0.sy);
            ctx.lineTo(pr1.sx, pr1.sy);
            ctx.stroke();
          }

          // Calibrated 3D radial tick marks along the Orbitarium reference plane
          if (isRefRing) {
            const ticks = 24;
            ctx.strokeStyle = '#4FD1FF';
            ctx.lineWidth = 1.1;
            for (let tk = 0; tk < ticks; tk += 1) {
              const ang = (tk / ticks) * Math.PI * 2 + simT * 0.08;
              const pIn = orbitPos(2, ang);
              const scaleOut = tk % 3 === 0 ? 1.048 : 1.026;
              const prIn = project(pIn.x * 0.985, pIn.y * 0.985, pIn.z * 0.985, yaw, pitch, sc, cx, cy);
              const prOut = project(pIn.x * scaleOut, pIn.y * scaleOut, pIn.z * scaleOut, yaw, pitch, sc, cx, cy);
              const isFront = prIn.z >= 0;
              if (isFront !== frontHalf) continue;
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

      // Pre-project all Earth bottleneck hubs so satellites can lock onto nearest front-hemisphere hub!
      const projHubs = earthHotspots.map((hs, idx) => {
        const p3Top = geo3D(Math.cos(hs.lat), Math.sin(hs.lat), hs.lon, 1.095);
        const pt = spherePt(hs.lat, hs.lon, 1.012);
        const pinTop = project(p3Top.x, p3Top.y, p3Top.z, yaw, pitch, sc, cx, cy);
        return { hs, idx, pt, pinTop, p3Top };
      });

      let frontSatScreen = null;

      const drawSatellite = (oIdx) => {
        const pos = sat3D[oIdx];
        const posNext = orbitPos(oIdx, satAngles[oIdx] + 0.06);
        const prSat = project(pos.x, pos.y, pos.z, yaw, pitch, sc, cx, cy);
        if (oIdx === 0 && prSat.z >= 0) frontSatScreen = prSat;

        const len = Math.hypot(pos.x, pos.y, pos.z) || 1;
        let tx3 = (pos.x / len) * rEarth;
        let ty3 = (pos.y / len) * rEarth;
        let tz3 = (pos.z / len) * rEarth;
        let prTarget = project(tx3, ty3, tz3, yaw, pitch, sc, cx, cy);

        // Lock primary satellite's 3D radar swath onto the closest visible continental bottleneck hub if within range
        let lockedHub = null;
        projHubs.forEach((h) => {
          if (h.pt.z > 0.10) {
            const d = Math.hypot(h.pt.sx - prTarget.sx, h.pt.sy - prTarget.sy);
            if (d < 78 * prTarget.persp && (!lockedHub || d < lockedHub.d)) {
              lockedHub = { h, d };
            }
          }
        });
        if (lockedHub) {
          const hp3 = geo3D(Math.cos(lockedHub.h.hs.lat), Math.sin(lockedHub.h.hs.lat), lockedHub.h.hs.lon, 1.008);
          tx3 = hp3.x;
          ty3 = hp3.y;
          tz3 = hp3.z;
          prTarget = lockedHub.h.pt;
        }

        // 1. True 3D 4-Ray Volumetric SAR Scan Pyramid onto Curved Spherical Surface Footprint
        if (prTarget.z > -0.04) {
          // Build local tangent basis (u, v) on Earth's spherical surface around (tx3, ty3, tz3)
          const nLen = Math.hypot(tx3, ty3, tz3) || 1;
          const nx = tx3 / nLen, ny = ty3 / nLen, nz = tz3 / nLen;
          let ux = -nz, uy = 0, uz = nx;
          let uLen = Math.hypot(ux, uy, uz);
          if (uLen < 0.001) { ux = 1; uy = 0; uz = 0; uLen = 1; }
          ux /= uLen; uy /= uLen; uz /= uLen;
          const vx = ny * uz - nz * uy;
          const vy = nz * ux - nx * uz;
          const vz = nx * uy - ny * ux;

          const swHalf = oIdx === 0 ? 0.115 : 0.088;
          const corners3D = [
            [-swHalf, -swHalf * 0.72],
            [swHalf, -swHalf * 0.72],
            [swHalf, swHalf * 0.72],
            [-swHalf, swHalf * 0.72],
          ].map(([cu, cv]) => {
            const px3 = tx3 + (ux * cu + vx * cv) * rEarth;
            const py3 = ty3 + (uy * cu + vy * cv) * rEarth;
            const pz3 = tz3 + (uz * cu + vz * cv) * rEarth;
            const pL = Math.hypot(px3, py3, pz3) || 1;
            const sRad = rEarth * 1.012;
            return {
              x: (px3 / pL) * sRad,
              y: (py3 / pL) * sRad,
              z: (pz3 / pL) * sRad,
            };
          });
          const cProj = corners3D.map((c) => project(c.x, c.y, c.z, yaw, pitch, sc, cx, cy));

          ctx.save();
          ctx.globalAlpha = w;
          const beamCol = lockedHub && !lockedHub.h.hs.isDC ? '255, 181, 71' : '79, 209, 255';

          // Translucent 3D pyramid side faces
          for (let f = 0; f < 4; f += 1) {
            const cA = cProj[f];
            const cB = cProj[(f + 1) % 4];
            const grad = ctx.createLinearGradient(prSat.sx, prSat.sy, (cA.sx + cB.sx) * 0.5, (cA.sy + cB.sy) * 0.5);
            grad.addColorStop(0, `rgba(${beamCol}, 0.24)`);
            grad.addColorStop(1, `rgba(${beamCol}, 0.05)`);
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.moveTo(prSat.sx, prSat.sy);
            ctx.lineTo(cA.sx, cA.sy);
            ctx.lineTo(cB.sx, cB.sy);
            ctx.closePath();
            ctx.fill();
          }

          // 4 crisp 3D corner laser rays from spacecraft sensor down to surface swath corners
          ctx.strokeStyle = `rgba(${beamCol}, 0.62)`;
          ctx.lineWidth = 0.9;
          cProj.forEach((cp) => {
            ctx.beginPath();
            ctx.moveTo(prSat.sx, prSat.sy);
            ctx.lineTo(cp.sx, cp.sy);
            ctx.stroke();
          });

          // Animated 3D rectangular pulse cross-sections descending down the 3D pyramid
          for (let rIdx = 0; rIdx < 2; rIdx += 1) {
            const uR = (simT * 0.92 + rIdx * 0.5 + oIdx * 0.3) % 1;
            ctx.strokeStyle = `rgba(${beamCol}, ${(0.58 * (1 - uR * 0.3)).toFixed(2)})`;
            ctx.lineWidth = 0.95;
            ctx.beginPath();
            for (let f = 0; f < 4; f += 1) {
              const qx = lerp(pos.x, corners3D[f].x, uR);
              const qy = lerp(pos.y, corners3D[f].y, uR);
              const qz = lerp(pos.z, corners3D[f].z, uR);
              const qp = project(qx, qy, qz, yaw, pitch, sc, cx, cy);
              if (f === 0) ctx.moveTo(qp.sx, qp.sy);
              else ctx.lineTo(qp.sx, qp.sy);
            }
            ctx.closePath();
            ctx.stroke();
          }

          // Glowing 3D ground swath footprint quad on Earth's surface
          ctx.fillStyle = `rgba(${beamCol}, 0.22)`;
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

        // 2. Detailed 3D Multi-Panel Earth-Observation Spacecraft
        let tx = posNext.x - pos.x, ty = posNext.y - pos.y, tz = posNext.z - pos.z;
        const tLen = Math.hypot(tx, ty, tz) || 1;
        tx /= tLen; ty /= tLen; tz /= tLen;

        const rx = pos.x / len, ry = pos.y / len, rz = pos.z / len;
        let wx = ry * tz - rz * ty, wy = rz * tx - rx * tz, wz = rx * ty - ry * tx;
        const wLen = Math.hypot(wx, wy, wz) || 1;
        wx /= wLen; wy /= wLen; wz /= wLen;

        [-1, 1].forEach((side) => {
          const rInner = 0.06;
          const rOuter = 0.255;
          const halfChord = 0.045;
          const hA = project(pos.x + wx * side * 0.03, pos.y + wy * side * 0.03, pos.z + wz * side * 0.03, yaw, pitch, sc, cx, cy);
          const hB = project(pos.x + wx * side * rInner, pos.y + wy * side * rInner, pos.z + wz * side * rInner, yaw, pitch, sc, cx, cy);
          ctx.save();
          ctx.globalAlpha = w;
          ctx.strokeStyle = '#FFB547';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(hA.sx, hA.sy);
          ctx.lineTo(hB.sx, hB.sy);
          ctx.stroke();
          ctx.restore();

          const p0 = project(pos.x + wx * side * rInner - tx * halfChord, pos.y + wy * side * rInner - ty * halfChord, pos.z + wz * side * rInner - tz * halfChord, yaw, pitch, sc, cx, cy);
          const p1 = project(pos.x + wx * side * rOuter - tx * halfChord, pos.y + wy * side * rOuter - ty * halfChord, pos.z + wz * side * rOuter - tz * halfChord, yaw, pitch, sc, cx, cy);
          const p2 = project(pos.x + wx * side * rOuter + tx * halfChord, pos.y + wy * side * rOuter + ty * halfChord, pos.z + wz * side * rOuter + tz * halfChord, yaw, pitch, sc, cx, cy);
          const p3 = project(pos.x + wx * side * rInner + tx * halfChord, pos.y + wy * side * rInner + ty * halfChord, pos.z + wz * side * rInner + tz * halfChord, yaw, pitch, sc, cx, cy);
          drawQuad(p0, p1, p2, p3, '#0284C7', 'rgba(245, 245, 243, 0.65)', 0.95, w);

          ctx.save();
          ctx.globalAlpha = w * 0.72;
          ctx.strokeStyle = '#BAE6FD';
          ctx.lineWidth = 0.75;
          [0.33, 0.66].forEach((uCell) => {
            const rc = lerp(rInner, rOuter, uCell);
            const cA = project(pos.x + wx * side * rc - tx * halfChord, pos.y + wy * side * rc - ty * halfChord, pos.z + wz * side * rc - tz * halfChord, yaw, pitch, sc, cx, cy);
            const cB = project(pos.x + wx * side * rc + tx * halfChord, pos.y + wy * side * rc + ty * halfChord, pos.z + wz * side * rc + tz * halfChord, yaw, pitch, sc, cx, cy);
            ctx.beginPath();
            ctx.moveTo(cA.sx, cA.sy);
            ctx.lineTo(cB.sx, cB.sy);
            ctx.stroke();
          });
          ctx.restore();
        });

        // 3D Spacecraft bus
        drawIsoCube3D(pos.x, pos.y, pos.z, 0.038, yaw, pitch, sc, cx, cy, {
          top: '#FFFFFF',
          left: '#CBD5E1',
          front: '#E2E8F0',
          right: '#94A3B8',
          stroke: '#0F172A',
        }, w);
      };

      // 1. Back half of orbits + behind-limb satellites
      drawOrbitHalf(false);
      [0, 1].forEach((oIdx) => {
        const pr = project(sat3D[oIdx].x, sat3D[oIdx].y, sat3D[oIdx].z, yaw, pitch, sc, cx, cy);
        if (pr.z < 0) drawSatellite(oIdx);
      });

      // 2. Volumetric 3D Obsidian-Glass Earth Sphere with Far-Side Parallax + 3D Meridians + Lambertian Continents
      const pCenter = project(0, 0, 0, yaw, pitch, sc, cx, cy);
      const rPx = rEarth * sc * pCenter.persp;

      ctx.save();
      ctx.globalAlpha = w;
      // Outer 3D atmospheric scattering halo
      const atm = ctx.createRadialGradient(pCenter.sx - rPx * 0.14, pCenter.sy - rPx * 0.16, rPx * 0.84, pCenter.sx, pCenter.sy, rPx * 1.24);
      atm.addColorStop(0, 'rgba(79, 209, 255, 0.34)');
      atm.addColorStop(0.55, 'rgba(56, 189, 248, 0.12)');
      atm.addColorStop(1, 'rgba(79, 209, 255, 0)');
      ctx.fillStyle = atm;
      ctx.beginPath();
      ctx.arc(pCenter.sx, pCenter.sy, rPx * 1.24, 0, Math.PI * 2);
      ctx.fill();

      // Deep 3D directional sunlit-to-terminator ocean sphere gradient
      const sph = ctx.createRadialGradient(
        pCenter.sx - rPx * 0.38,
        pCenter.sy - rPx * 0.38,
        rPx * 0.05,
        pCenter.sx + rPx * 0.12,
        pCenter.sy + rPx * 0.14,
        rPx * 1.06
      );
      sph.addColorStop(0, '#243D5C');
      sph.addColorStop(0.38, '#132338');
      sph.addColorStop(0.74, '#08101C');
      sph.addColorStop(1, '#03060B');
      ctx.fillStyle = sph;
      ctx.beginPath();
      ctx.arc(pCenter.sx, pCenter.sy, rPx, 0, Math.PI * 2);
      ctx.fill();

      // Clip surface details cleanly inside the planetary disk
      ctx.save();
      ctx.beginPath();
      ctx.arc(pCenter.sx, pCenter.sy, rPx - 0.5, 0, Math.PI * 2);
      ctx.clip();

      // A. Back-hemisphere (z < 0) translucent 3D meridians + counter-rotating far-side continents for true glass-globe depth!
      const cyw = Math.cos(yaw), syw = Math.sin(yaw);
      const cp = Math.cos(pitch), sp = Math.sin(pitch);
      const dotBrightSz = clamp(rPx * 0.021, 1.05, 2.25);
      const dotMidSz = clamp(rPx * 0.018, 0.92, 1.90);
      const dotLimbSz = clamp(rPx * 0.014, 0.80, 1.45);
      const dotBackSz = clamp(rPx * 0.012, 0.72, 1.30);

      // 12 Rotating 3D Longitude Meridians (back half subtle, front half crisp curved 3D arcs!)
      for (let m = 0; m < 12; m += 1) {
        const mLon = (m / 12) * Math.PI * 2;
        ['back', 'front'].forEach((pass) => {
          ctx.strokeStyle =
            pass === 'front'
              ? m % 3 === 0
                ? 'rgba(79, 209, 255, 0.24)'
                : 'rgba(245, 245, 243, 0.11)'
              : 'rgba(79, 209, 255, 0.05)';
          ctx.lineWidth = pass === 'front' && m % 3 === 0 ? 0.9 : 0.65;
          ctx.beginPath();
          let pen = false;
          for (let s = 0; s <= 36; s += 1) {
            const lat = -Math.PI * 0.48 + (s / 36) * Math.PI * 0.96;
            const pt = spherePt(lat, mLon);
            const ok = pass === 'front' ? pt.z >= -0.01 : pt.z < 0.01;
            if (ok) {
              if (!pen) { ctx.moveTo(pt.sx, pt.sy); pen = true; }
              else ctx.lineTo(pt.sx, pt.sy);
            } else pen = false;
          }
          ctx.stroke();
        });
      }

      // 5 Latitude Parallels (including luminous cyan Equator)
      [-0.78, -0.39, 0, 0.39, 0.78].forEach((lat, lIdx) => {
        ctx.strokeStyle = lIdx === 2 ? 'rgba(79, 209, 255, 0.38)' : 'rgba(245, 245, 243, 0.13)';
        ctx.lineWidth = lIdx === 2 ? 1.05 : 0.7;
        ctx.beginPath();
        let pen = false;
        for (let s = 0; s <= 54; s += 1) {
          const lon = (s / 54) * Math.PI * 2;
          const pt = spherePt(lat, lon);
          if (pt.z >= -0.02) {
            if (!pen) { ctx.moveTo(pt.sx, pt.sy); pen = true; }
            else ctx.lineTo(pt.sx, pt.sy);
          } else pen = false;
        }
        ctx.stroke();
      });

      // Batch-render 1,605 Equal-Area Real-Geography Continent Dots in 4 3D Depth/Lighting Tiers (< 0.25ms!)
      const backDots = [];
      const limbDots = [];
      const midDots = [];
      const brightDots = [];
      for (let i = 0; i < earthLandDots.length; i += 1) {
        const d = earthLandDots[i];
        const a = d.lon + earthSpin;
        const x = rEarth * d.cl * Math.sin(a);
        const y = rEarth * d.sl;
        const z = rEarth * d.cl * Math.cos(a);
        const x1 = x * cyw - z * syw;
        const z1 = x * syw + z * cyw;
        const y2 = y * cp - z1 * sp;
        const z2 = y * sp + z1 * cp;
        const persp = 5.4 / (5.4 - z2);
        const sx = cx + x1 * sc * persp;
        const sy = cy - y2 * sc * persp;
        if (z2 <= 0.01) {
          // Far-side counter-rotating ghost continents (subsample every 2nd dot on compact mobile for ultra-clean glass clarity)
          if (!compact || (i & 1) === 0) backDots.push(sx, sy);
          continue;
        }
        // 3D directional Lambertian surface normal dot-product with upper-left sun light L = (-0.45, 0.50, 0.74)
        const nx = x1 / rEarth;
        const ny = y2 / rEarth;
        const nz = z2 / rEarth;
        const nl = -0.45 * nx + 0.50 * ny + 0.74 * nz;
        if (nz > 0.34 && nl > 0.52) {
          brightDots.push(sx, sy);
        } else if (nz > 0.18) {
          midDots.push(sx, sy);
        } else {
          limbDots.push(sx, sy);
        }
      }

      // Pass 0: Far-side translucent cyan parallax continents
      ctx.fillStyle = 'rgba(79, 209, 255, 0.115)';
      ctx.beginPath();
      for (let i = 0; i < backDots.length; i += 2) {
        ctx.rect(backDots[i] - dotBackSz * 0.5, backDots[i + 1] - dotBackSz * 0.5, dotBackSz, dotBackSz);
      }
      ctx.fill();

      // Pass 1: Atmospheric limb horizon continents
      ctx.fillStyle = 'rgba(79, 209, 255, 0.44)';
      ctx.beginPath();
      for (let i = 0; i < limbDots.length; i += 2) {
        ctx.rect(limbDots[i] - dotLimbSz * 0.5, limbDots[i + 1] - dotLimbSz * 0.5, dotLimbSz, dotLimbSz);
      }
      ctx.fill();

      // Pass 2: Mid-hemisphere architectural silver-slate continents
      ctx.fillStyle = '#CBD5E1';
      ctx.beginPath();
      for (let i = 0; i < midDots.length; i += 2) {
        ctx.rect(midDots[i] - dotMidSz * 0.5, midDots[i + 1] - dotMidSz * 0.5, dotMidSz, dotMidSz);
      }
      ctx.fill();

      // Pass 3: Sun-facing specular ice-white crest continents
      ctx.fillStyle = '#F8FAFC';
      ctx.beginPath();
      for (let i = 0; i < brightDots.length; i += 2) {
        ctx.rect(brightDots[i] - dotBrightSz * 0.5, brightDots[i + 1] - dotBrightSz * 0.5, dotBrightSz, dotBrightSz);
      }
      ctx.fill();

      // Inner 3D Fresnel atmospheric rim shadow/glow inside planetary clip
      const fresnel = ctx.createRadialGradient(pCenter.sx, pCenter.sy, rPx * 0.72, pCenter.sx, pCenter.sy, rPx);
      fresnel.addColorStop(0, 'rgba(79, 209, 255, 0)');
      fresnel.addColorStop(0.76, 'rgba(79, 209, 255, 0.04)');
      fresnel.addColorStop(1, 'rgba(79, 209, 255, 0.26)');
      ctx.fillStyle = fresnel;
      ctx.beginPath();
      ctx.arc(pCenter.sx, pCenter.sy, rPx, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore(); // End planetary disk clip

      // Elevated 3D Ballistic Great-Circle Power-Grid & Telemetry Arcs (drawn OUTSIDE clip so arcs visibly rise above Earth's limb in 3D!)
      earthGridLinks.forEach(([ia, ib], gIdx) => {
        const a = earthHotspots[ia];
        const b = earthHotspots[ib];
        ctx.strokeStyle = 'rgba(79, 209, 255, 0.88)';
        ctx.lineWidth = compact ? 1.2 : 1.45;
        ctx.beginPath();
        let pen = false;
        const arcPts = [];
        for (let s = 0; s <= 24; s += 1) {
          const u = s / 24;
          const lat = lerp(a.lat, b.lat, u) + Math.sin(u * Math.PI) * 0.07;
          const lon = lerp(a.lon, b.lon, u);
          const alt = 1.012 + Math.sin(u * Math.PI) * 0.085;
          const pt = spherePt(lat, lon, alt);
          arcPts.push(pt);
          if (pt.z >= 0.01) {
            if (!pen) { ctx.moveTo(pt.sx, pt.sy); pen = true; }
            else ctx.lineTo(pt.sx, pt.sy);
          } else pen = false;
        }
        ctx.stroke();

        const uPulse = (simT * 0.58 + gIdx * 0.19) % 1;
        const pSlot = arcPts[Math.min(arcPts.length - 1, Math.floor(uPulse * arcPts.length))];
        if (pSlot && pSlot.z >= 0.03) {
          ctx.fillStyle = '#FFB547';
          ctx.beginPath();
          ctx.arc(pSlot.sx, pSlot.sy, (compact ? 1.8 : 2.4) * pSlot.persp, 0, Math.PI * 2);
          ctx.fill();
        }
      });

      // Raised 3D Continental Hyperscale Campus Prisms (#4FD1FF) & Utility Grid Queue Beacons (#FFB547)
      projHubs.forEach(({ hs, idx, pt, pinTop, p3Top }) => {
        if (pt.z < 0.05) return;
        const pulse = 0.5 + 0.5 * Math.sin(simT * 3.1 + idx * 1.3);

        ctx.strokeStyle = hs.col;
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.moveTo(pt.sx, pt.sy);
        ctx.lineTo(pinTop.sx, pinTop.sy);
        ctx.stroke();

        if (hs.isDC) {
          // 3D miniature hyperscale campus monolith on raised telemetry spire
          drawIsoCube3D(p3Top.x, p3Top.y, p3Top.z, compact ? 0.025 : 0.030, yaw, pitch, sc, cx, cy, {
            top: '#E0F7FF',
            left: '#4FD1FF',
            front: '#0EA5E9',
            right: '#0369A1',
            stroke: '#082F49',
          }, w);
        } else {
          // High-load utility grid bottleneck node
          ctx.fillStyle = hs.col;
          ctx.strokeStyle = '#FFFFFF';
          ctx.lineWidth = 1.0;
          ctx.beginPath();
          ctx.arc(pinTop.sx, pinTop.sy, (compact ? 2.5 : 3.3) * pinTop.persp, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }

        ctx.strokeStyle = hs.col;
        ctx.lineWidth = 1.0;
        ctx.globalAlpha = w * (0.34 + 0.44 * pulse);
        ctx.beginPath();
        ctx.arc(pt.sx, pt.sy, (compact ? 3.8 + pulse * 3.4 : 5.2 + pulse * 4.8) * pt.persp, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = w;
      });

      // Crisp 3D atmospheric limb rim + bright sunlit upper-left horizon crescent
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

      // 3. Front half of orbits + front satellites
      drawOrbitHalf(true);
      [0, 1].forEach((oIdx) => {
        const pr = project(sat3D[oIdx].x, sat3D[oIdx].y, sat3D[oIdx].z, yaw, pitch, sc, cx, cy);
        if (pr.z >= 0) drawSatellite(oIdx);
      });

      // 4. 4-Quadrant Collision-Free Real-World Regional Telemetry Callouts (Up to 4 Live Named Hubs Simultaneously!)
      if (w > 0.25) {
        const hudA = smoothstep(0.25, 0.75, w);
        const visibleHubs = projHubs
          .filter((h) => h.pt.z > 0.14)
          .sort((a, b) => (b.hs.prio * 0.32 + b.pt.z) - (a.hs.prio * 0.32 + a.pt.z));

        const leftPool = visibleHubs.filter((h) => h.pinTop.sx < cx);
        const rightPool = visibleHubs.filter((h) => h.pinTop.sx >= cx);

        const useShort = cw < 560;
        const pickSideTwo = (pool) => {
          if (pool.length <= 1) return pool.slice();
          const first = pool[0];
          const candidates = pool.filter(
            (h) =>
              h !== first &&
              Math.abs(h.pinTop.sy - first.pinTop.sy) > (compact ? 18 : 28) &&
              // Prevent dragging two high-latitude northern hubs to opposite poles across the whole globe
              (Math.max(first.pinTop.sy, h.pinTop.sy) >= cy - rPx * 0.24)
          );
          if (!candidates.length) return [first];
          const second = candidates.find((h) => h.hs.isDC !== first.hs.isDC) || candidates[0];
          const pair = [first, second];
          pair.sort((a, b) => a.pinTop.sy - b.pinTop.sy);
          return pair;
        };

        const leftPicked = pickSideTwo(leftPool);
        const rightPicked = pickSideTwo(rightPool);

        const drawSlotCallout = (h, sideSign, slotIdx, slotCount) => {
          const text = useShort ? h.hs.short : h.hs.label;
          ctx.save();
          ctx.globalAlpha = hudA;
          ctx.font = `${compact ? '500 7.9px' : '500 9.0px'} "Geist Mono", monospace`;
          const padX = compact ? 5 : 8;
          const bh = compact ? 17 : 20;
          const tw = ctx.measureText(text).width;
          const bw = Math.round(tw + padX * 2 + 10);

          let bx;
          if (sideSign < 0) {
            bx = compact ? 6 : Math.round(clamp(cx - rPx * 1.04 - bw, 8, Math.max(8, cx - rPx * 0.78 - bw)));
          } else {
            bx = compact ? Math.max(6, cw - bw - 6) : Math.round(clamp(cx + rPx * 0.78, Math.min(cw - bw - 8, cx + rPx * 0.78), cw - bw - 8));
          }

          let targetY;
          if (slotCount === 1) {
            targetY = clamp(h.pinTop.sy - bh * 0.5, 10, ch - bh - 12);
          } else if (slotIdx === 0) {
            targetY = compact ? clamp(cy - rPx * 0.90, 8, cy - bh - 8) : clamp(Math.min(h.pinTop.sy - 16, cy - rPx * 0.52), 12, cy - bh - 10);
          } else {
            targetY = compact ? clamp(Math.max(h.pinTop.sy + 8, cy + rPx * 0.36), cy + 8, ch - bh - 10) : clamp(Math.max(h.pinTop.sy + 10, cy + rPx * 0.32), cy + 10, ch - bh - 14);
          }
          const by = Math.round(targetY);

          const attachX = sideSign < 0 ? bx + bw : bx;
          const attachY = by + bh * 0.5;
          const elbowX = Math.round(lerp(h.pinTop.sx, attachX, 0.52));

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

        leftPicked.forEach((h, idx) => drawSlotCallout(h, -1, idx, leftPicked.length));
        rightPicked.forEach((h, idx) => drawSlotCallout(h, 1, idx, rightPicked.length));
      }
    };

    // -----------------------------------------------------------------------
    // LAB 01: Applied Intelligence Lab — 3D Patents & Papers -> Neural Network -> Twin Python Physics Filter -> Verified Matches
    // -----------------------------------------------------------------------
    const renderAppliedLab = (w, yawBase, pitchBase, baseScale, cx, cy) => {
      const compact = cw < 480;
      const sc = baseScale * lerp(0.90, 1.0, w);
      const yaw = 0.28 + Math.sin(simT * 0.22) * 0.10 + mouseX * 0.16;
      const pitch = 0.23 - mouseY * 0.10;

      // 1. Stage Left: Streaming 3D Front-Angled Patent & Research Document Sheets Entering Neural Input Layer
      let topFolioAnchor = null;
      patentFolios.forEach((pf, fIdx) => {
        const u = (simT * 0.24 + pf.phase) % 1;
        const fx = lerp(-1.40, -0.84, u);
        const fy = lerp(pf.y * 1.15, pf.targetNode.y, smoothstep(0.35, 1.0, u));
        const fz = lerp(pf.z * 1.10, pf.targetNode.z, smoothstep(0.35, 1.0, u));
        const fade = Math.sin(u * Math.PI);
        const hw = 0.082;
        const hh = 0.105;
        const tiltZ = 0.032;

        // Orient document sheet in 3/4 (X, Y) perspective so every visitor sees crisp 3D pages!
        const cTL = project(fx - hw, fy + hh, fz + tiltZ, yaw, pitch, sc, cx, cy);
        const cTR = project(fx + hw, fy + hh, fz - tiltZ, yaw, pitch, sc, cx, cy);
        const cBR = project(fx + hw, fy - hh, fz - tiltZ, yaw, pitch, sc, cx, cy);
        const cBL = project(fx - hw, fy - hh, fz + tiltZ, yaw, pitch, sc, cx, cy);

        if (fIdx === 1 || (!topFolioAnchor && fy > 0.15)) {
          topFolioAnchor = project(fx, fy + hh, fz, yaw, pitch, sc, cx, cy);
        }

        const fAlpha = w * clamp(fade * 1.4, 0.16, 0.96);
        drawQuad(cTL, cTR, cBR, cBL, '#171C28', 'rgba(245, 245, 243, 0.48)', 0.95, fAlpha);

        // Colored discipline header bar on each 3D patent sheet
        const hBL = project(fx - hw, fy + hh - 0.032, fz + tiltZ, yaw, pitch, sc, cx, cy);
        const hBR = project(fx + hw, fy + hh - 0.032, fz - tiltZ, yaw, pitch, sc, cx, cy);
        drawQuad(cTL, cTR, hBR, hBL, pf.accent, null, 0, fAlpha);

        // Crisp title rule + paragraph lines across patent sheet
        ctx.save();
        ctx.globalAlpha = fAlpha * 0.72;
        ctx.strokeStyle = '#CBD5E1';
        ctx.lineCap = 'round';
        [
          { ly: 0.032, wF: 0.55, lw: 1.3 },
          { ly: -0.008, wF: 0.76, lw: 0.85 },
          { ly: -0.042, wF: 0.72, lw: 0.85 },
          { ly: -0.074, wF: 0.50, lw: 0.85 },
        ].forEach((ln) => {
          const xStart = fx - hw * 0.72;
          const xEnd = xStart + hw * 1.44 * ln.wF;
          const lA = project(xStart, fy + ln.ly, lerp(fz + tiltZ, fz - tiltZ, 0.14), yaw, pitch, sc, cx, cy);
          const lB = project(xEnd, fy + ln.ly, lerp(fz + tiltZ, fz - tiltZ, 0.14 + 0.72 * ln.wF), yaw, pitch, sc, cx, cy);
          ctx.lineWidth = ln.lw;
          ctx.beginPath();
          ctx.moveTo(lA.sx, lA.sy);
          ctx.lineTo(lB.sx, lB.sy);
          ctx.stroke();
        });
        ctx.restore();
      });

      // Project all neural & output nodes
      const projNodes = new Map();
      nnLayers.forEach((layer) => {
        layer.forEach((n) => {
          const yBob = Math.sin(simT * 1.4 + n.layer * 0.8 + n.idx) * 0.016;
          projNodes.set(n, project(n.x, n.y + yBob, n.z, yaw, pitch, sc, cx, cy));
        });
      });

      const edgeItems = nnEdges.map((ed) => {
        const pa = projNodes.get(ed.a);
        const pb = ed.b.rejectedStop
          ? project(ed.b.x, ed.b.y, ed.b.z, yaw, pitch, sc, cx, cy)
          : projNodes.get(ed.b);
        return { ed, pa, pb, z: (pa.z + pb.z) * 0.5 };
      });
      edgeItems.sort((a, b) => a.z - b.z);

      const waveClock = (simT * 0.46) % 1;
      let rejectCalloutPt = null;

      const drawEdgeItem = ({ ed, pa, pb }) => {
        ctx.save();
        const depthA = clamp((pa.z + pb.z + 2.2) / 4.4, 0.28, 1.0);
        if (ed.survivesGate) {
          ctx.strokeStyle = 'rgba(13, 148, 136, 0.68)';
          ctx.lineWidth = 1.65;
          ctx.globalAlpha = w * depthA;
        } else if (ed.rejected) {
          ctx.strokeStyle = 'rgba(220, 38, 38, 0.30)';
          ctx.setLineDash([3, 3]);
          ctx.lineWidth = 1.0;
          ctx.globalAlpha = w * depthA;
        } else if (ed.activePath) {
          ctx.strokeStyle = 'rgba(255, 181, 71, 0.54)';
          ctx.lineWidth = 1.3;
          ctx.globalAlpha = w * depthA;
        } else {
          ctx.strokeStyle = 'rgba(245, 245, 243, 0.16)';
          ctx.lineWidth = 0.85;
          ctx.globalAlpha = w * depthA;
        }
        ctx.beginPath();
        ctx.moveTo(pa.sx, pa.sy);
        ctx.lineTo(pb.sx, pb.sy);
        ctx.stroke();
        ctx.setLineDash([]);

        if (ed.activePath) {
          const u = (waveClock * 1.4 + ed.phase) % 1;
          const sx = lerp(pa.sx, pb.sx, u);
          const sy = lerp(pa.sy, pb.sy, u);
          const persp = lerp(pa.persp, pb.persp, u);
          ctx.globalAlpha = w * Math.sin(u * Math.PI) * 0.96;
          ctx.fillStyle = ed.survivesGate ? '#0D9488' : '#F59E0B';
          ctx.beginPath();
          ctx.arc(sx, sy, (ed.survivesGate ? 3.2 : 2.5) * persp, 0, Math.PI * 2);
          ctx.fill();
        } else if (ed.rejected) {
          // Visible Physics Rejection: candidate hits Gate at u=0.55, flashes red-amber & deflects downward!
          const u = (waveClock * 1.15 + ed.phase) % 1;
          if (u < 0.58) {
            const k = u / 0.58;
            ctx.globalAlpha = w * 0.9;
            ctx.fillStyle = '#F59E0B';
            ctx.beginPath();
            ctx.arc(lerp(pa.sx, pb.sx, k), lerp(pa.sy, pb.sy, k), 2.4 * pb.persp, 0, Math.PI * 2);
            ctx.fill();
          } else {
            const k = (u - 0.58) / 0.42;
            const dropPt = project(
              ed.b.x - k * 0.14,
              ed.b.y - k * k * 0.62,
              ed.b.z,
              yaw,
              pitch,
              sc,
              cx,
              cy
            );
            if (!rejectCalloutPt || ed.b.y < -0.1) rejectCalloutPt = pb;
            ctx.globalAlpha = w * (1 - k) * 0.92;
            ctx.fillStyle = '#DC2626';
            ctx.beginPath();
            ctx.arc(dropPt.sx, dropPt.sy, 2.5 * dropPt.persp, 0, Math.PI * 2);
            ctx.fill();

            // Impact rejection ring right on the Physics Gate surface
            if (k < 0.35) {
              ctx.strokeStyle = '#DC2626';
              ctx.lineWidth = 1.1;
              ctx.beginPath();
              ctx.arc(pb.sx, pb.sy, (3 + k * 18) * pb.persp, 0, Math.PI * 2);
              ctx.stroke();
            }
          }
        }
        ctx.restore();
      };

      // Draw pre-gate neural pathways
      edgeItems.filter((it) => !it.ed.survivesGate).forEach(drawEdgeItem);

      // 2. Stage Center-Right: 3D Twin-Frame Python Physics Filter Gate (x = +0.52 .. +0.62)
      const gxA = 0.52;
      const gxB = 0.62;
      const gy = 0.60;
      const gz = 0.54;
      const frameA = [
        project(gxA, -gy, -gz, yaw, pitch, sc, cx, cy),
        project(gxA, -gy, gz, yaw, pitch, sc, cx, cy),
        project(gxA, gy, gz, yaw, pitch, sc, cx, cy),
        project(gxA, gy, -gz, yaw, pitch, sc, cx, cy),
      ];
      const frameB = [
        project(gxB, -gy, -gz, yaw, pitch, sc, cx, cy),
        project(gxB, -gy, gz, yaw, pitch, sc, cx, cy),
        project(gxB, gy, gz, yaw, pitch, sc, cx, cy),
        project(gxB, gy, -gz, yaw, pitch, sc, cx, cy),
      ];

      // 3D depth struts linking twin calibration gate frames
      ctx.save();
      ctx.globalAlpha = w * 0.65;
      ctx.strokeStyle = '#B45309';
      ctx.lineWidth = 1.1;
      for (let c = 0; c < 4; c += 1) {
        ctx.beginPath();
        ctx.moveTo(frameA[c].sx, frameA[c].sy);
        ctx.lineTo(frameB[c].sx, frameB[c].sy);
        ctx.stroke();
      }
      ctx.restore();

      drawQuad(frameB[0], frameB[1], frameB[2], frameB[3], 'rgba(245, 158, 11, 0.07)', 'rgba(180, 83, 9, 0.62)', 1.15, w);
      drawQuad(frameA[0], frameA[1], frameA[2], frameA[3], 'rgba(245, 158, 11, 0.12)', '#D97706', 1.5, w);

      // Precision physics constraint mesh + live sweeping laser scan bar inside Gate
      ctx.save();
      ctx.globalAlpha = w * 0.36;
      ctx.strokeStyle = '#B45309';
      ctx.lineWidth = 0.8;
      for (let g = -2; g <= 2; g += 1) {
        const u = g / 3;
        const hA = project(gxA, u * gy, -gz, yaw, pitch, sc, cx, cy);
        const hB = project(gxA, u * gy, gz, yaw, pitch, sc, cx, cy);
        ctx.beginPath(); ctx.moveTo(hA.sx, hA.sy); ctx.lineTo(hB.sx, hB.sy); ctx.stroke();

        const vA = project(gxA, -gy, u * gz, yaw, pitch, sc, cx, cy);
        const vB = project(gxA, gy, u * gz, yaw, pitch, sc, cx, cy);
        ctx.beginPath(); ctx.moveTo(vA.sx, vA.sy); ctx.lineTo(vB.sx, vB.sy); ctx.stroke();
      }

      // Sweeping active physics verification laser line across gate aperture
      const scanY = Math.sin(simT * 1.85) * gy * 0.86;
      const sA = project(gxA, scanY, -gz, yaw, pitch, sc, cx, cy);
      const sB = project(gxA, scanY, gz, yaw, pitch, sc, cx, cy);
      ctx.globalAlpha = w * 0.88;
      ctx.strokeStyle = '#D97706';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(sA.sx, sA.sy);
      ctx.lineTo(sB.sx, sB.sy);
      ctx.stroke();
      ctx.restore();

      // Draw surviving emerald pathways piercing cleanly through the Twin Physics Gate
      edgeItems.filter((it) => it.ed.survivesGate).forEach(drawEdgeItem);

      // 3. Draw Sleek Volumetric Neural Nodes (Layers 0..2) + 3D Crystalline Verified Monoliths (Layer 3)
      const allNodes = [];
      nnLayers.forEach((layer) => {
        layer.forEach((n) => {
          allNodes.push({ n, pr: projNodes.get(n) });
        });
      });
      allNodes.sort((a, b) => a.pr.z - b.pr.z);

      allNodes.forEach(({ n, pr }) => {
        if (n.layer === 3) {
          // Verified Cross-Field Breakthroughs rendered as crisp 3D Faceted Emerald Crystalline Cubes!
          const yBob = Math.sin(simT * 1.4 + n.layer * 0.8 + n.idx) * 0.016;
          drawIsoCube3D(n.x, n.y + yBob, n.z, 0.082, yaw, pitch, sc, cx, cy, {
            top: '#CCFBF1',
            left: '#2DD4BF',
            front: '#14B8A6',
            right: '#0F766E',
            stroke: '#064E3B',
          }, w);

          const pulse = 0.5 + 0.5 * Math.sin(simT * 2.6 + n.idx);
          const ringR = Math.max(compact ? 7 : 12, sc * 0.088) + pulse * Math.max(2, sc * 0.022);
          ctx.save();
          ctx.globalAlpha = w * (0.36 + 0.36 * pulse);
          ctx.strokeStyle = '#0D9488';
          ctx.lineWidth = 1.15;
          ctx.beginPath();
          ctx.arc(pr.sx, pr.sy, ringR * pr.persp, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
          return;
        }

        // Sleek Architectural Volumetric Neural Nodes (proportionally scaled so mobile & desktop show every connection clearly!)
        const baseR = Math.max(compact ? 2.3 : 3.8, sc * (n.survivor ? 0.036 : 0.027)) * pr.persp;
        ctx.save();
        ctx.globalAlpha = w;
        if (n.survivor) {
          ctx.fillStyle = 'rgba(245, 158, 11, 0.20)';
          ctx.beginPath();
          ctx.arc(pr.sx, pr.sy, baseR * 1.85, 0, Math.PI * 2);
          ctx.fill();
        }

        const grad = ctx.createRadialGradient(pr.sx - baseR * 0.3, pr.sy - baseR * 0.3, baseR * 0.1, pr.sx, pr.sy, baseR);
        if (n.survivor) {
          grad.addColorStop(0, '#FFFBEB');
          grad.addColorStop(0.5, '#F59E0B');
          grad.addColorStop(1, '#B45309');
        } else {
          grad.addColorStop(0, '#FFFFFF');
          grad.addColorStop(0.65, '#94A3B8');
          grad.addColorStop(1, '#475569');
        }
        ctx.fillStyle = grad;
        ctx.strokeStyle = n.survivor ? 'rgba(146, 64, 14, 0.55)' : 'rgba(51, 65, 85, 0.45)';
        ctx.lineWidth = 0.75;
        ctx.beginPath();
        ctx.arc(pr.sx, pr.sy, baseR, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      });

      // 4. Self-Explanatory Architectural 3D Stage Callouts (Zero Overlap With Cubes or Mobile Neighbor Badges!)
      if (w > 0.25) {
        const hudA = smoothstep(0.25, 0.75, w);
        const pFolioTag = project(-1.18, 0.44, 0, yaw, pitch, sc, cx, cy);
        const pGateTop = frameA[2];
        const pGateBot = frameA[0];
        const pSurvTop = projNodes.get(nnLayers[3][0]);

        drawHudCallout(
          pFolioTag.sx,
          pFolioTag.sy,
          compact ? -8 : -20,
          compact ? -22 : -26,
          'PATENTS & PAPERS',
          '#0284C7',
          hudA
        );
        if (compact) {
          // On compact mobile, place PHYSICS FILTER cleanly below the gate so top-left & top-right breathe!
          drawHudCallout(
            pGateBot.sx,
            pGateBot.sy,
            -12,
            22,
            'PYTHON PHYSICS FILTER',
            '#D97706',
            hudA
          );
        } else {
          drawHudCallout(
            pGateTop.sx,
            pGateTop.sy,
            -18,
            -26,
            'PYTHON PHYSICS FILTER',
            '#D97706',
            hudA
          );
          drawHudCallout(
            pGateBot.sx,
            pGateBot.sy,
            -28,
            22,
            'FAILS PHYSICS LIMITS',
            '#DC2626',
            hudA * 0.92
          );
        }
        // Place VERIFIED BREAKTHROUGHS cleanly ABOVE the top emerald cube so all 3 cubes & beams stay 100% clear!
        drawHudCallout(
          pSurvTop.sx,
          pSurvTop.sy,
          compact ? 8 : 22,
          compact ? -32 : -34,
          compact ? 'VERIFIED MATCH' : 'VERIFIED BREAKTHROUGHS',
          '#0D9488',
          hudA
        );
      }
    };

    // -----------------------------------------------------------------------
    // LAB 02: Media Lab — TekBeacon.org: Primary 3D Science Video Broadcast Player + Companion Zero-Paywall Open Report
    // -----------------------------------------------------------------------
    const renderMediaLab = (w, yawBase, pitchBase, baseScale, cx, cy) => {
      const compact = cw < 480;
      const sc = baseScale * lerp(0.90, 1.0, w);
      const yaw = 0.25 + Math.sin(simT * 0.22) * 0.08 + mouseX * 0.14;
      const pitch = 0.21 - mouseY * 0.08;

      // 1. Left Source: Verified 3D Mission Finding Crystalline Core + Expanding Open-Broadcast Rings
      const srcX = -1.06;
      const srcY = 0.02 + Math.sin(simT * 1.4) * 0.025;
      const srcZ = 0.06;

      for (let r = 0; r < 3; r += 1) {
        const uR = (simT * 0.45 + r / 3) % 1;
        const rad = 0.16 + uR * 0.36;
        ctx.save();
        ctx.globalAlpha = w * (1 - uR) * 0.55;
        ctx.strokeStyle = '#9333EA';
        ctx.lineWidth = 1.15;
        ctx.beginPath();
        for (let s = 0; s <= 36; s += 1) {
          const a = (s / 36) * Math.PI * 2;
          const pt = project(srcX + Math.cos(a) * rad, srcY - 0.16, srcZ + Math.sin(a) * rad, yaw, pitch, sc, cx, cy);
          if (s === 0) ctx.moveTo(pt.sx, pt.sy);
          else ctx.lineTo(pt.sx, pt.sy);
        }
        ctx.stroke();
        ctx.restore();
      }

      // Sculpted 3D Emerald Verified Finding Monolith (Direct 1:1 Continuity from Applied Lab's Verified Survivor!)
      drawIsoCube3D(srcX, srcY, srcZ, 0.115, yaw, pitch, sc, cx, cy, {
        top: '#CCFBF1',
        left: '#2DD4BF',
        front: '#14B8A6',
        right: '#0F766E',
        stroke: '#064E3B',
      }, w);

      // Sleek 3D wireframe violet broadcast cradle surrounding the emerald Verified Finding cube
      const crR = 0.175;
      const crPts = [
        project(srcX - crR, srcY - crR, srcZ - crR, yaw, pitch, sc, cx, cy),
        project(srcX + crR, srcY - crR, srcZ - crR, yaw, pitch, sc, cx, cy),
        project(srcX + crR, srcY - crR, srcZ + crR, yaw, pitch, sc, cx, cy),
        project(srcX - crR, srcY - crR, srcZ + crR, yaw, pitch, sc, cx, cy),
        project(srcX - crR, srcY + crR, srcZ - crR, yaw, pitch, sc, cx, cy),
        project(srcX + crR, srcY + crR, srcZ - crR, yaw, pitch, sc, cx, cy),
        project(srcX + crR, srcY + crR, srcZ + crR, yaw, pitch, sc, cx, cy),
        project(srcX - crR, srcY + crR, srcZ + crR, yaw, pitch, sc, cx, cy),
      ];
      ctx.save();
      ctx.globalAlpha = w * 0.62;
      ctx.strokeStyle = '#9333EA';
      ctx.lineWidth = 1.05;
      [[0,1],[1,2],[2,3],[3,0],[4,5],[5,6],[6,7],[7,4],[0,4],[1,5],[2,6],[3,7]].forEach(([a, b]) => {
        ctx.beginPath();
        ctx.moveTo(crPts[a].sx, crPts[a].sy);
        ctx.lineTo(crPts[b].sx, crPts[b].sy);
        ctx.stroke();
      });
      ctx.restore();

      // 2. Two 3D Broadcast Transmission Arcs:
      //    - Primary Upper Arc -> Dominant 3D TekBeacon Science Video Broadcast Player
      //    - Secondary Lower Arc -> Companion 3D Zero-Paywall Open Report Spread
      const vidCenter = { x: 0.48, y: 0.30 + Math.sin(simT * 1.15) * 0.018, z: 0.10 };
      const docCenter = { x: 0.50, y: -0.49 + Math.sin(simT * 1.15 + 1.3) * 0.018, z: 0.02 };

      [
        { dst: { x: vidCenter.x - 0.64, y: vidCenter.y - 0.02, z: vidCenter.z }, lift: 0.24, col: '#9333EA', lw: 1.75 },
        { dst: { x: docCenter.x - 0.46, y: docCenter.y + 0.02, z: docCenter.z }, lift: -0.16, col: '#A855F7', lw: 1.35 },
      ].forEach((arc, aIdx) => {
        ctx.save();
        ctx.globalAlpha = w * 0.82;
        ctx.strokeStyle = arc.col;
        ctx.lineWidth = arc.lw;
        ctx.beginPath();
        const curvePts = [];
        for (let s = 0; s <= 24; s += 1) {
          const u = s / 24;
          const bx = lerp(srcX + 0.16, arc.dst.x, u);
          const by = lerp(srcY, arc.dst.y, u) + Math.sin(u * Math.PI) * arc.lift;
          const bz = lerp(srcZ, arc.dst.z, u);
          const pt = project(bx, by, bz, yaw, pitch, sc, cx, cy);
          curvePts.push(pt);
          if (s === 0) ctx.moveTo(pt.sx, pt.sy);
          else ctx.lineTo(pt.sx, pt.sy);
        }
        ctx.stroke();

        for (let p = 0; p < 2; p += 1) {
          const uP = (simT * 0.64 + p * 0.5 + aIdx * 0.25) % 1;
          const idx = Math.min(curvePts.length - 1, Math.floor(uP * curvePts.length));
          const bp = curvePts[idx];
          ctx.globalAlpha = w;
          ctx.fillStyle = arc.col;
          ctx.beginPath();
          ctx.arc(bp.sx, bp.sy, (aIdx === 0 ? 3.1 : 2.5) * bp.persp, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      });

      // ---------------------------------------------------------------------
      // 3. PRIMARY TOP-RIGHT HERO: 3D Widescreen TekBeacon Science Video Broadcast Player (Dominant Media Format!)
      // ---------------------------------------------------------------------
      const vmX = vidCenter.x;
      const vmY = vidCenter.y;
      const vmZ = vidCenter.z;
      const vmHW = 0.64;
      const vmHH = 0.34;
      const vmDepth = 0.055;

      const vTL = project(vmX - vmHW, vmY + vmHH, vmZ, yaw, pitch, sc, cx, cy);
      const vTR = project(vmX + vmHW, vmY + vmHH, vmZ, yaw, pitch, sc, cx, cy);
      const vBR = project(vmX + vmHW, vmY - vmHH, vmZ, yaw, pitch, sc, cx, cy);
      const vBL = project(vmX - vmHW, vmY - vmHH, vmZ, yaw, pitch, sc, cx, cy);

      const vbTL = project(vmX - vmHW, vmY + vmHH, vmZ - vmDepth, yaw, pitch, sc, cx, cy);
      const vbBL = project(vmX - vmHW, vmY - vmHH, vmZ - vmDepth, yaw, pitch, sc, cx, cy);
      const vbBR = project(vmX + vmHW, vmY - vmHH, vmZ - vmDepth, yaw, pitch, sc, cx, cy);

      // 3D Extruded Studio Monitor Bevel Sides
      drawQuad(vbTL, vTL, vBL, vbBL, '#261F3B', 'rgba(245, 245, 243, 0.25)', 0.95, w);
      drawQuad(vBL, vBR, vbBR, vbBL, '#1B162B', 'rgba(245, 245, 243, 0.25)', 0.95, w);

      // Primary 16:9 Dark Studio Broadcast Screen
      drawQuad(vTL, vTR, vBR, vBL, '#0C101A', '#D46BFF', 1.45, w);

      // Clip interior science video broadcast cleanly inside the 3D widescreen player!
      ctx.save();
      ctx.globalAlpha = w;
      ctx.beginPath();
      ctx.moveTo(vTL.sx, vTL.sy);
      ctx.lineTo(vTR.sx, vTR.sy);
      ctx.lineTo(vBR.sx, vBR.sy);
      ctx.lineTo(vBL.sx, vBL.sy);
      ctx.closePath();
      ctx.clip();

      // A. Top Broadcast Header Strip inside Video Player (Glowing Red-Violet LIVE VIDEO Indicator + Title Rule)
      const recDot = project(vmX - vmHW + 0.08, vmY + vmHH - 0.06, vmZ + 0.008, yaw, pitch, sc, cx, cy);
      const recPulse = 0.55 + 0.45 * Math.sin(simT * 4.0);
      ctx.fillStyle = `rgba(239, 68, 68, ${recPulse.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(recDot.sx, recDot.sy, 3.3 * recDot.persp, 0, Math.PI * 2);
      ctx.fill();

      const hdrA = project(vmX - vmHW + 0.14, vmY + vmHH - 0.06, vmZ + 0.008, yaw, pitch, sc, cx, cy);
      const hdrB = project(vmX - vmHW + 0.44, vmY + vmHH - 0.06, vmZ + 0.008, yaw, pitch, sc, cx, cy);
      ctx.strokeStyle = 'rgba(248, 250, 252, 0.72)';
      ctx.lineWidth = 2.1 * hdrA.persp;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(hdrA.sx, hdrA.sy);
      ctx.lineTo(hdrB.sx, hdrB.sy);
      ctx.stroke();

      // B. Right Half of Video Screen: Live Animated 3D Science Explainer Visual (Immersion Cooling Schematic in Motion!)
      const tankX = vmX + 0.22;
      const tankY = vmY + 0.03;
      const tankHW = 0.26;
      const tankHH = 0.15;
      const tTL = project(tankX - tankHW, tankY + tankHH, vmZ + 0.01, yaw, pitch, sc, cx, cy);
      const tTR = project(tankX + tankHW, tankY + tankHH, vmZ + 0.01, yaw, pitch, sc, cx, cy);
      const tBR = project(tankX + tankHW, tankY - tankHH, vmZ + 0.01, yaw, pitch, sc, cx, cy);
      const tBL = project(tankX - tankHW, tankY - tankHH, vmZ + 0.01, yaw, pitch, sc, cx, cy);
      drawQuad(tTL, tTR, tBR, tBL, 'rgba(14, 165, 233, 0.16)', 'rgba(56, 189, 248, 0.78)', 1.1, w);

      // 3 Heated Server Blades + Rising Thermal Bubbles Inside the Video Explainer Graphic!
      [-0.14, 0.0, 0.14].forEach((bxOff, bIdx) => {
        const bA = project(tankX + bxOff, tankY - tankHH + 0.03, vmZ + 0.012, yaw, pitch, sc, cx, cy);
        const bB = project(tankX + bxOff, tankY + 0.02, vmZ + 0.012, yaw, pitch, sc, cx, cy);
        ctx.strokeStyle = '#F59E0B';
        ctx.lineWidth = 4.2 * bA.persp;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(bA.sx, bA.sy);
        ctx.lineTo(bB.sx, bB.sy);
        ctx.stroke();

        // Rising cyan cooling convection pulse inside video explainer
        const uBub = (simT * 0.75 + bIdx * 0.33) % 1;
        const bub = project(tankX + bxOff, lerp(tankY + 0.02, tankY + tankHH - 0.02, uBub), vmZ + 0.014, yaw, pitch, sc, cx, cy);
        ctx.fillStyle = uBub < 0.4 ? '#FB923C' : '#38BDF8';
        ctx.beginPath();
        ctx.arc(bub.sx, bub.sy, 2.3 * (1 - uBub * 0.35) * bub.persp, 0, Math.PI * 2);
        ctx.fill();
      });

      // C. Left Half of Video Screen: Iconic 3D Glass Play Button Emblem (▶) + Voiceover Waveform & Lower-Third Caption
      const playC = project(vmX - 0.31, vmY + 0.06, vmZ + 0.016, yaw, pitch, sc, cx, cy);
      const playR = sc * 0.102 * playC.persp;
      const playHalo = 1 + 0.14 * Math.sin(simT * 2.8);

      ctx.strokeStyle = 'rgba(212, 107, 255, 0.42)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.arc(playC.sx, playC.sy, playR * (1.22 * playHalo), 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = 'rgba(147, 51, 234, 0.86)';
      ctx.strokeStyle = '#F3E8FF';
      ctx.lineWidth = 1.35;
      ctx.beginPath();
      ctx.arc(playC.sx, playC.sy, playR, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Pure-white optical Play Triangle (▶) centered inside circular badge
      const triR = playR * 0.46;
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.moveTo(playC.sx - triR * 0.62, playC.sy - triR * 0.86);
      ctx.lineTo(playC.sx + triR * 0.98, playC.sy);
      ctx.lineTo(playC.sx - triR * 0.62, playC.sy + triR * 0.86);
      ctx.closePath();
      ctx.fill();

      // Live voiceover narration equalizer bars below Play Emblem
      for (let eq = 0; eq < 9; eq += 1) {
        const ex = vmX - 0.45 + eq * 0.036;
        const amp = 0.016 + 0.036 * (0.5 + 0.5 * Math.sin(simT * 5.2 - eq * 0.8));
        const eBot = project(ex, vmY - 0.14, vmZ + 0.014, yaw, pitch, sc, cx, cy);
        const eTop = project(ex, vmY - 0.14 + amp, vmZ + 0.014, yaw, pitch, sc, cx, cy);
        ctx.strokeStyle = eq % 2 === 0 ? '#D46BFF' : 'rgba(248, 250, 252, 0.78)';
        ctx.lineWidth = 1.9 * eBot.persp;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(eBot.sx, eBot.sy);
        ctx.lineTo(eTop.sx, eTop.sy);
        ctx.stroke();
      }

      // D. Bottom of Video Screen: Full-Width Video Scrub Timeline Bar, Chapter Ticks & Moving Playhead!
      const scrubY = vmY - vmHH + 0.065;
      const scrubX0 = vmX - vmHW + 0.07;
      const scrubX1 = vmX + vmHW - 0.07;
      const uScrub = 0.24 + ((simT * 0.085) % 0.64);
      const sStart = project(scrubX0, scrubY, vmZ + 0.015, yaw, pitch, sc, cx, cy);
      const sEnd = project(scrubX1, scrubY, vmZ + 0.015, yaw, pitch, sc, cx, cy);
      const sHead = project(lerp(scrubX0, scrubX1, uScrub), scrubY, vmZ + 0.018, yaw, pitch, sc, cx, cy);

      // Unwatched timeline rail
      ctx.strokeStyle = 'rgba(248, 250, 252, 0.22)';
      ctx.lineWidth = 2.8 * sStart.persp;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(sStart.sx, sStart.sy);
      ctx.lineTo(sEnd.sx, sEnd.sy);
      ctx.stroke();

      // Active watched violet timeline progress bar
      ctx.strokeStyle = '#D46BFF';
      ctx.lineWidth = 3.0 * sStart.persp;
      ctx.beginPath();
      ctx.moveTo(sStart.sx, sStart.sy);
      ctx.lineTo(sHead.sx, sHead.sy);
      ctx.stroke();

      // Chapter divider ticks along video timeline
      [0.33, 0.66].forEach((uChap) => {
        const cPt = project(lerp(scrubX0, scrubX1, uChap), scrubY, vmZ + 0.016, yaw, pitch, sc, cx, cy);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
        ctx.beginPath();
        ctx.arc(cPt.sx, cPt.sy, 1.5 * cPt.persp, 0, Math.PI * 2);
        ctx.fill();
      });

      // Glowing video playhead scrubber thumb
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = '#9333EA';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(sHead.sx, sHead.sy, 4.2 * sHead.persp, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.restore(); // End video player viewport clip

      // ---------------------------------------------------------------------
      // 4. SECONDARY BOTTOM-RIGHT COMPANION: 3D Open Two-Page Zero-Paywall Mission Report (TekBeacon.org)
      // ---------------------------------------------------------------------
      const spX = docCenter.x;
      const spY = docCenter.y;
      const spZ = docCenter.z;
      const pgW = 0.46;
      const pgH = 0.22;
      const foldZ = 0.095;

      const deckOff = -0.022;
      const dL0 = project(spX - pgW, spY + pgH + deckOff, spZ + foldZ - 0.02, yaw, pitch, sc, cx, cy);
      const dM0 = project(spX, spY + pgH + deckOff, spZ - 0.02, yaw, pitch, sc, cx, cy);
      const dR0 = project(spX + pgW, spY + pgH + deckOff, spZ + foldZ - 0.02, yaw, pitch, sc, cx, cy);
      const dR1 = project(spX + pgW, spY - pgH + deckOff, spZ + foldZ - 0.02, yaw, pitch, sc, cx, cy);
      const dM1 = project(spX, spY - pgH + deckOff, spZ - 0.02, yaw, pitch, sc, cx, cy);
      const dL1 = project(spX - pgW, spY - pgH + deckOff, spZ + foldZ - 0.02, yaw, pitch, sc, cx, cy);
      drawQuad(dL0, dM0, dM1, dL1, '#111520', 'rgba(245, 245, 243, 0.24)', 0.85, w);
      drawQuad(dM0, dR0, dR1, dM1, '#0E121B', 'rgba(245, 245, 243, 0.24)', 0.85, w);

      const pL_TL = project(spX - pgW, spY + pgH, spZ + foldZ, yaw, pitch, sc, cx, cy);
      const pM_T  = project(spX,       spY + pgH, spZ,         yaw, pitch, sc, cx, cy);
      const pR_TR = project(spX + pgW, spY + pgH, spZ + foldZ, yaw, pitch, sc, cx, cy);
      const pR_BR = project(spX + pgW, spY - pgH, spZ + foldZ, yaw, pitch, sc, cx, cy);
      const pM_B  = project(spX,       spY - pgH, spZ,         yaw, pitch, sc, cx, cy);
      const pL_BL = project(spX - pgW, spY - pgH, spZ + foldZ, yaw, pitch, sc, cx, cy);

      drawQuad(pL_TL, pM_T, pM_B, pL_BL, '#181E2B', 'rgba(245, 245, 243, 0.42)', 1.05, w);
      drawQuad(pM_T, pR_TR, pR_BR, pM_B, '#141925', 'rgba(245, 245, 243, 0.42)', 1.05, w);

      // Violet TekBeacon Masthead Strip + Emerald Open-Access Badge
      const mL_BL = project(spX - pgW + 0.04, spY + pgH - 0.046, spZ + foldZ * 0.92, yaw, pitch, sc, cx, cy);
      const mL_TL = project(spX - pgW + 0.04, spY + pgH - 0.018, spZ + foldZ * 0.92, yaw, pitch, sc, cx, cy);
      const mL_TR = project(spX - 0.04,       spY + pgH - 0.018, spZ + foldZ * 0.10, yaw, pitch, sc, cx, cy);
      const mL_BR = project(spX - 0.04,       spY + pgH - 0.046, spZ + foldZ * 0.10, yaw, pitch, sc, cx, cy);
      drawQuad(mL_TL, mL_TR, mL_BR, mL_BL, '#D46BFF', null, 0, w);

      const badgeTL = project(spX + 0.04, spY + pgH - 0.018, spZ + foldZ * 0.10, yaw, pitch, sc, cx, cy);
      const badgeTR = project(spX + 0.24, spY + pgH - 0.018, spZ + foldZ * 0.50, yaw, pitch, sc, cx, cy);
      const badgeBR = project(spX + 0.24, spY + pgH - 0.046, spZ + foldZ * 0.50, yaw, pitch, sc, cx, cy);
      const badgeBL = project(spX + 0.04, spY + pgH - 0.046, spZ + foldZ * 0.10, yaw, pitch, sc, cx, cy);
      drawQuad(badgeTL, badgeTR, badgeBR, badgeBL, 'rgba(52, 211, 153, 0.22)', '#34D399', 0.85, w);

      ctx.save();
      ctx.globalAlpha = w;
      ctx.lineCap = 'round';
      [
        { y: 0.11, wFrac: 0.76, col: '#F5F5F3', lw: 2.6 },
        { y: 0.06, wFrac: 0.56, col: '#F5F5F3', lw: 2.6 },
        { y: -0.01, wFrac: 0.84, col: 'rgba(245, 245, 243, 0.42)', lw: 1.35 },
        { y: -0.06, wFrac: 0.80, col: 'rgba(245, 245, 243, 0.42)', lw: 1.35 },
        { y: -0.11, wFrac: 0.68, col: 'rgba(245, 245, 243, 0.42)', lw: 1.35 },
      ].forEach((ln) => {
        const uEnd = 0.08 + ln.wFrac * 0.82;
        const pA = project(lerp(spX - pgW, spX, 0.08), spY + ln.y, lerp(spZ + foldZ, spZ, 0.08), yaw, pitch, sc, cx, cy);
        const pB = project(lerp(spX - pgW, spX, uEnd), spY + ln.y, lerp(spZ + foldZ, spZ, uEnd), yaw, pitch, sc, cx, cy);
        ctx.strokeStyle = ln.col;
        ctx.lineWidth = ln.lw * pA.persp;
        ctx.beginPath();
        ctx.moveTo(pA.sx, pA.sy);
        ctx.lineTo(pB.sx, pB.sy);
        ctx.stroke();
      });

      [
        { y: 0.09, fill: 0.92, col: '#D46BFF' },
        { y: 0.01, fill: 0.84, col: '#4FD1FF' },
        { y: -0.07, fill: 0.88, col: '#34D399' },
      ].forEach((bar, bIdx) => {
        const live = bar.fill * (0.94 + 0.06 * Math.sin(simT * 2.2 + bIdx));
        const uEnd = 0.10 + live * 0.80;
        const pA = project(lerp(spX, spX + pgW, 0.10), spY + bar.y, lerp(spZ, spZ + foldZ, 0.10), yaw, pitch, sc, cx, cy);
        const pFull = project(lerp(spX, spX + pgW, 0.90), spY + bar.y, lerp(spZ, spZ + foldZ, 0.90), yaw, pitch, sc, cx, cy);
        const pVal = project(lerp(spX, spX + pgW, uEnd), spY + bar.y, lerp(spZ, spZ + foldZ, uEnd), yaw, pitch, sc, cx, cy);

        ctx.strokeStyle = 'rgba(245, 245, 243, 0.16)';
        ctx.lineWidth = 2.6 * pA.persp;
        ctx.beginPath(); ctx.moveTo(pA.sx, pA.sy); ctx.lineTo(pFull.sx, pFull.sy); ctx.stroke();

        ctx.strokeStyle = bar.col;
        ctx.beginPath(); ctx.moveTo(pA.sx, pA.sy); ctx.lineTo(pVal.sx, pVal.sy); ctx.stroke();
      });
      ctx.restore();

      // 5. Self-Explanatory Architectural 3D HUD Callouts (TekBeacon Video Primary + Open Report Companion!)
      if (w > 0.25) {
        const hudA = smoothstep(0.25, 0.75, w);
        const pSrcTop = project(srcX, srcY + 0.18, srcZ, yaw, pitch, sc, cx, cy);
        drawHudCallout(
          pSrcTop.sx,
          pSrcTop.sy,
          compact ? -8 : -20,
          -28,
          'VERIFIED FINDING',
          '#0D9488',
          hudA
        );
        drawHudCallout(
          vTR.sx,
          vTR.sy,
          compact ? -8 : 14,
          -22,
          compact ? 'VIDEO BROADCAST' : 'TEKBEACON · VIDEO BROADCAST',
          '#9333EA',
          hudA
        );
        drawHudCallout(
          pR_BR.sx,
          pR_BR.sy,
          compact ? -10 : 14,
          18,
          compact ? 'ZERO-PAYWALL REPORT' : 'ZERO-PAYWALL OPEN REPORT',
          '#0D9488',
          hudA
        );
      }
    };
    let smoothL = 0;
    let simT = 0;
    let inView = false;
    let rafId = null;
    let lastNow = performance.now();

    const drawFrame = (dt, immediate = false) => {
      runtimeState.labsFrames += 1;
      smoothL = immediate ? targetL : lerp(smoothL, targetL, Math.min(1, dt * 6.8));
      mouseX = lerp(mouseX, mouseTX, Math.min(1, dt * 5.0));
      mouseY = lerp(mouseY, mouseTY, Math.min(1, dt * 5.0));
      if (!prefersReducedMotion()) simT += dt;

      const t01 = smoothstep(0.0, 1.0, smoothL);
      const t12 = smoothstep(1.0, 2.0, smoothL);
      const w0 = 1 - t01;
      const w1 = t01 * (1 - t12);
      const w2 = t12;

      ctx.clearRect(0, 0, cw, ch);

      const isCompact = cw < 480 || ch < 340;
      const cx = cw * 0.50;
      const cy = ch * (isCompact ? 0.50 : 0.48);
      const scale = isCompact ? Math.min(cw * 0.265, ch * 0.348) : Math.min(cw, ch) * 0.325;
      const yaw = 0.34 + Math.sin(simT * 0.22) * 0.14 + mouseX * 0.22;
      const pitch = 0.32 - mouseY * 0.12;

      // Contained subtle floor reflection halo (strictly inside canvas bounds, zero bottom-edge clip)
      const shY = Math.min(ch - scale * 0.22, cy + scale * 0.96);
      const shGrad = ctx.createRadialGradient(cx, shY, 8, cx, shY, scale * 0.98);
      shGrad.addColorStop(0, 'rgba(245, 245, 243, 0.042)');
      shGrad.addColorStop(0.55, 'rgba(245, 245, 243, 0.012)');
      shGrad.addColorStop(1, 'rgba(245, 245, 243, 0)');
      ctx.fillStyle = shGrad;
      ctx.beginPath();
      ctx.ellipse(cx, shY, scale * 0.98, scale * 0.17, 0, 0, Math.PI * 2);
      ctx.fill();

      if (w0 > 0.015) renderSpatialLab(w0, yaw, pitch, scale, cx, cy);
      if (w1 > 0.015) renderAppliedLab(w1, yaw, pitch, scale, cx, cy);
      if (w2 > 0.015) renderMediaLab(w2, yaw, pitch, scale, cx, cy);

      ctx.globalAlpha = 1;
    };

    const isActVisible = () => (isCinemaMode() ? cinemaState.actVisible[5] : inView);

    const tick = (now) => {
      rafId = null;
      if (!isActVisible() || document.hidden) return;
      const dt = clamp((now - lastNow) / 1000, 0.001, 0.05);
      lastNow = now;
      drawFrame(dt, false);
      if (!prefersReducedMotion()) rafId = requestAnimationFrame(tick);
    };

    const start = () => {
      if (rafId !== null || !isActVisible() || document.hidden) return;
      lastNow = performance.now();
      if (prefersReducedMotion()) drawFrame(0.016, true);
      else rafId = requestAnimationFrame(tick);
    };

    let wasLabsActActive = false;
    cinemaState.listeners.push(() => {
      const nowActive = cinemaState.activeAct === 5;
      if (cinemaState.actVisible[5]) {
        syncSize();
        if (nowActive && !wasLabsActActive) {
          drawFrame(0.016, true);
        }
        start();
      }
      wasLabsActActive = nowActive;
    });

    if ('IntersectionObserver' in window) {
      new IntersectionObserver(
        (entries) => {
          inView = entries[0].isIntersecting;
          if (inView) start();
        },
        { threshold: 0.01 }
      ).observe(act);
    } else {
      inView = true;
      start();
    }
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && isActVisible()) start();
    });
    drawFrame(0.016, true);
  }

  // =========================================================================
  // 6D. Staggered Entrances & Word-by-Word Scroll Illumination on Founder Quote
  // =========================================================================
  function initKineticSections() {
    // 1. Sequential Staggered Entrances
    const groups = Array.from(document.querySelectorAll('[data-stagger-group]'));
    groups.forEach((grp) => {
      Array.from(grp.children).forEach((child, idx) => {
        child.style.setProperty('--stagger-i', String(idx));
      });
    });
    if (!prefersReducedMotion() && 'IntersectionObserver' in window) {
      const sObs = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              entry.target.classList.add('is-stagger-in');
              sObs.unobserve(entry.target);
            }
          });
        },
        { threshold: 0.08, rootMargin: '0px 0px -28px 0px' }
      );
      groups.forEach((g) => sObs.observe(g));
    } else {
      groups.forEach((g) => g.classList.add('is-stagger-in'));
    }

    // 2. Word-by-Word Scroll Illumination on Founder Quote (#founder-quote-text)
    const quoteEl = document.getElementById('founder-quote-text');
    if (quoteEl) {
      const words = quoteEl.textContent.trim().replace(/\s+/g, ' ').split(' ');
      quoteEl.textContent = '';
      const qSpans = words.map((w, idx) => {
        const sp = document.createElement('span');
        sp.className = 'founder-word';
        sp.textContent = w;
        quoteEl.appendChild(sp);
        if (idx < words.length - 1) quoteEl.appendChild(document.createTextNode(' '));
        return sp;
      });
      let quoteAnimRaf = null;
      const crewActEl = document.getElementById('crew');
      const syncQuote = () => {
        if (prefersReducedMotion()) {
          qSpans.forEach((s) => s.classList.add('is-lit'));
          return;
        }
        if (isCinemaMode()) {
          if (cinemaState.activeAct === 6 && runtimeState.crewIdx === 0) {
            if (quoteAnimRaf) cancelAnimationFrame(quoteAnimRaf);
            const t0 = cinemaState.actEnteredAt[6] || performance.now();
            const animQ = (now) => {
              quoteAnimRaf = null;
              if (!isCinemaMode() || cinemaState.activeAct !== 6) return;
              const p = clamp((now - t0) / 680, 0, 1);
              const lit = Math.round(p * qSpans.length);
              for (let i = 0; i < qSpans.length; i += 1) {
                qSpans[i].classList.toggle('is-lit', i < lit);
              }
              if (p < 1) quoteAnimRaf = requestAnimationFrame(animQ);
            };
            quoteAnimRaf = requestAnimationFrame(animQ);
          } else if (cinemaState.activeAct === 6) {
            qSpans.forEach((s) => s.classList.add('is-lit'));
          } else {
            qSpans.forEach((s) => s.classList.remove('is-lit'));
          }
          return;
        }
        const refRect = (crewActEl || quoteEl).getBoundingClientRect();
        const vh = window.innerHeight || 900;
        const prog = clamp((vh * 0.86 - refRect.top) / Math.max(1, vh * 0.44), 0, 1);
        const lit = Math.round(prog * qSpans.length);
        for (let i = 0; i < qSpans.length; i += 1) {
          qSpans[i].classList.toggle('is-lit', i < lit);
        }
      };
      syncQuote();
      cinemaState.listeners.push(syncQuote);
      window.addEventListener('scroll', syncQuote, { passive: true });
    }
  }

  // =========================================================================
  // 6E. ACT 06 — Jumpable 3-Step Crew & Contact Spotlight Stage (#crew)
  //     01 Founder · 02 Specialist Vetting · 03 Direct Inquiry
  // =========================================================================
  function initCrewShowcase() {
    const act = document.getElementById('crew');
    const track = document.getElementById('crew-sticky-track') || act;
    const railBtns = Array.from(document.querySelectorAll('.crew-rail-btn[data-crew-btn]'));
    const cards = Array.from(document.querySelectorAll('.crew-spotlight-card[data-crew-panel]'));
    const jumpBtns = Array.from(document.querySelectorAll('[data-crew-jump]'));
    const telemetryEl = document.getElementById('crew-telemetry-text');
    const progFill = document.getElementById('crew-progress-fill');
    if (!act || !railBtns.length || !cards.length) return;

    const TELEMETRY = [
      '01 / 03 \u00B7 FOUNDER \u00B7 ACTIVE SINCE 2019',
      '02 / 03 \u00B7 VETTING \u00B7 3 BLINDED SPECIALIST GATES',
      '03 / 03 \u00B7 DIRECT INQUIRY \u00B7 MISSION CONTROL CHANNEL',
    ];

    let activeIdx = -1;
    let mobileIdx = 0;

    const setActive = (idx) => {
      const clamped = clamp(idx, 0, 2);
      if (clamped === activeIdx) return;
      activeIdx = clamped;
      runtimeState.crewIdx = clamped;
      act.setAttribute('data-crew-step', String(clamped));

      railBtns.forEach((tb) => {
        const on = Number(tb.getAttribute('data-crew-btn')) === clamped;
        tb.classList.toggle('is-active', on);
        tb.setAttribute('aria-selected', on ? 'true' : 'false');
        tb.tabIndex = on ? 0 : -1;
      });

      cards.forEach((card) => {
        const on = Number(card.getAttribute('data-crew-panel')) === clamped;
        card.classList.toggle('is-active', on);
        card.inert = !on;
        if (on) kineticApi.triggerScope(card);
      });

      if (telemetryEl) kineticApi.rollText(telemetryEl, TELEMETRY[clamped]);
    };

    cinemaState.setMobileCrewIdx = (idx) => {
      mobileIdx = clamp(idx, 0, 2);
      setActive(mobileIdx);
    };

    const syncScroll = () => {
      if (isCinemaMode()) {
        const idx = clamp(cinemaState.crewTarget, 0, 2);
        if (progFill) progFill.style.transform = `scaleX(${((idx + 1) / 3).toFixed(4)})`;
        setActive(idx);
        return;
      }
      if (window.innerWidth <= 960 && !isMobileSticky()) {
        setActive(mobileIdx);
        return;
      }
      const tr = track.getBoundingClientRect();
      const p = clamp(-tr.top / Math.max(1, tr.height - window.innerHeight), 0, 1);
      if (progFill) progFill.style.transform = `scaleX(${(0.06 + p * 0.94).toFixed(4)})`;

      let idx = 0;
      if (p >= 0.67) idx = 2;
      else if (p >= 0.33) idx = 1;
      mobileIdx = idx;
      setActive(idx);
    };

    const selectStep = (idx) => {
      const target = clamp(idx, 0, 2);
      if (!isCinemaMode() && window.innerWidth <= 960) {
        mobileIdx = target;
        if (isMobileSticky()) {
          const plateaus = [0.05, 0.50, 0.92];
          scrollToSectionProgress(track, plateaus[target], false);
        } else {
          setActive(target);
        }
      } else {
        cinemaState.goToBeat(16 + target);
      }
    };

    railBtns.forEach((btn) => {
      const idx = Number(btn.getAttribute('data-crew-btn'));
      btn.addEventListener('click', () => selectStep(idx));
      btn.addEventListener('keydown', (e) => {
        let next = null;
        if (e.key === 'ArrowRight') next = (idx + 1) % railBtns.length;
        else if (e.key === 'ArrowLeft') next = (idx - 1 + railBtns.length) % railBtns.length;
        else if (e.key === 'Home') next = 0;
        else if (e.key === 'End') next = railBtns.length - 1;
        if (next !== null) {
          e.preventDefault();
          railBtns[next].click();
          railBtns[next].focus({ preventScroll: true });
        }
      });
    });

    jumpBtns.forEach((btn) => {
      const idx = Number(btn.getAttribute('data-crew-jump'));
      btn.addEventListener('click', () => selectStep(idx));
    });

    cinemaState.listeners.push(syncScroll);
    window.addEventListener('scroll', syncScroll, { passive: true });
    window.addEventListener('resize', syncScroll, { passive: true });
    syncScroll();
  }

  // =========================================================================
  // 7. ACT 06 — Luminous Centered Obsidian Singularity Crest (#finale-ring-canvas)
  // =========================================================================
  function initFinaleRing() {
    const canvas = document.getElementById('finale-ring-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let cw = 156;
    let ch = 156;
    const syncSize = () => {
      const r = canvas.getBoundingClientRect();
      cw = Math.round(r.width) > 16 ? Math.round(r.width) : 88;
      ch = Math.round(r.height) > 16 ? Math.round(r.height) : 88;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(cw * dpr);
      canvas.height = Math.round(ch * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    syncSize();
    if ('ResizeObserver' in window) {
      new ResizeObserver(syncSize).observe(canvas);
    }

    let seed = 55103;
    const rnd = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    const dashes = [];
    for (let i = 0; i < 520; i += 1) {
      dashes.push({
        r: 1.06 + Math.pow(rnd(), 1.55) * 1.48,
        a: rnd() * Math.PI * 2,
        w: 0.34 + rnd() * 0.92,
        len: 0.05 + rnd() * 0.11,
        alpha: 0.24 + rnd() * 0.64,
        cyan: i % 19 === 0,
      });
    }

    let simT = 0;
    let smoothCrewS = 0;
    let inView = false;
    let rafId = null;
    let lastNow = performance.now();

    const draw = (dt) => {
      runtimeState.finaleFrames += 1;
      if (!prefersReducedMotion()) simT += dt;
      const targetS = clamp(runtimeState.crewIdx || 0, 0, 2);
      smoothCrewS = lerp(smoothCrewS, targetS, Math.min(1, dt * 6.5));
      const wVetting = smoothstep(0.0, 1.0, smoothCrewS) * (1 - smoothstep(1.0, 2.0, smoothCrewS));
      const wDispatch = smoothstep(1.0, 2.0, smoothCrewS);

      ctx.clearRect(0, 0, cw, ch);
      const cx = cw * 0.5;
      const cy = ch * 0.5;
      const baseR = Math.min(cw, ch) * 0.21;

      // Soft luminous outer atmospheric halo (pure monochrome)
      const halo = ctx.createRadialGradient(cx, cy, baseR * 0.85, cx, cy, baseR * 2.45);
      halo.addColorStop(0, 'rgba(245, 245, 243, 0.24)');
      halo.addColorStop(0.34, 'rgba(245, 245, 243, 0.085)');
      halo.addColorStop(1, 'rgba(5, 6, 8, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(cx, cy, baseR * 2.45, 0, Math.PI * 2);
      ctx.fill();

      // Step 02 (Vetting): 3 Rotating Orthogonal Blinded-Gate Caliper Rings + Tick Marks
      if (wVetting > 0.015) {
        [
          { r: 1.52, tilt: 0.42, rot: 0.28, speed: 0.34, alpha: 0.72 },
          { r: 1.76, tilt: 0.68, rot: -0.74, speed: -0.24, alpha: 0.52 },
          { r: 1.98, tilt: 0.34, rot: 1.12, speed: 0.19, alpha: 0.38 },
        ].forEach((rg) => {
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(rg.rot + simT * rg.speed * 0.25);
          ctx.strokeStyle = `rgba(245, 245, 243, ${(rg.alpha * wVetting).toFixed(3)})`;
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.ellipse(0, 0, baseR * rg.r, baseR * rg.r * rg.tilt, 0, 0, Math.PI * 2);
          ctx.stroke();

          for (let tk = 0; tk < 12; tk += 1) {
            const ang = (tk / 12) * Math.PI * 2 + simT * rg.speed;
            const xIn = Math.cos(ang) * baseR * rg.r * 0.95;
            const yIn = Math.sin(ang) * baseR * rg.r * rg.tilt * 0.95;
            const xOut = Math.cos(ang) * baseR * rg.r * 1.05;
            const yOut = Math.sin(ang) * baseR * rg.r * rg.tilt * 1.05;
            ctx.beginPath();
            ctx.moveTo(xIn, yIn);
            ctx.lineTo(xOut, yOut);
            ctx.stroke();
          }
          ctx.restore();
        });
      }

      // Step 03 (Direct Inquiry): Concentric Outward Transmission Signal Waves + Precision Crosshairs
      if (wDispatch > 0.015) {
        ctx.save();
        for (let wIdx = 0; wIdx < 3; wIdx += 1) {
          const u = ((simT * 0.42 + wIdx / 3) % 1);
          const rad = baseR * lerp(1.06, 2.25, u);
          const a = (1 - u) * 0.56 * wDispatch;
          ctx.strokeStyle = `rgba(245, 245, 243, ${a.toFixed(3)})`;
          ctx.lineWidth = 1.15;
          ctx.beginPath();
          ctx.arc(cx, cy, rad, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.strokeStyle = `rgba(245, 245, 243, ${(0.28 * wDispatch).toFixed(3)})`;
        ctx.lineWidth = 1;
        [0, Math.PI * 0.5, Math.PI, Math.PI * 1.5].forEach((ang) => {
          ctx.beginPath();
          ctx.moveTo(cx + Math.cos(ang) * baseR * 1.16, cy + Math.sin(ang) * baseR * 1.16);
          ctx.lineTo(cx + Math.cos(ang) * baseR * 2.15, cy + Math.sin(ang) * baseR * 2.15);
          ctx.stroke();
        });
        ctx.restore();
      }

      // High-contrast orbiting silver-white dash field (tilted perspective ellipse)
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(-0.18 + Math.sin(simT * 0.22) * 0.04 + smoothCrewS * 0.14);
      const tiltRatio = lerp(0.38, 0.54, wDispatch);
      for (let i = 0; i < dashes.length; i += 1) {
        const d = dashes[i];
        const a0 = d.a + simT * d.w * 0.34;
        const a1 = a0 + d.len;
        const rx = baseR * d.r;
        const ry = rx * tiltRatio;
        ctx.strokeStyle = d.cyan
          ? `rgba(255,255,255,${clamp(d.alpha * 1.15, 0.32, 0.96).toFixed(3)})`
          : `rgba(245,245,243,${d.alpha.toFixed(3)})`;
        ctx.lineWidth = d.cyan ? 1.35 : 1.05;
        ctx.beginPath();
        ctx.ellipse(0, 0, rx, ry, 0, a0, a1);
        ctx.stroke();
      }
      ctx.restore();

      // Razor-crisp obsidian center aperture + luminous photon horizon rim
      ctx.fillStyle = '#050608';
      ctx.beginPath();
      ctx.arc(cx, cy, baseR * 0.96, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(245, 245, 243, 0.94)';
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.arc(cx, cy, baseR, 0, Math.PI * 2);
      ctx.stroke();

      // Subtle outer precision ring
      ctx.strokeStyle = 'rgba(245, 245, 243, 0.26)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(cx, cy, baseR * 1.38, 0, Math.PI * 2);
      ctx.stroke();

      // Orbiting monochrome telemetry beacons
      const dotA = simT * 0.58 + smoothCrewS * 0.8;
      const dx = cx + Math.cos(dotA) * baseR * 1.38;
      const dy = cy + Math.sin(dotA) * baseR * 1.38;
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(dx, dy, 2.9, 0, Math.PI * 2);
      ctx.fill();

      const dotB = -simT * 0.42 + 2.1 - smoothCrewS * 0.6;
      ctx.fillStyle = '#F5F5F3';
      ctx.beginPath();
      ctx.arc(cx + Math.cos(dotB) * baseR, cy + Math.sin(dotB) * baseR, 2.2, 0, Math.PI * 2);
      ctx.fill();
    };

    const isActVisible = () => (isCinemaMode() ? cinemaState.actVisible[6] : inView);

    const tick = (now) => {
      rafId = null;
      if (!isActVisible() || document.hidden) return;
      const dt = clamp((now - lastNow) / 1000, 0.001, 0.05);
      lastNow = now;
      draw(dt);
      if (!prefersReducedMotion()) rafId = requestAnimationFrame(tick);
    };

    const start = () => {
      if (rafId !== null || !isActVisible() || document.hidden) return;
      lastNow = performance.now();
      if (prefersReducedMotion()) draw(0.016);
      else rafId = requestAnimationFrame(tick);
    };

    cinemaState.listeners.push(() => {
      if (cinemaState.actVisible[6]) {
        syncSize();
        start();
      }
    });

    if ('IntersectionObserver' in window) {
      new IntersectionObserver(
        (entries) => {
          inView = entries[0].isIntersecting;
          if (inView) start();
        },
        { threshold: 0.01 }
      ).observe(canvas);
    } else {
      inView = true;
      start();
    }
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && inView) start();
    });
    draw(0.016);
  }

  // =========================================================================
  // 8. OPTION 1 — Shared Full-Bleed Living 3D Daylight / Obsidian Spatial Field
  // =========================================================================
  function initAmbientSpatialFields() {
    const canvases = Array.from(document.querySelectorAll('canvas.act-ambient-canvas'));
    if (!canvases.length) return;

    let seed = 73109;
    const rnd = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    const particles = [];
    const dayAccents = ['2, 132, 199', '217, 119, 6', '13, 148, 136', '147, 51, 234'];
    for (let i = 0; i < 110; i += 1) {
      particles.push({
        x: rnd(),
        y: rnd(),
        vx: (rnd() - 0.5) * 0.011,
        vy: -0.006 - rnd() * 0.014,
        sz: 1.0 + rnd() * 1.65,
        alpha: 0.15 + rnd() * 0.34,
        accentIdx: i % 4,
        accented: i % 5 === 0,
      });
    }

    let ptrTX = 0;
    let ptrTY = 0;
    let ptrX = 0;
    let ptrY = 0;
    if (finePointer() && !prefersReducedMotion()) {
      window.addEventListener('pointermove', (e) => {
        ptrTX = clamp((e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2, -1, 1);
        ptrTY = clamp((e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2, -1, 1);
      }, { passive: true });
    }

    const entries = canvases.map((cv) => {
      const actEl = cv.closest('.cinema-act') || cv.parentElement;
      const actIdx = Number(cv.getAttribute('data-ambient-act') || (actEl ? actEl.getAttribute('data-act') : 2));
      const mode = cv.getAttribute('data-ambient-mode') || 'daylight';
      const ctx = cv.getContext('2d');
      const item = { cv, ctx, actEl, actIdx, mode, cw: 1440, ch: 900, mobileInView: false };

      item.syncSize = () => {
        if (!ctx) return;
        const r = (cv.parentElement || cv).getBoundingClientRect();
        item.cw = Math.max(300, Math.round(r.width || window.innerWidth || 1440));
        item.ch = Math.max(360, Math.round(r.height || window.innerHeight || 900));
        // 1x CSS pixel buffer cuts full-bleed background fill bandwidth by 4x on Retina displays for locked 60fps
        cv.width = item.cw;
        cv.height = item.ch;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
      };
      item.syncSize();
      if ('ResizeObserver' in window && cv.parentElement) {
        new ResizeObserver(() => item.syncSize()).observe(cv.parentElement);
      }
      return item;
    });

    window.addEventListener('resize', () => entries.forEach((it) => it.syncSize()), { passive: true });

    let simT = 0;
    let smoothVpShift = 0;
    let rafId = null;
    let lastNow = performance.now();

    const isEntryVisible = (it) => (isCinemaMode() ? Boolean(cinemaState.actVisible[it.actIdx]) : it.mobileInView);
    const anyVisible = () => entries.some(isEntryVisible);

    const drawEntry = (it) => {
      const { ctx, cw, ch, mode, actIdx } = it;
      if (!ctx) return;
      ctx.clearRect(0, 0, cw, ch);

      const vpX = cw * (0.50 + smoothVpShift * 0.055 + ptrX * 0.035) + Math.sin(simT * 0.16) * (cw * 0.025);
      const scrollZ = (simT * 0.28) % 1;

      if (mode === 'obsidian') {
        // Unified All-Obsidian 3D Perspective Horizon Field + Starry Depth Field (matches Act 01 The Blind Spot)
        const isNarrowObs = cw <= 960;
        const horizonY = isNarrowObs ? Math.min(ch * 0.44, 390) : ch * (0.46 + ptrY * 0.015);
        const rows = 13;
        for (let i = 0; i < rows; i += 1) {
          const depth = Math.pow((i + scrollZ) / rows, 2.15);
          const y = horizonY + depth * (ch - horizonY);
          ctx.strokeStyle = `rgba(245, 245, 243, ${clamp(depth * 0.20, 0.015, 0.18).toFixed(3)})`;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(cw, y);
          ctx.stroke();
        }
        const cols = isNarrowObs ? 12 : 16;
        for (let c = -cols; c <= cols; c += 1) {
          const xBot = vpX + c * (cw * (isNarrowObs ? 0.15 : 0.125));
          const a = (1 - (Math.abs(c) / cols) * 0.70) * 0.13;
          ctx.strokeStyle = `rgba(245, 245, 243, ${a.toFixed(3)})`;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(vpX, horizonY);
          ctx.lineTo(xBot, ch + 30);
          ctx.stroke();
        }

        const scanX = ((simT * 0.11 + actIdx * 0.19) % 1.32 - 0.16) * cw;
        const bGrad = ctx.createLinearGradient(scanX - 160, 0, scanX + 160, 0);
        bGrad.addColorStop(0, 'rgba(245, 245, 243, 0)');
        bGrad.addColorStop(0.5, 'rgba(255, 255, 255, 0.065)');
        bGrad.addColorStop(1, 'rgba(245, 245, 243, 0)');
        ctx.fillStyle = bGrad;
        ctx.fillRect(scanX - 160, 0, 320, ch);

        const clearTopObs = isNarrowObs ? 148 : 118;
        const pTotal = isNarrowObs ? 62 : 88;
        for (let i = 0; i < pTotal; i += 1) {
          const p = particles[i];
          const px = (((p.x + simT * p.vx) % 1) + 1) % 1;
          const py = (((p.y + simT * p.vy) % 1) + 1) % 1;
          const sx = px * cw;
          const sy = py * ch;
          if (actIdx >= 2 && actIdx <= 6 && sy < clearTopObs) continue;
          const near = Math.exp(-Math.pow((sx - scanX) / 140, 2));
          ctx.fillStyle = `rgba(245, 245, 243, ${clamp(p.alpha * 0.72 + near * 0.30, 0.04, 0.68).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(sx, sy, p.sz * 0.85, 0, Math.PI * 2);
          ctx.fill();
        }

        // Protective obsidian top cushion so unframed serif titles sit on pure crisp dark space
        if (actIdx >= 2 && actIdx <= 6) {
          const topH = isNarrowObs ? Math.min(ch * 0.22, 170) : Math.min(ch * 0.26, 220);
          const topCush = ctx.createLinearGradient(0, 0, 0, topH);
          topCush.addColorStop(0, 'rgba(5, 6, 8, 0.88)');
          topCush.addColorStop(0.65, 'rgba(5, 6, 8, 0.48)');
          topCush.addColorStop(1, 'rgba(5, 6, 8, 0)');
          ctx.fillStyle = topCush;
          ctx.fillRect(0, 0, cw, topH);
        }
        return;
      }

      // Daylight Core Acts 02–05 — Sunlit Architectural 3D Perspective Drafting Hangar
      const isNarrow = cw <= 960;
      const floorH = isNarrow ? ch * 0.54 : ch * (0.56 + ptrY * 0.015);
      const ceilH = isNarrow ? ch * 0.22 : ch * (0.24 + ptrY * 0.010);

      // 1. Continuous 3D Perspective Floor Plane (drifting forward) & Upper Ceiling Plane
      const fRows = 12;
      const floorMaxA = isNarrow ? 0.125 : 0.098;
      const ceilMaxA = isNarrow ? 0.082 : 0.064;
      for (let i = 0; i < fRows; i += 1) {
        const depth = Math.pow((i + scrollZ) / fRows, 2.05);
        const yf = floorH + depth * (ch - floorH);
        ctx.strokeStyle = `rgba(17, 19, 24, ${clamp(depth * (floorMaxA * 1.08), 0.018, floorMaxA).toFixed(3)})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, yf);
        ctx.lineTo(cw, yf);
        ctx.stroke();

        if (i % 2 === 0) {
          const yc = ceilH - depth * ceilH;
          ctx.strokeStyle = `rgba(17, 19, 24, ${clamp(depth * (ceilMaxA * 1.06), 0.014, ceilMaxA).toFixed(3)})`;
          ctx.beginPath();
          ctx.moveTo(0, yc);
          ctx.lineTo(cw, yc);
          ctx.stroke();
        }
      }

      const cols = isNarrow ? 11 : 15;
      for (let c = -cols; c <= cols; c += 1) {
        const xEdge = vpX + c * (cw * (isNarrow ? 0.16 : 0.125));
        const falloff = 1 - (Math.abs(c) / cols) * 0.66;
        ctx.strokeStyle = `rgba(17, 19, 24, ${(falloff * (isNarrow ? 0.105 : 0.082)).toFixed(3)})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(vpX, floorH);
        ctx.lineTo(xEdge, ch + 30);
        ctx.stroke();

        if (c % 2 === 0) {
          ctx.strokeStyle = `rgba(17, 19, 24, ${(falloff * (isNarrow ? 0.065 : 0.048)).toFixed(3)})`;
          ctx.beginPath();
          ctx.moveTo(vpX, ceilH);
          ctx.lineTo(xEdge, -20);
          ctx.stroke();
        }
      }

      // Subtle architectural horizon datum rule + precision '+' registration crosshairs
      const hRule = ctx.createLinearGradient(0, floorH, cw, floorH);
      hRule.addColorStop(0, 'rgba(17, 19, 24, 0)');
      hRule.addColorStop(0.25, 'rgba(17, 19, 24, 0.08)');
      hRule.addColorStop(0.52, 'rgba(17, 19, 24, 0.15)');
      hRule.addColorStop(0.78, 'rgba(17, 19, 24, 0.08)');
      hRule.addColorStop(1, 'rgba(17, 19, 24, 0)');
      ctx.strokeStyle = hRule;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, floorH);
      ctx.lineTo(cw, floorH);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(17, 19, 24, 0.16)';
      ctx.lineWidth = 1;
      [0.14, 0.38, 0.62, 0.86].forEach((ux, idx) => {
        const tx = cw * ux + ptrX * 10;
        const ty = idx % 2 === 0 ? ceilH : floorH;
        ctx.beginPath();
        ctx.moveTo(tx - 4, ty);
        ctx.lineTo(tx + 4, ty);
        ctx.moveTo(tx, ty - 4);
        ctx.lineTo(tx, ty + 4);
        ctx.stroke();
      });

      // 2. Sweeping Sunlit Optical Scan Band & Crisp Calibration Hairline
      const scanX = ((simT * 0.125) % 1.34 - 0.17) * cw;
      const sunGrad = ctx.createLinearGradient(scanX - 210, 0, scanX + 210, 0);
      sunGrad.addColorStop(0, 'rgba(255, 255, 255, 0)');
      sunGrad.addColorStop(0.45, 'rgba(255, 255, 255, 0.36)');
      sunGrad.addColorStop(0.50, 'rgba(255, 255, 255, 0.78)');
      sunGrad.addColorStop(0.55, 'rgba(255, 255, 255, 0.36)');
      sunGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = sunGrad;
      ctx.fillRect(scanX - 210, 0, 420, ch);

      const actRgb = actIdx === 3 ? '2, 132, 199' : actIdx === 5 ? '147, 51, 234' : '17, 19, 24';
      ctx.strokeStyle = `rgba(${actRgb}, 0.14)`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(scanX, 0);
      ctx.lineTo(scanX, ch);
      ctx.stroke();

      // 3. Subtle Drifting Daylight Depth Particles (kept clear of top unframed headline zones)
      const pCount = isNarrow ? 55 : particles.length;
      const clearTopY = isNarrow ? 155 : 115;
      for (let i = 0; i < pCount; i += 1) {
        const p = particles[i];
        const px = (((p.x + simT * p.vx) % 1) + 1) % 1;
        const py = (((p.y + simT * p.vy) % 1) + 1) % 1;
        const sx = px * cw;
        const sy = py * ch;
        if (sy < clearTopY) continue;
        const near = Math.exp(-Math.pow((sx - scanX) / 150, 2));
        const maxA = isNarrow ? 0.18 : 0.22;
        const a = clamp(p.alpha * (isNarrow ? 0.26 : 0.32) + near * (isNarrow ? 0.10 : 0.12), 0.02, maxA);
        const rgb = p.accented ? dayAccents[p.accentIdx] : '51, 65, 85';
        ctx.fillStyle = `rgba(${rgb}, ${a.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(sx, sy, Math.min(isNarrow ? 1.35 : 1.7, p.sz * 0.78 * (1 + near * 0.25)), 0, Math.PI * 2);
        ctx.fill();
      }

      // 4. Soft Alabaster Copy Cushions Protecting Top Headers & Editorial Columns (AAA Contrast)
      const topBandH = isNarrow ? Math.min(ch * 0.22, 175) : Math.min(ch * 0.30, 260);
      const topCush = ctx.createLinearGradient(0, 0, 0, topBandH);
      topCush.addColorStop(0, isNarrow ? 'rgba(244, 242, 236, 0.78)' : 'rgba(244, 242, 236, 0.95)');
      topCush.addColorStop(0.65, isNarrow ? 'rgba(244, 242, 236, 0.42)' : 'rgba(244, 242, 236, 0.84)');
      topCush.addColorStop(1, 'rgba(244, 242, 236, 0)');
      ctx.fillStyle = topCush;
      ctx.fillRect(0, 0, cw, topBandH);

      if (!isNarrow) {
        const copyX = actIdx === 3 ? cw * 0.74 : cw * 0.28;
        const cush = ctx.createRadialGradient(copyX, ch * 0.48, cw * 0.04, copyX, ch * 0.48, cw * 0.38);
        cush.addColorStop(0, 'rgba(244, 242, 236, 0.78)');
        cush.addColorStop(0.65, 'rgba(244, 242, 236, 0.34)');
        cush.addColorStop(1, 'rgba(244, 242, 236, 0)');
        ctx.fillStyle = cush;
        ctx.fillRect(0, 0, cw, ch);
      }
    };

    const step = (now) => {
      rafId = null;
      if (!anyVisible() || document.hidden) return;
      const dt = clamp((now - lastNow) / 1000, 0.001, 0.05);
      lastNow = now;
      if (!prefersReducedMotion()) simT += dt;
      ptrX = lerp(ptrX, ptrTX, Math.min(1, dt * 4.5));
      ptrY = lerp(ptrY, ptrTY, Math.min(1, dt * 4.5));
      const targetVpShift = clamp(cinemaState.activeAct - 3.5, -1.5, 2.0);
      smoothVpShift = lerp(smoothVpShift, targetVpShift, Math.min(1, dt * 3.8));

      entries.forEach((it) => {
        if (isEntryVisible(it)) {
          runtimeState.ambientFrames += 1;
          drawEntry(it);
        }
      });

      if (!prefersReducedMotion()) rafId = requestAnimationFrame(step);
    };

    const start = () => {
      if (document.hidden || !anyVisible()) return;
      if (prefersReducedMotion()) {
        entries.forEach((it) => {
          if (isEntryVisible(it)) {
            runtimeState.ambientFrames += 1;
            drawEntry(it);
          }
        });
        return;
      }
      if (rafId === null) {
        lastNow = performance.now();
        rafId = requestAnimationFrame(step);
      }
    };

    cinemaState.listeners.push(() => {
      entries.forEach((it) => {
        if (isEntryVisible(it)) it.syncSize();
      });
      start();
    });

    if ('IntersectionObserver' in window) {
      const obs = new IntersectionObserver(
        (ioEntries) => {
          ioEntries.forEach((en) => {
            const match = entries.find((it) => it.actEl === en.target || it.cv === en.target);
            if (match) match.mobileInView = en.isIntersecting;
          });
          if (anyVisible()) start();
        },
        { threshold: 0.01 }
      );
      entries.forEach((it) => obs.observe(it.actEl || it.cv));
    } else {
      entries.forEach((it) => { it.mobileInView = true; });
    }

    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && anyVisible()) start();
    });

    // Pre-paint static frame 0 so curtain wipes never reveal an empty canvas on frame 0
    entries.forEach((it) => drawEntry(it));
    start();
  }

  // =========================================================================
  // 9. OPTION 1 — Kinetic Typography & Telemetry Scramble/Counter Engine
  // =========================================================================
  function initKineticTypography() {
    const rollTimers = new WeakMap();
    const GLYPHS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';

    // 1. Prepare [data-kinetic-head] masked word-cluster spans
    const heads = Array.from(document.querySelectorAll('[data-kinetic-head]'));
    heads.forEach((h) => {
      if (h.dataset.kineticReady === '1') return;
      h.dataset.kineticReady = '1';
      const raw = h.textContent.trim().replace(/\s+/g, ' ');
      if (!raw) return;
      const words = raw.split(' ');
      h.textContent = '';
      words.forEach((word, idx) => {
        const mask = document.createElement('span');
        mask.className = 'kinetic-line-mask';
        const inner = document.createElement('span');
        inner.className = 'kinetic-line-inner';
        inner.style.setProperty('--k-idx', String(idx));
        inner.textContent = word;
        mask.appendChild(inner);
        h.appendChild(mask);
        if (idx < words.length - 1) h.appendChild(document.createTextNode(' '));
      });
      if (prefersReducedMotion()) h.classList.add('is-kinetic-in');
    });

    // 2. Prepare [data-kinetic-lead] dynamic word-wave spans
    const leads = Array.from(document.querySelectorAll('[data-kinetic-lead]'));
    leads.forEach((p) => {
      if (p.dataset.kineticReady === '1') return;
      p.dataset.kineticReady = '1';
      const raw = p.textContent.trim().replace(/\s+/g, ' ');
      if (!raw) return;
      const words = raw.split(' ');
      p.textContent = '';
      words.forEach((word, idx) => {
        const sp = document.createElement('span');
        sp.className = 'kinetic-word';
        sp.style.setProperty('--kw-idx', String(idx));
        sp.textContent = word;
        p.appendChild(sp);
        if (idx < words.length - 1) p.appendChild(document.createTextNode(' '));
      });
      if (prefersReducedMotion()) p.classList.add('is-kinetic-in');
    });

    const triggerScope = (rootEl) => {
      if (!rootEl) return;
      const targets = [];
      if (rootEl.matches && (rootEl.matches('[data-kinetic-head]') || rootEl.matches('[data-kinetic-lead]'))) {
        targets.push(rootEl);
      }
      rootEl.querySelectorAll('[data-kinetic-head], [data-kinetic-lead]').forEach((el) => targets.push(el));

      if (prefersReducedMotion()) {
        targets.forEach((el) => el.classList.add('is-kinetic-in'));
        return;
      }

      targets.forEach((el) => {
        el.classList.remove('is-kinetic-in');
        void el.offsetWidth;
        el.classList.add('is-kinetic-in');
      });
    };

    const rollText = (el, nextText) => {
      if (!el) return;
      const finalStr = String(nextText);
      const prevRaf = rollTimers.get(el);
      if (prevRaf) {
        cancelAnimationFrame(prevRaf);
        rollTimers.delete(el);
      }
      if (prefersReducedMotion()) {
        el.textContent = finalStr;
        return;
      }

      const t0 = performance.now();
      const dur = 320;
      const len = finalStr.length;

      const tick = (now) => {
        const p = clamp((now - t0) / dur, 0, 1);
        if (p >= 1) {
          el.textContent = finalStr;
          rollTimers.delete(el);
          return;
        }
        const lockCount = Math.floor(p * len);
        let out = '';
        for (let i = 0; i < len; i += 1) {
          const ch = finalStr[i];
          if (i < lockCount || ch === ' ' || ch === '\u00B7' || ch === '/' || ch === '\u2014' || ch === '\u2013') {
            out += ch;
          } else if (/[0-9]/.test(ch)) {
            out += String((i * 7 + Math.floor(now / 32)) % 10);
          } else if (/[A-Za-z]/.test(ch)) {
            out += GLYPHS[(i * 11 + Math.floor(now / 36)) % 36];
          } else {
            out += ch;
          }
        }
        el.textContent = out;
        rollTimers.set(el, requestAnimationFrame(tick));
      };
      rollTimers.set(el, requestAnimationFrame(tick));
    };

    // Trigger kinetic entrance whenever an Act becomes active in CinemaDirector or scrolls into view on mobile
    let lastKineticAct = -1;
    cinemaState.listeners.push(() => {
      if (!isCinemaMode()) return;
      if (cinemaState.activeAct !== lastKineticAct) {
        lastKineticAct = cinemaState.activeAct;
        const cfg = CINEMA_ACTS[lastKineticAct];
        const actEl = cfg ? document.getElementById(cfg.id) : null;
        if (actEl) triggerScope(actEl);
      }
    });

    if ('IntersectionObserver' in window) {
      const mObs = new IntersectionObserver(
        (ioEntries) => {
          if (isCinemaMode()) return;
          ioEntries.forEach((en) => {
            if (en.isIntersecting) {
              triggerScope(en.target);
              mObs.unobserve(en.target);
            }
          });
        },
        { threshold: 0.05 }
      );
      [...heads, ...leads].forEach((el) => mObs.observe(el));
    } else {
      heads.forEach((h) => h.classList.add('is-kinetic-in'));
      leads.forEach((p) => p.classList.add('is-kinetic-in'));
    }

    return { triggerScope, rollText };
  }

  // =========================================================================
  // 10. Mobile Sticky Section-to-Section Handoff Dissolve (Eliminates Split-Screen Collision)
  // =========================================================================
  function initMobileSectionHandoffs() {
    const pairs = [
      { stage: '#manifesto-stage', inners: ['.manifesto-stage > .container', '.manifesto-progress-track'] },
      { stage: '#pipeline-stage', inners: ['.pipeline-stage-inner', '.pipeline-progress-bar'] },
      { stage: '#missions-stage', inners: ['.missions-stage-inner', '.missions-progress-bar'] },
      { stage: '#labs-stage', inners: ['.labs-stage-inner', '.labs-progress-bar'] },
      { stage: '#crew-stage', inners: ['.crew-stage-inner', '.crew-progress-bar'] },
    ]
      .map((cfg) => ({
        stg: document.querySelector(cfg.stage),
        els: cfg.inners.map((s) => document.querySelector(s)).filter(Boolean),
      }))
      .filter((item) => item.stg && item.els.length);

    if (!pairs.length) return;

    let cleared = true;
    const clearInline = () => {
      if (cleared) return;
      cleared = true;
      pairs.forEach((p) => {
        p.els.forEach((el) => {
          el.style.opacity = '';
          el.style.transform = '';
        });
      });
    };

    const syncHandoffs = () => {
      if (isCinemaMode() || !isMobileSticky() || prefersReducedMotion()) {
        clearInline();
        return;
      }
      cleared = false;
      const vh = Math.max(400, window.innerHeight || 844);

      pairs.forEach((p, idx) => {
        const sr = p.stg.getBoundingClientRect();
        // 1. Overlapping entry ease as sticky stage rises into viewport from below (sr.top: 0.86*vh -> 0.14*vh)
        //    Guarantees zero empty dark void at seamMid (sr.top = 0.50*vh -> enterT = 0.50)
        const enterT = idx === 0 ? 1 : smoothstep(vh * 0.86, vh * 0.14, sr.top);
        // 2. Overlapping exit ease as sticky stage unpins and scrolls upward off top (sr.top: -12px -> -0.78*vh)
        const exitT = sr.top < -10 ? 1 - smoothstep(-12, -vh * 0.78, sr.top) : 1;
        const vis = clamp(Math.min(enterT, exitT), 0, 1);
        const op = idx === 0 ? clamp(exitT, 0, 1) : 0.08 + 0.92 * vis;
        const scale = 0.978 + 0.022 * vis;
        const liftY = (1 - enterT) * 12 - (1 - exitT) * 8;

        p.els.forEach((el) => {
          const fadeOnly =
            el.id === 'hero-field-pts' ||
            el.classList.contains('hero-telemetry') ||
            el.classList.contains('manifesto-progress-track') ||
            el.classList.contains('pipeline-progress-bar') ||
            el.classList.contains('missions-progress-bar') ||
            el.classList.contains('labs-progress-bar') ||
            el.classList.contains('crew-progress-bar');
          if (fadeOnly) {
            el.style.opacity = clamp(exitT * enterT, 0, 1).toFixed(3);
          } else {
            el.style.opacity = op.toFixed(3);
            el.style.transform = vis > 0.995 ? '' : `translate3d(0, ${liftY.toFixed(1)}px, 0) scale(${scale.toFixed(4)})`;
          }
        });
      });
    };

    syncHandoffs();
    window.addEventListener('scroll', syncHandoffs, { passive: true });
    window.addEventListener('resize', syncHandoffs, { passive: true });
    cinemaState.listeners.push(syncHandoffs);
  }

  function initMobileDetailsToggles() {
    const btns = Array.from(document.querySelectorAll('[data-mob-details-toggle]'));
    if (!btns.length) return;

    const collapseAll = () => {
      document.querySelectorAll('.is-mob-expanded').forEach((card) => {
        card.classList.remove('is-mob-expanded');
        card.scrollTop = 0;
      });
      btns.forEach((b) => {
        b.setAttribute('aria-expanded', 'false');
        b.textContent = 'Details +';
      });
    };

    btns.forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const host = btn.closest('.mission-copy-panel, .findings-vellum-sheet, .lab-spotlight-card, .crew-spotlight-card');
        if (!host) return;
        const willOpen = !host.classList.contains('is-mob-expanded');
        if (willOpen) collapseAll();
        host.classList.toggle('is-mob-expanded', willOpen);
        if (!willOpen) host.scrollTop = 0;
        btn.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
        btn.textContent = willOpen ? 'Less \u2212' : 'Details +';
      });
    });

    cinemaState.listeners.push(collapseAll);
  }

  function boot() {
    kineticApi = initKineticTypography();
    const director = initCinemaDirector();
    initAmbientSpatialFields();
    const nav = initNavigation();
    initReveals();
    const findingsDiagram = initFindingsDiagram();
    initFindingsTabs((tabIdx) => {
      if (findingsDiagram) findingsDiagram.setTab(tabIdx);
    });
    initPhysicsGauges();
    initForms();
    initMobileDetailsToggles();
    const hero = initHeroHorizon();
    initManifestoReveal();
    initManifestoField();
    const pipe = initPipeline3D();
    initMissionsReel();
    initLabsShowcase();
    initCrewShowcase();
    initMobileSectionHandoffs();
    initKineticSections();
    initFinaleRing();
    if (window.location.hash && cinemaState.routeHash(window.location.hash, true)) {
      if (nav) nav.syncHeaderAndNav();
    } else if (director) {
      director.syncCinema();
    }

    window.__N2L_STAGE2 = {
      goToBeat: (b) => cinemaState.goToBeat(b),
      jumpToAct: (idx) => cinemaState.scrollToAct(idx),
      setHeroProgress: (p) => {
        if (hero) hero.forceProgress(p);
      },
      clearHeroOverride: () => {
        if (hero) hero.clearOverride();
      },
      setPipelineStage: (s) => {
        if (pipe) pipe.forceStage(s);
      },
      clearPipelineOverride: () => {
        if (pipe) pipe.clearOverride();
      },
      syncNav: () => {
        if (nav) nav.syncHeaderAndNav();
      },
      getState: () => ({ ...runtimeState }),
    };
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
