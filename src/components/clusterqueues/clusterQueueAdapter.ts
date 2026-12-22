import { dump, load } from 'js-yaml';
import { ClusterQueueModel } from '../../models';
import type { ClusterQueueKind } from '../../types/kueue';
import type { SyncedResourceEditorAdapter } from '../synced-resource-editor';
import { typeChecks } from '../utils/type-guards';

export const DEFAULT_QUEUEING_STRATEGIES = ['BestEffortFIFO', 'StrictFIFO'];
export const DEFAULT_COVERED_RESOURCE = 'pipelineruns'; // currently the only one so hardcoding

export type ClusterQueueFormData = {
  name: string;
  cohortName: string;
  queueingStrategy: string;
  resourceFlavor: string;
  resourceName: string;
  nominalQuota: string;
};

const apiVersion = `${ClusterQueueModel.apiGroup}/${ClusterQueueModel.apiVersion}`;

export const initialClusterQueueResource: ClusterQueueKind = {
  apiVersion,
  kind: ClusterQueueModel.kind,
  metadata: { name: '' },
  spec: { queueingStrategy: DEFAULT_QUEUEING_STRATEGIES[0] },
};

export const clusterQueueAdapter: SyncedResourceEditorAdapter<
  ClusterQueueFormData,
  ClusterQueueKind
> = {
  resourceToForm: (resource) => {
    const flavor = resource.spec?.resourceGroups?.[0]?.flavors?.[0];
    const flavorResource = flavor?.resources?.[0];

    return {
      name: resource.metadata?.name ?? '',
      cohortName: resource.spec?.cohortName ?? '',
      queueingStrategy:
        resource.spec?.queueingStrategy ?? DEFAULT_QUEUEING_STRATEGIES[0],
      resourceFlavor: flavor?.name ?? '',
      resourceName: flavorResource?.name || DEFAULT_COVERED_RESOURCE,
      nominalQuota:
        flavorResource?.nominalQuota == null
          ? '0'
          : String(flavorResource.nominalQuota),
    };
  },

  formToResource: (formData, resource) => {
    const spec = { ...resource.spec };

    if (formData.queueingStrategy) {
      spec.queueingStrategy = formData.queueingStrategy;
    } else {
      delete spec.queueingStrategy;
    }

    if (formData.cohortName) spec.cohortName = formData.cohortName;
    else delete spec.cohortName;

    if (formData.resourceFlavor && formData.resourceName) {
      spec.resourceGroups = [
        {
          coveredResources: [formData.resourceName],
          flavors: [
            {
              name: formData.resourceFlavor,
              resources: [
                {
                  name: formData.resourceName,
                  nominalQuota: formData.nominalQuota,
                },
              ],
            },
          ],
        },
      ];
    } else {
      delete spec.resourceGroups;
    }

    return {
      ...resource,
      metadata: { ...resource.metadata, name: formData.name },
      spec,
    };
  },

  yamlToResource: (yaml) => {
    const resource = load(yaml);
    if (
      !typeChecks.isRecord(resource) ||
      resource.apiVersion !== apiVersion ||
      resource.kind !== ClusterQueueModel.kind ||
      !typeChecks.isRecord(resource.metadata) ||
      !typeChecks.isString(resource.metadata.name)
    ) {
      throw new Error('YAML must describe a valid ClusterQueue.');
    }

    if (resource.spec !== undefined && !typeChecks.isRecord(resource.spec)) {
      throw new Error('YAML must describe a valid ClusterQueue.');
    }

    return resource as ClusterQueueKind;
  },

  resourceToYAML: (resource) =>
    dump(resource, { noRefs: true, skipInvalid: true }),
};
