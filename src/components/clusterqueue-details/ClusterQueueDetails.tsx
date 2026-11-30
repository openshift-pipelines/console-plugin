import type { FC } from 'react';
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
import { Table, Tbody, Td, Th, Thead, Tr } from '@patternfly/react-table';
import { useTranslation } from 'react-i18next';
import { ClusterQueueKind, Resource } from '../../types';
import {
  getClusterQueueCohort,
  getClusterQueueStatus,
} from '../clusterqueues/clusterQueueUtils';
import Status from '../status/Status';

type ClusterQueueDetailsProps = {
  obj: ClusterQueueKind;
};

type ResourceQuotaRow = {
  borrowingLimit?: string;
  flavor: string;
  lendingLimit?: string;
  nominalQuota?: string;
  resource: string;
  resourceGroup: number;
};

const getResourceQuotaRows = (
  clusterQueue: ClusterQueueKind,
): ResourceQuotaRow[] =>
  (clusterQueue.spec?.resourceGroups ?? []).flatMap(
    (resourceGroup, resourceGroupIndex) =>
      (resourceGroup.flavors ?? []).flatMap((flavor) =>
        (flavor.resources ?? []).map((resource: Resource) => ({
          borrowingLimit: resource.borrowingLimit,
          flavor: flavor.name,
          lendingLimit: resource.lendingLimit,
          nominalQuota: resource.nominalQuota,
          resource: resource.name,
          resourceGroup: resourceGroupIndex,
        })),
      ),
  );

const ClusterQueueDetails: FC<ClusterQueueDetailsProps> = ({ obj }) => {
  const { t } = useTranslation('plugin__pipelines-console-plugin');
  const quotaRows = getResourceQuotaRows(obj);

  return (
    <PageSection hasBodyWrapper={false} isFilled>
      <Grid hasGutter>
        <GridItem md={6}>
          <Card isFullHeight>
            <CardTitle>{t('Details')}</CardTitle>
            <CardBody>
              <DescriptionList isHorizontal>
                <DescriptionListGroup>
                  <DescriptionListTerm>{t('Name')}</DescriptionListTerm>
                  <DescriptionListDescription>
                    {obj.metadata.name}
                  </DescriptionListDescription>
                </DescriptionListGroup>
                <DescriptionListGroup>
                  <DescriptionListTerm>{t('Cohort name')}</DescriptionListTerm>
                  <DescriptionListDescription>
                    {getClusterQueueCohort(obj) || t('None')}
                  </DescriptionListDescription>
                </DescriptionListGroup>
                <DescriptionListGroup>
                  <DescriptionListTerm>
                    {t('Queueing strategy')}
                  </DescriptionListTerm>
                  <DescriptionListDescription>
                    {obj.spec?.queueingStrategy ?? 'BestEffortFIFO'}
                  </DescriptionListDescription>
                </DescriptionListGroup>
                <DescriptionListGroup>
                  <DescriptionListTerm>{t('Status')}</DescriptionListTerm>
                  <DescriptionListDescription>
                    <Status status={getClusterQueueStatus(obj)} />
                  </DescriptionListDescription>
                </DescriptionListGroup>
              </DescriptionList>
            </CardBody>
          </Card>
        </GridItem>
        <GridItem span={12}>
          <Card>
            <CardTitle>{t('Resource quotas')}</CardTitle>
            <CardBody>
              {quotaRows.length ? (
                <Table aria-label={t('Resource quotas')} data-codemods="true">
                  <Thead>
                    <Tr>
                      <Th>{t('Resource group')}</Th>
                      <Th>{t('Flavor')}</Th>
                      <Th>{t('Resource')}</Th>
                      <Th>{t('Nominal quota')}</Th>
                      <Th>{t('Borrowing limit')}</Th>
                      <Th>{t('Lending limit')}</Th>
                    </Tr>
                  </Thead>
                  <Tbody>
                    {quotaRows.map((row) => (
                      <Tr
                        key={`${row.resourceGroup}-${row.flavor}-${row.resource}`}
                      >
                        <Td dataLabel={t('Resource group')}>
                          {row.resourceGroup}
                        </Td>
                        <Td dataLabel={t('Flavor')}>{row.flavor}</Td>
                        <Td dataLabel={t('Resource')}>{row.resource}</Td>
                        <Td dataLabel={t('Nominal quota')}>
                          {row.nominalQuota ?? '—'}
                        </Td>
                        <Td dataLabel={t('Borrowing limit')}>
                          {row.borrowingLimit ?? '—'}
                        </Td>
                        <Td dataLabel={t('Lending limit')}>
                          {row.lendingLimit ?? '—'}
                        </Td>
                      </Tr>
                    ))}
                  </Tbody>
                </Table>
              ) : (
                t('No quota set')
              )}
            </CardBody>
          </Card>
        </GridItem>
      </Grid>
    </PageSection>
  );
};

export { getResourceQuotaRows };
export default ClusterQueueDetails;
