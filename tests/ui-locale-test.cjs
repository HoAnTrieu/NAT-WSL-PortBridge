'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'src/ui/index.html'), 'utf8');
const app = fs.readFileSync(path.join(ROOT, 'src/ui/app.js'), 'utf8');

assert.match(html, /data-action="set-locale"/, 'settings should expose a locale selector');
assert.match(app, /function getLocale\(/, 'UI should expose locale state');
assert.match(app, /function setLocale\(/, 'UI should expose locale switching');
assert.match(app, /LOCALE_KEY\s*=\s*['"]portbridge\.locale['"]/, 'locale should use the stable storage key');
assert.match(app, /localStorage\.setItem\(LOCALE_KEY/, 'locale should persist');
assert.match(app, /function t\(/, 'UI should provide a translation lookup');
assert.match(html, /<script src="\/locales\.js"><\/script>\s*<script src="\/app\.js"><\/script>/, 'locale table should load before app runtime');

console.log('UI locale foundation OK');
