import * as React from 'react';
import { Grid, GridItem, ListItem } from '@patternfly/react-core';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom-v5-compat';
import { useTaskRuns } from '../hooks/useTaskRuns';
import { useMultiClusterProxyService } from '../hooks/useMultiClusterProxyService';
import { resourcePath } from '../utils/resource-link';
import { PipelineRunModel } from '../../models';
import { ComputedStatus, PipelineRunKind } from '../../types';
import { getPLRLogSnippet } from '../logs/pipelineRunLogSnippet';
import { pipelineRunStatus } from '../utils/pipeline-filter-reducer';
import Status from '../status/Status';
import LogSnippetBlock from '../logs/LogSnippetBlock';
import { fromNow } from '../pipelines-overview/dateTime';
import LogSnippet from '../logs/LogSnippet';
import './PipelineRunItem.scss';

type PipelineRunItemProps = {
  pipelineRun: PipelineRunKind;
};

const PipelineRunItem: React.FC<PipelineRunItemProps> = ({ pipelineRun }) => {
  const { t } = useTranslation('plugin__pipelines-console-plugin');
  const { isResourceManagedByKueue } = useMultiClusterProxyService({ managedBy: pipelineRun?.spec?.managedBy });
  const {
    metadata: { name, namespace, creationTimestamp },
    status,
  } = pipelineRun;
  const plrStatus = pipelineRunStatus(pipelineRun);
  const pipelineRunFinished =
    plrStatus !== ComputedStatus.Running &&
    plrStatus !== ComputedStatus.Pending &&
    plrStatus !== ComputedStatus.Cancelling;
  const [taskRuns] = useTaskRuns(
    pipelineRun?.metadata?.namespace,
    pipelineRun?.metadata?.name,
    {
      pipelineRunUid: pipelineRun?.metadata?.uid,
      pipelineRunFinished,
      pipelineRunManagedBy: pipelineRun?.spec?.managedBy,
    },
  );
  const path = resourcePath(PipelineRunModel, name, namespace);
  const lastUpdated = status
    ? status.completionTime || status.startTime || creationTimestamp
    : creationTimestamp;
  const logDetails = getPLRLogSnippet(pipelineRun, taskRuns);
  return (
    <ListItem className="opp-pipeline-run-item">
      <Grid hasGutter>
        <GridItem span={6}>
          <div>
            <Link to={`${path}`}>{name}</Link>
            {lastUpdated && (
              <>
                {' '}
                <span className="opp-pipeline-run-item__time pf-v6-u-text-color-subtle">
                  ({fromNow(lastUpdated)})
                </span>
              </>
            )}
          </div>
        </GridItem>
        <GridItem span={3}>
          <Status status={pipelineRunStatus(pipelineRun) || 'Pending'} />
        </GridItem>
        <GridItem span={3} className="pf-v6-u-text-align-right">
          <Link to={`${path}/logs`}>{t('View logs')}</Link>
        </GridItem>
        {logDetails && (
          <GridItem>
            <LogSnippetBlock
              logDetails={logDetails}
              namespace={namespace}
              isResourceManagedByKueue={isResourceManagedByKueue}
              pipelineRunName={name}
            >
              {(logSnippet: string) => (
                <LogSnippet
                  message={logDetails.title}
                  logSnippet={logSnippet}
                />
              )}
            </LogSnippetBlock>
          </GridItem>
        )}
      </Grid>
    </ListItem>
  );
};

export default PipelineRunItem;
