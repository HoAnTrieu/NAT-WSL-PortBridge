'use strict';

/*
 * UI locale coverage test for PortBridge.
 *
 * Scope:
 *  - every data-i18n* key and dotted static t('...') key must exist in both VI and EN
 *  - VI and EN dictionaries must define the same key set
 *  - every t('Vietnamese source string') must exist in the EN source-string map, when present
 *  - translations must be non-empty strings (or functions, if the architecture uses them)
 *  - the runtime locale module must be prototype-safe, fall back safely, and not overwrite existing
 *    source-map keys
 *  - no hardcoded Vietnamese UI copy may remain outside a dictionary once key coverage is complete
 *
 * This test is intentionally structure-ready. When no locale dictionary exists yet it prints the
 * pending keys and exits 0 instead of failing. Once a dictionary is detected, coverage checks run.
 * The hardcoded-Vietnamese scan is only enforced after all used keys are covered in both locales,
 * so a partially migrated UI does not produce false failures while Task 2 is still in progress.
 *
 * Both current architectures are understood:
 *  - key-based tables such as src/ui/locales.js ({ vi: { 'nav.overview': ... }, en: ... })
 *  - Vietnamese source-string maps such as app.js EN ({ 'Đã lưu': 'Saved' })
 *
 * Environment:
 *  UI_LOCALE_FULL=1  print every residual-string finding instead of the first 30.
 */

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const UI_DIR = path.join(ROOT, 'src', 'ui');
const LOCALES = ['vi', 'en'];
const FULL_OUTPUT = process.env.UI_LOCALE_FULL === '1';

// Vietnamese letters with diacritics, including đ/Đ.
const VI_RE = /[ăâđêôơưàáảãạằắẳẵặầấẩẫậèéẻẽẹềếểễệìíỉĩịòóỏõọồốổỗộờớởỡợùúủũụừứửữựỳýỷỹỵ]/i;

// Brand, protocol, platform, path and configuration terms that are allowed to stay as-is.
const ALLOWED_TERMS = [
  'PortBridge',
  'Raspberry Pi',
  'MyCobot',
  'Tiếng Việt',
  'Windows 11',
  'Windows 10',
  'Windows',
  'Fast DDS',
  'CycloneDDS',
  'rosbridge',
  'OpenCode',
  'PostgreSQL',
  'Tailscale',
  'ZeroTier',
  'ros2',
  'ROS 2',
  'ROS',
  'WSL2',
  'WSL',
  'LAN',
  'UDP',
  'TCP',
  'DDS',
  'SSH',
  'MCP',
  'VNC',
  'Jupyter',
  'Vite',
  'Nuxt',
  'Admin',
  'Linux',
  'Pi',
].sort((a, b) => b.length - a.length);

const VOID_TAGS = new Set([
  'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input',
  'link', 'meta', 'param', 'source', 'track', 'wbr',
]);

const failures = [];
const warnings = [];

function fail(message) {
  failures.push(message);
}

function warn(message) {
  warnings.push(message);
}

function rel(file) {
  return path.relative(ROOT, file).replace(/\\/g, '/');
}

function read(file) {
  return fs.readFileSync(file, 'utf8');
}

function walk(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === '.git') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full));
    else if (entry.isFile()) out.push(full);
  }
  return out;
}

function makeLineLocator(source) {
  const starts = [0];
  for (let i = 0; i < source.length; i += 1) {
    if (source[i] === '\n') starts.push(i + 1);
  }
  return (index) => {
    let lo = 0;
    let hi = starts.length - 1;
    while (lo < hi) {
      const mid = Math.ceil((lo + hi) / 2);
      if (starts[mid] <= index) lo = mid;
      else hi = mid - 1;
    }
    return lo + 1;
  };
}

function uniqueSorted(values) {
  return [...new Set(values)].sort((a, b) => a.localeCompare(b));
}

function setsEqual(a, b) {
  if (a.size !== b.size) return false;
  for (const value of a) if (!b.has(value)) return false;
  return true;
}

function removeAllowedTerms(text) {
  let out = text;
  for (const term of ALLOWED_TERMS) {
    out = out.replace(new RegExp(term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), ' ');
  }
  return out;
}

function hasResidualVietnamese(text) {
  return VI_RE.test(removeAllowedTerms(text));
}

function snippet(text, limit = 120) {
  const clean = text.replace(/\s+/g, ' ').trim();
  return clean.length > limit ? `${clean.slice(0, limit)}…` : clean;
}

// ---------------------------------------------------------------- JS object extraction

function extractObjectLiteral(source, openIndex) {
  const stack = [{ type: 'code', depth: 0 }];
  let i = openIndex;
  let previousCodeChar = '';

  while (i < source.length) {
    const top = stack[stack.length - 1];
    const ch = source[i];

    if (top.type === 'line-comment') {
      if (ch === '\n') stack.pop();
      i += 1;
      continue;
    }

    if (top.type === 'block-comment') {
      if (ch === '*' && source[i + 1] === '/') {
        stack.pop();
        i += 2;
        continue;
      }
      i += 1;
      continue;
    }

    if (top.type === 'single' || top.type === 'double') {
      if (ch === '\\') {
        i += 2;
        continue;
      }
      if ((top.type === 'single' && ch === "'") || (top.type === 'double' && ch === '"')) stack.pop();
      i += 1;
      continue;
    }

    if (top.type === 'template') {
      if (ch === '\\') {
        i += 2;
        continue;
      }
      if (ch === '`') {
        stack.pop();
        i += 1;
        continue;
      }
      if (ch === '$' && source[i + 1] === '{') {
        stack.push({ type: 'code', depth: 0, interpolation: true });
        i += 2;
        continue;
      }
      i += 1;
      continue;
    }

    if (top.type === 'regex') {
      if (ch === '\\') {
        i += 2;
        continue;
      }
      if (ch === '[') top.inClass = true;
      else if (ch === ']') top.inClass = false;
      else if (ch === '/' && !top.inClass) {
        stack.pop();
        i += 1;
        continue;
      }
      i += 1;
      continue;
    }

    // code
    if (ch === "'") {
      stack.push({ type: 'single' });
      i += 1;
      continue;
    }
    if (ch === '"') {
      stack.push({ type: 'double' });
      i += 1;
      continue;
    }
    if (ch === '`') {
      stack.push({ type: 'template' });
      i += 1;
      continue;
    }
    if (ch === '/' && source[i + 1] === '/') {
      stack.push({ type: 'line-comment' });
      i += 2;
      continue;
    }
    if (ch === '/' && source[i + 1] === '*') {
      stack.push({ type: 'block-comment' });
      i += 2;
      continue;
    }
    if (ch === '/' && /[=(:,[!&|?{};+\-*%^~<>]|^$/.test(previousCodeChar)) {
      stack.push({ type: 'regex', inClass: false });
      i += 1;
      continue;
    }
    if (ch === '{') {
      top.depth += 1;
      previousCodeChar = '{';
      i += 1;
      continue;
    }
    if (ch === '}') {
      if (top.depth === 0) {
        if (stack.length === 1) return null;
        stack.pop(); // close a ${...} interpolation and return to the template literal
        previousCodeChar = '}';
        i += 1;
        continue;
      }
      top.depth -= 1;
      if (top.depth === 0 && stack.length === 1) return source.slice(openIndex, i + 1);
      previousCodeChar = '}';
      i += 1;
      continue;
    }
    if (!/\s/.test(ch)) previousCodeChar = ch;
    i += 1;
  }

  return null;
}

function findObjectCandidates(source) {
  const candidates = [];
  const declaration = /\b(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:Object\.freeze\s*\(\s*)?\{/g;
  const assignment = /(?:^|[;}\n])\s*([A-Za-z_$][\w$]*)\s*=\s*(?:Object\.freeze\s*\(\s*)?\{/g;

  for (const re of [declaration, assignment]) {
    let match;
    while ((match = re.exec(source))) {
      const openIndex = match.index + match[0].lastIndexOf('{');
      const literal = extractObjectLiteral(source, openIndex);
      if (!literal) continue;
      candidates.push({
        name: match[1],
        start: match.index,
        end: openIndex + literal.length,
        literal,
      });
    }
  }

  return candidates;
}

function evaluateObjectLiteral(literal) {
  try {
    return vm.runInNewContext(`(${literal})`, Object.create(null), { timeout: 1000 });
  } catch {
    return undefined;
  }
}

function flattenInto(target, object, prefix = '') {
  if (!object || typeof object !== 'object' || Array.isArray(object)) return;
  for (const key of Object.keys(object)) {
    if (!prefix && /^[_$]/.test(key)) continue; // skip optional metadata such as _meta
    const value = object[key];
    const fullKey = prefix ? `${prefix}.${key}` : key;
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      flattenInto(target, value, fullKey);
    } else {
      target[fullKey] = value;
    }
  }
}

function localeEntriesFromObject(object) {
  const entries = {};
  if (!object || typeof object !== 'object' || Array.isArray(object)) return null;
  for (const locale of LOCALES) {
    if (object[locale] && typeof object[locale] === 'object' && !Array.isArray(object[locale])) {
      entries[locale] = object[locale];
    }
  }
  return Object.keys(entries).length ? entries : null;
}

function localeFromVariableName(name) {
  const match = name.match(/^(VI|EN)(?:$|_)/i) || name.match(/(?:^|_)(VI|EN)(?:$|_)/i);
  return match ? match[1].toLowerCase() : null;
}

function looksLikeKeyTable(object) {
  const keys = Object.keys(object || {});
  if (!keys.length) return false;
  return keys.every((key) => !VI_RE.test(key) && /^[A-Za-z0-9_.:-]+$/.test(key));
}

function looksLikeSourceMap(object) {
  const keys = Object.keys(object || {});
  if (!keys.length) return false;
  return keys.some((key) => VI_RE.test(key));
}

function isShorthandObjectLiteral(literal) {
  return /^\{\s*[A-Za-z_$][\w$]*\s*(?:,\s*[A-Za-z_$][\w$]*\s*)*\}$/.test(literal);
}

function normalizeSourceText(text) {
  return String(text)
    .replace(/\u00a0/g, ' ')
    .replace(/[–—−]/g, '-')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function stripHtmlTags(text) {
  return String(text).replace(/<[^>]*>/g, ' ');
}

function localeFromJsonFilename(file) {
  const parts = path.basename(file, '.json').toLowerCase().split(/[._-]/);
  for (const locale of LOCALES) if (parts.includes(locale)) return locale;
  return null;
}

function maskDictionaryRanges(source, ranges) {
  const chars = source.split('');
  for (const range of ranges) {
    for (let i = range.start; i < range.end && i < chars.length; i += 1) {
      if (chars[i] !== '\n' && chars[i] !== '\r') chars[i] = ' ';
    }
  }
  return chars.join('');
}

function maskComments(source) {
  const chars = source.split('');
  let state = 'code';
  let i = 0;

  while (i < source.length) {
    const ch = source[i];

    if (state === 'code') {
      if (ch === "'") state = 'single';
      else if (ch === '"') state = 'double';
      else if (ch === '`') state = 'template';
      else if (ch === '/' && source[i + 1] === '/') {
        chars[i] = ' ';
        chars[i + 1] = ' ';
        state = 'line';
        i += 2;
        continue;
      } else if (ch === '/' && source[i + 1] === '*') {
        chars[i] = ' ';
        chars[i + 1] = ' ';
        state = 'block';
        i += 2;
        continue;
      }
      i += 1;
      continue;
    }

    if (state === 'line') {
      if (ch === '\n') state = 'code';
      else chars[i] = ' ';
      i += 1;
      continue;
    }

    if (state === 'block') {
      if (ch === '*' && source[i + 1] === '/') {
        chars[i] = ' ';
        chars[i + 1] = ' ';
        state = 'code';
        i += 2;
      } else {
        if (ch !== '\n' && ch !== '\r') chars[i] = ' ';
        i += 1;
      }
      continue;
    }

    if (state === 'single' || state === 'double') {
      if (ch === '\\') i += 2;
      else {
        if ((state === 'single' && ch === "'") || (state === 'double' && ch === '"')) state = 'code';
        i += 1;
      }
      continue;
    }

    if (state === 'template') {
      if (ch === '\\') i += 2;
      else {
        if (ch === '`') state = 'code';
        i += 1;
      }
      continue;
    }
  }

  return chars.join('');
}

// ---------------------------------------------------------------- HTML scanning

function commentRanges(source) {
  const ranges = [];
  const re = /<!--[\s\S]*?-->/g;
  let match;
  while ((match = re.exec(source))) ranges.push({ start: match.index, end: match.index + match[0].length });
  return ranges;
}

function inRanges(index, ranges) {
  return ranges.some((range) => index >= range.start && index < range.end);
}

function parseAttributes(text) {
  const attrs = {};
  const re = /([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  let match;
  while ((match = re.exec(text))) {
    const name = match[1].toLowerCase();
    const value = match[2] !== undefined
      ? match[2]
      : match[3] !== undefined
        ? match[3]
        : match[4] !== undefined
          ? match[4]
          : '';
    attrs[name] = value;
  }
  return attrs;
}

function scanJsSource(text) {
  const literals = [];
  const masked = text.split('');

  function blank(start, end) {
    for (let i = start; i < end && i < masked.length; i += 1) {
      if (masked[i] !== '\n' && masked[i] !== '\r') masked[i] = ' ';
    }
  }

  function isRegexStart(previous) {
    return previous === '' || /[=(:,[!&|?{};+\-*%^~<>]/.test(previous);
  }

  function scan(start, end) {
    let i = start;
    let previousCodeChar = '';

    while (i < end) {
      const ch = text[i];

      if (ch === "'" || ch === '"') {
        const quote = ch;
        let j = i + 1;
        let value = '';
        while (j < end) {
          if (text[j] === '\\') {
            value += text[j] + (text[j + 1] || '');
            j += 2;
            continue;
          }
          if (text[j] === quote) break;
          value += text[j];
          j += 1;
        }
        literals.push({ value, kind: 'string', start: i });
        blank(i, Math.min(j + 1, end));
        i = j + 1;
        previousCodeChar = quote;
        continue;
      }

      if (ch === '`') {
        const templateStart = i;
        let j = i + 1;
        let segment = '';
        let segmentStart = j;

        while (j < end) {
          const inner = text[j];
          if (inner === '\\') {
            segment += text[j + 1] || '';
            j += 2;
            continue;
          }
          if (inner === '`') {
            if (segment.trim()) literals.push({ value: segment, kind: 'template-static', start: segmentStart });
            j += 1;
            break;
          }
          if (inner === '$' && text[j + 1] === '{') {
            if (segment.trim()) literals.push({ value: segment, kind: 'template-static', start: segmentStart });
            segment = '';
            let depth = 1;
            let k = j + 2;
            const expressionStart = k;
            while (k < end && depth > 0) {
              const nested = text[k];
              if (nested === "'" || nested === '"' || nested === '`') {
                // Skip a nested string/template so braces inside it do not affect depth.
                const nestedQuote = nested;
                k += 1;
                while (k < end) {
                  if (text[k] === '\\') {
                    k += 2;
                    continue;
                  }
                  if (text[k] === nestedQuote) {
                    k += 1;
                    break;
                  }
                  k += 1;
                }
                continue;
              }
              if (nested === '{') depth += 1;
              else if (nested === '}') depth -= 1;
              k += 1;
            }
            scan(expressionStart, Math.max(expressionStart, k - 1));
            j = k;
            segmentStart = j;
            continue;
          }
          segment += inner;
          j += 1;
        }

        blank(templateStart, Math.min(j, end));
        i = j;
        previousCodeChar = '`';
        continue;
      }

      if (ch === '/' && text[i + 1] === '/') {
        let j = i + 2;
        while (j < end && text[j] !== '\n') j += 1;
        blank(i, j);
        i = j;
        continue;
      }

      if (ch === '/' && text[i + 1] === '*') {
        let j = i + 2;
        while (j < end && !(text[j] === '*' && text[j + 1] === '/')) j += 1;
        j = Math.min(end, j + 2);
        blank(i, j);
        i = j;
        continue;
      }

      if (ch === '/' && isRegexStart(previousCodeChar)) {
        let j = i + 1;
        let inClass = false;
        while (j < end) {
          if (text[j] === '\\') {
            j += 2;
            continue;
          }
          if (text[j] === '[') inClass = true;
          else if (text[j] === ']') inClass = false;
          else if (text[j] === '/' && !inClass) {
            j += 1;
            break;
          }
          j += 1;
        }
        blank(i, j);
        i = j;
        previousCodeChar = '/';
        continue;
      }

      if (!/\s/.test(ch)) previousCodeChar = ch;
      i += 1;
    }
  }

  scan(0, text.length);
  return { literals, masked: masked.join('') };
}

function normalizeSourceLiteral(value) {
  return normalizeSourceText(
    value
      .replace(/\\(['"\\`])/g, '$1')
      .replace(/\$\{([^}]+)\}/g, '{$1}'),
  );
}

function isTranslationRuleLine(line) {
  return /^\s*\[\s*\/(?:\\.|[^/])+\/[gimsuy]*\s*,/.test(line);
}

function isLocalizedSourceText(text) {
  return sourceStringKeys.has(normalizeSourceLiteral(text));
}

function collectHtmlKeys(file, source, used, staticUsed) {
  const comments = commentRanges(source);
  const lineOf = makeLineLocator(source);
  const re = /data-i18n(?:-title|-placeholder|-html|-aria-label|-alt)?\s*=\s*(?:"([^"]+)"|'([^']+)')/g;
  let match;
  while ((match = re.exec(source))) {
    if (inRanges(match.index, comments)) continue;
    const key = (match[1] || match[2] || '').trim();
    if (!key) continue;
    const location = `${rel(file)}:${lineOf(match.index)}`;
    if (!used.has(key)) used.set(key, []);
    used.get(key).push(location);
    if (staticUsed) {
      if (!staticUsed.has(key)) staticUsed.set(key, []);
      staticUsed.get(key).push(location);
    }
  }
}

function scanHtmlResidual(file, source) {
  const issues = [];
  const lineOf = makeLineLocator(source);
  const tokenRe = /<!--[\s\S]*?-->|<![^>]*>|<\?[\s\S]*?\?>|<script\b[\s\S]*?<\/script\s*>|<style\b[\s\S]*?<\/style\s*>|<\/?([a-zA-Z][\w:-]*)((?:"[^"]*"|'[^']*'|[^'">])*)>/gi;
  const stack = [];
  let lastIndex = 0;
  let match;

  function ancestorLocalizesText() {
    return stack.some((frame) => frame.i18n);
  }

  function pushText(start, end) {
    const text = source.slice(start, end);
    if (!text || !VI_RE.test(text)) return;
    if (ancestorLocalizesText()) return;
    if (!hasResidualVietnamese(text)) return;
    if (isLocalizedSourceText(text)) return;
    issues.push(`${rel(file)}:${lineOf(start)} hardcoded text ${JSON.stringify(snippet(text))}`);
  }

  while ((match = tokenRe.exec(source))) {
    pushText(lastIndex, match.index);

    const token = match[0];
    lastIndex = match.index + token.length;

    if (token.startsWith('<!--') || token.startsWith('<!') || token.startsWith('<?')) continue;
    if (/^<script\b/i.test(token) || /^<style\b/i.test(token)) continue;

    const close = /^<\s*\/\s*([a-zA-Z][\w:-]*)/.exec(token);
    if (close) {
      const tag = close[1].toLowerCase();
      for (let i = stack.length - 1; i >= 0; i -= 1) {
        if (stack[i].tag === tag) {
          stack.length = i;
          break;
        }
      }
      continue;
    }

    const open = /^<\s*([a-zA-Z][\w:-]*)([\s\S]*?)(\/?)>$/.exec(token);
    if (!open) continue;

    const tag = open[1].toLowerCase();
    const attrs = parseAttributes(open[2]);
    const localizesText = Boolean(attrs['data-i18n'] || attrs['data-i18n-html']);

    const localizableAttrs = [
      ['title', 'data-i18n-title'],
      ['placeholder', 'data-i18n-placeholder'],
      ['aria-label', 'data-i18n-aria-label'],
      ['alt', 'data-i18n-alt'],
    ];
    for (const [attrName, keyAttr] of localizableAttrs) {
      const value = attrs[attrName];
      if (!value || !VI_RE.test(value) || attrs[keyAttr]) continue;
      if (!hasResidualVietnamese(value) || isLocalizedSourceText(value)) continue;
      issues.push(
        `${rel(file)}:${lineOf(match.index)} <${tag} ${attrName}=${JSON.stringify(snippet(value))}> has Vietnamese but no ${keyAttr}`,
      );
    }

    if (!VOID_TAGS.has(tag) && !open[3]) stack.push({ tag, i18n: localizesText });
  }

  pushText(lastIndex, source.length);
  return issues;
}

// ---------------------------------------------------------------- runtime locale safety

const DANGEROUS_KEYS = ['__proto__', 'prototype', 'constructor'];
const MISSING_KEY = '__portbridge_locale_missing__';

function loadLocaleRuntime(file) {
  const sandbox = { module: { exports: {} } };
  try {
    vm.runInNewContext(read(file), sandbox, { timeout: 1000 });
  } catch (error) {
    return { error: error.message, api: null };
  }
  const api = sandbox.module && sandbox.module.exports;
  return {
    error: null,
    api: api && typeof api === 'object' && !Array.isArray(api) ? api : null,
  };
}

function checkLocaleRuntime(api, file) {
  const label = rel(file);
  const result = { dictionaries: {}, enBySource: null, api };

  if (!api) {
    fail(`${label}: runtime module did not export an object`);
    return result;
  }

  const messages = api.messages;
  for (const locale of LOCALES) {
    const dictionary = (messages && messages[locale]) || api[locale];
    if (!dictionary || typeof dictionary !== 'object' || Array.isArray(dictionary)) {
      fail(`${label}: runtime dictionary "${locale}" is missing`);
      continue;
    }

    result.dictionaries[locale] = dictionary;
    const keys = Object.keys(dictionary);
    if (!keys.length) fail(`${label}: runtime dictionary "${locale}" has no keys`);

    const empty = [];
    const badType = [];
    const dangerous = [];
    for (const key of keys) {
      if (DANGEROUS_KEYS.includes(key)) dangerous.push(key);
      const value = dictionary[key];
      if (value === '' || value === null || value === undefined) empty.push(key);
      else if (typeof value !== 'string' && typeof value !== 'function') badType.push(key);
    }

    if (dangerous.length) fail(`${label}: unsafe keys in ${locale}: ${dangerous.join(', ')}`);
    if (empty.length) fail(`${label}: empty ${locale} translations: ${uniqueSorted(empty).join(', ')}`);
    if (badType.length) fail(`${label}: non-string ${locale} translations: ${uniqueSorted(badType).join(', ')}`);
  }

  result.enBySource = api.enBySource;
  if (!result.enBySource || typeof result.enBySource !== 'object' || Array.isArray(result.enBySource)) {
    warn(`${label}: runtime module does not expose enBySource; source-string safety checks were skipped`);
    result.enBySource = null;
  } else {
    const sourceKeys = Object.keys(result.enBySource);
    const dangerous = sourceKeys.filter((key) => DANGEROUS_KEYS.includes(key));
    const empty = sourceKeys.filter((key) => {
      const value = result.enBySource[key];
      return value === '' || value === null || value === undefined || typeof value !== 'string';
    });
    if (dangerous.length) fail(`${label}: unsafe source-map keys: ${dangerous.join(', ')}`);
    if (empty.length) fail(`${label}: invalid source-map values: ${uniqueSorted(empty).join(', ')}`);
  }

  if (typeof api.normalizeLocale !== 'function') {
    fail(`${label}: normalizeLocale is not a function`);
  } else {
    const defaultLocale = api.defaultLocale || 'vi';
    if (api.normalizeLocale('en') !== 'en') fail(`${label}: normalizeLocale("en") is not "en"`);
    if (api.normalizeLocale('vi') !== 'vi') fail(`${label}: normalizeLocale("vi") is not "vi"`);
    if (api.normalizeLocale('EN') !== 'en') fail(`${label}: normalizeLocale("EN") is not "en"`);
    if (api.normalizeLocale('xx') !== defaultLocale) {
      fail(`${label}: normalizeLocale("xx") does not fall back to "${defaultLocale}"`);
    }
  }

  if (typeof api.resolve === 'function') {
    for (const key of DANGEROUS_KEYS) {
      if (api.resolve('en', key) !== undefined) fail(`${label}: resolve("en", "${key}") exposed an inherited value`);
    }
    if (api.resolve('en', MISSING_KEY) !== undefined) fail(`${label}: resolve("en", missingKey) did not return undefined`);
  } else {
    fail(`${label}: resolve is not a function`);
  }

  if (typeof api.translate === 'function') {
    for (const key of DANGEROUS_KEYS) {
      if (api.translate('en', key, 'fallback') !== 'fallback') {
        fail(`${label}: translate("en", "${key}") did not return the fallback`);
      }
    }
    if (api.translate('en', MISSING_KEY, 'fallback') !== 'fallback') {
      fail(`${label}: translate("en", missingKey, fallback) did not return the fallback`);
    }
  } else {
    fail(`${label}: translate is not a function`);
  }

  if (typeof api.translateSource === 'function') {
    for (const key of DANGEROUS_KEYS) {
      if (api.translateSource('en', key) !== key) {
        fail(`${label}: translateSource("en", "${key}") did not safely fall back to the source`);
      }
    }
  } else {
    fail(`${label}: translateSource is not a function`);
  }

  if (typeof api.enrichSourceMap === 'function') {
    const target = Object.create(null);
    target.keep = 'keep';
    const returned = api.enrichSourceMap(target);
    if (returned !== target) fail(`${label}: enrichSourceMap did not return its target`);
    if (target.keep !== 'keep') fail(`${label}: enrichSourceMap overwrote an existing target key`);
    for (const key of DANGEROUS_KEYS) {
      if (Object.prototype.hasOwnProperty.call(target, key)) {
        fail(`${label}: enrichSourceMap wrote unsafe key "${key}"`);
      }
    }

    const firstSource = result.enBySource ? Object.keys(result.enBySource)[0] : null;
    if (firstSource) {
      const overwrite = { [firstSource]: 'keep' };
      api.enrichSourceMap(overwrite);
      if (overwrite[firstSource] !== 'keep') {
        fail(`${label}: enrichSourceMap overwrote an existing source-map key`);
      }
    }

    if (api.enrichSourceMap(null) !== null) fail(`${label}: enrichSourceMap(null) did not return null`);
  } else {
    fail(`${label}: enrichSourceMap is not a function`);
  }

  if (typeof api.apply === 'function') {
    const defaultLocale = api.defaultLocale || 'vi';
    try {
      if (api.apply('en') !== 'en') fail(`${label}: apply("en") did not return "en"`);
      if (api.apply('xx') !== defaultLocale) {
        fail(`${label}: apply("xx") did not return "${defaultLocale}"`);
      }
    } catch (error) {
      fail(`${label}: apply threw without a DOM: ${error.message}`);
    }
  } else {
    fail(`${label}: apply is not a function`);
  }

  if (result.dictionaries.vi && result.dictionaries.en && result.enBySource) {
    const enBySource = result.enBySource;
    const collisions = [];
    for (const key of Object.keys(result.dictionaries.vi)) {
      const source = result.dictionaries.vi[key];
      const english = result.dictionaries.en[key];
      if (typeof source === 'string' && typeof english === 'string'
        && Object.prototype.hasOwnProperty.call(enBySource, source)
        && enBySource[source] !== english) {
        collisions.push(`${JSON.stringify(source)} -> ${JSON.stringify(enBySource[source])} / ${JSON.stringify(english)}`);
      }
    }
    if (collisions.length) {
      fail(`${label}: source-string collisions would make enBySource ambiguous: ${collisions.join(', ')}`);
    }
  }

  return result;
}

// ---------------------------------------------------------------- main

if (!fs.existsSync(UI_DIR)) {
  console.error(`UI locale coverage: FAIL\n- missing directory: ${rel(UI_DIR)}`);
  process.exit(1);
}

const uiFiles = walk(UI_DIR);
const jsFiles = uiFiles.filter((file) => /\.(?:js|cjs|mjs)$/i.test(file));
const htmlFiles = uiFiles.filter((file) => /\.html?$/i.test(file));
const jsonFiles = uiFiles.filter((file) => /\.json$/i.test(file) && !/manifest\.webmanifest$/i.test(file));

if (!htmlFiles.length) {
  console.error('UI locale coverage: FAIL\n- no HTML files under src/ui');
  process.exit(1);
}

const usedKeys = new Map();
const staticKeys = new Map();
const tCalls = [];

for (const file of htmlFiles) {
  const source = read(file);
  collectHtmlKeys(file, source, usedKeys, staticKeys);
}

// Also catch data-i18n markers emitted from JS templates.
for (const file of jsFiles) {
  // Mask comments so examples in comments do not become required keys.
  const source = maskComments(read(file));
  collectHtmlKeys(file, source, usedKeys, staticKeys);

  const lineOf = makeLineLocator(source);
  const staticCall = /\bt\(\s*(['"])((?:\\.|(?!\1)[^\\])*)\1/g;
  const templateCall = /\bt\(\s*`((?:\\.|[^`\\])*)`/g;
  for (const re of [staticCall, templateCall]) {
    let match;
    while ((match = re.exec(source))) {
      tCalls.push({
        value: match[2] || match[1],
        location: `${rel(file)}:${lineOf(match.index)}`,
      });
    }
  }
}

// t() is used both for dotted locale keys (t('nav.overview')) and for Vietnamese
// source strings looked up in the EN map (t('Đã lưu')). Classify after dictionary
// discovery so source-string call sites are not reported as missing keys.
const usedSourceStrings = new Map();
for (const call of tCalls) {
  if (/^(?=.*[a-z])[a-z0-9]+(?:[._:-][a-z0-9]+)+$/.test(call.value)) {
    if (!usedKeys.has(call.value)) usedKeys.set(call.value, []);
    usedKeys.get(call.value).push(call.location);
  } else if (hasResidualVietnamese(call.value)) {
    if (!usedSourceStrings.has(call.value)) usedSourceStrings.set(call.value, []);
    usedSourceStrings.get(call.value).push(call.location);
  }
}

const localeMaps = { vi: {}, en: {} };
const dictionaryRanges = [];
const dictionarySources = [];
const sourceStringKeys = new Set();
const sourceMapSources = [];
let dictionaryDetected = false;
const unevaluable = [];

for (const file of jsFiles) {
  const source = read(file);

  for (const candidate of findObjectCandidates(source)) {
    const object = evaluateObjectLiteral(candidate.literal);
    if (object === undefined) {
      const localeName = localeFromVariableName(candidate.name);
      const dictionaryName = /i18n|locale|translat|dict|strings|messages|text/i.test(candidate.name);
      if ((localeName || dictionaryName) && !isShorthandObjectLiteral(candidate.literal)) {
        unevaluable.push(`${rel(file)}:${makeLineLocator(source)(candidate.start)} (${candidate.name})`);
      }
      continue;
    }

    if (!object || typeof object !== 'object' || Array.isArray(object)) continue;

    const combined = localeEntriesFromObject(object);
    if (combined) {
      const entries = Object.entries(combined);
      if (entries.every(([, dictionary]) => looksLikeKeyTable(dictionary))) {
        dictionaryDetected = true;
        for (const [locale, dictionary] of entries) flattenInto(localeMaps[locale], dictionary);
        dictionarySources.push(`${rel(file)}:${candidate.name}`);
      }
      dictionaryRanges.push({ file, start: candidate.start, end: candidate.end });
      continue;
    }

    const localeName = localeFromVariableName(candidate.name);
    if (localeName && looksLikeKeyTable(object)) {
      dictionaryDetected = true;
      flattenInto(localeMaps[localeName], object);
      dictionaryRanges.push({ file, start: candidate.start, end: candidate.end });
      dictionarySources.push(`${rel(file)}:${candidate.name}`);
      continue;
    }

    if ((localeName || /i18n|locale|translat|dict|strings|messages|text/i.test(candidate.name)) && looksLikeSourceMap(object)) {
      // Vietnamese source-string -> English map, e.g. app.js EN = { 'Đã lưu': 'Saved' }.
      // This is a translation dictionary, not a key-based locale table, so it only contributes
      // localized source strings and must be excluded from the hardcoded-Vietnamese scan.
      for (const key of Object.keys(object)) sourceStringKeys.add(normalizeSourceText(key));
      dictionaryRanges.push({ file, start: candidate.start, end: candidate.end });
      sourceMapSources.push(`${rel(file)}:${candidate.name}`);
    }
  }
}

for (const file of jsonFiles) {
  const localeName = localeFromJsonFilename(file);
  if (!localeName) continue;
  let parsed;
  try {
    parsed = JSON.parse(read(file));
  } catch (error) {
    fail(`${rel(file)} is not valid JSON: ${error.message}`);
    continue;
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    fail(`${rel(file)} must contain a JSON object of translation keys`);
    continue;
  }
  dictionaryDetected = true;
  flattenInto(localeMaps[localeName], parsed);
  dictionarySources.push(`${rel(file)}:${localeName}`);
}

let runtimeLocale = null;
if (dictionaryDetected) {
  const runtimeFile = jsFiles.find((file) => path.basename(file).toLowerCase() === 'locales.js')
    || jsFiles.find((file) => /locale|i18n/i.test(path.basename(file)));

  if (runtimeFile) {
    const loaded = loadLocaleRuntime(runtimeFile);
    if (loaded.error) {
      fail(`${rel(runtimeFile)}: could not evaluate the locale runtime: ${loaded.error}`);
    } else {
      runtimeLocale = checkLocaleRuntime(loaded.api, runtimeFile);
      if (runtimeLocale.enBySource) {
        for (const source of Object.keys(runtimeLocale.enBySource)) {
          sourceStringKeys.add(normalizeSourceText(source));
        }
      }
    }
  } else {
    warn('no locales.js/i18n runtime module found; runtime dictionary safety checks were skipped');
  }
}

const usedList = uniqueSorted([...usedKeys.keys()]);

if (!dictionaryDetected) {
  console.log('UI locale coverage: SKIPPED');
  console.log('- no VI/EN locale dictionary detected yet');
  console.log(`- source files scanned: ${jsFiles.length} JS, ${htmlFiles.length} HTML`);
  console.log(`- data-i18n*/t() keys waiting for dictionary entries: ${usedList.length}`);
  if (usedList.length) console.log(`- pending keys: ${usedList.join(', ')}`);
  if (usedSourceStrings.size) console.log(`- t() Vietnamese source strings waiting for a dictionary: ${usedSourceStrings.size}`);
  if (unevaluable.length) {
    console.log(`- dictionary-looking objects that could not be evaluated: ${unevaluable.join(', ')}`);
  }
  console.log('Coverage checks will activate automatically when a dictionary is present.');
  process.exit(0);
}

// ---------------------------------------------------------------- coverage checks

if (unevaluable.length) {
  warn(`dictionary-looking objects that could not be evaluated: ${unevaluable.join(', ')}`);
}

const localeKeySets = {
  vi: new Set(Object.keys(localeMaps.vi)),
  en: new Set(Object.keys(localeMaps.en)),
};

for (const locale of LOCALES) {
  if (localeKeySets[locale].size === 0) {
    fail(`locale "${locale}" is missing or defines no keys`);
  }
}

if (localeKeySets.vi.size && localeKeySets.en.size) {
  const missingInEn = uniqueSorted([...localeKeySets.vi].filter((key) => !localeKeySets.en.has(key)));
  const missingInVi = uniqueSorted([...localeKeySets.en].filter((key) => !localeKeySets.vi.has(key)));

  if (missingInEn.length) fail(`keys defined in vi but missing from en: ${missingInEn.join(', ')}`);
  if (missingInVi.length) fail(`keys defined in en but missing from vi: ${missingInVi.join(', ')}`);
}

if (runtimeLocale) {
  for (const locale of LOCALES) {
    const runtimeDictionary = runtimeLocale.dictionaries[locale];
    if (!runtimeDictionary) continue;
    const runtimeKeys = new Set(Object.keys(runtimeDictionary));
    if (!setsEqual(runtimeKeys, localeKeySets[locale])) {
      const missingFromRuntime = uniqueSorted([...localeKeySets[locale]].filter((key) => !runtimeKeys.has(key)));
      const extraInRuntime = uniqueSorted([...runtimeKeys].filter((key) => !localeKeySets[locale].has(key)));
      fail(
        `runtime ${locale} dictionary differs from source extraction`
        + `${missingFromRuntime.length ? `; missing from runtime: ${missingFromRuntime.join(', ')}` : ''}`
        + `${extraInRuntime.length ? `; extra in runtime: ${extraInRuntime.join(', ')}` : ''}`,
      );
    }
  }
}

// Explicit static data-i18n coverage, both from extracted tables and through the runtime resolver.
const staticList = uniqueSorted([...staticKeys.keys()]);
for (const locale of LOCALES) {
  const missingStatic = staticList.filter((key) => !localeKeySets[locale].has(key));
  if (missingStatic.length) {
    fail(`static data-i18n keys missing from ${locale}: ${missingStatic.join(', ')}`);
  }

  if (runtimeLocale && runtimeLocale.api && typeof runtimeLocale.api.resolve === 'function') {
    const unresolved = staticList.filter((key) => runtimeLocale.api.resolve(locale, key) == null);
    if (unresolved.length) {
      fail(`static data-i18n keys unresolved by the runtime ${locale} dictionary: ${unresolved.join(', ')}`);
    }
  }
}

for (const locale of LOCALES) {
  const map = localeMaps[locale];
  const empty = [];
  const badType = [];

  for (const key of Object.keys(map)) {
    const value = map[key];
    if (value === '' || value === null || value === undefined) empty.push(key);
    else if (typeof value !== 'string' && typeof value !== 'function') badType.push(key);
  }

  if (empty.length) fail(`${locale} has empty translations: ${uniqueSorted(empty).join(', ')}`);
  if (badType.length) fail(`${locale} has non-string translations: ${uniqueSorted(badType).join(', ')}`);
}

const missingUsed = {};
for (const locale of LOCALES) {
  missingUsed[locale] = usedList.filter((key) => !localeKeySets[locale].has(key));
}

for (const locale of LOCALES) {
  if (missingUsed[locale].length) {
    fail(`used keys missing from ${locale}: ${missingUsed[locale].join(', ')}`);
  }
}

if (usedSourceStrings.size) {
  if (sourceStringKeys.size) {
    const missingSource = uniqueSorted(
      [...usedSourceStrings.keys()].filter((text) => !sourceStringKeys.has(normalizeSourceText(text))),
    );
    if (missingSource.length) {
      fail(`t() Vietnamese source strings missing from the EN source map: ${missingSource.join(', ')}`);
    }
  } else {
    warn(`t() source strings are used but no EN source-string map was detected: ${uniqueSorted([...usedSourceStrings.keys()]).join(', ')}`);
  }
}

const allDefined = new Set([...localeKeySets.vi, ...localeKeySets.en]);
const unused = uniqueSorted([...allDefined].filter((key) => !usedKeys.has(key)));
if (unused.length) {
  warn(`dictionary keys not referenced by data-i18n or static t(): ${unused.join(', ')}`);
}

const allUsedCovered = LOCALES.every((locale) => missingUsed[locale].length === 0)
  && setsEqual(localeKeySets.vi, localeKeySets.en);

// HTML language tag sanity.
for (const file of htmlFiles) {
  const source = read(file);
  const htmlTag = /<html\b[^>]*>/i.exec(source);
  if (!htmlTag) continue;
  const attrs = parseAttributes(/<html\b([^>]*)>/i.exec(htmlTag[0])[1]);
  const lang = (attrs.lang || '').trim();
  if (!lang) {
    warn(`${rel(file)} <html> has no lang attribute`);
  } else if (!LOCALES.includes(lang)) {
    fail(`${rel(file)} <html lang="${lang}"> is not one of: ${LOCALES.join(', ')}`);
  }
}

// Hardcoded Vietnamese scan. Only enforce it when the key migration is complete; otherwise report
// the pending state so a half-migrated branch does not fail on expected fallback copy.
const residual = [];
for (const file of htmlFiles) {
  residual.push(...scanHtmlResidual(file, read(file)));
}

for (const file of jsFiles) {
  let source = read(file);
  const ranges = dictionaryRanges.filter((range) => range.file === file);
  if (ranges.length) source = maskDictionaryRanges(source, ranges);

  const lineOf = makeLineLocator(source);
  const findings = new Map();
  const addFinding = (index, detail) => {
    const line = lineOf(index);
    if (!findings.has(line)) findings.set(line, detail);
  };

  const { literals, masked } = scanJsSource(source);

  // Anything still containing Vietnamese after strings/comments/regex are masked is bare source text.
  const maskedLines = masked.split(/\r?\n/);
  const lineStarts = [0];
  for (let i = 0; i < masked.length; i += 1) {
    if (masked[i] === '\n') lineStarts.push(i + 1);
  }
  for (let index = 0; index < maskedLines.length; index += 1) {
    const line = maskedLines[index];
    if (!VI_RE.test(line)) continue;
    if (/^\s*(\/\/|\*|\/\*)/.test(line)) continue;
    if (!hasResidualVietnamese(line)) continue;
    if (isTranslationRuleLine(line)) continue;
    addFinding(lineStarts[index], JSON.stringify(snippet(line)));
  }

  for (const literal of literals) {
    if (!VI_RE.test(literal.value) || !hasResidualVietnamese(literal.value)) continue;
    if (isLocalizedSourceText(literal.value)) continue;

    const plain = normalizeSourceText(stripHtmlTags(normalizeSourceLiteral(literal.value)));
    if (plain && sourceStringKeys.has(plain)) continue;

    let covered = false;
    if (plain) {
      for (const sourceKey of sourceStringKeys) {
        if (sourceKey.includes(plain) || plain.includes(sourceKey)) {
          covered = true;
          break;
        }
      }
    }
    if (covered) continue;

    addFinding(literal.start, JSON.stringify(snippet(literal.value)));
  }

  for (const [line, detail] of [...findings.entries()].sort((a, b) => a[0] - b[0])) {
    residual.push(`${rel(file)}:${line} ${detail}`);
  }
}

if (!allUsedCovered) {
  if (residual.length) {
    warn(`hardcoded Vietnamese scan skipped because key coverage is incomplete (${residual.length} finding(s) pending)`);
  }
} else if (residual.length) {
  const limit = FULL_OUTPUT ? residual.length : 30;
  for (const issue of residual.slice(0, limit)) fail(issue);
  if (residual.length > limit) {
    fail(`… and ${residual.length - limit} more hardcoded Vietnamese finding(s); rerun with UI_LOCALE_FULL=1`);
  }
}

// ---------------------------------------------------------------- report

const summary = [
  `dictionary: ${dictionarySources.length ? dictionarySources.join(', ') : 'none'}`,
  `keys: vi=${localeKeySets.vi.size}, en=${localeKeySets.en.size}, used=${usedList.length}`,
  `source-string maps: ${sourceMapSources.length ? sourceMapSources.join(', ') : 'none'}`,
  `runtime safety: ${runtimeLocale ? `checked (${Object.keys(runtimeLocale.enBySource || {}).length} source entries)` : 'skipped'}`,
];

if (warnings.length) {
  console.log('UI locale coverage warnings:');
  for (const message of warnings) console.log(`- ${message}`);
}

if (failures.length) {
  console.error('UI locale coverage: FAIL');
  for (const message of summary) console.error(`- ${message}`);
  for (const message of failures) console.error(`- ${message}`);
  process.exit(1);
}

console.log('UI locale coverage: OK');
for (const message of summary) console.log(`- ${message}`);
if (!allUsedCovered) {
  console.log('- residual Vietnamese enforcement deferred until key coverage is complete');
}
