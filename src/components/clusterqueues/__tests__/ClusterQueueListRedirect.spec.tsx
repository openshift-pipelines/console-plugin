import { render, screen } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router';
import ClusterQueueListRedirect from '../ClusterQueueListRedirect';

const CurrentLocation = () => {
  const { pathname } = useLocation();
  return <span>{pathname}</span>;
};

describe('ClusterQueueListRedirect', () => {
  it('redirects to the Pipelines ClusterQueues tab', () => {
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
