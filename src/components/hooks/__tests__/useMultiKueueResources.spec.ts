import {
  getGroupVersionKindForModel,
  useK8sWatchResource,
} from '@openshift-console/dynamic-plugin-sdk';
import { WORKLOAD_KUEUE_UID_LABEL } from '../../../consts';
import {
  ClusterQueueModel,
  LocalQueueModel,
  MultiKueueClusterModel,
  WorkloadModel,
} from '../../../models';
import { testHook } from '../../../test-data/utils/hooks-utils';
import {
  ClusterQueueKind,
  LocalQueueKind,
  MultiKueueClusterKind,
  PipelineRunKind,
} from '../../../types';
import { useMultiClusterProxyService } from '../useMultiClusterProxyService';
import {
  isClusterConnected,
  useClusterQueues,
  useGetClusterQueue,
  useGetLocalQueue,
  useGetMultiKueueCluster,
  useLocalQueues,
  useWorkloads,
} from '../useMultiKueueResources';

jest.mock('@openshift-console/dynamic-plugin-sdk', () => ({
  useK8sWatchResource: jest.fn(),
  getGroupVersionKindForModel: jest.fn((model) => ({
    group: model?.apiGroup,
    version: model?.apiVersion,
    kind: model?.kind,
  })),
}));

jest.mock('../useMultiClusterProxyService', () => ({
  useMultiClusterProxyService: jest.fn(),
}));

const useK8sWatchResourceMock = useK8sWatchResource as jest.Mock;
const getGroupVersionKindForModelMock =
  getGroupVersionKindForModel as jest.Mock;
const useMultiClusterProxyServiceMock =
  useMultiClusterProxyService as jest.Mock;

const clusterQueueGVK = {
  group: ClusterQueueModel.apiGroup,
  version: ClusterQueueModel.apiVersion,
  kind: ClusterQueueModel.kind,
};

const localQueueGVK = {
  group: LocalQueueModel.apiGroup,
  version: LocalQueueModel.apiVersion,
  kind: LocalQueueModel.kind,
};

const multiKueueClusterGVK = {
  group: MultiKueueClusterModel.apiGroup,
  version: MultiKueueClusterModel.apiVersion,
  kind: MultiKueueClusterModel.kind,
};

describe('isClusterConnected', () => {
  it('should return true when the Active condition is True', () => {
    const cluster: MultiKueueClusterKind = {
      status: {
        conditions: [
          { type: 'Active', status: 'True' },
          { type: 'Ready', status: 'False' },
        ],
      },
    };

    expect(isClusterConnected(cluster)).toBe(true);
  });

  it('should return false when the Active condition is not True', () => {
    const cluster: MultiKueueClusterKind = {
      status: {
        conditions: [{ type: 'Active', status: 'False' }],
      },
    };

    expect(isClusterConnected(cluster)).toBe(false);
  });

  it('should return false when conditions are missing', () => {
    expect(isClusterConnected({} as MultiKueueClusterKind)).toBe(false);
    expect(
      isClusterConnected(undefined as unknown as MultiKueueClusterKind),
    ).toBe(false);
  });
});

describe('useGetMultiKueueCluster', () => {
  const cluster: MultiKueueClusterKind = { metadata: { name: 'spoke-1' } };

  beforeEach(() => {
    useK8sWatchResourceMock.mockReturnValue([cluster, true, null]);
  });

  it('should watch the named MultiKueueCluster', () => {
    const { result } = testHook(() => useGetMultiKueueCluster('spoke-1'));

    expect(getGroupVersionKindForModelMock).toHaveBeenCalledWith(
      MultiKueueClusterModel,
    );
    expect(useK8sWatchResourceMock).toHaveBeenCalledWith({
      groupVersionKind: multiKueueClusterGVK,
      name: 'spoke-1',
    });
    expect(result.current).toEqual([cluster, true, null]);
  });

  it('should skip the watch when cluster name is missing', () => {
    testHook(() => useGetMultiKueueCluster(undefined));

    expect(useK8sWatchResourceMock).toHaveBeenCalledWith(null);
    expect(getGroupVersionKindForModelMock).not.toHaveBeenCalled();
  });
});

describe('useGetClusterQueue', () => {
  const clusterQueue: ClusterQueueKind = {
    metadata: { name: 'cluster-queue' },
    spec: { queueingStrategy: 'StrictFIFO' },
  };

  beforeEach(() => {
    useK8sWatchResourceMock.mockReturnValue([clusterQueue, true, null]);
  });

  it('should watch the named ClusterQueue', () => {
    const { result } = testHook(() => useGetClusterQueue('cluster-queue'));

    expect(getGroupVersionKindForModelMock).toHaveBeenCalledWith(
      ClusterQueueModel,
    );
    expect(useK8sWatchResourceMock).toHaveBeenCalledWith({
      groupVersionKind: clusterQueueGVK,
      name: 'cluster-queue',
    });
    expect(result.current).toEqual([clusterQueue, true, null]);
  });

  it('should skip the watch when cluster queue name is missing', () => {
    testHook(() => useGetClusterQueue(undefined));

    expect(useK8sWatchResourceMock).toHaveBeenCalledWith(null);
    expect(getGroupVersionKindForModelMock).not.toHaveBeenCalled();
  });

  it('should skip the watch when disabled', () => {
    testHook(() => useGetClusterQueue('cluster-queue', false));

    expect(useK8sWatchResourceMock).toHaveBeenCalledWith(null);
    expect(getGroupVersionKindForModelMock).not.toHaveBeenCalled();
  });
});

describe('useGetLocalQueue', () => {
  const localQueue: LocalQueueKind = {
    metadata: { name: 'ci-builds-fast', namespace: 'cicd-platform' },
    spec: { clusterQueue: 'fleet-shared-cq' },
  };
  const localQueueGVK = {
    group: LocalQueueModel.apiGroup,
    version: LocalQueueModel.apiVersion,
    kind: LocalQueueModel.kind,
  };

  beforeEach(() => {
    useK8sWatchResourceMock.mockReturnValue([localQueue, true, null]);
  });

  it('should watch the named LocalQueue in its namespace', () => {
    const { result } = testHook(() =>
      useGetLocalQueue('ci-builds-fast', 'cicd-platform'),
    );

    expect(getGroupVersionKindForModelMock).toHaveBeenCalledWith(
      LocalQueueModel,
    );
    expect(useK8sWatchResourceMock).toHaveBeenCalledWith({
      groupVersionKind: localQueueGVK,
      name: 'ci-builds-fast',
      namespace: 'cicd-platform',
    });
    expect(result.current).toEqual([localQueue, true, null]);
  });

  it('should skip the watch when the name or namespace is missing', () => {
    testHook(() => useGetLocalQueue(undefined, 'cicd-platform'));
    testHook(() => useGetLocalQueue('ci-builds-fast', undefined));

    expect(useK8sWatchResourceMock).toHaveBeenNthCalledWith(1, null);
    expect(useK8sWatchResourceMock).toHaveBeenNthCalledWith(2, null);
    expect(getGroupVersionKindForModelMock).not.toHaveBeenCalled();
  });
});

describe('useClusterQueues', () => {
  beforeEach(() => {
    useMultiClusterProxyServiceMock.mockReturnValue({ isHub: true });
  });

  it('should watch ClusterQueues', () => {
    const clusterQueues: ClusterQueueKind[] = [];
    useK8sWatchResourceMock.mockReturnValue([clusterQueues, true, null]);

    const { result } = testHook(() => useClusterQueues());

    expect(useK8sWatchResourceMock).toHaveBeenCalledWith({
      isList: true,
      groupVersionKind: clusterQueueGVK,
    });
    expect(result.current).toEqual([clusterQueues, true, null]);
  });

  it('should skip the watch on a non-hub cluster', () => {
    useMultiClusterProxyServiceMock.mockReturnValue({ isHub: false });

    testHook(() => useClusterQueues());

    expect(useK8sWatchResourceMock).toHaveBeenCalledWith(null);
  });
});

describe('useLocalQueues', () => {
  beforeEach(() => {
    useK8sWatchResourceMock.mockReturnValue([[], true, null]);
    useMultiClusterProxyServiceMock.mockReturnValue({ isHub: true });
  });

  it('should watch LocalQueues in the requested namespace', () => {
    const localQueues: LocalQueueKind[] = [];
    useK8sWatchResourceMock.mockReturnValue([localQueues, true, null]);

    const { result } = testHook(() => useLocalQueues('test-namespace'));

    expect(useK8sWatchResourceMock).toHaveBeenCalledWith({
      isList: true,
      groupVersionKind: localQueueGVK,
      namespace: 'test-namespace',
      namespaced: true,
    });
    expect(result.current).toEqual([localQueues, true, null]);
  });

  it('should watch LocalQueues across namespaces for the all-namespaces route', () => {
    testHook(() => useLocalQueues('-'));

    expect(useK8sWatchResourceMock).toHaveBeenCalledWith({
      isList: true,
      groupVersionKind: localQueueGVK,
      namespaced: true,
    });
  });

  it('should skip the watch on a non-hub cluster', () => {
    useMultiClusterProxyServiceMock.mockReturnValue({ isHub: false });

    testHook(() => useLocalQueues('test-namespace'));

    expect(useK8sWatchResourceMock).toHaveBeenCalledWith(null);
  });
});

describe('useWorkloads', () => {
  const pipelineRun: PipelineRunKind = {
    apiVersion: 'tekton.dev/v1',
    kind: 'PipelineRun',
    metadata: { name: 'plr', uid: 'plr-uid' },
    spec: {},
  };

  beforeEach(() => {
    useK8sWatchResourceMock.mockReturnValue([[], true, null]);
    useMultiClusterProxyServiceMock.mockReturnValue({ isHub: true });
  });

  it('should watch workloads labeled with the PipelineRun uid on a hub cluster', () => {
    testHook(() => useWorkloads('test-ns', pipelineRun));

    expect(useK8sWatchResourceMock).toHaveBeenCalledWith({
      isList: true,
      groupVersionKind: {
        group: WorkloadModel.apiGroup,
        kind: WorkloadModel.kind,
        version: WorkloadModel.apiVersion,
      },
      namespace: 'test-ns',
      namespaced: true,
      selector: {
        matchLabels: {
          [WORKLOAD_KUEUE_UID_LABEL]: 'plr-uid',
        },
      },
    });
  });

  it('should omit namespace when watching all namespaces', () => {
    testHook(() => useWorkloads('-', pipelineRun));

    expect(useK8sWatchResourceMock).toHaveBeenCalledWith(
      expect.objectContaining({
        namespaced: true,
        selector: {
          matchLabels: {
            [WORKLOAD_KUEUE_UID_LABEL]: 'plr-uid',
          },
        },
      }),
    );
    expect(useK8sWatchResourceMock.mock.calls[0][0].namespace).toBeUndefined();
  });

  it('should watch all workloads when the PipelineRun has no uid', () => {
    testHook(() =>
      useWorkloads('test-ns', {
        ...pipelineRun,
        metadata: { name: 'plr' },
      }),
    );

    expect(useK8sWatchResourceMock).toHaveBeenCalledWith({
      isList: true,
      groupVersionKind: {
        group: WorkloadModel.apiGroup,
        kind: WorkloadModel.kind,
        version: WorkloadModel.apiVersion,
      },
      namespace: 'test-ns',
      namespaced: true,
    });
  });

  it('should skip the watch on a non-hub cluster', () => {
    useMultiClusterProxyServiceMock.mockReturnValue({ isHub: false });

    testHook(() => useWorkloads('test-ns', pipelineRun));

    expect(useK8sWatchResourceMock).toHaveBeenCalledWith(null);
  });

  it('should skip the watch when namespace is missing', () => {
    testHook(() => useWorkloads(undefined));

    expect(useK8sWatchResourceMock).toHaveBeenCalledWith(null);
  });

  it('should watch all workloads in a namespace when no PipelineRun is given', () => {
    testHook(() => useWorkloads('test-ns'));

    expect(useK8sWatchResourceMock).toHaveBeenCalledWith({
      isList: true,
      groupVersionKind: {
        group: WorkloadModel.apiGroup,
        kind: WorkloadModel.kind,
        version: WorkloadModel.apiVersion,
      },
      namespace: 'test-ns',
      namespaced: true,
    });
  });
});
