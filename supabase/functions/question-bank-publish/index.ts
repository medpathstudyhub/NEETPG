import { createClient } from "npm:@supabase/supabase-js@2";
const OWNER=Deno.env.get("GITHUB_OWNER")??"medpathstudyhub";
const REPO=Deno.env.get("GITHUB_REPO")??"NEETPG";
const BASE=Deno.env.get("GITHUB_BASE_BRANCH")??"main";
const MAX_BODY_BYTES=7*1024*1024;
const SUBJECTS:Record<string,string>={anatomy:"Anatomy",physiology:"Physiology",biochemistry:"Biochemistry",microbiology:"Microbiology",pathology:"Pathology",pharmacology:"Pharmacology","forensic-medicine":"Forensic Medicine","community-medicine":"Community Medicine",ophthalmology:"Ophthalmology",ent:"ENT","general-medicine":"General Medicine","general-surgery":"General Surgery","obstetrics-gynaecology":"Obstetrics & Gynaecology",paediatrics:"Paediatrics",anaesthesiology:"Anaesthesiology",dermatology:"Dermatology",psychiatry:"Psychiatry",orthopaedics:"Orthopaedics",radiology:"Radiology"};
const ORIGINS=new Set(["https://medpathstudyhub.github.io","http://localhost:5500","http://127.0.0.1:5500"]);
function cors(o:string|null){return {"Access-Control-Allow-Origin":o&&ORIGINS.has(o)?o:"https://medpathstudyhub.github.io","Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info","Access-Control-Allow-Methods":"POST, OPTIONS","Vary":"Origin"}}
function json(b:unknown,s:number,o:string|null){return new Response(JSON.stringify(b),{status:s,headers:{...cors(o),"Content-Type":"application/json"}})}
function norm(v:unknown){return String(v??"").normalize("NFKD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim()}
function stable(v:any):string{if(Array.isArray(v))return "["+v.map(stable).join(",")+"]";if(v&&typeof v==="object")return "{"+Object.keys(v).sort().map(k=>JSON.stringify(k)+":"+stable(v[k])).join(",")+"}";return JSON.stringify(v)}
function tags(q:any){const raw=q.examTags??q.examApplicability??q.examTag,values=Array.isArray(raw)?raw:String(raw??"").split(/[|,; ]+/).filter(Boolean),clean=values.map((x:string)=>String(x).trim().toUpperCase().replace(/[ -]+/g,"_")).filter((x:string)=>["NEET_PG","INI_CET_PG","BOTH"].includes(x));return clean.includes("BOTH")||!clean.length?["BOTH"]:clean}
function normaliseQuestion(q:any){return {...q,examTags:tags(q)}}
function encode64(s:string){const b=new TextEncoder().encode(s);let x="";for(let i=0;i<b.length;i++)x+=String.fromCharCode(b[i]);return btoa(x)}
function decode64(s:string){const b=atob(s.replace(/\s/g,""));return new TextDecoder().decode(Uint8Array.from(b,c=>c.charCodeAt(0)))}
async function gh(path:string,token:string,init:RequestInit={}){const r=await fetch("https://api.github.com"+path,{...init,headers:{"Accept":"application/vnd.github+json","Authorization":"Bearer "+token,"X-GitHub-Api-Version":"2022-11-28","Content-Type":"application/json",...(init.headers??{})}});const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error("GitHub API "+r.status+": "+(d.message??"Request failed."));return d}
Deno.serve(async(req)=>{
 const origin=req.headers.get("origin");
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors(origin)});
 if(req.method!=="POST")return json({error:"Method not allowed."},405,origin);
 try{
  const authorization=req.headers.get("Authorization");
  if(!authorization?.startsWith("Bearer "))return json({error:"Please sign in with your MEDPATH Super Admin account."},401,origin);
  const url=Deno.env.get("SUPABASE_URL")??"",key=Deno.env.get("SUPABASE_ANON_KEY")??Deno.env.get("SUPABASE_PUBLISHABLE_KEY")??"";
  if(!url||!key)throw new Error("Supabase function environment is incomplete.");
  const db=createClient(url,key,{global:{headers:{Authorization:authorization}},auth:{persistSession:false,autoRefreshToken:false}});
  const {data:auth,error:authError}=await db.auth.getUser(authorization.slice(7));
  if(authError||!auth.user)return json({error:"Your Supabase session is invalid. Please sign in again."},401,origin);
  const {data:p,error:pe}=await db.from("profiles").select("role,account_status").eq("id",auth.user.id).single();
  if(pe||p?.role!=="super_admin"||p?.account_status!=="active")return json({error:"Publishing is restricted to active MEDPATH Super Admin accounts."},403,origin);
  const token=Deno.env.get("GITHUB_TOKEN")??"";
  if(!token)throw new Error("Secure GitHub publishing is not configured. Add GITHUB_TOKEN as a Supabase Edge Function secret.");
  const raw=await req.text();if(new TextEncoder().encode(raw).length>MAX_BODY_BYTES)return json({error:"Selected subject bank is too large. Use the ZIP backup workflow."},413,origin);
  const body=JSON.parse(raw),slug=String(body.subjectSlug??""),subject=SUBJECTS[slug],questions=body.questions;
  if(!subject||!Array.isArray(questions)||!questions.length||questions.length>10000)return json({error:"Invalid subject or question list."},400,origin);
  const ids=new Set<string>(),texts=new Set<string>();
  for(const q of questions){if(!q||typeof q!=="object"||typeof q.id!=="string"||!q.id.trim()||typeof q.text!=="string"||!q.text.trim()||norm(q.subject)!==norm(subject))return json({error:"Every question must have an ID, question text, and the selected subject."},400,origin);if(ids.has(q.id))return json({error:"Duplicate question ID in submitted bank: "+q.id},409,origin);ids.add(q.id);const t=norm(q.text);if(texts.has(t))return json({error:"Duplicate question text in submitted bank: "+q.id},409,origin);texts.add(t)}
  const open=await gh("/repos/"+OWNER+"/"+REPO+"/pulls?state=open&per_page=100",token);
  if(open.some((p:any)=>String(p.title??"").startsWith("MEDPATH Question Bank Publish:")))return json({error:"A MEDPATH question-bank publishing Pull Request is already open. Review and merge or close it before publishing again."},409,origin);
  const path="questions/"+slug+".js",file=await gh("/repos/"+OWNER+"/"+REPO+"/contents/"+path+"?ref="+encodeURIComponent(BASE),token);
  if(file.type!=="file"||!file.content)throw new Error("Could not read the existing subject file from GitHub.");
  const source=decode64(file.content),m=source.match(/=\s*(\[[\s\S]*\])\s*;\s*$/);
  if(!m)throw new Error("The existing subject file format is not recognised. No changes were made.");
  const existing=JSON.parse(m[1]);if(!Array.isArray(existing))throw new Error("Existing subject question data is invalid.");
  const byId=new Map<string,any>(),byText=new Map<string,string>();
  for(const q of existing){if(!q||typeof q.id!=="string"||!q.id)throw new Error("Existing subject file contains a question without a valid ID.");byId.set(q.id,q);byText.set(norm(q.text),q.id)}
  const merged=existing.slice();let added=0,unchanged=0;
  for(const rawQ of questions){const q=normaliseQuestion(rawQ),old=byId.get(q.id);if(old){if(stable(normaliseQuestion(old))!==stable(q))return json({error:"Question ID "+q.id+" already exists with different content. Existing questions are never overwritten; use the Admin edit/export workflow for edits."},409,origin);unchanged++;continue}const dup=byText.get(norm(q.text));if(dup)return json({error:"Question text duplicates existing question ID "+dup+". Review the duplicate before publishing."},409,origin);merged.push(q);byId.set(q.id,q);byText.set(norm(q.text),q.id);added++}
  if(!added)return json({error:"No new questions were found for "+subject+". The subject file is already up to date."},409,origin);
  const output="/* MEDPATH STUDY HUB subject question file. Keep question IDs unchanged. */\nwindow.MEDPATH_QUESTION_PARTS = window.MEDPATH_QUESTION_PARTS || {};\nwindow.MEDPATH_QUESTION_PARTS["+JSON.stringify(slug)+"] = "+JSON.stringify(merged,null,2)+";\n";
  const ref=await gh("/repos/"+OWNER+"/"+REPO+"/git/ref/heads/"+encodeURIComponent(BASE),token),branch="medpath-question-publish-"+Date.now()+"-"+crypto.randomUUID().slice(0,8);
  await gh("/repos/"+OWNER+"/"+REPO+"/git/refs",token,{method:"POST",body:JSON.stringify({ref:"refs/heads/"+branch,sha:ref.object.sha})});
  await gh("/repos/"+OWNER+"/"+REPO+"/contents/"+path,token,{method:"PUT",body:JSON.stringify({message:"Add "+added+" "+subject+" question(s) via MEDPATH Admin",content:encode64(output),sha:file.sha,branch})});
  const pr=await gh("/repos/"+OWNER+"/"+REPO+"/pulls",token,{method:"POST",body:JSON.stringify({title:"MEDPATH Question Bank Publish: "+subject+" ("+added+" new)",head:branch,base:BASE,body:"## MEDPATH secure question publishing\n\n- Subject: "+subject+"\n- New questions added: "+added+"\n- Existing questions preserved unchanged: "+unchanged+"\n- File changed: "+path+"\n\nCreated by the MEDPATH Super Admin publishing service. This PR does not modify other subject files or merge into main. Review changed records and student question-loader compatibility before merging."})});
  return json({ok:true,subject,addedCount:added,unchangedCount:unchanged,branch,pullRequestUrl:pr.html_url},200,origin);
 }catch(e){return json({error:e instanceof Error?e.message:"Unexpected secure publishing error."},500,origin)}
});