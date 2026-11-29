// Reversible word corrections, stored in D1 and applied when data is read.
//   target "text"    -> the API record's tokens (and its arabic string)
//   target "timings" -> the word-timing file: API wordTimings and cdn.hadith.to
const TTL = 60e3;
let cached = { at: 0, map: new Map() };
let loading = null;

const mapKey = (collection, record, target) => `${collection}/${record}/${target}`;
export const clearCorrections = () => { cached.at = 0; };

async function load(env) {
  if (Date.now() - cached.at < TTL) return cached.map;
  loading ||= (async () => {
    try {
      const { results } = await env.REPORTS.prepare(
        "SELECT collection, record, target, word_index, expected, new_text, new_start, new_end FROM corrections WHERE status = 'active'",
      ).all();
      const map = new Map();
      for (const row of results) {
        const k = mapKey(row.collection, row.record, row.target);
        if (!map.has(k)) map.set(k, []);
        map.get(k).push(row);
      }
      cached = { at: Date.now(), map };
    } catch {
      // Reading must keep working if D1 is down: use the last known list, retry in a minute.
      cached = { at: Date.now(), map: cached.map };
    } finally { loading = null; }
    return cached.map;
  })();
  return loading;
}

export async function correctionsFor(env, collection, record, target) {
  return (await load(env)).get(mapKey(collection, record, target)) || [];
}

export function applyToTokens(tokens, rows) {
  if (!rows.length || !Array.isArray(tokens)) return tokens;
  const out = tokens.slice();
  for (const r of rows) {
    const token = out[r.word_index];
    if (!token || token.text !== r.expected) continue;
    out[r.word_index] = {
      ...token,
      ...(r.new_text !== null ? { text: r.new_text } : {}),
      ...(r.new_start !== null ? { start: r.new_start } : {}),
      ...(r.new_end !== null ? { end: r.new_end } : {}),
    };
  }
  return out;
}

export async function correctRecord(env, raw, collection, record) {
  const [text, timings] = await Promise.all([
    correctionsFor(env, collection, record, 'text'),
    correctionsFor(env, collection, record, 'timings'),
  ]);
  const out = { ...raw };
  if (text.length && Array.isArray(raw.tokens)) {
    out.tokens = applyToTokens(raw.tokens, text);
    out.arabic = out.tokens.map((t) => t.text).join(' ');
  }
  if (timings.length && raw.wordTimings) {
    out.wordTimings = { ...raw.wordTimings, tokens: applyToTokens(raw.wordTimings.tokens, timings) };
  }
  return out;
}
