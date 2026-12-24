import {isDeepStrictEqual} from "node:util";

// Only the host process can register a callback. Nothing is imported from the data directory.
const reviewers=new Map();
export function registerDraftReviewer(root,path,review){
  const key=JSON.stringify([root,path]);
  if(typeof review!=="function"||reviewers.has(key))throw Error("Invalid or duplicate draft reviewer");
  reviewers.set(key,review);
  return ()=>{if(reviewers.get(key)===review)reviewers.delete(key);};
}
export function draftReviewer(root,path){return reviewers.get(JSON.stringify([root,path]));}

export function draftPolicies(resolution) {
  const policies=Object.create(null);
  for(const {loaded} of resolution.contracts??[]) {
    const collection=loaded.compiled?.collection;
    if(!collection?.draftPolicy)continue;
    if(policies[collection.path])throw Error("Ambiguous draft policies");
    policies[collection.path]=collection.draftPolicy;
  }
  return policies;
}

// The project callback is owned by the host. Never accept a validator from document fields.
export async function admitDraftWrite({resolution,before,after,version,etag,currentEtag,review}) {
  for(const [collection,policy] of Object.entries(draftPolicies(resolution))) {
    const deny=(message,path=collection)=>{throw Object.assign(Error(message),{field:path,code:"DRAFT_WRITE_REJECTED"});};
    if(version!==1 || !etag || etag!==currentEtag)deny("Reload the current document in a compatible editor");
    const rows=root=>collection==="$"?root:collection.split(".").reduce((v,k)=>v?.[k],root);
    const previous=rows(before),candidate=rows(after);
    if(!Array.isArray(previous)||!Array.isArray(candidate))deny("Invalid collection");
    const old=new Map(previous.map(r=>[r.__entry_id,r]));
    const published=r=>r && r[policy.flag]!==true;
    const changes=[];
    for(const [i,row] of candidate.entries()){
      const original=old.get(row.__entry_id);
      old.delete(row.__entry_id);
      if(!published(original)&&!published(row))continue;
      if(isDeepStrictEqual(original,row))continue;
      if(published(row)&&(!published(original)||original[policy.key]!==row[policy.key]) &&
         candidate.some(other=>other!==row&&other[policy.key]===row[policy.key]))
        deny("Key already occupied",collection+"["+i+"]."+policy.key);
      changes.push({before:original,after:row,index:i});
    }
    for(const row of old.values())if(published(row))changes.push({before:row,after:null});
    if(!changes.length)continue;
    for(const change of changes) {
      change.fields=[...new Set([...Object.keys(change.before??{}),...Object.keys(change.after??{})])]
        .filter(k=>!isDeepStrictEqual(change.before?.[k],change.after?.[k]));
    }
    if(!review)deny("A project validator is required for published changes");
    const result=await review({collection,etag,changes,candidate,previous});
    if(result?.ok!==true || result.etag!==etag)deny(result?.reason??"Project validation failed or expired",result?.path);
  }
}
