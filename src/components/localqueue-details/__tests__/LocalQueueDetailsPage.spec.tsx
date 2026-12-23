import { ResourceYAMLEditor } from '@openshift-console/dynamic-plugin-sdk';
import { render, screen } from '@testing-library/react';
import { useParams } from 'react-router';
import { LocalQueueKind } from '../../../types';
import { ErrorPage404 } from '../../common/error';
import { useMultiClusterProxyService } from '../../hooks/useMultiClusterProxyService';
import { useGetLocalQueue } from '../../hooks/useMultiKueueResources';
import LocalQueueDetailsPage from '../LocalQueueDetailsPage';

jest.mock('react-i18next', () => ({
  getI18n: () => ({ t: (key: string) => key }),
  useTranslation: () => ({ t: (key: string) => key }),
}));

jest.mock('react-router', () => ({
  Link: ({ children, to }: { children: React.ReactNode; to: string }) => (
    <a href={to}>{children}</a>
  ),
  useParams: jest.fn(),
}));

jest.mock('@openshift-console/dynamic-plugin-sdk', () => ({
  ResourceStatus: ({ children }: { children: React.ReactNode }) => (
    <>{children}</>
  ),
  ResourceYAMLEditor: jest.fn(() => <div data-testid="yaml-editor" />),
}));

jest.mock('@openshift-console/dynamic-plugin-sdk-internal', () => ({
  LazyActionMenu: ({ label }: { label: string }) => <span>{label}</span>,
}));

jest.mock('../../common/error', () => ({
  ErrorPage404: jest.fn(() => <div data-testid="not-found" />),
}));

jest.mock('../../status/status-box', () => ({
  LoadingBox: () => <div data-testid="loading" />,
}));

jest.mock('../../status/Status', () => ({
  __esModule: true,
  default: ({ status }: { status: string }) => <span>{status}</span>,
}));

jest.mock('../../hooks/useMultiClusterProxyService', () => ({
  useMultiClusterProxyService: jest.fn(),
}));

jest.mock('../../hooks/useMultiKueueResources', () => ({
  useGetLocalQueue: jest.fn(),
}));

jest.mock('../LocalQueueDetails', () => ({
  __esModule: true,
  default: ({ obj }: { obj: LocalQueueKind }) => (
    <div data-testid="details-tab">{obj?.metadata?.name}</div>
  ),
}));

jest.mock('../../details-page/DetailsPage', () => ({
  __esModule: true,
  default: ({ breadcrumbs, customActionMenu, obj, pages, title }: any) => (
    <div data-testid="details-page">
      {title}
      {breadcrumbs[0]}
      <span>{breadcrumbs[1].name}</span>
      {customActionMenu({}, obj)}
      {pages.map((page) => (
        <span key={page.href} data-testid={`tab-${page.href || 'details'}`}>
          {page.name}
        </span>
      ))}
      {pages.map((page) => (
        <div key={`content-${page.href || 'details'}`}>
          {page.component({ obj })}
        </div>
      ))}
    </div>
  ),
}));

const useParamsMock = useParams as jest.Mock;
const useMultiClusterProxyServiceMock =
  useMultiClusterProxyService as jest.Mock;
const useGetLocalQueueMock = useGetLocalQueue as jest.Mock;
const resourceYAMLEditorMock = ResourceYAMLEditor as jest.Mock;
const errorPage404Mock = ErrorPage404 as jest.Mock;

const localQueue: LocalQueueKind = {
  apiVersion: 'kueue.x-k8s.io/v1beta2',
  kind: 'LocalQueue',
  metadata: { name: 'ci-builds-fast', namespace: 'cicd-platform' },
  spec: { clusterQueue: 'fleet-shared-cq' },
  status: {
    admittedWorkloads: 3,
    pendingWorkloads: 1,
    conditions: [{ type: 'Active', status: 'True' }],
  },
};

describe('LocalQueueDetailsPage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useParamsMock.mockReturnValue({
      name: 'ci-builds-fast',
      ns: 'cicd-platform',
    });
  });

  it('waits for hub detection before rendering or watching the LocalQueue', () => {
    useMultiClusterProxyServiceMock.mockReturnValue({
      isHub: false,
      loaded: false,
    });
    useGetLocalQueueMock.mockReturnValue([undefined, false, undefined]);

    render(<LocalQueueDetailsPage />);

    expect(screen.getByTestId('loading')).toBeTruthy();
    expect(useGetLocalQueueMock).toHaveBeenCalledWith(
      'ci-builds-fast',
      'cicd-platform',
      false,
    );
  });

  it('shows not found and does not enable the LocalQueue watch on a spoke', () => {
    useMultiClusterProxyServiceMock.mockReturnValue({
      isHub: false,
      loaded: true,
    });
    useGetLocalQueueMock.mockReturnValue([undefined, false, undefined]);

    render(<LocalQueueDetailsPage />);

    expect(screen.getByTestId('not-found')).toBeTruthy();
    expect(useGetLocalQueueMock).toHaveBeenCalledWith(
      'ci-builds-fast',
      'cicd-platform',
      false,
    );
  });

  it('renders the Details and YAML tabs on a hub', () => {
    useMultiClusterProxyServiceMock.mockReturnValue({
      isHub: true,
      loaded: true,
    });
    useGetLocalQueueMock.mockReturnValue([localQueue, true, undefined]);

    render(<LocalQueueDetailsPage />);

    expect(screen.getByTestId('details-page')).toBeTruthy();
    expect(screen.getByTestId('tab-details')).toBeTruthy();
    expect(screen.getByTestId('tab-yaml')).toBeTruthy();
    expect(screen.getByText('Details')).toBeTruthy();
    expect(screen.getByText('YAML')).toBeTruthy();
    expect(screen.getByText('Actions')).toBeTruthy();
    expect(screen.getByText('Ready')).toBeTruthy();
    expect(useGetLocalQueueMock).toHaveBeenCalledWith(
      'ci-builds-fast',
      'cicd-platform',
      true,
    );
  });

  it('renders the complete LocalQueue in a read-only YAML editor', () => {
    useMultiClusterProxyServiceMock.mockReturnValue({
      isHub: true,
      loaded: true,
    });
    useGetLocalQueueMock.mockReturnValue([localQueue, true, undefined]);

    render(<LocalQueueDetailsPage />);

    expect(screen.getByTestId('yaml-editor')).toBeTruthy();

    const editorProps = resourceYAMLEditorMock.mock.calls[0][0];
    expect(editorProps.initialResource).toBe(localQueue);
    expect(editorProps.readOnly).toBe(true);
    expect(editorProps.onSave).toBeUndefined();
  });

  it('links the breadcrumb back to the LocalQueues tab of the same namespace', () => {
    useMultiClusterProxyServiceMock.mockReturnValue({
      isHub: true,
      loaded: true,
    });
    useGetLocalQueueMock.mockReturnValue([localQueue, true, undefined]);

    render(<LocalQueueDetailsPage />);

    const breadcrumbLink = screen.getByRole('link', { name: 'LocalQueues' });
    expect(breadcrumbLink.getAttribute('href')).toBe(
      '/pipelines/ns/cicd-platform/localqueues',
    );
    expect(screen.getByText('LocalQueue Details')).toBeTruthy();
  });

  it('shows not found when the LocalQueue cannot be loaded', () => {
    useMultiClusterProxyServiceMock.mockReturnValue({
      isHub: true,
      loaded: true,
    });
    useGetLocalQueueMock.mockReturnValue([
      undefined,
      true,
      new Error('Not found'),
    ]);

    render(<LocalQueueDetailsPage />);

    expect(errorPage404Mock).toHaveBeenCalled();
  });
});
