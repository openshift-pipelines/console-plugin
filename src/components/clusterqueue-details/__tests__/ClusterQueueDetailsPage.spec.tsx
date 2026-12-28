import { render, screen } from '@testing-library/react';
import { useActiveNamespace } from '@openshift-console/dynamic-plugin-sdk';
import { useParams } from 'react-router';
import { ALL_NAMESPACES_KEY } from '../../../consts';
import { ClusterQueueKind } from '../../../types';
import { ErrorPage404 } from '../../common/error';
import { useMultiClusterProxyService } from '../../hooks/useMultiClusterProxyService';
import { useGetClusterQueue } from '../../hooks/useMultiKueueResources';
import ClusterQueueDetailsPage from '../ClusterQueueDetailsPage';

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
  useActiveNamespace: jest.fn(),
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
  useGetClusterQueue: jest.fn(),
}));

jest.mock('../../details-page/DetailsPage', () => ({
  __esModule: true,
  default: ({
    breadcrumbs,
    children,
    customActionMenu,
    obj,
    pages,
    title,
  }: any) => (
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
      {pages[0].component({ obj })}
      {children}
    </div>
  ),
}));

const useParamsMock = useParams as jest.Mock;
const useActiveNamespaceMock = useActiveNamespace as jest.Mock;
const useMultiClusterProxyServiceMock =
  useMultiClusterProxyService as jest.Mock;
const useGetClusterQueueMock = useGetClusterQueue as jest.Mock;
const errorPage404Mock = ErrorPage404 as jest.Mock;

const clusterQueue: ClusterQueueKind = {
  metadata: { name: 'shared-cq' },
  status: { conditions: [{ type: 'Active', status: 'True' }] },
};

describe('ClusterQueueDetailsPage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useParamsMock.mockReturnValue({ name: 'shared-cq' });
    useActiveNamespaceMock.mockReturnValue(['anksinha']);
  });

  it('waits for hub detection before rendering or watching the ClusterQueue', () => {
    useMultiClusterProxyServiceMock.mockReturnValue({
      isHub: false,
      loaded: false,
    });
    useGetClusterQueueMock.mockReturnValue([undefined, false, undefined]);

    render(<ClusterQueueDetailsPage />);

    expect(screen.getByTestId('loading')).toBeTruthy();
    expect(useGetClusterQueueMock).toHaveBeenCalledWith('shared-cq', false);
  });

  it('shows not found and does not enable the ClusterQueue watch on a spoke', () => {
    useMultiClusterProxyServiceMock.mockReturnValue({
      isHub: false,
      loaded: true,
    });
    useGetClusterQueueMock.mockReturnValue([undefined, false, undefined]);

    render(<ClusterQueueDetailsPage />);

    expect(screen.getByTestId('not-found')).toBeTruthy();
    expect(useGetClusterQueueMock).toHaveBeenCalledWith('shared-cq', false);
  });

  it('renders the custom page and enables the named watch on a hub', () => {
    useMultiClusterProxyServiceMock.mockReturnValue({
      isHub: true,
      loaded: true,
    });
    useGetClusterQueueMock.mockReturnValue([clusterQueue, true, undefined]);

    render(<ClusterQueueDetailsPage />);

    expect(screen.getByTestId('details-page')).toBeTruthy();
    expect(screen.getAllByText('shared-cq')).toHaveLength(2);
    expect(screen.getByText('ClusterQueues')).toBeTruthy();
    expect(
      screen.getByRole('link', { name: 'ClusterQueues' }).getAttribute('href'),
    ).toBe('/pipelines/ns/anksinha/clusterqueues');
    expect(screen.getByText('ClusterQueue details')).toBeTruthy();
    expect(screen.getByText('Actions')).toBeTruthy();
    expect(screen.getAllByText('Ready')).toHaveLength(2);
    expect(screen.getByTestId('tab-details')).toBeTruthy();
    expect(screen.getByTestId('tab-workloads')).toBeTruthy();
    expect(screen.getByTestId('tab-yaml')).toBeTruthy();
    expect(useGetClusterQueueMock).toHaveBeenCalledWith('shared-cq', true);
  });

  it('returns to the all-projects ClusterQueues list when all projects is selected', () => {
    useActiveNamespaceMock.mockReturnValue([ALL_NAMESPACES_KEY]);
    useMultiClusterProxyServiceMock.mockReturnValue({
      isHub: true,
      loaded: true,
    });
    useGetClusterQueueMock.mockReturnValue([clusterQueue, true, undefined]);

    render(<ClusterQueueDetailsPage />);

    expect(
      screen.getByRole('link', { name: 'ClusterQueues' }).getAttribute('href'),
    ).toBe('/pipelines/all-namespaces/clusterqueues');
  });

  it('shows not found when the ClusterQueue cannot be loaded', () => {
    useMultiClusterProxyServiceMock.mockReturnValue({
      isHub: true,
      loaded: true,
    });
    useGetClusterQueueMock.mockReturnValue([
      undefined,
      true,
      new Error('Not found'),
    ]);

    render(<ClusterQueueDetailsPage />);

    expect(errorPage404Mock).toHaveBeenCalled();
  });
});
