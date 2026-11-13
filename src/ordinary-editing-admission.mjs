import path from 'node:path';
import {createProjectContext,resolveConfigurationSaveTarget} from './project-context.mjs';
import {configurationIdentity as normalize,physicalConfigurationPath as physical} from './configuration-version.mjs';
import {resolveDeploymentAuthorityDirectory} from './deployment-authority-locator.mjs';

const inside=(file,root)=>file===root||file.startsWith(root+'/');
const fail=code=>{throw Object.assign(new Error(code),{code,status:409});};
// Protect the fixed reserved namespace without opening a catalog or any proof.
export async function assertOutsideAuthority(target) {
  const reserved=normalize(await physical(await resolveDeploymentAuthorityDirectory()));
  if(inside(normalize(await physical(target)),reserved))fail('EDIT_RESERVED_TARGET');
}
export async function ordinaryConfigurationTarget(input,descriptor) {
  const {context,target}=resolveConfigurationSaveTarget(input,descriptor);
  const actual=normalize(await physical(target));
  if(actual!==normalize(target))fail('CONFIG_ALIAS_REJECTED');
  await assertOutsideAuthority(target);
  const root=normalize(await physical(context.projectRoot));
  const runtime=normalize(await physical(path.resolve(context.projectRoot,context.runtimeDir)));
  if(!runtime.startsWith(root+'/'))fail('CONFIG_RUNTIME_INVALID');
  const forbidden=[runtime,
    root+'/.data-editor/publication-admission',root+'/.data-editor/entry-action-contracts.json',root+'/.data-editor/historical-disposition-registration.json'];
  for(const source of context.dataSources){
    const area=normalize(await physical(source.kind==='absolute'?path.resolve(source.path):path.resolve(context.projectRoot,source.path)));
    if(area===root&&actual.startsWith(root+'/.data-editor/'))continue;
    forbidden.push(area);
  }
  if(forbidden.some(area=>inside(actual,area)))fail('CONFIG_WRITESET_INVALID');
  return {context,target,physicalTarget:actual};
}
export async function withOrdinaryConfigurationSave(input,descriptor,operation) {
  const admitted=await ordinaryConfigurationTarget(input,descriptor);
  return operation(admitted.target,async()=>{
    const fresh=await ordinaryConfigurationTarget(input,descriptor);
    if(fresh.physicalTarget!==admitted.physicalTarget)fail('CONFIG_RESOURCE_CHANGED');
  });
}
export async function withOrdinaryDocumentSave(input,{sourceFile,journalFile},operation) {
  const context=createProjectContext(input),source=normalize(await physical(sourceFile)),journal=normalize(await physical(journalFile));
  await assertOutsideAuthority(sourceFile);await assertOutsideAuthority(journalFile);
  const metadata=normalize(await physical(path.join(context.projectRoot,'.data-editor')));
  const runtime=normalize(await physical(path.resolve(context.projectRoot,context.runtimeDir)));
  const expectedJournal=normalize(await physical(path.resolve(context.projectRoot,context.runtimeDir,'commit-journal')));
  if(inside(source,metadata)||inside(source,runtime)||!['.json','.csv'].includes(path.extname(source))||path.posix.dirname(journal)!==expectedJournal||!/^[A-Za-z0-9_-]+\.json$/.test(path.basename(journal)))fail('DOCUMENT_SAVE_WRITESET_INVALID');
  return operation();
}
