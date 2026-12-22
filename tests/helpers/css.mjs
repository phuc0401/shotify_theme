// A small CSS reader for tests: every rule with the @media/@supports blocks it sits in.
export function cssRules(text) {
  const rules = [];
  const walk = (src, media) => {
    let i = 0;
    while (i < src.length) {
      const open = src.indexOf('{', i);
      if (open < 0) break;
      const prelude = src.slice(i, open).replace(/^[\s;]*(@(import|charset)[^;]*;\s*)*/, '').trim();
      let depth = 1;
      let j = open + 1;
      while (depth && j < src.length) {
        if (src[j] === '{') depth += 1;
        else if (src[j] === '}') depth -= 1;
        j += 1;
      }
      const body = src.slice(open + 1, j - 1);
      if (/^@(media|supports)/.test(prelude)) walk(body, [...media, prelude]);
      else if (prelude.startsWith('@keyframes')) rules.push({ media, keyframes: prelude.slice(10).trim(), steps: cssRules(body) });
      else rules.push({ media, selectors: prelude.split(',').map((s) => s.trim().replace(/\s+/g, ' ')), body });
      i = j;
    }
  };
  walk(text.replace(/\/\*[\s\S]*?\*\//g, ''), []);
  return rules;
}

// The value of one declaration in a rule body, or null.
export function decl(body, property) {
  const m = body.match(new RegExp(`(?:^|[;{\\s])${property}\\s*:\\s*([^;]+)`));
  return m ? m[1].trim() : null;
}

// Rules whose selector list contains this exact selector.
export const rulesFor = (rules, selector) => rules.filter((r) => r.selectors?.includes(selector));
