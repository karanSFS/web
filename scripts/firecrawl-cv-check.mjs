import { register } from 'node:module';
import { pathToFileURL } from 'node:url';
import { readFileSync } from 'node:fs';

register('./ts-ext-loader.mjs', pathToFileURL('./scripts/'));

const env = readFileSync(new URL('../.env.local', import.meta.url), 'utf8');
for (const line of env.split('\n')) {
  if (!line || line.startsWith('#') || !line.includes('=')) continue;
  const index = line.indexOf('=');
  const key = line.slice(0, index).trim();
  const value = line.slice(index + 1).trim().replace(/^"|"$/g, '');
  if (!(key in process.env)) process.env[key] = value;
}

const { linesFromItems, parseResume } = await import('../src/lib/resume-parser.ts');
const { enrichProjectsFromPages, publicHttpUrl } = await import('../src/lib/firecrawl.ts');
const { extractTextItems, getDocumentProxy } = await import('unpdf');

if (publicHttpUrl('http://localhost:3000') || publicHttpUrl('file:///etc/passwd')) {
  throw new Error('Private URLs should be rejected');
}

const path = '/Users/reactnative-7/.cursor/projects/Users-reactnative-7-Documents-Karan-SFS/attachments/0e625fe7-3a9a-47d5-a10e-436abee814be/cv.pdf';
const bytes = new Uint8Array(readFileSync(path));
const pdf = await getDocumentProxy(bytes);
const { totalPages, items } = await extractTextItems(pdf);
const parsed = parseResume(linesFromItems(items), totalPages);
const before = (parsed.projects ?? []).map((project) => ({
  name: project.name,
  summary: project.summary,
  features: project.features ?? null,
}));

const enrichment = await enrichProjectsFromPages(parsed);
const after = enrichment.extracted.projects ?? [];

if (after.length !== before.length) throw new Error('Project count changed during page enrichment');
for (const project of after) {
  const previous = before.find((item) => item.name === project.name);
  if (!previous) throw new Error(`Project ${project.name} was lost`);
  if (previous.summary && project.summary !== previous.summary) {
    throw new Error(`Existing summary for ${project.name} was replaced`);
  }
  if (project.summary && /@|linkedin\.com|github\.com/i.test(project.summary)) {
    throw new Error(`Summary for ${project.name} contains contact details`);
  }
}

console.log(
  JSON.stringify(
    after.map((project) => ({
      name: project.name,
      url: project.url,
      keptSummary: Boolean(project.summary),
      filledFeatures: Boolean(project.features),
    })),
  ),
);
console.log('firecrawl-cv-check-passed');
