import { Dictionary } from '../../../shared/dictionary';

let loading: Promise<Dictionary> | null = null;

/** Reads one of the app's packed .dat files, gzipped or not. */
export async function readPacked(res: Response): Promise<string> {
  const bytes = new Uint8Array(await res.arrayBuffer());
  // Some servers unzip the file on the way; only decompress if it's still gzipped.
  if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) return new TextDecoder().decode(bytes);
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).text();
}

/** Loads the packed word list bundled with the app (see scripts/client-words.mjs). Cached after the first call. */
export function loadLocalDictionary(): Promise<Dictionary> {
  if (!loading) {
    loading = (async () => {
      const res = await fetch('/words.dat');
      if (!res.ok) throw new Error("Couldn't load the word list");
      const text = await readPacked(res);
      const words: string[] = [];
      const common: string[] = [];
      let prev = '';
      for (const line of text.split('\n')) {
        if (!line) continue;
        const keep = parseInt(line[0], 36);
        const isCommon = line.endsWith('*');
        const word = prev.slice(0, keep) + line.slice(1, isCommon ? -1 : undefined);
        words.push(word);
        if (isCommon) common.push(word);
        prev = word;
      }
      return new Dictionary(words, common, { sorted: true });
    })().catch((e) => {
      loading = null;
      throw e;
    });
  }
  return loading;
}
