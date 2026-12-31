/** Font size of the classic style, in percent of the picture width. */
export function classicSize(text: string) {
  if (text.length < 13) return 14
  if (text.length < 24) return 11
  if (text.length < 40) return 8.5
  return 7
}

/** Splits text into lines no wider than `width`. Words that are too long are broken. */
export function wrapText(text: string, width: number, measure: (text: string) => number): string[] {
  const lines: string[] = []
  let line = ''
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const joined = line ? `${line} ${word}` : word
    if (measure(joined) <= width) {
      line = joined
      continue
    }
    if (line) lines.push(line)
    line = ''
    for (const char of word) {
      if (line && measure(line + char) > width) {
        lines.push(line)
        line = ''
      }
      line += char
    }
  }
  if (line) lines.push(line)
  return lines
}
