import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { importRoster } from '../src/roster-csv.mjs';
import { validateEvent } from '../src/event-input.mjs';

const roster = importRoster('\uFEFFtype,name,from,until\r\nteam,"Logic, Inc.",,\r\njudge,Asha,14:30,\r\n','14:00','17:00');
const event = { id: randomUUID(), name:'Demo day', date:'2027-01-15', start:'14:00', end:'17:00', reviews:3, minutes:5, roster };

test('CSV preview handles quoted names and defaults missing availability at save', () => {
  assert.equal(roster[0].name,'Logic, Inc.');
  assert.deepEqual(validateEvent(event).roster[1],{type:'judge',name:'Asha',from:'14:30',until:'17:00'});
});
test('CSV import rejects an invalid row and identifies its roster position', () => {
  assert.throws(() => importRoster('type,name,from,until\nteam,A,,\njudge,B,18:00,19:00','14:00','17:00'), /row 2/);
  assert.throws(() => importRoster('type,name,from,until\nteam,A,,\nteam,a,,','14:00','17:00'), /row 2 duplicates/);
});
test('invalid dates, reversed windows, and incomplete rosters cannot be saved', () => {
  for (const change of [{date:'2027-02-29'},{end:'13:00'},{minutes:0},{reviews:0},{roster:[roster[0]]}]) {
    assert.throws(() => validateEvent({...event,...change}));
  }
});
