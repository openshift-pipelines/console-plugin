import { ResourceYAMLEditor } from '@openshift-console/dynamic-plugin-sdk';
import { render, screen } from '@testing-library/react';
import { ClusterQueueKind } from '../../../types';
import ClusterQueueYAMLTab from '../ClusterQueueYAMLTab';

jest.mock('@openshift-console/dynamic-plugin-sdk', () => ({
  ResourceYAMLEditor: jest.fn(() => <div data-testid="yaml-editor" />),
}));

const resourceYAMLEditorMock = ResourceYAMLEditor as jest.Mock;

const clusterQueue: ClusterQueueKind = {
  apiVersion: 'kueue.x-k8s.io/v1beta2',
  kind: 'ClusterQueue',
  metadata: {
    name: 'fleet-shared-cq',
    annotations: { 'pipelines.openshift.io/cohort-name': 'platform' },
  },
  spec: {
    cohortName: 'platform',
    queueingStrategy: 'BestEffortFIFO',
    resourceGroups: [
      {
        coveredResources: ['cpu', 'memory'],
        flavors: [
          {
            name: 'default-flavor',
            resources: [{ name: 'cpu', nominalQuota: '64' }],
          },
        ],
      },
    ],
  },
  status: { admittedWorkloads: 2, pendingWorkloads: 1 },
};

describe('ClusterQueueYAMLTab', () => {
  beforeEach(() => {
    resourceYAMLEditorMock.mockClear();
  });

  it('renders the complete ClusterQueue resource in a read-only YAML editor', () => {
    render(<ClusterQueueYAMLTab obj={clusterQueue} />);

    expect(screen.getByTestId('yaml-editor')).toBeTruthy();

    const editorProps = resourceYAMLEditorMock.mock.calls[0][0];
    expect(editorProps.initialResource).toBe(clusterQueue);
    expect(editorProps.readOnly).toBe(true);
    expect(editorProps.onSave).toBeUndefined();
  });
});
