// Durable I/O only. Each domain owns admission before invoking these primitives.
export {defaultAtomicReplaceOptions,exclusiveCreateLock,atomicReplace,atomicWrite} from './atomic-file-core.mjs';
