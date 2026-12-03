(()=>{'use strict';
const cfg=window.MEDPATH_LIBRARY_CONFIG||{}, $=id=>document.getElementById(id), MAX=50*1024*1024;
const TOPIC_MAPPING_PENDING='__MEDPATH_TOPIC_PENDING__';
const authPanel=$('authPanel'), app=$('libraryApp'), setup=$('setupNotice');
let client=null,user=null,profile=null,authMode='login',books=[];
const msg=(id,s)=>{const el=$(id);if(el)el.textContent=s||''};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fileSafe=s=>String(s||'file.pdf').normalize('NFKD').replace(/[^a-zA-Z0-9._-]+/g,'-').replace(/^-+|-+$/g,'').slice(-100)||'file.pdf';
const isAdmin=()=>profile&&['admin','super_admin'].includes(profile.role);
const isSuperAdmin=()=>profile&&profile.role==='super_admin';
function showAuth(message=''){authPanel.classList.remove('hidden');app.classList.add('hidden');$('logoutBtn').classList.add('hidden');msg('authMessage',message)}
function showApp(){authPanel.classList.add('hidden');app.classList.remove('hidden');$('logoutBtn').classList.remove('hidden');$('welcomeTitle').textContent=profile?.display_name||user.email.split('@')[0];$('accountMeta').textContent=user.email;$('roleBadge').textContent=(profile?.role||'student').replace('_',' ').toUpperCase();$('adminNav').classList.toggle('hidden',!isAdmin());loadBooks();loadPersonal()}
function section(name){document.querySelectorAll('.lib-navbtn').forEach(b=>b.classList.toggle('active',b.dataset.section===name));['catalogue','personal','admin'].forEach(n=>$(n+'Section').classList.toggle('hidden',n!==name))}
function setAuthMode(mode){authMode=mode;document.querySelectorAll('.lib-tab').forEach(b=>b.classList.toggle('active',b.dataset.authMode===mode));$('nameField').classList.toggle('hidden',mode!=='signup');$('authName').required=mode==='signup';$('authPassword').autocomplete=mode==='signup'?'new-password':'current-password';$('authSubmit').textContent=mode==='signup'?'Create account':'Sign in';msg('authMessage','')}
function requirePdf(file){if(!file)return 'Choose a PDF file.';if(file.type!=='application/pdf'&&!file.name.toLowerCase().endsWith('.pdf'))return 'Only PDF files are accepted.';if(file.size<1||file.size>MAX)return 'The PDF must be smaller than or equal to 50 MB.';return ''}
async function signedOpen(bucket,path,download=false){const {data,error}=await client.storage.from(bucket).createSignedUrl(path,300,download?{download:true}:{});if(error)throw error;window.open(data.signedUrl,'_blank','noopener,noreferrer')}
async function b2Call(body){const {data,error}=await client.functions.invoke('library-storage',{body});if(error)throw new Error(error.message||'Secure storage request failed.');if(data?.error)throw new Error(data.error);return data||{}}
async function b2Upload(file,kind,metadata){if(cfg.enableB2Storage!==true){const bucket=kind==='book'?'medpath-books':'student-private';const path=kind==='book'?'books/'+Date.now()+'-'+fileSafe(file.name):user.id+'/'+Date.now()+'-'+fileSafe(file.name);const up=await client.storage.from(bucket).upload(path,file,{contentType:'application/pdf',upsert:false});if(up.error)throw up.error;const row=kind==='book'?{...metadata,storage_path:path,is_published:false,allow_download:false,uploaded_by:user.id}:{owner_id:user.id,...metadata,storage_path:path,mime_type:'application/pdf',size_bytes:file.size};const table=kind==='book'?'books':'student_uploads';const ins=await client.from(table).insert(row);if(ins.error){await client.storage.from(bucket).remove([path]);throw ins.error}return {ok:true,legacy:true}}const start=await b2Call({action:'upload-start',kind,sizeBytes:file.size,metadata});const put=await fetch(start.uploadUrl,{method:'PUT',headers:{'Content-Type':'application/pdf'},body:file});if(!put.ok)throw new Error('Backblaze upload failed ('+put.status+'). Check bucket CORS and the application key.');return await b2Call({action:'upload-complete',kind,storageKey:start.storageKey,metadata})}
async function loadBooks(){const grid=$('bookGrid');grid.innerHTML='<p class="muted">Loading catalogue…</p>';const {data,error}=await client.from('books').select('id,title,author,description,subject,topic,edition,publisher,language,storage_path,storage_provider,storage_key,is_published,allow_download,created_at').order('title');if(error){grid.innerHTML='<p class="muted">Could not load books: '+esc(error.message)+'</p>';return}books=data||[];renderBooks()}
function renderBooks(){const term=$('bookSearch').value.trim().toLowerCase();const visible=books.filter(b=>[b.title,b.author,b.subject,b.topic,b.publisher].join(' ').toLowerCase().includes(term));const grid=$('bookGrid');grid.innerHTML='';if(!visible.length){grid.innerHTML='<p class="muted">No matching published books yet.</p>';return}visible.forEach(b=>{const card=document.createElement('article');card.className='lib-book';card.innerHTML='<div class="lib-tags">'+(b.subject?'<span class="lib-tag">'+esc(b.subject)+'</span>':'')+(b.topic?'<span class="lib-tag">'+esc(b.topic)+'</span>':'')+'</div><h4>'+esc(b.title)+'</h4><p>'+esc([b.author,b.edition,b.publisher].filter(Boolean).join(' · ')||'MEDPATH Study Library')+'</p><p>'+esc(b.description||'')+'</p><div class="lib-actions"><button class="btn primary" data-open="'+b.id+'">Read PDF</button>'+(b.allow_download?'<button class="btn" data-download="'+b.id+'">Download</button>':'')+'</div>';grid.appendChild(card)});grid.querySelectorAll('[data-open]').forEach(b=>b.onclick=()=>openBook(b.dataset.open,false));grid.querySelectorAll('[data-download]').forEach(b=>b.onclick=()=>openBook(b.dataset.download,true))}
async function openBook(id,download){const b=books.find(x=>x.id===id);if(!b)return;try{if(b.storage_provider==='b2'){const result=await b2Call({action:'resolve',kind:'book',id,download});if(result.legacy)await signedOpen('medpath-books',result.storagePath,download);else window.open(result.url,'_blank','noopener,noreferrer')}else await signedOpen('medpath-books',b.storage_path,download)}catch(e){alert('Unable to open this book: '+e.message)}}
async function loadPersonal(){const list=$('personalList');list.innerHTML='<p class="muted">Loading your PDFs…</p>';const {data,error}=await client.from('student_uploads').select('id,title,subject,notes,storage_path,storage_provider,storage_key,original_filename,size_bytes,created_at').order('created_at',{ascending:false});if(error){list.innerHTML='<p class="muted">Could not load personal PDFs: '+esc(error.message)+'</p>';return}list.innerHTML='';if(!data?.length){list.innerHTML='<p class="muted">No personal PDFs uploaded yet.</p>';return}data.forEach(f=>{const row=document.createElement('article');row.className='lib-row';row.innerHTML='<div><h4>'+esc(f.title)+'</h4><p>'+esc([f.subject,f.original_filename,(f.size_bytes/1048576).toFixed(1)+' MB'].filter(Boolean).join(' · '))+'</p></div><div class="lib-actions"><button class="btn primary" data-personal-open="'+f.id+'">Read</button><button class="btn" data-personal-download="'+f.id+'">Download</button><button class="btn" data-personal-delete="'+f.id+'">Delete</button></div>';list.appendChild(row)});list.querySelectorAll('[data-personal-open]').forEach(b=>b.onclick=()=>personalAction(b.dataset.personalOpen,'open'));list.querySelectorAll('[data-personal-download]').forEach(b=>b.onclick=()=>personalAction(b.dataset.personalDownload,'download'));list.querySelectorAll('[data-personal-delete]').forEach(b=>b.onclick=()=>personalAction(b.dataset.personalDelete,'delete'))}
async function personalAction(id,action){const {data,error}=await client.from('student_uploads').select('storage_path,storage_provider,storage_key').eq('id',id).single();if(error){alert(error.message);return}if(action==='delete'){if(!confirm('Delete this personal PDF permanently?'))return;try{if(data.storage_provider==='b2'){const result=await b2Call({action:'delete',kind:'personal',id});if(result.legacy){const rm=await client.storage.from('student-private').remove([result.storagePath]);if(rm.error)throw rm.error;const db=await client.from('student_uploads').delete().eq('id',id);if(db.error)throw db.error}}else{const rm=await client.storage.from('student-private').remove([data.storage_path]);if(rm.error)throw rm.error;const db=await client.from('student_uploads').delete().eq('id',id);if(db.error)throw db.error}loadPersonal()}catch(e){alert('File delete failed: '+e.message)}return}try{if(data.storage_provider==='b2'){const result=await b2Call({action:'resolve',kind:'personal',id,download:action==='download'});if(result.legacy)await signedOpen('student-private',result.storagePath,action==='download');else window.open(result.url,'_blank','noopener,noreferrer')}else await signedOpen('student-private',data.storage_path,action==='download')}catch(e){alert(e.message)}}
$('authForm').addEventListener('submit',async e=>{e.preventDefault();if(!client)return;msg('authMessage',authMode==='signup'?'Creating account…':'Signing in…');const email=$('authEmail').value.trim(),password=$('authPassword').value;let result;if(authMode==='signup'){result=await client.auth.signUp({email,password,options:{data:{display_name:$('authName').value.trim()},emailRedirectTo:location.href}});if(!result.error)msg('authMessage','Account created. Check your email to confirm your address, then sign in.')}else{result=await client.auth.signInWithPassword({email,password});if(!result.error)msg('authMessage','Signed in. Loading your library…')}if(result.error)msg('authMessage',result.error.message)});
async function onSession(session){user=session?.user||null;if(!user){profile=null;showAuth();return}const {data,error}=await client.from('profiles').select('display_name,role,account_status').eq('id',user.id).single();if(error){await client.auth.signOut();showAuth('Your profile could not be verified. Please contact MEDPATH support.');return}profile=data;if(profile.account_status!=='active'){await client.auth.signOut();showAuth('Your account is not active. Please contact MEDPATH support.');return}showApp()}
document.querySelectorAll('.lib-tab').forEach(b=>b.addEventListener('click',()=>setAuthMode(b.dataset.authMode)));
document.querySelectorAll('.lib-navbtn').forEach(b=>b.addEventListener('click',()=>section(b.dataset.section)));
$('logoutBtn').addEventListener('click',async()=>{await client.auth.signOut();showAuth('You have signed out.')});
$('bookSearch').addEventListener('input',renderBooks);
$('personalUpload').addEventListener('submit',async e=>{e.preventDefault();const file=$('personalFile').files[0],problem=requirePdf(file);if(problem){msg('personalMessage',problem);return}msg('personalMessage',cfg.enableB2Storage===true?'Uploading securely to private Backblaze storage…':'Uploading securely to your private library…');try{await b2Upload(file,'personal',{title:$('personalTitle').value.trim(),subject:$('personalSubject').value.trim(),notes:$('personalNotes').value.trim(),original_filename:file.name});$('personalUpload').reset();msg('personalMessage','PDF uploaded to your private library.');loadPersonal()}catch(err){msg('personalMessage','Upload failed: '+err.message)}});
$('centralUpload').addEventListener('submit',async e=>{e.preventDefault();if(!isAdmin())return;const file=$('centralFile').files[0],problem=requirePdf(file);if(problem){msg('adminMessage',problem);return}msg('adminMessage',cfg.enableB2Storage===true?'Uploading shared book as an unpublished draft to Backblaze…':'Uploading shared book as an unpublished draft…');try{await b2Upload(file,'book',{title:$('centralTitle').value.trim(),author:$('centralAuthor').value.trim(),subject:$('centralSubject').value.trim(),topic:$('centralTopic').value.trim(),edition:$('centralEdition').value.trim(),publisher:$('centralPublisher').value.trim(),language:$('centralLanguage').value.trim(),description:$('centralDescription').value.trim()});$('centralUpload').reset();msg('adminMessage','Book uploaded as a draft. Publish it below after review.');loadBooks();renderAdminBooks()}catch(err){msg('adminMessage','Upload failed: '+err.message)}});
async function renderAdminBooks(){if(!isAdmin())return;const {data,error}=await client.from('books').select('id,title,subject,storage_path,storage_provider,is_published,allow_download').order('created_at',{ascending:false});const list=$('adminBookList');list.innerHTML='';if(error){list.textContent='Could not load admin books: '+error.message;return}if(!data?.length){list.innerHTML='<p class="muted">No books uploaded yet.</p>';return}data.forEach(b=>{const row=document.createElement('div');row.className='lib-row';row.innerHTML='<div><h4>'+esc(b.title)+'</h4><p>'+esc(b.subject||'Uncategorised')+'</p><span class="lib-status">'+(b.is_published?'PUBLISHED':'DRAFT')+'</span></div><div class="lib-actions"><button class="btn" data-manage-chapters="'+b.id+'">Chapters / topics</button>'+(isSuperAdmin()?'<button class="btn" data-scan-outline="'+b.id+'">Scan PDF outline</button>':'')+'<button class="btn" data-publish="'+b.id+'">'+(b.is_published?'Unpublish':'Publish')+'</button><button class="btn" data-allow="'+b.id+'">'+(b.allow_download?'Disable download':'Allow download')+'</button><button class="btn" data-delete-book="'+b.id+'">Delete</button></div>';list.appendChild(row)});list.querySelectorAll('[data-manage-chapters]').forEach(b=>b.onclick=()=>manageChapters(b.dataset.manageChapters,data.find(x=>x.id===b.dataset.manageChapters).title));list.querySelectorAll('[data-scan-outline]').forEach(b=>b.onclick=()=>scanBookOutline(b.dataset.scanOutline,data.find(x=>x.id===b.dataset.scanOutline)));list.querySelectorAll('[data-publish]').forEach(b=>b.onclick=()=>updateBook(b.dataset.publish,{is_published:!data.find(x=>x.id===b.dataset.publish).is_published}));list.querySelectorAll('[data-allow]').forEach(b=>b.onclick=()=>updateBook(b.dataset.allow,{allow_download:!data.find(x=>x.id===b.dataset.allow).allow_download}));list.querySelectorAll('[data-delete-book]').forEach(b=>b.onclick=()=>deleteBook(b.dataset.deleteBook))}

let outlineDraft=[];
async function scanBookOutline(bookId,book){
 if(!isSuperAdmin()||!book)return;
 activeChapterBookId=bookId;
 const status=$('outlineScanStatus'),panel=$('outlineScanResults');
 if(!status||!panel)return;
 panel.innerHTML='';outlineDraft=[];
 $('chapterAdmin').classList.remove('hidden');
 $('chapterAdmin').querySelector('h3').textContent='Chapter detection: '+book.title;
 $('chapterAdmin').scrollIntoView({behavior:'smooth',block:'start'});
 status.textContent='Preparing a secure, read-only PDF scan…';
 try{
  if(book.storage_provider==='b2')throw new Error('Automatic scanning currently supports PDFs in MEDPATH Supabase Storage only.');
  if(!book.storage_path)throw new Error('PDF storage path is missing.');
  const signed=await client.storage.from('medpath-books').createSignedUrl(book.storage_path,300);
  if(signed.error)throw signed.error;
  if(!window.pdfjsLib)throw new Error('PDF reader library is unavailable. Refresh and try again.');
  const pdf=await window.pdfjsLib.getDocument({url:signed.data.signedUrl}).promise;
  const outline=await pdf.getOutline();
  const candidates=[];
  async function visit(items,depth){
   for(const item of items||[]){
    let pageNo=1;
    try{let dest=item.dest;if(typeof dest==='string')dest=await pdf.getDestination(dest);if(dest&&dest[0])pageNo=(await pdf.getPageIndex(dest[0]))+1}catch(e){}
    const title=String(item.title||'').replace(/\s+/g,' ').trim();
    if(title&&depth===0&&pageNo>=1&&pageNo<=pdf.numPages)candidates.push({title,start_page:pageNo,source:'PDF contents/bookmark'});
    if(item.items&&item.items.length)await visit(item.items,depth+1);
   }
  }
  await visit(outline||[],0);
  if(!candidates.length){
   status.textContent='No embedded contents found. Checking for large text headings…';
   const map=new Map();
   for(let p=1;p<=pdf.numPages;p++){
    const page=await pdf.getPage(p),tc=await page.getTextContent();
    const items=(tc.items||[]).filter(x=>x.str&&x.str.trim());
    const sizes=items.map(x=>Math.abs(Number(x.transform&&x.transform[3])||0)).filter(x=>x>0).sort((x,y)=>x-y);
    const median=sizes.length?sizes[Math.floor(sizes.length/2)]:0;
    const threshold=Math.max(15,median*1.4);
    for(const x of items){
     const title=String(x.str).replace(/\s+/g,' ').trim(),size=Math.abs(Number(x.transform&&x.transform[3])||0);
     if(size>=threshold&&title.length>=5&&title.length<=100&&!/^\d{1,4}$/.test(title)){
      const key=p+'|'+title.toLowerCase();
      if(!map.has(key))map.set(key,{title,start_page:p,source:'Detected large heading — verify'});
     }
    }
   }
   candidates.push(...map.values());
  }
  candidates.sort((x,y)=>x.start_page-y.start_page);
  const unique=candidates.filter((x,i,arr)=>i===0||x.start_page!==arr[i-1].start_page||x.title.toLowerCase()!==arr[i-1].title.toLowerCase());
  if(!unique.length){status.textContent='No reliable headings found. The PDF may be scanned or use an unusual layout; use manual chapter entry.';return}
  outlineDraft=unique.map((x,i)=>({...x,end_page:unique[i+1]?unique[i+1].start_page-1:pdf.numPages,total_pages:pdf.numPages,subject:book.subject||'',topic:''}));
  renderOutlineDraft(pdf.numPages);
  status.textContent=outlineDraft.length+' chapter suggestions found. Review and correct every selected row before saving.';
 }catch(e){status.textContent='PDF scan failed: '+(e.message||String(e))}
}
function renderOutlineDraft(totalPages){
 const panel=$('outlineScanResults');panel.innerHTML='';
 const note=document.createElement('p');note.className='muted';note.textContent='Suggestions only — check titles and page ranges. MEDPATH subject is required. Exact MEDPATH topic is optional — leave it blank if no matching topic exists yet. Nothing is saved until you choose Save selected chapters.';panel.appendChild(note);
 outlineDraft.forEach((item,i)=>{
  const row=document.createElement('div');row.className='lib-outline-draft-row';
  row.innerHTML='<label class="lib-outline-check"><input type="checkbox" data-outline-include="'+i+'" checked> Include</label><label>Chapter title<input data-outline-field="title" data-outline-index="'+i+'" maxlength="180"></label><label>Start page<input type="number" min="1" max="'+totalPages+'" data-outline-field="start_page" data-outline-index="'+i+'"></label><label>End page<input type="number" min="1" max="'+totalPages+'" data-outline-field="end_page" data-outline-index="'+i+'"></label><label>MEDPATH subject<input data-outline-field="subject" data-outline-index="'+i+'" maxlength="100"></label><label>Exact MEDPATH topic (optional)<input data-outline-field="topic" data-outline-index="'+i+'" maxlength="180" placeholder="Leave blank — map later"></label><small>'+esc(item.source)+'</small>';
  panel.appendChild(row);
  row.querySelectorAll('[data-outline-field]').forEach(input=>{const key=input.dataset.outlineField;input.value=item[key]??'';input.addEventListener('input',()=>{outlineDraft[i][key]=input.type==='number'?Number(input.value):input.value})});
 });
 const save=document.createElement('button');save.type='button';save.className='btn primary';save.textContent='Save selected chapters';save.addEventListener('click',saveOutlineDraft);panel.appendChild(save);
}
async function saveOutlineDraft(){
 if(!isSuperAdmin()||!activeChapterBookId)return;
 const selected=[...document.querySelectorAll('[data-outline-include]:checked')].map(el=>outlineDraft[Number(el.dataset.outlineInclude)]).filter(Boolean);
 if(!selected.length){msg('chapterAdminMessage','Select at least one chapter.');return}
 for(const x of selected){
  if(!x.title.trim()||!x.subject.trim()||!Number.isInteger(Number(x.start_page))||!Number.isInteger(Number(x.end_page))||x.start_page<1||x.end_page<x.start_page||x.end_page>Number(x.total_pages)){msg('chapterAdminMessage','Complete every selected title, page range, subject and exact topic before saving.');return}
 }
 const {data:existing,error:readError}=await client.from('book_chapters').select('title,start_page').eq('book_id',activeChapterBookId);
 if(readError){msg('chapterAdminMessage','Could not check existing chapters: '+readError.message);return}
 const fresh=selected.filter(x=>!(existing||[]).some(y=>String(y.title).trim().toLowerCase()===x.title.trim().toLowerCase()&&Number(y.start_page)===Number(x.start_page)));
 if(!fresh.length){msg('chapterAdminMessage','All selected suggestions already exist. No duplicate entries added.');return}
 const {data:last}=await client.from('book_chapters').select('sort_order').eq('book_id',activeChapterBookId).order('sort_order',{ascending:false}).limit(1);
 let order=Number(last&&last[0]&&last[0].sort_order||0);
 const rows=fresh.map(x=>({book_id:activeChapterBookId,title:x.title.trim(),start_page:Number(x.start_page),end_page:Number(x.end_page),subject:x.subject.trim(),topic:x.topic.trim()||TOPIC_MAPPING_PENDING,sort_order:++order}));
 const {error}=await client.from('book_chapters').insert(rows);
 if(error){msg('chapterAdminMessage','Save failed: '+error.message);return}
 msg('chapterAdminMessage',fresh.length+' reviewed chapter(s) saved. Existing chapter rows and progress were not changed.');
 outlineDraft=[];$('outlineScanResults').innerHTML='';msg('outlineScanStatus','Review complete.');await renderChapterAdmin();
}

async function updateBook(id,patch){const {error}=await client.from('books').update(patch).eq('id',id);if(error){msg('adminMessage',error.message);return}loadBooks();renderAdminBooks()}
async function deleteBook(id){if(!confirm('Delete this central book and its PDF permanently?'))return;const {data,error}=await client.from('books').select('storage_path,storage_provider').eq('id',id).single();if(error){msg('adminMessage',error.message);return}if(data.storage_provider==='b2'){try{const result=await b2Call({action:'delete',kind:'book',id});if(result.legacy){const rm=await client.storage.from('medpath-books').remove([result.storagePath]);if(rm.error)throw rm.error;const db=await client.from('books').delete().eq('id',id);if(db.error)throw db.error}}catch(err){msg('adminMessage','Delete failed: '+err.message);return}}else{const rm=await client.storage.from('medpath-books').remove([data.storage_path]);if(rm.error){msg('adminMessage','Storage delete failed: '+rm.error.message);return}const db=await client.from('books').delete().eq('id',id);if(db.error){msg('adminMessage',db.error.message);return}}loadBooks();renderAdminBooks()}

let editingChapterId=null,activeChapterBookId=null;
async function manageChapters(bookId,title){activeChapterBookId=bookId;$('chapterAdmin').classList.remove('hidden');$('chapterBookId').value=bookId;$('chapterAdmin').scrollIntoView({behavior:'smooth',block:'start'});$('chapterAdmin').querySelector('h3').textContent='Chapter index: '+title;await renderChapterAdmin()}
async function renderChapterAdmin(){const list=$('chapterAdminList');list.textContent='Loading chapters…';const {data,error}=await client.from('book_chapters').select('*').eq('book_id',activeChapterBookId).order('sort_order').order('start_page');if(error){list.textContent='Chapter table is not ready. Apply migration 202611250003_library_chapters_progress_tests.sql in Supabase. Details: '+error.message;return}list.innerHTML='';if(!data?.length){list.textContent='No chapters added yet.';return}data.forEach(c=>{const row=document.createElement('div');row.className='lib-row';row.innerHTML='<div><strong>'+esc(c.title)+'</strong><p>Pages '+c.start_page+'–'+c.end_page+' · '+esc(c.subject)+' / '+(c.topic===TOPIC_MAPPING_PENDING?'<strong>Topic mapping pending</strong>':esc(c.topic))+'</p></div><div class="lib-actions"><button class="btn" data-edit-chapter="'+c.id+'">Edit</button><button class="btn" data-delete-chapter="'+c.id+'">Delete</button></div>';list.appendChild(row)});list.querySelectorAll('[data-edit-chapter]').forEach(b=>b.onclick=()=>{const c=data.find(x=>x.id===b.dataset.editChapter);editingChapterId=c.id;$('chapterTitle').value=c.title;$('chapterStart').value=c.start_page;$('chapterEnd').value=c.end_page;$('chapterSubject').value=c.subject;$('chapterTopic').value=c.topic===TOPIC_MAPPING_PENDING?'':c.topic;$('chapterAdminMessage').textContent='Editing '+c.title});list.querySelectorAll('[data-delete-chapter]').forEach(b=>b.onclick=async()=>{if(!confirm('Delete this chapter index entry and its associated progress/test history?'))return;const {error}=await client.from('book_chapters').delete().eq('id',b.dataset.deleteChapter);if(error){$('chapterAdminMessage').textContent=error.message;return}renderChapterAdmin()})}
$('chapterForm').addEventListener('submit',async e=>{e.preventDefault();if(!isAdmin()||!activeChapterBookId)return;const start=Number($('chapterStart').value),end=Number($('chapterEnd').value);if(start<1||end<start){$('chapterAdminMessage').textContent='Please enter a valid page range.';return}const payload={book_id:activeChapterBookId,title:$('chapterTitle').value.trim(),start_page:start,end_page:end,subject:$('chapterSubject').value.trim(),topic:$('chapterTopic').value.trim()||TOPIC_MAPPING_PENDING};let result;if(editingChapterId)result=await client.from('book_chapters').update(payload).eq('id',editingChapterId);else{const {data:last}=await client.from('book_chapters').select('sort_order').eq('book_id',activeChapterBookId).order('sort_order',{ascending:false}).limit(1);payload.sort_order=(last?.[0]?.sort_order||0)+1;result=await client.from('book_chapters').insert(payload)}if(result.error){$('chapterAdminMessage').textContent=result.error.message;return}$('chapterForm').reset();$('chapterBookId').value=activeChapterBookId;editingChapterId=null;$('chapterAdminMessage').textContent='Chapter saved.';await renderChapterAdmin()});
$('cancelChapterEdit').addEventListener('click',()=>{editingChapterId=null;$('chapterForm').reset();$('chapterBookId').value=activeChapterBookId;$('chapterAdminMessage').textContent=''});
$('adminNav').addEventListener('click',renderAdminBooks);
if(!cfg.supabaseUrl||!cfg.supabasePublishableKey||cfg.supabasePublishableKey.includes('PASTE_')){setup.classList.remove('hidden');showAuth('The library connection key has not been configured yet.');}
else if(!window.supabase?.createClient){showAuth('Supabase library could not load. Check your internet connection.')}
else{client=window.supabase.createClient(cfg.supabaseUrl,cfg.supabasePublishableKey);client.auth.onAuthStateChange((_event,session)=>{setTimeout(()=>onSession(session),0)});client.auth.getSession().then(({data})=>onSession(data.session))}
})();