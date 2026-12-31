import type { FC } from 'react';
import { useTranslation } from 'react-i18next';
import {
  K8sResourceKind,
  ListPageBody,
} from '@openshift-console/dynamic-plugin-sdk';
import { ConsoleDataView } from '@openshift-console/dynamic-plugin-sdk-internal';
import { EmptyState, EmptyStateBody } from '@patternfly/react-core';
import { PipelineRunKind } from '../../types';
import usePipelineRunsColumns from '../pipelineRuns-list/usePipelineRunsColumns';
import { getPipelineRunsListDataViewRows } from '../pipelineRuns-list/PipelineRunsRow';
import { useGetActiveUser } from '../hooks/hooks';
import {
  useChildPipelineRunReferences,
  useChildPipelineRuns,
} from '../hooks/useChildPipelineRuns';
import { DataViewFilterToolbar } from '../common/DataViewFilterToolbar';
import { useDataViewFilter } from '../hooks/useDataViewFilter';

import '../multi-tab-list/MultiTabListPage.scss';
import '../styles/common.scss';

type PipelineRunChildPipelineRunsListProps = {
  ns?: string;
  obj?: K8sResourceKind;
};

const PipelineRunChildPipelineRunsList: FC<
  PipelineRunChildPipelineRunsListProps
> = ({ obj }) => {
  const { t } = useTranslation('plugin__pipelines-console-plugin');
  const pipelineRun = obj as PipelineRunKind;
  const namespace = pipelineRun?.metadata?.namespace;
  const childPipelineRunRefs = useChildPipelineRunReferences(pipelineRun);
  const [childPipelineRuns, allLoaded] = useChildPipelineRuns(
    namespace,
    pipelineRun?.metadata?.name,
    childPipelineRunRefs,
    { depth: 1 },
  );
  const currentUser = useGetActiveUser();

  const {
    filterValues,
    onFilterChange,
    onClearAll,
    filteredData,
    updatedCheckboxFilters,
    selectedCluster,
    onSelectCluster,
    workloads,
  } = useDataViewFilter<PipelineRunKind>({
    data: childPipelineRuns || [],
    options: {
      resourceType: 'PipelineRun',
      defaultDataSourceValues: ['cluster-data'],
      namespace,
    },
  });
  // undefined is passsed due to RepositoryPLRs not being applicable for child pipeline runs
  const columns = usePipelineRunsColumns(namespace, undefined, workloads);

  if (!childPipelineRunRefs?.length) {
    return (
      <EmptyState>
        <EmptyStateBody>{t('No child pipeline runs found')}</EmptyStateBody>
      </EmptyState>
    );
  }

  return (
    <ListPageBody>
      <div className="pipelines-console-plugin-list-view">
        <DataViewFilterToolbar
          resourceType="PipelineRun"
          filterValues={filterValues}
          onFilterChange={onFilterChange}
          onClearAll={onClearAll}
          checkboxFilters={updatedCheckboxFilters}
          clusterFilter={{
            selected: selectedCluster,
            onSelect: onSelectCluster,
          }}
        />
        <ConsoleDataView<PipelineRunKind>
          label={t('PipelineRuns')}
          columns={columns}
          data={filteredData}
          loaded={allLoaded}
          getDataViewRows={getPipelineRunsListDataViewRows}
          customRowData={{ currentUser, workloads }}
          hideColumnManagement
          hideNameLabelFilters
        />
      </div>
    </ListPageBody>
  );
};

export default PipelineRunChildPipelineRunsList;
