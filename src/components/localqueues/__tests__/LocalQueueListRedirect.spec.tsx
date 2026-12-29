import { useActiveNamespace } from '@openshift-console/dynamic-plugin-sdk';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, useLocation, useNavigationType } from 'react-router';
import { ALL_NAMESPACES_KEY } from '../../../consts';
import LocalQueueListRedirect from '../LocalQueueListRedirect';

jest.mock('@openshift-console/dynamic-plugin-sdk', () => ({
  useActiveNamespace: jest.fn(),
}));

const useActiveNamespaceMock = useActiveNamespace as jest.Mock;

const CurrentLocation = () => {
  const { pathname } = useLocation();
  const navigationType = useNavigationType();
  return (
    <>
      <span data-testid="pathname">{pathname}</span>
      <span data-testid="navigation-type">{navigationType}</span>
    </>
  );
};

const renderRedirect = () =>
  render(
    <MemoryRouter
      initialEntries={[
        '/k8s/ns/cicd-platform/kueue.x-k8s.io~v1beta2~LocalQueue',
      ]}
    >
      <LocalQueueListRedirect />
      <CurrentLocation />
    </MemoryRouter>,
  );

describe('LocalQueueListRedirect', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('redirects to the LocalQueues tab of the active namespace', () => {
    useActiveNamespaceMock.mockReturnValue(['cicd-platform', jest.fn()]);

    renderRedirect();

    expect(screen.getByTestId('pathname').textContent).toBe(
      '/pipelines/ns/cicd-platform/localqueues',
    );
  });

  it('redirects to the all-namespaces LocalQueues tab when all projects are selected', () => {
    useActiveNamespaceMock.mockReturnValue([ALL_NAMESPACES_KEY, jest.fn()]);

    renderRedirect();

    expect(screen.getByTestId('pathname').textContent).toBe(
      '/pipelines/all-namespaces/localqueues',
    );
  });

  it('replaces the history entry so the back button does not re-enter the redirect', () => {
    useActiveNamespaceMock.mockReturnValue(['cicd-platform', jest.fn()]);

    renderRedirect();

    expect(screen.getByTestId('navigation-type').textContent).toBe('REPLACE');
  });

  it('does not change the active namespace while redirecting', () => {
    const setActiveNamespace = jest.fn();
    useActiveNamespaceMock.mockReturnValue([
      'cicd-platform',
      setActiveNamespace,
    ]);

    renderRedirect();

    expect(setActiveNamespace).not.toHaveBeenCalled();
  });
});
