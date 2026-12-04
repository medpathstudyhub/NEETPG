import fs from 'node:fs';

const subjects = {
  anatomy: ['Anatomy', 'questions/anatomy.js'],
  physiology: ['Physiology', 'questions/physiology.js'],
  biochemistry: ['Biochemistry', 'questions/biochemistry.js'],
  microbiology: ['Microbiology', 'questions/microbiology.js'],
  pathology: ['Pathology', 'questions/pathology.js'],
  pharmacology: ['Pharmacology', 'questions/pharmacology.js'],
  'forensic-medicine': ['Forensic Medicine', 'questions/forensic-medicine.js'],
  'community-medicine': ['Community Medicine', 'questions/community-medicine.js'],
  ophthalmology: ['Ophthalmology', 'questions/ophthalmology.js'],
  ent: ['ENT', 'questions/ent.js'],
  'general-medicine': ['General Medicine', 'questions/general-medicine.js'],
  'general-surgery': ['General Surgery', 'questions/general-surgery.js'],
  'obstetrics-gynaecology': ['Obstetrics & Gynaecology', 'questions/obstetrics-gynaecology.js'],
  paediatrics: ['Paediatrics', 'questions/paediatrics.js'],
  anaesthesiology: ['Anaesthesiology', 'questions/anaesthesiology.js'],
  dermatology: ['Dermatology', 'questions/dermatology.js'],
  psychiatry: ['Psychiatry', 'questions/psychiatry.js'],
  orthopaedics: ['Orthopaedics', 'questions/orthopaedics.js'],
  radiology: ['Radiology', 'questions/radiology.js']
};

const slug = process.env.SUBJECT_SLUG;
if (!Object.hasOwn(subjects, slug)) throw new Error('Unsupported subject slug.');
const [subject, subjectFile] = subjects[slug];
const queueFile = `publish-queue/${slug}.json`;
if (!fs.existsSync(queueFile)) throw new Error(`Missing ${queueFile}. Export the subject publish package from Admin and add it to the repository first.`);

const payload = JSON.parse(fs.readFileSync(queueFile, 'utf8'));
if (payload.subjectSlug !== slug || payload.subject !== subject || !Array.isArray(payload.questions) || !payload.questions.length) {
  throw new Error('Publish queue subject or question list is invalid.');
}

const source = fs.readFileSync(subjectFile, 'utf8');
const match = source.match(/window\.MEDPATH_QUESTION_PARTS\s*=\s*window\.MEDPATH_QUESTION_PARTS\s*\|\|\s*\{\s*\};\s*window\.MEDPATH_QUESTION_PARTS\[(["'])[^"']+\1\]\s*=\s*(\[[\s\S]*\])\s*;?\s*$/);
if (!match) throw new Error(`Could not safely parse existing subject file: ${subjectFile}`);
const existing = JSON.parse(match[2]);
if (!Array.isArray(existing)) throw new Error('Existing subject data is not an array.');

const norm = value => String(value ?? '').normalize('NFKD').replace(/[\\u0300-\\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const ids = new Set(existing.map(q => String(q?.id ?? '').trim()).filter(Boolean));
const texts = new Set(existing.map(q => norm(q?.text)).filter(Boolean));
const batchIds = new Set();
const batchTexts = new Set();
const added = [];

for (const [index, q] of payload.questions.entries()) {
  if (!q || typeof q !== 'object' || Array.isArray(q)) throw new Error(`Question ${index + 1} is not an object.`);
  if (!String(q.id ?? '').trim() || !String(q.text ?? '').trim()) throw new Error(`Question ${index + 1} needs both an ID and question text.`);
  if (norm(q.subject) !== norm(subject)) throw new Error(`Question ${index + 1} has a different subject.`);
  const id = String(q.id).trim(), text = norm(q.text);
  if (ids.has(id) || batchIds.has(id) || texts.has(text) || batchTexts.has(text)) continue;
  if (!Array.isArray(q.options) && ['mcq','multiple-response','multiple_response'].includes(String(q.type || '').toLowerCase())) {
    throw new Error(`Question ${index + 1} is an MCQ but has no options array.`);
  }
  batchIds.add(id); batchTexts.add(text);
  added.push(q);
}
if (!added.length) throw new Error('No new questions to add: all queue entries already exist by ID or normalized question text.');

const updated = [...existing, ...added];
const output = '/* MEDPATH STUDY HUB subject question file. Keep question IDs unchanged. */\n' +
  'window.MEDPATH_QUESTION_PARTS = window.MEDPATH_QUESTION_PARTS || {};\n' +
  `window.MEDPATH_QUESTION_PARTS[${JSON.stringify(slug)}] = ${JSON.stringify(updated, null, 2)};\n`;
fs.writeFileSync(subjectFile, output, 'utf8');
fs.unlinkSync(queueFile);
console.log(`Validated ${payload.questions.length} queue entries; appended ${added.length}; preserved ${existing.length} existing questions.`);
