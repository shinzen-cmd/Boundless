(function () {
  'use strict';

  var SCREEN_META = {
    home: {
      caption: 'Home Sanctuary — Daily Rhythm Streak, Reunion Countdown, and Mood Pulse',
      dock: 'Home',
    },
    chat: {
      caption: 'Private Whisper Chat — X25519 E2EE Bubbles, Hold-to-Reveal Notes, and Voice',
      dock: 'Chat',
    },
    heartbeat: {
      caption: 'Hold Together — Live Presence Orb and Synchronized Haptic Pulse',
      dock: 'Home',
    },
    games: {
      caption: 'Couple Games — Hearts & Roses, Know Me Quiz, Alignment Deck, and Truth or Dare',
      dock: 'Home',
    },
    lovejar: {
      caption: 'Love Jar & Yearbook — Time-Locked Sealed Envelopes and Pinned Memories',
      dock: 'Memories',
    },
  };

  function initNavigation() {
    var header = document.getElementById('site-header');
    var toggle = document.getElementById('nav-toggle');
    if (!header || !toggle) return;

    toggle.addEventListener('click', function () {
      var open = header.classList.toggle('is-menu-open');
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    });

    var navLinks = header.querySelectorAll('.nav-links a');
    navLinks.forEach(function (link) {
      link.addEventListener('click', function () {
        header.classList.remove('is-menu-open');
        toggle.setAttribute('aria-expanded', 'false');
      });
    });
  }

  function initScreenSwitcher() {
    var tabs = document.querySelectorAll('[data-screen-tab]');
    var panels = document.querySelectorAll('[data-screen-panel]');
    var captionEl = document.getElementById('phone-caption');
    var dockItems = document.querySelectorAll('.phone-bottom-dock span');

    if (!tabs.length || !panels.length) return;

    function selectScreen(screenKey) {
      tabs.forEach(function (tab) {
        var active = tab.getAttribute('data-screen-tab') === screenKey;
        tab.classList.toggle('is-active', active);
        tab.setAttribute('aria-selected', active ? 'true' : 'false');
      });

      panels.forEach(function (panel) {
        var active = panel.getAttribute('data-screen-panel') === screenKey;
        panel.classList.toggle('is-active', active);
      });

      var meta = SCREEN_META[screenKey];
      if (meta && captionEl) {
        captionEl.textContent = meta.caption;
      }

      if (meta && dockItems.length) {
        dockItems.forEach(function (item) {
          item.classList.toggle('is-current', item.textContent.trim() === meta.dock);
        });
      }
    }

    tabs.forEach(function (tab) {
      tab.addEventListener('click', function () {
        var key = tab.getAttribute('data-screen-tab');
        if (key) selectScreen(key);
      });
    });
  }

  function initFaqAccordion() {
    var items = document.querySelectorAll('.faq-item');
    if (!items.length) return;

    items.forEach(function (item) {
      var trigger = item.querySelector('.faq-trigger');
      if (!trigger) return;

      trigger.addEventListener('click', function () {
        var isOpen = item.classList.contains('is-open');
        items.forEach(function (other) {
          other.classList.remove('is-open');
          var otherBtn = other.querySelector('.faq-trigger');
          if (otherBtn) otherBtn.setAttribute('aria-expanded', 'false');
        });

        if (!isOpen) {
          item.classList.add('is-open');
          trigger.setAttribute('aria-expanded', 'true');
        }
      });
    });
  }

  function initWaitlistModal() {
    var modal = document.getElementById('waitlist-modal');
    var closeBtn = document.getElementById('waitlist-close');
    var form = document.getElementById('waitlist-form');
    var emailInput = document.getElementById('waitlist-email');
    var platformSelect = document.getElementById('waitlist-platform');
    var statusEl = document.getElementById('waitlist-status');
    var triggers = document.querySelectorAll('[data-open-waitlist]');

    if (!modal || !form || !emailInput || !statusEl) return;

    function openModal(platform) {
      if (platform && platformSelect) {
        platformSelect.value = platform;
      }
      statusEl.className = 'form-status';
      statusEl.textContent = '';
      modal.classList.add('is-open');
      setTimeout(function () {
        emailInput.focus();
      }, 40);
    }

    function closeModal() {
      modal.classList.remove('is-open');
    }

    triggers.forEach(function (btn) {
      btn.addEventListener('click', function () {
        openModal(btn.getAttribute('data-open-waitlist') || 'ios');
      });
    });

    if (closeBtn) {
      closeBtn.addEventListener('click', closeModal);
    }

    modal.addEventListener('click', function (event) {
      if (event.target === modal) {
        closeModal();
      }
    });

    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && modal.classList.contains('is-open')) {
        closeModal();
      }
    });

    form.addEventListener('submit', function (event) {
      event.preventDefault();
      var email = emailInput.value.trim();
      var platform = platformSelect ? platformSelect.value : 'ios';
      var validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

      if (!validEmail) {
        statusEl.className = 'form-status is-visible form-status--error';
        statusEl.textContent = 'Please enter a valid email address so we can send your invite note.';
        emailInput.focus();
        return;
      }

      try {
        window.localStorage.setItem(
          'boundless_waitlist_request',
          JSON.stringify({
            email: email,
            platform: platform,
            savedAt: new Date().toISOString(),
          })
        );
      } catch (_storageErr) {
        // Private browsing modes may block storage; confirmation still succeeds cleanly.
      }

      statusEl.className = 'form-status is-visible form-status--success';
      statusEl.textContent =
        'Thank you. Your ' +
        (platform === 'both' ? 'iOS & Android' : platform.toUpperCase()) +
        ' invite note for ' +
        email +
        ' has been recorded. You can also reach support@boundlessapp.co anytime.';
      form.reset();
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    initNavigation();
    initScreenSwitcher();
    initFaqAccordion();
    initWaitlistModal();
  });
})();
