import type { FC, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Card,
  CardBody,
  CardTitle,
  DescriptionList,
  DescriptionListDescription,
  DescriptionListGroup,
  DescriptionListTerm,
  Grid,
  GridItem,
  PageSection,
} from '@patternfly/react-core';
import {
  getGroupVersionKindForModel,
  ResourceLink,
  Timestamp,
} from '@openshift-console/dynamic-plugin-sdk';
import { ClusterQueueModel } from '../../models';
import { LocalQueueKind } from '../../types';
import { getLastUpdatedTimestamp } from '../localqueues/utils';

type LocalQueueDetailsProps = {
  obj: LocalQueueKind;
};

const DetailRow: FC<{ label: string; children: ReactNode }> = ({
  label,
  children,
}) => (
  <DescriptionListGroup>
    <DescriptionListTerm>{label}</DescriptionListTerm>
    <DescriptionListDescription>{children}</DescriptionListDescription>
  </DescriptionListGroup>
);

const LocalQueueDetails: FC<LocalQueueDetailsProps> = ({ obj }) => {
  const { t } = useTranslation('plugin__pipelines-console-plugin');
  const clusterQueueName = obj.spec?.clusterQueue;
  const admitted = obj.status?.admittedWorkloads ?? 0;
  const pending = obj.status?.pendingWorkloads ?? 0;
  const lastUpdated = getLastUpdatedTimestamp(obj);

  return (
    <PageSection
      hasBodyWrapper={false}
      isFilled
      className="pipelines-console-plugin-localqueue-details"
      data-test="local-queue-details"
    >
      <Grid hasGutter>
        <GridItem md={6}>
          <Card>
            <CardTitle>{t('Details')}</CardTitle>
            <CardBody>
              <DescriptionList isHorizontal isCompact aria-label={t('Details')}>
                <DetailRow label={t('Name')}>{obj.metadata?.name}</DetailRow>
                <DetailRow label={t('Namespace')}>
                  {obj.metadata?.namespace ? (
                    <ResourceLink
                      kind="Namespace"
                      name={obj.metadata.namespace}
                    />
                  ) : (
                    '-'
                  )}
                </DetailRow>
                <DetailRow label={t('ClusterQueue')}>
                  {clusterQueueName ? (
                    <ResourceLink
                      groupVersionKind={getGroupVersionKindForModel(
                        ClusterQueueModel,
                      )}
                      name={clusterQueueName}
                    />
                  ) : (
                    '-'
                  )}
                </DetailRow>
                <DetailRow label={t('Last Updated')}>
                  {lastUpdated ? <Timestamp timestamp={lastUpdated} /> : '-'}
                </DetailRow>
              </DescriptionList>
            </CardBody>
          </Card>
        </GridItem>
        <GridItem md={6}>
          <Card data-test="local-queue-workload-summary">
            <CardTitle>{t('Workloads')}</CardTitle>
            <CardBody>
              <DescriptionList
                isHorizontal
                isCompact
                aria-label={t('Workloads')}
              >
                <DetailRow label={t('Admitted')}>{admitted}</DetailRow>
                <DetailRow label={t('Pending')}>{pending}</DetailRow>
              </DescriptionList>
            </CardBody>
          </Card>
        </GridItem>
      </Grid>
    </PageSection>
  );
};

export default LocalQueueDetails;
