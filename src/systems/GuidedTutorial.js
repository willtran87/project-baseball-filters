/**
 * GuidedTutorial — Structured first-game onboarding with guided objectives.
 *
 * Shows a persistent objective banner for the first 5 game days,
 * guiding the player through core mechanics one step at a time.
 * Highlights relevant HUD buttons with a pulsing glow.
 * Skips entirely for returning players (isFirstGame === false).
 */

const STEPS = [
  {
    id: 'install_filter',
    day: 1,
    title: 'Install Your First Filter',
    text: 'Open the Shop (S) and buy a filter, then click a vent slot to install it.',
    completionEvent: 'filter:added',
    highlightButton: 'shop',
  },
  {
    id: 'check_health',
    day: 2,
    title: 'Monitor Domain Health',
    text: 'Watch the domain health bars in the bottom HUD. Keep all 4 domains above 50%.',
    completionEvent: 'game:newDay',
    highlightButton: null,
  },
  {
    id: 'hire_staff',
    day: 3,
    title: 'Hire Your First Staff Member',
    text: 'Open the Crew panel (H) and hire a staff member to help maintain filters.',
    completionEvent: 'staff:hired',
    highlightButton: 'staff',
  },
  {
    id: 'repair_filter',
    day: 4,
    title: 'Repair a Filter',
    text: 'Click on a degraded filter and press Repair, or press E while hovering over one.',
    completionEvent: 'filter:repaired',
    highlightButton: null,
  },
  {
    id: 'accept_contract',
    day: 5,
    title: 'Accept a Contract',
    text: 'Open Contracts (C) and accept a sponsor deal for bonus income.',
    completionEvent: 'contract:accepted',
    highlightButton: 'contracts',
  },
];

// Map highlightButton keys to HUD panel dataset names
const BUTTON_PANEL_MAP = {
  shop: null,       // shop button is in top bar, handled separately
  staff: 'Staff',
  contracts: 'Contracts',
};

export class GuidedTutorial {
  constructor(container, state, eventBus) {
    this._container = container;
    this._state = state;
    this._eventBus = eventBus;
    this._currentStep = state?.tutorialStep ?? 0;
    this._bannerEl = null;
    this._highlightedEl = null;
    this._stepUnsubs = [];
    this._timers = new Set();
    this._flashing = false;

    // Re-sync on save/load
    this._stateLoadedUnsub = this._eventBus?.on?.('state:loaded', () => this._onStateLoaded()) ?? null;

    if (!state?.isFirstGame) return;
    if (this._currentStep >= STEPS.length) return;

    this._init();
  }

  _init() {
    this._injectStyles();
    this._createBanner();
    this._showCurrentStep();
    this._bindEvents();
  }

  _setTimeout(fn, ms) {
    const id = setTimeout(() => {
      this._timers.delete(id);
      fn();
    }, ms);
    this._timers.add(id);
    return id;
  }

  _clearTimers() {
    for (const id of this._timers) {
      clearTimeout(id);
    }
    this._timers.clear();
    this._flashing = false;
  }

  _unbindEvents() {
    for (const unsub of this._stepUnsubs) {
      if (typeof unsub === 'function') unsub();
    }
    this._stepUnsubs = [];
  }

  destroy() {
    this._clearTimers();
    this._unbindEvents();
    if (typeof this._stateLoadedUnsub === 'function') {
      this._stateLoadedUnsub();
      this._stateLoadedUnsub = null;
    }
    this._clearHighlight();
    if (this._bannerEl) {
      this._bannerEl.remove?.();
      this._bannerEl = null;
    }
  }

  _onStateLoaded() {
    this._clearTimers();
    this._currentStep = this._state?.tutorialStep ?? 0;
    this._clearHighlight();

    // Tutorial already completed in loaded save — remove banner and listeners
    if (!this._state?.isFirstGame || this._currentStep >= STEPS.length) {
      this._unbindEvents();
      if (this._bannerEl) {
        this._bannerEl.remove?.();
        this._bannerEl = null;
      }
      return;
    }

    // Tutorial should be active in loaded save
    if (!this._bannerEl) {
      this._init();
    } else {
      this._bindEvents();
      this._showCurrentStep();
    }
  }

  _injectStyles() {
    if (typeof document === 'undefined' || !document.head) return;
    if (document.getElementById('guided-tutorial-style')) return;
    const style = document.createElement('style');
    style.id = 'guided-tutorial-style';
    style.textContent = `
      @keyframes tutorial-pulse {
        0%, 100% { box-shadow: 0 0 4px rgba(255,236,39,0.3); }
        50% { box-shadow: 0 0 10px rgba(255,236,39,0.8), 0 0 4px rgba(255,163,0,0.5); }
      }
      .tutorial-highlight {
        animation: tutorial-pulse 1.2s ease-in-out infinite !important;
        border-color: #ffec27 !important;
      }
      #guided-tutorial-banner {
        cursor: pointer;
        transition: opacity 0.3s ease, background 0.2s ease;
      }
      #guided-tutorial-banner:hover {
        background: rgba(20,20,10,0.92) !important;
      }
    `;
    document.head.appendChild(style);
  }

  _createBanner() {
    if (typeof document === 'undefined' || !this._container) return;
    if (this._bannerEl) {
      this._bannerEl.remove?.();
      this._bannerEl = null;
    }
    this._bannerEl = document.createElement('div');
    this._bannerEl.id = 'guided-tutorial-banner';
    this._bannerEl.style.cssText = `
      position: absolute; top: 20px; left: 50%; transform: translateX(-50%);
      background: rgba(0,0,0,0.85); border: 1px solid #1a2a4a; border-radius: 3px;
      padding: 6px 16px; font: 10px monospace; color: #d0d0e0; z-index: 45;
      text-align: center; pointer-events: auto;
      transition: opacity 0.3s ease;
    `;
    this._bannerEl.addEventListener('click', (e) => {
      if (e?.target?.closest?.('[data-tutorial-next]')) {
        this._advanceStep();
        return;
      }
      if (e?.target?.closest?.('[data-tutorial-skip]')) {
        this._completeTutorial();
        return;
      }
      // Click anywhere else on the banner to dismiss/advance
      this._advanceStep();
    });
    this._container.appendChild?.(this._bannerEl);
  }

  _showCurrentStep() {
    if (this._currentStep >= STEPS.length) {
      this._completeTutorial();
      return;
    }

    const step = STEPS[this._currentStep];
    if (!step) return;

    if (this._bannerEl) {
      if (this._bannerEl.style) {
        this._bannerEl.style.opacity = '1';
        this._bannerEl.style.borderColor = '#1a2a4a';
      }
      const isLast = this._currentStep >= STEPS.length - 1;
      this._bannerEl.innerHTML = `
        <div style="color:#ffec27;font-size:11px;margin-bottom:3px;letter-spacing:1px">${step.title}</div>
        <div style="color:#c0c0d0;font-size:9px;line-height:1.4">${step.text} <span style="color:#555;font-size:8px">(click to dismiss)</span></div>
        <div style="display:flex;justify-content:center;align-items:center;gap:12px;margin-top:5px">
          <span data-tutorial-skip style="
            cursor:pointer;font-size:8px;color:#666;padding:2px 6px;
          ">Skip tutorial</span>
          <span style="color:#444">|</span>
          <span style="color:#666;font-size:8px">Step ${this._currentStep + 1}/${STEPS.length}</span>
          <span data-tutorial-next style="
            cursor:pointer;font-size:9px;color:#ffec27;padding:2px 8px;
            border:1px solid #ffec2744;border-radius:2px;
            background:rgba(255,236,39,0.08);
          ">${isLast ? 'Finish' : 'Next \u25b6'}</span>
        </div>
      `;
    }

    this._applyHighlight(step.highlightButton);
  }

  _applyHighlight(buttonKey) {
    this._clearHighlight();
    if (!buttonKey || !this._container?.querySelector) return;

    // Find the button element in the HUD
    let el = null;
    if (buttonKey === 'shop') {
      el = this._container.querySelector('[data-shop]');
    } else {
      const panelName = BUTTON_PANEL_MAP[buttonKey];
      if (panelName) {
        el = this._container.querySelector(`[data-panel="${panelName}"]`);
      }
    }

    if (el?.classList) {
      el.classList.add('tutorial-highlight');
      this._highlightedEl = el;
    }
  }

  _clearHighlight() {
    if (this._highlightedEl?.classList) {
      this._highlightedEl.classList.remove('tutorial-highlight');
    }
    this._highlightedEl = null;
  }

  _bindEvents() {
    // Deduplicate: unsubscribe any prior step listeners before binding
    this._unbindEvents();
    if (!this._eventBus?.on) return;

    const events = new Set(STEPS.map(s => s.completionEvent));
    for (const evt of events) {
      const unsub = this._eventBus.on(evt, () => this._checkCompletion(evt));
      if (typeof unsub === 'function') {
        this._stepUnsubs.push(unsub);
      }
    }
  }

  _advanceStep() {
    if (this._flashing) return;
    this._showCompletionFlash(() => {
      this._currentStep++;
      if (this._state) this._state.tutorialStep = this._currentStep;
      this._showCurrentStep();
    });
  }

  _checkCompletion(eventName) {
    if (!this._state?.isFirstGame) return;
    if (this._flashing) return;
    if (this._currentStep >= STEPS.length) return;

    const step = STEPS[this._currentStep];
    if (!step || step.completionEvent !== eventName) return;

    // Show brief completion flash
    this._showCompletionFlash(() => {
      this._currentStep++;
      if (this._state) this._state.tutorialStep = this._currentStep;
      this._showCurrentStep();
    });
  }

  _showCompletionFlash(onDone) {
    this._clearHighlight();
    if (!this._bannerEl) {
      onDone();
      return;
    }

    this._flashing = true;
    const banner = this._bannerEl;
    if (banner.style) banner.style.borderColor = '#00e436';
    banner.innerHTML = `
      <div style="color:#00e436;font-size:11px;letter-spacing:1px">Got it!</div>
    `;

    this._setTimeout(() => {
      this._flashing = false;
      if (this._bannerEl !== banner) return;
      if (banner.style) banner.style.borderColor = '#1a2a4a';
      onDone();
    }, 800);
  }

  _completeTutorial() {
    this._clearTimers();
    this._unbindEvents();
    this._clearHighlight();
    if (this._state) {
      this._state.isFirstGame = false;
      this._state.tutorialStep = STEPS.length;
    }

    if (this._bannerEl) {
      const banner = this._bannerEl;
      if (banner.style) {
        banner.style.borderColor = '#00e436';
        banner.style.pointerEvents = 'none';
      }
      banner.innerHTML = `
        <div style="color:#00e436;font-size:11px;letter-spacing:1px">Tutorial complete! You're ready to manage the stadium.</div>
      `;

      this._setTimeout(() => {
        if (this._bannerEl !== banner) return;
        if (banner.style) banner.style.opacity = '0';
        this._setTimeout(() => {
          if (this._bannerEl === banner) {
            banner.remove?.();
            this._bannerEl = null;
          }
        }, 400);
      }, 3000);
    }
  }
}
