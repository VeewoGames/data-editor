import path from 'node:path';
import {createHash} from 'node:crypto';
import {withProjectRegistryLock, loadProjectRegistry} from './project-registry.mjs';
import {configurationIdentity,physicalConfigurationPath} from './configuration-version.mjs';
import {userProfileRegistryPath} from './user-profile-registry.mjs';
import {ordinaryConfigurationTarget,assertOutsideAuthority} from './ordinary-editing-admission.mjs';

const fail = (code, message) => {throw Object.assign(new Error(message ?? code), {code, status: 409});};
const inside = (file, root) => file === root || file.startsWith(root + '/');

export function createCurrentConfigurationAdmission({registryOptions, contextForProject, getRuntimeState}) {
  if (typeof contextForProject !== 'function' || typeof getRuntimeState !== 'function') throw new TypeError('Current configuration admission requires explicit runtime and context owners');
  return {
    run(descriptor, options, operation) {
      if (!['view-profile','view-config','shared-views'].includes(descriptor?.kind)) fail('CONFIG_CATEGORY_REQUIRED');
      const profile = descriptor.kind === 'view-profile';
      if (options.mode && options.mode !== 'write' && !(profile && options.mode === 'register-only')) fail('CONFIG_MODE_INVALID');
      return withProjectRegistryLock(async () => {
        const registry = await loadProjectRegistry(registryOptions);
        const project = registry.projects.find(item => item.id === descriptor.projectId);
        if (!project) fail('CONFIG_PROJECT_CHANGED', '当前项目已移除，改动已保留。');
        const context = contextForProject(project);
        const admitted = await ordinaryConfigurationTarget(context,descriptor);
        for(const other of registry.projects){
          if(other.id!==project.id&&inside(admitted.physicalTarget,configurationIdentity(await physicalConfigurationPath(other.root))))fail('CONFIG_PROJECT_CHANGED');
        }
        const resourceKey = createHash('sha256').update(configurationIdentity(admitted.target)).digest('hex');
        if (options.resourceKey !== resourceKey) fail('CONFIG_RESOURCE_CHANGED');
        const namesTarget = profile ? userProfileRegistryPath(registryOptions) : null;
        const namesIdentity = profile ? configurationIdentity(await physicalConfigurationPath(namesTarget)) : null;
        let active = true;
        function assertRuntime() {
          const state = getRuntimeState();
          if (!active || state.shuttingDown) fail('CONFIG_SERVICE_UNAVAILABLE');
        }
        async function validateConfigurationEffect() {
          assertRuntime();
          const fresh = await ordinaryConfigurationTarget(context,descriptor);
          if (fresh.physicalTarget !== admitted.physicalTarget) fail('CONFIG_RESOURCE_CHANGED');
          await options.validateAttempt?.();
          assertRuntime();
        }
        async function validateNamesEffect() {
          if (!profile) fail('CONFIG_NAMES_CATEGORY_REQUIRED');
          assertRuntime();
          if (configurationIdentity(await physicalConfigurationPath(namesTarget)) !== namesIdentity) fail('PROFILE_REGISTRY_IDENTITY_CHANGED');
          await (options.validateNamesAttempt ?? options.validateAttempt)?.();
          assertRuntime();
        }
        async function validateNamesWrite(target) {
          await validateNamesEffect();
          if (path.resolve(target) !== path.resolve(namesTarget)) fail('CONFIG_NAMES_TARGET_CHANGED');
          await assertOutsideAuthority(target);
          if(registry.projects.some(item=>inside(namesIdentity,configurationIdentity(item.root))))fail('CONFIG_NAMES_TARGET_CHANGED');
        }
        try {
          await validateConfigurationEffect();
          return await operation({context, target: admitted.target, validateConfigurationEffect,
            ...(profile ? {namesTarget, validateNamesEffect, validateNamesWrite} : {})});
        } finally {active = false;}
      }, registryOptions);
    },
  };
}
