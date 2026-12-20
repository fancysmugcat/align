import { Theme } from './theme.js';

// MARK: - Posture zone

/** How far the user has deviated from their calibrated upright angle. */
export const PostureZone = {
  good: {
    id: 'good',
    color: Theme.zoneGood,
    verdict: 'Good posture',
    advice: "You're aligned — keep it up.",
    bandLabel: '0 - 10°',
    isGood: true,
  },
  fair: {
    id: 'fair',
    color: Theme.zoneFair,
    verdict: 'Slightly off',
    advice: "You're drifting a little. Ease back upright.",
    bandLabel: '11 - 20°',
    isGood: false,
  },
  poor: {
    id: 'poor',
    color: Theme.zonePoor,
    verdict: 'Bad posture',
    advice: "You're leaning to one side. Ease back to center.",
    bandLabel: '21 - 30°',
    isGood: false,
  },
  bad: {
    id: 'bad',
    color: Theme.zoneBad,
    verdict: 'Bad posture',
    advice: "Straighten up — you're leaning well past your center.",
    bandLabel: '30° Above',
    isGood: false,
  },
};

/**
 * Where "Slightly off" becomes "Bad posture". The board buzzes at exactly this
 * angle too — it's pushed over BLE with the buzz duration so the vibration and
 * the on-screen verdict can never disagree.
 */
export const BAD_POSTURE_ANGLE = 20.5;

/**
 * The traffic-light word for an angle, as the spreadsheet wants it.
 *
 * Four zones collapse to three colours: "poor" and "bad" are both red, since
 * from a spreadsheet's point of view they are the same verdict at different
 * severities.
 */
export function qualityLabel(angle) {
  const zone = zoneFor(angle);
  if (zone.isGood) return 'green';
  return zone.id === 'fair' ? 'yellow' : 'red';
}

export function zoneFor(angle) {
  if (angle < 10.5) return PostureZone.good;
  if (angle < BAD_POSTURE_ANGLE) return PostureZone.fair;
  if (angle < 30.5) return PostureZone.poor;
  return PostureZone.bad;
}

// MARK: - Lean

export const LeanSide = { left: 'left', right: 'right', center: 'center' };

/**
 * Below this many degrees of roll we consider the user centered.
 *
 * Four degrees is inside the range an ordinary person sways through while
 * sitting still, so the live row flickered between left, centred and right
 * without anyone moving deliberately. Six is a lean you meant.
 */
export const LEAN_THRESHOLD = 6;

export function leanFor(roll, threshold = LEAN_THRESHOLD) {
  if (roll <= -threshold) return LeanSide.left;
  if (roll >= threshold) return LeanSide.right;
  return LeanSide.center;
}

/**
 * How twitchy the readings are allowed to be.
 *
 * Three numbers move together here: how hard the board filters its own
 * accelerometer, how small a change the readout bothers to show, and how far
 * counts as a lean rather than ordinary sway. Tuning them by guess took three
 * rounds of "too slow" and "too sensitive", so they are a setting instead.
 *
 * `smoothing` is the board's filter coefficient: higher is calmer and slower.
 * The board reads ten times a second, so 0.86 settles in about a second and a
 * half; the earlier 0.70 settled in under half a second and was reported as
 * twitching with every breath.
 * `graceMs` is how long a lean must be held before the motor fires — it was a
 * flat three seconds, which on top of the filter meant four and a half
 * seconds between leaning and feeling anything.
 *
 * `intensity` is how hard the motor runs, as a percentage of full power.
 *
 * It was not here at all until now, and the omission made two of the three
 * settings lie. Calm and Normal changed when the buzz arrived and never what
 * it felt like — the firmware drove the motor pins with a plain digital HIGH,
 * so every preset produced the same full-power jolt. A setting called "Calm"
 * that buzzes exactly as hard as "Quick" is worse than no setting: the wearer
 * picks it, feels no difference, and stops trusting the control. The board
 * runs the motors on PWM now, and these are the duty cycles.
 *
 * The floor is not zero. A coin motor stalls below roughly half power, so
 * Calm sits at 70 rather than somewhere that would feel gentler on paper and
 * do nothing on a wrist — and the firmware kicks every buzz at full power for
 * a few dozen milliseconds to break static friction before settling to this.
 */
export const SENSITIVITY = {
  calm: {
    id: 'calm', label: 'Calm',
    smoothing: 0.92, deadband: 4, leanThreshold: 8, graceMs: 2000, intensity: 70,
  },
  normal: {
    id: 'normal', label: 'Normal',
    smoothing: 0.86, deadband: 3, leanThreshold: 6, graceMs: 1000, intensity: 92,
  },
  quick: {
    id: 'quick', label: 'Quick',
    smoothing: 0.75, deadband: 2, leanThreshold: 4, graceMs: 500, intensity: 100,
  },
};

/** How the motor strength crosses BLE: a whole percent, never zero. */
export function intensityPercent(level) {
  return Math.max(1, Math.min(100, Math.round(level?.intensity ?? 92)));
}

export const ALL_SENSITIVITIES = [SENSITIVITY.calm, SENSITIVITY.normal, SENSITIVITY.quick];

/** Grace period in tenths of a second, which is how it crosses BLE. */
export function graceTenths(level) {
  return Math.max(0, Math.min(255, Math.round((level?.graceMs ?? 1000) / 100)));
}

/** Board filter coefficient as a whole percent, which is how it crosses BLE. */
export function smoothingPercent(level) {
  return Math.max(1, Math.min(94, Math.round((level?.smoothing ?? 0.7) * 100)));
}

// MARK: - Ranges

/** Bucket width for the "Today" chart. */
export const INTRADAY_BUCKET_MINUTES = 15;

export const HistoryRange = {
  // `rolling` means the window ends now rather than at a calendar boundary —
  // an hour ago to this minute, not since midnight.
  hour: {
    id: 'hour',
    label: 'In an Hour',
    shortLabel: '1H',
    intraday: true,
    rolling: true,
    windowMinutes: 60,
    bucketMinutes: 5,
  },
  today: {
    id: 'today', label: 'Today', days: 1, shortLabel: '1D', intraday: true,
    bucketMinutes: INTRADAY_BUCKET_MINUTES,
  },
  week: { id: 'week', label: 'Past 1 Week', days: 7, shortLabel: '1W' },
  twoWeeks: { id: 'twoWeeks', label: 'Past 2 Weeks', days: 14, shortLabel: '2W' },
  month: { id: 'month', label: 'Past 1 Month', days: 30, shortLabel: '1M' },
};

export const ALL_RANGES = [
  HistoryRange.hour, HistoryRange.today, HistoryRange.week,
  HistoryRange.twoWeeks, HistoryRange.month,
];

/**
 * How wide a bucket is on the "Today" chart. Fine enough to show posture
 * drifting across a morning, coarse enough that a full day still fits the plot.
 */

// MARK: - Buzz

/** Haptic feedback the ALIGN device gives when posture goes bad. */
export const BUZZ_INTERVALS = [0, 0.5, 1, 2];

export function buzzLabel(seconds) {
  return seconds === 0 ? 'OFF' : `${seconds}s`;
}

export function buzzDetail(seconds) {
  if (seconds === 0) return 'ALIGN will not buzz when your posture slips.';
  if (seconds < 1) return `ALIGN buzzes for ${seconds} of a second when you lean past your upright angle.`;
  return `ALIGN buzzes for ${seconds} second${seconds === 1 ? '' : 's'} when you lean past your upright angle.`;
}

/**
 * Buzz duration crosses to the board in tenths of a second, not seconds.
 *
 * A whole-second byte had no way to say "half a second" — the shortest buzz
 * the protocol could express was a full second. Tenths cost the same single
 * byte and reach 25 seconds, which is far longer than the firmware's own cap.
 */
export function buzzTenths(seconds) {
  return Math.max(0, Math.min(255, Math.round(seconds * 10)));
}

// MARK: - Dates
// The streak row runs Monday...Sunday, matching the design.

export function startOfDay(date) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

export function addDays(date, count) {
  const d = new Date(date);
  d.setDate(d.getDate() + count);
  return d;
}

export function startOfWeek(date) {
  const d = startOfDay(date);
  // getDay(): 0 = Sunday. Shift so Monday is the first weekday.
  const offset = (d.getDay() + 6) % 7;
  return addDays(d, -offset);
}

export function isSameDay(a, b) {
  return a.getFullYear() === b.getFullYear()
    && a.getMonth() === b.getMonth()
    && a.getDate() === b.getDate();
}

export function isToday(date) {
  return isSameDay(date, new Date());
}
