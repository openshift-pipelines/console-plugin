import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router';
import {
  BreadcrumbItem,
  Content,
  ContentVariants,
  Flex,
  FlexItem,
} from '@patternfly/react-core';
import { ResourceStatus } from '@openshift-console/dynamic-plugin-sdk';
import { LazyActionMenu } from '@openshift-console/dynamic-plugin-sdk-internal';
import { ActionMenuVariant } from '@openshift-console/dynamic-plugin-sdk-internal/lib/api/internal-types';
import { LocalQueueModel } from '../../models';
import DetailsPage from '../details-page/DetailsPage';
import { ErrorPage404 } from '../common/error';
import { useGetLocalQueue } from '../hooks/useMultiKueueResources';
import { getReferenceForModel } from '../pipelines-overview/utils';
import { LoadingBox } from '../status/status-box';
import Status from '../status/Status';
import { navFactory } from '../utils/horizontal-nav';
import LocalQueueDetails from './LocalQueueDetails';
import { getLocalQueueStatus } from '../localqueues/utils';
import { useMultiClusterProxyService } from '../hooks/useMultiClusterProxyService';
import ResourceYAMLEditorViewOnly from '../yaml-editor/ResourceYAMLEditorViewOnly';

const LocalQueueDetailsPage = () => {
  const { t } = useTranslation('plugin__pipelines-console-plugin');
  const { name, ns: namespace } = useParams();
  const { isHub, loaded: isHubLoaded } = useMultiClusterProxyService({});
  const [localQueue, localQueueLoaded, loadError] = useGetLocalQueue(
    name,
    namespace,
    isHub,
  );

  const customActionMenu = useCallback(
    (_kindObj, obj) => {
      const reference = getReferenceForModel(LocalQueueModel);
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

  if (!isHubLoaded) return <LoadingBox />;
  if (!isHub) return <ErrorPage404 />;
  if (!localQueueLoaded) {
    return loadError ? <ErrorPage404 /> : <LoadingBox />;
  }
  if (!localQueue?.metadata?.name) {
    return <ErrorPage404 />;
  }

  return (
    <DetailsPage
      obj={localQueue}
      headTitle={name}
      model={LocalQueueModel}
      title={
        <Content component={ContentVariants.h1}>
          <Flex
            alignItems={{ default: 'alignItemsCenter' }}
            spaceItems={{ default: 'spaceItemsSm' }}
          >
            <FlexItem>{localQueue.metadata.name}</FlexItem>
            <FlexItem>
              <ResourceStatus additionalClassNames="pf-v6-u-p-0">
                <Status status={getLocalQueueStatus(localQueue)} />
              </ResourceStatus>
            </FlexItem>
          </Flex>
        </Content>
      }
      breadcrumbs={[
        <BreadcrumbItem key="pipelines-link" component="div">
          <Link
            data-test="breadcrumb-link"
            className="pf-v6-c-breadcrumb__link"
            to={`/pipelines/ns/${namespace}/localqueues`}
          >
            {t('LocalQueues')}
          </Link>
        </BreadcrumbItem>,
        {
          path: '',
          name: t('LocalQueue Details'),
        },
      ]}
      pages={[
        navFactory.details(LocalQueueDetails),
        navFactory.editYaml(ResourceYAMLEditorViewOnly),
      ]}
      customActionMenu={customActionMenu}
    />
  );
};

export default LocalQueueDetailsPage;
