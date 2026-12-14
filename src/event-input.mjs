const clock = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
export const uuid = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;
export const isTime = value => typeof value === 'string' && clock.test(value);

function name(value, label) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > 120)
    throw new Error(`${label} needs 1–120 characters.`);
  return value.trim();
}

export function validateRoster(rows, start, end) {
  if (!Array.isArray(rows)) throw new Error('Provide a team and judge roster.');
  const seen = new Set();
  return rows.map((row, index) => {
    const label = 'Roster row ' + (index + 1);
    const type = row?.type;
    if (!['team', 'judge'].includes(type)) throw new Error(label + ' needs a team or judge type.');
    const member = name(row.name, label + ' name');
    const key = type + '/' + member.toLowerCase();
    if (seen.has(key)) throw new Error(label + ' duplicates ' + member + '.');
    seen.add(key);
    if (type === 'team') {
      if (row.from || row.until) throw new Error(label + ' is a team. Availability applies to judges.');
      return { type, name: member };
    }
    const from = row.from === undefined || row.from === '' ? start : row.from;
    const until = row.until === undefined || row.until === '' ? end : row.until;
    if (!isTime(from) || !isTime(until) || from < start || until > end || from >= until)
      throw new Error(label + ' needs an availability window within the judging period.');
    return { type, name: member, from, until };
  });
}

export function validateEvent(input) {
  if (typeof input?.id !== 'string' || !uuid.test(input.id)) throw new Error('A valid event ID is required.');
  const title = name(input.name, 'Event name');
  const { date, start, end, reviews, minutes } = input;
  const parsed = new Date(date + 'T00:00:00Z');
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date) || date.startsWith('0000') || !Number.isFinite(parsed.valueOf()) || parsed.toISOString().slice(0,10) !== date)
    throw new Error('Enter a valid event date.');
  if (!isTime(start) || !isTime(end) || end <= start)
    throw new Error('The deadline must be later than the start on the same day.');
  if (!Number.isSafeInteger(reviews) || reviews < 1 || !Number.isSafeInteger(minutes) || minutes < 1 || Math.max(reviews, minutes) > 2147483647)
    throw new Error('Reviews per team and visit length must be positive whole numbers.');
  const roster = validateRoster(input.roster, start, end);
  if (!roster.some(row => row.type === 'team') || !roster.some(row => row.type === 'judge'))
    throw new Error('Add at least one team and one judge.');
  return { id: input.id, name: title, date, start, end, reviews, minutes, roster };
}
