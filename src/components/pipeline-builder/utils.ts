import {
  FirehoseResult,
  getAPIVersionForModel,
  K8sKind,
  K8sResourceKind,
} from '@openshift-console/dynamic-plugin-sdk';
import { FormikErrors } from 'formik';
import * as _ from 'lodash';
import { DEFAULT_WORKSPACE_ANNOTATION, VolumeTypes } from '../../consts';
import { PipelineModel, TaskModel } from '../../models';
import {
  PipelineKind,
  PipelineTask,
  PipelineTaskParam,
  TaskKind,
  TektonParam,
  TektonResource,
  TektonResourceGroup,
  TektonWorkspace,
} from '../../types';
import { sanitizePipelineParams } from '../pipelines-details/utils';
import { paramIsRequired } from '../start-pipeline/validation-utils';
import { t } from '../utils/common-utils';
import { getRandomChars } from '../utils/utils';
import {
  getTaskErrorString,
  STATUS_KEY_NAME_ERROR,
  TASK_FIELD_ERROR_TYPE_MAPPING,
  TaskErrorType,
} from './const';
import {
  BuilderTasksErrorGroup,
  GetErrorMessage,
  PipelineBuilderFormikStatus,
  PipelineBuilderFormValues,
  PipelineBuilderFormYamlValues,
  PipelineBuilderLoadingTask,
  PipelineBuilderTaskBase,
  PipelineBuilderTaskResources,
  Sample,
  TaskErrors,
  TaskType,
} from './types';

enum PATHS {
  alphaInputResources = 'spec.inputs.resources',
  alphaOutputResources = 'spec.outputs.resources',
  alphaParameters = 'spec.inputs.params',

  betaInputResources = 'spec.resources.inputs',
  betaOutputResources = 'spec.resources.outputs',
  betaParameters = 'spec.params',
}

const isTaskArrayErrors = (
  errors: string | string[] | TaskErrors,
): errors is TaskErrors => {
  return (
    Array.isArray(errors) && errors.some((value) => typeof value === 'object')
  );
};

export const getBuilderTasksErrorGroup = (
  formikFormErrors?: FormikErrors<PipelineBuilderFormValues>,
  status?: PipelineBuilderFormikStatus,
): BuilderTasksErrorGroup => {
  const paths = Object.keys(status?.[STATUS_KEY_NAME_ERROR] || {});
  const nameErrorString = getTaskErrorString(TaskErrorType.NAME_ERROR);
  const { formData } = paths.reduce((data, path) => {
    _.set(data, path, nameErrorString);
    return data;
  }, {} as FormikErrors<PipelineBuilderFormYamlValues>);

  const getErrorsForType = (type: TaskType): TaskErrors => {
    const formErrors = isTaskArrayErrors(formikFormErrors?.[type])
      ? formikFormErrors[type]
      : [];
    const displayNameErrors = formData?.[type];
    return _.merge([], formErrors, displayNameErrors);
  };

  return {
    tasks: getErrorsForType('tasks'),
    finally: getErrorsForType('finallyTasks'),
  };
};

export const getTopLevelErrorMessage: GetErrorMessage =
  (errors) => (taskIndex) => {
    const errorObj = errors[taskIndex] || {};
    const taskErrors = Object.values(errorObj);

    if (taskErrors.length === 0) return null;

    // Check if it's one of the known error messages
    const matchingErrorType: TaskErrorType = Object.values(TaskErrorType).find(
      (errorType: TaskErrorType) =>
        taskErrors.includes(getTaskErrorString(errorType)),
    );
    if (matchingErrorType) return getTaskErrorString(matchingErrorType);

    // Not one of the top-level known ones, is it a problem with a known area?
    const keys = Object.keys(TASK_FIELD_ERROR_TYPE_MAPPING) as TaskErrorType[];
    const mappingErrorType: TaskErrorType = keys.find((key) => {
      const properties: string[] = TASK_FIELD_ERROR_TYPE_MAPPING[key];
      return properties?.some((propertyPath) => _.get(errorObj, propertyPath));
    });
    if (!mappingErrorType) return null;

    // Problem with a known area, get the area based error for a high-level error (more specific error will be on the field)
    return getTaskErrorString(mappingErrorType);
  };

export const findTask = (
  resourceTasks: PipelineBuilderTaskResources,
  task: PipelineTask,
): TaskKind | PipelineKind => {
  const getRefName = (
    ref?: PipelineTask['taskRef'] | PipelineTask['pipelineRef'],
  ): string | null => {
    if (!ref) return null;
    if (ref.resolver === 'cluster') {
      const nameParam = ref.params?.find((param) => param.name === 'name');
      return nameParam ? nameParam.value : null;
    }
    return ref.name;
  };
  const getRefNamespace = (
    ref?: PipelineTask['taskRef'] | PipelineTask['pipelineRef'],
  ): string | null => {
    if (!ref?.resolver) return null;
    return ref.params?.find((p) => p.name === 'namespace')?.value ?? null;
  };

  if (task?.pipelineRef) {
    const {
      tasksLoaded,
      clusterResolverPipelines,
      namespacedPipelines,
      otherNamespacedPipelines,
    } = resourceTasks ?? {};
    if (!tasksLoaded || !clusterResolverPipelines || !namespacedPipelines) {
      return null;
    }

    const pipelineName = getRefName(task.pipelineRef);
    const isResolverRef = task.pipelineRef.resolver === 'cluster';
    const pipelineNamespace = isResolverRef
      ? getRefNamespace(task.pipelineRef)
      : null;

    const isMatch = (candidate: PipelineKind) => {
      if (candidate.metadata.name !== pipelineName) return false;
      if (isResolverRef)
        return candidate.metadata.namespace === pipelineNamespace;
      return true;
    };

    if (!isResolverRef) {
      return namespacedPipelines.find(isMatch);
    }

    return (
      namespacedPipelines?.find(isMatch) ||
      otherNamespacedPipelines?.find(isMatch) ||
      clusterResolverPipelines?.find(isMatch)
    );
  }

  if (task?.taskRef) {
    const {
      tasksLoaded,
      clusterResolverTasks,
      namespacedTasks,
      otherNamespacedTasks,
    } = resourceTasks ?? {};
    if (!tasksLoaded || !clusterResolverTasks || !namespacedTasks) {
      return null;
    }
    const taskName = getRefName(task.taskRef);
    const isResolverRef = task.taskRef.resolver === 'cluster';
    const taskNamespace = isResolverRef ? getRefNamespace(task.taskRef) : null;

    const isMatch = (candidate: TaskKind) => {
      if (candidate.metadata.name !== taskName) return false;
      if (isResolverRef) return candidate.metadata.namespace === taskNamespace;
      return true;
    };

    if (!isResolverRef) {
      return namespacedTasks.find(isMatch);
    }

    return (
      namespacedTasks?.find(isMatch) ||
      otherNamespacedTasks?.find(isMatch) ||
      clusterResolverTasks?.find(isMatch)
    );
  }

  if (task?.taskSpec) {
    return {
      apiVersion: getAPIVersionForModel(TaskModel),
      kind: 'EmbeddedTask',
      metadata: {
        name: t('Embedded task'),
      },
      spec: task.taskSpec,
    };
  }

  if (task?.pipelineSpec) {
    return {
      apiVersion: getAPIVersionForModel(PipelineModel),
      kind: 'EmbeddedPipeLine',
      metadata: {
        name: t('Embedded pipeline'),
      },
      spec: task.pipelineSpec,
    };
  }

  return null;
};

export const findTaskFromFormikData = (
  formikData: PipelineBuilderFormYamlValues,
  task: PipelineTask,
): TaskKind | PipelineKind => {
  const { taskResources } = formikData;
  return findTask(taskResources, task);
};

/**
 * Swaps one runAfter (relatedTaskName) for another (taskName).
 */
export const mapReplaceRelatedInOthers = <
  TaskType extends PipelineBuilderTaskBase,
>(
  taskName: string,
  relatedTaskName: string,
  iterationTask: TaskType,
): TaskType => {
  if (!iterationTask?.runAfter?.includes(relatedTaskName)) {
    return iterationTask;
  }

  const remainingRunAfters = iterationTask.runAfter.filter(
    (runAfterName) => runAfterName !== relatedTaskName,
  );

  return {
    ...iterationTask,
    runAfter: [...remainingRunAfters, taskName],
  };
};

/**
 * Finds and removes a related runAfter (taskName).
 */
export const mapRemoveRelatedInOthers = <
  TaskType extends PipelineBuilderTaskBase,
>(
  taskName: string,
  iterationTask: TaskType,
): TaskType => {
  if (!iterationTask?.runAfter?.includes(taskName)) {
    return iterationTask;
  }

  return {
    ...iterationTask,
    runAfter: iterationTask.runAfter.filter(
      (runAfterName) => runAfterName !== taskName,
    ),
  };
};

/**
 * Removes reference of a task (removalTask) in the other task (iterationTask) & combines the task
 * (removalTask) runAfters in the other task (iterationTask).
 */
export const mapStitchReplaceInOthers = <
  TaskType extends PipelineBuilderTaskBase,
>(
  removalTask: PipelineBuilderTaskBase,
  iterationTask: TaskType,
): TaskType => {
  if (!removalTask?.name) {
    return iterationTask;
  }
  if (!removalTask?.runAfter) {
    return mapRemoveRelatedInOthers<TaskType>(removalTask.name, iterationTask);
  }
  if (!iterationTask?.runAfter?.includes(removalTask.name)) {
    return iterationTask;
  }

  const updatedIterationTask = mapRemoveRelatedInOthers(
    removalTask.name,
    iterationTask,
  );
  let newRunAfter: string[] = removalTask.runAfter;
  if (updatedIterationTask.runAfter.length > 0) {
    newRunAfter = [...updatedIterationTask.runAfter, ...newRunAfter];
  }

  return {
    ...updatedIterationTask,
    runAfter: _.uniq(newRunAfter),
  };
};

/**
 * Simply add a runAfter (of newTaskName) to a task (iterationTask) on matching names (relatedTaskName).
 */
export const mapBeRelated = <TaskType extends PipelineBuilderTaskBase>(
  newTaskName: string,
  relatedTaskName: string,
  iterationTask: TaskType,
): TaskType => {
  if (iterationTask?.name !== relatedTaskName) {
    return iterationTask;
  }

  return {
    ...iterationTask,
    runAfter: [newTaskName],
  };
};

/**
 * Adds a task (taskName) to an existing runAfter (iterationTask.runAfter) if a related name
 * (relatedTaskName) is already part of the runAfter.
 */
export const mapAddRelatedToOthers = <TaskType extends PipelineBuilderTaskBase>(
  taskName: string,
  relatedTaskName: string,
  iterationTask: TaskType,
): TaskType => {
  if (!iterationTask?.runAfter?.includes(relatedTaskName)) {
    return iterationTask;
  }

  return {
    ...iterationTask,
    runAfter: [...iterationTask.runAfter, taskName],
  };
};

export const safeName = (
  reservedNames: string[],
  desiredName: string,
): string => {
  if (reservedNames.includes(desiredName)) {
    const newName = `${desiredName}-${getRandomChars(3)}`;
    if (reservedNames.includes(newName)) {
      return safeName(reservedNames, desiredName);
    }
    return newName;
  }
  return desiredName;
};

export const appendExternalResource = (
  taskResources: PipelineBuilderTaskResources,
  resource: TaskKind | PipelineKind,
  builderNamespace: string,
): PipelineBuilderTaskResources => {
  const resourceNamespace = resource.metadata?.namespace;

  const isExternal =
    !!resourceNamespace && resourceNamespace !== builderNamespace;
  if (!isExternal) {
    return taskResources;
  }

  const isSameResource = (candidate: TaskKind | PipelineKind) =>
    candidate.metadata.name === resource.metadata.name &&
    candidate.metadata.namespace === resource.metadata.namespace;

  const isPipeline = resource.kind === PipelineModel.kind;
  const listKey = isPipeline
    ? 'clusterResolverPipelines'
    : 'clusterResolverTasks';
  const existingList = taskResources[listKey] ?? [];

  if (existingList.some(isSameResource)) {
    return taskResources;
  }

  return {
    ...taskResources,
    [listKey]: [...existingList, resource],
  };
};

const isPipelineResource = (resource: TaskKind | PipelineKind): boolean =>
  resource.kind === PipelineModel.kind;

const buildPipelineTaskRef = (
  resource: TaskKind | PipelineKind,
  builderNamespace?: string,
): PipelineTask['taskRef'] | PipelineTask['pipelineRef'] => {
  const kind = resource.kind ?? TaskModel.kind;
  const clusterResolverKind = isPipelineResource(resource)
    ? 'pipeline'
    : 'task';
  const resourceNamespace = resource.metadata?.namespace;

  if (
    resourceNamespace &&
    builderNamespace &&
    resourceNamespace !== builderNamespace
  ) {
    return {
      resolver: 'cluster',
      params: [
        { name: 'kind', value: clusterResolverKind },
        { name: 'name', value: resource.metadata.name },
        { name: 'namespace', value: resourceNamespace },
      ],
    };
  }

  return {
    kind,
    name: resource.metadata.name,
  };
};

export const convertResourceToLoadingTask = (
  usedNames: string[],
  resource: TaskKind | PipelineKind,
  isFinallyTask: boolean,
  runAfter?: string[],
  builderNamespace?: string,
): PipelineBuilderLoadingTask => {
  const ref = buildPipelineTaskRef(resource, builderNamespace);
  const baseTask: PipelineBuilderLoadingTask = {
    name: safeName(usedNames, resource.metadata.name),
    runAfter: isFinallyTask ? [] : runAfter,
    resource: resource as TaskKind,
    isFinallyTask,
  };

  if (isPipelineResource(resource)) {
    return { ...baseTask, pipelineRef: ref };
  }

  return { ...baseTask, taskRef: ref };
};

export const getTaskParameters = (
  taskResource: TaskKind | PipelineKind,
): TektonParam[] => {
  return (
    _.get(taskResource, PATHS.alphaParameters) ||
    _.get(taskResource, PATHS.betaParameters) ||
    []
  );
};

export const filterOptionalTaskParams = (
  formData: PipelineBuilderFormValues,
  taskResources: PipelineBuilderTaskResources,
  hideOptionalTaskParams: boolean,
): PipelineBuilderFormValues => {
  if (!hideOptionalTaskParams) {
    return formData;
  }
  const filterTask = (task: PipelineTask): PipelineTask => {
    const taskResource = findTask(taskResources, task);
    if (!taskResource || !taskResource.spec?.params?.length) {
      return task;
    }
    const taskParamNamesFromTaskResource = taskResource.spec.params
      .filter(paramIsRequired)
      .map((param) => param.name);

    const paramsForTask = task.params.filter((param) =>
      taskParamNamesFromTaskResource.includes(param.name),
    );

    return { ...task, params: paramsForTask };
  };

  return {
    ...formData,
    tasks: formData.tasks.map(filterTask),
    finallyTasks: formData.finallyTasks.map(filterTask),
  };
};
export const convertResourceToTask = (
  usedNames: string[],
  resource: TaskKind | PipelineKind,
  runAfter?: string[],
  namespace?: string,
): PipelineTask => {
  const ref = buildPipelineTaskRef(resource, namespace);
  const baseTask: PipelineTask = {
    name: safeName(usedNames, resource.metadata.name),
    runAfter,
    params: getTaskParameters(resource).map(
      (param: TektonParam): PipelineTaskParam => ({
        name: param.name,
        value: param.default,
      }),
    ),
  };

  if (isPipelineResource(resource)) {
    return { ...baseTask, pipelineRef: ref };
  }

  return { ...baseTask, taskRef: ref };
};

const removeListRunAfters = (
  task: PipelineTask,
  listIds: string[],
): PipelineTask => {
  if (task?.runAfter && listIds.length > 0) {
    // Trim out any runAfters pointing at list nodes
    const runAfter = (task.runAfter || []).filter(
      (runAfterName) => !listIds.includes(runAfterName),
    );

    return {
      ...task,
      runAfter,
    };
  }

  return task;
};

export const removeEmptyFormFields = (task: PipelineTask): PipelineTask => {
  let trimmedTask = task;
  // Since we can submit, this param has a default; check for empty values and remove
  if (task.params?.length > 0) {
    const params = task.params?.filter((param) => !!param.value);
    trimmedTask = { ...trimmedTask, params };
  }
  // Drop input/output resources which are not linked to an (optional) resource.
  if (
    task.resources?.inputs?.length > 0 ||
    task.resources?.outputs?.length > 0
  ) {
    const inputs = task.resources?.inputs?.filter(
      (resource) => resource.resource,
    );
    const outputs = task.resources?.outputs?.filter(
      (resource) => resource.resource,
    );
    trimmedTask = {
      ...trimmedTask,
      resources: { ...trimmedTask.resources, inputs, outputs },
    };
  }
  // Drop workspaces which are not linked to an (optional) workspace.
  if (task.workspaces?.length > 0) {
    const workspaces = task.workspaces?.filter(
      (workspace) => workspace.workspace,
    );
    trimmedTask = { ...trimmedTask, workspaces };
  }
  return trimmedTask;
};

export const convertBuilderFormToPipeline = (
  formValues: PipelineBuilderFormValues,
  namespace: string,
  existingPipeline?: PipelineKind,
): PipelineKind => {
  const {
    name,
    params,
    workspaces,
    tasks,
    listTasks,
    finallyTasks,
    ...others
  } = formValues;
  const listIds = listTasks.map((listTask) => listTask.name);
  // Strip remaining builder-only properties
  const unhandledSpec = _.omit(others, 'finallyListTasks', 'loadingTasks');
  let defaultWorkSpaceAnnotation = {};
  if (workspaces.length > 0) {
    defaultWorkSpaceAnnotation = workspaces.reduce(
      (acc: Record<string, Array<object>>, workspace: TektonWorkspace) => {
        if (workspace.type && workspace.claimName) {
          const defaultClaim = {
            type: workspace.type,
            name: workspace.claimName,
          };
          if (acc[workspace.name]) {
            acc[workspace.name].push(defaultClaim);
          } else {
            acc[workspace.name] = [defaultClaim];
          }
        }
        return acc;
      },
      {},
    );
  } else {
    defaultWorkSpaceAnnotation = parseDefaultWorkspaceAnnotation(
      existingPipeline?.metadata?.annotations,
    );
  }
  const pipelineYAML = {
    ...existingPipeline,
    apiVersion: getAPIVersionForModel(PipelineModel),
    kind: PipelineModel.kind,
    metadata: {
      ...existingPipeline?.metadata,
      name: existingPipeline?.metadata?.name
        ? existingPipeline?.metadata?.name
        : name,
      namespace,
      annotations: {
        ...existingPipeline?.metadata?.annotations,
        [DEFAULT_WORKSPACE_ANNOTATION]: JSON.stringify(
          defaultWorkSpaceAnnotation,
        ),
      },
    },
    spec: {
      ...existingPipeline?.spec,
      ...unhandledSpec,
      params: sanitizePipelineParams(
        params.length > 0 ? params : existingPipeline?.spec?.params ?? [],
      ),
      workspaces:
        workspaces.length > 0
          ? workspaces.map((workspace) =>
              _.omit(workspace, 'type', 'claimName'),
            )
          : existingPipeline?.spec?.workspaces ?? [],
      tasks:
        tasks.length > 0
          ? tasks
          : existingPipeline?.spec?.tasks ??
            [].map(
              (task) =>
                task &&
                removeEmptyFormFields(removeListRunAfters(task, listIds)),
            ),
      finally: finallyTasks,
    },
  };
  return pipelineYAML;
};

export const convertPipelineToBuilderForm = (
  pipeline: PipelineKind,
): PipelineBuilderFormValues => {
  if (!pipeline) return null;

  const {
    metadata: { name, annotations = {} },
    spec: {
      params = [],
      workspaces = [],
      tasks = [],
      finally: finallyTasks = [],
    },
  } = pipeline;

  const defaultWorkspaceMap: Record<
    string,
    { type?: string; name?: string }[]
  > = parseDefaultWorkspaceAnnotation(annotations);

  return {
    name,
    params,
    workspaces: workspaces.map((workspace) => ({
      ...workspace,
      optional: !!workspace.optional, // Formik fails to understand "undefined boolean" checkbox values
      ...extractWorkspaceDefaults(defaultWorkspaceMap, workspace),
    })),
    tasks,
    listTasks: [],
    loadingTasks: [],
    finallyTasks,
    finallyListTasks: [],
  };
};

export const hasEmptyString = (arr: string[]) => _.find(arr, _.isEmpty) === '';

export const isFieldValid = (
  value: string | string[],
  dirty: boolean,
  emptyIsInvalid: boolean,
) =>
  dirty && emptyIsInvalid
    ? _.isArray(value)
      ? !hasEmptyString(value)
      : !_.isEmpty(value)
    : true;

export const getTaskResources = (
  taskResource: TaskKind,
): TektonResourceGroup<TektonResource> => {
  const inputs =
    _.get(taskResource, PATHS.alphaInputResources) ||
    _.get(taskResource, PATHS.betaInputResources);
  const outputs =
    _.get(taskResource, PATHS.alphaOutputResources) ||
    _.get(taskResource, PATHS.betaOutputResources);

  if (inputs || outputs) {
    return {
      inputs,
      outputs,
    };
  }

  return {};
};

export const getResourceSidebarSamples = (
  kindObj: K8sKind,
  yamlSamplesList: FirehoseResult,
) => {
  const yamlSamplesData = !_.isEmpty(yamlSamplesList)
    ? _.filter(
        yamlSamplesList.data,
        (sample: K8sResourceKind) =>
          sample.spec.targetResource.apiVersion ===
            getAPIVersionForModel(kindObj) &&
          sample.spec.targetResource.kind === kindObj.kind,
      )
    : [];
  const existingSamples = [];
  const extensionSamples = !_.isEmpty(yamlSamplesData)
    ? yamlSamplesData.map((sample: K8sResourceKind) => {
        return {
          id: sample.metadata.uid,
          ...sample.spec,
        };
      })
    : [];

  const allSamples = [...existingSamples, ...extensionSamples];

  // For the time being, `snippets` are a superset of `samples`
  const snippets = allSamples.filter((sample: Sample) => sample.snippet);
  const samples = allSamples.filter((sample: Sample) => !sample.snippet);

  return { snippets, samples };
};

export const parseDefaultWorkspaceAnnotation = (
  annotations: Record<string, string>,
): Record<string, { type?: string; name?: string }[]> => {
  let defaultWorkspaceMap: Record<string, { type?: string; name?: string }[]> =
    {};
  try {
    if (annotations && annotations[DEFAULT_WORKSPACE_ANNOTATION]) {
      const raw = annotations[DEFAULT_WORKSPACE_ANNOTATION];
      defaultWorkspaceMap = JSON.parse(raw);
    }
  } catch (e) {
    console.warn(
      `Invalid default workspace annotation - ${DEFAULT_WORKSPACE_ANNOTATION}`,
      e,
    );
  }
  return defaultWorkspaceMap;
};

export const extractWorkspaceDefaults = (
  defaultWorkspaceMap: Record<string, { type?: string; name?: string }[]>,
  workspace: TektonWorkspace,
): Record<string, string> => {
  return {
    type:
      defaultWorkspaceMap[workspace.name]?.[0]
        ?.type /* Explicitly taking out first element from workspace as the current UI only support one default value*/ ??
      workspace.type ??
      VolumeTypes.PVC,
    claimName:
      defaultWorkspaceMap[workspace.name]?.[0]?.name ??
      workspace.claimName /* Explicitly taking out first element from workspace as the current UI only support one default value*/,
  };
};
