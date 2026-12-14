import { renderHook, waitFor } from '@testing-library/react';
import { ApprovalTaskKind, ApproverStatusResponse } from '../../types';
import { useApprovalTaskActionsProvider } from '../approvalTask-actions-provider';

// The approval modal graph (formik, several PatternFly dynamic modules) must
// not be part of this module's static graph: if it fails to load, the Console
// cannot resolve the `$codeRef` for this hook and calls the unresolved loader
// instead (TypeError: useValue is not a function or its return value is not
// iterable).
jest.mock('../../components/approval-tasks/modal', () => {
  throw new Error('approval modal must only be loaded lazily, from a cta');
});

jest.mock('@openshift-console/dynamic-plugin-sdk', () => ({
  useAccessReview: () => [true, false],
  useOverlay: () => jest.fn(),
}));

jest.mock('../../components/modals/error-modal', () => ({
  useErrorModal: () => jest.fn(),
}));

jest.mock('../../components/hooks/hooks', () => ({
  useActiveUserWithUpdate: () => ({
    currentUser: { username: 'approver-1', groups: [] },
    updateUserInfo: jest.fn(),
  }),
}));

jest.mock('../../components/utils/approval-group-utils', () => ({
  isUserAuthorizedForApproval: jest.fn().mockResolvedValue(true),
}));

const approvalTask = (
  state = ApproverStatusResponse.Pending,
): ApprovalTaskKind =>
  ({
    apiVersion: 'openshift-pipelines.org/v1alpha1',
    kind: 'ApprovalTask',
    metadata: { name: 'test-approval', namespace: 'test-ns', labels: {} },
    spec: { approvers: [{ name: 'approver-1' }] },
    status: { state },
  } as unknown as ApprovalTaskKind);

describe('useApprovalTaskActionsProvider', () => {
  it('resolves to loaded actions without loading the approval modal', async () => {
    const { result } = renderHook(() =>
      useApprovalTaskActionsProvider(approvalTask()),
    );

    await waitFor(() => expect(result.current[1]).toBe(true));

    const [actions, , error] = result.current;
    expect(error).toBeUndefined();
    expect(actions.map((a) => a.id)).toEqual([
      'approve-approvaltask',
      'reject-approvaltask',
    ]);
    expect(actions.every((a) => a.disabled === false)).toBe(true);
  });

  it('disables both actions when the ApprovalTask is no longer pending', async () => {
    const { result } = renderHook(() =>
      useApprovalTaskActionsProvider(
        approvalTask(ApproverStatusResponse.Timedout),
      ),
    );

    await waitFor(() => expect(result.current[1]).toBe(true));

    expect(result.current[0].every((a) => a.disabled)).toBe(true);
    expect(result.current[0][0].disabledTooltip).toBe(
      'PipelineRun has timed out',
    );
  });
});
