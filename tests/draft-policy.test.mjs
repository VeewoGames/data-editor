// -- @purpose Ordinary author and book collections opt in independently.
// -- @expect Draft rows keep their contents but never shadow published references.
import test from 'node:test';
import assert from 'node:assert/strict';
import {buildDocumentModel,addRow,duplicateRow} from '../src/document-model.mjs';
import {buildRelationLookupState} from '../src/model/relation-lookup.mjs';
import {validateDocumentContractCandidate} from '../src/document-contract-compiler.mjs';
const policy={flag:'pending',key:'code',enabled:'visible'};
const authors=()=>({...buildDocumentModel({authors:[{code:'A',name:'Author',visible:true,__entry_id:'old'}]},'json','authors.json'),draftPolicies:{authors:policy}});
test('initialize before first save, copy, paste, reopen and filter',async()=>{
 const m=authors(),rows=m.root.authors;
 duplicateRow(m,'authors',{sourceIndex:0},'code');
 assert.equal(rows[1].code,'');
 assert.equal(rows[1].name,'Author');
 for(const row of [{},{...rows[0]}])addRow(m,'authors',row);
 assert.equal(new Set(rows.map(r=>r.__entry_id)).size,4);
 assert.ok(rows.slice(1).every(r=>r.pending===true&&r.visible===false&&r.code===''));
 rows[1].code='B';
 const lookup=await buildRelationLookupState({relations:{book:{targetFile:'authors.json',targetCollection:'authors',targetKey:'code'}},loadDocument:async()=>JSON.parse(JSON.stringify(m))});
 assert.deepEqual([...lookup.relationIndexes.book],['A']);
 assert.equal(lookup.relationOptions.book.length,1);
});
test('published keys required, draft collisions do not displace existing authors',()=>{
 const m=authors();
 const contracts=[{binding:{id:'books'},loaded:{compiled:{kind:'compiled',invariants:[],collection:{entryKind:'array',path:'authors',draftPolicy:policy}}}}];
 const ok=()=>validateDocumentContractCandidate({contracts},m.root).ok;
 addRow(m,'authors',{});
 const row=m.root.authors[1];
 assert.ok(ok());
 row.code='A';assert.ok(ok());
 row.pending=false;assert.equal(ok(),false);
 row.code='';assert.equal(ok(),false);
 row.code='B';assert.ok(ok());
 row.pending=1;assert.equal(ok(),false);
});
import {admitDraftWrite,registerDraftReviewer,draftReviewer} from '../src/draft-policy.mjs';
test('reject old clients, stale saves, missing reviewers and conflicting promotions',async()=>{
 const resolution={contracts:[{loaded:{compiled:{collection:{path:'authors',draftPolicy:policy}}}}]};
 const before=authors().root;
 const after=structuredClone(before);
 after.authors.push({__entry_id:'new',code:'A',pending:true});
 const request={resolution,before,after,version:1,currentEtag:'e',etag:'e'};
 await admitDraftWrite(request);
 await assert.rejects(admitDraftWrite({...request,version:undefined}),/Reload/);
 await assert.rejects(admitDraftWrite({...request,etag:'stale'}),/Reload/);
 after.authors[1].pending=false;
 await assert.rejects(admitDraftWrite(request),/occupied/);
 after.authors[1].code='B';
 await assert.rejects(admitDraftWrite(request),/validator/);
 const remove=registerDraftReviewer('fixture','books',({changes,etag})=>({ok:changes[0].fields.includes('code'),etag}));
 try{
   await admitDraftWrite({...request,review:draftReviewer('fixture','books')});
   await assert.rejects(admitDraftWrite({...request,review:()=>({ok:true,etag:'expired'})}),/expired/);
 }finally{remove();}
 assert.equal(draftReviewer('fixture','books'),undefined);
});
import {buildValidationSnapshot,patchValidationSnapshotForRowField} from '../src/validation/issue-map.mjs';
test('changing publication status invalidates all affected fields and neighboring key warnings',()=>{
 const rows=[{code:'A',visible:true},{code:'A',pending:true,visible:true}];
 const input={rows,sourcePath:'authors.json',collectionPath:'authors',
  collectionStore:{rowViews:[{rowId:'first'},{rowId:'second'}]},fieldConfig:{displayTypes:{},isCompatible:()=>true},
  relationIndexes:{},validationConfig:{primaryKeys:{'authors.json:authors':'code'},relations:{},draftPolicy:policy}};
 const previousSnapshot=buildValidationSnapshot(input);
 assert.equal(previousSnapshot.byRowId.second.code.severity,'warning');
 assert.equal(previousSnapshot.byRowId.second.visible.severity,'warning');
 rows[1].pending=false;
 const next=patchValidationSnapshotForRowField({...input,previousSnapshot,invalidation:{type:'row-field',fieldName:'pending',rowIndex:1}});
 assert.deepEqual(next,buildValidationSnapshot(input));
});
test('opt-in fields available before creation, reversible batch keeps identity and refuses edited rows',async()=>{
 const {getMainColumns,rememberDraftInsertion}=await import('../src/document-model.mjs');
 const m=authors();
 assert.ok(getMainColumns(m,'authors').includes('pending'));
 const rows=m.root.authors;
 for(let i=0;i<2;i++)addRow(m,'authors',{});
 const expected=structuredClone(rows);
 const insertion=rememberDraftInsertion(m,'authors',1,2);
 assert.ok(insertion.toggle());
 assert.deepEqual(rows,expected.slice(0,1));
 assert.ok(insertion.toggle());
 assert.deepEqual(rows,expected);
 rows[1].name='edited';
 assert.equal(insertion.toggle(),false);
 assert.equal(rows[1].name,'edited');
});
