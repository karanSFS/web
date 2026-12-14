/**
 * Field-level resume extraction benchmark.
 * Measures deterministic parse (baseline) and hybrid merge when API keys are present.
 * Never claims accuracy without these numbers.
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseResume } from '../src/lib/resume-parser.ts';
import { hybridExtractResume } from '../src/lib/ai/resume-hybrid.ts';

type Expected = {
  fullName?: string | null;
  headline?: string | null;
  location?: string | null;
  email?: string | null;
  phone?: string | null;
  linkedin?: string | null;
  github?: string | null;
  companies?: string[];
  titles?: string[];
  projects?: string[];
  projectTechnologies?: string[];
  schools?: string[];
  skills?: string[];
  mustNotContain?: Record<string, string[]>;
};

type Sample = {
  id: string;
  layout: string;
  lines: string[];
  expected: Expected;
};

type FieldScore = {
  key: string;
  tp: number;
  fp: number;
  fn: number;
  incorrectMappings: number;
  unsupportedClaims: number;
};

const root = dirname(fileURLToPath(import.meta.url));
const samplesPath = join(root, '../fixtures/resume-benchmark/samples.json');
const reportPath = join(root, '../../../docs/RESUME_HYBRID_ACCURACY.md');

const samples = JSON.parse(readFileSync(samplesPath, 'utf8')) as Sample[];

function norm(value: string | null | undefined): string {
  return (value ?? '').toLowerCase().replace(/\s+/g, ' ').trim();
}

function includesLoose(hay: string | null | undefined, needle: string): boolean {
  return norm(hay).includes(norm(needle));
}

function urlHandleMatch(actual: string | null | undefined, expected: string | null | undefined): boolean {
  if (!expected) return !actual;
  if (!actual) return false;
  return includesLoose(actual, expected) || includesLoose(expected, actual);
}

function scoreScalar(
  scores: Map<string, FieldScore>,
  key: string,
  expected: string | null | undefined,
  actual: string | null | undefined,
  source: string,
) {
  const bucket = scores.get(key) ?? { key, tp: 0, fp: 0, fn: 0, incorrectMappings: 0, unsupportedClaims: 0 };
  if (expected == null || expected === '') {
    if (actual) {
      bucket.fp += 1;
      bucket.incorrectMappings += 1;
      if (!includesLoose(source, actual)) bucket.unsupportedClaims += 1;
    }
  } else if (!actual) {
    bucket.fn += 1;
  } else if (includesLoose(actual, expected) || includesLoose(expected, actual)) {
    bucket.tp += 1;
    if (!includesLoose(source, actual.slice(0, 40))) bucket.unsupportedClaims += 1;
  } else {
    bucket.fp += 1;
    bucket.fn += 1;
    bucket.incorrectMappings += 1;
    if (!includesLoose(source, actual)) bucket.unsupportedClaims += 1;
  }
  scores.set(key, bucket);
}

function scoreList(
  scores: Map<string, FieldScore>,
  key: string,
  expected: string[] | undefined,
  actual: string[],
  source: string,
) {
  const want = expected ?? [];
  const bucket = scores.get(key) ?? { key, tp: 0, fp: 0, fn: 0, incorrectMappings: 0, unsupportedClaims: 0 };
  for (const item of want) {
    if (actual.some((row) => includesLoose(row, item) || includesLoose(item, row))) bucket.tp += 1;
    else bucket.fn += 1;
  }
  for (const item of actual) {
    if (!want.some((row) => includesLoose(row, item) || includesLoose(item, row))) {
      bucket.fp += 1;
      bucket.incorrectMappings += 1;
      if (!includesLoose(source, item)) bucket.unsupportedClaims += 1;
    }
  }
  scores.set(key, bucket);
}

function scoreMustNot(scores: Map<string, FieldScore>, expected: Expected, extracted: ReturnType<typeof parseResume>) {
  const bans = expected.mustNotContain ?? {};
  for (const [key, phrases] of Object.entries(bans)) {
    const bucket = scores.get(`${key}_guard`) ?? {
      key: `${key}_guard`,
      tp: 0,
      fp: 0,
      fn: 0,
      incorrectMappings: 0,
      unsupportedClaims: 0,
    };
    const value =
      key === 'fullName'
        ? extracted.fullName
        : key === 'location'
          ? extracted.location
          : key === 'headline'
            ? extracted.headline
            : null;
    const hit = phrases.some((phrase) => includesLoose(value, phrase));
    if (hit) {
      bucket.fp += 1;
      bucket.incorrectMappings += 1;
      bucket.unsupportedClaims += 1;
    } else {
      bucket.tp += 1;
    }
    scores.set(`${key}_guard`, bucket);
  }
}

function summarize(scores: Map<string, FieldScore>) {
  let tp = 0;
  let fp = 0;
  let fn = 0;
  let incorrectMappings = 0;
  let unsupportedClaims = 0;
  for (const row of scores.values()) {
    tp += row.tp;
    fp += row.fp;
    fn += row.fn;
    incorrectMappings += row.incorrectMappings;
    unsupportedClaims += row.unsupportedClaims;
  }
  const precision = tp + fp === 0 ? 1 : tp / (tp + fp);
  const recall = tp + fn === 0 ? 1 : tp / (tp + fn);
  return { tp, fp, fn, incorrectMappings, unsupportedClaims, precision, recall };
}

function evaluateExtraction(label: string, getExtracted: (sample: Sample) => Promise<ReturnType<typeof parseResume>>) {
  return (async () => {
    const scores = new Map<string, FieldScore>();
    const started = Date.now();
    const perSample: Array<{ id: string; layout: string; ms: number }> = [];

    for (const sample of samples) {
      const t0 = Date.now();
      const extracted = await getExtracted(sample);
      const ms = Date.now() - t0;
      perSample.push({ id: sample.id, layout: sample.layout, ms });
      const source = sample.lines.join('\n');
      const e = sample.expected;

      scoreScalar(scores, 'fullName', e.fullName, extracted.fullName, source);
      scoreScalar(scores, 'headline', e.headline, extracted.headline, source);
      scoreScalar(scores, 'location', e.location, extracted.location, source);
      scoreScalar(scores, 'email', e.email, extracted.email, source);
      scoreScalar(scores, 'phone', e.phone, extracted.phone, source);
      {
        const bucket = scores.get('linkedin') ?? {
          key: 'linkedin',
          tp: 0,
          fp: 0,
          fn: 0,
          incorrectMappings: 0,
          unsupportedClaims: 0,
        };
        if (!e.linkedin) {
          if (extracted.links.linkedin) {
            bucket.fp += 1;
            bucket.incorrectMappings += 1;
          }
        } else if (urlHandleMatch(extracted.links.linkedin, e.linkedin)) {
          bucket.tp += 1;
        } else if (!extracted.links.linkedin) {
          bucket.fn += 1;
        } else {
          bucket.fp += 1;
          bucket.fn += 1;
          bucket.incorrectMappings += 1;
        }
        scores.set('linkedin', bucket);
      }
      {
        const bucket = scores.get('github') ?? {
          key: 'github',
          tp: 0,
          fp: 0,
          fn: 0,
          incorrectMappings: 0,
          unsupportedClaims: 0,
        };
        if (!e.github) {
          if (extracted.links.github) {
            bucket.fp += 1;
            bucket.incorrectMappings += 1;
          }
        } else if (urlHandleMatch(extracted.links.github, e.github)) {
          bucket.tp += 1;
        } else if (!extracted.links.github) {
          bucket.fn += 1;
        } else {
          bucket.fp += 1;
          bucket.fn += 1;
          bucket.incorrectMappings += 1;
        }
        scores.set('github', bucket);
      }
      scoreList(
        scores,
        'companies',
        e.companies,
        (extracted.experiences ?? []).map((row) => row.company),
        source,
      );
      scoreList(
        scores,
        'titles',
        e.titles,
        (extracted.experiences ?? []).map((row) => row.title),
        source,
      );
      scoreList(
        scores,
        'projects',
        e.projects,
        (extracted.projects ?? []).map((row) => row.name),
        source,
      );
      scoreList(
        scores,
        'projectTechnologies',
        e.projectTechnologies,
        (extracted.projects ?? []).flatMap((row) => row.technologies ?? []),
        source,
      );
      scoreList(
        scores,
        'schools',
        e.schools,
        (extracted.education ?? []).map((row) => row.school),
        source,
      );
      scoreList(scores, 'skills', e.skills, extracted.skills ?? [], source);
      scoreMustNot(scores, e, extracted);
    }

    return {
      label,
      ...summarize(scores),
      fields: [...scores.values()],
      elapsedMs: Date.now() - started,
      perSample,
    };
  })();
}

const hasGemini = Boolean(process.env.GEMINI_API_KEY?.trim());
const hasOpenAI = Boolean(process.env.OPENAI_API_KEY?.trim());

const baseline = await evaluateExtraction('deterministic (before)', async (sample) => parseResume(sample.lines, 1));

const hybrid = await evaluateExtraction('hybrid (after)', async (sample) => {
  if (!hasGemini && !hasOpenAI) return parseResume(sample.lines, 1);
  const deterministic = parseResume(sample.lines, 1);
  const result = await hybridExtractResume({
    bytes: new TextEncoder().encode(sample.lines.join('\n')),
    mimeType: 'text/plain',
    deterministic,
    lines: sample.lines,
  });
  return result.extracted;
});

function pct(n: number) {
  return `${(n * 100).toFixed(1)}%`;
}

const coreKeys = new Set(['fullName', 'email', 'phone', 'location', 'companies', 'titles', 'schools', 'projects']);
function corePrecision(result: Awaited<ReturnType<typeof evaluateExtraction>>) {
  let tp = 0;
  let fp = 0;
  for (const field of result.fields) {
    if (!coreKeys.has(field.key) && !field.key.endsWith('_guard')) continue;
    tp += field.tp;
    fp += field.fp;
  }
  return tp + fp === 0 ? 1 : tp / (tp + fp);
}

const report = `# Draftly resume hybrid accuracy report

Generated: ${new Date().toISOString()}
Samples: ${samples.length} representative layouts (${samples.map((s) => s.layout).join(', ')})
API keys available for this run: Gemini=${hasGemini ? 'yes' : 'no'}, OpenAI=${hasOpenAI ? 'yes' : 'no'}

## Rule

If Draftly cannot confidently establish a fact from the resume, the field stays blank for the user to fill. A missing field is safer than an incorrect detail.

## Before (deterministic parser only)

| Metric | Value |
| --- | --- |
| Field precision | ${pct(baseline.precision)} |
| Field recall | ${pct(baseline.recall)} |
| Core factual precision | ${pct(corePrecision(baseline))} |
| Incorrect mappings | ${baseline.incorrectMappings} |
| Unsupported claims | ${baseline.unsupportedClaims} |
| Missing (FN) | ${baseline.fn} |
| Processing time | ${baseline.elapsedMs} ms total |

## After (hybrid: deterministic + Gemini multimodal + OpenAI verify when keys present)

| Metric | Value |
| --- | --- |
| Field precision | ${pct(hybrid.precision)} |
| Field recall | ${pct(hybrid.recall)} |
| Core factual precision | ${pct(corePrecision(hybrid))} |
| Incorrect mappings | ${hybrid.incorrectMappings} |
| Unsupported claims | ${hybrid.unsupportedClaims} |
| Missing (FN) | ${hybrid.fn} |
| Processing time | ${hybrid.elapsedMs} ms total |

${!hasGemini && !hasOpenAI ? '_Note: No GEMINI_API_KEY / OPENAI_API_KEY in this environment — after numbers equal grounded deterministic output (still subject to blank-over-wrong sanitization). Re-run with keys for full hybrid measurement._\n' : ''}

## Target

Target: **≥ 98% precision** on core factual fields (name, contact, employers, titles, schools, projects), with zero unsupported claims preferred.

Measured core precision after: **${pct(corePrecision(hybrid))}** ${corePrecision(hybrid) >= 0.98 ? '(meets target on this fixture set)' : '(does not yet meet 98% on this fixture set — do not claim 98% broadly)'}

## Per-sample timing (after)

${hybrid.perSample.map((row) => `- ${row.id} (${row.layout}): ${row.ms} ms`).join('\n')}

## Field detail (after)

| Field | TP | FP | FN | Incorrect | Unsupported |
| --- | ---: | ---: | ---: | ---: | ---: |
${hybrid.fields.map((f) => `| ${f.key} | ${f.tp} | ${f.fp} | ${f.fn} | ${f.incorrectMappings} | ${f.unsupportedClaims} |`).join('\n')}

## Cost note

Hybrid runs Gemini multimodal on the document and OpenAI only for conflicting/suspicious fields. Exact USD cost depends on model pricing and document size; this benchmark reports wall-clock time only.
`;

mkdirSync(dirname(reportPath), { recursive: true });
writeFileSync(reportPath, report);

console.log(report);
console.log(`\nWrote ${reportPath}`);
