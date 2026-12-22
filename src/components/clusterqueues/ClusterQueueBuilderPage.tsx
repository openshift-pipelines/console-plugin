import type { FC } from 'react';
import { useCallback } from 'react';
import {
  getGroupVersionKindForModel,
  k8sCreate,
  k8sUpdate,
  useK8sWatchResource,
} from '@openshift-console/dynamic-plugin-sdk';
import { Alert, PageSection } from '@patternfly/react-core';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router';
import { ClusterQueueModel } from '../../models';
import type { ClusterQueueKind } from '../../types/kueue';
import { getReferenceForModel } from '../pipelines-overview/utils';
import { useResourceSchemaProperty } from '../resource-schema';
import { LoadingBox } from '../status/status-box';
import { SyncedResourceEditor } from '../synced-resource-editor';
import ClusterQueueFields from './ClusterQueueFields';
import {
  clusterQueueAdapter,
  DEFAULT_QUEUEING_STRATEGIES,
  initialClusterQueueResource,
} from './clusterQueueAdapter';
import { clusterQueueValidationSchema } from './validation-utils';

const ClusterQueueBuilderPage: FC = () => {
  const { t } = useTranslation('plugin__pipelines-console-plugin');
  const navigate = useNavigate();
  const { clusterQueueName } = useParams<{ clusterQueueName?: string }>();
  const isEdit = Boolean(clusterQueueName);

  const strategyProperty = useResourceSchemaProperty(
    ClusterQueueModel,
    'spec.queueingStrategy',
  );
  const queueingStrategies = strategyProperty?.enum?.length
    ? strategyProperty.enum
    : DEFAULT_QUEUEING_STRATEGIES;

  const [existingResource, loaded, loadError] =
    useK8sWatchResource<ClusterQueueKind>(
      clusterQueueName
        ? {
            groupVersionKind: getGroupVersionKindForModel(ClusterQueueModel),
            name: clusterQueueName,
          }
        : null,
    );

  const onSubmit = useCallback(
    (resource: ClusterQueueKind) => {
      const request = isEdit
        ? k8sUpdate({
            model: ClusterQueueModel,
            data: resource,
            name: clusterQueueName,
          })
        : k8sCreate({ model: ClusterQueueModel, data: resource });

      return request.then(() =>
        navigate(
          `/k8s/cluster/${getReferenceForModel(ClusterQueueModel)}/${
            resource.metadata.name
          }`,
        ),
      );
    },
    [clusterQueueName, isEdit, navigate],
  );

  if (isEdit && loadError) {
    return (
      <PageSection hasBodyWrapper={false}>
        <Alert
          isInline
          title={t('Unable to load ClusterQueue')}
          variant="danger"
        />
      </PageSection>
    );
  }

  if (isEdit && (!loaded || !existingResource)) return <LoadingBox />;

  return (
    <SyncedResourceEditor
      adapter={clusterQueueAdapter}
      initialResource={isEdit ? existingResource : initialClusterQueueResource}
      isCreate={!isEdit}
      onCancel={() => navigate(-1)}
      onSubmit={onSubmit}
      submitLabel={isEdit ? t('Save') : t('Create')}
      title={isEdit ? t('Edit ClusterQueue') : t('Create ClusterQueue')}
      validationSchema={clusterQueueValidationSchema(t, queueingStrategies)}
    >
      <ClusterQueueFields
        isEdit={isEdit}
        queueingStrategies={queueingStrategies}
      />
    </SyncedResourceEditor>
  );
};

export default ClusterQueueBuilderPage;
