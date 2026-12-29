/**
 * Phase 2 Stability Regression Tests (BF-01 through BF-08)
 *
 * Verifies fixes for:
 *   BF-01: Shop._render() click-listener stacking & multi-purchase charges
 *   BF-02: 60Hz system:cascade instant Game Over (cooldown-gated)
 *   BF-03: Impossible 80-day Stadium of the Year win condition
 *   BF-04: Championship prep day skip, save/load serialization, & 5 dead challenge modifiers
 *   BF-05: Pipe Connect unsolvable boards, hardcoded $150 skip cost, & skip/fail repair wiring
 *   BF-06: Free-reward / negative-balance exploits & non-functional paid upgrades
 *   BF-07: 60Hz leakDetectionChance bug & filter upgrade / preventive repair accounting
 *   BF-08: GuidedTutorial null-dereference crashes & duplicate listener leak on save load
 *
 * Can run via tests/runAll.js OR directly via: `node tests/phase2Regressions.test.js`
 */

import { describe, it, assert, summary, reset } from './testRunner.js';
import { createState, collectEvents } from './helpers.js';
import { EventBus } from '../src/engine/EventBus.js';
import { StateManager } from '../src/engine/StateManager.js';
import { FiltrationSystem } from '../src/systems/FiltrationSystem.js';
import { ConsequenceSystem } from '../src/systems/ConsequenceSystem.js';
import { ProgressionSystem } from '../src/systems/ProgressionSystem.js';
import { EconomySystem } from '../src/systems/EconomySystem.js';
import { StaffSystem } from '../src/systems/StaffSystem.js';
import { EventSystem } from '../src/systems/EventSystem.js';
import { PrestigeSystem } from '../src/systems/PrestigeSystem.js';
import { GuidedTutorial } from '../src/systems/GuidedTutorial.js';
import { Shop } from '../src/ui/shop.js';
import { MiniGame } from '../src/ui/MiniGame.js';
import { ContractPanel } from '../src/ui/ContractPanel.js';
import { SpriteSystem } from '../src/rendering/SpriteSystem.js';
import { GAME_CONFIG } from '../src/data/gameConfig.js';

// ── Minimal Headless DOM Stub for UI Regression Tests ────────────────
function createMockElement(tag = 'div') {
  const listeners = new Map();
  const children = [];
  const classSet = new Set();
  const el = {
    tagName: tag.toUpperCase(),
    id: '',
    style: {},
    dataset: {},
    innerHTML: '',
    textContent: '',
    children,
    parentNode: null,
    classList: {
      add: (c) => classSet.add(c),
      remove: (c) => classSet.delete(c),
      contains: (c) => classSet.has(c),
    },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    removeEventListener(type, fn) {
      const arr = listeners.get(type);
      if (!arr) return;
      const i = arr.indexOf(fn);
      if (i !== -1) arr.splice(i, 1);
    },
    listenerCount(type) {
      return (listeners.get(type) ?? []).length;
    },
    dispatchClick(target) {
      const arr = [...(listeners.get('click') ?? [])];
      for (const fn of arr) fn({ target });
    },
    appendChild(child) {
      child.parentNode = el;
      children.push(child);
      return child;
    },
    remove() {
      if (el.parentNode) {
        const idx = el.parentNode.children.indexOf(el);
        if (idx !== -1) el.parentNode.children.splice(idx, 1);
        el.parentNode = null;
      }
    },
    querySelector(sel) {
      if (sel === '#mg-skip') return el._skipBtn ?? null;
      if (sel === '#mg-instructions') return el._instructions ?? null;
      if (sel === '[data-confirm="yes"]') return el._yesBtn ?? null;
      if (sel === '[data-confirm="no"]') return el._noBtn ?? null;
      return null;
    },
    querySelectorAll() { return []; },
    getContext() {
      return {
        scale() {}, fillRect() {}, strokeRect() {}, beginPath() {},
        moveTo() {}, lineTo() {}, stroke() {}, arc() {}, fill() {},
        fillText() {},
      };
    },
  };
  return el;
}

function makeClickTarget(attrs = {}, dataset = {}) {
  return {
    dataset,
    closest(selector) {
      if (attrs[selector]) return { dataset, ...attrs[selector] };
      return null;
    },
  };
}

function withMockDom(fn) {
  const prevDocument = globalThis.document;
  const prevWindow = globalThis.window;
  const prevLocalStorage = globalThis.localStorage;
  const prevRAF = globalThis.requestAnimationFrame;
  const prevCancelRAF = globalThis.cancelAnimationFrame;

  const head = createMockElement('head');
  const byId = new Map();
  globalThis.document = {
    head,
    getElementById: (id) => byId.get(id) ?? null,
    createElement: (tag) => {
      const el = createMockElement(tag);
      const origAppend = head.appendChild;
      head.appendChild = (c) => {
        if (c.id) byId.set(c.id, c);
        return origAppend.call(head, c);
      };
      return el;
    },
  };
  globalThis.window = { devicePixelRatio: 1 };
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  };
  globalThis.requestAnimationFrame = () => 1;
  globalThis.cancelAnimationFrame = () => {};

  try {
    return fn();
  } finally {
    globalThis.document = prevDocument;
    globalThis.window = prevWindow;
    globalThis.localStorage = prevLocalStorage;
    globalThis.requestAnimationFrame = prevRAF;
    globalThis.cancelAnimationFrame = prevCancelRAF;
  }
}

export function runPhase2RegressionTests() {
  // ── BF-01: Shop listener stacking ──────────────────────────────────
  describe('BF-01 -- Shop delegated click listener', () => {
    it('attaches click listener once across repeated _render() and tab switches', () => {
      withMockDom(() => {
        const { state, eventBus } = createState();
        state.money = 10000;
        const container = createMockElement('div');
        const shop = new Shop(container, state, eventBus);

        shop.show();
        assert.equal(shop._el.listenerCount('click'), 1, 'Should attach exactly 1 click listener on show()');

        // Simulate 15 tab switches (previously caused 2^15 = 32,768 stacked listeners!)
        const tabs = ['water', 'hvac', 'drainage', 'emergency', 'sell', 'air'];
        for (let i = 0; i < 15; i++) {
          const tab = tabs[i % tabs.length];
          shop._el.dispatchClick(makeClickTarget({ '[data-tab]': { dataset: { tab } } }, { tab }));
        }
        assert.equal(shop._el.listenerCount('click'), 1, 'Click listener count must remain 1 after 15 tab switches');

        // Clicking BUY emergency once must charge $600 ONCE (not 2^N times)
        const moneyBefore = state.money;
        shop._el.dispatchClick(makeClickTarget({ '[data-action="buy-emergency"]': {} }));
        assert.equal(state.money, moneyBefore - 600, 'Single BUY emergency click should deduct exactly $600');
        assert.equal(state.emergencyFilters, 1, 'Single BUY emergency click should add exactly 1 kit');

        // Clicking SELL once must sell exactly 1 item
        state.filterInventory = [
          { domain: 'air', name: 'Filter A', tier: 1, conditionPercent: 80, resaleValue: 100 },
          { domain: 'air', name: 'Filter B', tier: 1, conditionPercent: 80, resaleValue: 200 },
        ];
        const moneyBeforeSell = state.money;
        shop._el.dispatchClick(makeClickTarget({ '[data-action="sell-filter"]': { dataset: { idx: '0' } } }, { idx: '0' }));
        assert.equal(state.money, moneyBeforeSell + 100, 'Single SELL click should credit exactly 1 item');
        assert.equal(state.filterInventory.length, 1, 'Single SELL click should remove exactly 1 item');

        shop.destroy();
      });
    });
  });

  // ── BF-02: system:cascade cooldown gating ──────────────────────────
  describe('BF-02 -- system:cascade cooldown gating', () => {
    it('does not fire at 60Hz or wipe domain health to 0 in <1 second', () => {
      const { state, eventBus } = createState();
      const filtration = new FiltrationSystem(state, eventBus);
      const consequences = new ConsequenceSystem(state, eventBus);
      const cascades = collectEvents(eventBus, 'system:cascade');

      // Install and break a water filter (source for drainage, hvac, pest)
      filtration.installFilter({ domain: 'water', componentType: 'waterFilter', tier: 1, x: 0, y: 0 });
      state.filters[0].condition = 0;
      state.filters[0].efficiency = 0;

      // Simulate 1 full second at 60Hz (60 ticks)
      for (let i = 0; i < 60; i++) {
        filtration.update(1 / 60);
      }

      // Water has 3 outgoing interactions (drainage, hvac, pest); each should fire ONCE, not 60x!
      const expectedPairs = (state.config.systemInteractions ?? []).filter(ix => ix.source === 'water').length;
      assert.equal(cascades.length, expectedPairs, 'Each cascade pair should fire only once during 1s at 60Hz');
      assert.greaterThan(state.domainHealth.drainage, 50, 'Drainage health must not collapse to 0 in 1 second');

      // Advance past the 10-second cooldown and verify cascades can fire again
      for (let i = 0; i < 600; i++) {
        filtration.update(1 / 60);
      }
      assert.equal(cascades.length, expectedPairs * 2, 'Each pair should fire a second time only after 10s cooldown');
    });
  });

  // ── BF-03: 80-day Stadium of the Year goal ─────────────────────────
  describe('BF-03 -- Stadium of the Year 80-day goal', () => {
    it('gives Season 2 a full 80 playable days and awards Stadium of the Year cleanly', () => {
      const { state, eventBus } = createState();
      const progression = new ProgressionSystem(state, eventBus);
      const awards = collectEvents(eventBus, 'game:stadiumOfTheYear');
      const seasonEnds = collectEvents(eventBus, 'game:seasonEnd');

      // Simulate Season 1 (80 playable days) starting at default rep 35
      for (let d = 1; d <= 80; d++) {
        state.gameDay = d + 1;
        eventBus.emit('game:newDay', { day: state.gameDay });
      }
      assert.equal(seasonEnds.length, 1, 'Season 1 should end after 80 playable days');
      assert.equal(state.offSeason, true, 'Should enter off-season after Season 1');

      // Simulate 20 off-season days (gameDay keeps advancing 82..101)
      for (let d = 0; d < 20; d++) {
        state.gameDay += 1;
        eventBus.emit('game:newDay', { day: state.gameDay });
      }
      assert.equal(state.offSeason, false, 'Off-season should end after 20 days');
      assert.equal(state.season, 2, 'Should now be Season 2');
      assert.equal(state.seasonDay, 1, 'Season 2 should start at seasonDay 1');

      // Now keep all domains >80 and rep >85 for all 80 playable days of Season 2
      state.reputation = 92;
      state.championshipWon = true; // prevent championship interference
      state.domainHealth = { air: 95, water: 95, hvac: 95, drainage: 95, electrical: 95, pest: 95 };
      eventBus.emit('filtration:quality', { avgEfficiency: 0.95 });

      for (let d = 1; d <= 80; d++) {
        state.reputation = 92;
        state.domainHealth = { air: 95, water: 95, hvac: 95, drainage: 95, electrical: 95, pest: 95 };
        state.gameDay += 1;
        eventBus.emit('game:newDay', { day: state.gameDay });
      }

      assert.equal(awards.length, 1, 'Stadium of the Year must be awarded after 80 qualifying playable days in Season 2');
      assert.equal(seasonEnds.length, 2, 'Season 2 must run a full 80 playable days before ending');
    });

    it('preserves stadiumOfTheYearDays streak across an off-season boundary', () => {
      const { state, eventBus } = createState();
      const progression = new ProgressionSystem(state, eventBus);
      const awards = collectEvents(eventBus, 'game:stadiumOfTheYear');
      state.championshipWon = true;
      state.seasonDay = 61; // 20 playable days left in Season 1

      for (let d = 0; d < 20; d++) {
        state.reputation = 92;
        state.domainHealth = { air: 95, water: 95, hvac: 95, drainage: 95, electrical: 95, pest: 95 };
        state.gameDay += 1;
        eventBus.emit('game:newDay', { day: state.gameDay });
      }
      assert.equal(state.offSeason, true, 'Should enter off-season at day 80');
      assert.equal(state.stadiumOfTheYearDays, 20, 'Streak should be preserved entering off-season');

      // Run 20 off-season days
      for (let d = 0; d < 20; d++) {
        state.gameDay += 1;
        eventBus.emit('game:newDay', { day: state.gameDay });
      }
      assert.equal(state.stadiumOfTheYearDays, 20, 'Streak should survive off-season');

      // Complete remaining 60 playable days in Season 2
      for (let d = 0; d < 60; d++) {
        state.reputation = 92;
        state.domainHealth = { air: 95, water: 95, hvac: 95, drainage: 95, electrical: 95, pest: 95 };
        state.gameDay += 1;
        eventBus.emit('game:newDay', { day: state.gameDay });
      }
      assert.equal(awards.length, 1, 'Cross-season 80-day streak should award Stadium of the Year');
    });
  });

  // ── BF-04: Championship prep day, serialization, & 5 challenge modifiers ─
  describe('BF-04 -- Championship prep day, serialization, and challenge modifiers', () => {
    it('gives a full prep day in announced phase before transitioning to gameDay next day', () => {
      const { state, eventBus } = createState();
      const progression = new ProgressionSystem(state, eventBus);
      const announced = collectEvents(eventBus, 'championship:announced');
      const started = collectEvents(eventBus, 'championship:started');

      state.reputation = 88;
      eventBus.emit('game:newDay', { day: 2 });

      assert.equal(announced.length, 1, 'Day 1 should announce championship');
      assert.equal(started.length, 0, 'Day 1 must NOT skip prep day into gameDay');
      assert.equal(state.championshipPhase, 'announced', 'Phase should remain announced on prep day');

      // Day 2: should now transition to gameDay
      eventBus.emit('game:newDay', { day: 3 });
      assert.equal(started.length, 1, 'Day 2 should start championship gameDay');
      assert.equal(state.championshipPhase, 'gameDay', 'Phase should now be gameDay');
    });

    it('serializes and deserializes championship and monthly challenge state cleanly', () => {
      const { state, eventBus } = createState();
      state.championshipPhase = 'gameDay';
      state.championshipWon = false;
      state.championshipInning = 4;
      state.championshipDomainsFailed = false;
      state.championshipStressMultiplier = 1.5;
      state.championshipAttendanceOverride = true;
      state.challengeDayCounter = 12;
      state.activeChallenge = { id: 'economy_mode', name: 'Economy Mode', startDay: 50, modifier: { filterCostMultiplier: 1.5 } };
      state.completedChallenges = [{ id: 'budget_crunch', name: 'Budget Crunch', completedDay: 40, prestigeEarned: 2 }];
      state.challengeConstraints = { filterCostMultiplier: 1.5, type: 'filterCostMultiplier', value: 1.5 };

      const saved = JSON.parse(JSON.stringify(state.serialize()));
      const bus2 = new EventBus();
      const restored = new StateManager(bus2, GAME_CONFIG);
      const prog2 = new ProgressionSystem(restored, bus2);
      restored.deserialize(saved);

      assert.equal(restored.championshipPhase, 'gameDay');
      assert.equal(restored.championshipInning, 4);
      assert.equal(restored.championshipStressMultiplier, 1.5);
      assert.equal(restored.challengeDayCounter, 12);
      assert.equal(restored.activeChallenge.id, 'economy_mode');
      assert.equal(restored.completedChallenges.length, 1);
      assert.equal(restored.challengeConstraints.filterCostMultiplier, 1.5);

      // Verify reloaded ProgressionSystem re-attached inning handler (5 more innings finishes game)
      restored.domainHealth = { air: 90, water: 90, hvac: 90, drainage: 90, electrical: 90, pest: 90 };
      const wonEvents = collectEvents(bus2, 'championship:won');
      for (let i = 0; i < 5; i++) bus2.emit('economy:inningEnd', {});
      assert.equal(wonEvents.length, 1, 'Reloaded championship gameDay should resolve after remaining 5 innings');
    });

    it('enforces all 5 previously dead challenge modifiers', () => {
      const { state, eventBus } = createState();
      state.money = 50000;
      const filtration = new FiltrationSystem(state, eventBus);
      const staff = new StaffSystem(state, eventBus);
      const progression = new ProgressionSystem(state, eventBus);

      // 1) filterCostMultiplier (1.5x)
      state.challengeConstraints = { filterCostMultiplier: 1.5 };
      const moneyBefore = state.money;
      const f = filtration.installFilter({ domain: 'air', componentType: 'hepaFilter', tier: 1, x: 0, y: 0 });
      assert.equal(state.money, moneyBefore - 750, 'filterCostMultiplier 1.5x should charge $750 for $500 filter');

      // 2) repairsDisabled
      f.condition = 50;
      state.challengeConstraints = { repairsDisabled: true };
      const moneyBeforeRepair = state.money;
      filtration.repairFilter(f.id);
      assert.equal(f.condition, 50, 'repairsDisabled must block normal repairs');
      assert.equal(state.money, moneyBeforeRepair, 'repairsDisabled must not deduct money');

      // 3) emergencyRepairsDisabled (allows non-broken repair, blocks broken/emergency repair)
      state.challengeConstraints = { emergencyRepairsDisabled: true };
      f.condition = 0;
      filtration.repairFilter(f.id);
      assert.equal(f.condition, 0, 'emergencyRepairsDisabled must block broken filter emergency repair');
      state.emergencyFilters = 2;
      const emerg = filtration.installEmergencyFilter({ x: 16, y: 0, domain: 'air' });
      assert.equal(emerg, null, 'emergencyRepairsDisabled must block installing emergency filter');

      // 4) staffLevelCap (1)
      state.challengeConstraints = { staffLevelCap: 1 };
      const veteran = { id: 99, name: 'Test Tech', speed: 8, skill: 8, morale: 75, xp: 500, level: 4, specialization: 'airTech', assignedDomain: 'air', wagePerDay: 150 };
      staff.staff.push(veteran);
      state.staffList = staff.staff;
      assert.equal(staff.getEffectiveLevel(veteran), 1, 'staffLevelCap must cap effective level at 1');
      assert.equal(staff.specialize(99, 'airTech'), false, 'staffLevelCap=1 must prevent specializing');
      const cappedMult = staff.getRepairSpeedMultiplier('air');
      state.challengeConstraints = null;
      const uncappedMult = staff.getRepairSpeedMultiplier('air');
      assert.greaterThan(uncappedMult, cappedMult, 'Capped level 1 staff must lose level-3+ specialist multiplier');

      // 5) repDecayMultiplier (2.0)
      state.reputation = 60;
      state.resetDailyRepBudget();
      state.challengeConstraints = null;
      state.adjustReputation(-2);
      const repAfterNormal = state.reputation; // 58
      state.reputation = 60;
      state.resetDailyRepBudget();
      state.challengeConstraints = { repDecayMultiplier: 2.0 };
      state.adjustReputation(-2);
      assert.equal(state.reputation, 56, 'repDecayMultiplier 2.0x must double negative rep change (-2 -> -4)');
      assert.lessThan(state.reputation, repAfterNormal, 'repDecayMultiplier must cause faster decay');

      // Verify ProgressionSystem normalizes gameConfig challengeDefinitions modifier objects
      const normalized = progression._buildChallengeConstraints(GAME_CONFIG.challengeDefinitions.find(c => c.id === 'economy_mode'));
      assert.equal(normalized.filterCostMultiplier, 1.5, '_buildChallengeConstraints must copy modifier fields');
    });
  });

  // ── BF-05: Pipe Connect solvability, skip cost, & skip/fail repair ──
  describe('BF-05 -- MiniGame Pipe Connect solvability, skip cost, and repair wiring', () => {
    it('generates 100% solvable Pipe Connect boards across sizes 4, 5, 6 (300 trials)', () => {
      withMockDom(() => {
        const { state, eventBus } = createState();
        const mg = new MiniGame(createMockElement('div'), state, eventBus, null);

        for (const size of [4, 5, 6]) {
          for (let trial = 0; trial < 100; trial++) {
            const path = mg._generatePipePath(size);
            const mid = Math.floor(size / 2);
            const grid = Array.from({ length: size }, () =>
              Array.from({ length: size }, () => ({ connections: [0, 0, 0, 0], name: 'empty' }))
            );
            for (const p of path) {
              grid[p.r][p.c] = { connections: [...p.piece.connections], name: p.piece.name };
            }
            mg._mg = { grid, gridSize: size, sourceRow: mid, drainRow: mid };
            assert.equal(mg._checkPipeSolved(), true, `Generated ${size}x${size} pipe path #${trial} must be solvable`);
          }
        }
      });
    });

    it('reads skip cost from config.filtrationSystems instead of hardcoded $150', () => {
      withMockDom(() => {
        const { state, eventBus } = createState();
        const mg = new MiniGame(createMockElement('div'), state, eventBus, null);

        // Tier 4 HEPA filter costs far more than Tier 1 ($500)
        const t1Filter = { id: 1, domain: 'air', componentType: 'hepaFilter', tier: 1, condition: 0, maxCondition: 100 };
        const t4Filter = { id: 2, domain: 'air', componentType: 'hepaFilter', tier: 4, condition: 0, maxCondition: 300 };
        const t1Skip = mg._calcSkipCost(t1Filter);
        const t4Skip = mg._calcSkipCost(t4Filter);

        assert.greaterThan(t4Skip, t1Skip, 'Higher-tier filter skip cost must exceed Tier 1 skip cost (not hardcoded $150)');
      });
    });

    it('blocks unpaid skip when money=0 and applies repair on paid skip and failure', () => {
      withMockDom(() => {
        const { state, eventBus } = createState();
        const filtration = new FiltrationSystem(state, eventBus);
        const container = createMockElement('div');
        const mg = new MiniGame(container, state, eventBus, null);

        const filter = filtration.installFilter({ domain: 'air', componentType: 'hepaFilter', tier: 1, x: 0, y: 0 });
        filter.condition = 0;
        filter.efficiency = 0;

        // 1) Skip with $0 money must be refused
        state.money = 0;
        mg._filter = filter;
        mg._skipCost = mg._calcSkipCost(filter);
        mg._active = true;
        mg._skip();
        assert.equal(mg._active, true, 'Skip must be refused when money < skipCost');
        assert.equal(filter.condition, 0, 'Filter must NOT be repaired when skip was unaffordable');

        // 2) Paid skip deducts skipCost and repairs the filter
        state.money = 2000;
        const beforeSkip = state.money;
        mg._skip();
        assert.equal(state.money, beforeSkip - mg._skipCost, 'Paid skip must deduct skipCost');
        assert.equal(filter.condition, filter.maxCondition, 'Paid skip must repair filter to maxCondition');
        assert.equal(filter.efficiency, 1.0, 'Paid skip must restore efficiency to 1.0');

        // 3) Failure deducts standard repair cost and repairs the filter
        filter.condition = 20;
        filter.efficiency = 0.2;
        const stdCost = filtration._getRepairCost(filter);
        const beforeFail = state.money;
        mg._filter = filter;
        mg._active = true;
        mg._complete(false);
        assert.equal(state.money, beforeFail - stdCost, 'Failure must charge standard repair cost');
        assert.equal(filter.condition, filter.maxCondition, 'Failure must apply standard repair to filter');
      });
    });
  });

  // ── BF-06: Exploits & non-functional paid upgrades ─────────────────
  describe('BF-06 -- Exploit fixes and wired paid upgrades', () => {
    it('does not queue free offSeasonFollowUps when player cannot afford off-season choice', () => {
      const { state, eventBus } = createState();
      const progression = new ProgressionSystem(state, eventBus);
      state.money = 100; // cannot afford $1,500 scout
      const fakeEvent = {
        day: 6,
        name: 'Scouting Report',
        choices: [{ label: 'Send scout', cost: 1500, effect: 'scout' }],
      };

      progression._resolveOffSeasonChoice(fakeEvent, 0);
      progression._resolveOffSeasonChoice(fakeEvent, 0);

      assert.equal(state.offSeasonFollowUps.length, 0, 'Unaffordable choice must NOT push to offSeasonFollowUps');
      assert.equal(state.money, 100, 'Money must stay unchanged');
    });

    it('wires off-season scouting events into StaffSystem candidates and market discount into Shop/Filtration', () => {
      const { state, eventBus } = createState();
      const staff = new StaffSystem(state, eventBus);
      const filtration = new FiltrationSystem(state, eventBus);

      const initialCount = staff.candidates.length;
      eventBus.emit('staff:scoutedCandidate', { name: 'Scout Ace', specialization: 'plumber', wagePerDay: 130 });
      assert.equal(staff.candidates.length, initialCount + 1, 'staff:scoutedCandidate must add candidate to hire pool');
      assert.equal(staff.candidates[0].scoutedCandidate, true, 'Candidate should be flagged as scouted');

      eventBus.emit('staff:scoutResult', { candidate: { name: 'Scout Prospect', specialization: 'airTech' } });
      assert.equal(staff.candidates.length, initialCount + 2, 'staff:scoutResult must add candidate to hire pool');

      // offSeasonMarketDiscount must discount filter installs
      state.money = 5000;
      state.storyFlags.offSeasonMarketDiscount = 15;
      filtration.installFilter({ domain: 'air', componentType: 'hepaFilter', tier: 1, x: 0, y: 0 });
      assert.equal(state.money, 5000 - Math.floor(500 * 0.85), 'offSeasonMarketDiscount 15% must reduce install cost');
    });

    it('does not mutate contract boostedPay when renegotiation fee is unaffordable', () => {
      withMockDom(() => {
        const { state, eventBus } = createState();
        const panelMgr = { register() {} };
        const panel = new ContractPanel(panelMgr, state, eventBus);

        // Find any valid contract definition and activate it
        const contractId = Object.keys(state._contractDefsCache)[0];
        const def = state._contractDefsCache[contractId];
        const active = { contractId, gamesPlayed: 5, breachCount: 0, perfectDays: 0 };
        state.activeContracts = [active];
        state.money = 0; // broke!

        const container = createMockElement('div');
        // Capture confirm dialog callback via DOM child button
        const origCreate = globalThis.document.createElement;
        let confirmCb = null;
        globalThis.document.createElement = (tag) => {
          const el = origCreate(tag);
          const origAdd = el.addEventListener.bind(el);
          el.addEventListener = (type, fn) => {
            if (type === 'click') confirmCb = fn;
            origAdd(type, fn);
          };
          return el;
        };

        panel._renegotiateContract(contractId, container);
        // Simulate clicking YES on confirm dialog
        if (confirmCb) {
          confirmCb({ target: makeClickTarget({ '[data-confirm="yes"]': {} }) });
        }

        assert.equal(active.boostedPay, undefined, 'Unaffordable renegotiation must NOT mutate active.boostedPay');
        assert.equal(state.money, 0, 'Money must remain 0');
      });
    });

    it('wires Prestige unlocks (stacking start funds, blueprintLibrary, luckyStreak, goldenFilters, legend)', () => {
      withMockDom(() => {
        const prestige = new PrestigeSystem();
        prestige.addPoints(2000);
        prestige.purchaseUnlock('headStart', 100);
        prestige.purchaseUnlock('veteranManager', 3);
        prestige.purchaseUnlock('blueprintLibrary', 200);
        prestige.purchaseUnlock('luckyStreak', 250);
        prestige.purchaseUnlock('goldenFilters', 1);
        prestige.purchaseUnlock('legend', 5);

        const { state, eventBus } = createState();
        prestige.applyUnlocks(state);

        // headStart (+2500) + veteranManager (+2500) on $5,000 base = $10,000
        assert.equal(state.money, 10000, 'headStart and veteranManager should stack (+$2,500 each)');

        // legend pre-installs a free Tier 2 filter
        const legendFilter = state.filters.find(f => f.isPrestigeLegend);
        assert.ok(legendFilter, 'legend unlock must pre-install a free Tier 2 filter');
        assert.equal(legendFilter.tier, 2, 'legend pre-installed filter must be Tier 2');

        // blueprintLibrary allows T2 upgrade at day-1 reputation (35 < 41)
        const filtration = new FiltrationSystem(state, eventBus);
        state.reputation = 35;
        const t1 = filtration.installFilter({ domain: 'air', componentType: 'hepaFilter', tier: 1, x: 0, y: 0 });
        filtration.upgradeFilter({ id: t1.id, newTier: 2 });
        assert.equal(t1.tier, 2, 'blueprintLibrary must allow T2 upgrade regardless of low reputation');

        // goldenFilters draws gold shimmer on T4 filter in SpriteSystem
        const sprites = new SpriteSystem();
        const drawnColors = [];
        const mockRenderer = {
          cameraX: 0, cameraY: 0, ctx: { drawImage() {} },
          save() {}, restore() {}, setAlpha() {},
          drawRectScreen(x, y, w, h, color) { drawnColors.push(color); },
          drawBar() {},
        };
        state.currentZone = 'mechanical';
        state.filters = [{ id: 1, domain: 'air', componentType: 'hepaFilter', tier: 4, x: 16, y: 16, zone: 'mechanical', condition: 100, maxCondition: 100, efficiency: 1 }];
        sprites.render(mockRenderer, state, null);
        assert.ok(drawnColors.includes('#ffd700'), 'goldenFilters must render gold tint on Tier 4 filters');
      });
    });

    it('fixes EconomySystem hotWaterCostReduction, Emergency Response Center discount, daily profit sum, and EventSystem chain affordability/recall cost', () => {
      const { state, eventBus } = createState();
      const economy = new EconomySystem(state, eventBus);
      const filtration = new FiltrationSystem(state, eventBus);
      const events = new EventSystem(state, eventBus);

      // 1) hotWaterCostReduction must not skip elecMult / aiQuirksMult
      filtration.installFilter({ domain: 'water', componentType: 'waterFilter', tier: 1, x: 0, y: 0 });
      state.researchEffects = { hotWaterCostReduction: 0.4, riskOfAIQuirks: 0.1 };
      state.domainHealth.electrical = 95; // 0.90x efficient grid
      const costGoodGrid = economy._calculateEnergyCost();
      state.domainHealth.electrical = 10; // 1.30x failing grid
      const costBadGrid = economy._calculateEnergyCost();
      assert.greaterThan(costBadGrid, costGoodGrid, 'elecMult must still apply when hotWaterCostReduction > 0');

      // 2) Emergency Response Center reduces broken-filter emergency repair cost by 25%
      const f = state.filters[0];
      f.condition = 0;
      const baseEmergCost = filtration._getRepairCost(f);
      state.purchasedExpansions = [{ key: 'emergencyResponseCenter', purchasedDay: 1 }];
      const discountedEmergCost = filtration._getRepairCost(f);
      assert.lessThan(discountedEmergCost, baseEmergCost, 'emergencyResponseCenter must reduce emergency repair cost');

      // 3) Daily profit toast accumulates all 9 innings (not 9th inning * 9)
      const messages = collectEvents(eventBus, 'ui:message');
      economy._dailyNetProfit = 1000; // accumulated from innings 1..8
      state.inning = 9;
      economy._processInning();
      const expectedTotal = 1000 + (state.income - state.expenses);
      const dayToast = messages.find(m => m.text?.includes('Game Day') && m.text?.includes('Net profit'));
      if (expectedTotal > 0) {
        assert.ok(dayToast && dayToast.text.includes(expectedTotal.toLocaleString()), 'End-of-day profit toast must reflect accumulated daily net profit');
      }

      // 4) EventSystem chain choice checks affordability & charges half cost for equipmentRecall Day 2
      const choices = collectEvents(eventBus, 'eventChain:choice');
      f.condition = 50;
      const chainState = { chainId: 'equipmentRecall', currentDay: 2, flags: { _recalledFilterId: f.id } };
      const recallChoice = { text: 'Accept discounted repair?', yesEffect: { flag: 'recallRepaired', discountRepair: true }, noEffect: {} };
      events._presentChainChoice({ id: 'equipmentRecall', name: 'Equipment Recall' }, recallChoice, chainState);

      assert.equal(choices.length, 1);
      assert.greaterThan(choices[0].cost, 0, 'equipmentRecall Day 2 must compute a non-zero half repair cost');

      // Broke player cannot accept and go negative
      state.money = 0;
      choices[0].onYes();
      assert.equal(state.money, 0, 'Chain choice must NOT allow negative balance');
      assert.equal(chainState.flags.recallRepaired, undefined, 'Unaffordable choice must NOT set flag');

      // Solvent player pays computed half cost and gets filter repaired to 80%
      state.money = 5000;
      choices[0].onYes();
      assert.equal(state.money, 5000 - choices[0].cost, 'equipmentRecall Day 2 must deduct half-price repair cost');
      assert.equal(chainState.flags.recallRepaired, true, 'Affordable choice should set recallRepaired');
      assert.equal(f.condition, Math.floor(f.maxCondition * 0.8), 'Filter should be restored to 80% condition');
    });
  });

  // ── BF-07: leakDetectionChance & upgrade/preventive accounting ──────
  describe('BF-07 -- leakDetectionChance and upgrade/preventive repair accounting', () => {
    it('evaluates leakDetectionChance once per crossing instead of re-rolling at 60Hz', () => {
      const { state, eventBus } = createState();
      const filtration = new FiltrationSystem(state, eventBus);
      state.researchEffects = { leakDetectionChance: 0.1 }; // 10%

      const origRandom = Math.random;
      let rollCount = 0;
      Math.random = () => {
        rollCount++;
        return 0.5; // fails the < 0.1 check
      };

      try {
        const f = filtration.installFilter({ domain: 'water', componentType: 'waterFilter', tier: 1, x: 0, y: 0 });
        f.condition = f.maxCondition * 0.45; // below 50%

        // Run 120 ticks (2 seconds at 60Hz)
        for (let i = 0; i < 120; i++) {
          filtration.update(1 / 60);
        }
        assert.equal(rollCount, 1, 'leakDetectionChance must be rolled only once per threshold crossing, not 60Hz');
      } finally {
        Math.random = origRandom;
      }
    });

    it('updates purchaseCost and applies cost multipliers in upgradeFilter, and full accounting in preventiveRepair', () => {
      const { state, eventBus } = createState();
      state.money = 50000;
      state.reputation = 60;
      const filtration = new FiltrationSystem(state, eventBus);

      const f = filtration.installFilter({ domain: 'air', componentType: 'hepaFilter', tier: 1, x: 0, y: 0 });
      const initialPurchaseCost = f.purchaseCost;

      // Apply 1.5x filterCostMultiplier during upgrade
      state.challengeConstraints = { filterCostMultiplier: 1.5 };
      const t2Def = state.config.filtrationSystems.air.components.hepaFilter.tiers.find(t => t.tier === 2);
      const expectedNewEffective = Math.round(t2Def.cost * 1.5);
      const expectedUpgradeCost = Math.max(0, expectedNewEffective - Math.floor(initialPurchaseCost * 0.5));
      const moneyBefore = state.money;

      filtration.upgradeFilter({ id: f.id, newTier: 2 });
      assert.equal(state.money, moneyBefore - expectedUpgradeCost, 'upgradeFilter must apply cost multipliers');
      assert.equal(f.purchaseCost, expectedNewEffective, 'upgradeFilter must update filter.purchaseCost');

      // Preventive repair accounting: applies multipliers, increments repairsCompleted, emits filter:repaired
      state.challengeConstraints = null;
      state.storyFlags._tempRepairDiscount = true; // 0.5x repair discount
      f.condition = Math.floor(f.maxCondition * 0.85);
      const repairedEvents = collectEvents(eventBus, 'filter:repaired');
      const prevEvents = collectEvents(eventBus, 'filter:preventiveRepaired');
      const basePrevCost = Math.floor(Math.floor(t2Def.cost * 0.3) * 0.5 * 0.5); // 50% preventive * 50% temp discount
      const moneyBeforePrev = state.money;
      const repairsBefore = state.repairsCompleted;

      filtration.preventiveRepair(f.id);
      assert.equal(state.money, moneyBeforePrev - basePrevCost, 'preventiveRepair must apply repair cost multipliers');
      assert.equal(state.repairsCompleted, repairsBefore + 1, 'preventiveRepair must increment state.repairsCompleted');
      assert.equal(repairedEvents.length, 1, 'preventiveRepair must emit filter:repaired');
      assert.equal(prevEvents.length, 1, 'preventiveRepair must still emit filter:preventiveRepaired');
    });
  });

  // ── BF-08: GuidedTutorial null guards & listener deduplication ──────
  describe('BF-08 -- GuidedTutorial null safety and listener deduplication', () => {
    it('does not crash when container/banner is missing or state:loaded fires during transitions', () => {
      withMockDom(() => {
        const { state, eventBus } = createState();
        state.isFirstGame = true;
        state.tutorialStep = 0;

        // Safe construction with null container
        const nullTut = new GuidedTutorial(null, state, eventBus);
        nullTut._showCurrentStep();
        nullTut._applyHighlight('shop');
        nullTut._completeTutorial();
        nullTut.destroy();

        // Real container: test repeated save loads do NOT duplicate EventBus listeners
        state.isFirstGame = true;
        state.tutorialStep = 0;
        const container = createMockElement('div');
        const tut = new GuidedTutorial(container, state, eventBus);

        const countListeners = () => (eventBus._listeners.get('filter:added') ?? []).length;
        assert.equal(countListeners(), 1, 'Should bind 1 listener per tutorial event initially');

        // Simulate 5 save-load cycles switching between completed and fresh saves
        for (let i = 0; i < 5; i++) {
          state.isFirstGame = false;
          eventBus.emit('state:loaded', {});
          assert.equal(countListeners(), 0, 'Completed save load must unbind step listeners');

          state.isFirstGame = true;
          state.tutorialStep = 0;
          eventBus.emit('state:loaded', {});
          assert.equal(countListeners(), 1, 'Reloading fresh save must never duplicate step listeners');
        }

        // Trigger completion flash then immediately unload via state:loaded — must clear timers and not throw
        tut._advanceStep();
        state.isFirstGame = false;
        eventBus.emit('state:loaded', {});
        assert.equal(tut._bannerEl, null, 'Banner should be removed on completed save load');
        assert.equal(tut._timers.size, 0, 'Pending flash timers should be cleared on state:loaded');

        tut.destroy();
      });
    });
  });
}

// Allow standalone execution: `node tests/phase2Regressions.test.js`
const isDirectRun = process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('tests/phase2Regressions.test.js');
if (isDirectRun) {
  reset();
  console.log('Phase 2 Stability Regression Suite (BF-01..BF-08)');
  console.log('=================================================\n');
  runPhase2RegressionTests();
  const res = summary();
  if (res.failed > 0) {
    process.exit(1);
  }
}
