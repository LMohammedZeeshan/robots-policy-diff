import test from 'node:test';
import assert from 'node:assert/strict';
import { decide, parsePolicy, rulesFor, urlTarget } from './robots.js';

function check(text, path, token = 'Googlebot') {
  return decide(rulesFor(parsePolicy(text), token), urlTarget(path));
}

test('flags a newly blocked product path while preserving an explicit exception', () => {
  const current = 'User-agent: *\nDisallow: /staging/';
  const proposed = current + '\nDisallow: /catalog/\nAllow: /catalog/sale/$';
  assert.equal(check(current, '/catalog/widgets/').allowed, true);
  assert.equal(check(proposed, '/catalog/widgets/').rule.line, 3);
  assert.equal(check(proposed, '/catalog/sale/').allowed, true);
  assert.equal(check(proposed, '/catalog/sale/?sort=price').allowed, false);
});

test('combines case-insensitive named groups and uses the wildcard as a fallback', () => {
  const text = [
    'User-agent: *', 'Disallow: /fallback',
    'User-agent: Googlebot', 'Sitemap: https://example.test/sitemap.xml', 'User-agent: OtherBot',
    'Disallow: /one',
    'User-agent: googlebot', 'Disallow: /two',
  ].join('\n');
  assert.equal(check(text, '/one', 'GOOGLEBOT').allowed, false);
  assert.equal(check(text, '/two').allowed, false);
  assert.equal(check(text, '/fallback').allowed, true);
  assert.equal(check(text, '/fallback', 'ExampleBot').allowed, false);
  assert.equal(check(text, '/one', 'OtherBot').allowed, false);
  assert.equal(check(text, '/two', 'OtherBot').allowed, true);
  assert.equal(check('User-agent: *\nDisallow: /\nUser-agent: Googlebot\nDisallow:', '/blog').allowed, true);
});

test('prefers the longest pattern and allows ties', () => {
  const text = 'User-agent: *\nAllow: /news\nDisallow: /*.htm\nDisallow: /news';
  assert.equal(check(text, '/news/article').rule.name, 'allow');
  assert.equal(check(text, '/news.htm').rule.name, 'disallow');
  assert.equal(check(text, '/News').rule, null);
  assert.equal(check('User-agent: *\nDisallow: /\nAllow: /$', '/').allowed, true);
});

test('handles multiple wildcards and an exact end anchor', () => {
  const text = 'User-agent: *\nDisallow: /a*b*b$\nDisallow: /preview*$';
  assert.equal(check(text, '/abb').allowed, false);
  assert.equal(check(text, '/ab-more-b').allowed, false);
  assert.equal(check(text, '/ab').allowed, true);
  assert.equal(check(text, '/abbb-more').allowed, true);
  assert.equal(check(text, '/preview').allowed, false);
});

test('normalizes UTF-8 and unreserved escapes while preserving encoded slashes', () => {
  const text = 'User-agent: *\nDisallow: /café\nDisallow: /~alex\nDisallow: /key%2Fpart';
  assert.equal(check(text, 'https://example.test/caf%C3%A9#top').allowed, false);
  assert.equal(check(text, '/%7ealex').allowed, false);
  assert.equal(check(text, '/key%2fpart').allowed, false);
  assert.equal(check(text, '/key/part').allowed, true);
  assert.equal(check('User-agent: *\nDisallow: /what%2A$', '/what*').allowed, true);
});

test('preserves an empty query separator and omits fragments', () => {
  assert.equal(urlTarget('/shop?#somewhere'), '/shop?');
  assert.equal(urlTarget('https://example.test/shop?sort=price#top'), '/shop?sort=price');
  assert.throws(() => urlTarget('javascript:alert(1)'));
  assert.throws(() => urlTarget('//example.test/shop'));
  assert.throws(() => urlTarget('/some path'));
  assert.throws(() => urlTarget('https://secret@example.test/'));
});

test('reports invalid directives and ignores empty or unrelated lines', () => {
  const text = '\uFEFFDisallow: /orphan\r\nUser-agent: *\r\nDisallow: private\r\nDisallow:\r\nmissing colon\r\nSitemap: /sitemap.xml';
  const policy = parsePolicy(text);
  assert.deepEqual(policy.warnings.map(({ line }) => line), [1, 3, 5]);
  assert.equal(decide(rulesFor(policy, 'Googlebot'), '/orphan').allowed, true);
  assert.equal(check('User-agent: *\nDisallow: /', '/robots.txt').allowed, true);
});
