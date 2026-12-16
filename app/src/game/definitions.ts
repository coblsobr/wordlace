import { useEffect, useState } from 'react';
import { readPacked } from './localDictionary';

// Short definitions bundled with the app (built by scripts/build-definitions.mjs from
// Open English WordNet, packed by scripts/client-words.mjs). Loaded the first time a word is tapped.

export interface Meaning {
  /** "noun", "verb"... */
  label: string;
  text: string;
  /** For "walked": the word this is a form of ("walk"). */
  from?: string;
}

export interface Definition {
  main: Meaning;
  /** A second common meaning ("felt": a fabric). */
  also?: Meaning;
}

const LABELS: Record<string, string> = {
  n: 'noun',
  v: 'verb',
  a: 'adjective',
  r: 'adverb',
  pron: 'pronoun',
  prep: 'preposition',
  conj: 'conjunction',
  det: 'determiner',
  interj: 'exclamation',
};

let loading: Promise<Map<string, string>> | null = null;

export function loadDefinitions(): Promise<Map<string, string>> {
  if (!loading) {
    loading = (async () => {
      const res = await fetch('/defs.dat');
      if (!res.ok) throw new Error("Couldn't load definitions");
      const text = await readPacked(res);
      const map = new Map<string, string>();
      let prev = '';
      for (const line of text.split('\n')) {
        const tab = line.indexOf('\t');
        if (tab < 1) continue;
        const word = prev.slice(0, parseInt(line[0], 36)) + line.slice(1, tab);
        map.set(word, line.slice(tab + 1));
        prev = word;
      }
      return map;
    })().catch((e) => {
      loading = null;
      throw e;
    });
  }
  return loading;
}

/** "v:use one's feet to advance" -> { label: 'verb', text: ... } */
function parse(seg: string): Meaning | null {
  const colon = seg.indexOf(':');
  if (colon < 1) return null;
  const pos = seg.slice(0, colon);
  return { label: LABELS[pos] ?? pos, text: seg.slice(colon + 1) };
}

/** Follows "=walk:v" to walk's verb definition. */
function resolve(map: Map<string, string>, seg: string): Meaning | null {
  if (!seg.startsWith('=')) return parse(seg);
  const [base, pos] = seg.slice(1).split(':');
  const segs = (map.get(base) ?? '')
    .split('|')
    .map((s) => s.replace(/^~/, ''))
    .filter((s) => s && !s.startsWith('='));
  const hit = segs.find((s) => s.startsWith(pos + ':')) ?? segs[0];
  const meaning = hit ? parse(hit) : null;
  return meaning && { ...meaning, from: base };
}

export function defineWord(map: Map<string, string>, word: string): Definition | null {
  const entry = map.get(word);
  if (!entry) return null;
  const [first, second] = entry.split('|');
  const main = resolve(map, first);
  if (!main) return null;
  // A "~" segment is only there for other words to point at; it isn't a second meaning to show.
  const also = second && !second.startsWith('~') ? resolve(map, second) : null;
  return also ? { main, also } : { main };
}

export type DefinitionState = { status: 'loading' } | { status: 'ready'; def: Definition | null } | { status: 'error' };

/** The definition of `word`, loading the definitions file the first time. */
export function useDefinition(word: string | null): DefinitionState {
  const [state, setState] = useState<DefinitionState>({ status: 'loading' });
  useEffect(() => {
    if (!word) return;
    let live = true;
    setState({ status: 'loading' });
    loadDefinitions().then(
      (map) => live && setState({ status: 'ready', def: defineWord(map, word) }),
      () => live && setState({ status: 'error' }),
    );
    return () => {
      live = false;
    };
  }, [word]);
  return state;
}
