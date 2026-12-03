interface TextRange {
  item: number;
  start: number;
  end: number;
}

function compact(text: string) {
  return text.normalize('NFKC').replace(/\s/gu, '');
}

/** Map a unique match back to original UTF-16 offsets for DOM ranges. */
export function findCitationRanges(runs: string[], snippet: string): TextRange[] {
  const target = compact(snippet);
  if (!target) return [];

  const offsets: TextRange[] = [];
  const pieces: string[] = [];
  for (const [item, run] of runs.entries()) {
    for (const match of run.matchAll(/\P{M}\p{M}*|\p{M}+/gu)) {
      const token = compact(match[0]);
      pieces.push(token);
      for (let i = 0; i < token.length; i++) {
        offsets.push({ item, start: match.index, end: match.index + match[0].length });
      }
    }
  }
  const page = pieces.join('');
  const first = page.indexOf(target);
  if (first === -1 || page.indexOf(target, first + 1) !== -1) return [];

  const ranges: TextRange[] = [];
  for (const offset of offsets.slice(first, first + target.length)) {
    const last = ranges.at(-1);
    if (last?.item === offset.item) last.end = offset.end;
    else ranges.push({ ...offset });
  }
  return ranges;
}
