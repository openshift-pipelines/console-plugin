import { fireEvent, render, screen } from '@testing-library/react';
import { TektonParam, TaskKind, SelectedBuilderTask } from '../../../../types';
import ResourceSidebar from '../ResourceSidebar';

const mockFieldValue = {
  name: 'my-task',
  displayName: 'Clone source',
  taskRef: { name: 'example-task' },
  params: [],
  workspaces: [],
};
const mockSetFieldValue = jest.fn();

jest.mock('formik', () => ({
  useField: jest.fn(() => [{ value: mockFieldValue }, {}, {}]),
  useFormikContext: jest.fn(() => ({
    values: {},
    setFieldValue: mockSetFieldValue,
  })),
}));

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
  Trans: ({ children }: any) => <>{children}</>,
  getI18n: () => ({
    t: (key: string) => key,
  }),
}));

jest.mock('../ResourceSidebarHeader', () => ({
  __esModule: true,
  default: () => <div data-testid="task-sidebar-header" />,
}));

jest.mock('../ResourceSidebarName', () => ({
  __esModule: true,
  default: () => <div data-testid="task-sidebar-name" />,
}));

jest.mock('../ResourceSidebarParam', () => ({
  __esModule: true,
  default: ({ resourceParam }: { resourceParam: TektonParam }) => (
    <div data-testid={`task-sidebar-param-${resourceParam.name}`}>
      {resourceParam.name}
    </div>
  ),
}));

jest.mock('../TaskSidebarWhenExpression', () => ({
  __esModule: true,
  default: () => <div data-testid="task-sidebar-when" />,
}));

jest.mock('../ResourceSidebarWorkspace', () => ({
  __esModule: true,
  default: () => <div data-testid="task-sidebar-workspace" />,
}));

jest.mock('../ResourceSidebarResource', () => ({
  __esModule: true,
  default: () => <div data-testid="task-sidebar-resource" />,
}));

jest.mock('../../../utils/resource-link', () => ({
  ResourceLinkWithIcon: ({ name }: { name?: string }) => (
    <div data-testid="resource-link">{name}</div>
  ),
}));

jest.mock('@patternfly/react-component-groups', () => ({
  CloseButton: ({ onClick }: any) => (
    <button data-testid="close-button" onClick={onClick} />
  ),
}));

const requiredParam: TektonParam = {
  name: 'repo-url',
  type: 'string',
  description: 'The git repo URL',
};

const optionalParam: TektonParam = {
  name: 'verbose',
  type: 'string',
  description: 'Log verbosity',
  default: 'false',
};

const makeTaskResource = (params: TektonParam[]): TaskKind =>
  ({
    apiVersion: 'tekton.dev/v1',
    kind: 'Task',
    metadata: { name: 'example-task', namespace: 'default' },
    spec: {
      params,
      workspaces: [],
    },
  } as unknown as TaskKind);

const makeSelectedData = (taskResource: TaskKind): SelectedBuilderTask =>
  ({
    isFinallyTask: false,
    taskIndex: 0,
    resource: taskResource,
  } as SelectedBuilderTask);

describe('ResourceSidebar', () => {
  const defaultProps = {
    errorMap: [],
    onRemoveTask: jest.fn(),
    onRenameTask: jest.fn(),
    resourceList: [],
    workspaceList: [],
    onClose: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it.each([
    { isFinallyTask: false, field: 'formData.tasks.0.displayName' },
    { isFinallyTask: true, field: 'formData.finallyTasks.0.displayName' },
  ])('edits only the display name at $field', ({ isFinallyTask, field }) => {
    render(
      <ResourceSidebar
        {...defaultProps}
        selectedData={{
          ...makeSelectedData(makeTaskResource([requiredParam])),
          isFinallyTask,
        }}
        hideOptionalTaskParam={false}
      />,
    );

    const input = screen.getByRole('textbox', { name: 'Display name' });
    expect((input as HTMLInputElement).value).toBe('Clone source');
    fireEvent.change(input, { target: { value: 'Fetch Source' } });
    expect(mockSetFieldValue).toHaveBeenLastCalledWith(
      field,
      'Fetch Source',
      false,
    );

    const template = 'Fetch $(params.source)';
    fireEvent.change(input, { target: { value: template } });
    expect(mockSetFieldValue).toHaveBeenLastCalledWith(field, template, false);

    fireEvent.change(input, { target: { value: '   ' } });
    expect(mockSetFieldValue).toHaveBeenLastCalledWith(field, undefined, false);

    fireEvent.change(input, { target: { value: '' } });
    expect(mockSetFieldValue).toHaveBeenLastCalledWith(field, undefined, false);
    expect(defaultProps.onRenameTask).not.toHaveBeenCalled();
  });

  describe('hideOptionalTaskParam', () => {
    it('should show all params when hideOptionalTaskParam is false', () => {
      const taskResource = makeTaskResource([requiredParam, optionalParam]);
      render(
        <ResourceSidebar
          {...defaultProps}
          selectedData={makeSelectedData(taskResource)}
          hideOptionalTaskParam={false}
        />,
      );

      expect(screen.getByTestId('task-sidebar-param-repo-url')).toBeTruthy();
      expect(screen.getByTestId('task-sidebar-param-verbose')).toBeTruthy();
    });

    it('should hide optional params when hideOptionalTaskParam is true', () => {
      const taskResource = makeTaskResource([requiredParam, optionalParam]);
      render(
        <ResourceSidebar
          {...defaultProps}
          selectedData={makeSelectedData(taskResource)}
          hideOptionalTaskParam={true}
        />,
      );

      expect(screen.getByTestId('task-sidebar-param-repo-url')).toBeTruthy();
      expect(screen.queryByTestId('task-sidebar-param-verbose')).toBeNull();
    });

    it('should show warning alert when all params are optional and toggle is on', () => {
      const taskResource = makeTaskResource([optionalParam]);
      render(
        <ResourceSidebar
          {...defaultProps}
          selectedData={makeSelectedData(taskResource)}
          hideOptionalTaskParam={true}
        />,
      );

      expect(
        screen.getByText('There are no required params for this task'),
      ).toBeTruthy();
      expect(screen.queryByTestId('task-sidebar-param-verbose')).toBeNull();
    });

    it('should show all params including optional when toggle is off, even if all are optional', () => {
      const taskResource = makeTaskResource([optionalParam]);
      render(
        <ResourceSidebar
          {...defaultProps}
          selectedData={makeSelectedData(taskResource)}
          hideOptionalTaskParam={false}
        />,
      );

      expect(screen.getByTestId('task-sidebar-param-verbose')).toBeTruthy();
      expect(
        screen.queryByText('There are no required params for this task'),
      ).toBeNull();
    });

    it('should show required params and no alert when toggle is on and required params exist', () => {
      const taskResource = makeTaskResource([requiredParam, optionalParam]);
      render(
        <ResourceSidebar
          {...defaultProps}
          selectedData={makeSelectedData(taskResource)}
          hideOptionalTaskParam={true}
        />,
      );

      expect(screen.getByTestId('task-sidebar-param-repo-url')).toBeTruthy();
      expect(
        screen.queryByText('There are no required params for this task'),
      ).toBeNull();
    });

    it('should not render parameters section when task has no params', () => {
      const taskResource = makeTaskResource([]);
      render(
        <ResourceSidebar
          {...defaultProps}
          selectedData={makeSelectedData(taskResource)}
          hideOptionalTaskParam={true}
        />,
      );

      expect(screen.queryByText('Parameters')).toBeNull();
    });
  });
});
