import { render, screen } from '@testing-library/react';
import { ConsoleDataView } from '@openshift-console/dynamic-plugin-sdk-internal';
import { ClusterQueueKind, LocalQueueKind, WorkloadKind } from '../../../types';
import {
  useLocalQueues,
  useWorkloads,
} from '../../hooks/useMultiKueueResources';
import ClusterQueueWorkloadsTab from '../ClusterQueueWorkloadsTab';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

jest.mock('@openshift-console/dynamic-plugin-sdk', () => ({
  ListPageBody: ({ children }) => <div>{children}</div>,
  getGroupVersionKindForModel: jest.fn((model) => ({ kind: model.kind })),
  ResourceLink: ({ name, namespace }) => (
    <a href={`/k8s/ns/${namespace}/workloads/${name}`}>{name}</a>
  ),
  Timestamp: ({ timestamp }) => <time>{timestamp}</time>,
}));

jest.mock('@openshift-console/dynamic-plugin-sdk-internal', () => ({
  ConsoleDataView: jest.fn(
    ({ columns, data, getDataViewRows, loaded, loadError }) => {
      if (!loaded) return <div data-testid="loading" />;
      if (loadError) return <div data-testid="load-error" />;
      if (!data.length) return <div data-testid="empty" />;

      const rows = getDataViewRows(
        data.map((obj) => ({ obj })),
        columns,
      );
      return (
        <table>
          <thead>
            <tr>
              {columns.map((column) => (
                <th key={column.id}>{column.title}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => (
              <tr key={index}>
                {row.map(({ id, cell }) => (
                  <td key={id}>{cell}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      );
    },
  ),
  getNameCellProps: jest.fn(() => ({})),
}));

jest.mock('../../utils/common-utils', () => ({
  t: (key: string) => key,
}));

jest.mock('../../hooks/useMultiKueueResources', () => ({
  useLocalQueues: jest.fn(),
  useWorkloads: jest.fn(),
}));

const useWorkloadsMock = useWorkloads as jest.Mock;
const useLocalQueuesMock = useLocalQueues as jest.Mock;
const consoleDataViewMock = ConsoleDataView as jest.Mock;

const clusterQueue: ClusterQueueKind = {
  metadata: { name: 'shared-cq' },
};

const localQueues: LocalQueueKind[] = [
  {
    metadata: { name: 'builds', namespace: 'team-a' },
    spec: { clusterQueue: 'shared-cq' },
  },
  {
    metadata: { name: 'builds', namespace: 'team-b' },
    spec: { clusterQueue: 'other-cq' },
  },
];

const workloads: WorkloadKind[] = [
  {
    metadata: { name: 'admitted-workload', namespace: 'team-a' },
    spec: { queueName: 'builds' },
    status: {
      admission: { clusterQueue: 'shared-cq' },
      clusterName: 'spoke-east-01',
      conditions: [
        {
          type: 'Admitted',
          status: 'True',
          lastTransitionTime: '2026-12-08T04:41:00Z',
        },
      ],
    },
  },
  {
    metadata: { name: 'finished-workload', namespace: 'team-a' },
    spec: { queueName: 'builds' },
    status: {
      admission: { clusterQueue: 'shared-cq' },
      conditions: [
        { type: 'Admitted', status: 'True' },
        { type: 'Finished', status: 'True' },
      ],
    },
  },
  {
    metadata: { name: 'reserved-workload', namespace: 'team-a' },
    spec: { queueName: 'builds' },
    status: { conditions: [{ type: 'QuotaReserved', status: 'True' }] },
  },
  {
    metadata: { name: 'pending-workload', namespace: 'team-a' },
    spec: { queueName: 'builds' },
  },
  {
    metadata: { name: 'other-namespace-workload', namespace: 'team-b' },
    spec: { queueName: 'builds' },
  },
  {
    metadata: { name: 'other-admission-workload', namespace: 'team-a' },
    spec: { queueName: 'builds' },
    status: { admission: { clusterQueue: 'other-cq' } },
  },
];

const setWatchResults = (
  workloadResult: [WorkloadKind[], boolean, unknown],
  localQueueResult: [LocalQueueKind[], boolean, unknown],
) => {
  useWorkloadsMock.mockReturnValue(workloadResult);
  useLocalQueuesMock.mockReturnValue(localQueueResult);
};

describe('ClusterQueueWorkloadsTab', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    setWatchResults(
      [workloads, true, undefined],
      [localQueues, true, undefined],
    );
  });

  it("shows this ClusterQueue's admitted, reserved, and pending workloads", () => {
    render(<ClusterQueueWorkloadsTab obj={clusterQueue} />);

    expect(useWorkloadsMock).toHaveBeenCalledWith('-');
    expect(useLocalQueuesMock).toHaveBeenCalledWith('-');
    expect(
      screen.getByRole('link', { name: 'admitted-workload' }),
    ).toBeTruthy();
    expect(
      screen.getByRole('link', { name: 'finished-workload' }),
    ).toBeTruthy();
    expect(
      screen.getByRole('link', { name: 'reserved-workload' }),
    ).toBeTruthy();
    expect(screen.getByRole('link', { name: 'pending-workload' })).toBeTruthy();
    expect(screen.queryByText('other-namespace-workload')).toBeNull();
    expect(screen.queryByText('other-admission-workload')).toBeNull();
    expect(screen.getByText('spoke-east-01')).toBeTruthy();
    expect(screen.getByText('2026-12-08T04:41:00Z')).toBeTruthy();
    expect(screen.getByText('Finished')).toBeTruthy();
    expect(screen.getByText('Quota reserved')).toBeTruthy();
    expect(screen.getByText('Pending')).toBeTruthy();
    expect(screen.getByRole('columnheader', { name: 'Admitted' })).toBeTruthy();
  });

  it('keeps workloads identified by admission visible when LocalQueues fail', () => {
    setWatchResults(
      [workloads, true, undefined],
      [[], false, new Error('Forbidden')],
    );

    render(<ClusterQueueWorkloadsTab obj={clusterQueue} />);

    expect(
      screen.getByText(
        'Unable to load LocalQueues; pending workloads may be missing',
      ),
    ).toBeTruthy();
    expect(
      screen.getByRole('link', { name: 'admitted-workload' }),
    ).toBeTruthy();
    expect(screen.queryByText('pending-workload')).toBeNull();
    expect(consoleDataViewMock.mock.calls[0][0].loadError).toBeUndefined();
  });

  it('shows workloads with admission while LocalQueues are still loading', () => {
    setWatchResults([workloads, true, undefined], [[], false, undefined]);

    render(<ClusterQueueWorkloadsTab obj={clusterQueue} />);

    expect(
      screen.getByRole('link', { name: 'admitted-workload' }),
    ).toBeTruthy();
    expect(screen.queryByText('pending-workload')).toBeNull();
  });

  it('shows loading, empty, and error states', () => {
    setWatchResults([[], false, undefined], [localQueues, true, undefined]);
    const { rerender } = render(
      <ClusterQueueWorkloadsTab obj={clusterQueue} />,
    );
    expect(screen.getByTestId('loading')).toBeTruthy();

    setWatchResults([[], true, undefined], [localQueues, true, undefined]);
    rerender(<ClusterQueueWorkloadsTab obj={clusterQueue} />);
    expect(screen.getByTestId('empty')).toBeTruthy();

    setWatchResults(
      [[], false, new Error('Forbidden')],
      [localQueues, true, undefined],
    );
    rerender(<ClusterQueueWorkloadsTab obj={clusterQueue} />);
    expect(screen.getByTestId('load-error')).toBeTruthy();
  });

  it('shows a Workload watch error without waiting for LocalQueues', () => {
    setWatchResults(
      [[], false, new Error('Forbidden')],
      [[], false, undefined],
    );

    render(<ClusterQueueWorkloadsTab obj={clusterQueue} />);

    expect(screen.getByTestId('load-error')).toBeTruthy();
  });

  it('keeps cached workloads visible when their watch fails', () => {
    setWatchResults(
      [workloads, false, new Error('Timeout')],
      [localQueues, true, undefined],
    );

    render(<ClusterQueueWorkloadsTab obj={clusterQueue} />);

    expect(
      screen.getByText('Unable to refresh workloads; showing available data'),
    ).toBeTruthy();
    expect(
      screen.getByRole('link', { name: 'admitted-workload' }),
    ).toBeTruthy();
    expect(consoleDataViewMock.mock.calls[0][0].loadError).toBeUndefined();
  });
});
