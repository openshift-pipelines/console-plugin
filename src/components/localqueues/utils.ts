import { LocalQueueKind } from '../../types';

export const getLastUpdatedTimestamp = (queue: LocalQueueKind): string => {
  let lastUpdatedTimestamp = queue.metadata.creationTimestamp ?? '';

  queue.metadata.managedFields?.forEach(({ time }) => {
    if (time && time > lastUpdatedTimestamp) {
      lastUpdatedTimestamp = time;
    }
  });

  return lastUpdatedTimestamp;
};

export const getLocalQueueStatus = (queue?: LocalQueueKind): string => {
  const activeCondition = queue?.status?.conditions?.find(
    (condition) => condition.type === 'Active',
  );

  if (activeCondition?.status === 'True') return 'Ready';
  if (activeCondition?.status === 'False') return 'Error';
  return 'Pending';
};
