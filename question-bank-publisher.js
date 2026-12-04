/* MEDPATH secure question-bank publisher. The Edge Function rechecks all permissions. */
(function(){
'use strict';
const $=id=>document.getElementById(id),cfg=window.MEDPATH_LIBRARY_CONFIG||{};
const subjects={anatomy:'Anatomy',physiology:'Physiology',biochemistry:'Biochemistry',microbiology:'Microbiology',pathology:'Pathology',pharmacology:'Pharmacology','forensic-medicine':'Forensic Medicine','community-medicine':'Community Medicine',ophthalmology:'Ophthalmology',ent:'ENT','general-medicine':'General Medicine','general-surgery':'General Surgery','obstetrics-gynaecology':'Obstetrics & Gynaecology',paediatrics:'Paediatrics',anaesthesiology:'Anaesthesiology',dermatology:'Dermatology',psychiatry:'Psychiatry',orthopaedics:'Orthopaedics',radiology:'Radiology'};
const norm=s=>String(s||'').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'');
const status=(id,msg)=>{const e=$(id);if(e)e.textContent=msg||''};
let client=null,verified=false;
const controls=$('questionPublishControls'),signIn=$('questionPublishSignIn'),signOut=$('questionPublishSignOut');
if(!controls||!signIn||!signOut)return;
function lock(msg){verified=false;controls.hidden=true;signOut.hidden=true;signIn.hidden=false;status('questionPublishAuthStatus',msg||'Sign in with the MEDPATH Supabase Super Admin account to enable publishing.')}
async function verify(session){
 if(!session?.user){lock();return false}
 const {data:p,error}=await client.from('profiles').select('role,account_status').eq('id',session.user.id).single();
 if(error||p?.role!=='super_admin'||p?.account_status!=='active'){await client.auth.signOut();lock('Access denied. An active MEDPATH Super Admin account is required.');return false}
 verified=true;controls.hidden=false;signOut.hidden=false;signIn.hidden=true;
 $('questionPublishEmail').value=session.user.email||'';$('questionPublishPassword').value='';
 status('questionPublishAuthStatus','Verified: active MEDPATH Super Admin. Publishing creates a review-only Pull Request.');return true;
}
if(!config.supabaseUrl||!config.supabasePublishableKey||!window.supabase?.createClient){lock('Secure publishing is not configured: Supabase client settings are unavailable.');signIn.disabled=true;return}
client=window.supabase.createClient(config.supabaseUrl,config.supabasePublishableKey);
client.auth.getSession().then(({data})=>verify(data.session)).catch(()=>lock('Could not verify the current Supabase session.'));
client.auth.onAuthStateChange((_event,session)=>{if(!session)lock()});
signIn.addEventListener('click',async()=>{
 const email=$('questionPublishEmail').value.trim(),password=$('questionPublishPassword').value;
 if(!email||!password){status('questionPublishAuthStatus','Enter your MEDPATH Super Admin email and password.');return}
 signIn.disabled=true;status('questionPublishAuthStatus','Verifying Super Admin account…');
 try{const {data,error}=await client.auth.signInWithPassword({email,password});if(error)throw error;await verify(data.session)}
 catch(e){lock('Sign-in failed: '+(e.message||'Please check your account details.'))}
 finally{signIn.disabled=false}
});
signOut.addEventListener('click',async()=>{await client.auth.signOut();lock('Signed out from secure publishing.')});
$('questionPublishCreatePR').addEventListener('click',async()=>{
 if(!verified){status('questionPublishStatus','Please verify your Super Admin account first.');return}
 const slug=$('questionPublishSubject').value,subject=subjects[slug],bank=window.MEDPATH_ADMIN_API?.getBank?.();
 if(!subject||!Array.isArray(bank)){status('questionPublishStatus','The current Admin working bank is unavailable. Refresh the Admin page and try again.');return}
 const questions=bank.filter(q=>norm(q.subject)===norm(subject));
 if(!questions.length){status('questionPublishStatus','There are no questions for '+subject+' in the current working bank.');return}
 if(!confirm('Create a GitHub review Pull Request for '+subject+' using '+questions.length+' question(s)? Existing questions will be preserved; only new records will be added.'))return;
 const button=$('questionPublishCreatePR');button.disabled=true;status('questionPublishStatus','Checking existing GitHub questions and preparing a protected review branch…');
 try{
  const {data,error}=await client.functions.invoke('question-bank-publish',{body:{subjectSlug:slug,questions}});
  if(error)throw new Error(error.message||'The secure publishing service could not be reached.');
  if(data?.error)throw new Error(data.error);
  status('questionPublishStatus','Pull Request created. Added '+data.addedCount+' new question(s); '+data.unchangedCount+' existing question(s) were preserved.');
  const link=document.createElement('a');link.href=data.pullRequestUrl;link.target='_blank';link.rel='noopener noreferrer';link.textContent='Open GitHub Pull Request';link.style.display='inline-block';link.style.marginTop='8px';
  $('questionPublishStatus').appendChild(document.createElement('br'));$('questionPublishStatus').appendChild(link);
 }catch(e){status('questionPublishStatus','Publishing was not completed: '+(e.message||String(e))+' Your Admin working bank has not been cleared.')}
 finally{button.disabled=false}
});
})();