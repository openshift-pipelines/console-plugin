import type { FC } from 'react';
import { useCallback, useMemo } from 'react';
import {
  BreadcrumbItem,
  Content,
  ContentVariants,
  Flex,
  FlexItem,
} from '@patternfly/react-core';
import {
  ResourceStatus,
  useActiveNamespace,
} from '@openshift-console/dynamic-plugin-sdk';
import { LazyActionMenu } from '@openshift-console/dynamic-plugin-sdk-internal';
import { ActionMenuVariant } from '@openshift-console/dynamic-plugin-sdk-internal/lib/api/internal-types';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router';
import { ALL_NAMESPACES_KEY } from '../../consts';
import { ClusterQueueModel } from '../../models';
import { ErrorPage404 } from '../common/error';
import { getClusterQueueStatus } from '../clusterqueues/clusterQueueUtils';
import DetailsPage from '../details-page/DetailsPage';
import { useMultiClusterProxyService } from '../hooks/useMultiClusterProxyService';
import { useGetClusterQueue } from '../hooks/useMultiKueueResources';
import { getReferenceForModel } from '../pipelines-overview/utils';
import Status from '../status/Status';
import { LoadingBox } from '../status/status-box';
import { navFactory } from '../utils/horizontal-nav';
import ResourceYAMLEditorViewOnly from '../yaml-editor/ResourceYAMLEditorViewOnly';
import ClusterQueueDetails from './ClusterQueueDetails';
import ClusterQueueWorkloadsTab from './ClusterQueueWorkloadsTab';

const ClusterQueueDetailsPage: FC = () => {
  const { t } = useTranslation('plugin__pipelines-console-plugin');
  const { name } = useParams();
  const [activeNamespace] = useActiveNamespace();
  const { isHub, loaded: isHubLoaded } = useMultiClusterProxyService({});
  const [clusterQueue, clusterQueueLoaded, clusterQueueLoadError] =
    useGetClusterQueue(name, isHub);

  const customActionMenu = useCallback(
    (_kindObj, obj) => {
      const reference = getReferenceForModel(ClusterQueueModel);
      return (
        <LazyActionMenu
          context={{ [reference]: obj }}
          variant={ActionMenuVariant.DROPDOWN}
          label={t('Actions')}
        />
      );
    },
    [t],
  );

  const title = useMemo(
    () => (
      <Flex alignItems={{ default: 'alignItemsCenter' }}>
        <FlexItem>{clusterQueue?.metadata?.name}</FlexItem>
        <FlexItem>
          <ResourceStatus additionalClassNames="pf-v6-u-p-0">
            <Status status={getClusterQueueStatus(clusterQueue)} />
          </ResourceStatus>
        </FlexItem>
      </Flex>
    ),
    [clusterQueue],
  );

  if (!isHubLoaded) return <LoadingBox />;
  if (!isHub) return <ErrorPage404 />;
  if (!clusterQueueLoaded) {
    return clusterQueueLoadError ? <ErrorPage404 /> : <LoadingBox />;
  }
  if (clusterQueueLoadError || !clusterQueue) return <ErrorPage404 />;

  const clusterQueuesPath =
    activeNamespace && activeNamespace !== ALL_NAMESPACES_KEY
      ? `/pipelines/ns/${activeNamespace}/clusterqueues`
      : '/pipelines/all-namespaces/clusterqueues';

  return (
    <DetailsPage
      obj={clusterQueue}
      headTitle={name}
      title={<Content component={ContentVariants.h1}>{title}</Content>}
      model={ClusterQueueModel}
      breadcrumbs={[
        <BreadcrumbItem key="clusterqueues" component="div">
          <Link
            className="pf-v6-c-breadcrumb__link"
            data-test="breadcrumb-link"
            to={clusterQueuesPath}
          >
            {t('ClusterQueues')}
          </Link>
        </BreadcrumbItem>,
        { name: t('ClusterQueue details'), path: '' },
      ]}
      pages={[
        navFactory.details(ClusterQueueDetails),
        {
          href: 'workloads',
          name: t('Workloads'),
          component: ClusterQueueWorkloadsTab,
        },
        navFactory.editYaml(ResourceYAMLEditorViewOnly),
      ]}
      customActionMenu={customActionMenu}
    />
  );
};

export default ClusterQueueDetailsPage;
