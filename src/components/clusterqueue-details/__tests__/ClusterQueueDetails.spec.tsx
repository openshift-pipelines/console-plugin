import { render, screen } from '@testing-library/react';
import { ClusterQueueKind } from '../../../types';
import ClusterQueueDetails, {
  getResourceQuotaRows,
} from '../ClusterQueueDetails';

jest.mock('../../status/Status', () => ({
  __esModule: true,
  default: ({ status }: { status: string }) => <span>{status}</span>,
}));

const clusterQueue: ClusterQueueKind = {
  apiVersion: 'kueue.x-k8s.io/v1beta2',
  kind: 'ClusterQueue',
  metadata: { name: 'shared-cq' },
  spec: {
    cohortName: 'platform',
    queueingStrategy: 'StrictFIFO',
    resourceGroups: [
      {
        flavors: [
          {
            name: 'default-flavor',
            resources: [
              {
                name: 'cpu',
                nominalQuota: '64',
                borrowingLimit: '16',
              },
              { name: 'memory', nominalQuota: '256Gi', lendingLimit: '64Gi' },
            ],
          },
        ],
      },
      {
        flavors: [
          {
            name: 'gpu-flavor',
            resources: [{ name: 'nvidia.com/gpu', nominalQuota: '8' }],
          },
        ],
      },
    ],
  },
  status: { conditions: [{ type: 'Active', status: 'True' }] },
};

describe('ClusterQueueDetails', () => {
  it('renders the ClusterQueue summary and all resource quota rows', () => {
    render(<ClusterQueueDetails obj={clusterQueue} />);

    expect(screen.getByText('shared-cq')).toBeTruthy();
    expect(screen.getByText('platform')).toBeTruthy();
    expect(screen.getByText('StrictFIFO')).toBeTruthy();
    expect(screen.getAllByText('Ready')).toHaveLength(1);
    expect(screen.getByRole('grid', { name: 'Resource quotas' })).toBeTruthy();
    expect(screen.getAllByText('default-flavor')).toHaveLength(2);
    expect(screen.getByText('gpu-flavor')).toBeTruthy();
    expect(screen.getByText('64')).toBeTruthy();
    expect(screen.getByText('256Gi')).toBeTruthy();
    expect(screen.getByText('nvidia.com/gpu')).toBeTruthy();
    expect(screen.getAllByText('—')).toHaveLength(4);
  });

  it('uses the defaults for omitted optional fields', () => {
    const queueWithoutOptionalFields: ClusterQueueKind = {
      metadata: { name: 'default-cq' },
      spec: { queueingStrategy: 'BestEffortFIFO' },
    };

    render(<ClusterQueueDetails obj={queueWithoutOptionalFields} />);

    expect(screen.getByText('None')).toBeTruthy();
    expect(screen.getByText('BestEffortFIFO')).toBeTruthy();
    expect(screen.getByText('Pending')).toBeTruthy();
    expect(screen.getByText('No quota set')).toBeTruthy();
  });

  it('flattens each resource group, flavor, and resource into a quota row', () => {
    expect(getResourceQuotaRows(clusterQueue)).toEqual([
      {
        resourceGroup: 0,
        flavor: 'default-flavor',
        resource: 'cpu',
        nominalQuota: '64',
        borrowingLimit: '16',
        lendingLimit: undefined,
      },
      {
        resourceGroup: 0,
        flavor: 'default-flavor',
        resource: 'memory',
        nominalQuota: '256Gi',
        borrowingLimit: undefined,
        lendingLimit: '64Gi',
      },
      {
        resourceGroup: 1,
        flavor: 'gpu-flavor',
        resource: 'nvidia.com/gpu',
        nominalQuota: '8',
        borrowingLimit: undefined,
        lendingLimit: undefined,
      },
    ]);
  });
});
