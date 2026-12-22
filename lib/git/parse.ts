export type Parsed =
  | { ok: true; commands: Command[] }
  | { ok: false; error: string };

export interface Command {
  args: string[];
  redirect?: { path: string; append: boolean };
}

/** Splits a shell line into commands joined by `&&`, honouring quotes and `>` / `>>`. */
export function parseLine(line: string): Parsed {
  const commands: Command[] = [];
  let args: string[] = [];
  let redirect: Command['redirect'];
  let pending: { append: boolean } | null = null;
  let word = '';
  let inWord = false;
  let quote: string | null = null;

  const endWord = () => {
    if (!inWord) return;
    if (pending) {
      redirect = { path: word, append: pending.append };
      pending = null;
    } else args.push(word);
    word = '';
    inWord = false;
  };

  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quote) {
      if (c === quote) quote = null;
      else if (c === '\\' && quote === '"' && /["\\]/.test(line[i + 1] ?? '')) word += line[++i];
      else word += c;
      continue;
    }
    if (c === '"' || c === "'") { quote = c; inWord = true; continue; }
    if (c === '\\' && i + 1 < line.length) { word += line[++i]; inWord = true; continue; }
    if (/\s/.test(c)) { endWord(); continue; }
    if (c === '&' && line[i + 1] === '&') {
      endWord();
      if (pending || !args.length) return { ok: false, error: "syntax error near '&&'" };
      commands.push({ args, redirect });
      args = []; redirect = undefined; i++;
      if (!line.slice(i + 1).trim()) return { ok: false, error: "syntax error: nothing after '&&'" };
      continue;
    }
    if (c === '>') {
      endWord();
      if (pending) return { ok: false, error: "syntax error near '>'" };
      pending = { append: line[i + 1] === '>' };
      if (pending.append) i++;
      continue;
    }
    if (c === '|' || c === ';' || c === '&' || c === '<') {
      return { ok: false, error: `'${c}' isn't available in this terminal. Run one command at a time, or join them with &&.` };
    }
    word += c;
    inWord = true;
  }
  if (quote) return { ok: false, error: `unclosed quote: add the missing ${quote}` };
  endWord();
  if (pending) return { ok: false, error: "syntax error: no file name after '>'" };
  if (args.length || redirect) commands.push({ args, redirect });
  return { ok: true, commands };
}

export function straightenQuotes(line: string): string {
  return line.replace(/[\u201c\u201d]/g, '"').replace(/[\u2018\u2019]/g, "'");
}
