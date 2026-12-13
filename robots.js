const agentToken = /^[a-z0-9_-]+$/i;
const unreserved = /^[a-z0-9._~-]$/i;
const hex = /%([a-f0-9]{2})/gi;
const encoder = new TextEncoder();

function normalizePath(path) {
  return path.replace(hex, (escape, digits) => {
    const character = String.fromCharCode(Number.parseInt(digits, 16));
    return unreserved.test(character) ? character : escape.toUpperCase();
  }).replace(/[^\x21-\x7e]/gu, character =>
    Array.from(encoder.encode(character), byte =>
      '%' + byte.toString(16).toUpperCase().padStart(2, '0')).join(''));
}

export function parsePolicy(text) {
  const groups = [];
  const warnings = [];
  let group;
  let startedRules = false;

  for (const [index, source] of text.split(/\r\n?|\n/).entries()) {
    const raw = source.split('#', 1)[0].trim();
    if (!raw) continue;
    const directive = raw.match(/^([a-z-]+)\s*:\s*(.*)$/i);
    const line = index + 1;
    if (!directive) {
      warnings.push({ line, reason: 'Expected a directive followed by a colon.' });
      continue;
    }
    const name = directive[1].toLowerCase();
    const value = directive[2];
    if (name === 'user-agent') {
      const agent = value.toLowerCase();
      if (agent !== '*' && !agentToken.test(agent)) {
        warnings.push({ line, reason: 'Expected a crawler token or *.' });
        group = undefined;
        continue;
      }
      if (!group || startedRules) {
        group = { agents: [], rules: [] };
        groups.push(group);
        startedRules = false;
      }
      group.agents.push(agent);
    } else if (name === 'allow' || name === 'disallow') {
      if (!group) {
        warnings.push({ line, reason: 'Crawl rule has no valid user-agent group.' });
        continue;
      }
      startedRules = true;
      if (!value) continue;
      if (!value.startsWith('/')) {
        warnings.push({ line, reason: 'Rule path must start with /.' });
        continue;
      }
      const normalized = normalizePath(value);
      const anchored = normalized.endsWith('$');
      const parts = (anchored ? normalized.slice(0, -1) : normalized).split('*');
      group.rules.push({ line, name, value, length: normalized.length, anchored, parts });
    }
  }
  return { groups, warnings };
}

export function urlTarget(input) {
  if (input.length > 2048 || /[\u0000-\u0020\\]/.test(input)) {
    throw new Error('Use a URL or path of up to 2,048 characters with spaces encoded as %20.');
  }
  const relative = input.startsWith('/') && !input.startsWith('//');
  if (!relative && !/^https?:\/\/[^/]/i.test(input)) {
    throw new Error('Enter an HTTP(S) URL or a path starting with /.');
  }
  let url;
  try {
    url = new URL(input, 'https://example.test');
  } catch {
    throw new Error('Enter a valid HTTP(S) URL or path.');
  }
  if (url.username || url.password) throw new Error('Remove credentials from the test URL.');
  return normalizePath(url.pathname + (url.search || (url.href.split('#', 1)[0].endsWith('?') ? '?' : '')));
}

function matches({ anchored, parts }, path) {
  const [prefix, ...pieces] = parts;
  if (!path.startsWith(prefix)) return false;
  if (pieces.length === 0) return !anchored || path.length === prefix.length;
  const suffix = anchored ? pieces.pop() : '';
  if (!path.endsWith(suffix)) return false;
  const limit = path.length - suffix.length;
  let offset = prefix.length;
  for (const piece of pieces) {
    const start = path.indexOf(piece, offset);
    if (start === -1 || start + piece.length > limit) return false;
    offset = start + piece.length;
  }
  return offset <= limit;
}

export function rulesFor(policy, token) {
  const agent = token.toLowerCase();
  if (!agentToken.test(agent)) throw new Error('Enter a crawler token such as Googlebot.');
  const specific = policy.groups.filter(group => group.agents.includes(agent));
  const groups = specific.length ? specific : policy.groups.filter(group => group.agents.includes('*'));
  return { groupName: specific.length ? agent : groups.length ? '*' : null, rules: groups.flatMap(group => group.rules) };
}

export function decide({ groupName, rules }, target) {
  if (target === '/robots.txt') return { allowed: true, rule: null, reason: 'The robots.txt file is implicitly allowed.' };
  let rule = null;
  for (const candidate of rules) {
    if (!matches(candidate, target)) continue;
    if (!rule || candidate.length > rule.length ||
        (candidate.length === rule.length && candidate.name === 'allow' && rule.name === 'disallow')) {
      rule = candidate;
    }
  }
  const reason = groupName ? 'No rule matches in the selected group.' : 'No group matches this crawler.';
  return { allowed: rule?.name !== 'disallow', rule, reason };
}
