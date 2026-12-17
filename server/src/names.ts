import fs from 'node:fs';
import path from 'node:path';
import { findDataDir } from './dictionary';

// Usernames don't have to be unique, but they can't be slurs or profanity.
//
// Two checks:
//  - Roots that never show up in an innocent name are blocked anywhere in it,
//    even run together or spelled with numbers ("xXsh1tXx").
//  - Everything on name-blocklist.txt (the same lists that keep swear words off
//    the boards) is blocked as a whole part of the name: "Big_Dick", "BigDick" and
//    "dick99" are out, but "Dickens", "Assassin", "Cockatoo" and "Therapist" are fine.

const ANYWHERE = [
  'fuck', 'fuq', 'phuck', 'shit', 'cunt', 'nigg', 'faggot', 'fagot', 'bitch', 'biatch', 'whore', 'slut',
  'dildo', 'porn', 'jizz', 'twat', 'wanker', 'kike', 'tranny', 'retard', 'hitler', 'penis', 'vagina', 'pussy',
  'bastard', 'asshole', 'arsehole', 'douche', 'bollock', 'cocksuck', 'motherf', 'blowjob', 'handjob', 'clit',
];
// Blocked only as a whole part of the name, since they hide inside real names (Fukuda, Nazim).
const AS_A_PART = ['fuk', 'nazi', 'kkk'];

let listed: Set<string> | null = null;
function blocklist(): Set<string> {
  if (!listed) {
    const file = path.join(findDataDir(), 'name-blocklist.txt');
    listed = new Set([
      ...AS_A_PART,
      ...(fs.existsSync(file)
        ? fs.readFileSync(file, 'utf8').split('\n').map((w) => w.trim()).filter((w) => w && !w.startsWith('#'))
        : []),
    ]);
  }
  return listed;
}

/** "5h1t" -> "shit" (two ways, since 1 can stand for i or l). */
function unLeet(s: string): string[] {
  const base = s.replace(/0/g, 'o').replace(/3/g, 'e').replace(/4/g, 'a').replace(/5/g, 's').replace(/7/g, 't').replace(/8/g, 'b').replace(/9/g, 'g');
  return [base.replace(/1/g, 'i'), base.replace(/1/g, 'l')];
}

export function isOffensiveName(name: string): boolean {
  const lower = name.toLowerCase();
  const joined = [lower.replace(/[^a-z]/g, ''), ...unLeet(lower).map((s) => s.replace(/[^a-z]/g, ''))];
  if (joined.some((s) => ANYWHERE.some((root) => s.includes(root)))) return true;

  // The parts of the name: split at underscores, numbers and capitals ("BigDick_69" -> big, dick).
  const parts = name
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .split(/[\s_\d]+/)
    .map((p) => p.toLowerCase())
    .filter(Boolean);
  const list = blocklist();
  const bad = (w: string) => list.has(w) || (w.endsWith('s') && list.has(w.slice(0, -1))) || (w.endsWith('es') && list.has(w.slice(0, -2)));
  return [...parts, ...joined].some(bad);
}
