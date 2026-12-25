export type ReferenceEdit = {
  collection: string;
  field: string;
  id: string;
  key: string;
  value: unknown;
};

// An unrelated mutation requires the normal complete document save.
export class ReferenceChanges {
  private changes = new Map<string,ReferenceEdit>();
  private full = false;

  record(edit?:ReferenceEdit) {
    if (!edit) this.full = true;
    else this.changes.set(JSON.stringify([edit.collection,edit.id,edit.field]),edit);
  }

  reset() {
    this.changes.clear();
    this.full=false;
  }

  get incremental() {
    return !this.full && this.changes.size>0;
  }

  reconcile(baseline:unknown,template:{collection:string;key:string;field:string;tableLanguage:string},
            resolve:(source:string,saved:string)=>string) {
    const {collection,key,field,tableLanguage}=template;
    const rows=(baseline as Record<string,unknown>)?.[collection];
    if(!Array.isArray(rows)) return false;
    const saved=new Map(rows.map(row=>[row[key],row[field]?.[tableLanguage]]));
    let changed=false;
    for (const edit of this.changes.values()) {
      if(edit.collection!==collection || edit.field!==field) continue;
      const value=edit.value as Record<string,string>;
      const source=value[tableLanguage];
      if(typeof source!=='string') continue;
      const next=resolve(source,saved.get(edit.id)??'');
      if(next!==source) {
        value[tableLanguage]=next;
        changed=true;
      }
    }
    return changed;
  }

  snapshot(baseline:unknown) {
    if (!this.incremental || !baseline || typeof baseline!=='object') return null;
    const root = {...baseline} as Record<string,unknown>;
    const patches = structuredClone([...this.changes.values()]);
    const collections = new Map<string,Map<string,number>>();
    for (const {collection,key,id,field,value} of patches) {
      if (!Array.isArray(root[collection])) return null;
      if (!collections.has(collection)) {
        const rows = root[collection].slice();
        root[collection]=rows;
        collections.set(collection,new Map(rows.map((row,index)=>[row[key],index])));
      }
      const index=collections.get(collection)!.get(id);
      if(index===undefined)return null;
      const rows=root[collection] as Record<string,unknown>[];
      rows[index]={...rows[index],[field]:value};
    }
    return {root,patches};
  }
}
