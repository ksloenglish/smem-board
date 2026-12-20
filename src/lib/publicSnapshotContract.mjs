const eventKeys = ['key', 'title', 'startMs', 'endMs', 'prize', 'winningPlaces', 'criteria', 'updatedAt', 'entries', 'schoolYear'];
const entryKeys = ['rank', 'class', 'eName', 'cName', 'daysWithExerciseDone', 'firstAttempted', 'allAttempted'];
const metrics = ['daysWithExerciseDone', 'firstAttempted', 'allAttempted'];
const formAverageKeys = ['form', 'averageWords', 'changePercent'];
const validForms = new Set(['1', '2', '3', '4', '5', '6']);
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
/** Reject unsafe links before URL parsing can discard controls or reinterpret separators. */
export function safeEventDetailsUrl(value) {
  if (typeof value !== 'string' || /[\u0000-\u001f\u007f-\u009f]/.test(value)) return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 2048 || trimmed.includes('\\') || !/^https?:\/\/[^/\s?#]+(?:[/?#]|$)/i.test(trimmed)) return null;
  try {
    const url = new URL(trimmed);
    const authority = trimmed.split('/')[2].split(/[?#]/)[0];
    if (!['http:', 'https:'].includes(url.protocol) || !url.hostname || url.username || url.password || authority.includes('@')) return null;
    return trimmed;
  } catch {
    return null;
  }
}
export function assertPublicEvent(event, winnersOnly = false) {
  const optionalKeys = ['eligibleForms', 'detailsUrl'].filter(key => object(event) && Object.hasOwn(event, key));
  exactKeys(event, [...eventKeys, ...optionalKeys], 'event');
  for (const key of ['key', 'title', 'prize', 'schoolYear']) requireContract(typeof event[key] === 'string' && event[key].trim().length > 0, 'Invalid event text.');
  requireContract(number(event.startMs) && number(event.endMs) && event.endMs >= event.startMs, 'Invalid event period.');
  requireContract(event.updatedAt === null || number(event.updatedAt), 'Invalid event update time.');
  requireContract(count(event.winningPlaces) && event.winningPlaces > 0, 'Invalid event winning places.');
  requireContract(Array.isArray(event.criteria) && event.criteria.length > 0 && event.criteria.every(metric => metrics.includes(metric)) && new Set(event.criteria).size === event.criteria.length, 'Invalid event criteria.');
  if (Object.hasOwn(event, 'eligibleForms')) requireContract(Array.isArray(event.eligibleForms) && event.eligibleForms.length > 0 && event.eligibleForms.every(form => Number.isInteger(form) && form >= 1 && form <= 6) && new Set(event.eligibleForms).size === event.eligibleForms.length, 'Invalid event eligible forms.');
  if (Object.hasOwn(event, 'detailsUrl')) requireContract(event.detailsUrl === null || safeEventDetailsUrl(event.detailsUrl) !== null, 'Invalid event details URL.');
  requireContract(Array.isArray(event.entries), 'Invalid event entries.');
  for (const entry of event.entries) {
    const optionalEntryKeys = object(entry) && Object.hasOwn(entry, 'group') ? ['group'] : [];
    exactKeys(entry, [...entryKeys, ...optionalEntryKeys], 'event entry');
    requireContract(count(entry.rank) && entry.rank > 0 && metrics.every(metric => count(entry[metric])), 'Invalid event entry numbers.');
    requireContract(['class', 'eName', 'cName'].every(key => typeof entry[key] === 'string'), 'Invalid event entry text.');
    if (Object.hasOwn(entry, 'group')) requireContract(typeof entry.group === 'string', 'Invalid event entry group.');
    if (Object.hasOwn(event, 'eligibleForms')) {
      const form = /^([1-6])(?!\d)/.exec(entry.class);
      requireContract(form !== null && event.eligibleForms.includes(Number(form[1])), 'Invalid event entry eligibility.');
    }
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
  if (Object.hasOwn(data.leaderboard, 'formWordAverages')) {
    const list = data.leaderboard.formWordAverages;
    requireContract(Array.isArray(list), 'Invalid form word averages.');
    const seenForms = new Set();
    for (const item of list) {
      exactKeys(item, formAverageKeys, 'form word average');
      requireContract(typeof item.form === 'string' && validForms.has(item.form) && !seenForms.has(item.form), 'Invalid form word average form.');
      seenForms.add(item.form);
      requireContract(count(item.averageWords), 'Invalid form word average count.');
      requireContract(item.changePercent === null || number(item.changePercent), 'Invalid form word average change.');
    }
  }
  if (Object.hasOwn(data, 'event') && data.event !== null) assertPublicEvent(data.event);
  if (Object.hasOwn(data, 'eventAwards')) {
    requireContract(Array.isArray(data.eventAwards), 'Invalid event awards.');
    data.eventAwards.forEach(event => assertPublicEvent(event, true));
    requireContract(new Set(data.eventAwards.map(event => event.key)).size === data.eventAwards.length, 'Duplicate event award keys.');
  }
}
