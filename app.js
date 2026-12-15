import { decide, parsePolicy, rulesFor, urlTarget } from './robots.js';

const form = document.querySelector('#comparison');
const { before, after, agent, targets } = form.elements;
const list = document.querySelector('#decisions');
const summary = document.querySelector('#summary');
const targetError = document.querySelector('#target-error');
let edited = false;

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function showWarnings(field, warnings) {
  const notice = document.querySelector('#' + field + '-warnings');
  notice.replaceChildren(...warnings.slice(0, 10).map(({ line, reason }) =>
    element('li', `Line ${line} · ${reason}`)));
  if (warnings.length > 10) notice.append(element('li', `Plus ${warnings.length - 10} more warnings.`));
  notice.hidden = warnings.length === 0;
}

function decision(label, result) {
  const box = element('div', undefined, 'verdict');
  box.append(element('div', label, 'verdict-label'));
  box.append(element('strong', result.allowed ? 'Allowed' : 'Blocked', result.allowed ? 'allowed' : 'blocked'));
  if (result.rule) {
    box.append(element('code', `${result.rule.name}: ${result.rule.value}`));
    box.append(element('span', `Line ${result.rule.line}`, 'line-number'));
  } else {
    box.append(element('span', result.reason, 'line-number'));
  }
  return box;
}

function compare(event) {
  event?.preventDefault();
  targetError.hidden = true;
  targets.removeAttribute('aria-invalid');
  const current = parsePolicy(before.value);
  const proposed = parsePolicy(after.value);
  showWarnings('before', current.warnings);
  showWarnings('after', proposed.warnings);

  const rows = targets.value.split(/\r\n?|\n/).map((source, index) => ({ url: source.trim(), line: index + 1 }))
    .filter(row => row.url);
  try {
    if (!rows.length || rows.length > 100) throw new Error('Enter between 1 and 100 URLs or paths.');
    for (const row of rows) {
      try {
        row.target = urlTarget(row.url);
      } catch (error) {
        throw new Error(`Line ${row.line} · ${error.message}`);
      }
    }
  } catch (error) {
    targetError.textContent = error.message;
    targetError.hidden = false;
    targets.setAttribute('aria-invalid', 'true');
    list.replaceChildren();
    summary.textContent = 'Correct the URL list to run a comparison.';
    targets.focus();
    return;
  }
  const currentRules = rulesFor(current, agent.value);
  const proposedRules = rulesFor(proposed, agent.value);
  let newlyBlocked = 0;
  let newlyAllowed = 0;
  const items = rows.map(({ url, target }) => {
    const left = decide(currentRules, target);
    const right = decide(proposedRules, target);
    const changed = left.allowed !== right.allowed;
    if (changed && right.allowed) newlyAllowed++;
    if (changed && !right.allowed) newlyBlocked++;
    const change = changed ? (right.allowed ? 'Newly allowed' : 'Newly blocked') : 'No change';
    const item = element('li', undefined, 'result');
    const title = element('div', undefined, 'result-head');
    title.append(element('code', url), element('span', change, changed ? (right.allowed ? 'allowed' : 'blocked') : 'muted'));
    const verdicts = element('div', undefined, 'verdicts');
    verdicts.append(decision('Current', left), decision('Proposed', right));
    item.append(title, verdicts);
    return item;
  });
  list.replaceChildren(...items);
  summary.textContent = `${rows.length} ${rows.length === 1 ? 'URL' : 'URLs'} checked for ${agent.value} · ${newlyBlocked} newly blocked · ${newlyAllowed} newly allowed`;
}

function preventInputLoss(event) {
  event.preventDefault();
  event.returnValue = true;
}

function loadExample() {
  edited = false;
  window.removeEventListener('beforeunload', preventInputLoss);
  before.value = 'User-agent: *\nDisallow: /staging/\nDisallow: /manuals/\n';
  after.value = 'User-agent: *\nDisallow: /staging/\nDisallow: /catalog/\nAllow: /catalog/sale/$\n';
  agent.value = 'Googlebot';
  targets.value = '/catalog/widgets/\n/catalog/sale/\n/manuals/get-started/\n/staging/draft/\n';
  compare();
}

form.addEventListener('submit', compare);
form.addEventListener('input', () => {
  edited = true;
  window.addEventListener('beforeunload', preventInputLoss);
  if (!list.children.length) return;
  list.replaceChildren();
  summary.textContent = 'Inputs edited. Compare policies to update the results.';
});
document.querySelector('#example').addEventListener('click', () => {
  if (!edited || window.confirm('Replace your input with the example?')) loadExample();
});
loadExample();
