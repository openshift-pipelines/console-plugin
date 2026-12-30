import type { FC } from 'react';
import { useMemo } from 'react';
import {
  getGroupVersionKindForModel,
  ListPageBody,
  ResourceLink,
  TableColumn,
  Timestamp,
} from '@openshift-console/dynamic-plugin-sdk';
import {
  ConsoleDataView,
  getNameCellProps,
} from '@openshift-console/dynamic-plugin-sdk-internal';
import { GetDataViewRows } from '@openshift-console/dynamic-plugin-sdk-internal/lib/api/internal-types';
import { Alert, Label } from '@patternfly/react-core';
import { useTranslation } from 'react-i18next';
import { WorkloadModel } from '../../models';
import { ClusterQueueKind, LocalQueueKind, WorkloadKind } from '../../types';
import { useLocalQueues, useWorkloads } from '../hooks/useMultiKueueResources';
import { t } from '../utils/common-utils';

type ClusterQueueWorkloadsTabProps = { obj: ClusterQueueKind };

const columnIds = {
  workload: 'workload',
  namespace: 'namespace',
  cluster: 'cluster',
  admitted: 'admitted',
  status: 'status',
};

const getAdmittedTime = (workload: WorkloadKind): string | undefined =>
  workload.status?.conditions?.find(
    (condition) => condition.type === 'Admitted' && condition.status === 'True',
  )?.lastTransitionTime;

const getWorkloadStatus = (workload: WorkloadKind) => {
  const hasCondition = (type: string) =>
    workload.status?.conditions?.some(
      (condition) => condition.type === type && condition.status === 'True',
    );

  if (hasCondition('Finished')) {
    return { label: t('Finished'), color: 'green' as const };
  }
  if (hasCondition('Admitted')) {
    return { label: t('Admitted'), color: 'blue' as const };
  }
  if (hasCondition('QuotaReserved')) {
    return { label: t('Quota reserved'), color: 'grey' as const };
  }
  return { label: t('Pending'), color: 'grey' as const };
};

export const getClusterQueueWorkloads = (
  workloads: WorkloadKind[],
  localQueues: LocalQueueKind[],
  clusterQueueName: string,
): WorkloadKind[] => {
  const queueNames = new Set(
    localQueues
      .filter(
        (queue) =>
          queue.spec?.clusterQueue === clusterQueueName &&
          queue.metadata.namespace,
      )
      .map((queue) => `${queue.metadata.namespace}/${queue.metadata.name}`),
  );

  return workloads.filter((workload) => {
    const admittedQueue = workload.status?.admission?.clusterQueue;
    if (admittedQueue) return admittedQueue === clusterQueueName;

    const { namespace } = workload.metadata;
    const localQueueName = workload.spec?.queueName;
    return Boolean(
      namespace &&
        localQueueName &&
        queueNames.has(`${namespace}/${localQueueName}`),
    );
  });
};

const getWorkloadRows: GetDataViewRows<WorkloadKind> = (data, columns) =>
  data.map(({ obj }) => {
    const admittedTime = getAdmittedTime(obj);
    const clusterName = obj.status?.clusterName;
    const status = getWorkloadStatus(obj);
    const cells = {
      [columnIds.workload]: {
        cell: (
          <ResourceLink
            groupVersionKind={getGroupVersionKindForModel(WorkloadModel)}
            name={obj.metadata.name}
            namespace={obj.metadata.namespace}
          />
        ),
        props: {
          ...getNameCellProps('clusterqueue-workloads'),
          modifier: 'nowrap',
        },
      },
      [columnIds.namespace]: {
        cell: obj.metadata.namespace ?? '-',
        props: { modifier: 'nowrap' },
      },
      [columnIds.cluster]: {
        cell: clusterName ? (
          <Label isCompact variant="outline" color="grey">
            {clusterName}
          </Label>
        ) : (
          '-'
        ),
        props: { modifier: 'nowrap' },
      },
      [columnIds.admitted]: {
        cell: admittedTime ? <Timestamp timestamp={admittedTime} /> : '-',
        props: { modifier: 'nowrap' },
      },
      [columnIds.status]: {
        cell: (
          <Label isCompact color={status.color}>
            {status.label}
          </Label>
        ),
        props: { modifier: 'nowrap' },
      },
    };

    return columns.map(({ id }) => ({
      id,
      cell: cells[id]?.cell,
      props: cells[id]?.props,
    }));
  });

const ClusterQueueWorkloadsTab: FC<ClusterQueueWorkloadsTabProps> = ({
  obj,
}) => {
  const { t: translate } = useTranslation('plugin__pipelines-console-plugin');
  const [workloads, workloadsLoaded, workloadsError] = useWorkloads('-');
  const [localQueues, localQueuesLoaded, localQueuesError] =
    useLocalQueues('-');

  const columns: TableColumn<WorkloadKind>[] = useMemo(
    () => [
      {
        id: columnIds.workload,
        title: translate('Workload'),
        sort: 'metadata.name',
        props: { width: 25, isStickyColumn: true, modifier: 'nowrap' },
      },
      {
        id: columnIds.namespace,
        title: translate('Namespace'),
        sort: 'metadata.namespace',
        props: { width: 15, modifier: 'nowrap' },
      },
      {
        id: columnIds.cluster,
        title: translate('Cluster'),
        sort: 'status.clusterName',
        props: { width: 20, modifier: 'nowrap' },
      },
      {
        id: columnIds.admitted,
        title: translate('Admitted'),
        props: { width: 25, modifier: 'nowrap' },
      },
      {
        id: columnIds.status,
        title: translate('Status'),
        props: { width: 15, modifier: 'nowrap' },
      },
    ],
    [translate],
  );

  const matchingWorkloads = useMemo(
    () =>
      getClusterQueueWorkloads(
        workloads ?? [],
        localQueues ?? [],
        obj.metadata.name,
      ),
    [workloads, localQueues, obj.metadata.name],
  );

  const hasWorkloads = Boolean(workloads?.length);
  const loaded =
    Boolean(workloadsLoaded || workloadsError) &&
    Boolean(
      localQueuesLoaded ||
        localQueuesError ||
        matchingWorkloads.length ||
        workloadsError,
    );

  return (
    <ListPageBody>
      {localQueuesError && (
        <Alert
          isInline
          variant="warning"
          title={t(
            'Unable to load LocalQueues; pending workloads may be missing',
          )}
        />
      )}
      {workloadsError && hasWorkloads && (
        <Alert
          isInline
          variant="warning"
          title={t('Unable to refresh workloads; showing available data')}
        />
      )}
      <ConsoleDataView<WorkloadKind>
        label={translate('Workloads')}
        columns={columns}
        data={matchingWorkloads}
        loaded={loaded}
        loadError={!hasWorkloads ? workloadsError : undefined}
        getDataViewRows={getWorkloadRows}
        hideColumnManagement
        hideNameLabelFilters
      />
    </ListPageBody>
  );
};

export default ClusterQueueWorkloadsTab;
