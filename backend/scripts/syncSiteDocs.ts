import { readFile, writeFile } from 'node:fs/promises';
import { platformRoadmapCards } from '../../src/data/platformRoadmap.js';

// Only the public feature description is copied from the README.
const readme = await readFile(new URL('../../README.md', import.meta.url), 'utf8');
const overview = readme.match(/^# PrismCode\s+([^\r\n]+)/)?.[1];
if (!overview) throw new Error('The PrismCode README overview is missing.');
const readmeFeatures = readme.match(/^## Features\r?\n([\s\S]*?)(?=^## )/m)?.[1];
if (!readmeFeatures) throw new Error('The PrismCode README features are missing.');
const readPolicySections = async (page: string) => {
  const source = await readFile(new URL('../../src/pages/' + page + '.tsx', import.meta.url), 'utf8');
  const labels = [...source.matchAll(/\blabel: '\d+\. ([^']+)'/g)].map(match => match[1]);
  if (!labels.length) throw new Error('Policy section headings are missing in ' + page + '.');
  return labels;
};
const [privacy, terms] = await Promise.all([readPolicySections('PrivacyPolicy'), readPolicySections('TermsOfService')]);
const snapshot = {
  overview,
  features: [...readmeFeatures.matchAll(/^- \*\*(.+?)\*\*/gm)].map(match => match[1]),
  roadmap: platformRoadmapCards.map(({ id, title, description, link }) => ({ id, title, description, path: link })),
  policies: { privacy, terms },
};
const target = new URL('../src/data/siteDocsSnapshot.json', import.meta.url);
const content = JSON.stringify(snapshot, null, 2) + '\n';
if (process.argv.includes('--check')) {
  if ((await readFile(target, 'utf8')).replaceAll('\r\n', '\n') !== content) {
    throw new Error('Site help snapshot is out of date. Run npm run ai:sync-site-docs.');
  }
} else {
  await writeFile(target, content);
}
