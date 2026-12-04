/* MEDPATH GitHub Actions publishing package exporter. No secrets are used in this browser script. */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const select = $('ghaPublishSubject');
  const button = $('ghaDownloadQueue');
  const status = $('ghaPublishStatus');
  if (!select || !button || !status) return;
  const subjects = {
    anatomy:'Anatomy', physiology:'Physiology', biochemistry:'Biochemistry',
    microbiology:'Microbiology', pathology:'Pathology', pharmacology:'Pharmacology',
    'forensic-medicine':'Forensic Medicine', 'community-medicine':'Community Medicine',
    ophthalmology:'Ophthalmology', ent:'ENT', 'general-medicine':'General Medicine',
    'general-surgery':'General Surgery', 'obstetrics-gynaecology':'Obstetrics & Gynaecology',
    paediatrics:'Paediatrics', anaesthesiology:'Anaesthesiology', dermatology:'Dermatology',
    psychiatry:'Psychiatry', orthopaedics:'Orthopaedics', radiology:'Radiology'
  };
  const norm = value => String(value ?? '').normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  button.addEventListener('click', () => {
    try {
      const slug = select.value;
      const subject = subjects[slug];
      const api = window.MEDPATH_ADMIN_API;
      const bank = api && api.getBank && api.getBank();
      if (!subject || !Array.isArray(bank)) throw new Error('The current Admin working question bank is unavailable. Reload Admin and try again.');
      const questions = bank.filter(q => norm(q.subject) === norm(subject));
      if (!questions.length) throw new Error('No questions were found for ' + subject + '.');
      const missing = questions.findIndex(q => !String(q.id || '').trim() || !String(q.text || '').trim());
      if (missing >= 0) throw new Error('Question row ' + (missing + 1) + ' is missing its ID or question text. Correct it before publishing.');
      const payload = {
        schemaVersion: 1,
        subjectSlug: slug,
        subject,
        generatedAt: new Date().toISOString(),
        questions
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], {type:'application/json'});
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = slug + '.json';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      status.textContent = 'Prepared ' + questions.length + ' ' + subject + ' question(s). Add the downloaded file to publish-queue/' + slug + '.json in GitHub, then run the matching workflow.';
    } catch (error) {
      status.textContent = 'Package not created: ' + (error.message || String(error));
    }
  });
})();
