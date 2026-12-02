import type { FC } from 'react';
import { Navigate } from 'react-router';

const ClusterQueueListRedirect: FC = () => (
  <Navigate replace to="/pipelines/all-namespaces/clusterqueues" />
);

export default ClusterQueueListRedirect;
