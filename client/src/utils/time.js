export function getLocalDateKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function shiftDateKey(dateKey, deltaDays) {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, m - 1, d + deltaDays);
  return getLocalDateKey(dt);
}

export function formatDateHeading(dateKey) {
  const todayKey = getLocalDateKey();
  const yesterdayKey = shiftDateKey(todayKey, -1);
  if (dateKey === todayKey) return 'Today';
  if (dateKey === yesterdayKey) return 'Yesterday';

  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric'
  });
}

export function formatShortDate(dateKey) {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric'
  });
}

export function formatWeekdayShort(dateKey) {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString(undefined, { weekday: 'short' });
}

export function formatTime(isoOrDate) {
  if (!isoOrDate) return '—';
  const dt = new Date(isoOrDate);
  if (Number.isNaN(dt.getTime())) return '—';
  return dt.toLocaleTimeString(undefined, {
    hour: 'numeric',
    minute: '2-digit'
  });
}

export function toTimeInputValue(isoOrDate) {
  const dt = new Date(isoOrDate);
  if (Number.isNaN(dt.getTime())) return '08:00';
  const hh = String(dt.getHours()).padStart(2, '0');
  const mm = String(dt.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function combineDateKeyAndTime(dateKey, timeStr) {
  const [y, m, d] = dateKey.split('-').map(Number);
  const [hh, mm] = (timeStr || '08:00').split(':').map(Number);
  return new Date(y, m - 1, d, hh || 0, mm || 0, 0, 0).toISOString();
}

export function getEyeSideLabel(side) {
  if (side === 'left') return 'Left eye';
  if (side === 'right') return 'Right eye';
  return 'Both eyes';
}

export function getNextDueInfo(med, nowMs, isToday) {
  if (!isToday) return null;
  if (med.completed) return { label: 'All done today', state: 'done' };
  if (!med.lastTakenAt) return { label: 'First drop ready now', state: 'due' };

  const intervalHrs =
    med.intervalHours && med.intervalHours > 0
      ? med.intervalHours
      : Math.max(1, Math.round((16 / med.dailyTarget) * 2) / 2);

  const lastMs = new Date(med.lastTakenAt).getTime();
  const nextMs = lastMs + intervalHrs * 60 * 60 * 1000;
  const diffMin = Math.round((nextMs - nowMs) / 60000);
  const nextTimeStr = formatTime(nextMs);

  if (diffMin <= 0) {
    const ago = Math.abs(diffMin);
    if (ago < 2) return { label: 'Due right now', state: 'due' };
    if (ago < 60) return { label: `Due ${ago}m ago`, state: 'overdue' };
    const hrs = Math.floor(ago / 60);
    const rem = ago % 60;
    return {
      label: rem > 0 ? `Due ${hrs}h ${rem}m ago` : `Due ${hrs}h ago`,
      state: 'overdue'
    };
  }

  if (diffMin < 60) {
    return { label: `Next in ${diffMin}m (${nextTimeStr})`, state: 'upcoming' };
  }
  const hrs = Math.floor(diffMin / 60);
  const rem = diffMin % 60;
  return {
    label:
      rem > 0
        ? `Next in ${hrs}h ${rem}m (${nextTimeStr})`
        : `Next in ${hrs}h (${nextTimeStr})`,
    state: 'upcoming'
  };
}
