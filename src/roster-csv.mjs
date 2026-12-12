import { parse } from 'csv-parse/browser/esm/sync';
import { validateRoster } from './event-input.mjs';

export function importRoster(text, start, end) {
  const rows = parse(text, { bom: true, trim: true, skip_empty_lines: true });
  const header = rows.shift();
  if (header?.join(',') !== 'type,name,from,until')
    throw new Error('Use the CSV header type,name,from,until.');
  if (!rows.length) throw new Error('The CSV has no roster rows.');
  const roster = rows.map(([type, name, from, until]) => ({ type, name, from, until }));
  validateRoster(roster, start, end);
  return roster;
}
