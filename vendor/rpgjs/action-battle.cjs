// RPG-JS @rpgjs/action-battle 5.3.2 (4d8e0525e87f2423c412268a55c80061f9c784c1) MIT. See LICENSE.
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// build/engine.ts
var engine_exports = {};
__export(engine_exports, {
  Hits: () => ActionBattleHitTracker,
  acquire: () => acquireActionBattleAttackSlot,
  attackId: () => createActionBattleAttackId,
  immune: () => isActionBattleEntityInvincible,
  profile: () => normalizeActionBattleAttackProfile,
  protect: () => setActionBattleInvincibility,
  release: () => releaseActionBattleAttackSlot,
  schedule: () => scheduleActionBattleStartup
});
module.exports = __toCommonJS(engine_exports);

// rpgjs/packages/action-battle/src/core/hit-reaction.ts
var DEFAULT_ACTION_BATTLE_HIT_REACTION = {
  invincibilityMs: 250,
  hitstunMs: 150,
  staggerPower: 1
};
var STATE_KEY = "__actionBattleHitReaction";
var isFiniteNumber = (value) => typeof value === "number" && Number.isFinite(value);
var nonNegativeMs = (value, fallback) => isFiniteNumber(value) ? Math.max(0, value) : fallback;
var nonNegativeValue = (value, fallback) => isFiniteNumber(value) ? Math.max(0, value) : fallback;
var getRuntimeState = (entity) => {
  if (!entity[STATE_KEY]) {
    entity[STATE_KEY] = {
      invincibleUntil: 0
    };
  }
  return entity[STATE_KEY];
};
function normalizeActionBattleHitReaction(reaction, defaults = DEFAULT_ACTION_BATTLE_HIT_REACTION) {
  return {
    invincibilityMs: nonNegativeMs(
      reaction?.invincibilityMs,
      defaults.invincibilityMs
    ),
    hitstunMs: nonNegativeMs(reaction?.hitstunMs, defaults.hitstunMs),
    staggerPower: nonNegativeValue(
      reaction?.staggerPower,
      defaults.staggerPower
    )
  };
}
function isActionBattleEntityInvincible(entity, now = Date.now()) {
  if (!entity) return false;
  return getRuntimeState(entity).invincibleUntil > now;
}
function setActionBattleInvincibility(entity, durationMs, now = Date.now()) {
  if (!entity || durationMs <= 0) return;
  const state = getRuntimeState(entity);
  state.invincibleUntil = Math.max(state.invincibleUntil, now + durationMs);
}

// rpgjs/packages/action-battle/src/core/attack-profile.ts
var DEFAULT_ACTION_BATTLE_ATTACK_PROFILE = {
  id: "basic",
  startupMs: 0,
  activeMs: 120,
  recoveryMs: 230,
  cooldownMs: 350,
  movementLock: true,
  directionLock: true,
  animationKey: "attack",
  hitPolicy: "oncePerTarget",
  damageMultiplier: 1,
  knockbackMultiplier: 1,
  reaction: DEFAULT_ACTION_BATTLE_HIT_REACTION,
  control: {
    movementLock: "full",
    directionLock: "full",
    moveCancelsRecovery: false,
    dodgeCancelsRecovery: true,
    inputBufferMs: 140
  },
  totalDurationMs: 350
};
var isFiniteNumber2 = (value) => typeof value === "number" && Number.isFinite(value);
var nonNegativeMs2 = (value, fallback) => isFiniteNumber2(value) ? Math.max(0, value) : fallback;
var positiveMs = (value, fallback) => isFiniteNumber2(value) ? Math.max(1, value) : fallback;
var nonNegativeMultiplier = (value, fallback) => isFiniteNumber2(value) ? Math.max(0, value) : fallback;
var resolveHitPolicy = (value) => value === "allowRepeatHits" ? "allowRepeatHits" : "oncePerTarget";
var resolveAnimationKey = (value) => value ?? DEFAULT_ACTION_BATTLE_ATTACK_PROFILE.animationKey;
var resolveControlLock = (value, legacyEnabled) => value === "none" || value === "active" || value === "full" ? value : legacyEnabled ? "full" : "none";
var normalizeControl = (control, movementLock, directionLock) => ({
  movementLock: resolveControlLock(control?.movementLock, movementLock),
  directionLock: resolveControlLock(control?.directionLock, directionLock),
  moveCancelsRecovery: control?.moveCancelsRecovery ?? false,
  dodgeCancelsRecovery: control?.dodgeCancelsRecovery ?? true,
  inputBufferMs: nonNegativeMs2(control?.inputBufferMs, 140)
});
function normalizeActionBattleAttackProfile(profile = {}, fallbacks = {}) {
  const startupMs = nonNegativeMs2(
    profile.startupMs,
    DEFAULT_ACTION_BATTLE_ATTACK_PROFILE.startupMs
  );
  const activeMs = positiveMs(
    profile.activeMs,
    DEFAULT_ACTION_BATTLE_ATTACK_PROFILE.activeMs
  );
  const legacyDuration = nonNegativeMs2(
    fallbacks.lockDurationMs,
    DEFAULT_ACTION_BATTLE_ATTACK_PROFILE.totalDurationMs
  );
  const fallbackRecoveryMs = Math.max(0, legacyDuration - startupMs - activeMs);
  const recoveryMs = nonNegativeMs2(profile.recoveryMs, fallbackRecoveryMs);
  const totalDurationMs = startupMs + activeMs + recoveryMs;
  const cooldownMs = nonNegativeMs2(profile.cooldownMs, totalDurationMs);
  const hitboxes = profile.hitboxes ?? fallbacks.hitboxes;
  const movementLock = profile.movementLock ?? fallbacks.lockMovement ?? DEFAULT_ACTION_BATTLE_ATTACK_PROFILE.movementLock;
  const directionLock = profile.directionLock ?? DEFAULT_ACTION_BATTLE_ATTACK_PROFILE.directionLock;
  const normalized = {
    id: profile.id || fallbacks.id || DEFAULT_ACTION_BATTLE_ATTACK_PROFILE.id,
    startupMs,
    activeMs,
    recoveryMs,
    cooldownMs,
    movementLock,
    directionLock,
    animationKey: resolveAnimationKey(profile.animationKey),
    hitPolicy: resolveHitPolicy(profile.hitPolicy),
    damageMultiplier: nonNegativeMultiplier(
      profile.damageMultiplier,
      DEFAULT_ACTION_BATTLE_ATTACK_PROFILE.damageMultiplier
    ),
    knockbackMultiplier: nonNegativeMultiplier(
      profile.knockbackMultiplier,
      DEFAULT_ACTION_BATTLE_ATTACK_PROFILE.knockbackMultiplier
    ),
    reaction: normalizeActionBattleHitReaction(profile.reaction),
    control: normalizeControl(profile.control, movementLock, directionLock),
    totalDurationMs
  };
  if (hitboxes) {
    normalized.hitboxes = hitboxes;
  }
  return normalized;
}

// rpgjs/packages/action-battle/src/core/attack-runtime.ts
function scheduleActionBattleStartup(profile, callback, scheduler = setTimeout) {
  if (profile.startupMs <= 0) {
    callback();
    return null;
  }
  return scheduler(callback, profile.startupMs);
}
var attackIdCounter = 0;
function createActionBattleAttackId(attackerId, profileId) {
  attackIdCounter++;
  return `${attackerId ?? "unknown"}:${profileId}:${Date.now()}:${attackIdCounter}`;
}
var getTargetKey = (target) => {
  if (!target || target.id === void 0 || target.id === null) return null;
  return String(target.id);
};
var ActionBattleHitTracker = class {
  constructor(hitPolicy) {
    this.hitPolicy = hitPolicy;
  }
  hitTargets = /* @__PURE__ */ new Set();
  canHit(target) {
    if (this.hitPolicy === "allowRepeatHits") return true;
    const key = getTargetKey(target);
    return !key || !this.hitTargets.has(key);
  }
  recordHit(target) {
    const key = getTargetKey(target);
    if (key) {
      this.hitTargets.add(key);
    }
  }
  tryHit(target) {
    if (!this.canHit(target)) return false;
    this.recordHit(target);
    return true;
  }
};

// rpgjs/packages/action-battle/src/core/combat-director.ts
var directors = /* @__PURE__ */ new WeakMap();
var normalize = (options = {}) => ({
  enabled: options.enabled !== false,
  maxConcurrentAttackers: Math.max(
    1,
    Math.floor(options.maxConcurrentAttackers ?? 1)
  ),
  slotDurationMs: Math.max(100, options.slotDurationMs ?? 1200)
});
var prune = (slots, now) => {
  for (const [attackerId, slot] of slots) {
    if (slot.expiresAt <= now) slots.delete(attackerId);
  }
};
var acquireActionBattleAttackSlot = (attacker, target, options = {}, now = Date.now()) => {
  const config = normalize(options);
  if (!config.enabled) return true;
  const map = attacker.getCurrentMap?.();
  if (!map) return true;
  let director = directors.get(map);
  if (!director) {
    director = /* @__PURE__ */ new Map();
    directors.set(map, director);
  }
  let slots = director.get(target.id);
  if (!slots) {
    slots = /* @__PURE__ */ new Map();
    director.set(target.id, slots);
  }
  prune(slots, now);
  const current = slots.get(attacker.id);
  if (current) {
    current.expiresAt = now + config.slotDurationMs;
    return true;
  }
  if (slots.size >= config.maxConcurrentAttackers) return false;
  slots.set(attacker.id, {
    attackerId: attacker.id,
    expiresAt: now + config.slotDurationMs
  });
  return true;
};
var releaseActionBattleAttackSlot = (attacker, target) => {
  const map = attacker.getCurrentMap?.();
  if (!map) return;
  const director = directors.get(map);
  if (!director) return;
  if (target) {
    director.get(target.id)?.delete(attacker.id);
    return;
  }
  for (const slots of director.values()) {
    slots.delete(attacker.id);
  }
};
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  Hits,
  acquire,
  attackId,
  immune,
  profile,
  protect,
  release,
  schedule
});
