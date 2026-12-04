import { ClusterQueueKind } from '../../types';

export const getClusterQueueCohort = (queue: ClusterQueueKind): string =>
  queue.spec?.cohortName ?? '';

export const getClusterQueueStatus = (queue?: ClusterQueueKind) => {
  const activeCondition = queue?.status?.conditions?.find(
    (condition) => condition.type === 'Active',
  );

  if (activeCondition?.status === 'True') return 'Ready';
  if (activeCondition?.status === 'False') return 'Error';
  return 'Pending';
};
