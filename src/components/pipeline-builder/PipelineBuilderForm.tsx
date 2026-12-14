import type { FC } from 'react';
import { useState, useRef, useCallback, useMemo } from 'react';
import {
  Drawer,
  DrawerContent,
  DrawerContentBody,
  DrawerPanelContent,
  PageSection,
} from '@patternfly/react-core';
import { FormikProps } from 'formik';
import * as _ from 'lodash';
import { useTranslation } from 'react-i18next';
import { PIPELINE_NAMESPACE } from '../../consts';
import { PipelineModel } from '../../models';
import {
  PipelineKind,
  PipelineTask,
  SelectedBuilderTask,
  TaskKind,
} from '../../types';
import { STATUS_KEY_NAME_ERROR, UpdateOperationType } from './const';
import { sanitizeToForm, sanitizeToYaml } from './form-switcher-validation';
import {
  useExplicitPipelineTaskTouch,
  useFormikFetchAndSaveTasks,
} from './hooks';
import RemoveTaskModal from './modals';
import PipelineBuilderFormEditor from './PipelineBuilderFormEditor';
import PipelineBuilderHeader from './PipelineBuilderHeader';
import ResourceSidebar from './resource-sidebar/ResourceSidebar';
import {
  CleanupResults,
  PipelineBuilderTaskGroup,
  UpdateOperationRenameTaskData,
  PipelineBuilderFormikValues,
  TaskType,
  TaskSearchCallback,
  EditorType,
} from './types';
import { applyChange } from './update-utils';
import { appendExternalResource, filterOptionalTaskParams } from './utils';

import CodeEditorField from './CodeEditorField';
import FormFooter from '../pipelines-details/multi-column-field/FormFooter';
import { FlexForm, FormBody } from './form-utils';
import SyncedEditorField from './SyncedEditorField';
import PipelineQuickSearch from '../task-quicksearch/PipelineQuickSearch';
import { useOverlay } from '@openshift-console/dynamic-plugin-sdk';
import './PipelineBuilderForm.scss';

type PipelineBuilderFormProps = FormikProps<PipelineBuilderFormikValues> & {
  existingPipeline: PipelineKind;
  namespace: string;
};

const PipelineBuilderForm: FC<PipelineBuilderFormProps> = (props) => {
  const { t } = useTranslation('plugin__pipelines-console-plugin');
  const launchOverlay = useOverlay();
  const [selectedTask, setSelectedTask] = useState<SelectedBuilderTask>(null);
  const selectedTaskRef = useRef<SelectedBuilderTask>(null);
  selectedTaskRef.current = selectedTask;
  const contentRef = useRef<HTMLDivElement>(null);
  const [hideOptionalTaskParam, setHideOptionalTaskParam] =
    useState<boolean>(false);
  const {
    existingPipeline,
    status,
    isSubmitting,
    dirty,
    handleReset,
    handleSubmit,
    errors,
    namespace,
    setFieldValue,
    values: { editorType, formData, taskResources },
    validateForm,
  } = props;

  const otherNamespaces = useMemo(() => {
    const taskNamespaces = new Set<string>();
    const pipelineNamespaces = new Set<string>();

    const alltasks = [
      ...(formData?.tasks ?? []),
      ...(formData?.finallyTasks ?? []),
    ];

    alltasks.forEach((task) => {
      const ref = task?.taskRef ?? task?.pipelineRef;

      if (ref?.resolver !== 'cluster') {
        return;
      }
      const refNamespace = ref.params?.find(
        (p) => p.name === 'namespace',
      )?.value;

      /* ignoring current ns and PIPELINE_NAMESPACE  */
      if (
        !refNamespace ||
        refNamespace === namespace ||
        refNamespace === PIPELINE_NAMESPACE
      ) {
        return;
      }

      /* the cluster resolver defaults an omitted kind to `task` */
      const refKind =
        ref.params?.find((p) => p.name === 'kind')?.value?.toLowerCase() ||
        'task';

      if (refKind === 'pipeline') {
        pipelineNamespaces.add(refNamespace);
      } else {
        taskNamespaces.add(refNamespace);
      }
    });

    return {
      tasks: [...taskNamespaces],
      pipelines: [...pipelineNamespaces],
    };
  }, [formData?.tasks, formData?.finallyTasks, namespace]);

  useFormikFetchAndSaveTasks(namespace, validateForm, { otherNamespaces });

  useExplicitPipelineTaskTouch();

  const statusRef = useRef(status);
  const [menuOpen, setMenuOpen] = useState<boolean>(false);
  const savedCallback = useRef(() => {});

  statusRef.current = status;

  const resetSelectedTask = (): void => {
    setSelectedTask(null);
    selectedTaskRef.current = null;
  };
  const onTaskSearch: TaskSearchCallback = (callback: () => void): void => {
    setMenuOpen(true);
    resetSelectedTask();
    savedCallback.current = callback;
  };
  const onTaskSelection = (
    task: PipelineTask,
    resource: TaskKind | PipelineKind,
    isFinallyTask: boolean,
  ) => {
    const builderNodes = isFinallyTask ? formData.finallyTasks : formData.tasks;
    setSelectedTask({
      isFinallyTask,
      taskIndex: builderNodes.findIndex(({ name }) => name === task.name),
      resource,
    });
  };

  const updateTasks = (changes: CleanupResults): void => {
    const { tasks, listTasks, finallyTasks, finallyListTasks, loadingTasks } =
      changes;
    setFieldValue('formData', {
      ...formData,
      tasks,
      listTasks,
      loadingTasks,
      finallyTasks,
      finallyListTasks,
    });
  };

  const nodeType: TaskType = selectedTask?.isFinallyTask
    ? 'finallyTasks'
    : 'tasks';
  const selectedId = formData[nodeType][selectedTask?.taskIndex]?.name;
  const selectedIds = selectedId ? [selectedId] : [];

  const taskGroup: PipelineBuilderTaskGroup = {
    tasks: formData.tasks,
    listTasks: formData.listTasks,
    loadingTasks: formData.loadingTasks,
    highlightedIds: selectedIds,
    finallyTasks: formData.finallyTasks,
    finallyListTasks: formData.finallyListTasks,
  };

  const onUpdateTasks = (updatedTaskGroup, op) => {
    const changes = applyChange(updatedTaskGroup, op, namespace);
    const resource = (op.data as any)?.resource;
    if (resource) {
      const updatedTaskResources = appendExternalResource(
        taskResources,
        resource,
        namespace,
      );
      setFieldValue('taskResources', updatedTaskResources, false);
    }
    updateTasks(changes);
  };

  const closeSidebarAndHandleReset = useCallback(() => {
    resetSelectedTask();
    handleReset();
  }, [handleReset]);

  const LAST_VIEWED_EDITOR_TYPE_USERSETTING_KEY =
    'pipeline.pipelineBuilderForm.editor.lastView';

  const displayYaml = useMemo(
    () =>
      hideOptionalTaskParam
        ? sanitizeToYaml(
            filterOptionalTaskParams(
              formData,
              taskResources,
              hideOptionalTaskParam,
            ),
            namespace,
            existingPipeline,
          )
        : undefined,
    [
      hideOptionalTaskParam,
      formData,
      taskResources,
      namespace,
      existingPipeline,
    ],
  );

  const formEditor = (
    <PipelineBuilderFormEditor
      hasExistingPipeline={!!existingPipeline}
      taskGroup={taskGroup}
      taskResources={taskResources}
      onTaskSelection={onTaskSelection}
      onTaskSearch={onTaskSearch}
      onUpdateTasks={onUpdateTasks}
    />
  );

  const yamlEditor = (
    <CodeEditorField
      name="yamlData"
      model={PipelineModel}
      showSamples={!existingPipeline}
      onSave={handleSubmit}
      hideOptionalTaskParam={hideOptionalTaskParam}
      displayValue={displayYaml}
    />
  );

  const closeRef = useCallback(() => {
    if (!!contentRef.current && !!selectedTask) {
      const currentSelection: SelectedBuilderTask = selectedTaskRef.current;
      setTimeout(() => {
        if (
          currentSelection?.taskIndex === selectedTaskRef.current?.taskIndex &&
          currentSelection?.isFinallyTask ===
            selectedTaskRef.current?.isFinallyTask
        ) {
          // Clicked on itself or on a non-node
          setSelectedTask(null);
        }
      }, 0); // let the click logic flow through
    }
  }, [selectedTask]);

  const handleRemoveTask = useCallback(
    async (taskName: string) => {
      setSelectedTask(null);
      updateTasks(
        applyChange(
          taskGroup,
          { type: UpdateOperationType.REMOVE_TASK, data: { taskName } },
          namespace,
        ),
      );
    },
    [namespace, taskGroup, updateTasks],
  );

  return (
    <Drawer isExpanded={!!selectedTask} position="right">
      <DrawerContent
        panelContent={
          selectedTask ? (
            <DrawerPanelContent>
              <ResourceSidebar
                key={
                  selectedTask?.resource?.metadata?.name +
                  selectedTask?.taskIndex +
                  String(selectedTask?.isFinallyTask)
                }
                onClose={() => setSelectedTask(null)}
                resourceList={formData.resources || []}
                workspaceList={formData.workspaces || []}
                errorMap={status?.tasks || {}}
                onRenameTask={(data: UpdateOperationRenameTaskData) => {
                  updateTasks(
                    applyChange(
                      taskGroup,
                      {
                        type: UpdateOperationType.RENAME_TASK,
                        data,
                      },
                      namespace,
                    ),
                  );
                }}
                onRemoveTask={(taskName: string) => {
                  launchOverlay(RemoveTaskModal, {
                    taskName,
                    onRemove: () => handleRemoveTask(taskName),
                  });
                }}
                selectedData={selectedTask}
                hideOptionalTaskParam={hideOptionalTaskParam}
              />
            </DrawerPanelContent>
          ) : null
        }
      >
        <DrawerContentBody onClick={closeRef}>
          <div
            className="opp-pipeline-builder pipelines-ocs-quick-search-modal__no-backdrop"
            ref={contentRef}
          >
            <PipelineBuilderHeader />
            <FlexForm
              className="opp-pipeline-builder-form"
              onSubmit={handleSubmit}
            >
              <PageSection hasBodyWrapper={false} isFilled>
                <FormBody
                  flexLayout
                  disablePaneBody
                  className="opp-pipeline-builder-form"
                >
                  <PipelineQuickSearch
                    namespace={namespace}
                    viewContainer={contentRef.current}
                    isOpen={menuOpen}
                    callback={savedCallback.current}
                    setIsOpen={(open) => setMenuOpen(open)}
                    onUpdateTasks={onUpdateTasks}
                    taskGroup={taskGroup}
                    pipelines={taskResources.namespacedPipelines}
                    pipelinesLoaded={taskResources.tasksLoaded}
                  />
                  <SyncedEditorField
                    noMargin
                    name="editorType"
                    formContext={{
                      name: 'formData',
                      editor: formEditor,
                      label: t('Pipeline builder'),
                      sanitizeTo: (yamlPipeline: PipelineKind) =>
                        sanitizeToForm(formData, yamlPipeline),
                    }}
                    yamlContext={{
                      name: 'yamlData',
                      editor: yamlEditor,
                      sanitizeTo: () =>
                        sanitizeToYaml(formData, namespace, existingPipeline),
                    }}
                    lastViewUserSettingKey={
                      LAST_VIEWED_EDITOR_TYPE_USERSETTING_KEY
                    }
                    hideOptionalTaskParam={hideOptionalTaskParam}
                    setHideOptionalTaskParam={setHideOptionalTaskParam}
                  />
                </FormBody>
              </PageSection>
              <FormFooter
                handleReset={closeSidebarAndHandleReset}
                errorMessage={status?.submitError}
                isSubmitting={isSubmitting}
                submitLabel={existingPipeline ? t('Save') : t('Create')}
                disableSubmit={
                  editorType === EditorType.YAML
                    ? !dirty || !_.isEmpty(errors) || !!status?.submitError
                    : !dirty ||
                      !_.isEmpty(errors) ||
                      !_.isEmpty(status?.tasks) ||
                      !_.isEmpty(status?.[STATUS_KEY_NAME_ERROR]) ||
                      formData.tasks.length === 0 ||
                      formData.loadingTasks.length > 0
                }
                resetLabel={t('Cancel')}
                sticky
              />
            </FlexForm>
          </div>
        </DrawerContentBody>
      </DrawerContent>
    </Drawer>
  );
};

export default PipelineBuilderForm;
