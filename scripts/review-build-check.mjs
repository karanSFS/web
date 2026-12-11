import { register } from 'node:module';
import { pathToFileURL } from 'node:url';
import { readFileSync } from 'node:fs';

register('./alias-loader.mjs', pathToFileURL('./scripts/'));

const { linesFromItems, parseResume } = await import('../src/lib/resume-parser.ts');
const { buildReview } = await import('../src/lib/resume-review.ts');
const { extractTextItems, getDocumentProxy } = await import('unpdf');

const path = '/Users/reactnative-7/.cursor/projects/Users-reactnative-7-Documents-Karan-SFS/attachments/0e625fe7-3a9a-47d5-a10e-436abee814be/cv.pdf';
const bytes = new Uint8Array(readFileSync(path));
const pdf = await getDocumentProxy(bytes);
const { totalPages, items } = await extractTextItems(pdf);
const parsed = parseResume(linesFromItems(items), totalPages);

try {
  const review = buildReview(parsed, null, [], [], [], 'pdf');
  console.log('review-ok', review.projects.length, review.personal.find((item) => item.key === 'summary')?.value?.length);
} catch (error) {
  console.log('review-error', error instanceof Error ? error.message : String(error));
  if (error && typeof error === 'object' && 'issues' in error) console.log(JSON.stringify(error.issues, null, 2));
  process.exitCode = 1;
}
