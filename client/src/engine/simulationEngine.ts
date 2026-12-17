import {
  BASE_CLOAK_DURATION_SEC,
  BASE_SCAN_COOLDOWN_SEC,
  BASE_SCAN_RADIUS_M,
  BOT_COLORS,
  BOT_NAMES,
  CLOAK_COOLDOWN_SEC,
  getZoneRadiiForArena,
  TAG_MAX_DISTANCE_M,
  UPGRADED_CLOAK_DURATION_SEC,
  UPGRADED_SCAN_COOLDOWN_SEC,
  UPGRADED_SCAN_RADIUS_M,
} from '../data/gameConfig';
import {
  ActiveRole,
  Coordinates,
  MatchConfig,
  MatchParticipant,
  MatchPhase,
  MatchResultSummary,
  UpgradeId,
} from '../types/game';
import {
  bearingDegrees,
  distanceMeters,
  moveCoordinate,
  randomPointInCircle,
} from '../utils/geo';

export interface SimulationSnapshot {
  matchId: string;
  phase: MatchPhase;
  phaseIndex: number;
  phaseRemainingSec: number;
  elapsedSec: number;
  zoneCenter: Coordinates;
  zoneRadius: number;
  targetZoneRadius: number;
  participants: MatchParticipant[];
  humanId: string;
  humanRole: ActiveRole;
  distanceWalked: number;
  scansUsed: number;
  cloaksUsed: number;
  lastScanAt: number | null;
  lastScanRadius: number;
  winner: 'hiders' | 'seeker' | null;
  events: Array<{ text: string; tone: 'green' | 'blue' | 'orange' | 'red' | 'purple'; sound?: 'start' | 'scan' | 'tag' | 'cloak' | 'warning' }>;
}

interface PhaseScheduleItem {
  phase: MatchPhase;
  durationSec: number;
  radiusIndex: number;
}

export function getPhaseSchedule(pace: 'demo' | 'standard'): PhaseScheduleItem[] {
  if (pace === 'demo') {
    return [
      { phase: 'HIDER_SCATTER', durationSec: 12, radiusIndex: 0 },
      { phase: 'SEEKER_RELEASE', durationSec: 3, radiusIndex: 0 },
      { phase: 'ACTIVE_SEARCH', durationSec: 20, radiusIndex: 1 },
      { phase: 'ZONE_SHRINKING', durationSec: 22, radiusIndex: 2 },
      { phase: 'ZONE_SHRINKING', durationSec: 22, radiusIndex: 3 },
      { phase: 'FINAL_CIRCLE', durationSec: 25, radiusIndex: 4 },
    ];
  }
  return [
    { phase: 'HIDER_SCATTER', durationSec: 12, radiusIndex: 0 },
    { phase: 'SEEKER_RELEASE', durationSec: 4, radiusIndex: 0 },
    { phase: 'ACTIVE_SEARCH', durationSec: 40, radiusIndex: 1 },
    { phase: 'ZONE_SHRINKING', durationSec: 45, radiusIndex: 2 },
    { phase: 'ZONE_SHRINKING', durationSec: 45, radiusIndex: 3 },
    { phase: 'FINAL_CIRCLE', durationSec: 40, radiusIndex: 4 },
  ];
}

export function createInitialMatchSnapshot(
  config: MatchConfig,
  humanId: string,
  humanName: string,
  initialHumanCoords?: Coordinates
): SimulationSnapshot {
  const center: Coordinates = {
    lat: config.preset.lat,
    lng: config.preset.lng,
  };
  const radii = getZoneRadiiForArena(config.arenaSize);
  const initialRadius = radii[0];

  const resolvedRole: ActiveRole =
    config.role === 'random'
      ? Math.random() < 0.5
        ? 'hider'
        : 'seeker'
      : config.role;

  const participants: MatchParticipant[] = [];

  const humanSpawn =
    initialHumanCoords ||
    (resolvedRole === 'seeker'
      ? center
      : randomPointInCircle(center, initialRadius * 0.2, initialRadius * 0.65));

  participants.push({
    id: humanId,
    name: humanName,
    role: resolvedRole,
    isBot: false,
    isHuman: true,
    lat: humanSpawn.lat,
    lng: humanSpawn.lng,
    alive: true,
    cloakedUntil: 0,
    cloakCooldownUntil: 0,
    scanCooldownUntil: 0,
    zoneHealth: 100,
    outsideZoneSince: null,
    taggedCount: 0,
    avatarColor: '#58cc02',
    detectedUntil: 0,
    wanderAngle: Math.random() * 360,
  });

  // Spawn remote human room members (multiplayer rooms)
  if (config.roomMembers && config.roomMembers.length > 0) {
    for (const member of config.roomMembers) {
      if (member.id === humanId) continue;
      const memberSpawn =
        member.role === 'seeker'
          ? center
          : randomPointInCircle(center, initialRadius * 0.25, initialRadius * 0.72);
      participants.push({
        id: member.id,
        name: member.username,
        role: member.role,
        isBot: false,
        isHuman: false,
        lat: memberSpawn.lat,
        lng: memberSpawn.lng,
        alive: true,
        cloakedUntil: 0,
        cloakCooldownUntil: 0,
        scanCooldownUntil: 0,
        zoneHealth: 100,
        outsideZoneSince: null,
        taggedCount: 0,
        avatarColor: member.avatarColor || '#1cb0f6',
        detectedUntil: member.role === 'seeker' ? Date.now() + 9999999 : 0,
        wanderAngle: 0,
      });
    }
  }

  // Spawn AI bots only if includeBots is not explicitly false
  if (config.includeBots !== false) {
    const hasHumanSeeker = participants.some((p) => p.role === 'seeker');
    // Ensure 1 Seeker and config.hiderCount Hiders total
    if (!hasHumanSeeker) {
      // Spawn 1 bot seeker at center
      participants.push({
        id: 'bot_seeker',
        name: 'Seeker_Bot',
        role: 'seeker',
        isBot: true,
        isHuman: false,
        lat: center.lat,
        lng: center.lng,
        alive: true,
        cloakedUntil: 0,
        cloakCooldownUntil: 0,
        scanCooldownUntil: 0,
        zoneHealth: 100,
        outsideZoneSince: null,
        taggedCount: 0,
        avatarColor: '#ff4b4b',
        detectedUntil: Date.now() + 9999999,
        wanderAngle: Math.random() * 360,
      });
    }

    const existingHiderCount = participants.filter((p) => p.role === 'hider').length;
    const hiderBotsNeeded = Math.max(0, config.hiderCount - existingHiderCount);

    for (let i = 0; i < hiderBotsNeeded; i++) {
      const pt = randomPointInCircle(
        center,
        initialRadius * 0.25,
        initialRadius * 0.72
      );
      participants.push({
        id: `bot_hider_${i + 1}`,
        name: BOT_NAMES[i % BOT_NAMES.length],
        role: 'hider',
        isBot: true,
        isHuman: false,
        lat: pt.lat,
        lng: pt.lng,
        alive: true,
        cloakedUntil: 0,
        cloakCooldownUntil: 0,
        scanCooldownUntil: 0,
        zoneHealth: 100,
        outsideZoneSince: null,
        taggedCount: 0,
        avatarColor: BOT_COLORS[i % BOT_COLORS.length],
        detectedUntil: 0,
        wanderAngle: Math.random() * 360,
      });
    }
  }

  return {
    matchId:
      config.roomMatchId ||
      `match_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    phase: 'HIDER_SCATTER',
    phaseIndex: 0,
    phaseRemainingSec: 12,
    elapsedSec: 0,
    zoneCenter: center,
    zoneRadius: initialRadius,
    targetZoneRadius: initialRadius,
    participants,
    humanId,
    humanRole: resolvedRole,
    distanceWalked: 0,
    scansUsed: 0,
    cloaksUsed: 0,
    lastScanAt: null,
    lastScanRadius: BASE_SCAN_RADIUS_M,
    winner: null,
    events: [{ text: 'Hiders are scattering…', tone: 'blue', sound: 'start' }],
  };
}

export function stepSimulation(
  prev: SimulationSnapshot,
  dtSec: number,
  nowMs: number,
  config: MatchConfig,
  ownedUpgrades: UpgradeId[],
  joystickVector: { x: number; y: number }
): SimulationSnapshot {
  if (prev.phase === 'MATCH_COMPLETE') return prev;

  const schedule = getPhaseSchedule(config.pace);
  const radii = getZoneRadiiForArena(config.arenaSize);
  const events: SimulationSnapshot['events'] = [];

  let phaseIndex = prev.phaseIndex;
  let phase: MatchPhase = prev.phase;
  let phaseRemainingSec = prev.phaseRemainingSec - dtSec;
  let targetZoneRadius = prev.targetZoneRadius;

  if (phaseRemainingSec <= 0) {
    if (phaseIndex + 1 < schedule.length) {
      phaseIndex += 1;
      const nextItem = schedule[phaseIndex];
      phase = nextItem.phase;
      phaseRemainingSec = nextItem.durationSec;
      targetZoneRadius = radii[nextItem.radiusIndex];

      if (phase === 'SEEKER_RELEASE') {
        events.push({ text: 'Seeker released!', tone: 'red', sound: 'warning' });
      } else if (phase === 'ZONE_SHRINKING') {
        events.push({ text: 'Zone shrinking!', tone: 'orange', sound: 'warning' });
      } else if (phase === 'FINAL_CIRCLE') {
        events.push({
          text: 'Final circle! Stay inside!',
          tone: 'red',
          sound: 'warning',
        });
      }
    } else {
      // Time expired in Final Circle -> surviving hiders win!
      const aliveHiders = prev.participants.filter(
        (p) => p.role === 'hider' && p.alive
      );
      return {
        ...prev,
        phase: 'MATCH_COMPLETE',
        phaseRemainingSec: 0,
        winner: aliveHiders.length > 0 ? 'hiders' : 'seeker',
        events: [
          {
            text:
              aliveHiders.length > 0
                ? 'Time up! Hiders survived!'
                : 'Seeker cleared the arena!',
            tone: aliveHiders.length > 0 ? 'green' : 'red',
          },
        ],
      };
    }
  }

  // Smoothly interpolate zone radius towards target
  const radiusDiff = targetZoneRadius - prev.zoneRadius;
  const shrinkRate = Math.max(3, Math.abs(radiusDiff) * 0.25) * dtSec;
  const zoneRadius =
    Math.abs(radiusDiff) <= shrinkRate
      ? targetZoneRadius
      : prev.zoneRadius + Math.sign(radiusDiff) * shrinkRate;

  const hasZoneShield = ownedUpgrades.includes('zone_shield');
  const humanSpeedMps = 7.8; // brisk arcade simulation pace (meters/sec)
  const botBaseSpeedMps = 5.4 * (config.botSpeedMultiplier || 1);
  const arenaScale = Math.max(1, config.arenaSize / 300);

  let distanceWalked = prev.distanceWalked;
  const participants = prev.participants.map((p) => ({ ...p }));

  const seeker = participants.find((p) => p.role === 'seeker');

  // Move participants
  for (const p of participants) {
    if (!p.alive) continue;

    if (p.isHuman && config.mode === 'simulation') {
      const mag = Math.hypot(joystickVector.x, joystickVector.y);
      if (mag > 0.08) {
        const clampedMag = Math.min(1, mag);
        // joystick y is negative upward on screen; bearing 0 = North (up)
        const angleRad = Math.atan2(joystickVector.x, -joystickVector.y);
        const bearing = ((angleRad * 180) / Math.PI + 360) % 360;
        const stepM = humanSpeedMps * clampedMag * dtSec;
        const nextPt = moveCoordinate({ lat: p.lat, lng: p.lng }, stepM, bearing);
        // Clamp within generous 1.4x initial arena so player can't walk off Pune map
        if (distanceMeters(prev.zoneCenter, nextPt) <= config.arenaSize * 1.35) {
          p.lat = nextPt.lat;
          p.lng = nextPt.lng;
          distanceWalked += stepM;
        }
      }
    } else if (p.isBot) {
      if (p.role === 'seeker') {
        // Seeker waits during HIDER_SCATTER, but still evaluates zone health below
        if (phase !== 'HIDER_SCATTER') {
          // Bot seeker periodically scans
          if (nowMs >= p.scanCooldownUntil) {
            p.scanCooldownUntil = nowMs + 11000;
            for (const h of participants) {
              if (
                h.role === 'hider' &&
                h.alive &&
                h.cloakedUntil < nowMs &&
                distanceMeters(p, h) <= BASE_SCAN_RADIUS_M
              ) {
                h.detectedUntil = nowMs + 5000;
              }
            }
          }

          // Find nearest visible/detected hider
          const visibleHiders = participants
            .filter((h) => h.role === 'hider' && h.alive && h.cloakedUntil < nowMs)
            .sort((a, b) => distanceMeters(p, a) - distanceMeters(p, b));

          let moveBearing = p.wanderAngle;
          if (visibleHiders.length > 0) {
            const target = visibleHiders[0];
            const dist = distanceMeters(p, target);
            if (dist < 220 || target.detectedUntil > nowMs) {
              moveBearing = bearingDegrees(p, target);
            } else {
              p.wanderAngle = (p.wanderAngle + (Math.random() - 0.5) * 45 + 360) % 360;
              moveBearing = p.wanderAngle;
            }

            // Bot seeker tags hider if within 15m during active phases
            if (dist <= TAG_MAX_DISTANCE_M && phase !== 'SEEKER_RELEASE') {
              target.alive = false;
              p.taggedCount += 1;
              events.push({
                text: `${p.name} tagged ${target.name}!`,
                tone: target.isHuman ? 'red' : 'orange',
                sound: 'tag',
              });
            }
          }

          // Keep bot seeker inside shrinking safe zone
          const distFromCenter = distanceMeters(prev.zoneCenter, p);
          const safeLimit = Math.min(zoneRadius, targetZoneRadius) * 0.8;
          const outsideCurrentZone = distFromCenter > zoneRadius;
          const returningToZone = outsideCurrentZone || distFromCenter > safeLimit;
          if (returningToZone) {
            moveBearing = bearingDegrees(p, prev.zoneCenter);
          }

          const stepSpeed = outsideCurrentZone
            ? Math.max(botBaseSpeedMps * 1.5, 8.5 * arenaScale)
            : returningToZone
              ? Math.max(botBaseSpeedMps * 1.25, 6.5 * arenaScale)
              : botBaseSpeedMps * 1.08;
          const nextPt = moveCoordinate(p, stepSpeed * dtSec, moveBearing);
          p.lat = nextPt.lat;
          p.lng = nextPt.lng;
        }
      } else {
        // Bot hider behavior
        const distFromCenter = distanceMeters(prev.zoneCenter, p);
        const distToSeeker = seeker ? distanceMeters(p, seeker) : 999;
        const safeLimit = Math.min(zoneRadius, targetZoneRadius) * 0.78;
        const outsideCurrentZone = distFromCenter > zoneRadius;
        const returningToZone = outsideCurrentZone || distFromCenter > safeLimit;

        // Strategic cloak if seeker is getting close
        if (
          phase !== 'HIDER_SCATTER' &&
          distToSeeker < 62 &&
          nowMs >= p.cloakCooldownUntil
        ) {
          p.cloakedUntil = nowMs + BASE_CLOAK_DURATION_SEC * 1000;
          p.cloakCooldownUntil = nowMs + CLOAK_COOLDOWN_SEC * 1000;
        }

        let moveBearing = p.wanderAngle;
        if (returningToZone) {
          // Return toward safe zone center when zone shrinks or bot is outside
          moveBearing = bearingDegrees(p, prev.zoneCenter);
        } else if (seeker && distToSeeker < 95 && phase !== 'HIDER_SCATTER') {
          // Run away from seeker
          moveBearing = (bearingDegrees(seeker, p) + (Math.random() - 0.5) * 30 + 360) % 360;
        } else {
          p.wanderAngle = (p.wanderAngle + (Math.random() - 0.5) * 40 + 360) % 360;
          moveBearing = p.wanderAngle;
        }

        const speed = outsideCurrentZone
          ? Math.max(botBaseSpeedMps * 1.5, 8.5 * arenaScale)
          : returningToZone
            ? Math.max(botBaseSpeedMps * 1.25, 6.5 * arenaScale)
            : phase === 'HIDER_SCATTER'
              ? botBaseSpeedMps * 1.25
              : botBaseSpeedMps * 0.92;
        const nextPt = moveCoordinate(p, speed * dtSec, moveBearing);
        p.lat = nextPt.lat;
        p.lng = nextPt.lng;
      }
    }

    // Zone health & danger zone HP decrease for both hiders and seekers
    const distFromCenter = distanceMeters(prev.zoneCenter, p);
    if (distFromCenter > zoneRadius) {
      if (p.outsideZoneSince === null) {
        p.outsideZoneSince = nowMs;
        if (p.isHuman) {
          events.push({
            text: 'Danger zone! Return to the safe circle!',
            tone: 'orange',
            sound: 'warning',
          });
        }
      }

      const graceMs = p.isHuman && hasZoneShield ? 2000 : 0;
      if (nowMs - p.outsideZoneSince >= graceMs) {
        const drainRate = p.isHuman && hasZoneShield ? 7 : 14; // HP per sec
        p.zoneHealth = Math.max(0, p.zoneHealth - drainRate * dtSec);
        if (p.zoneHealth <= 0) {
          p.alive = false;
          if (p.isHuman) {
            events.push({
              text: 'Eliminated by the danger zone!',
              tone: 'red',
              sound: 'warning',
            });
          } else {
            events.push({
              text: `${p.name} was eliminated by the danger zone!`,
              tone: 'orange',
            });
          }
        }
      }
    } else {
      p.outsideZoneSince = null;
      p.zoneHealth = Math.min(100, p.zoneHealth + 4 * dtSec);
    }
  }

  // Check match end conditions
  const hasAnyHider = participants.some((p) => p.role === 'hider');
  const aliveHiders = participants.filter((p) => p.role === 'hider' && p.alive);
  const human = participants.find((p) => p.isHuman);

  if (hasAnyHider && aliveHiders.length === 0) {
    return {
      ...prev,
      phase: 'MATCH_COMPLETE',
      phaseIndex,
      phaseRemainingSec: 0,
      elapsedSec: prev.elapsedSec + dtSec,
      zoneRadius,
      targetZoneRadius,
      participants,
      distanceWalked,
      winner: 'seeker',
      events: [...events, { text: 'All hiders tagged!', tone: 'green' }],
    };
  }

  // If human hider is eliminated, match concludes for human
  if (human && !human.alive) {
    return {
      ...prev,
      phase: 'MATCH_COMPLETE',
      phaseIndex,
      phaseRemainingSec: 0,
      elapsedSec: prev.elapsedSec + dtSec,
      zoneRadius,
      targetZoneRadius,
      participants,
      distanceWalked,
      winner: 'seeker',
      events: [...events, { text: 'Tough match. Next time!', tone: 'red' }],
    };
  }

  // If seeker (human or bot) is eliminated by the danger zone
  if (seeker && !seeker.alive) {
    return {
      ...prev,
      phase: 'MATCH_COMPLETE',
      phaseIndex,
      phaseRemainingSec: 0,
      elapsedSec: prev.elapsedSec + dtSec,
      zoneRadius,
      targetZoneRadius,
      participants,
      distanceWalked,
      winner: 'hiders',
      events: [
        ...events,
        { text: 'Seeker eliminated by the danger zone! Hiders win!', tone: 'green' },
      ],
    };
  }

  return {
    ...prev,
    phase,
    phaseIndex,
    phaseRemainingSec,
    elapsedSec: prev.elapsedSec + dtSec,
    zoneRadius,
    targetZoneRadius,
    participants,
    distanceWalked,
    events,
  };
}

export function triggerHumanCloak(
  snap: SimulationSnapshot,
  nowMs: number,
  ownedUpgrades: UpgradeId[]
): { snapshot: SimulationSnapshot; message: string; ok: boolean } {
  const human = snap.participants.find((p) => p.isHuman);
  if (!human || human.role !== 'hider') {
    return { snapshot: snap, message: 'Only Hiders can use Cloak.', ok: false };
  }
  if (nowMs < human.cloakedUntil) {
    return { snapshot: snap, message: 'Cloak is already active!', ok: false };
  }
  if (nowMs < human.cloakCooldownUntil) {
    const wait = Math.ceil((human.cloakCooldownUntil - nowMs) / 1000);
    return { snapshot: snap, message: `Cloak recharging (${wait}s).`, ok: false };
  }

  const durationSec = ownedUpgrades.includes('cloak_plus')
    ? UPGRADED_CLOAK_DURATION_SEC
    : BASE_CLOAK_DURATION_SEC;

  const updated = snap.participants.map((p) =>
    p.isHuman
      ? {
          ...p,
          cloakedUntil: nowMs + durationSec * 1000,
          cloakCooldownUntil: nowMs + (durationSec + CLOAK_COOLDOWN_SEC) * 1000,
        }
      : p
  );

  return {
    snapshot: { ...snap, participants: updated, cloaksUsed: snap.cloaksUsed + 1 },
    message: `Cloaked for ${durationSec}s. The seeker cannot lock on.`,
    ok: true,
  };
}

export function triggerHumanScan(
  snap: SimulationSnapshot,
  nowMs: number,
  ownedUpgrades: UpgradeId[]
): { snapshot: SimulationSnapshot; message: string; ok: boolean; foundCount: number } {
  const human = snap.participants.find((p) => p.isHuman);
  if (!human || human.role !== 'seeker') {
    return { snapshot: snap, message: 'Only Seekers can scan.', ok: false, foundCount: 0 };
  }
  if (nowMs < human.scanCooldownUntil) {
    const wait = Math.ceil((human.scanCooldownUntil - nowMs) / 1000);
    return { snapshot: snap, message: `Scanner cooling down (${wait}s).`, ok: false, foundCount: 0 };
  }

  const scanRadius = ownedUpgrades.includes('long_range_scanner')
    ? UPGRADED_SCAN_RADIUS_M
    : BASE_SCAN_RADIUS_M;
  const cooldownSec = ownedUpgrades.includes('quick_recharge')
    ? UPGRADED_SCAN_COOLDOWN_SEC
    : BASE_SCAN_COOLDOWN_SEC;

  let foundCount = 0;
  const updated = snap.participants.map((p) => {
    if (p.isHuman) {
      return { ...p, scanCooldownUntil: nowMs + cooldownSec * 1000 };
    }
    if (
      p.role === 'hider' &&
      p.alive &&
      p.cloakedUntil < nowMs &&
      distanceMeters(human, p) <= scanRadius
    ) {
      foundCount += 1;
      return { ...p, detectedUntil: nowMs + 6000 };
    }
    return p;
  });

  const message =
    foundCount === 0
      ? 'Scan complete — no uncloaked signals in range.'
      : foundCount === 1
        ? 'Scan found 1 signal'
        : `Scan found ${foundCount} signals`;

  return {
    snapshot: {
      ...snap,
      participants: updated,
      scansUsed: snap.scansUsed + 1,
      lastScanAt: nowMs,
      lastScanRadius: scanRadius,
    },
    message,
    ok: true,
    foundCount,
  };
}

export function getTagEligibility(
  snap: SimulationSnapshot,
  nowMs: number
): {
  canTag: boolean;
  reason: string;
  nearestTarget: MatchParticipant | null;
  nearestDistance: number;
} {
  const human = snap.participants.find((p) => p.isHuman);
  if (!human || human.role !== 'seeker') {
    return {
      canTag: false,
      reason: 'Only Seekers can tag.',
      nearestTarget: null,
      nearestDistance: Infinity,
    };
  }
  if (snap.phase === 'HIDER_SCATTER' || snap.phase === 'SEEKER_RELEASE') {
    return {
      canTag: false,
      reason: 'Wait until Hiders finish scattering.',
      nearestTarget: null,
      nearestDistance: Infinity,
    };
  }

  const aliveHiders = snap.participants.filter(
    (p) => p.role === 'hider' && p.alive
  );
  if (aliveHiders.length === 0) {
    return {
      canTag: false,
      reason: 'No active hiders remaining.',
      nearestTarget: null,
      nearestDistance: Infinity,
    };
  }

  const sorted = [...aliveHiders].sort(
    (a, b) => distanceMeters(human, a) - distanceMeters(human, b)
  );
  const nearest = sorted[0];
  const dist = distanceMeters(human, nearest);

  if (nearest.cloakedUntil > nowMs) {
    return {
      canTag: false,
      reason: 'Target is cloaked!',
      nearestTarget: nearest,
      nearestDistance: dist,
    };
  }
  if (dist > TAG_MAX_DISTANCE_M) {
    return {
      canTag: false,
      reason: `Move within 15m (${Math.round(dist)}m away).`,
      nearestTarget: nearest,
      nearestDistance: dist,
    };
  }

  return {
    canTag: true,
    reason: `Tag ${nearest.name}!`,
    nearestTarget: nearest,
    nearestDistance: dist,
  };
}

export function triggerHumanTag(
  snap: SimulationSnapshot,
  nowMs: number
): { snapshot: SimulationSnapshot; message: string; ok: boolean } {
  const check = getTagEligibility(snap, nowMs);
  if (!check.canTag || !check.nearestTarget) {
    return { snapshot: snap, message: check.reason, ok: false };
  }

  const targetId = check.nearestTarget.id;
  const updated = snap.participants.map((p) => {
    if (p.id === targetId) return { ...p, alive: false };
    if (p.isHuman) return { ...p, taggedCount: p.taggedCount + 1 };
    return p;
  });

  const remainingHiders = updated.filter((p) => p.role === 'hider' && p.alive);
  const matchOver = remainingHiders.length === 0;

  return {
    snapshot: {
      ...snap,
      participants: updated,
      phase: matchOver ? 'MATCH_COMPLETE' : snap.phase,
      winner: matchOver ? 'seeker' : snap.winner,
    },
    message: `Tagged ${check.nearestTarget.name}!`,
    ok: true,
  };
}

export function computeHeatState(
  snap: SimulationSnapshot,
  nowMs: number
): { label: 'Cold' | 'Warm' | 'Hot'; distance: number; color: string; percent: number } {
  const human = snap.participants.find((p) => p.isHuman);
  if (!human) {
    return { label: 'Cold', distance: 999, color: '#1cb0f6', percent: 15 };
  }

  const opponents = snap.participants.filter(
    (p) =>
      p.id !== human.id &&
      p.role !== human.role &&
      p.alive &&
      (human.role === 'hider' || p.cloakedUntil < nowMs)
  );

  if (opponents.length === 0) {
    return { label: 'Cold', distance: 999, color: '#1cb0f6', percent: 12 };
  }

  const minDist = Math.min(
    ...opponents.map((o) => distanceMeters(human, o))
  );

  if (minDist < 50) {
    return { label: 'Hot', distance: minDist, color: '#ff4b4b', percent: 94 };
  }
  if (minDist <= 200) {
    const pct = Math.round(38 + ((200 - minDist) / 150) * 45);
    return { label: 'Warm', distance: minDist, color: '#ff9600', percent: pct };
  }
  return { label: 'Cold', distance: minDist, color: '#1cb0f6', percent: 18 };
}

export function buildMatchResult(
  snap: SimulationSnapshot,
  config: MatchConfig
): MatchResultSummary {
  const human = snap.participants.find((p) => p.isHuman);
  const won =
    (snap.humanRole === 'hider' && snap.winner === 'hiders') ||
    (snap.humanRole === 'seeker' && snap.winner === 'seeker');

  const tagged = human?.taggedCount || 0;
  const perfectHide =
    snap.humanRole === 'hider' && won && (human?.zoneHealth ?? 0) >= 99;
  const survivedZone = snap.phaseIndex >= 4 && Boolean(human?.alive);

  const xpEarned =
    (won ? 85 : 35) +
    tagged * 25 +
    Math.min(40, Math.round(snap.distanceWalked / 25));

  const aliveCount = snap.participants.filter((p) => p.alive).length;
  const placement = won ? 1 : Math.max(2, aliveCount);

  return {
    matchId: snap.matchId,
    won,
    role: snap.humanRole,
    mode: config.mode,
    gemsEarned: won ? 10 : 2,
    xpEarned,
    hidersTagged: tagged,
    distanceWalked: Math.round(snap.distanceWalked),
    durationSeconds: Math.round(snap.elapsedSec),
    placement,
    totalPlayers: snap.participants.length,
    perfectHide,
    survivedZone,
    scansUsed: snap.scansUsed,
    cloaksUsed: snap.cloaksUsed,
    timestamp: new Date().toISOString(),
    locationName:
      config.mode === 'gps' ? 'Current GPS Area' : config.preset.name,
    claimed: false,
  };
}
