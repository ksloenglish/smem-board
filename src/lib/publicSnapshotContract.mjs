const eventKeys = ['key', 'title', 'startMs', 'endMs', 'prize', 'winningPlaces', 'criteria', 'updatedAt', 'entries', 'schoolYear'];
const entryKeys = ['rank', 'class', 'eName', 'cName', 'daysWithExerciseDone', 'firstAttempted', 'allAttempted'];
const metrics = ['daysWithExerciseDone', 'firstAttempted', 'allAttempted'];
const forbidden = new Set(['userid', 'openid', 'email', 'token', 'accesstoken', 'refreshtoken', 'reporturl', 'storagekey', 'rawsnapshotid', 'contenthash', 'password', 'secret']);
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const number = value => typeof value === 'number' && Number.isFinite(value);
const count = value => Number.isSafeInteger(value) && value >= 0;
function requireContract(ok, message) {
  if (!ok) throw new Error(message);
}
function exactKeys(value, keys, label) {
  requireContract(object(value) && Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key)), `Invalid ${label} public fields.`);
}
export function assertPublicEvent(event, winnersOnly = false) {
  exactKeys(event, eventKeys, 'event');
  for (const key of ['key', 'title', 'prize', 'schoolYear']) requireContract(typeof event[key] === 'string' && event[key].trim().length > 0, 'Invalid event text.');
  requireContract(number(event.startMs) && number(event.endMs) && event.endMs >= event.startMs, 'Invalid event period.');
  requireContract(event.updatedAt === null || number(event.updatedAt), 'Invalid event update time.');
  requireContract(count(event.winningPlaces) && event.winningPlaces > 0, 'Invalid event winning places.');
  requireContract(Array.isArray(event.criteria) && event.criteria.length > 0 && event.criteria.every(metric => metrics.includes(metric)) && new Set(event.criteria).size === event.criteria.length, 'Invalid event criteria.');
  requireContract(Array.isArray(event.entries), 'Invalid event entries.');
  for (const entry of event.entries) {
    exactKeys(entry, entryKeys, 'event entry');
    requireContract(count(entry.rank) && entry.rank > 0 && metrics.every(metric => count(entry[metric])), 'Invalid event entry numbers.');
    requireContract(['class', 'eName', 'cName'].every(key => typeof entry[key] === 'string'), 'Invalid event entry text.');
    requireContract(!winnersOnly || entry.rank <= event.winningPlaces, 'Event awards must contain winners only.');
  }
}
/** Errors never include field values, identity data or arbitrary incoming key names. */
export function assertPublicSnapshot(data) {
  function inspect(value) {
    if (Array.isArray(value)) return value.forEach(inspect);
    if (!object(value)) return;
    for (const [key, child] of Object.entries(value)) {
      requireContract(!forbidden.has(key.toLowerCase()), 'Forbidden private field in public snapshot.');
      inspect(child);
    }
  }
  inspect(data);
  requireContract(object(data) && data.version === 1 && number(data.generatedAt) && object(data.leaderboard) && object(data.awards), 'Invalid public snapshot.');
  if (Object.hasOwn(data, 'event') && data.event !== null) assertPublicEvent(data.event);
  if (Object.hasOwn(data, 'eventAwards')) {
    requireContract(Array.isArray(data.eventAwards), 'Invalid event awards.');
    data.eventAwards.forEach(event => assertPublicEvent(event, true));
    requireContract(new Set(data.eventAwards.map(event => event.key)).size === data.eventAwards.length, 'Duplicate event award keys.');
  }
}
