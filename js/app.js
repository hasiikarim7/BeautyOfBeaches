/* ==========================================================================
   BeautyOfBeaches — Single-Page Application Controller
   ========================================================================== */

(function (global) {
  'use strict';

  var DATA = global.BOB_DATA;
  var EXPORTER = global.BOB_EXPORTER;

  var state = {
    currentView: 'explore',
    currentZone: 'all',
    heroIndex: 0,
    galleryFilter: 'all',
    gallerySearch: '',
    gallerySort: 'popular',
    galleryLayout: 'bento',
    likedIds: {},
    customUploads: [],
    selectedRating: 5,
    transitZone: 'all',
    geoLocationText: 'Acquiring HTML5 Geolocation...',
    geoCoordsText: 'Lat/Lon Pending',
    userFeedback: [],
    bookedTickets: [],
    activePromoCode: '',
    videoAnimId: null,
    audioCtx: null,
    audioNoiseNode: null
  };

  function $(id) {
    return document.getElementById(id);
  }

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function getLocalDateIso(offsetDays) {
    var d = new Date();
    if (offsetDays) d.setDate(d.getDate() + offsetDays);
    var y = d.getFullYear();
    var m = String(d.getMonth() + 1);
    var day = String(d.getDate());
    if (m.length < 2) m = '0' + m;
    if (day.length < 2) day = '0' + day;
    return y + '-' + m + '-' + day;
  }

  /* --------------------------------------------------------------------------
     Data Validation & Field Feedback Helpers
     -------------------------------------------------------------------------- */
  var VALIDATOR = {
    emailRegex: /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+$/,
    nameAllowedRegex: /^[A-Za-z\u00C0-\u024F\s.'-]+$/,
    phoneCharsRegex: /^[+\d\s().-]+$/,

    validateName: function (val, label) {
      var trimmed = (val || '').trim().replace(/\s+/g, ' ');
      var fieldLabel = label || 'Name';
      if (!trimmed) return fieldLabel + ' is required.';
      if (trimmed.length < 2) return fieldLabel + ' must be at least 2 characters.';
      if (trimmed.length > 80) return fieldLabel + ' must be 80 characters or fewer.';
      if (!this.nameAllowedRegex.test(trimmed) || !/[A-Za-z\u00C0-\u024F]{2,}/.test(trimmed)) {
        return 'Enter a valid ' + fieldLabel.toLowerCase() + ' using letters (no numbers or symbols).';
      }
      return '';
    },

    validateEmail: function (val) {
      var trimmed = (val || '').trim();
      if (!trimmed) return 'Email address is required.';
      if (trimmed.length > 120) return 'Email address must be 120 characters or fewer.';
      if (trimmed.indexOf('..') !== -1 || !this.emailRegex.test(trimmed)) {
        return 'Enter a valid email address (e.g. traveler@example.com).';
      }
      var parts = trimmed.split('@');
      var domainParts = parts[1] ? parts[1].split('.') : [];
      var tld = domainParts[domainParts.length - 1] || '';
      if (tld.length < 2) return 'Email domain must end with a valid extension (e.g. .com, .org).';
      return '';
    },

    validatePhone: function (val) {
      var trimmed = (val || '').trim();
      if (!trimmed) return 'Mobile contact number is required.';
      if (!this.phoneCharsRegex.test(trimmed)) {
        return 'Phone number may only contain digits, spaces, +, -, and parentheses.';
      }
      var digits = trimmed.replace(/\D/g, '');
      if (digits.length < 7 || digits.length > 15) {
        return 'Phone number must contain between 7 and 15 digits.';
      }
      if (/^(\d)\1+$/.test(digits)) {
        return 'Enter a real contact phone number.';
      }
      return '';
    },

    validateTravelDate: function (val) {
      var trimmed = (val || '').trim();
      if (!trimmed) return 'Travel date is required.';
      if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return 'Enter a valid travel date (YYYY-MM-DD).';
      var parts = trimmed.split('-');
      var y = parseInt(parts[0], 10);
      var m = parseInt(parts[1], 10);
      var d = parseInt(parts[2], 10);
      var dt = new Date(y, m - 1, d);
      if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) {
        return 'Calendar date is invalid.';
      }
      var todayStr = getLocalDateIso(0);
      var maxStr = getLocalDateIso(730);
      if (trimmed < todayStr) return 'Travel date cannot be in the past.';
      if (trimmed > maxStr) return 'Travel date must be within the next 24 months.';
      return '';
    },

    validateIntRange: function (val, min, max, label) {
      var raw = String(val == null ? '' : val).trim();
      if (!raw) return label + ' is required.';
      if (!/^-?\d+$/.test(raw)) return label + ' must be a whole number.';
      var n = parseInt(raw, 10);
      if (n < min || n > max) return label + ' must be between ' + min + ' and ' + max + '.';
      return '';
    },

    validateMessage: function (val, min, max, label) {
      var trimmed = (val || '').trim();
      if (!trimmed) return label + ' is required.';
      if (trimmed.length < min) {
        return label + ' must be at least ' + min + ' characters (' + trimmed.length + '/' + min + ').';
      }
      if (trimmed.length > max) {
        return label + ' must be ' + max + ' characters or fewer.';
      }
      return '';
    }
  };

  function ensureFieldErrorEl(inputEl) {
    if (!inputEl) return null;
    var wrap = inputEl.closest('.form-field');
    if (!wrap) return null;
    var errEl = wrap.querySelector('.field-error');
    if (!errEl) {
      errEl = document.createElement('div');
      errEl.className = 'field-error';
      errEl.id = (inputEl.id || ('field-' + Math.random().toString(36).slice(2, 7))) + 'Error';
      errEl.setAttribute('role', 'alert');
      errEl.setAttribute('aria-live', 'polite');
      wrap.appendChild(errEl);
    }
    return { wrap: wrap, errEl: errEl };
  }

  function setFieldValidation(inputEl, errorMsg) {
    if (!inputEl) return true;
    var refs = ensureFieldErrorEl(inputEl);
    if (!refs) return !errorMsg;

    if (errorMsg) {
      refs.wrap.classList.add('is-invalid');
      refs.wrap.classList.remove('is-valid');
      refs.errEl.textContent = errorMsg;
      inputEl.setAttribute('aria-invalid', 'true');
      inputEl.setAttribute('aria-describedby', refs.errEl.id);
      return false;
    }

    refs.wrap.classList.remove('is-invalid');
    if ((inputEl.value || '').trim().length > 0) {
      refs.wrap.classList.add('is-valid');
    } else {
      refs.wrap.classList.remove('is-valid');
    }
    refs.errEl.textContent = '';
    inputEl.removeAttribute('aria-invalid');
    if (inputEl.getAttribute('aria-describedby') === refs.errEl.id) {
      inputEl.removeAttribute('aria-describedby');
    }
    return true;
  }

  function clearFormValidation(formEl) {
    if (!formEl) return;
    delete formEl.dataset.submitted;
    var fields = formEl.querySelectorAll('.form-field');
    for (var i = 0; i < fields.length; i++) {
      fields[i].classList.remove('is-invalid', 'is-valid');
      var err = fields[i].querySelector('.field-error');
      if (err) err.textContent = '';
      var hint = fields[i].querySelector('.field-hint');
      if (hint) hint.remove();
    }
    var inputs = formEl.querySelectorAll('input, select, textarea');
    for (var j = 0; j < inputs.length; j++) {
      inputs[j].removeAttribute('aria-invalid');
      delete inputs[j].dataset.touched;
    }
  }

  function attachValidatorMap(formEl, validatorsMap) {
    if (!formEl) return;
    Object.keys(validatorsMap).forEach(function (id) {
      var el = $(id);
      if (!el) return;
      el.addEventListener('blur', function () {
        el.dataset.touched = 'true';
        setFieldValidation(el, validatorsMap[id](el.value));
      });
      var evtName = el.tagName === 'SELECT' || el.type === 'date' || el.type === 'number' ? 'change' : 'input';
      el.addEventListener(evtName, function () {
        if (el.dataset.touched === 'true' || formEl.dataset.submitted === 'true') {
          setFieldValidation(el, validatorsMap[id](el.value));
        }
      });
    });
  }

  function runFormValidation(formEl, validatorsMap) {
    formEl.dataset.submitted = 'true';
    var firstInvalid = null;
    var firstErrorMsg = '';
    Object.keys(validatorsMap).forEach(function (id) {
      var el = $(id);
      if (!el) return;
      var msg = validatorsMap[id](el.value);
      var ok = setFieldValidation(el, msg);
      if (!ok && !firstInvalid) {
        firstInvalid = el;
        firstErrorMsg = msg;
      }
    });
    if (firstInvalid) {
      firstInvalid.focus();
      return { valid: false, message: firstErrorMsg };
    }
    return { valid: true, message: '' };
  }

  function bindCharCounter(textareaId, counterId, minLen, maxLen) {
    var ta = $(textareaId);
    var counter = $(counterId);
    if (!ta || !counter) return;
    function update() {
      var len = (ta.value || '').trim().length;
      counter.textContent = len + ' / ' + maxLen;
      counter.classList.toggle('is-warn', len > 0 && len < minLen);
      counter.classList.toggle('is-valid', len >= minLen && len <= maxLen);
    }
    ta.addEventListener('input', update);
    update();
    return update;
  }

  function showToast(message) {
    var stack = $('toastStack');
    if (!stack) return;
    var el = document.createElement('div');
    el.className = 'toast-msg';
    el.textContent = message;
    stack.appendChild(el);
    setTimeout(function () {
      el.style.opacity = '0';
      el.style.transform = 'translateX(20px)';
      el.style.transition = 'all 0.28s ease';
      setTimeout(function () {
        if (el.parentNode) el.parentNode.removeChild(el);
      }, 300);
    }, 3400);
  }

  /* --------------------------------------------------------------------------
     1. Visitor Counter (Top Right Corner beside Logo Emblem)
     -------------------------------------------------------------------------- */
  function initVisitorCounter() {
    var baseCount = 128490;
    var stored = 0;
    try {
      stored = parseInt(localStorage.getItem('bob_visitor_visits') || '0', 10);
      if (isNaN(stored)) stored = 0;
      stored += 1;
      localStorage.setItem('bob_visitor_visits', String(stored));
    } catch (e) {
      stored = 1;
    }

    var target = baseCount + stored;
    var el = $('visitorCountDisplay');
    if (!el) return;

    var start = target - 42;
    var stepCount = 0;
    var timer = setInterval(function () {
      stepCount += 1;
      var val = Math.round(start + ((target - start) * stepCount) / 18);
      el.textContent = val.toLocaleString('en-US');
      if (stepCount >= 18) {
        clearInterval(timer);
        el.textContent = target.toLocaleString('en-US');
      }
    }, 32);
  }

  /* --------------------------------------------------------------------------
     2. SPA Navigation with Fade-Out / Fade-In & Visited Link State
     -------------------------------------------------------------------------- */
  function navigateTo(viewName, options) {
    var targetView = $('view-' + viewName);
    if (!targetView) return;

    // Close mobile drawer if open
    closeMobileMenu();

    // Mark nav buttons (hover + clicked color tracking)
    var navButtons = document.querySelectorAll('.nav-link, .mobile-nav-link');
    for (var i = 0; i < navButtons.length; i++) {
      var btn = navButtons[i];
      var btnView = btn.getAttribute('data-nav');
      if (btn.classList.contains('is-active') && btnView !== viewName) {
        btn.classList.add('was-visited');
      }
      if (btnView === viewName) {
        btn.classList.add('is-active');
      } else {
        btn.classList.remove('is-active');
      }
    }

    if (state.currentView !== viewName) {
      var prevView = $('view-' + state.currentView);
      if (prevView) {
        prevView.classList.remove('is-active');
        prevView.classList.add('is-leaving');
        setTimeout(function () {
          prevView.classList.remove('is-leaving');
        }, 210);
      }

      setTimeout(function () {
        targetView.classList.add('is-active');
        global.scrollTo({ top: 0, behavior: 'smooth' });
      }, 150);

      state.currentView = viewName;
      try {
        history.replaceState(null, '', '#' + viewName);
      } catch (e) {}
    } else {
      global.scrollTo({ top: 0, behavior: 'smooth' });
    }

    if (options && options.zone) {
      setTimeout(function () {
        filterByZone(options.zone);
        var anchor = $('zoneCatalogAnchor');
        if (anchor) anchor.scrollIntoView({ behavior: 'smooth' });
      }, 240);
    }

    if (options && options.scrollToQueries) {
      setTimeout(function () {
        var qAnchor = $('queriesSectionAnchor');
        if (qAnchor) qAnchor.scrollIntoView({ behavior: 'smooth' });
      }, 260);
    }
  }

  function closeMobileMenu() {
    var toggle = $('mobileMenuToggle');
    var drawer = $('mobileNavDrawer');
    if (toggle) {
      toggle.classList.remove('is-open');
      toggle.setAttribute('aria-expanded', 'false');
    }
    if (drawer) {
      drawer.classList.remove('is-open');
      drawer.setAttribute('aria-hidden', 'true');
    }
  }

  function initNavigation() {
    document.addEventListener('click', function (e) {
      var navTarget = e.target.closest('[data-nav]');
      if (navTarget) {
        e.preventDefault();
        var view = navTarget.getAttribute('data-nav');
        navigateTo(view);
      }
    });

    var toggle = $('mobileMenuToggle');
    var drawer = $('mobileNavDrawer');
    if (toggle && drawer) {
      toggle.addEventListener('click', function () {
        var isOpen = drawer.classList.toggle('is-open');
        toggle.classList.toggle('is-open', isOpen);
        toggle.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
        drawer.setAttribute('aria-hidden', isOpen ? 'false' : 'true');
      });
    }

    // Handle initial hash route
    var initialHash = (global.location.hash || '').replace('#', '');
    if (initialHash && $('view-' + initialHash)) {
      navigateTo(initialHash);
    }
  }

  /* --------------------------------------------------------------------------
     3. Hero Famous Beach Carousel
     -------------------------------------------------------------------------- */
  function initHeroCarousel() {
    var slidesWrap = $('heroSlides');
    var dotsWrap = $('heroSlideDots');
    var captionWrap = $('heroSlideCaption');
    if (!slidesWrap || !dotsWrap) return;

    slidesWrap.innerHTML = '';
    dotsWrap.innerHTML = '';

    for (var i = 0; i < DATA.HERO_SLIDES.length; i++) {
      var slide = DATA.HERO_SLIDES[i];
      var img = document.createElement('img');
      img.src = slide.image;
      img.alt = slide.title;
      img.className = 'hero-slide-img' + (i === 0 ? ' is-current' : '');
      slidesWrap.appendChild(img);

      var dot = document.createElement('button');
      dot.type = 'button';
      dot.className = 'hero-dot' + (i === 0 ? ' is-active' : '');
      dot.setAttribute('aria-label', 'Show ' + slide.title);
      dot.setAttribute('data-slide-idx', String(i));
      dot.addEventListener('click', function () {
        var idx = parseInt(this.getAttribute('data-slide-idx'), 10);
        setHeroSlide(idx);
      });
      dotsWrap.appendChild(dot);
    }

    function setHeroSlide(idx) {
      state.heroIndex = idx % DATA.HERO_SLIDES.length;
      var imgs = slidesWrap.querySelectorAll('.hero-slide-img');
      var dots = dotsWrap.querySelectorAll('.hero-dot');
      for (var j = 0; j < imgs.length; j++) {
        imgs[j].classList.toggle('is-current', j === state.heroIndex);
        dots[j].classList.toggle('is-active', j === state.heroIndex);
      }
      var current = DATA.HERO_SLIDES[state.heroIndex];
      if (captionWrap) {
        captionWrap.innerHTML =
          '<span class="slide-zone-badge">' + current.zone + '</span>' +
          '<span class="slide-beach-name">' + current.title + '</span>';
      }
    }

    setInterval(function () {
      setHeroSlide(state.heroIndex + 1);
    }, 5200);
  }

  /* --------------------------------------------------------------------------
     4. Zone-Wise Beach Cards & Interactive Map
     -------------------------------------------------------------------------- */
  function filterByZone(zone) {
    state.currentZone = zone;
    var pills = document.querySelectorAll('.zone-pill');
    for (var i = 0; i < pills.length; i++) {
      var isMatch = pills[i].getAttribute('data-zone') === zone;
      pills[i].classList.toggle('is-active', isMatch);
      pills[i].setAttribute('aria-selected', isMatch ? 'true' : 'false');
    }
    renderBeachCards();
    renderMapPins();
  }

  function renderBeachCards() {
    var grid = $('beachCardsGrid');
    var countEl = $('zoneDisplayingCount');
    if (!grid) return;

    var list = DATA.BEACHES.filter(function (b) {
      return state.currentZone === 'all' || b.zone === state.currentZone;
    });

    if (countEl) {
      countEl.textContent = list.length + ' Registered Shore' + (list.length === 1 ? '' : 's');
    }

    grid.innerHTML = '';
    for (var i = 0; i < list.length; i++) {
      (function (beach, idx) {
        var card = document.createElement('article');
        card.className = 'beach-card';
        card.style.animationDelay = (idx * 0.04) + 's';

        card.innerHTML =
          '<div class="beach-card-media" data-open-beach="' + beach.id + '">' +
            '<img src="' + beach.image + '" alt="' + beach.name + '" loading="lazy" onerror="this.onerror=null;this.src=\'' + beach.fallbackImage + '\'" />' +
            '<div class="beach-media-scrim"></div>' +
            '<div class="beach-card-top-tags">' +
              '<div class="tag-group-left">' +
                '<span class="chip-zone">' + beach.zoneTag + '</span>' +
                '<span class="chip-biome">' + beach.biomeTag + '</span>' +
              '</div>' +
              '<span class="chip-rating"><span class="star">&#9733;</span> ' + beach.rating + '</span>' +
            '</div>' +
            '<button type="button" class="beach-video-pill" data-open-video="' + beach.id + '" aria-label="Watch ' + beach.name + ' video">' +
              '&#9654; ' + beach.videoDuration + ' Video' +
            '</button>' +
            '<div class="beach-card-bottom-title">' +
              '<h3>' + beach.name + '</h3>' +
              '<span class="fee-badge ' + beach.feeClass + '">' + beach.feeLabel + '</span>' +
            '</div>' +
          '</div>' +
          '<div class="beach-card-body">' +
            '<div class="beach-location-line">' +
              '<svg class="icon-xs" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M8 14s-4.5-4.1-4.5-7.6a4.5 4.5 0 119 0C12.5 9.9 8 14 8 14z"/><circle cx="8" cy="6.4" r="1.5"/></svg>' +
              '<span>' + beach.location + '</span>' +
            '</div>' +
            '<div class="beach-metrics-row">' +
              '<div class="metric-box"><span class="metric-box-label">BEST SEASON</span><span class="metric-box-value">' + beach.bestSeason + '</span></div>' +
              '<div class="metric-box"><span class="metric-box-label">WATER CLARITY</span><span class="metric-box-value">' + beach.waterClarity + '</span></div>' +
            '</div>' +
            '<div class="beach-card-actions">' +
              '<button type="button" class="btn-card-doc btn-card-video" data-open-video="' + beach.id + '">' +
                '&#9654; Watch Video' +
              '</button>' +
              '<button type="button" class="btn-card-doc btn-card-book" data-book-beach="' + beach.id + '">' +
                'Book Ticket ($' + beach.ticketPriceUsd + ')' +
              '</button>' +
              '<button type="button" class="btn-card-doc" data-dl-beach="' + beach.id + '" data-dl-fmt="pdf">' +
                '<svg class="icon-xs" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M8 2v8m0 0L5 7m3 3l3-3M2 13h12" stroke-linecap="round"/></svg>' +
                'Guide (PDF)' +
              '</button>' +
              '<button type="button" class="btn-card-doc" data-dl-beach="' + beach.id + '" data-dl-fmt="doc">' +
                '<svg class="icon-xs" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M4 2h6l3 3v9H4V2z"/><path d="M6 8h4M6 11h4" stroke-linecap="round"/></svg>' +
                'Spec (DOC)' +
              '</button>' +
            '</div>' +
          '</div>';

        grid.appendChild(card);
      })(list[i], i);
    }
  }

  function renderMapPins() {
    var layer = $('mapPinsLayer');
    if (!layer) return;
    layer.innerHTML = '';

    var list = DATA.BEACHES.filter(function (b) {
      return state.currentZone === 'all' || b.zone === state.currentZone;
    });

    for (var i = 0; i < list.length; i++) {
      var b = list[i];
      var pin = document.createElement('button');
      pin.type = 'button';
      pin.className = 'map-pin-btn zone-' + b.zone;
      pin.style.left = b.mapX + '%';
      pin.style.top = b.mapY + '%';
      pin.setAttribute('data-open-beach', b.id);
      pin.setAttribute('aria-label', b.name + ' (' + b.zoneTag + ')');
      pin.innerHTML =
        '<span>' + b.zone.charAt(0).toUpperCase() + '</span>' +
        '<span class="map-pin-tooltip">' + b.name + ' &bull; ' + b.waterClarity + '</span>';
      layer.appendChild(pin);
    }
  }

  function findBeachById(beachId) {
    for (var i = 0; i < DATA.BEACHES.length; i++) {
      if (DATA.BEACHES[i].id === beachId) return DATA.BEACHES[i];
    }
    return null;
  }

  function openBeachModal(beachId) {
    var beach = findBeachById(beachId);
    if (!beach) return;

    var content = $('beachModalContent');
    var backdrop = $('beachModalBackdrop');
    if (!content || !backdrop) return;

    content.innerHTML =
      '<div class="modal-beach-hero">' +
        '<img src="' + beach.image + '" alt="' + beach.name + '" onerror="this.onerror=null;this.src=\'' + beach.fallbackImage + '\'" />' +
      '</div>' +
      '<span class="pill-soft-teal">' + beach.zoneTag + ' &bull; ' + beach.biomeTag + '</span>' +
      '<h2 id="modalBeachTitle">' + beach.name + '</h2>' +
      '<p><strong>Location:</strong> ' + beach.location + ' &nbsp;|&nbsp; <strong>GPS:</strong> ' + beach.coordinates + '</p>' +
      '<div class="modal-specs-grid">' +
        '<div class="metric-box"><span class="metric-box-label">BEST SEASON</span><span class="metric-box-value">' + beach.bestSeason + '</span></div>' +
        '<div class="metric-box"><span class="metric-box-label">WATER CLARITY</span><span class="metric-box-value">' + beach.waterClarity + '</span></div>' +
        '<div class="metric-box"><span class="metric-box-label">ACCESS FEE</span><span class="metric-box-value">' + beach.feeLabel + '</span></div>' +
        '<div class="metric-box"><span class="metric-box-label">VISITOR SCORE</span><span class="metric-box-value">&#9733; ' + beach.rating + ' / 5.0</span></div>' +
      '</div>' +
      '<p><strong>Shoreline Profile:</strong> ' + beach.description + '</p>' +
      '<p><strong>Economic Tourism Impact:</strong> ' + beach.economicImpact + '</p>' +
      '<p><strong>Bus &amp; Flight Access:</strong> ' + beach.transitSummary + '</p>' +
      '<p><strong>Featured Activities:</strong> ' + beach.activities.join(' &bull; ') + '</p>' +
      '<div class="video-theater-stage" style="margin-top:14px">' +
        '<video controls playsinline preload="metadata" poster="' + beach.image + '">' +
          '<source src="' + beach.videoUrl + '" type="video/webm" />' +
        '</video>' +
      '</div>' +
      '<div class="hero-actions" style="margin-top:14px;margin-bottom:0">' +
        '<button type="button" class="btn-primary-teal" data-open-video="' + beach.id + '">&#9654; Full Video Theater</button>' +
        '<button type="button" class="btn-primary-teal" data-book-beach="' + beach.id + '">Book Ticket ($' + beach.ticketPriceUsd + ')</button>' +
        '<button type="button" class="btn-outline-teal" data-dl-beach="' + beach.id + '" data-dl-fmt="pdf">Guide (PDF)</button>' +
        '<button type="button" class="btn-outline-teal" data-dl-beach="' + beach.id + '" data-dl-fmt="doc">Spec (DOC)</button>' +
      '</div>';

    backdrop.hidden = false;
    backdrop.setAttribute('aria-hidden', 'false');
  }

  function stopVideoMedia() {
    if (state.videoAnimId) {
      cancelAnimationFrame(state.videoAnimId);
      state.videoAnimId = null;
    }
    var stage = $('videoModalContent');
    if (stage) {
      var vids = stage.querySelectorAll('video');
      for (var i = 0; i < vids.length; i++) {
        try { vids[i].pause(); } catch (e) {}
      }
    }
    var beachModal = $('beachModalContent');
    if (beachModal) {
      var bvids = beachModal.querySelectorAll('video');
      for (var j = 0; j < bvids.length; j++) {
        try { bvids[j].pause(); } catch (e2) {}
      }
    }
    if (state.audioNoiseNode) {
      try { state.audioNoiseNode.disconnect(); } catch (e3) {}
      state.audioNoiseNode = null;
    }
  }

  function startCanvasReel(canvas, beach) {
    if (!canvas || !canvas.getContext) return;
    var ctx = canvas.getContext('2d');
    var img = new Image();
    img.crossOrigin = 'anonymous';
    var loaded = false;
    img.onload = function () { loaded = true; };
    img.onerror = function () {
      if (img.src.indexOf(beach.fallbackImage) === -1) {
        img.src = beach.fallbackImage;
      }
    };
    img.src = beach.image;

    var t0 = Date.now();
    var paused = false;
    canvas._togglePause = function () {
      paused = !paused;
      return paused;
    };

    function drawFrame() {
      state.videoAnimId = requestAnimationFrame(drawFrame);
      if (paused) return;
      var elapsed = (Date.now() - t0) / 1000;
      var w = canvas.width;
      var h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      if (loaded) {
        var scale = 1.08 + Math.sin(elapsed * 0.35) * 0.05;
        var panX = Math.sin(elapsed * 0.25) * 26;
        var panY = Math.cos(elapsed * 0.2) * 12;
        var dw = w * scale;
        var dh = h * scale;
        ctx.drawImage(img, (w - dw) / 2 + panX, (h - dh) / 2 + panY, dw, dh);
      } else {
        var grad = ctx.createLinearGradient(0, 0, 0, h);
        grad.addColorStop(0, '#0a4854');
        grad.addColorStop(1, '#0d7e8a');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
      }

      // Shimmering translucent ocean swell overlay
      ctx.save();
      ctx.globalAlpha = 0.22;
      ctx.fillStyle = '#5eead4';
      for (var row = 0; row < 3; row++) {
        ctx.beginPath();
        var baseY = h * (0.68 + row * 0.09);
        ctx.moveTo(0, h);
        for (var x = 0; x <= w; x += 24) {
          var y = baseY + Math.sin(x * 0.015 + elapsed * (1.8 + row * 0.4) + row) * 7;
          ctx.lineTo(x, y);
        }
        ctx.lineTo(w, h);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      // Cinematic HUD overlay
      ctx.fillStyle = 'rgba(8, 28, 36, 0.56)';
      ctx.fillRect(0, h - 54, w, 54);
      ctx.fillStyle = '#67e8f9';
      ctx.font = 'bold 12px Inter, sans-serif';
      ctx.fillText(beach.zoneTag + '  |  ' + beach.coordinates + '  |  CLARITY ' + beach.waterClarity, 20, h - 30);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 15px Plus Jakarta Sans, sans-serif';
      ctx.fillText(beach.videoTitle, 20, h - 11);
    }
    drawFrame();
  }

  function openBeachVideoModal(beachId) {
    var beach = findBeachById(beachId);
    if (!beach) return;

    stopVideoMedia();
    var beachModal = $('beachModalBackdrop');
    if (beachModal) {
      beachModal.hidden = true;
      beachModal.setAttribute('aria-hidden', 'true');
    }

    var box = $('videoModalContent');
    var backdrop = $('videoModalBackdrop');
    if (!box || !backdrop) return;

    box.innerHTML =
      '<div class="video-mode-bar">' +
        '<div>' +
          '<span class="pill-soft-teal">' + beach.zoneTag + ' &bull; SHORELINE VIDEO THEATER (' + beach.videoDuration + ')</span>' +
          '<h2 id="videoModalTitle" style="margin-bottom:2px">' + beach.videoTitle + '</h2>' +
          '<p style="margin:0;font-size:0.86rem">' + beach.name + ' &mdash; ' + beach.location + '</p>' +
        '</div>' +
        '<div class="view-switch-group">' +
          '<button type="button" class="view-switch-btn is-active" id="vidModeStreamBtn">Ocean Stream (WebM)</button>' +
          '<button type="button" class="view-switch-btn" id="vidModeReelBtn">Shoreline Drone Reel</button>' +
        '</div>' +
      '</div>' +
      '<div class="video-theater-stage">' +
        '<video id="beachTheaterVideo" controls autoplay loop muted playsinline poster="' + beach.image + '">' +
          '<source src="' + beach.videoUrl + '" type="video/webm" />' +
        '</video>' +
        '<canvas id="beachTheaterCanvas" width="960" height="540" hidden></canvas>' +
      '</div>' +
      '<div class="video-controls-strip">' +
        '<button type="button" class="btn-outline-sm" id="vidTogglePlayBtn">Pause / Resume</button>' +
        '<button type="button" class="btn-outline-sm" id="vidSurfAudioBtn">&#128266; Ambient Ocean Surf: Off</button>' +
        '<span style="font-size:0.8rem;color:var(--text-secondary);margin-left:auto">' + beach.videoCaption + '</span>' +
      '</div>' +
      '<div class="hero-actions" style="margin-bottom:0">' +
        '<button type="button" class="btn-primary-teal" data-book-beach="' + beach.id + '">Book Ticket for ' + beach.name + ' ($' + beach.ticketPriceUsd + ')</button>' +
        '<button type="button" class="btn-outline-teal" data-open-beach="' + beach.id + '">View Full Beach Dossier</button>' +
      '</div>';

    backdrop.hidden = false;
    backdrop.setAttribute('aria-hidden', 'false');

    var vidEl = $('beachTheaterVideo');
    var canvasEl = $('beachTheaterCanvas');
    var streamBtn = $('vidModeStreamBtn');
    var reelBtn = $('vidModeReelBtn');

    function activateReelMode() {
      vidEl.hidden = true;
      try { vidEl.pause(); } catch (e) {}
      canvasEl.hidden = false;
      streamBtn.classList.remove('is-active');
      reelBtn.classList.add('is-active');
      if (!state.videoAnimId) startCanvasReel(canvasEl, beach);
    }

    function activateStreamMode() {
      canvasEl.hidden = true;
      vidEl.hidden = false;
      reelBtn.classList.remove('is-active');
      streamBtn.classList.add('is-active');
      try { vidEl.play(); } catch (e) {}
    }

    vidEl.addEventListener('error', function () {
      activateReelMode();
    });

    streamBtn.addEventListener('click', activateStreamMode);
    reelBtn.addEventListener('click', activateReelMode);

    $('vidTogglePlayBtn').addEventListener('click', function () {
      if (!vidEl.hidden) {
        if (vidEl.paused) vidEl.play(); else vidEl.pause();
      } else if (canvasEl._togglePause) {
        canvasEl._togglePause();
      }
    });

    var surfBtn = $('vidSurfAudioBtn');
    surfBtn.addEventListener('click', function () {
      if (state.audioNoiseNode) {
        try { state.audioNoiseNode.disconnect(); } catch (e) {}
        state.audioNoiseNode = null;
        surfBtn.innerHTML = '&#128266; Ambient Ocean Surf: Off';
        return;
      }
      var AudioCtx = global.AudioContext || global.webkitAudioContext;
      if (!AudioCtx) {
        showToast('Web Audio not supported in this browser.');
        return;
      }
      if (!state.audioCtx) state.audioCtx = new AudioCtx();
      var bufferSize = state.audioCtx.sampleRate * 2;
      var buffer = state.audioCtx.createBuffer(1, bufferSize, state.audioCtx.sampleRate);
      var out = buffer.getChannelData(0);
      var lastOut = 0;
      for (var i = 0; i < bufferSize; i++) {
        var white = Math.random() * 2 - 1;
        out[i] = (lastOut + (0.02 * white)) / 1.02;
        lastOut = out[i];
        out[i] *= 1.8;
      }
      var src = state.audioCtx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;
      var filter = state.audioCtx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      var gain = state.audioCtx.createGain();
      gain.gain.value = 0.25;
      src.connect(filter);
      filter.connect(gain);
      gain.connect(state.audioCtx.destination);
      src.start();
      state.audioNoiseNode = gain;
      surfBtn.innerHTML = '&#128264; Ambient Ocean Surf: On';
    });
  }

  function initExploreEvents() {
    var pills = document.querySelectorAll('.zone-pill');
    for (var i = 0; i < pills.length; i++) {
      pills[i].addEventListener('click', function () {
        filterByZone(this.getAttribute('data-zone'));
      });
    }

    document.addEventListener('click', function (e) {
      var videoEl = e.target.closest('[data-open-video]');
      if (videoEl) {
        e.stopPropagation();
        openBeachVideoModal(videoEl.getAttribute('data-open-video'));
        return;
      }

      var bookEl = e.target.closest('[data-book-beach]');
      if (bookEl) {
        e.stopPropagation();
        bookForBeach(bookEl.getAttribute('data-book-beach'));
        return;
      }

      var openEl = e.target.closest('[data-open-beach]');
      if (openEl) {
        openBeachModal(openEl.getAttribute('data-open-beach'));
        return;
      }

      var dlBtn = e.target.closest('[data-dl-beach]');
      if (dlBtn) {
        e.stopPropagation();
        var bId = dlBtn.getAttribute('data-dl-beach');
        var fmt = dlBtn.getAttribute('data-dl-fmt');
        EXPORTER.exportCoastalGuide({ beachId: bId, format: fmt });
        showToast('Exported ' + fmt.toUpperCase() + ' dossier successfully.');
      }
    });
  }

  /* --------------------------------------------------------------------------
     5. 4K Beach Gallery, Search, Likes, Lightbox & Drag/Drop Upload
     -------------------------------------------------------------------------- */
  function renderGallery() {
    var grid = $('galleryGrid');
    if (!grid) return;

    grid.className = 'gallery-bento-grid' + (state.galleryLayout === 'bento' ? ' is-bento' : '');

    var combined = state.customUploads.concat(DATA.GALLERY_SHOTS);
    var q = state.gallerySearch.trim().toLowerCase();

    var filtered = combined.filter(function (shot) {
      var matchFilter =
        state.galleryFilter === 'all' ||
        shot.zone === state.galleryFilter ||
        shot.category === state.galleryFilter;
      var matchQuery =
        !q ||
        shot.title.toLowerCase().indexOf(q) !== -1 ||
        shot.badgeLocation.toLowerCase().indexOf(q) !== -1 ||
        shot.description.toLowerCase().indexOf(q) !== -1 ||
        shot.coords.toLowerCase().indexOf(q) !== -1;
      return matchFilter && matchQuery;
    });

    filtered.sort(function (a, b) {
      if (state.gallerySort === 'clarity') return b.clarity - a.clarity;
      if (state.gallerySort === 'name') return a.title.localeCompare(b.title);
      return (b.likes + (state.likedIds[b.id] ? 1 : 0)) - (a.likes + (state.likedIds[a.id] ? 1 : 0));
    });

    grid.innerHTML = '';
    if (!filtered.length) {
      grid.innerHTML =
        '<div class="panel-card" style="grid-column:1/-1;text-align:center;">' +
          '<p style="margin-bottom:12px">No archival shots matched your search criteria.</p>' +
          '<button type="button" class="btn-outline-sm" id="resetGalleryFiltersBtn">Clear Search &amp; Filters</button>' +
        '</div>';
      var resetBtn = $('resetGalleryFiltersBtn');
      if (resetBtn) {
        resetBtn.addEventListener('click', function () {
          state.galleryFilter = 'all';
          state.gallerySearch = '';
          if ($('gallerySearchInput')) $('gallerySearchInput').value = '';
          var chips = document.querySelectorAll('#galleryFilterRow .filter-chip');
          for (var c = 0; c < chips.length; c++) {
            chips[c].classList.toggle('is-active', chips[c].getAttribute('data-gfilter') === 'all');
          }
          renderGallery();
        });
      }
      return;
    }

    for (var i = 0; i < filtered.length; i++) {
      var s = filtered[i];
      var isLiked = !!state.likedIds[s.id];
      var displayLikes = s.likes + (isLiked ? 1 : 0);

      var card = document.createElement('article');
      card.className = 'gallery-item-card' + (s.featured && state.galleryLayout === 'bento' && i === 0 ? ' is-featured' : '');
      card.setAttribute('data-open-lightbox', s.id);

      card.innerHTML =
        '<img src="' + s.image + '" alt="' + s.title + '" loading="lazy" onerror="this.onerror=null;this.src=\'' + s.fallbackImage + '\'" />' +
        '<div class="gallery-item-overlay">' +
          '<div class="gallery-card-top">' +
            '<div class="gallery-badges">' +
              '<span class="g-badge-white">' + s.badgeLeft + '</span>' +
              '<span class="g-badge-dark">' + s.badgeLocation + '</span>' +
              (s.featured ? '<span class="g-badge-gold">' + s.badgeRight + '</span>' : '') +
            '</div>' +
            '<button type="button" class="gallery-like-btn ' + (isLiked ? 'is-liked' : '') + '" data-like-shot="' + s.id + '" aria-label="Like photo">' +
              '&#9829; <span>' + displayLikes.toLocaleString('en-US') + '</span>' +
            '</button>' +
          '</div>' +
          '<div class="gallery-card-bottom">' +
            '<h3>' + s.title + '</h3>' +
            '<p>' + s.description + '</p>' +
            '<div class="gallery-meta-line">' +
              '<span>' + s.coords + ' &bull; ' + s.visibility + '</span>' +
              '<span>' + s.photographer + '</span>' +
            '</div>' +
          '</div>' +
        '</div>';

      grid.appendChild(card);
    }
  }

  function renderStewardship() {
    var grid = $('stewardshipGrid');
    if (!grid) return;
    grid.innerHTML = '';

    for (var i = 0; i < DATA.STEWARDSHIP_STORIES.length; i++) {
      var st = DATA.STEWARDSHIP_STORIES[i];
      var card = document.createElement('article');
      card.className = 'steward-card';
      card.innerHTML =
        '<div class="steward-media">' +
          '<img src="' + st.image + '" alt="' + st.title + '" loading="lazy" />' +
          '<span class="steward-tag-tl">' + st.tagTop + '</span>' +
          '<span class="steward-tag-br">' + st.tagBottom + '</span>' +
        '</div>' +
        '<div class="steward-body">' +
          '<div class="steward-meta"><span>' + st.location + '</span><strong>' + st.stat + '</strong></div>' +
          '<h4>' + st.title + '</h4>' +
          '<p>' + st.excerpt + '</p>' +
          '<div class="steward-footer">' +
            '<span><strong>' + st.initials + '</strong> &bull; ' + st.author + '</span>' +
            '<button type="button" class="btn-link-arrow" data-open-vignette="' + st.id + '">Read Vignette &rarr;</button>' +
          '</div>' +
        '</div>';
      grid.appendChild(card);
    }
  }

  function openLightbox(shotId) {
    var allShots = state.customUploads.concat(DATA.GALLERY_SHOTS);
    var shot = null;
    for (var i = 0; i < allShots.length; i++) {
      if (allShots[i].id === shotId) { shot = allShots[i]; break; }
    }
    if (!shot) return;

    var box = $('lightboxContent');
    var backdrop = $('lightboxBackdrop');
    box.innerHTML =
      '<div class="modal-beach-hero" style="height:360px">' +
        '<img src="' + shot.image + '" alt="' + shot.title + '" onerror="this.onerror=null;this.src=\'' + shot.fallbackImage + '\'" />' +
      '</div>' +
      '<span class="pill-soft-teal">' + shot.badgeLeft + ' &bull; ' + shot.badgeLocation + '</span>' +
      '<h2 id="lightboxTitle">' + shot.title + '</h2>' +
      '<p>' + shot.description + '</p>' +
      '<div class="modal-specs-grid">' +
        '<div class="metric-box"><span class="metric-box-label">COORDINATES</span><span class="metric-box-value">' + shot.coords + '</span></div>' +
        '<div class="metric-box"><span class="metric-box-label">TIDAL PHASE</span><span class="metric-box-value">' + shot.tide + '</span></div>' +
        '<div class="metric-box"><span class="metric-box-label">VISIBILITY</span><span class="metric-box-value">' + shot.visibility + '</span></div>' +
        '<div class="metric-box"><span class="metric-box-label">CLARITY INDEX</span><span class="metric-box-value">' + shot.clarity + '%</span></div>' +
      '</div>' +
      '<p style="font-size:0.82rem"><strong>Archival Attribution:</strong> ' + shot.photographer + '</p>';

    backdrop.hidden = false;
    backdrop.setAttribute('aria-hidden', 'false');
  }

  function openVignette(storyId) {
    var story = null;
    for (var i = 0; i < DATA.STEWARDSHIP_STORIES.length; i++) {
      if (DATA.STEWARDSHIP_STORIES[i].id === storyId) { story = DATA.STEWARDSHIP_STORIES[i]; break; }
    }
    if (!story) return;

    var box = $('lightboxContent');
    var backdrop = $('lightboxBackdrop');
    box.innerHTML =
      '<div class="modal-beach-hero" style="height:260px">' +
        '<img src="' + story.image + '" alt="' + story.title + '" />' +
      '</div>' +
      '<span class="pill-soft-teal">' + story.tagTop + ' &bull; ' + story.tagBottom + '</span>' +
      '<h2 id="lightboxTitle">' + story.title + '</h2>' +
      '<p><strong>' + story.location + '</strong> &mdash; ' + story.stat + '</p>' +
      '<p>' + story.fullStory + '</p>' +
      '<p style="font-size:0.85rem"><strong>Stewardship Lead:</strong> ' + story.author + '</p>';

    backdrop.hidden = false;
    backdrop.setAttribute('aria-hidden', 'false');
  }

  function initGalleryEvents() {
    var filterRow = $('galleryFilterRow');
    if (filterRow) {
      filterRow.addEventListener('click', function (e) {
        var chip = e.target.closest('[data-gfilter]');
        if (!chip) return;
        state.galleryFilter = chip.getAttribute('data-gfilter');
        var allChips = filterRow.querySelectorAll('.filter-chip');
        for (var i = 0; i < allChips.length; i++) {
          allChips[i].classList.toggle('is-active', allChips[i] === chip);
        }
        renderGallery();
      });
    }

    var searchInput = $('gallerySearchInput');
    if (searchInput) {
      searchInput.addEventListener('input', function () {
        state.gallerySearch = this.value;
        renderGallery();
      });
    }

    var sortSelect = $('gallerySortSelect');
    if (sortSelect) {
      sortSelect.addEventListener('change', function () {
        state.gallerySort = this.value;
        renderGallery();
      });
    }

    if ($('galleryBentoBtn')) {
      $('galleryBentoBtn').addEventListener('click', function () {
        state.galleryLayout = 'bento';
        this.classList.add('is-active');
        $('galleryGridBtn').classList.remove('is-active');
        renderGallery();
      });
    }
    if ($('galleryGridBtn')) {
      $('galleryGridBtn').addEventListener('click', function () {
        state.galleryLayout = 'grid';
        this.classList.add('is-active');
        $('galleryBentoBtn').classList.remove('is-active');
        renderGallery();
      });
    }

    if ($('exportGalleryRollBtn')) {
      $('exportGalleryRollBtn').addEventListener('click', function () {
        EXPORTER.exportCoastalGuide({ scope: 'all', format: 'pdf' });
        showToast('Exported 4K Archival Roll Dossier (PDF).');
      });
    }

    document.addEventListener('click', function (e) {
      var likeBtn = e.target.closest('[data-like-shot]');
      if (likeBtn) {
        e.stopPropagation();
        var sId = likeBtn.getAttribute('data-like-shot');
        state.likedIds[sId] = !state.likedIds[sId];
        renderGallery();
        return;
      }

      var lbTarget = e.target.closest('[data-open-lightbox]');
      if (lbTarget) {
        openLightbox(lbTarget.getAttribute('data-open-lightbox'));
        return;
      }

      var vigTarget = e.target.closest('[data-open-vignette]');
      if (vigTarget) {
        openVignette(vigTarget.getAttribute('data-open-vignette'));
      }
    });

    // Drag & Drop Archival Photo Upload
    var dropzone = $('archivalDropzone');
    var fileInput = $('archivalFileInput');
    var uploadBtn = $('triggerUploadBtn');

    function showUploadFeedback(isError, htmlContent) {
      var preview = $('uploadPreviewBox');
      if (!preview) return;
      preview.hidden = false;
      preview.classList.toggle('is-error', isError);
      preview.classList.toggle('is-success', !isError);
      preview.innerHTML = htmlContent;
    }

    function handleFiles(files) {
      if (!files || !files.length) return;
      var file = files[0];
      var allowedMime = ['image/jpeg', 'image/png', 'image/webp'];
      var allowedExt = /\.(jpe?g|png|webp)$/i;
      var maxBytes = 10 * 1024 * 1024; // 10 MB

      if (!file.type || allowedMime.indexOf(file.type.toLowerCase()) === -1 || !allowedExt.test(file.name || '')) {
        showUploadFeedback(true, '<strong>Invalid file format:</strong> Only JPEG, PNG, or WEBP images are accepted.');
        showToast('Please select a valid image file (JPEG, PNG, or WEBP).');
        if (fileInput) fileInput.value = '';
        return;
      }

      if (!file.size || file.size > maxBytes) {
        showUploadFeedback(true, '<strong>File size error:</strong> Image must be between 1 KB and 10 MB.');
        showToast('Image exceeds the 10 MB archival upload limit.');
        if (fileInput) fileInput.value = '';
        return;
      }

      var reader = new FileReader();
      reader.onerror = function () {
        showUploadFeedback(true, '<strong>Read error:</strong> Could not read the selected image file.');
        showToast('Failed to read selected image file.');
      };
      reader.onload = function (evt) {
        var dataUrl = evt.target.result;
        var probe = new Image();
        probe.onerror = function () {
          showUploadFeedback(true, '<strong>Corrupted image:</strong> File could not be decoded as a valid photo.');
          showToast('Uploaded file is not a valid decodable image.');
        };
        probe.onload = function () {
          if (probe.naturalWidth < 320 || probe.naturalHeight < 200) {
            showUploadFeedback(
              true,
              '<strong>Resolution too low (' + probe.naturalWidth + '&times;' + probe.naturalHeight + '):</strong> Minimum 320&times;200 px required.'
            );
            showToast('Image resolution must be at least 320x200 pixels.');
            return;
          }

          var sizeKb = Math.round(file.size / 1024);
          var safeName = escapeHtml(file.name);
          showUploadFeedback(
            false,
            '<img src="' + dataUrl + '" alt="Uploaded shoreline preview" />' +
            '<div><strong>' + safeName + '</strong> (' + probe.naturalWidth + '&times;' + probe.naturalHeight + ' px, ' + sizeKb + ' KB) verified &amp; added to live gallery!</div>'
          );

          state.customUploads.unshift({
            id: 'custom-' + Date.now(),
            title: file.name.replace(/\.[^/.]+$/, '').slice(0, 80) || 'Community Shore Capture',
            zone: 'east',
            category: 'aerial',
            featured: false,
            badgeLeft: 'COMMUNITY SUBMISSION',
            badgeLocation: 'Verified Local Upload',
            badgeRight: 'HDR READY',
            likes: 1,
            clarity: 98.0,
            coords: state.geoCoordsText,
            tide: 'Live Contributor Capture',
            visibility: 'Verified (' + probe.naturalWidth + 'x' + probe.naturalHeight + ')',
            description: 'User-submitted coastal photograph validated and added directly to the archival showcase.',
            photographer: 'Community Contributor',
            image: dataUrl,
            fallbackImage: 'assets/images/hero-coast.jpg'
          });
          renderGallery();
          showToast('Photo "' + file.name + '" validated and added to the Beach Gallery!');
        };
        probe.src = dataUrl;
      };
      reader.readAsDataURL(file);
    }

    if (uploadBtn && fileInput) {
      uploadBtn.addEventListener('click', function () { fileInput.click(); });
      fileInput.addEventListener('change', function () { handleFiles(this.files); });
    }
    if (dropzone) {
      dropzone.addEventListener('dragover', function (e) { e.preventDefault(); dropzone.classList.add('is-dragover'); });
      dropzone.addEventListener('dragleave', function () { dropzone.classList.remove('is-dragover'); });
      dropzone.addEventListener('drop', function (e) {
        e.preventDefault();
        dropzone.classList.remove('is-dragover');
        handleFiles(e.dataTransfer.files);
      });
    }

    if ($('archivalStandardsBtn')) {
      $('archivalStandardsBtn').addEventListener('click', function () {
        showToast('Archival Spec: 3840x2160 UHD, DCI-P3, EXIF GPS preserved.');
      });
    }
  }

  /* --------------------------------------------------------------------------
     6. Transit & Travel Ads (Bus & Flights)
     -------------------------------------------------------------------------- */
  function renderTransitAds() {
    var grid = $('transitAdsGrid');
    if (!grid) return;

    var ads = DATA.TRANSIT_ADS.filter(function (ad) {
      return state.transitZone === 'all' || ad.zone === state.transitZone;
    });

    grid.innerHTML = '';
    for (var i = 0; i < ads.length; i++) {
      var ad = ads[i];
      var card = document.createElement('article');
      card.className = 'transit-ad-card';
      card.innerHTML =
        '<div class="transit-card-top">' +
          '<span class="transit-mode-pill ' + ad.modeClass + '">' + ad.mode.toUpperCase() + ' &bull; ' + ad.zone.toUpperCase() + ' ZONE</span>' +
          '<span class="transit-price">' + ad.price + '</span>' +
        '</div>' +
        '<div>' +
          '<div style="font-size:0.74rem;font-weight:700;color:var(--text-muted)">SPONSORED CARRIER: ' + ad.carrier + '</div>' +
          '<h3 style="margin-top:2px">' + ad.offerTitle + '</h3>' +
        '</div>' +
        '<div class="transit-route-line">' +
          '<span>' + ad.route + '</span>' +
          '<span style="color:var(--teal-primary)">' + ad.duration + '</span>' +
        '</div>' +
        '<p style="font-size:0.84rem;margin:0">' + ad.highlights + '</p>' +
        '<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-top:auto;padding-top:8px">' +
          '<span class="spec-chip">Promo: ' + ad.promoCode + '</span>' +
          '<button type="button" class="btn-primary-sm" data-claim-transit="' + ad.carrier + ' (' + ad.promoCode + ')">Check Schedule &amp; Book</button>' +
        '</div>';
      grid.appendChild(card);
    }
  }

  function initTransit() {
    var beachSel = $('estBeach');
    if (beachSel) {
      beachSel.innerHTML = '';
      for (var i = 0; i < DATA.BEACHES.length; i++) {
        var opt = document.createElement('option');
        opt.value = DATA.BEACHES[i].id;
        opt.textContent = DATA.BEACHES[i].name + ' (' + DATA.BEACHES[i].zoneTag + ')';
        beachSel.appendChild(opt);
      }
    }

    var zoneSelect = $('transitZoneFilter');
    if (zoneSelect) {
      zoneSelect.addEventListener('change', function () {
        state.transitZone = this.value;
        renderTransitAds();
      });
    }

    if ($('calculateRouteBtn')) {
      $('calculateRouteBtn').addEventListener('click', function () {
        var origin = $('estOrigin').value;
        var beachId = $('estBeach').value;
        var mode = $('estMode').value;
        var beach = DATA.BEACHES.filter(function (b) { return b.id === beachId; })[0];
        if (!beach) return;

        var baseFare = mode === 'bus' ? 42 : mode === 'combo' ? 315 : 460;
        var res = $('estimatorResult');
        res.hidden = false;
        res.innerHTML =
          '<strong>Estimated Route:</strong> ' + origin + ' &rarr; <strong>' + beach.name + '</strong> (' + beach.zoneTag + ')<br/>' +
          '<span><strong>Mode:</strong> ' + mode.toUpperCase() + ' &nbsp;|&nbsp; <strong>Estimated Starting Fare:</strong> $' + baseFare + ' USD &nbsp;|&nbsp; <strong>Last-Mile Access:</strong> ' + beach.transitSummary + '</span>';
      });
    }

    if ($('openBundlePassBtn')) {
      $('openBundlePassBtn').addEventListener('click', function () {
        showToast('BlueHorizons 28% Eco-Transit Pass code BLUEPASS26 copied for partner checkout!');
      });
    }

    document.addEventListener('click', function (e) {
      var claim = e.target.closest('[data-claim-transit]');
      if (claim) {
        var codeMatch = claim.getAttribute('data-claim-transit').match(/\(([^)]+)\)/);
        if (codeMatch && $('tkPromo')) {
          state.activePromoCode = codeMatch[1];
          $('tkPromo').value = codeMatch[1];
        }
        navigateTo('tickets');
        updateFarePreview();
        showToast('Promo code applied! Complete your ticket booking below.');
      }
    });
  }

  /* --------------------------------------------------------------------------
     6B. Book Tickets & Digital E-Ticket Boarding Pass System
     -------------------------------------------------------------------------- */
  var PROMO_DISCOUNTS = {
    BLUEPASS26: 0.28,
    SILICA2026: 0.20,
    NORTHWAVE26: 0.15,
    ECOBUS15: 0.15,
    COASTPASS: 0.15,
    ISLANDLINK: 0.12,
    GRANITE10: 0.10
  };

  function populateTicketBeaches(zoneFilter, selectedBeachId) {
    var sel = $('tkBeach');
    if (!sel) return;
    var filtered = DATA.BEACHES.filter(function (b) {
      return zoneFilter === 'all' || b.zone === zoneFilter;
    });
    sel.innerHTML = '';
    for (var i = 0; i < filtered.length; i++) {
      var opt = document.createElement('option');
      opt.value = filtered[i].id;
      opt.textContent = filtered[i].name + ' (' + filtered[i].zoneTag + ' • $' + filtered[i].ticketPriceUsd + ')';
      sel.appendChild(opt);
    }
    if (selectedBeachId) {
      sel.value = selectedBeachId;
    }
  }

  function bookForBeach(beachId) {
    var beach = findBeachById(beachId);
    if (!beach) return;
    var modals = ['beachModalBackdrop', 'lightboxBackdrop', 'videoModalBackdrop', 'downloadModalBackdrop'];
    for (var i = 0; i < modals.length; i++) {
      var m = $(modals[i]);
      if (m) { m.hidden = true; m.setAttribute('aria-hidden', 'true'); }
    }
    stopVideoMedia();
    if ($('tkZone')) $('tkZone').value = beach.zone;
    populateTicketBeaches(beach.zone, beach.id);
    updateFarePreview();
    navigateTo('tickets');
    showToast('Selected ' + beach.name + ' for ticket booking.');
  }

  function computeTicketPricing() {
    var beach = findBeachById($('tkBeach') ? $('tkBeach').value : '');
    if (!beach) beach = DATA.BEACHES[0];
    var pkgId = $('tkPackage') ? $('tkPackage').value : 'eco-entry';
    var pkg = DATA.TICKET_PACKAGES.filter(function (p) { return p.id === pkgId; })[0] || DATA.TICKET_PACKAGES[0];
    var rawAdults = parseInt(($('tkAdults') && $('tkAdults').value) || '1', 10);
    var rawChildren = parseInt(($('tkChildren') && $('tkChildren').value) || '0', 10);
    var adults = isNaN(rawAdults) ? 1 : Math.min(12, Math.max(1, rawAdults));
    var children = isNaN(rawChildren) ? 0 : Math.min(10, Math.max(0, rawChildren));

    var perAdult = Math.round(beach.ticketPriceUsd * pkg.multiplier + pkg.addOnUsd);
    var perChild = Math.round(perAdult * 0.5);
    var subtotal = perAdult * adults + perChild * children;
    var code = (state.activePromoCode || '').trim().toUpperCase();
    var discountRate = PROMO_DISCOUNTS[code] || 0;
    var discountAmt = Math.round(subtotal * discountRate);
    var total = Math.max(0, subtotal - discountAmt);

    return {
      beach: beach,
      pkg: pkg,
      adults: adults,
      children: children,
      perAdult: perAdult,
      perChild: perChild,
      subtotal: subtotal,
      promoCode: discountRate > 0 ? code : '',
      discountRate: discountRate,
      discountAmt: discountAmt,
      total: total
    };
  }

  function updateFarePreview() {
    var calc = computeTicketPricing();
    var preview = $('tkBeachPreview');
    var lines = $('tkFareLines');
    if (!preview || !lines) return;

    preview.innerHTML =
      '<img src="' + calc.beach.image + '" alt="' + calc.beach.name + '" onerror="this.onerror=null;this.src=\'' + calc.beach.fallbackImage + '\'" />' +
      '<div>' +
        '<div style="font-size:0.68rem;font-weight:800;color:var(--teal-primary)">' + calc.beach.zoneTag + ' &bull; ' + calc.pkg.badge + '</div>' +
        '<strong style="font-size:0.96rem">' + calc.beach.name + '</strong>' +
        '<div style="font-size:0.78rem;color:var(--text-secondary)">' + calc.pkg.perks + '</div>' +
      '</div>';

    lines.innerHTML =
      '<div class="fare-line"><span>Adults (' + calc.adults + ' &times; $' + calc.perAdult + ')</span><strong>$' + (calc.adults * calc.perAdult) + '</strong></div>' +
      (calc.children > 0 ? '<div class="fare-line"><span>Children (' + calc.children + ' &times; $' + calc.perChild + ')</span><strong>$' + (calc.children * calc.perChild) + '</strong></div>' : '') +
      '<div class="fare-line"><span>Marine Sanctuary &amp; Eco-Levy</span><strong>Included</strong></div>' +
      (calc.discountAmt > 0 ? '<div class="fare-line is-discount"><span>Promo ' + calc.promoCode + ' (-' + Math.round(calc.discountRate * 100) + '%)</span><strong>-$' + calc.discountAmt + '</strong></div>' : '') +
      '<div class="fare-total-row"><span>Total Payable</span><span>$' + calc.total + ' USD</span></div>';
  }

  function renderEticketPass(ticket) {
    var card = $('latestEticketCard');
    if (!card) return;
    card.hidden = false;
    card.innerHTML =
      '<div class="eticket-header">' +
        '<div>' +
          '<div style="font-size:0.68rem;color:#5eead4;font-weight:800;letter-spacing:0.08em">BEAUTYOFBEACHES E-BOARDING PASS</div>' +
          '<strong style="font-size:1.1rem">' + escapeHtml(ticket.beachName) + ' (' + escapeHtml(ticket.zoneTag) + ')</strong>' +
        '</div>' +
        '<span class="eticket-id">' + escapeHtml(ticket.id) + '</span>' +
      '</div>' +
      '<div class="eticket-body">' +
        '<div class="eticket-meta-grid">' +
          '<div><span>Lead Traveler</span><strong>' + escapeHtml(ticket.passenger) + '</strong></div>' +
          '<div><span>Travel Date</span><strong>' + escapeHtml(ticket.date) + '</strong></div>' +
          '<div><span>Package</span><strong>' + escapeHtml(ticket.packageName) + '</strong></div>' +
          '<div><span>Guests</span><strong>' + ticket.adults + ' Adult(s)' + (ticket.children ? ', ' + ticket.children + ' Child' : '') + '</strong></div>' +
          '<div><span>Departure Hub</span><strong>' + escapeHtml(ticket.hub) + '</strong></div>' +
          '<div><span>Total Paid</span><strong>$' + ticket.total + ' USD</strong></div>' +
        '</div>' +
        '<div class="eticket-qr-box" aria-label="Verified Ticket QR">' +
          '<svg viewBox="0 0 36 36" fill="#0b2630">' +
            '<rect x="2" y="2" width="10" height="10" rx="1.5"/><rect x="4" y="4" width="6" height="6" fill="#fff"/><rect x="5.5" y="5.5" width="3" height="3"/>' +
            '<rect x="24" y="2" width="10" height="10" rx="1.5"/><rect x="26" y="4" width="6" height="6" fill="#fff"/><rect x="27.5" y="5.5" width="3" height="3"/>' +
            '<rect x="2" y="24" width="10" height="10" rx="1.5"/><rect x="4" y="26" width="6" height="6" fill="#fff"/><rect x="5.5" y="27.5" width="3" height="3"/>' +
            '<rect x="15" y="4" width="3" height="3"/><rect x="19" y="8" width="3" height="3"/><rect x="15" y="14" width="6" height="6" fill="#0e7480"/>' +
            '<rect x="24" y="16" width="4" height="4"/><rect x="15" y="24" width="4" height="4"/><rect x="24" y="24" width="8" height="4"/><rect x="26" y="30" width="6" height="4"/>' +
          '</svg>' +
        '</div>' +
      '</div>' +
      '<div class="eticket-actions">' +
        '<button type="button" class="btn-primary-sm" data-dl-beach="' + escapeHtml(ticket.beachId) + '" data-dl-fmt="pdf">Download Pass &amp; Beach Guide (PDF)</button>' +
        '<button type="button" class="btn-outline-sm" onclick="window.print()">Print Pass</button>' +
      '</div>';
  }

  function loadBookedTickets() {
    try {
      var raw = localStorage.getItem('bob_booked_tickets');
      if (raw) state.bookedTickets = JSON.parse(raw);
    } catch (e) { state.bookedTickets = []; }
  }

  function renderBookedTickets() {
    var grid = $('bookedTicketsGrid');
    var countEl = $('bookedTicketsCount');
    if (countEl) {
      countEl.textContent = state.bookedTickets.length + ' Pass' + (state.bookedTickets.length === 1 ? '' : 'es');
    }
    if (!grid) return;
    if (!state.bookedTickets.length) {
      grid.innerHTML = '<div class="panel-card" style="grid-column:1/-1;text-align:center;">No shoreline tickets booked yet. Use the form above to reserve your eco-pass or transit bundle!</div>';
      return;
    }

    grid.innerHTML = '';
    for (var i = 0; i < state.bookedTickets.length; i++) {
      var t = state.bookedTickets[i];
      var card = document.createElement('article');
      card.className = 'booked-pass-item';
      card.innerHTML =
        '<div style="display:flex;justify-content:space-between;align-items:center">' +
          '<span class="pill-soft-teal" style="margin:0">' + escapeHtml(t.zoneTag) + '</span>' +
          '<strong style="font-family:monospace;font-size:0.78rem;color:var(--teal-primary)">' + escapeHtml(t.id) + '</strong>' +
        '</div>' +
        '<h4 style="margin:4px 0 0">' + escapeHtml(t.beachName) + '</h4>' +
        '<div style="font-size:0.8rem;color:var(--text-secondary)">' + escapeHtml(t.packageName) + ' &bull; ' + escapeHtml(t.date) + '</div>' +
        '<div style="font-size:0.8rem"><strong>Traveler:</strong> ' + escapeHtml(t.passenger) + ' &bull; <strong>Total:</strong> $' + t.total + ' USD</div>' +
        '<div style="display:flex;gap:8px;margin-top:6px">' +
          '<button type="button" class="btn-outline-sm" data-view-ticket="' + escapeHtml(t.id) + '">View Pass</button>' +
          '<button type="button" class="btn-outline-sm" data-cancel-ticket="' + escapeHtml(t.id) + '">Cancel</button>' +
        '</div>';
      grid.appendChild(card);
    }
  }

  function initTicketBooking() {
    loadBookedTickets();
    populateTicketBeaches('all');

    var pkgSel = $('tkPackage');
    if (pkgSel) {
      pkgSel.innerHTML = '';
      for (var i = 0; i < DATA.TICKET_PACKAGES.length; i++) {
        var p = DATA.TICKET_PACKAGES[i];
        var opt = document.createElement('option');
        opt.value = p.id;
        opt.textContent = p.name + (p.addOnUsd > 0 ? ' (+$' + p.addOnUsd + ')' : ' (Base Rate)');
        pkgSel.appendChild(opt);
      }
    }

    var dateInput = $('tkDate');
    if (dateInput) {
      dateInput.min = getLocalDateIso(0);
      dateInput.max = getLocalDateIso(730);
      if (!dateInput.value) {
        dateInput.value = getLocalDateIso(1);
      }
    }

    function setPromoHint(text, isSuccess) {
      var promoInput = $('tkPromo');
      if (!promoInput) return;
      var wrap = promoInput.closest('.form-field');
      if (!wrap) return;
      var hint = wrap.querySelector('.field-hint');
      if (!text) {
        if (hint) hint.remove();
        return;
      }
      if (!hint) {
        hint = document.createElement('div');
        wrap.appendChild(hint);
      }
      hint.className = 'field-hint' + (isSuccess ? ' is-success' : '');
      hint.textContent = text;
    }

    var ticketValidators = {
      tkBeach: function (v) {
        return findBeachById(v) ? '' : 'Select a valid destination beach.';
      },
      tkPackage: function (v) {
        var found = DATA.TICKET_PACKAGES.some(function (p) { return p.id === v; });
        return found ? '' : 'Select a valid ticket or transit package.';
      },
      tkDate: function (v) {
        return VALIDATOR.validateTravelDate(v);
      },
      tkAdults: function (v) {
        var err = VALIDATOR.validateIntRange(v, 1, 12, 'Adults');
        if (err) return err;
        var chRaw = ($('tkChildren') && $('tkChildren').value) || '0';
        if (/^\d+$/.test(chRaw.trim())) {
          var totalGuests = parseInt(v, 10) + parseInt(chRaw, 10);
          if (totalGuests > 16) return 'Eco-permit limit is 16 guests total per booking.';
        }
        return '';
      },
      tkChildren: function (v) {
        var err = VALIDATOR.validateIntRange(v, 0, 10, 'Children');
        if (err) return err;
        var adRaw = ($('tkAdults') && $('tkAdults').value) || '1';
        if (/^\d+$/.test(adRaw.trim())) {
          var totalGuests = parseInt(adRaw, 10) + parseInt(v, 10);
          if (totalGuests > 16) return 'Eco-permit limit is 16 guests total per booking.';
        }
        return '';
      },
      tkName: function (v) {
        return VALIDATOR.validateName(v, 'Lead traveler name');
      },
      tkEmail: function (v) {
        return VALIDATOR.validateEmail(v);
      },
      tkPhone: function (v) {
        return VALIDATOR.validatePhone(v);
      },
      tkPromo: function (v) {
        var code = (v || '').trim().toUpperCase();
        if (!code) return '';
        if (!/^[A-Z0-9]{4,20}$/.test(code)) {
          return 'Promo code must be 4-20 letters or numbers.';
        }
        if (!PROMO_DISCOUNTS[code]) {
          return 'Unrecognized code. Try BLUEPASS26, SILICA2026, or NORTHWAVE26.';
        }
        return '';
      }
    };

    var tkForm = $('ticketBookingForm');
    attachValidatorMap(tkForm, ticketValidators);

    if ($('tkZone')) {
      $('tkZone').addEventListener('change', function () {
        populateTicketBeaches(this.value);
        updateFarePreview();
      });
    }
    ['tkBeach', 'tkPackage', 'tkAdults', 'tkChildren'].forEach(function (id) {
      var el = $(id);
      if (el) el.addEventListener('change', updateFarePreview);
      if (el) el.addEventListener('input', updateFarePreview);
    });

    if ($('tkAdults') && $('tkChildren')) {
      var syncGuestCap = function () {
        if ($('tkAdults').dataset.touched === 'true' || (tkForm && tkForm.dataset.submitted === 'true')) {
          setFieldValidation($('tkAdults'), ticketValidators.tkAdults($('tkAdults').value));
        }
        if ($('tkChildren').dataset.touched === 'true' || (tkForm && tkForm.dataset.submitted === 'true')) {
          setFieldValidation($('tkChildren'), ticketValidators.tkChildren($('tkChildren').value));
        }
      };
      $('tkAdults').addEventListener('input', syncGuestCap);
      $('tkChildren').addEventListener('input', syncGuestCap);
    }

    if ($('applyPromoBtn')) {
      $('applyPromoBtn').addEventListener('click', function () {
        var promoInput = $('tkPromo');
        var code = ((promoInput && promoInput.value) || '').trim().toUpperCase();
        if (promoInput) promoInput.value = code;

        if (!code) {
          state.activePromoCode = '';
          setFieldValidation(promoInput, '');
          setPromoHint('', false);
          updateFarePreview();
          showToast('Promo code cleared.');
          return;
        }

        var promoErr = ticketValidators.tkPromo(code);
        if (promoErr) {
          state.activePromoCode = '';
          setPromoHint('', false);
          setFieldValidation(promoInput, promoErr);
          updateFarePreview();
          showToast(promoErr);
          return;
        }

        state.activePromoCode = code;
        setFieldValidation(promoInput, '');
        var pct = Math.round(PROMO_DISCOUNTS[code] * 100);
        setPromoHint('Applied ' + code + ' (' + pct + '% conservation pass discount)', true);
        updateFarePreview();
        showToast('Promo code ' + code + ' applied (' + pct + '% off)!');
      });
    }

    if (tkForm) {
      tkForm.addEventListener('submit', function (e) {
        e.preventDefault();
        var promoInput = $('tkPromo');
        var rawPromo = ((promoInput && promoInput.value) || '').trim().toUpperCase();
        if (promoInput && rawPromo) promoInput.value = rawPromo;

        var result = runFormValidation(tkForm, ticketValidators);
        if (!result.valid) {
          showToast(result.message || 'Please fix the highlighted booking fields.');
          return;
        }

        state.activePromoCode = PROMO_DISCOUNTS[rawPromo] ? rawPromo : '';
        var name = $('tkName').value.trim().replace(/\s+/g, ' ');
        var email = $('tkEmail').value.trim();
        var phone = $('tkPhone').value.trim();
        var date = $('tkDate').value;
        var calc = computeTicketPricing();
        var ticket = {
          id: 'BOB-TKT-' + Math.floor(10000 + Math.random() * 89999),
          beachId: calc.beach.id,
          beachName: calc.beach.name,
          zoneTag: calc.beach.zoneTag,
          packageName: calc.pkg.name,
          date: date,
          adults: calc.adults,
          children: calc.children,
          hub: $('tkHub').value,
          passenger: name,
          email: email,
          phone: phone,
          total: calc.total
        };
        state.bookedTickets.unshift(ticket);
        try { localStorage.setItem('bob_booked_tickets', JSON.stringify(state.bookedTickets)); } catch (err) {}
        renderEticketPass(ticket);
        renderBookedTickets();
        showToast('Ticket ' + ticket.id + ' confirmed for ' + ticket.beachName + '!');
      });
    }

    document.addEventListener('click', function (e) {
      var viewBtn = e.target.closest('[data-view-ticket]');
      if (viewBtn) {
        var id = viewBtn.getAttribute('data-view-ticket');
        var found = state.bookedTickets.filter(function (t) { return t.id === id; })[0];
        if (found) {
          renderEticketPass(found);
          $('latestEticketCard').scrollIntoView({ behavior: 'smooth' });
        }
        return;
      }
      var cancelBtn = e.target.closest('[data-cancel-ticket]');
      if (cancelBtn) {
        var cid = cancelBtn.getAttribute('data-cancel-ticket');
        state.bookedTickets = state.bookedTickets.filter(function (t) { return t.id !== cid; });
        try { localStorage.setItem('bob_booked_tickets', JSON.stringify(state.bookedTickets)); } catch (err) {}
        renderBookedTickets();
        showToast('Cancelled booking ' + cid + '.');
      }
    });

    updateFarePreview();
    renderBookedTickets();
  }

  /* --------------------------------------------------------------------------
     7. Feedback & Queries + About Us Contact Form
     -------------------------------------------------------------------------- */
  function loadFeedback() {
    try {
      var raw = localStorage.getItem('bob_user_feedback');
      if (raw) {
        state.userFeedback = JSON.parse(raw);
        return;
      }
    } catch (e) {}
    state.userFeedback = DATA.SEED_FEEDBACK.slice();
  }

  function renderFeedbackList() {
    var listEl = $('feedbackList');
    if (!listEl) return;
    listEl.innerHTML = '';

    for (var i = 0; i < state.userFeedback.length; i++) {
      var item = state.userFeedback[i];
      var stars = '';
      for (var s = 0; s < 5; s++) {
        stars += s < item.rating ? '&#9733;' : '&#9734;';
      }
      var card = document.createElement('article');
      card.className = 'feedback-item-card';
      card.innerHTML =
        '<div class="fb-item-top"><strong>' + escapeHtml(item.name) + '</strong><span class="fb-stars">' + stars + '</span></div>' +
        '<div style="font-size:0.74rem;color:var(--teal-primary);font-weight:700;margin-bottom:6px">' + escapeHtml(item.beach) + ' &bull; ' + escapeHtml(item.zone) + ' &bull; ' + escapeHtml(item.date) + '</div>' +
        '<p style="font-size:0.83rem;margin:0">' + escapeHtml(item.comment) + '</p>';
      listEl.appendChild(card);
    }
  }

  function initForms() {
    var fbZone = $('fbZone');
    var fbBeach = $('fbBeach');
    function populateFeedbackBeaches(zoneLabel) {
      if (!fbBeach) return;
      var zKey = (zoneLabel || '').toLowerCase().split(' ')[0];
      var list = DATA.BEACHES.filter(function (b) {
        return !zKey || b.zone === zKey;
      });
      if (!list.length) list = DATA.BEACHES;
      fbBeach.innerHTML = '';
      for (var i = 0; i < list.length; i++) {
        var o = document.createElement('option');
        o.value = list[i].name;
        o.textContent = list[i].name;
        fbBeach.appendChild(o);
      }
    }

    if (fbBeach) {
      populateFeedbackBeaches(fbZone ? fbZone.value : 'North Horizon');
    }
    if (fbZone) {
      fbZone.addEventListener('change', function () {
        populateFeedbackBeaches(this.value);
      });
    }

    var starBtns = document.querySelectorAll('#starRatingInput .star-btn');
    var scoreLabel = $('starScoreLabel');
    function setStarSelection(val) {
      var safeVal = Math.min(5, Math.max(1, parseInt(val, 10) || 5));
      state.selectedRating = safeVal;
      for (var k = 0; k < starBtns.length; k++) {
        var btnStar = parseInt(starBtns[k].getAttribute('data-star'), 10);
        starBtns[k].classList.toggle('is-filled', btnStar <= safeVal);
        starBtns[k].setAttribute('aria-checked', btnStar === safeVal ? 'true' : 'false');
      }
      var labels = ['', '1.0 Poor', '2.0 Fair', '3.0 Good', '4.0 Very Good', '5.0 / 5.0 Excellent'];
      if (scoreLabel) scoreLabel.textContent = labels[safeVal];
    }

    for (var j = 0; j < starBtns.length; j++) {
      starBtns[j].addEventListener('click', function () {
        setStarSelection(this.getAttribute('data-star'));
      });
    }

    var refreshFbCount = bindCharCounter('fbComment', 'fbCommentCount', 10, 600);
    var refreshQCount = bindCharCounter('qMessage', 'qMessageCount', 10, 800);
    var refreshCMsgCount = bindCharCounter('cMsg', 'cMsgCount', 10, 800);

    var fbValidators = {
      fbName: function (v) { return VALIDATOR.validateName(v, 'Full name'); },
      fbEmail: function (v) { return VALIDATOR.validateEmail(v); },
      fbComment: function (v) { return VALIDATOR.validateMessage(v, 10, 600, 'Feedback comment'); }
    };
    var fbForm = $('feedbackForm');
    attachValidatorMap(fbForm, fbValidators);

    if (fbForm) {
      fbForm.addEventListener('submit', function (e) {
        e.preventDefault();
        var result = runFormValidation(fbForm, fbValidators);
        if (!result.valid) {
          showToast(result.message || 'Please fix the highlighted feedback fields.');
          return;
        }
        var name = $('fbName').value.trim().replace(/\s+/g, ' ');
        var comment = $('fbComment').value.trim();
        var entry = {
          id: 'fb-' + Date.now(),
          name: name,
          zone: $('fbZone').value,
          beach: $('fbBeach').value,
          rating: Math.min(5, Math.max(1, parseInt(state.selectedRating, 10) || 5)),
          date: getLocalDateIso(0),
          comment: comment
        };
        state.userFeedback.unshift(entry);
        try {
          localStorage.setItem('bob_user_feedback', JSON.stringify(state.userFeedback));
        } catch (err) {}
        renderFeedbackList();
        fbForm.reset();
        populateFeedbackBeaches(fbZone ? fbZone.value : 'North Horizon');
        setStarSelection(5);
        clearFormValidation(fbForm);
        if (refreshFbCount) refreshFbCount();
        showToast('Thank you, ' + name + '! Your beach review has been published.');
      });
    }

    var queryValidators = {
      qName: function (v) { return VALIDATOR.validateName(v, 'Your name'); },
      qEmail: function (v) { return VALIDATOR.validateEmail(v); },
      qMessage: function (v) { return VALIDATOR.validateMessage(v, 10, 800, 'Your question'); }
    };
    var qForm = $('queryForm');
    attachValidatorMap(qForm, queryValidators);

    if (qForm) {
      qForm.addEventListener('submit', function (e) {
        e.preventDefault();
        var result = runFormValidation(qForm, queryValidators);
        if (!result.valid) {
          showToast(result.message || 'Please fix the highlighted query fields.');
          return;
        }
        var qEmail = $('qEmail').value.trim();
        var ticketId = 'BOB-' + Math.floor(10000 + Math.random() * 90000);
        qForm.reset();
        clearFormValidation(qForm);
        if (refreshQCount) refreshQCount();
        showToast('Query ticket ' + ticketId + ' logged! Reply sent to ' + qEmail + '.');
      });
    }

    var contactValidators = {
      cName: function (v) { return VALIDATOR.validateName(v, 'Your name'); },
      cEmail: function (v) { return VALIDATOR.validateEmail(v); },
      cMsg: function (v) { return VALIDATOR.validateMessage(v, 10, 800, 'Message'); }
    };
    var contactForm = $('contactOrgForm');
    attachValidatorMap(contactForm, contactValidators);

    if (contactForm) {
      contactForm.addEventListener('submit', function (e) {
        e.preventDefault();
        var result = runFormValidation(contactForm, contactValidators);
        if (!result.valid) {
          showToast(result.message || 'Please fix the highlighted contact fields.');
          return;
        }
        contactForm.reset();
        clearFormValidation(contactForm);
        if (refreshCMsgCount) refreshCMsgCount();
        showToast('Message dispatched to contact@beautyofbeaches.org!');
      });
    }
  }

  /* --------------------------------------------------------------------------
     8. Interactive Site Map
     -------------------------------------------------------------------------- */
  function renderSiteMap() {
    var grid = $('sitemapGrid');
    if (!grid) return;

    var zones = ['north', 'south', 'west', 'east'];
    var html = [];

    html.push(
      '<div class="sitemap-node-card">' +
        '<h3>Primary SPA Pages</h3>' +
        '<ul class="sitemap-link-list">' +
          '<li><button type="button" class="sitemap-link-btn" data-nav="explore"><span>Explore Zones Home (24 Shores)</span><span>&rarr;</span></button></li>' +
          '<li><button type="button" class="sitemap-link-btn" data-nav="gallery"><span>4K Beach Gallery (20 Photos)</span><span>&rarr;</span></button></li>' +
          '<li><button type="button" class="sitemap-link-btn" data-nav="transit"><span>Transit &amp; Travel Ads (Bus/Flight)</span><span>&rarr;</span></button></li>' +
          '<li><button type="button" class="sitemap-link-btn" data-nav="tickets"><span>Book Tickets &amp; Eco-Passes</span><span>&rarr;</span></button></li>' +
          '<li><button type="button" class="sitemap-link-btn" data-nav="feedback"><span>Viewer Feedback &amp; Queries</span><span>&rarr;</span></button></li>' +
          '<li><button type="button" class="sitemap-link-btn" data-nav="about"><span>About Us &amp; Contact Us</span><span>&rarr;</span></button></li>' +
        '</ul>' +
      '</div>'
    );

    for (var i = 0; i < zones.length; i++) {
      var z = zones[i];
      var beaches = DATA.BEACHES.filter(function (b) { return b.zone === z; });
      var items = beaches.map(function (b) {
        return '<li><button type="button" class="sitemap-link-btn" data-open-beach="' + b.id + '"><span>' + b.name + '</span><span>' + b.rating + ' &#9733;</span></button></li>';
      }).join('');
      html.push(
        '<div class="sitemap-node-card">' +
          '<h3>' + DATA.ZONE_LABELS[z] + '</h3>' +
          '<ul class="sitemap-link-list">' +
            '<li><button type="button" class="sitemap-link-btn" data-sitemap-zone="' + z + '"><span>Filter ' + z.toUpperCase() + ' Zone Grid</span><span>View &rarr;</span></button></li>' +
            items +
          '</ul>' +
        '</div>'
      );
    }

    html.push(
      '<div class="sitemap-node-card">' +
        '<h3>Downloadable Reports &amp; Tools</h3>' +
        '<ul class="sitemap-link-list">' +
          '<li><button type="button" class="sitemap-link-btn" data-export-scope="all" data-export-fmt="pdf"><span>Full Coastal Guidebook (PDF)</span><span>PDF</span></button></li>' +
          '<li><button type="button" class="sitemap-link-btn" data-export-scope="all" data-export-fmt="doc"><span>All Zone Data Sheets (DOC)</span><span>DOC</span></button></li>' +
          '<li><button type="button" class="sitemap-link-btn" id="sitemapQueryShortcut"><span>Coastal Queries Desk</span><span>&rarr;</span></button></li>' +
        '</ul>' +
      '</div>'
    );

    grid.innerHTML = html.join('');

    grid.addEventListener('click', function (e) {
      var zBtn = e.target.closest('[data-sitemap-zone]');
      if (zBtn) {
        navigateTo('explore', { zone: zBtn.getAttribute('data-sitemap-zone') });
        return;
      }
      if (e.target.closest('#sitemapQueryShortcut')) {
        navigateTo('feedback', { scrollToQueries: true });
      }
    });
  }

  /* --------------------------------------------------------------------------
     9. Modals & Global Download Hub
     -------------------------------------------------------------------------- */
  function initModalsAndDownloads() {
    function closeAllModals() {
      stopVideoMedia();
      var modals = ['beachModalBackdrop', 'lightboxBackdrop', 'videoModalBackdrop', 'downloadModalBackdrop'];
      for (var i = 0; i < modals.length; i++) {
        var m = $(modals[i]);
        if (m) {
          m.hidden = true;
          m.setAttribute('aria-hidden', 'true');
        }
      }
    }

    if ($('closeBeachModalBtn')) $('closeBeachModalBtn').addEventListener('click', closeAllModals);
    if ($('closeLightboxBtn')) $('closeLightboxBtn').addEventListener('click', closeAllModals);
    if ($('closeVideoModalBtn')) $('closeVideoModalBtn').addEventListener('click', closeAllModals);
    if ($('closeDownloadModalBtn')) $('closeDownloadModalBtn').addEventListener('click', closeAllModals);

    document.addEventListener('click', function (e) {
      if (e.target.classList && e.target.classList.contains('modal-backdrop')) {
        closeAllModals();
      }
      var exportTrigger = e.target.closest('[data-export-scope]');
      if (exportTrigger) {
        var scope = exportTrigger.getAttribute('data-export-scope');
        var fmt = exportTrigger.getAttribute('data-export-fmt');
        EXPORTER.exportCoastalGuide({ scope: scope, format: fmt });
        showToast('Downloaded ' + scope.toUpperCase() + ' Guide (' + fmt.toUpperCase() + ').');
      }
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') closeAllModals();
    });

    function openDownloadHub() {
      var m = $('downloadModalBackdrop');
      if (m) {
        m.hidden = false;
        m.setAttribute('aria-hidden', 'false');
      }
    }

    if ($('openDownloadModalBtn')) $('openDownloadModalBtn').addEventListener('click', openDownloadHub);
    if ($('mobileDownloadBtn')) $('mobileDownloadBtn').addEventListener('click', function () { closeMobileMenu(); openDownloadHub(); });

    if ($('heroDownloadPdfBtn')) {
      $('heroDownloadPdfBtn').addEventListener('click', function () {
        EXPORTER.exportCoastalGuide({ scope: 'all', format: 'pdf' });
        showToast('Generated Full Coastal Guidebook (PDF).');
      });
    }
    if ($('heroDownloadDocBtn')) {
      $('heroDownloadDocBtn').addEventListener('click', function () {
        EXPORTER.exportCoastalGuide({ scope: 'all', format: 'doc' });
        showToast('Exported All Zone Data Sheets (DOC).');
      });
    }
    if ($('aboutDownloadPdfBtn')) {
      $('aboutDownloadPdfBtn').addEventListener('click', function () {
        EXPORTER.exportCoastalGuide({ scope: 'all', format: 'pdf' });
        showToast('Downloaded Organization & Coastal Dossier (PDF).');
      });
    }
    if ($('aboutDownloadDocBtn')) {
      $('aboutDownloadDocBtn').addEventListener('click', function () {
        EXPORTER.exportCoastalGuide({ scope: 'all', format: 'doc' });
        showToast('Downloaded Organization & Coastal Dossier (DOC).');
      });
    }
    if ($('modalZonePdfBtn')) {
      $('modalZonePdfBtn').addEventListener('click', function () {
        var z = $('modalZoneExportSelect').value;
        EXPORTER.exportCoastalGuide({ scope: z, format: 'pdf' });
        showToast('Downloaded ' + z.toUpperCase() + ' Zone PDF Guide.');
      });
    }
    if ($('modalZoneDocBtn')) {
      $('modalZoneDocBtn').addEventListener('click', function () {
        var z = $('modalZoneExportSelect').value;
        EXPORTER.exportCoastalGuide({ scope: z, format: 'doc' });
        showToast('Downloaded ' + z.toUpperCase() + ' Zone DOC Sheet.');
      });
    }
  }

  /* --------------------------------------------------------------------------
     10. Continuous Scrolling Bottom Ticker (Date, Time & HTML5 Geolocation)
     -------------------------------------------------------------------------- */
  function resolveGeolocation(manualTrigger) {
    if (!global.navigator || !global.navigator.geolocation) {
      state.geoLocationText = 'Geolocation Unsupported (Timezone Fallback)';
      state.geoCoordsText = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Global Coast';
      updateTickerMarkup();
      return;
    }

    global.navigator.geolocation.getCurrentPosition(
      function (pos) {
        var lat = pos.coords.latitude.toFixed(4);
        var lon = pos.coords.longitude.toFixed(4);
        var latDir = pos.coords.latitude >= 0 ? 'N' : 'S';
        var lonDir = pos.coords.longitude >= 0 ? 'E' : 'W';
        state.geoCoordsText = Math.abs(lat) + '° ' + latDir + ', ' + Math.abs(lon) + '° ' + lonDir;
        state.geoLocationText = 'HTML5 GPS Verified (' + state.geoCoordsText + ')';
        updateTickerMarkup();
        if (manualTrigger) {
          showToast('HTML5 Geolocation updated: ' + state.geoCoordsText);
        }

        // Optional lightweight reverse geocode when online
        if (global.fetch) {
          fetch('https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=' + lat + '&longitude=' + lon + '&localityLanguage=en')
            .then(function (r) { return r.json(); })
            .then(function (info) {
              var city = info.city || info.locality || info.principalSubdivision || '';
              var country = info.countryName || '';
              if (city || country) {
                state.geoLocationText = (city ? city + ', ' : '') + country + ' (' + state.geoCoordsText + ')';
                updateTickerMarkup();
              }
            })
            .catch(function () {});
        }
      },
      function () {
        var tz = 'Global Shoreline';
        try {
          tz = Intl.DateTimeFormat().resolvedOptions().timeZone || tz;
        } catch (e) {}
        state.geoCoordsText = tz;
        state.geoLocationText = 'Region: ' + tz + ' (Allow GPS for exact coords)';
        updateTickerMarkup();
        if (manualTrigger) {
          showToast('Location permission unavailable; displaying regional timezone.');
        }
      },
      { enableHighAccuracy: false, timeout: 6000, maximumAge: 60000 }
    );
  }

  function buildTickerMarkup() {
    var track = $('tickerMarqueeTrack');
    if (!track) return;

    var segment =
      '<div class="ticker-segment">' +
        '<span class="ticker-item"><strong>DATE:</strong> <span data-ticker-date></span></span>' +
        '<span class="ticker-sep">|</span>' +
        '<span class="ticker-item"><strong>LOCAL TIME:</strong> <span data-ticker-time></span></span>' +
        '<span class="ticker-sep">|</span>' +
        '<span class="ticker-item"><strong>YOUR LOCATION (HTML5 GEO):</strong> <span data-ticker-geo></span></span>' +
        '<span class="ticker-sep">|</span>' +
        '<span class="ticker-item"><strong>MARINE BUOY #4:</strong> Tide Rising +0.4m &bull; Wind 12kts ENE &bull; Water Clarity 98.4%</span>' +
        '<span class="ticker-sep">|</span>' +
        '<span class="ticker-item"><strong>ZONES ONLINE:</strong> North &bull; South &bull; West &bull; East (24 Sanctuaries Open)</span>' +
        '<span class="ticker-sep">|</span>' +
      '</div>';

    track.innerHTML = segment + segment;
  }

  function updateTickerMarkup() {
    var track = $('tickerMarqueeTrack');
    if (!track) return;
    if (!track.children.length) {
      buildTickerMarkup();
    }

    var now = new Date();
    var dateStr = now.toLocaleDateString('en-US', {
      weekday: 'short',
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    });
    var timeStr = now.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });
    var utcStr = now.toISOString().slice(11, 19) + ' UTC';

    var dateNodes = track.querySelectorAll('[data-ticker-date]');
    var timeNodes = track.querySelectorAll('[data-ticker-time]');
    var geoNodes = track.querySelectorAll('[data-ticker-geo]');

    for (var i = 0; i < dateNodes.length; i++) dateNodes[i].textContent = dateStr;
    for (var j = 0; j < timeNodes.length; j++) timeNodes[j].textContent = timeStr + ' (' + utcStr + ')';
    for (var k = 0; k < geoNodes.length; k++) geoNodes[k].textContent = state.geoLocationText;
  }

  function initTicker() {
    updateTickerMarkup();
    resolveGeolocation(false);
    setInterval(updateTickerMarkup, 1000);

    var locateBtn = $('quickLocateBtn');
    if (locateBtn) {
      locateBtn.addEventListener('click', function () {
        resolveGeolocation(true);
      });
    }
  }

  /* --------------------------------------------------------------------------
     Bootstrap Application
     -------------------------------------------------------------------------- */
  function init() {
    initVisitorCounter();
    initNavigation();
    initHeroCarousel();
    renderBeachCards();
    renderMapPins();
    initExploreEvents();

    renderGallery();
    renderStewardship();
    initGalleryEvents();

    renderTransitAds();
    initTransit();
    initTicketBooking();

    loadFeedback();
    renderFeedbackList();
    initForms();

    renderSiteMap();
    initModalsAndDownloads();
    initTicker();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(window);
