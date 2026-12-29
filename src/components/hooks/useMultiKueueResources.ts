import {
  getGroupVersionKindForModel,
  useK8sWatchResource,
} from '@openshift-console/dynamic-plugin-sdk';
import { useMemo } from 'react';
import { WORKLOAD_KUEUE_UID_LABEL } from '../../consts';
import {
  ClusterQueueModel,
  LocalQueueModel,
  MultiKueueClusterModel,
  WorkloadModel,
} from '../../models';
import {
  ClusterQueueKind,
  LocalQueueKind,
  MultiKueueClusterKind,
  PipelineRunKind,
  WorkloadKind,
} from '../../types';
import { useMultiClusterProxyService } from './useMultiClusterProxyService';

/**
 * Watch MultiKueueClusters (cluster-scoped). Gated to hub clusters via TektonConfig.
 */
export const useMultiKueueClusters = (): [
  MultiKueueClusterKind[],
  boolean,
  unknown,
] => {
  const { isHub } = useMultiClusterProxyService({});

  const watchOptions = useMemo(
    () =>
      isHub
        ? {
            isList: true,
            groupVersionKind: {
              group: MultiKueueClusterModel.apiGroup,
              kind: MultiKueueClusterModel.kind,
              version: MultiKueueClusterModel.apiVersion,
            },
          }
        : null,
    [isHub],
  );

  return useK8sWatchResource<MultiKueueClusterKind[]>(watchOptions);
};

export const useGetMultiKueueCluster = (
  clusterName: string,
): [MultiKueueClusterKind, boolean, unknown] => {
  return useK8sWatchResource<MultiKueueClusterKind>(
    clusterName
      ? {
          groupVersionKind: getGroupVersionKindForModel(MultiKueueClusterModel),
          name: clusterName,
        }
      : null,
  );
};

/**
 * Watch Workloads in a namespace. Gated to hub clusters via TektonConfig.
 */
export const useWorkloads = (
  namespace?: string,
  pipelineRun?: PipelineRunKind,
): [WorkloadKind[], boolean, unknown] => {
  const { isHub, loaded: isHubLoaded } = useMultiClusterProxyService({});

  const watchOptions = useMemo(() => {
    if (!isHub || !namespace) return null;
    const workloadResource = pipelineRun?.metadata?.uid
      ? {
          isList: true,
          groupVersionKind: {
            group: WorkloadModel.apiGroup,
            kind: WorkloadModel.kind,
            version: WorkloadModel.apiVersion,
          },
          ...(namespace !== '-' ? { namespace } : {}),
          namespaced: true,
          selector: {
            matchLabels: {
              [WORKLOAD_KUEUE_UID_LABEL]: pipelineRun?.metadata?.uid,
            },
          },
        }
      : {
          isList: true,
          groupVersionKind: {
            group: WorkloadModel.apiGroup,
            kind: WorkloadModel.kind,
            version: WorkloadModel.apiVersion,
          },
          ...(namespace !== '-' ? { namespace } : {}),
          namespaced: true,
        };
    return workloadResource;
  }, [isHub, namespace, pipelineRun?.metadata?.uid]);

  const [workloads, loaded, loadError] =
    useK8sWatchResource<WorkloadKind[]>(watchOptions);

  return [workloads, loaded && isHubLoaded, loadError];
};

export const useClusterQueues = (): [ClusterQueueKind[], boolean, unknown] => {
  const { isHub, loaded: isHubLoaded } = useMultiClusterProxyService({});

  const watchOptions = useMemo(
    () =>
      isHub
        ? {
            isList: true,
            groupVersionKind: {
              group: ClusterQueueModel.apiGroup,
              kind: ClusterQueueModel.kind,
              version: ClusterQueueModel.apiVersion,
            },
          }
        : null,
    [isHub],
  );

  const [clusterQueues, loaded, loadError] =
    useK8sWatchResource<ClusterQueueKind[]>(watchOptions);

  return [clusterQueues, loaded && isHubLoaded, loadError];
};

export const useGetClusterQueue = (
  clusterQueueName: string,
  enabled = true,
): [ClusterQueueKind, boolean, unknown] => {
  return useK8sWatchResource<ClusterQueueKind>(
    enabled && clusterQueueName
      ? {
          groupVersionKind: getGroupVersionKindForModel(ClusterQueueModel),
          name: clusterQueueName,
        }
      : null,
  );
};

export const useGetLocalQueue = (
  name?: string,
  namespace?: string,
  isHub?: boolean,
): [LocalQueueKind, boolean, unknown] => {
  return useK8sWatchResource<LocalQueueKind>(
    isHub && name && namespace
      ? {
          groupVersionKind: getGroupVersionKindForModel(LocalQueueModel),
          name,
          namespace,
        }
      : null,
  );
};

export const useLocalQueues = (
  namespace: string,
): [LocalQueueKind[], boolean, unknown] => {
  const { isHub, loaded: isHubLoaded } = useMultiClusterProxyService({});

  const watchOptions = useMemo(
    () =>
      isHub && namespace
        ? {
            isList: true,
            groupVersionKind: {
              group: LocalQueueModel.apiGroup,
              kind: LocalQueueModel.kind,
              version: LocalQueueModel.apiVersion,
            },
            ...(namespace !== '-' ? { namespace } : {}),
            namespaced: true,
          }
        : null,
    [isHub, namespace],
  );

  const [localQueues, loaded, loadError] =
    useK8sWatchResource<LocalQueueKind[]>(watchOptions);

  return [localQueues, loaded && isHubLoaded, loadError];
};

export const isClusterConnected = (cluster: MultiKueueClusterKind): boolean =>
  cluster?.status?.conditions?.some(
    (c) => c.type === 'Active' && c.status === 'True',
  ) ?? false;
