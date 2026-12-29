/**
 * StaffSystem — Staff RPG system.
 *
 * Manages hiring, XP/leveling, morale, specialization, and wage costs
 * for maintenance workers. Staff interact with the FiltrationSystem
 * by providing repair bonuses and early warning detection.
 */

// Name pools for procedural generation
const FIRST_NAMES = [
  'Mike', 'Joe', 'Carlos', 'Dave', 'Ray', 'Tommy', 'Luis', 'Frank',
  'Eddie', 'Sam', 'Al', 'Hank', 'Pete', 'Manny', 'Gus', 'Rico',
  'Vince', 'Tony', 'Jesse', 'Bobby', 'Earl', 'Cliff', 'Norm', 'Walt',
  'Rosa', 'Maria', 'Kim', 'Dana', 'Alex', 'Pat', 'Casey', 'Terry',
];
const LAST_NAMES = [
  'Johnson', 'Martinez', 'Smith', 'Garcia', 'Brown', 'Wilson', 'Davis',
  'Lopez', 'Miller', 'Anderson', 'Taylor', 'Thomas', 'Jackson', 'White',
  'Harris', 'Clark', 'Lewis', 'Young', 'Walker', 'Hall', 'Allen', 'King',
  'Wright', 'Scott', 'Green', 'Baker', 'Adams', 'Nelson', 'Carter', 'Reed',
];

// Quirky traits that give staff personality
const STAFF_TRAITS = [
  { trait: 'Whistler', desc: 'Whistles while they work. Always off-key.', moraleBonus: 2 },
  { trait: 'Early Bird', desc: 'Always first one in. Coffee is always fresh.', speedBonus: 1 },
  { trait: 'Night Owl', desc: 'Does their best work after midnight.', skillBonus: 1 },
  { trait: 'Duct Tape Devotee', desc: 'Believes duct tape fixes everything. Often correct.', speedBonus: 1 },
  { trait: 'Tool Hoarder', desc: 'Owns three of every wrench. "Just in case."', skillBonus: 1 },
  { trait: 'Superstitious', desc: 'Won\'t work on filter #13. Has a lucky hard hat.', moraleBonus: 3 },
  { trait: 'Former Chef', desc: 'Used to run a restaurant kitchen. Treats pipes like plumbing.', skillBonus: 1 },
  { trait: 'Podcast Addict', desc: 'Always has one earbud in. True crime, mostly.', moraleBonus: 2 },
  { trait: 'Ex-Navy', desc: 'Served on a submarine. Tight spaces are no problem.', speedBonus: 1 },
  { trait: 'Cat Person', desc: 'Has photos of 4 cats in their locker. Talks about them constantly.', moraleBonus: 3 },
  { trait: 'Baseball Nerd', desc: 'Knows every Raptors stat since \'87. Works extra hard on game days.', moraleBonus: 2 },
  { trait: 'Perfectionist', desc: 'Triple-checks every repair. Slower, but rarely needs to redo work.', skillBonus: 2 },
  { trait: 'Speed Demon', desc: 'Fastest wrench in the west. Quality is... variable.', speedBonus: 2 },
  { trait: 'Old School', desc: 'Learned from their grandfather. No power tools needed.', skillBonus: 1 },
  { trait: 'YouTube Grad', desc: 'Self-taught from online videos. Surprisingly effective.', moraleBonus: 1 },
  { trait: 'Snack Stasher', desc: 'Has emergency snacks hidden in every zone. Morale never drops below "peckish."', moraleBonus: 3 },
  { trait: 'Dad Joker', desc: 'Unstoppable pun machine. Groans improve team morale somehow.', moraleBonus: 2 },
  { trait: 'Quiet Type', desc: 'Barely says two words a day. But when they talk, everyone listens.', skillBonus: 1 },
  { trait: 'Overachiever', desc: 'Volunteers for every shift. Might burn out. Might not.', speedBonus: 1, moraleBonus: -1 },
  { trait: 'Lucky', desc: 'Things just work out for them. Nobody knows why.', moraleBonus: 2 },
];

// Short backstory snippets
const STAFF_BACKSTORIES = [
  'Used to work at Glendale. Left because Victor was "impossible."',
  'Third-generation stadium worker. Grandfather helped build this place.',
  'Took this job to pay for night school. Studying engineering.',
  'Former minor league player. Blew out a knee in \'14. Stayed close to the game.',
  'Moved to Ridgemont last year. Needed a fresh start.',
  'Grew up attending games here. Always wanted to work behind the scenes.',
  'Previously worked on cruise ships. "At least this place doesn\'t rock."',
  'Apprenticed under Hank Doolan for one summer. Still talks about it.',
  'Retired from the fire department. Misses the action.',
  'Just graduated trade school. Eager to prove themselves.',
  'Former HVAC contractor. Got tired of house calls. Wanted something bigger.',
  'Worked at three stadiums before this one. "Ridgemont has something special."',
  'Taught plumbing at the community college. Decided to get hands dirty again.',
  'Came for the job. Stayed for Big Tony\'s hot dogs.',
  'Lost a bet and had to apply here. Won\'t admit they love it now.',
  'Answered a help-wanted ad on a napkin at Rusty\'s Diner. True story.',
  'Veteran electrician. Claims to have been struck by lightning twice. Won\'t elaborate.',
  'Previously worked at an aquarium. "Pipes are pipes. Fish or no fish."',
  'Single parent. Works hard so their kid can attend games for free.',
  'Relocated from up north. "You call THIS a cold snap?"',
];

// XP thresholds for leveling (tuned so level 3/specialization is reachable in ~40 game-days)
const XP_THRESHOLDS = [50, 150, 300, 500];

// Specialization definitions
const SPECIALIZATIONS = {
  airTech:     { name: 'Air Tech',     domains: ['air', 'hvac'] },
  plumber:     { name: 'Plumber',      domains: ['water', 'drainage'] },
  electrician: { name: 'Electrician',  domains: ['hvac', 'electrical'] },
  sanitarian:  { name: 'Sanitarian',   domains: ['pest'] },
  general:     { name: 'General Maintenance', domains: ['air', 'water', 'hvac', 'drainage', 'electrical', 'pest'] },
};

// Random positive morale events (triggered daily with 8% chance)
const MORALE_EVENTS = [
  { text: 'Had a great lunch', delta: 3, allStaff: false },
  { text: 'Got compliment from fan', delta: 4, allStaff: false },
  { text: 'Found favorite parking spot', delta: 2, allStaff: false },
  { text: 'Team celebrated a birthday', delta: 3, allStaff: true },
];

const MORALE_QUIT_THRESHOLD = 30;
const MORALE_QUIT_CHANCE = 0.10; // 10% per day
const OVERWORK_THRESHOLD = 3;    // repairs per day
const MIN_WAGE_THRESHOLD = 100;  // $/day
const GOOD_WAGE_THRESHOLD = 150; // $/day
const TEAM_BUILDING_COST = 500;
const TEAM_BUILDING_COOLDOWN = 14; // game days
const WEEKLY_MORALE_RECOVERY = 2;  // every 7 days

export class StaffSystem {
  constructor(state, eventBus) {
    this.state = state;
    this.eventBus = eventBus;

    // Staff roster: synced with state.staffList for save/load via StateManager
    this.staff = this.state.staffList ?? [];
    const numericIds = this.staff.map(s => s.id).filter(id => typeof id === 'number' && !isNaN(id));
    this.nextStaffId = numericIds.length > 0
      ? Math.max(...numericIds) + 1
      : 1;

    // Candidates available for hire (refreshable)
    this.candidates = [];

    // Track daily repair counts per staff for overwork
    this._dailyRepairs = new Map();
    for (const member of this.staff) {
      this._dailyRepairs.set(member.id, 0);
    }

    // Track daily praise usage (one praise per staff per day)
    this._dailyPraise = new Set();

    // Day accumulator for per-day processing
    this._dayTimer = 0;
    // Early warning cooldown to prevent spamming every tick
    this._earlyWarningTimer = 0;
    this._earlyWarningInterval = 30; // check every 30 seconds
    this._warnedFilters = new Set(); // track which filters we already warned about

    // Refresh cost tracking (first refresh each day is free)
    this._refreshCount = -1;
    this._refreshBaseCost = 50;

    // Generate initial candidates (doesn't count toward daily refreshes)
    this.refreshCandidates();

    // Listen for events that grant XP
    this.eventBus.on('filter:repaired', (filter) => this._onRepair(filter));
    this.eventBus.on('event:survived', () => this._onEventSurvived());
    this.eventBus.on('game:newDay', () => this._onNewDay());

    // Listen for story bonuses (NPC relationship effects)
    this._storyRepairSpeedBonus = 1.0;
    this._storyMoraleBoost = 0;
    this.eventBus.on('story:bonus', (data) => {
      if (data.type === 'repairSpeed') {
        this._storyRepairSpeedBonus = data.multiplier ?? 1.0;
      }
      if (data.type === 'moraleBoost') {
        this._storyMoraleBoost = data.value ?? 0;
      }
    });

    // Re-sync staff from state after save/load
    this.eventBus.on('state:loaded', () => {
      this.staff = this.state.staffList ?? [];

      // Migrate corrupted saves: fix non-numeric IDs AND duplicate IDs.
      // First pass: find the max valid unique ID to use as the starting point.
      const validIds = this.staff
        .map(s => s.id)
        .filter(id => typeof id === 'number' && !isNaN(id));
      let nextRepairId = validIds.length > 0 ? Math.max(...validIds) + 1 : 1;

      // Second pass: assign unique IDs to any invalid or duplicate entries.
      const seenIds = new Set();
      for (const member of this.staff) {
        const isValid = typeof member.id === 'number' && !isNaN(member.id);
        if (!isValid || seenIds.has(member.id)) {
          member.id = nextRepairId++;
        }
        seenIds.add(member.id);
      }

      this.nextStaffId = nextRepairId;
      this._dailyRepairs.clear();
      this._dailyPraise.clear();
      for (const member of this.staff) {
        this._dailyRepairs.set(member.id, 0);
      }

      // Regenerate candidates with fresh IDs to avoid collisions with loaded staff
      this._refreshCount = -1;
      this.candidates = [];
      this.refreshCandidates();
    });

    // Listen for staff assignment requests
    this.eventBus.on('staff:hire', (data) => this.hireCandidateById(data.candidateId));
    this.eventBus.on('staff:fire', (data) => this.fireStaff(data.staffId));
    this.eventBus.on('staff:specialize', (data) => this.specialize(data.staffId, data.specialization));
    this.eventBus.on('staff:assign', (data) => this.assignToDomain(data.staffId, data.domain));
    this.eventBus.on('staff:unassign', (data) => this.unassignStaff(data.staffId));
    this.eventBus.on('staff:refreshCandidates', () => this.refreshCandidates());
    this.eventBus.on('staff:train', (data) => this.trainStaff(data.staffId));
    this.eventBus.on('staff:praise', (data) => this.praiseStaff(data.staffId));
    this.eventBus.on('staff:initiateTeamBuilding', () => this.initiateTeamBuilding());
    // Off-season scouting events: add scouted specialist candidates to the hire pool
    this.eventBus.on('staff:scoutedCandidate', (candidate) => this.addScoutedCandidate(candidate));
    this.eventBus.on('staff:scoutResult', (data) => {
      if (data?.candidate) this.addScoutedCandidate(data.candidate);
    });
  }

  /**
   * Return the effective level of a staff member, respecting active challenge staffLevelCap.
   */
  getEffectiveLevel(member) {
    if (!member) return 1;
    const rawLevel = member.level ?? 1;
    const cap = this.state.challengeConstraints?.staffLevelCap;
    if (typeof cap === 'number' && cap > 0) {
      return Math.min(rawLevel, cap);
    }
    return rawLevel;
  }

  /**
   * Add a scouted specialist candidate from off-season scouting into the hire pool.
   */
  addScoutedCandidate(rawCandidate) {
    if (!rawCandidate || typeof rawCandidate !== 'object') return null;
    const traitData = STAFF_TRAITS[Math.floor(Math.random() * STAFF_TRAITS.length)];
    const candidate = {
      id: this.nextStaffId++,
      name: rawCandidate.name ?? 'Scouted Specialist',
      speed: rawCandidate.speed ?? 11,
      skill: rawCandidate.skill ?? 11,
      morale: rawCandidate.morale ?? 85,
      xp: rawCandidate.xp ?? 150,
      level: rawCandidate.level ?? 3,
      specialization: rawCandidate.specialization ?? 'general',
      assignedDomain: null,
      hireCost: rawCandidate.hireCost ?? 400,
      wagePerDay: rawCandidate.wagePerDay ?? 140,
      trait: rawCandidate.trait ?? traitData.trait,
      traitDesc: rawCandidate.traitDesc ?? traitData.desc,
      backstory: rawCandidate.backstory ?? 'Recruited by your off-season scouting network.',
      scoutedCandidate: true,
      availableForDays: rawCandidate.availableForDays ?? 10,
      addedOnDay: rawCandidate.addedOnDay ?? (this.state.gameDay ?? 1),
    };
    this.candidates.unshift(candidate);
    this.eventBus.emit('staff:candidatesRefreshed', { candidates: this.candidates, cost: 0 });
    return candidate;
  }

  /**
   * Sync local staff array to state.staffList for StateManager serialization.
   */
  _syncToState() {
    this.state.staffList = this.staff;
  }

  /**
   * Per-tick update: process wage costs, morale, early warning detection.
   */
  update(dt) {
    if (this.state.paused) return;

    // Check for early warnings from specialists (with cooldown)
    this._earlyWarningTimer += dt;
    if (this._earlyWarningTimer >= this._earlyWarningInterval) {
      this._earlyWarningTimer = 0;
      this._checkEarlyWarnings();
    }
  }

  /**
   * Generate a random staff member with procedural name and stats.
   */
  _generateStaff() {
    const firstName = FIRST_NAMES[Math.floor(Math.random() * FIRST_NAMES.length)];
    const lastName = LAST_NAMES[Math.floor(Math.random() * LAST_NAMES.length)];
    let speed = Math.floor(Math.random() * 10) + 1;
    let skill = Math.floor(Math.random() * 10) + 1;
    let morale = Math.floor(Math.random() * 21) + 60; // 60-80

    // Assign a random quirky trait
    const traitData = STAFF_TRAITS[Math.floor(Math.random() * STAFF_TRAITS.length)];
    speed = Math.min(15, speed + (traitData.speedBonus ?? 0));
    skill = Math.min(15, skill + (traitData.skillBonus ?? 0));
    morale = Math.max(40, Math.min(100, morale + (traitData.moraleBonus ?? 0)));

    // Assign a random backstory
    const backstory = STAFF_BACKSTORIES[Math.floor(Math.random() * STAFF_BACKSTORIES.length)];

    const statTotal = speed + skill;
    // Hire cost: $500-2000 based on stats (stats range 2-20, so scale accordingly)
    const hireCost = Math.floor(500 + (statTotal - 2) / 18 * 1500);

    return {
      id: this.nextStaffId++,
      name: `${firstName} ${lastName}`,
      speed,
      skill,
      morale,
      xp: 0,
      level: 1,
      specialization: null,
      assignedDomain: null,
      hireCost,
      wagePerDay: 150, // default wage
      trait: traitData.trait,
      traitDesc: traitData.desc,
      backstory,
    };
  }

  /**
   * Get the cost of the next candidate refresh (first per day is free).
   */
  getRefreshCost() {
    if (this._refreshCount <= 0) return 0;
    return this._refreshBaseCost * this._refreshCount;
  }

  /**
   * Refresh the candidate pool with 3 new random workers.
   * First refresh each day is free; subsequent ones cost increasing money.
   */
  refreshCandidates() {
    const cost = this.getRefreshCost();
    if (cost > 0) {
      if (this.state.money < cost) {
        this.eventBus.emit('ui:message', { text: `Not enough money to refresh ($${cost})`, type: 'warning' });
        return;
      }
      this.state.set('money', this.state.money - cost);
    }

    this._refreshCount++;
    const currentDay = this.state.gameDay ?? 1;
    // Preserve unexpired scouted candidates across candidate refreshes
    const retainedScouted = this.candidates.filter(c => {
      if (!c.scoutedCandidate) return false;
      if (c.availableForDays == null || c.addedOnDay == null) return true;
      return (currentDay - c.addedOnDay) < c.availableForDays;
    });
    this.candidates = [...retainedScouted];
    // Diego vipIntros bonus: 1 extra candidate in the hire pool
    const candidateCount = this.state.storyFlags?.vipIntros ? 4 : 3;
    for (let i = 0; i < candidateCount; i++) {
      this.candidates.push(this._generateStaff());
    }
    this.eventBus.emit('staff:candidatesRefreshed', { candidates: this.candidates, cost });
  }

  /**
   * Hire a candidate by their id from the candidates pool.
   */
  hireCandidateById(candidateId) {
    // Enforce skeleton_crew challenge maxStaff constraint
    const maxStaff = this.state.challengeConstraints?.maxStaff;
    if (typeof maxStaff === 'number' && this.staff.length >= maxStaff) {
      this.eventBus.emit('ui:message', {
        text: `Challenge limit reached: maximum ${maxStaff} staff allowed!`,
        type: 'warning',
      });
      return null;
    }

    const idx = this.candidates.findIndex(c => c.id === candidateId);
    if (idx === -1) return null;

    const candidate = this.candidates[idx];
    if (this.state.money < candidate.hireCost) {
      this.eventBus.emit('ui:message', { text: 'Not enough money to hire!', type: 'warning' });
      return null;
    }

    // Ensure candidate ID doesn't collide with any existing staff
    if (this.staff.some(s => s.id === candidate.id)) {
      candidate.id = this.nextStaffId++;
    }

    this.state.set('money', this.state.money - candidate.hireCost);
    this.candidates.splice(idx, 1);
    this.staff.push(candidate);
    this._syncToState();
    this.state.set('staffCount', this.staff.length);
    this._dailyRepairs.set(candidate.id, 0);

    this.eventBus.emit('staff:hired', candidate);
    return candidate;
  }

  /**
   * Fire a staff member.
   */
  fireStaff(staffId) {
    const idx = this.staff.findIndex(s => s.id === staffId);
    if (idx === -1) return null;
    const [removed] = this.staff.splice(idx, 1);
    this._dailyRepairs.delete(removed.id);
    this._syncToState();
    this.state.set('staffCount', this.staff.length);
    this.eventBus.emit('staff:fired', removed);
    return removed;
  }

  /**
   * Get a staff member by id.
   */
  getStaff(id) {
    return this.staff.find(s => s.id === id) ?? null;
  }

  /**
   * Specialize a staff member (level 3+ required).
   */
  specialize(staffId, specializationKey) {
    const member = this.getStaff(staffId);
    if (!member) return false;
    if (this.getEffectiveLevel(member) < 3) {
      this.eventBus.emit('ui:message', { text: 'Staff must be level 3+ to specialize!', type: 'warning' });
      return false;
    }
    if (!SPECIALIZATIONS[specializationKey]) {
      this.eventBus.emit('ui:message', { text: 'Invalid specialization!', type: 'warning' });
      return false;
    }
    member.specialization = specializationKey;
    this._syncToState();
    this.eventBus.emit('staff:specialized', { staff: member, specialization: specializationKey });
    return true;
  }

  /**
   * Assign a staff member to a filtration domain.
   */
  assignToDomain(staffId, domain) {
    const member = this.getStaff(staffId);
    if (!member) return false;
    member.assignedDomain = domain;
    this._refreshRepairMultipliers();
    this._syncToState();
    this.eventBus.emit('staff:assigned', { staff: member, domain });
    return true;
  }

  /**
   * Unassign a staff member from their domain.
   */
  unassignStaff(staffId) {
    const member = this.getStaff(staffId);
    if (!member) return false;
    member.assignedDomain = null;
    this._refreshRepairMultipliers();
    this._syncToState();
    this.eventBus.emit('staff:unassigned', { staff: member });
    return true;
  }

  // ── Team Building ──────────────────────────────────────────────────────

  /**
   * Initiate a team building activity.
   * Costs $500, gives +5 morale to all staff, 14-day cooldown.
   */
  initiateTeamBuilding() {
    const gameDay = this.state.gameDay ?? 1;
    const lastTB = this.state.lastTeamBuilding ?? 0;
    const daysSince = gameDay - lastTB;

    if (daysSince < TEAM_BUILDING_COOLDOWN) {
      const remaining = TEAM_BUILDING_COOLDOWN - daysSince;
      this.eventBus.emit('ui:message', {
        text: `Team building on cooldown (${remaining} day${remaining !== 1 ? 's' : ''} remaining)`,
        type: 'info',
      });
      return false;
    }

    if (this.state.money < TEAM_BUILDING_COST) {
      this.eventBus.emit('ui:message', {
        text: `Not enough money for team building ($${TEAM_BUILDING_COST})!`,
        type: 'warning',
      });
      return false;
    }

    if (this.staff.length === 0) {
      this.eventBus.emit('ui:message', { text: 'No staff to build a team with!', type: 'info' });
      return false;
    }

    this.state.set('money', this.state.money - TEAM_BUILDING_COST);
    this.state.lastTeamBuilding = gameDay;

    for (const member of this.staff) {
      member.morale = Math.min(100, member.morale + 5);
    }

    this._syncToState();
    this.eventBus.emit('staff:teamBuilding', {});
    this.eventBus.emit('ui:message', {
      text: `Team building day! (+5 morale to all staff, $${TEAM_BUILDING_COST})`,
      type: 'success',
    });
    return true;
  }

  /**
   * Get team building cooldown info.
   * Returns { available, daysRemaining, cost }.
   */
  getTeamBuildingInfo() {
    const gameDay = this.state.gameDay ?? 1;
    const lastTB = this.state.lastTeamBuilding ?? 0;
    const daysSince = gameDay - lastTB;
    const available = daysSince >= TEAM_BUILDING_COOLDOWN;
    const daysRemaining = available ? 0 : TEAM_BUILDING_COOLDOWN - daysSince;
    return { available, daysRemaining, cost: TEAM_BUILDING_COST };
  }

  // ── Morale Tier System ────────────────────────────────────────────────

  /**
   * Get morale tier for a staff member: 'high' (>70), 'normal' (30-70), 'low' (<30).
   */
  getMoraleTier(staff) {
    if (staff.morale > 70) return 'high';
    if (staff.morale < 30) return 'low';
    return 'normal';
  }

  /**
   * Get the trait mechanical effects for a staff member, if any.
   * Returns the effect object from config or null if trait has no mechanical effect.
   */
  getTraitEffects(staff) {
    if (!staff.trait) return null;
    return this.state.config.staffConfig?.traitEffects?.[staff.trait] ?? null;
  }

  // ── Training System ─────────────────────────────────────────────────

  /**
   * Start training a staff member. Costs money, takes game days, grants XP on completion.
   */
  trainStaff(staffId) {
    const member = this.getStaff(staffId);
    if (!member) return false;

    if (member.training) {
      this.eventBus.emit('ui:message', { text: `${member.name} is already in training!`, type: 'warning' });
      return false;
    }

    const config = this.state.config.staffConfig ?? {};
    const cost = config.trainingCost ?? 500;

    if (this.state.money < cost) {
      this.eventBus.emit('ui:message', { text: `Not enough money to train ($${cost})!`, type: 'warning' });
      return false;
    }

    this.state.set('money', this.state.money - cost);
    // Staff Training Center expansion: reduce training days by 1 (minimum 1)
    const hasTrainingCenter = (this.state.purchasedExpansions ?? []).some(p => p.key === 'staffTrainingCenter');
    const baseDays = config.trainingDays ?? 3;
    const trainingDays = hasTrainingCenter ? Math.max(1, baseDays - 1) : baseDays;
    member.training = {
      daysRemaining: trainingDays,
      totalDays: trainingDays,
    };
    this._syncToState();
    this.eventBus.emit('staff:trainingStarted', { staff: member });
    this.eventBus.emit('ui:message', {
      text: `${member.name} has started training (${member.training.totalDays} days, $${cost})`,
      type: 'info',
    });
    return true;
  }

  /**
   * Check if a staff member is currently in training (unavailable for work).
   */
  isTraining(staff) {
    return !!(staff.training && staff.training.daysRemaining > 0);
  }

  // ── Praise Action ───────────────────────────────────────────────────

  /**
   * Praise a staff member: +5 morale, once per day per staff.
   */
  praiseStaff(staffId) {
    const member = this.getStaff(staffId);
    if (!member) return false;

    if (this._dailyPraise.has(staffId)) {
      this.eventBus.emit('ui:message', { text: `Already praised ${member.name} today!`, type: 'info' });
      return false;
    }

    this._dailyPraise.add(staffId);
    member.morale = Math.min(100, member.morale + 5);
    this._syncToState();
    this.eventBus.emit('staff:praised', { staff: member });
    this.eventBus.emit('ui:message', {
      text: `Praised ${member.name}! (+5 morale)`,
      type: 'success',
    });
    return true;
  }

  /**
   * Check if a staff member has already been praised today.
   */
  hasPraisedToday(staffId) {
    return this._dailyPraise.has(staffId);
  }

  // ── Staff Efficiency Bonus (for EconomySystem) ──────────────────────

  /**
   * Calculate staff efficiency bonus for concession revenue.
   * Per domain: if assigned specialist with morale >60, grant +5% bonus.
   * All 4 domains covered = +20% total.
   */
  getStaffEfficiencyBonus() {
    const domainKeys = Object.keys(this.state.config?.filtrationSystems ?? {});
    const domains = domainKeys.length > 0 ? domainKeys : ['air', 'water', 'hvac', 'drainage'];
    let bonus = 0;
    for (const domain of domains) {
      for (const member of this.staff) {
        if (member.assignedDomain !== domain) continue;
        if (this.isTraining(member)) continue;
        if (!member.specialization) continue;
        if (this.getEffectiveLevel(member) < 3) continue;
        if (member.morale <= 60) continue;
        const spec = SPECIALIZATIONS[member.specialization];
        if (spec && spec.domains.includes(domain)) {
          bonus += 0.05; // +5% per domain with a happy specialist
          break; // only one bonus per domain
        }
      }
    }
    return bonus;
  }

  /**
   * Grant XP to a specific staff member and check for level-up.
   */
  grantXP(staffId, amount) {
    const member = this.getStaff(staffId);
    if (!member) return;
    member.xp += amount;
    this._checkLevelUp(member);
  }

  /**
   * Grant XP to all staff.
   */
  grantXPToAll(amount) {
    for (const member of this.staff) {
      member.xp += amount;
      this._checkLevelUp(member);
    }
  }

  /**
   * Check and process level-up for a staff member.
   */
  _checkLevelUp(member) {
    const levelCap = this.state.challengeConstraints?.staffLevelCap;
    if (typeof levelCap === 'number' && levelCap > 0 && member.level >= levelCap) return;

    const thresholdIndex = member.level - 1; // level 1 -> index 0 (threshold 100)
    if (thresholdIndex >= XP_THRESHOLDS.length) return; // max level reached

    const threshold = XP_THRESHOLDS[thresholdIndex];
    if (member.xp >= threshold) {
      member.level++;
      // Randomly boost Speed or Skill
      if (Math.random() < 0.5) {
        member.speed = Math.min(member.speed + 1, 15);
      } else {
        member.skill = Math.min(member.skill + 1, 15);
      }
      this.eventBus.emit('staff:levelUp', { staff: member });
      // Check for further level-ups
      this._checkLevelUp(member);
    }
  }

  /**
   * Handle repair event — grant XP and track daily repairs.
   */
  _onRepair(filter) {
    // Find staff assigned to this filter's domain, or pick first available
    // Training staff are excluded from repair contributions
    const assigned = this.staff.find(s => s.assignedDomain === filter.domain && !this.isTraining(s));
    const worker = assigned ?? this.staff.find(s => !this.isTraining(s));
    if (!worker) return;

    this.grantXP(worker.id, 15);

    const count = (this._dailyRepairs.get(worker.id) ?? 0) + 1;
    this._dailyRepairs.set(worker.id, count);
  }

  /**
   * Handle event survived — grant XP to all staff.
   */
  _onEventSurvived() {
    this.grantXPToAll(10);
  }

  /**
   * New day processing: morale, wages, quit checks, XP for day worked,
   * training countdown, trait effects, good day bonus.
   */
  _onNewDay() {
    this._refreshCount = 0;
    this._dailyPraise.clear();
    const quitters = [];

    // Weekly morale recovery: every 7 game days, all staff get +2 morale
    const gameDay = this.state.gameDay ?? 1;
    if (gameDay > 0 && gameDay % 7 === 0) {
      for (const member of this.staff) {
        if (!this.isTraining(member)) {
          member.morale = Math.min(100, member.morale + WEEKLY_MORALE_RECOVERY);
        }
      }
    }

    // Random morale event: 8% chance per day
    if (this.staff.length > 0 && Math.random() < 0.08) {
      const event = MORALE_EVENTS[Math.floor(Math.random() * MORALE_EVENTS.length)];
      if (event.allStaff) {
        // Team event: applies to all staff
        for (const member of this.staff) {
          member.morale = Math.min(100, member.morale + event.delta);
        }
        this.eventBus.emit('staff:moraleEvent', { memberId: null, event: event.text, delta: event.delta });
        this.eventBus.emit('ui:message', {
          text: `${event.text}! (+${event.delta} morale to all staff)`,
          type: 'success',
        });
      } else {
        // Individual event: random staff member
        const member = this.staff[Math.floor(Math.random() * this.staff.length)];
        member.morale = Math.min(100, member.morale + event.delta);
        this.eventBus.emit('staff:moraleEvent', { memberId: member.id, event: event.text, delta: event.delta });
        this.eventBus.emit('ui:message', {
          text: `${member.name}: ${event.text} (+${event.delta} morale)`,
          type: 'success',
        });
      }
    }

    // Calculate average domain health for "good day" morale bonus
    const domainHealth = this.state.domainHealth ?? {};
    const healthValues = Object.values(domainHealth);
    const avgDomainHealth = healthValues.length > 0
      ? healthValues.reduce((a, b) => a + b, 0) / healthValues.length
      : 50;

    // Check for Dad Joker trait — applies +5 morale to all OTHER staff
    const traitEffects = this.state.config.staffConfig?.traitEffects ?? {};
    const hasDadJoker = this.staff.some(s => s.trait === 'Dad Joker' && !this.isTraining(s));
    const dadJokerBonus = hasDadJoker ? (traitEffects['Dad Joker']?.teamMoralePerDay ?? 5) : 0;

    for (const member of this.staff) {
      // --- Training countdown ---
      if (member.training && member.training.daysRemaining > 0) {
        member.training.daysRemaining--;
        if (member.training.daysRemaining <= 0) {
          // Training complete — grant XP bonus
          let trainingXP = this.state.config.staffConfig?.trainingXP ?? 50;
          // Staff Training Center expansion: 50% more XP on training completion
          const hasTrainingCenter = (this.state.purchasedExpansions ?? []).some(p => p.key === 'staffTrainingCenter');
          if (hasTrainingCenter) trainingXP = Math.floor(trainingXP * 1.5);
          member.xp += trainingXP;
          this._checkLevelUp(member);
          member.training = null;
          this.eventBus.emit('staff:trainingComplete', { staff: member });
          this.eventBus.emit('ui:message', {
            text: `${member.name} completed training! (+${trainingXP} XP)`,
            type: 'success',
          });
        }
        // Training staff skip normal daily XP/morale processing
        continue;
      }

      // Grant daily XP (3 base + skill bonus)
      member.xp += 3 + Math.floor(member.skill / 5);
      this._checkLevelUp(member);

      // Morale recovery: +1/day base, plus story bonus (Diego relationship)
      // _storyMoraleBoost is 0.05 when active; *20 gives +1/day gentle boost
      const dailyMoraleRecovery = 1 + Math.floor(this._storyMoraleBoost * 20);
      member.morale = Math.min(100, member.morale + dailyMoraleRecovery);

      // Good day bonus: +3 morale if average domain health >60%
      if (avgDomainHealth > 60) {
        member.morale = Math.min(100, member.morale + 3);
      }

      // Dad Joker trait: +5 morale to all other staff (not the joker themselves)
      if (dadJokerBonus > 0 && member.trait !== 'Dad Joker') {
        member.morale = Math.min(100, member.morale + dadJokerBonus);
      }

      // Wage-based morale
      if (member.wagePerDay > GOOD_WAGE_THRESHOLD) {
        member.morale = Math.min(100, member.morale + 3);
      }
      if (member.wagePerDay < MIN_WAGE_THRESHOLD) {
        const wagePenalty = member.morale < 30 ? 1 : 2;
        member.morale = Math.max(0, member.morale - wagePenalty);
      }

      // Overwork penalty (Early Bird gets 1 free repair before overwork)
      // Morale decay softening: halve decay when morale already below 30
      const repairs = this._dailyRepairs.get(member.id) ?? 0;
      const earlyBirdEffect = traitEffects['Early Bird'];
      const freeRepairs = (member.trait === 'Early Bird' && earlyBirdEffect) ? (earlyBirdEffect.freeRepairsPerDay ?? 1) : 0;
      if (repairs > OVERWORK_THRESHOLD + freeRepairs) {
        const overworkPenalty = member.morale < 30 ? 2 : 5;
        member.morale = Math.max(0, member.morale - overworkPenalty);
      }

      // Crisis morale loss is handled via event:crisis listener if needed

      // Quit check
      if (member.morale < MORALE_QUIT_THRESHOLD && Math.random() < MORALE_QUIT_CHANCE) {
        quitters.push(member);
      }
    }

    // Process quitters
    for (const quitter of quitters) {
      const idx = this.staff.findIndex(s => s.id === quitter.id);
      if (idx !== -1) {
        this.staff.splice(idx, 1);
        this._dailyRepairs.delete(quitter.id);
        this.eventBus.emit('staff:quit', quitter);
        this.eventBus.emit('ui:message', {
          text: `${quitter.name} quit due to low morale!`,
          type: 'warning',
        });
      }
    }

    // Sync and update staffCount
    this._syncToState();
    this.state.set('staffCount', this.staff.length);

    this._refreshRepairMultipliers();

    // Reset daily repair counters
    this._dailyRepairs.clear();
    for (const member of this.staff) {
      this._dailyRepairs.set(member.id, 0);
    }
  }

  /**
   * Apply morale hit from a crisis event.
   */
  applyCrisisMorale() {
    for (const member of this.staff) {
      member.morale = Math.max(0, member.morale - 3);
    }
  }

  /**
   * Apply morale boost from a game day win.
   */
  applyWinBonus() {
    for (const member of this.staff) {
      member.morale = Math.min(100, member.morale + 5);
    }
  }

  /**
   * Check for early warnings from specialists.
   * Specialists can detect filter problems 1 inning early.
   */
  _checkEarlyWarnings() {
    for (const member of this.staff) {
      if (!member.specialization || !member.assignedDomain) continue;
      if (this.isTraining(member)) continue;

      const spec = SPECIALIZATIONS[member.specialization];
      if (!spec || !spec.domains.includes(member.assignedDomain)) continue;

      // Check filters in assigned domain for degraded/warning state
      for (const filter of this.state.filters) {
        if (filter.domain !== member.assignedDomain) continue;
        if (filter.condition <= 0) continue;

        const ratio = filter.maxCondition > 0 ? filter.condition / filter.maxCondition : 0;
        // Early warning at 30-45% (before the 25% warning threshold)
        if (ratio > 0.30 && ratio < 0.45) {
          // Only warn once per filter until it's repaired (exits the warning range)
          if (this._warnedFilters.has(filter.id)) continue;
          this._warnedFilters.add(filter.id);
          this.eventBus.emit('staff:earlyWarning', {
            staff: member,
            filter,
            message: `${member.name} detected an issue with a ${filter.domain} filter!`,
          });
        } else {
          // Filter is outside warning range — allow future re-warning
          this._warnedFilters.delete(filter.id);
        }
      }
    }
  }

  /**
   * Recompute repair speed multipliers for all domains immediately.
   */
  _refreshRepairMultipliers() {
    this.state.staffRepairMultipliers = {};
    const domainKeys = Object.keys(this.state.config?.filtrationSystems ?? {});
    const domains = domainKeys.length > 0 ? domainKeys : ['air', 'water', 'hvac', 'drainage'];
    for (const domain of domains) {
      this.state.staffRepairMultipliers[domain] = this.getRepairSpeedMultiplier(domain);
    }
    // Update staff efficiency bonus for EconomySystem concession revenue
    this.state._staffEfficiencyBonus = this.getStaffEfficiencyBonus();
  }

  /**
   * Get repair speed multiplier for a given domain.
   * Specialists in the matching domain repair 50% faster.
   * Morale tier: high (>70) +10%, low (<30) -15%.
   * Trait effects: Perfectionist -10%, Speed Demon +25%, Quiet Type +20%.
   */
  getRepairSpeedMultiplier(domain) {
    // Research bonus from config (modified by ResearchSystem)
    const configBonus = this.state.config?.staff?.repairSpeedPerStaff ?? 1.0;
    let multiplier = configBonus * (this._storyRepairSpeedBonus ?? 1.0); // Rusty relationship bonus
    const traitEffects = this.state.config.staffConfig?.traitEffects ?? {};

    for (const member of this.staff) {
      if (member.assignedDomain !== domain) continue;
      if (this.isTraining(member)) continue;

      const effLevel = this.getEffectiveLevel(member);

      // Specialization bonus: 50% faster (disabled when challenge caps level below 3)
      if (member.specialization && effLevel >= 3) {
        const spec = SPECIALIZATIONS[member.specialization];
        if (spec && spec.domains.includes(domain)) {
          multiplier *= 1.5;
        }
      }

      // Morale tier bonus/penalty
      const tier = this.getMoraleTier(member);
      if (tier === 'high') multiplier *= 1.10;  // +10%
      else if (tier === 'low') multiplier *= 0.85; // -15%

      // Trait-based speed modifiers
      const effect = member.trait ? traitEffects[member.trait] : null;
      if (effect) {
        if (effect.repairSpeed) multiplier *= (1 + effect.repairSpeed);
        if (effect.personalRepairSpeed) multiplier *= (1 + effect.personalRepairSpeed);
      }

      // Rusty's Retirement Clock expansion: level 3+ staff get +20% effectiveness
      const hasRetirementClock = (this.state.purchasedExpansions ?? []).some(p => p.key === 'rustysRetirementClock');
      if (hasRetirementClock && effLevel >= 3) {
        multiplier *= 1.2;
      }

      break; // only apply one worker's effects per domain
    }
    return multiplier;
  }

  /**
   * Get the staff member assigned to a domain (for mini-game XP).
   */
  getAssignedStaff(domain) {
    return this.staff.find(s => s.assignedDomain === domain) ?? null;
  }

  /**
   * Get the effective daily wage for a staff member after morale/specialization modifiers.
   * Returns { baseWage, moraleMult, specMult, effectiveWage }.
   */
  getEffectiveWage(member) {
    const baseWage = member.wagePerDay;

    // Morale modifier: >80 = 1.1x (premium pay for happy workers), <30 = 0.9x (discounted but turnover risk)
    let moraleMult = 1.0;
    if (member.morale > 80) moraleMult = 1.1;
    else if (member.morale < 30) moraleMult = 0.9;

    // Specialization modifier: general = 1.0x, specialist (named spec) = 1.15x, expert (level 5+) = 1.25x
    const effLevel = this.getEffectiveLevel(member);
    let specMult = 1.0;
    if (member.specialization && effLevel >= 3) {
      if (effLevel >= 5) {
        specMult = 1.25; // expert
      } else {
        specMult = 1.15; // specialist
      }
    }

    const effectiveWage = Math.floor(baseWage * moraleMult * specMult);
    return { baseWage, moraleMult, specMult, effectiveWage };
  }

  /**
   * Calculate total daily wage cost (with morale/specialization modifiers).
   */
  getTotalDailyWages() {
    let total = 0;
    for (const member of this.staff) {
      total += this.getEffectiveWage(member).effectiveWage;
    }
    return total;
  }

  /**
   * Serialize staff state for save/load.
   */
  serialize() {
    return {
      staff: this.staff.map(s => ({ ...s })),
      nextStaffId: this.nextStaffId,
      candidates: this.candidates.map(c => ({ ...c })),
      lastTeamBuilding: this.state.lastTeamBuilding ?? 0,
    };
  }

  /**
   * Restore staff state from save data.
   */
  deserialize(data) {
    if (!data) return;
    this.staff = Array.isArray(data.staff) ? data.staff : [];
    this.nextStaffId = data.nextStaffId ?? 1;
    this.candidates = Array.isArray(data.candidates) ? data.candidates : [];
    this.state.lastTeamBuilding = data.lastTeamBuilding ?? 0;
    this._dailyRepairs.clear();
    for (const member of this.staff) {
      this._dailyRepairs.set(member.id, 0);
    }
    this._syncToState();
    this.state.set('staffCount', this.staff.length);
  }
}

/**
 * Export specialization definitions for UI.
 */
export { SPECIALIZATIONS, XP_THRESHOLDS };
