import { FC } from 'react';
import { Navigate } from 'react-router';
import { ALL_NAMESPACES_KEY } from '../../consts';
import { useActiveNamespace } from '@openshift-console/dynamic-plugin-sdk';

const ClusterQueueListRedirect: FC = () => {
  const [activeNamespace] = useActiveNamespace();
  return (
    <Navigate
      replace
      to={
        activeNamespace === ALL_NAMESPACES_KEY
          ? '/pipelines/all-namespaces/clusterqueues'
          : `/pipelines/ns/${activeNamespace}/clusterqueues`
      }
    />
  );
};

export default ClusterQueueListRedirect;
