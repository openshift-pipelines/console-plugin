import type { FC } from 'react';
import { useEffect, useMemo } from 'react';
import { LogViewer } from '@patternfly/react-log-viewer';
import { HttpError } from '@openshift-console/dynamic-plugin-sdk/lib/utils/error/http-error';
import { TaskRunKind } from '../../types';
import { TektonResourceLabel } from '../../consts';
import { Loading } from '../Loading';
import { Alert, Banner, Flex, FlexItem } from '@patternfly/react-core';
import './TektonTaskRunLog.scss';
import '../pipelineRuns-details/PipelineRunLogs.scss';
import { useTranslation } from 'react-i18next';
import { processCarriageReturns, resetAnsiStatePerLine } from './logs-utils';

type TektonTaskRunLogProps = {
  taskRun?: TaskRunKind;
  setCurrentLogsGetter: (getter: () => string) => void;
  trResults: string | null;
  trLoaded: boolean;
  trError: unknown;
};

export const TektonTaskRunLog: FC<TektonTaskRunLogProps> = ({
  taskRun,
  setCurrentLogsGetter,
  trResults,
  trLoaded,
  trError,
}) => {
  const { t } = useTranslation('plugin__pipelines-console-plugin');

  const taskName =
    taskRun?.metadata?.labels?.[TektonResourceLabel.pipelineTask] || '-';
  useEffect(() => {
    setCurrentLogsGetter(() => formattedResults);
  }, [setCurrentLogsGetter, trResults]);

  // Format trResults to include taskName
  const formattedResults = useMemo(() => {
    if (!trResults) return '';
    const formattedTaskName = `${taskName.toUpperCase()}`;

    return resetAnsiStatePerLine(
      processCarriageReturns(`${formattedTaskName}\n${trResults}\n\n`),
    );
  }, [trResults, taskName]);
  const lastRowIndex = trResults ? formattedResults.split('\n').length : 0;
  const errorMessage =
    (trError as HttpError)?.code === 404 || (trError as HttpError)?.code === 500
      ? t('Unable to access log for {{taskName}} task', { taskName })
      : t('An error occurred while retrieving the requested logs.');

  return (
    <Flex
      className="pf-v6-u-h-100 pf-v6-u-w-100"
      direction={{ default: 'column' }}
    >
      {!!trError && (
        <FlexItem>
          <Alert
            variant="danger"
            isInline
            className="pf-v6-u-my-md"
            title={errorMessage}
          />
        </FlexItem>
      )}
      <FlexItem flex={{ default: 'flex_4' }} className="pf-v6-u-min-height">
        <div
          data-test-id="tr-logs-task-container"
          className="pf-v6-u-h-100 pf-v6-u-w-100"
        >
          <LogViewer
            useAnsiClasses={true}
            header={
              <Banner className="pf-v6-l-flex pf-v6-l-gap-md">
                <span
                  data-test-id="logs-taskName"
                  className="pf-v6-u-font-size-md"
                >
                  {taskName}
                </span>
                {!trLoaded && !trError ? (
                  <span data-test-id="loading-indicator">
                    <Loading isInline={true} />
                  </span>
                ) : null}
              </Banner>
            }
            hasLineNumbers={false}
            isTextWrapped={false}
            data={trError ? errorMessage : !trLoaded ? '' : formattedResults}
            height="100%"
            scrollToRow={lastRowIndex}
            theme="dark"
          />
        </div>
      </FlexItem>
    </Flex>
  );
};
