import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';

// Input: build-al-adab-reader-link.mjs --output <new-reader.js>
const [input, output, ...extra] = process.argv.slice(2);
if (!input || !output || extra.length) throw new Error('Usage: node scripts/build-single-home-wordmark.mjs LINKED_READER NEW_READER');
const bytes = await readFile(input);
if (createHash('sha256').update(bytes).digest('hex') !== '28619051df9b6fcba0ea417533db3076ddb89ceef89e8111644659f4dd72b9d5') throw new Error('Unexpected linked-reader input');
const anchor = ':root:has(.front):not(.seekout) #top .brand{position:static;left:auto;transform:none;flex:none}';
const rule = '@media(min-width:992px){:root:not([data-side=rail]):has(.front):not(.seekout) #top .brand{display:none}}';
const source = bytes.toString('utf8');
if (source.split(anchor).length !== 2 || source.includes(rule)) throw new Error('Ambiguous homepage brand rule');
await writeFile(output, source.replace(anchor, () => anchor + rule), { flag: 'wx' });
