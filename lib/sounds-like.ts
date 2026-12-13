// Radio speech is often heard nearly right: "foot cold" for "Food Court". This finds the
// place of the operation that was most likely said. A wrong place is worse than none, so
// every word must be close, only one place may fit, and the result is shown as a guess.

/** Roughly how a word sounds, with the letters radios confuse made equal. */
const sound = (w: string) => w.toLowerCase()
  .replace(/ph/g, 'f').replace(/ck|[cq]/g, 'k').replace(/oo|ou/g, 'o').replace(/ee|ea/g, 'i')
  .replace(/d/g, 't').replace(/z/g, 's').replace(/w/g, 'v').replace(/(.)\1/g, '$1').replace(/(.{2})e$/, '$1');

function distance(a: string, b: string) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next.push(Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)));
    row = next;
  }
  return row[b.length];
}
const alike = (a: string, b: string) => 1 - distance(a, b) / Math.max(a.length, b.length, 1);
const split = (s: string) => s.match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];

export function soundsLike(text: string, places: string[]): { name: string; heard: string } | null {
  const said = split(text);
  const fits: { name: string; heard: string; score: number }[] = [];
  for (const name of places) {
    const own = split(name).map(sound);
    // one word is too easy to match by chance, and "Gate A" is one letter away from "Gate B"
    if (own.length < 2 || own.some((w) => w.length < 3)) continue;
    let best: { heard: string; score: number } | null = null;
    for (let i = 0; i < said.length; i++) {
      const same = said.slice(i, i + own.length);
      const each = same.map(sound);
      if (each.length === own.length && each.every((w, k) => alike(w, own[k]) > 0.66)) {
        const score = alike(each.join(''), own.join(''));
        if (score >= 0.8 && score > (best?.score ?? 0)) best = { heard: same.join(' '), score };
      }
      const joined = alike(sound(said[i]), own.join('')); // "foodcourt"
      if (joined >= 0.85 && joined > (best?.score ?? 0)) best = { heard: said[i], score: joined };
    }
    if (best) fits.push({ name, ...best });
  }
  fits.sort((a, b) => b.score - a.score);
  if (!fits.length || (fits[1] && fits[0].score - fits[1].score < 0.1)) return null;
  return { name: fits[0].name, heard: fits[0].heard };
}
