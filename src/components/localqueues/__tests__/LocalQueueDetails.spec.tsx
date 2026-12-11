import { render, screen } from '@testing-library/react';
import { LocalQueueKind } from '../../../types';
import LocalQueueDetails from '../LocalQueueDetails';

jest.mock('@openshift-console/dynamic-plugin-sdk', () => ({
  getGroupVersionKindForModel: (model) => ({
    group: model.apiGroup,
    version: model.apiVersion,
    kind: model.kind,
  }),
  ResourceLink: ({ name }: { name: string }) => <a href={`#${name}`}>{name}</a>,
  Timestamp: ({ timestamp }: { timestamp: string }) => <time>{timestamp}</time>,
}));

jest.mock('../../hooks/useMultiKueueResources', () => ({}));

const localQueue: LocalQueueKind = {
  apiVersion: 'kueue.x-k8s.io/v1beta2',
  kind: 'LocalQueue',
  metadata: {
    name: 'ci-builds-fast',
    namespace: 'cicd-platform',
    creationTimestamp: '2026-11-30T10:00:00Z',
  },
  spec: { clusterQueue: 'fleet-shared-cq' },
  status: {
    admittedWorkloads: 3,
    pendingWorkloads: 1,
    flavorsUsage: [
      {
        name: 'default',
        resources: [
          { name: 'cpu', total: '18000m' },
          { name: 'memory', total: '45056Mi' },
        ],
      },
    ],
    conditions: [
      {
        type: 'Active',
        status: 'True',
        lastTransitionTime: '2026-11-30T14:00:00Z',
      },
    ],
  },
};

describe('LocalQueueDetails', () => {
  it('renders queue details, resource usage, and workload counts', () => {
    render(<LocalQueueDetails obj={localQueue} />);

    expect(screen.getByText('ci-builds-fast')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'cicd-platform' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'fleet-shared-cq' })).toBeTruthy();
    expect(screen.getByText('3')).toBeTruthy();
    expect(screen.getByText('1')).toBeTruthy();
    expect(screen.getByText('2026-11-30T10:00:00Z')).toBeTruthy();
  });
});
