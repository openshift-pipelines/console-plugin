import { FC } from 'react';
import { Navigate } from 'react-router';
import { ALL_NAMESPACES_KEY } from '../../consts';
import { useActiveNamespace } from '@openshift-console/dynamic-plugin-sdk';

const LocalQueueListRedirect: FC = () => {
  const [activeNamespace] = useActiveNamespace();
  return (
    <Navigate
      replace
      to={
        activeNamespace === ALL_NAMESPACES_KEY
          ? '/pipelines/all-namespaces/localqueues'
          : `/pipelines/ns/${activeNamespace}/localqueues`
      }
    />
  );
};

export default LocalQueueListRedirect;
