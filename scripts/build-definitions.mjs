// Builds server/data/definitions.txt: a short definition for every candidate word
// (scripts/word-sources.mjs), from Open English WordNet (CC BY 4.0, based on Princeton WordNet).
//
//   node scripts/build-definitions.mjs <folder with Open English WordNet in WNDB format>
//
// The folder is the "wordnet2022" corpus from NLTK's data (data.noun, index.sense, verb.exc...).
// The output is committed, so building the app never needs WordNet itself.
//
// Output, one line per word, sorted:  word<TAB>segment|segment...
//   "v:use one's feet to advance"  a definition, with its part of speech (n, v, a, r)
//   "=walk:v"                      "a form of WALK", pointing at walk's verb definition
// The first segment is the main one; a second one is shown as "also". Segments starting
// with "~" are only there for forms that point at them ("dogged" -> dog's verb sense).
// server/data/definitions-extra.txt holds hand-written definitions (see below).
import fs from 'node:fs';
import path from 'node:path';
import { candidateWords } from './word-sources.mjs';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const src = process.argv[2];
if (!src || !fs.existsSync(path.join(src, 'index.sense'))) {
  console.error('Usage: node scripts/build-definitions.mjs <Open English WordNet folder (WNDB format)>');
  process.exit(1);
}
const lines = (file) => fs.readFileSync(path.join(src, file), 'utf8').split('\n').filter((l) => l && !l.startsWith('  '));
const dataFile = (name) => path.join(root, 'server', 'data', name);
// Every candidate word gets a try; build-dictionary.mjs then keeps only those that got a definition.
const words = candidateWords();
const wordSet = new Set(words);

// ---- synsets: the words in each one (with their original capitals) and its gloss
const FILES = { n: 'data.noun', v: 'data.verb', a: 'data.adj', r: 'data.adv' };
const synsets = new Map();
for (const [pos, file] of Object.entries(FILES)) {
  for (const line of lines(file)) {
    const bar = line.indexOf(' | ');
    const head = line.slice(0, bar).split(' ');
    const count = parseInt(head[3], 16);
    const members = [];
    for (let i = 0; i < count; i++) members.push(head[4 + i * 2].replace(/\(\w+\)$/, ''));
    synsets.set(pos + head[0], { members, gloss: line.slice(bar + 3).trim() });
  }
}

// ---- senses of each single-word lemma, scored by how often each was seen in tagged text
// (cntlist.rev). Senses the word heads ("soil, dirt" for soil) count double, and senses whose
// gloss just repeats the word ("have or perceive an itch") count half.
const counts = new Map();
for (const line of lines('cntlist.rev')) {
  const [key, , cnt] = line.split(' ');
  counts.set(key, Number(cnt));
}
const SS = { 1: 'n', 2: 'v', 3: 'a', 4: 'r', 5: 'a' };
const RUDE = /\b(offensive|obscene|vulgar) (term|terms|name|names|word|words|slang)\b|\bethnic slur|\bslang for sexual|\bsmell of genitals|^have sexual intercourse with/i;
const POS_ORDER = { n: 0, v: 1, a: 2, r: 3 };
const senses = new Map();
for (const line of lines('index.sense')) {
  const [key, offset, num] = line.split(' ');
  const [lemma, rest] = key.split('%');
  if (!/^[a-z]+$/.test(lemma)) continue;
  const pos = SS[rest.split(':')[0]];
  const syn = synsets.get(pos + offset);
  // "us" must appear in lower case in the synset: skip senses that only fit "US" (United States).
  if (!syn || !syn.members.includes(lemma)) continue;
  // Never show a slur or obscene sense, even for an innocent word ("puss" means a cat here).
  if (RUDE.test(syn.gloss)) continue;
  // An abbreviation like "in" (inch) sits next to the full word: rank those senses last.
  const abbrev = lemma.length <= 3 && syn.members.some((m) => m !== lemma && m.startsWith(lemma));
  const head = syn.members[0] === lemma;
  const selfRef = new RegExp(`\\b${lemma}`, 'i').test(syn.gloss.split(';')[0]);
  const cnt = counts.get(key) ?? 0;
  const score = cnt * (head ? 2 : 1) * (selfRef ? 0.5 : 1);
  const list = senses.get(lemma) ?? [];
  list.push({ pos, gloss: syn.gloss, num: Number(num), cnt, score, head, selfRef, abbrev });
  senses.set(lemma, list);
}
// Hand-written definitions (server/data/definitions-extra.txt): "word<TAB>pos:definition" becomes
// the word's main definition; "+word<TAB>pos:definition" only fills a gap (a verb sense of
// "bookmark", so "bookmarked" works too). pos is n, v, a, r, or pron, prep, conj, det, interj.
let handWritten = 0;
const extraFile = dataFile('definitions-extra.txt');
for (const line of fs.existsSync(extraFile) ? fs.readFileSync(extraFile, 'utf8').split('\n') : []) {
  if (!line.trim() || line.startsWith('#')) continue;
  const [rawWord, def] = line.split('\t').map((x) => x?.trim());
  const m = /^([a-z]+):(.+)$/.exec(def ?? '');
  if (!rawWord || !m) throw new Error(`definitions-extra.txt: can't read "${line}"`);
  const fill = rawWord.startsWith('+');
  const word = rawWord.replace(/^\+/, '');
  const list = senses.get(word) ?? [];
  list.push({ pos: m[1], gloss: m[2], num: 0, cnt: 0, score: fill ? 0 : Infinity, head: true, selfRef: false, abbrev: false, hand: true });
  senses.set(word, list);
  handWritten++;
}

// Phrasal verbs ("eke out", "chicken out") stand in when a word has no verb sense of its own.
const PARTICLES = new Set(['out', 'up', 'down', 'off', 'away', 'on', 'over', 'in', 'back', 'about', 'around', 'along', 'through']);
for (const line of lines('index.sense')) {
  const [key, offset, num] = line.split(' ');
  const [lemma, rest] = key.split('%');
  const m = /^([a-z]+)_([a-z]+)$/.exec(lemma);
  if (!m || !PARTICLES.has(m[2]) || rest[0] !== '2') continue;
  const syn = synsets.get('v' + offset);
  if (!syn || !syn.members.includes(lemma) || RUDE.test(syn.gloss)) continue;
  const cnt = counts.get(key) ?? 0;
  const list = senses.get(m[1]) ?? [];
  list.push({ pos: 'v', gloss: syn.gloss, phrase: `${m[1]} ${m[2]}`, num: Number(num), cnt, score: cnt, head: false, selfRef: false, abbrev: false, phrasal: true });
  senses.set(m[1], list);
}
const rank = (a, b) =>
  (b.score === Infinity) - (a.score === Infinity) || a.abbrev - b.abbrev || !!a.phrasal - !!b.phrasal || b.score - a.score || a.selfRef - b.selfRef || b.head - a.head || a.num - b.num || POS_ORDER[a.pos] - POS_ORDER[b.pos];
for (const list of senses.values()) list.sort(rank);
const best = (lemma, pos) => senses.get(lemma)?.find((s) => !pos || s.pos === pos);

/** "a member of the genus Canis (probably ...) that ...; occurs in many breeds" -> the first clause, no asides. */
function tidy(gloss) {
  const parts = gloss.split(';').map((x) => x.trim());
  // "used of men; markedly masculine..." -> the definition, not the usage note.
  let g = /^(used |especially |usually |often )?(of|for|with|in) [a-z ]+$/i.test(parts[0]) && parts[1] && !parts[1].startsWith('"') ? parts[1] : parts[0];
  g = g.replace(/\s*\([^()]*\)/g, '').replace(/\s*\([^()]*\)/g, '');
  g = g.replace(/`([^`']*)'/g, '“$1”').replace(/"/g, '');
  g = g.replace(/\s+/g, ' ').replace(/\s+([,.:])/g, '$1').trim().replace(/[\s,:;-]+$/, '');
  return shorten(g);
}

/** Keep definitions short: cut a long one at a natural break ("..., " or " and ...") before 100 characters. */
function shorten(g, max = 100) {
  if (g.length <= max) return g;
  const head = g.slice(0, max);
  for (const brk of [', ', ' and ', ' or ', ' that ', ' which ', ' who ', ' for ', ' by ', ' with ', ' in ', ' to ']) {
    const at = head.lastIndexOf(brk);
    if (at >= 45) return g.slice(0, at);
  }
  return head.slice(0, head.lastIndexOf(' ')) + '…';
}

// ---- inflections: WordNet's exception lists plus its suffix rules (with doubled consonants)
const exceptions = { n: new Map(), v: new Map(), a: new Map(), r: new Map() };
for (const [pos, file] of [['n', 'noun.exc'], ['v', 'verb.exc'], ['a', 'adj.exc'], ['r', 'adv.exc']]) {
  for (const line of lines(file)) {
    const [form, ...bases] = line.trim().split(' ');
    if (/^[a-z]+$/.test(form)) exceptions[pos].set(form, bases.filter((b) => /^[a-z]+$/.test(b)));
  }
}
const RULES = {
  n: [['s', ''], ['ses', 's'], ['xes', 'x'], ['zes', 'z'], ['ches', 'ch'], ['shes', 'sh'], ['men', 'man'], ['ies', 'y'], ['es', ''], ['ves', 'f'], ['ves', 'fe']],
  v: [['s', ''], ['ies', 'y'], ['es', 'e'], ['es', ''], ['ed', 'e'], ['ed', ''], ['ied', 'y'], ['ing', 'e'], ['ing', '']],
  a: [['er', ''], ['est', ''], ['er', 'e'], ['est', 'e'], ['ier', 'y'], ['iest', 'y']],
};
// "horrendously" -> horrendous, "happily" -> happy, "basically" -> basic, "horribly" -> horrible
const ADVERB_RULES = [['ly', ''], ['ily', 'y'], ['ically', 'ic'], ['bly', 'ble'], ['ly', 'le']];
function baseForms(word) {
  const out = [];
  for (const pos of ['n', 'v', 'a', 'r']) {
    for (const b of exceptions[pos].get(word) ?? []) if (b !== word && best(b, pos)) out.push({ base: b, pos, irregular: true });
    for (const [suffix, repl] of RULES[pos] ?? []) {
      if (!word.endsWith(suffix) || word.length <= suffix.length + 1) continue;
      if (suffix === 's' && word.endsWith('ss')) continue; // "puss" isn't more than one "pus
      const stem = word.slice(0, -suffix.length);
      const tries = [stem + repl];
      if (!repl && /([b-df-hj-np-tv-z])\1$/.test(stem)) tries.push(stem.slice(0, -1)); // running -> run
      // "leaves" is more often leaf than leave: -ves plurals try f/fe first.
      for (const b of tries) if (b !== word && best(b, pos)) out.push({ base: b, pos, irregular: suffix === 'ves' });
    }
  }
  for (const [suffix, repl] of ADVERB_RULES) {
    if (!word.endsWith(suffix) || word.length <= suffix.length + 2) continue;
    const b = word.slice(0, -suffix.length) + repl;
    if (best(b, 'a')) out.push({ base: b, pos: 'a', irregular: false, adverb: true });
  }
  // A hand-written word ranks last here, so "states" stays a form of state, not of stat.
  const freq = (f) => (best(f.base, f.pos).hand ? -1 : best(f.base, f.pos).score);
  out.sort((x, y) => y.irregular - x.irregular || freq(y) - freq(x));
  return out;
}

// ---- build each word's entry
const entries = new Map();
const needed = new Map(); // base -> set of parts of speech other words point at
const seg = (s) => `${s.pos}:${s.phrase ? `${s.phrase}: ` : ''}${tidy(s.gloss)}`;
const ref = (b) => `=${b.base}:${b.pos}`;
const want = (b) => {
  if (!needed.has(b.base)) needed.set(b.base, new Set());
  needed.get(b.base).add(b.pos);
};

for (const w of words) {
  const own = best(w);
  // An adverb with its own definition ("gladly": with pleasure) doesn't need "from glad".
  const forms = baseForms(w).filter((f) => !(own && f.adverb));
  const form = forms[0];
  if (own && own.hand && own.pos !== 'v') {
    // A hand-written meaning ("his": belonging to him) is the whole story: no "also a form of hi".
    entries.set(w, [seg(own)]);
  } else if (own && form) {
    // "felt" is a fabric, but mostly the past of "feel"; "bats" is slang, but mostly more than one bat.
    // Lead with whichever is more common and keep the other as "also".
    want(form);
    if (own.abbrev) entries.set(w, [ref(form)]);
    else entries.set(w, best(form.base, form.pos).score > own.score ? [ref(form), seg(own)] : [seg(own), ref(form)]);
  } else if (own) {
    entries.set(w, [seg(own)]);
  } else if (form) {
    entries.set(w, [ref(form)]);
    want(form);
  }
}

// "reroute" = route again; "uncountable" = not countable.
for (const w of words) {
  if (entries.has(w) || w.length < 6) continue;
  const rest = w.slice(2);
  const pos = w.startsWith('re') ? 'v' : w.startsWith('un') ? 'a' : null;
  if (!pos) continue;
  const base = best(rest, pos) ? rest : baseForms(rest).find((f) => f.pos === pos)?.base;
  if (base) entries.set(w, [pos === 'v' ? `v:${base} again` : `a:not ${base}`]);
}

// Words that others point at need a definition for that part of speech (even "be", which is too short to play).
for (const [base, poses] of needed) {
  const segs = entries.get(base)?.slice() ?? [];
  const has = new Set(segs.filter((s) => !s.startsWith('=')).map((s) => s[0]));
  if (!segs.length) segs.push(seg(best(base)));
  has.add(segs[0][0]);
  // Marked "~": only there so "dogged" can find dog's verb sense; the app doesn't show it as "also".
  for (const pos of poses) if (!has.has(pos) && best(base, pos)) segs.push('~' + seg(best(base, pos)));
  entries.set(base, segs);
}

const out = [...entries].sort(([a], [b]) => (a < b ? -1 : 1)).map(([w, segs]) => `${w}\t${segs.join('|')}`);
fs.writeFileSync(dataFile('definitions.txt'), out.join('\n') + '\n');
const missing = words.filter((w) => !entries.has(w));
fs.writeFileSync(path.join(process.env.TMPDIR ?? '/tmp', 'definitions-missing.txt'), missing.join('\n') + '\n');
console.log(`server/data/definitions.txt: ${entries.size} entries (${handWritten} hand-written); ${missing.length} of ${words.length} candidate words have none`);
console.log('Now run `npm run dict`: words without a definition are left out of the game.');
