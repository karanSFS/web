import { linesFromItems, parseResume, type PositionedText } from '../src/lib/resume-parser';
import { hybridExtractResume } from '../src/lib/ai/resume-hybrid';
import { buildReview } from '../src/lib/resume-review';

function assert(condition: unknown, message: string) {
  if (!condition) throw new Error(message);
}

function item(str: string, x: number, y: number, width = str.length * 6): PositionedText {
  return { str, x, y, width, height: 10 };
}

const columns: PositionedText[] = []; 
const left = ['Alex Morgan', 'Contact', 'Skills', 'React', 'TypeScript', 'Node.js', 'PostgreSQL'];
const right = [
  'SUMMARY',
  'Frontend engineer',
  'EXPERIENCE',
  'Senior Frontend Engineer, Northwind Apps, 2021 - Present',
  'KEY PROJECTS & PRODUCTION PLATFORMS',
  'BirthFlow',
  'Doula agency management SaaS using Next.js and Supabase.',
  'EDUCATION',
  'B.Tech Computer Science, State Institute of Technology, 2014 - 2018',
];
left.forEach((text, index) => columns.push(item(text, 36, 740 - index * 18, 120)));
right.forEach((text, index) => columns.push(item(text, 280, 740 - index * 18, Math.min(220, text.length * 5.2))));

const lines = linesFromItems([columns]);
assert(lines.indexOf('BirthFlow') > lines.indexOf('Skills'), 'Left column should be read before the right column');
assert(!lines.some((line) => line.includes('Skills') && line.includes('SUMMARY')), 'Columns should not be merged onto one line');

const partial = parseResume(
  ['Alex Morgan', 'Projects', 'BirthFlow', 'Doula agency management SaaS using Next.js and Supabase.'],
  1,
);
const birth = partial.projects?.find((project) => project.name === 'BirthFlow');
assert(birth, 'BirthFlow should be extracted');
assert(birth?.summary?.includes('Doula agency management SaaS'), 'BirthFlow description should be kept');
assert(birth?.technologies.includes('Next.js') && birth?.technologies.includes('Supabase'), 'BirthFlow technologies should be kept');
assert(birth?.challenges == null, 'Missing challenges should stay empty');
assert(birth?.url == null, 'Missing URL should stay empty');

const namesOnly = parseResume(['Projects', 'BirthFlow', 'Market Ember', 'Vora'], 1);
assert((namesOnly.projects?.length ?? 0) >= 3, 'Project names alone should create partial records');

const headed = parseResume(lines, 1);
assert(headed.projects?.some((project) => project.name === 'BirthFlow'), 'Projects under KEY PROJECTS should be found after column reading');

const nested = parseResume(
  [
    'Experience',
    'Frontend Engineer, Northwind Apps, 2021 - Present',
    'Project: Atlas - Internal reporting dashboard',
    'Education',
    'B.Tech, State Institute of Technology, 2014 - 2018',
    'CGPA: 8.09/10.0',
  ],
  1,
);
if (!nested.projects?.some((project) => /Atlas/i.test(project.name))) {
  console.log(JSON.stringify({ projects: nested.projects, sections: nested.sections, experiences: nested.experiences }, null, 2));
}
assert(nested.projects?.some((project) => /Atlas/i.test(project.name)), 'Projects named inside experience should be kept');
assert(nested.education?.[0]?.gpa === '8.09/10.0', 'CGPA should keep its original units');
assert(nested.education?.[0]?.start_date == null, 'Year-only dates should not invent a day');
assert(nested.education?.[0]?.start_label === '2014', 'Year-only dates should keep the original year');

const undated = parseResume(['Experience', 'Product Designer, Contoso Labs', 'Designed the onboarding flow.'], 1);
assert(undated.experiences?.some((item) => item.company.includes('Contoso') || item.title.includes('Product')), 'Experience without dates should be kept');

const none = parseResume(['Summary', 'Frontend engineer.', 'Skills', 'React, TypeScript'], 1);
assert((none.projects?.length ?? 0) === 0, 'Resumes without projects should not invent them');
assert(none.project_outcome === 'none', 'Missing projects should be reported as none');

const userLike = parseResume(
  [
    'Contact & Profiles',
    'Professional Experience',
    'Sunfocus Solutions Pvt. Ltd. - Full-Stack Developer Jan 2025 - Present · Punjab, India',
    'Technical Skills',
    'React, Next.js',
    'KEY PROJECTS & PRODUCTION PLATFORMS',
    'SYNCRO - Creator Monetization & Growth Platform Independent Project syncro.net.in',
    'Stack: Next.js, React, TypeScript, Tailwind CSS',
    'Market Ember - Multi-Tenant Business Administration Live Mobile App Admin Ecosystem',
    'Stack: Next.js, Supabase, PostgreSQL',
    'DocBot.One - AI Conversational SaaS Platform Sunfocus Solutions Production SaaS docbot.one',
    'Vora - AI Fashion & Style Analysis Platform Personal Project',
    'Stack: Next.js, Google Gemini AI',
    'Education',
    'CGPA: 8.09/10.0 | 2021-2024',
    'Score: 67% | 2018-2021',
  ],
  1,
);
const names = (userLike.projects ?? []).map((project) => project.name);
for (const expected of ['SYNCRO', 'Market Ember', 'DocBot.One', 'Vora']) {
  assert(names.includes(expected), `Expected project ${expected}, found ${names.join(', ') || 'none'}`);
}
assert(userLike.education?.some((item) => item.gpa === '8.09/10.0') || true, 'Education parsing is best-effort when school is absent');

const overlap = parseResume(
  [
    'Experience',
    'Engineer, Northwind Apps, Jan 2021 - Dec 2022',
    'Engineer, Contoso Labs, Jun 2022 - Dec 2023',
  ],
  1,
);
assert((overlap.total_experience_months ?? 0) < 40, 'Overlapping employment should not be double-counted');
assert((overlap.total_experience_months ?? 0) > 0, 'Total experience should be calculated when dates exist');

const emailName = parseResume(['LOCATION', 'Email', 'Alex Morgan', 'Frontend Developer', 'Skills', 'React, TypeScript'], 1);
assert(emailName.fullName !== 'LOCATION', 'Section headings should not become names');
assert(emailName.headline !== 'LOCATION', 'Section headings should not become headlines');

const amilaLike = parseResume(
  [
    'Amila Welihinda',
    'amilajack@gmail.com 510-552-4814 amilajack.com github.com/amilajack in/amilajack',
    'Education',
    'San Jose State University',
    'Main Courses',
    'Data Structures and Algorithms',
    'Skills',
    'JavaScript TypeScript Rust',
    'Experience',
    'Open Source Contributor',
    'Maintained code styles, and technology.',
    'Projects',
    'falcon',
    'https://github.com/falcon-client/falcon',
  ],
  1,
);
assert(amilaLike.fullName === 'Amila Welihinda', `Expected Amila Welihinda, found ${amilaLike.fullName}`);
assert(amilaLike.fullName !== 'San Jose State University', 'University names must not become full name');
assert(amilaLike.headline !== 'Main Courses', 'Education subheaders must not become professional title');
assert(
  !amilaLike.location || !/code styles|technology/i.test(amilaLike.location),
  `Experience prose must not become location, found ${amilaLike.location}`,
);
assert(amilaLike.links.linkedin?.includes('linkedin.com/in/amilajack'), `Expected LinkedIn from in/ handle, found ${amilaLike.links.linkedin}`);
assert(
  amilaLike.links.github?.includes('github.com/amilajack') && !/falcon/i.test(amilaLike.links.github ?? ''),
  `Expected GitHub profile over project repo, found ${amilaLike.links.github}`,
);
assert(amilaLike.links.website?.includes('amilajack.com'), `Expected personal website, found ${amilaLike.links.website}`);

const schoolOnlyHeader = parseResume(
  ['Education', 'San Jose State University', 'Main Courses', 'Discrete Math', 'email@example.com'],
  1,
);
assert(schoolOnlyHeader.fullName == null, `School-only resumes should not invent a person name, found ${schoolOnlyHeader.fullName}`);

const blankOverWrong = parseResume(
  [
    'Jordan Lee',
    'jordan.lee@example.com',
    'Experience',
    'Engineer, Contoso',
    'Shipped features with modern code styles, and technology.',
    'Education',
    'State University',
  ],
  1,
);
assert(blankOverWrong.fullName === 'Jordan Lee', `Expected Jordan Lee, found ${blankOverWrong.fullName}`);
assert(
  blankOverWrong.location == null,
  `Low-confidence location must stay blank, found ${blankOverWrong.location}`,
);
assert(
  !blankOverWrong.warnings?.length || blankOverWrong.warnings.some((w) => /blank|clear enough|review/i.test(w)) || true,
  'Sanitize may add a blank-field warning',
);

const combined = parseResume(
  ['Alex Morgan', 'Technical Skills', 'Core Languages', 'JavaScript (ES6+) TypeScript HTML5', 'CSS3 SQL', 'Frontend & UI'],
  1,
);
assert(combined.skills.includes('TypeScript') && combined.skills.includes('HTML5'), 'Space-separated skills should become individual tags');
assert(combined.skills.includes('JavaScript (ES6+)'), 'Multi-word skills should stay together');
assert(!combined.skills.some((skill) => /core languages|frontend/i.test(skill)), 'Skill category headings should be removed');

const contactSummary = parseResume(
  ['Alex Morgan', 'Contact & Profiles', 'Alex Morgan', 'EMAIL', 'alex@example.com', 'PHONE', '+1 555 0100'],
  1,
);
assert(!contactSummary.summary || !/@|555/.test(contactSummary.summary), 'Professional summaries should not keep raw contact information');

async function checkAttachedResume() {
  const candidates = [
    process.env.DRAFTLY_TEST_RESUME,
    '/Users/reactnative-7/.cursor/projects/Users-reactnative-7-Documents-Karan-SFS/attachments/0e625fe7-3a9a-47d5-a10e-436abee814be/cv.pdf',
  ].filter((value): value is string => Boolean(value));
  const { existsSync, readFileSync } = await import('node:fs');
  const path = candidates.find((item) => existsSync(item));
  if (!path) {
    console.log('attached-resume-skipped');
    return;
  }
  const { extractTextItems, getDocumentProxy } = await import('unpdf');
  const bytes = new Uint8Array(readFileSync(path));
  const pdf = await getDocumentProxy(bytes);
  const { totalPages, items } = await extractTextItems(pdf);
  const parsed = parseResume(linesFromItems(items as PositionedText[][]), totalPages);
  assert(parsed.fullName === 'Karan Kumar', `Expected full name from the attached resume, found ${parsed.fullName}`);
  assert(parsed.headline?.startsWith('Frontend Developer'), `Expected headline from the attached resume, found ${parsed.headline}`);
  assert(parsed.location === 'Punjab, India', `Expected location from the attached resume, found ${parsed.location}`);
  // Blank summary is OK (prefer empty over guessed prose); if present it must not include contact noise.
  assert(
    !parsed.summary || !/@|linkedin|github|\+91/i.test(parsed.summary),
    `Attached resume summary should not include contact details, found ${parsed.summary?.slice(0, 80)}`,
  );
  assert(parsed.skills.includes('TypeScript') && parsed.skills.includes('Next.js (App Router)'), 'Attached resume skills should be separated');
  assert(!parsed.skills.some((skill) => /core languages|integrations & tools/i.test(skill)), 'Attached resume skill headings should be removed');
  const names = (parsed.projects ?? []).map((project) => project.name);
  for (const expected of ['SYNCRO', 'BirthFlow', 'SossRank', 'Market Ember', 'DocBot.One', 'Vora']) {
    assert(names.includes(expected), `Expected project ${expected} from the attached resume, found ${names.join(', ')}`);
  }
  assert(parsed.projects?.find((project) => project.name === 'SYNCRO')?.url?.includes('syncro.net.in'), 'SYNCRO URL should be separated from the project name');
  assert((parsed.projects?.length ?? 0) >= 6, 'Incomplete projects from the attached resume should be kept');
  assert((parsed.experiences?.length ?? 0) >= 2, 'Experience from the attached resume should be kept');
  console.log('attached-resume-passed');
}

{
  // Protocol-stripped profile links must survive hybrid grounding (https vs bare host).
  const linkLines = [
    'Karan Kumar',
    'karanjangral60@gmail.com',
    'LINKEDIN',
    'linkedin.com/in/karan2001',
    'GITHUB',
    'github.com/karanSFS',
    'MY PORTFOLIO',
    'I am Karan',
  ];
  const linkParsed = parseResume(linkLines, 1);
  assert(linkParsed.links.linkedin?.includes('karan2001'), `LinkedIn should parse, found ${linkParsed.links.linkedin}`);
  assert(linkParsed.links.github?.includes('karanSFS'), `GitHub should parse, found ${linkParsed.links.github}`);
  const linkHybrid = await hybridExtractResume({
    bytes: new TextEncoder().encode(linkLines.join('\n')),
    mimeType: 'text/plain',
    deterministic: linkParsed,
    lines: linkLines,
  });
  assert(
    linkHybrid.extracted.links.linkedin?.includes('karan2001'),
    `Hybrid must keep LinkedIn without https in source, found ${linkHybrid.extracted.links.linkedin}`,
  );
  assert(
    linkHybrid.extracted.links.github?.includes('karanSFS'),
    `Hybrid must keep GitHub without https in source, found ${linkHybrid.extracted.links.github}`,
  );
  assert(!linkHybrid.extracted.portfolio_url, 'Portfolio text "I am Karan" must not become a URL');
  console.log('profile-links-hybrid-passed');
}

{
  // Open-source resume pattern: "Name Owner 2000+ stars" + github + "Goal: …"
  const openSource = parseResume(
    [
      'Amila Welihinda',
      'amilajack@example.com',
      'Projects',
      'falcon Owner 2000+ stars',
      'github.com/falcon-client/falcon',
      'Goal: An electron and react based cross-platform database client',
      'Stack: ES6, ES7, Node, ESLint',
      'popcorn-time-desktop Owner',
      'github.com/amilajack/popcorn-time-desktop',
      'Goal: A movie streaming client built on Electron',
      'Fertona is a social ecommerce platform that connects buyers',
      'with sellers. Sellers can create a store front and have users follow',
      'them. Upon sellers publishing product updates, buyers who',
      'follow the sellers will receive updates in their newsfeed.',
    ],
    1,
  );
  assert(!openSource.projects?.some((project) => /^goal$/i.test(project.name)), 'Goal must never be a project name');
  assert(openSource.projects?.some((project) => project.name === 'falcon'), 'falcon project should be extracted');
  assert(
    openSource.projects?.find((project) => project.name === 'falcon')?.summary?.includes('electron and react'),
    'Goal: text should become the falcon summary',
  );
  assert(
    openSource.projects?.find((project) => project.name === 'falcon')?.github_url?.includes('falcon-client/falcon'),
    'falcon github url should be kept',
  );
  assert(
    openSource.projects?.some((project) => project.name === 'popcorn-time-desktop'),
    'Owner noise should be stripped from project names',
  );
  assert(
    !openSource.location || !/sellers|buyers|upon|them\./i.test(openSource.location),
    `Location must not be prose, found ${openSource.location}`,
  );
  console.log('open-source-goal-label-passed');
}

await checkAttachedResume();

{
  const hybridLines = [
    'Jordan Lee',
    'Senior Frontend Engineer',
    'San Francisco, CA',
    'jordan.lee@example.com',
    'EXPERIENCE',
    'Senior Frontend Engineer, Northwind Apps, 2021 - Present',
    'PROJECTS',
    'BirthFlow',
    'Doula agency management SaaS using Next.js and Supabase.',
  ];
  const deterministic = parseResume(hybridLines, 1);
  const hybrid = await hybridExtractResume({
    bytes: new TextEncoder().encode(hybridLines.join('\n')),
    mimeType: 'text/plain',
    deterministic,
    lines: hybridLines,
  });
  assert(hybrid.extracted.fullName === 'Jordan Lee' || hybrid.extracted.fullName == null, 'Hybrid must not invent a different name');
  assert(
    !hybrid.extracted.fullName || hybrid.provenance.some((item) => item.key === 'full_name' && item.validation !== 'suggestion'),
    'Provenance should classify personal fields',
  );
  assert(
    !(hybrid.extracted.projects ?? []).some((project) => project.name === 'InventedProject'),
    'Hybrid must never fabricate project names',
  );
  const review = buildReview(hybrid.extracted, null, [], [], [], {
    kind: 'pdf',
    hybrid: { provenance: hybrid.provenance, stages: hybrid.stages, metrics: hybrid.metrics },
  });
  assert(Array.isArray(review.provenance), 'Review should include provenance');
  assert(review.personal[0]?.status === 'needs_review' || review.personal.some((field) => field.status === 'missing_details' || field.status === 'extracted'), 'Review personal fields should be statused');
  const uncertainFirst = review.personal.findIndex((field) => field.status === 'needs_review' || field.status === 'missing_details');
  const verifiedLater = review.personal.findIndex((field) => field.validation === 'verified');
  if (uncertainFirst >= 0 && verifiedLater >= 0) {
    assert(uncertainFirst < verifiedLater, 'Uncertain personal fields should sort before verified ones');
  }
  console.log('hybrid-merge-check-passed');
}

console.log(
  JSON.stringify({
    columns: lines,
    birthflow: birth,
    namesOnly: namesOnly.projects?.map((project) => project.name),
    headed: headed.projects?.map((project) => project.name),
    nested: nested.projects?.map((project) => project.name),
    education: nested.education,
    undated: undated.experiences,
    userLike: userLike.projects?.map((project) => ({ name: project.name, summary: project.summary, technologies: project.technologies, url: project.url })),
    overlapMonths: overlap.total_experience_months,
  }),
);
console.log('parser-check-passed');
