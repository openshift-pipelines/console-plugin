import { useActiveNamespace } from '@openshift-console/dynamic-plugin-sdk';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router';
import { ALL_NAMESPACES_KEY } from '../../../consts';
import ClusterQueueListRedirect from '../ClusterQueueListRedirect';

jest.mock('@openshift-console/dynamic-plugin-sdk', () => ({
  useActiveNamespace: jest.fn(),
}));

const useActiveNamespaceMock = useActiveNamespace as jest.Mock;

const CurrentLocation = () => {
  const { pathname } = useLocation();
  return <span>{pathname}</span>;
};

describe('ClusterQueueListRedirect', () => {
  it('redirects to the ClusterQueues tab in the active namespace', () => {
    useActiveNamespaceMock.mockReturnValue(['test-namespace']);

    render(
      <MemoryRouter
        initialEntries={['/k8s/cluster/kueue.x-k8s.io~v1beta2~ClusterQueue']}
      >
        <ClusterQueueListRedirect />
        <CurrentLocation />
      </MemoryRouter>,
    );

    expect(
      screen.getByText('/pipelines/ns/test-namespace/clusterqueues'),
    ).toBeTruthy();
  });

  it('redirects to All Projects when it is active', () => {
    useActiveNamespaceMock.mockReturnValue([ALL_NAMESPACES_KEY]);

    render(
      <MemoryRouter
        initialEntries={['/k8s/cluster/kueue.x-k8s.io~v1beta2~ClusterQueue']}
      >
        <ClusterQueueListRedirect />
        <CurrentLocation />
      </MemoryRouter>,
    );

    expect(
      screen.getByText('/pipelines/all-namespaces/clusterqueues'),
    ).toBeTruthy();
  });
});
