import { renderHook } from '@testing-library/react';
import { PipelineWithLatest } from '../../types';
import { usePipelineActionsProvider } from '../pipeline-actions-provider';

// The start-pipeline modal graph (formik, yup, many PatternFly dynamic
// modules) must not be part of this module's static graph: if it fails to
// load, the Console cannot resolve the `$codeRef` for this hook and calls the
// unresolved loader instead (TypeError: useValue is not a function or its
// return value is not iterable).
jest.mock('../../components/start-pipeline', () => {
  throw new Error('start-pipeline must only be loaded lazily, from a cta');
});

jest.mock('@openshift-console/dynamic-plugin-sdk', () => ({
  k8sCreate: jest.fn(),
  useAccessReview: () => [true, false],
  useAnnotationsModal: () => jest.fn(),
  useDeleteModal: () => jest.fn(),
  useLabelsModal: () => jest.fn(),
  useOverlay: () => jest.fn(),
}));

jest.mock('react-router', () => ({
  useNavigate: () => jest.fn(),
}));

jest.mock('../../components/modals/error-modal', () => ({
  useErrorModal: () => jest.fn(),
}));

jest.mock('../../components/hooks/hooks', () => ({
  useGetActiveUser: () => 'test-user',
}));

const mockTemplateNames = jest.fn<string[], []>(() => []);
jest.mock('../../components/utils/triggers', () => ({
  usePipelineTriggerTemplateNames: () => mockTemplateNames(),
}));

const pipeline = (latestRun?: unknown): PipelineWithLatest =>
  ({
    apiVersion: 'tekton.dev/v1',
    kind: 'Pipeline',
    metadata: { name: 'test-pipeline', namespace: 'test-ns' },
    spec: {},
    ...(latestRun ? { latestRun } : {}),
  } as PipelineWithLatest);

describe('usePipelineActionsProvider', () => {
  beforeEach(() => {
    mockTemplateNames.mockReturnValue([]);
  });

  it('resolves to loaded actions without loading the start-pipeline modals', () => {
    const { result } = renderHook(() => usePipelineActionsProvider(pipeline()));
    const [actions, loaded, error] = result.current;

    expect(loaded).toBe(true);
    expect(error).toBeUndefined();
    expect(actions.map((a) => a.id)).toEqual([
      'start-pipeline',
      'start-last-run',
      'add-trigger',
      'remove-trigger',
      'edit-pipeline',
      'edit-labels',
      'edit-annotations',
      'delete',
    ]);
  });

  it('disables Start last run when the pipeline has no latest run', () => {
    const { result } = renderHook(() => usePipelineActionsProvider(pipeline()));
    const startLastRun = result.current[0].find(
      (a) => a.id === 'start-last-run',
    );

    expect(startLastRun.disabled).toBe(true);
    expect(startLastRun.disabledTooltip).toBe('No latest run available');
  });

  it('enables Start last run when a latest run exists', () => {
    const { result } = renderHook(() =>
      usePipelineActionsProvider(
        pipeline({
          apiVersion: 'tekton.dev/v1',
          kind: 'PipelineRun',
          metadata: { name: 'test-pipeline-abcde', namespace: 'test-ns' },
          spec: {},
        }),
      ),
    );
    const startLastRun = result.current[0].find(
      (a) => a.id === 'start-last-run',
    );

    expect(startLastRun.disabled).toBe(false);
  });

  it('disables Remove Trigger when the pipeline has no triggers', () => {
    mockTemplateNames.mockReturnValue([]);
    const { result } = renderHook(() => usePipelineActionsProvider(pipeline()));
    const removeTrigger = result.current[0].find(
      (a) => a.id === 'remove-trigger',
    );

    expect(removeTrigger.disabled).toBe(true);
    expect(removeTrigger.disabledTooltip).toBe('No triggers to remove');
  });
});
