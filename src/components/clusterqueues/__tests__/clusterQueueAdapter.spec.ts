import type { ClusterQueueKind } from '../../../types/kueue';
import {
  clusterQueueAdapter,
  initialClusterQueueResource,
} from '../clusterQueueAdapter';

const existing: ClusterQueueKind = {
  apiVersion: 'kueue.x-k8s.io/v1beta2',
  kind: 'ClusterQueue',
  metadata: { name: 'team-a' },
  spec: {
    cohortName: 'all-teams',
    queueingStrategy: 'StrictFIFO',
    resourceGroups: [
      {
        coveredResources: ['cpu'],
        flavors: [
          {
            name: 'default-flavor',
            resources: [{ name: 'cpu', nominalQuota: '4' }],
          },
        ],
      },
    ],
  },
};

describe('clusterQueueAdapter', () => {
  it('reads form values out of an existing ClusterQueue', () => {
    expect(clusterQueueAdapter.resourceToForm(existing)).toEqual({
      name: 'team-a',
      cohortName: 'all-teams',
      queueingStrategy: 'StrictFIFO',
      resourceFlavor: 'default-flavor',
      resourceName: 'cpu',
      nominalQuota: '4',
    });
  });

  it('defaults the form for a new ClusterQueue', () => {
    expect(
      clusterQueueAdapter.resourceToForm(initialClusterQueueResource),
    ).toEqual({
      name: '',
      cohortName: '',
      queueingStrategy: 'BestEffortFIFO',
      resourceFlavor: '',
      // No form field for it: a new ClusterQueue covers PipelineRuns.
      resourceName: 'pipelineruns',
      nominalQuota: '0',
    });
  });

  it('round trips a resource through the form', () => {
    const formData = clusterQueueAdapter.resourceToForm(existing);
    expect(clusterQueueAdapter.formToResource(formData, existing)).toEqual(
      existing,
    );
  });

  it('preserves settings that only exist in YAML', () => {
    const withYAMLOnly = {
      ...existing,
      spec: {
        ...existing.spec,
        namespaceSelector: { matchLabels: { a: 'b' } },
      },
    } as ClusterQueueKind;
    const formData = {
      ...clusterQueueAdapter.resourceToForm(withYAMLOnly),
      nominalQuota: '8',
    };

    const result = clusterQueueAdapter.formToResource(formData, withYAMLOnly);

    expect(result.spec).toMatchObject({
      namespaceSelector: { matchLabels: { a: 'b' } },
    });
    expect(result.spec.resourceGroups[0].flavors[0].resources[0]).toEqual({
      name: 'cpu',
      nominalQuota: '8',
    });
  });

  it('drops an emptied cohort instead of writing an empty string', () => {
    const formData = {
      ...clusterQueueAdapter.resourceToForm(existing),
      cohortName: '',
    };

    expect(
      clusterQueueAdapter.formToResource(formData, existing).spec,
    ).not.toHaveProperty('cohortName');
  });

  it('rejects YAML that is not a ClusterQueue', () => {
    expect(() =>
      clusterQueueAdapter.yamlToResource('kind: Pod\napiVersion: v1\n'),
    ).toThrow();
  });

  // Wrong values are not rejected here: they reach the form, where switching
  // views deletes just the offending field.
  it('accepts a ClusterQueue carrying values the form will reject', () => {
    const yaml =
      'apiVersion: kueue.x-k8s.io/v1beta2\nkind: ClusterQueue\nmetadata:\n  name: team-a\nspec:\n  queueingStrategy: 5\n';

    expect(
      clusterQueueAdapter.resourceToForm(
        clusterQueueAdapter.yamlToResource(yaml),
      ),
    ).toMatchObject({ name: 'team-a', queueingStrategy: 5 });
  });

  it('accepts YAML describing a ClusterQueue', () => {
    const yaml = clusterQueueAdapter.resourceToYAML(existing);

    expect(clusterQueueAdapter.yamlToResource(yaml)).toEqual(existing);
  });

  // Clearing a field used to leave `undefined` in coveredResources, which
  // js-yaml refuses to dump: "unacceptable kind of an object to dump".
  it.each(['resourceName', 'resourceFlavor', 'queueingStrategy'])(
    'still serializes to YAML after %s is cleared',
    (field) => {
      const formData = {
        ...clusterQueueAdapter.resourceToForm(existing),
        [field]: '',
      };

      const resource = clusterQueueAdapter.formToResource(formData, existing);

      expect(() => clusterQueueAdapter.resourceToYAML(resource)).not.toThrow();
      expect(clusterQueueAdapter.resourceToYAML(resource)).not.toContain(
        'undefined',
      );
    },
  );

  it('drops a cleared queueing strategy instead of writing an empty value', () => {
    const formData = {
      ...clusterQueueAdapter.resourceToForm(existing),
      queueingStrategy: '',
    };

    expect(
      clusterQueueAdapter.formToResource(formData, existing).spec,
    ).not.toHaveProperty('queueingStrategy');
  });

  it('keeps the resource an existing ClusterQueue already covers', () => {
    // The form has no field for it, so editing must not rewrite it.
    expect(clusterQueueAdapter.resourceToForm(existing).resourceName).toBe(
      'cpu',
    );
  });
});
