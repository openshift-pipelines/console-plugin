import type { FC } from 'react';
import { useEffect } from 'react';
import { Content, FormSection } from '@patternfly/react-core';
import {
  getGroupVersionKindForModel,
  useK8sWatchResource,
} from '@openshift-console/dynamic-plugin-sdk';
import { useFormikContext } from 'formik';
import { useTranslation } from 'react-i18next';
import { ResourceFlavorModel } from '../../models';
import type { ResourceFlavorKind } from '../../types/kueue';
import type { ClusterQueueFormData } from './clusterQueueAdapter';
import FormSelectField from '../common/FormSelectField';
import InputField from '../pipelines-details/multi-column-field/InputField';
import RadioGroupField from '../pipeline-builder/RadioGroupField';

import './ClusterQueueFields.scss';

type ClusterQueueFieldsProps = {
  isEdit?: boolean;
  queueingStrategies: string[];
};

const ClusterQueueFields: FC<ClusterQueueFieldsProps> = ({
  isEdit = false,
  queueingStrategies,
}) => {
  const { t } = useTranslation('plugin__pipelines-console-plugin');
  const { setFieldValue, values } = useFormikContext<ClusterQueueFormData>();
  const [flavors, flavorsLoaded] = useK8sWatchResource<ResourceFlavorKind[]>({
    groupVersionKind: getGroupVersionKindForModel(ResourceFlavorModel),
    isList: true,
  });

  // Preselect the first flavor once the list arrives
  const firstFlavor = flavors?.[0]?.metadata?.name;
  useEffect(() => {
    if (firstFlavor && !values.resourceFlavor) {
      setFieldValue('resourceFlavor', firstFlavor);
    }
  }, [firstFlavor, setFieldValue, values.resourceFlavor]);

  const strategyCopy: Record<string, { label: string; description: string }> = {
    BestEffortFIFO: {
      label: t('Best effort FIFO'),
      description: t(
        'Try the oldest workload first, but move on to ones that fit when it cannot be admitted. Keeps the cluster busy at the cost of strict ordering.',
      ),
    },
    StrictFIFO: {
      label: t('Strict FIFO'),
      description: t(
        'Admit strictly in priority then arrival order. A workload that does not fit blocks everything behind it.',
      ),
    },
  };

  const flavorOptions = firstFlavor
    ? flavors.map(({ metadata }) => ({
        label: metadata.name,
        value: metadata.name,
      }))
    : [
        {
          label: flavorsLoaded
            ? t('No resource flavors found')
            : t('Loading resource flavors...'),
          value: '',
          isPlaceholder: true,
        },
      ];

  return (
    <>
      <InputField
        helpText={t(
          'Must be a valid Kubernetes resource name (up to 253 characters; lowercase alphanumeric, dots and dashes; start and end with alphanumeric characters). ClusterQueues are cluster-scoped, so the name must be unique across the cluster.',
        )}
        isDisabled={isEdit}
        label={t('Name')}
        name="name"
        placeholder={t('e.g. fleet-shared-cq')}
        required
      />
      <InputField
        helpText={t(
          'ClusterQueues sharing a cohort can borrow each other’s unused quota. Naming a cohort here creates it – there is nothing to set up first. Leave empty to keep this quota private.',
        )}
        label={t('Cohort')}
        name="cohortName"
        placeholder={t('e.g. platform')}
      />
      <div className="pipelines-cluster-queue-fields__strategy">
        <RadioGroupField
          label={t('Queueing strategy')}
          name="queueingStrategy"
          options={queueingStrategies.map((value) => ({
            value,
            label: strategyCopy[value]?.label ?? value,
            children: strategyCopy[value] && (
              <Content component="small">
                {strategyCopy[value].description}
              </Content>
            ),
          }))}
          required
        />
      </div>

      <FormSection
        title={t('Nominal quota')}
        titleElement="h3"
        className="pipelines-cluster-queue-fields__quota-section"
      >
        <Content component="p">
          {t(
            'Define the resource quota per hardware flavor. Each flavor corresponds to a ResourceFlavor object that describes specific node hardware.',
          )}
        </Content>
        <FormSelectField
          isDisabled={!flavorsLoaded}
          label={t('Resource flavor')}
          name="resourceFlavor"
          options={flavorOptions}
          required
        />
        <InputField
          helpText={t(
            'Concurrent PipelineRuns allowed to execute in parallel on a given cluster. At least 1 is needed.',
          )}
          label={t('PipelineRuns')}
          name="nominalQuota"
          required
        />
      </FormSection>
    </>
  );
};

export default ClusterQueueFields;
