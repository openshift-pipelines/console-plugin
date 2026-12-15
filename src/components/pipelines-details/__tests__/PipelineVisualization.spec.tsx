import { configure, render, screen } from '@testing-library/react';
import { SVGDefsProvider, Visualization } from '@patternfly/react-topology';
import { MemoryRouter } from 'react-router';
import { TektonResourceLabel } from '../../../consts';
import { PipelineKind, PipelineRunKind, TaskRunKind } from '../../../types';
import { mockPipelinesJSON } from '../../utils/__tests__/pipeline-test-data';
import PipelineVisualization from '../PipelineVisualization';
import { PipelineVisualizationTask } from '../PipelineVisualizationTask';
import { getGraphDataModel } from '../pipeline-visualization-utils';

jest.mock('@openshift-console/dynamic-plugin-sdk', () => ({
  ...jest.requireActual('@openshift-console/dynamic-plugin-sdk'),
  ResourceIcon: () => null,
  useK8sWatchResource: () => [undefined, true],
}));

configure({ testIdAttribute: 'data-test' });

// PatternFly measures SVG labels with getBBox, which jsdom does not implement.
Object.defineProperty(SVGElement.prototype, 'getBBox', {
  configurable: true,
  value: () => ({ x: 0, y: 0, width: 100, height: 32 }),
});

describe('Pipeline Visualization', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('uses display names for graph labels and task names for node IDs', () => {
    const pipeline: PipelineKind = {
      apiVersion: 'tekton.dev/v1',
      kind: 'Pipeline',
      metadata: { name: 'example', namespace: 'default' },
      spec: {
        tasks: [
          { name: 'clone', displayName: 'Clone source' },
          { name: 'build', runAfter: ['clone'] },
        ],
        finally: [{ name: 'cleanup', displayName: 'Clean up' }],
      },
    };

    const { nodes, edges } = getGraphDataModel(pipeline, undefined, [], []);
    expect(nodes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: 'clone', label: 'Clone source' }),
        expect.objectContaining({ id: 'build', label: 'build' }),
        expect.objectContaining({ id: 'cleanup', label: 'Clean up' }),
      ]),
    );
    expect(edges).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ source: 'clone', target: 'build' }),
      ]),
    );
  });

  it('uses task names for blank graph labels and their widths', () => {
    const graph = (displayName?: string) =>
      getGraphDataModel(
        {
          apiVersion: 'tekton.dev/v1',
          kind: 'Pipeline',
          metadata: { name: 'example' },
          spec: {
            tasks: [{ name: 'clone', displayName }],
            finally: [{ name: 'cleanup', displayName }],
          },
        },
        undefined,
        [],
        [],
      ).nodes;

    const defaults = graph();
    const blank = graph('   ');
    for (const id of ['clone', 'cleanup']) {
      expect(blank.find((node) => node.id === id)).toMatchObject({
        label: id,
        width: defaults.find((node) => node.id === id).width,
      });
    }
  });

  it('uses resolved labels only for unambiguous child references', () => {
    const pipeline: PipelineKind = {
      ...mockPipelinesJSON[2],
      spec: {
        tasks: [{ name: 'build', displayName: 'Build $(params.target)' }],
        finally: [
          { name: 'report', displayName: 'Report $(tasks.build.results.tag)' },
          { name: 'constructor' },
        ],
      },
    };
    const ref = { apiVersion: 'tekton.dev/v1', kind: 'TaskRun' };
    const run: PipelineRunKind = {
      apiVersion: 'tekton.dev/v1',
      kind: 'PipelineRun',
      metadata: {},
      spec: {},
      status: {
        pipelineSpec: pipeline.spec,
        childReferences: [
          {
            ...ref,
            name: 'run-report',
            pipelineTaskName: 'report',
            displayName: 'Report v1',
          },
          {
            ...ref,
            name: 'run-build',
            pipelineTaskName: 'build',
            displayName: 'Build dev',
          },
        ],
      },
    };
    const label = (id: string, pipelineRun?: PipelineRunKind) =>
      getGraphDataModel(pipeline, pipelineRun, [], []).nodes.find(
        (node) => node.id === id,
      )?.label;
    expect(label('build')).toBe('build');
    expect(label('report')).toBe('report');
    expect(label('constructor')).toBe('constructor');
    expect(label('build', run)).toBe('Build dev');
    expect(label('report', run)).toBe('Report v1');
    run.status.childReferences.push({
      ...ref,
      name: 'run-build-2',
      pipelineTaskName: 'build',
      displayName: 'Build prod',
    });
    expect(label('build', run)).toBe('build');
  });

  it('keeps finally tasks in declaration order and uses the widest label', () => {
    const pipeline: PipelineKind = {
      apiVersion: 'tekton.dev/v1',
      kind: 'Pipeline',
      metadata: { name: 'example' },
      spec: {
        tasks: [{ name: 'build' }],
        finally: [
          { name: 'log', displayName: 'Publish the complete build log' },
          { name: 'cleanup' },
        ],
      },
    };
    const { nodes } = getGraphDataModel(pipeline, undefined, [], []);
    expect(nodes.find((node) => node.group)?.children).toEqual([
      'log',
      'cleanup',
    ]);
    const log = nodes.find((node) => node.id === 'log');
    const cleanup = nodes.find((node) => node.id === 'cleanup');
    expect(cleanup.width).toEqual(log.width);
    pipeline.spec.finally = [{ name: 'cleanup' }];
    const single = getGraphDataModel(pipeline, undefined, [], []);
    expect(cleanup.width).toBeGreaterThan(
      single.nodes.find((node) => node.id === 'cleanup').width,
    );
  });

  it('uses the task identifier in the PipelineRun logs link', async () => {
    // jsdom has no measured SVG viewport for the topology visibility check.
    jest
      .spyOn(Visualization.prototype, 'shouldRenderNode')
      .mockReturnValue(true);
    const pipeline: PipelineKind = {
      apiVersion: 'tekton.dev/v1',
      kind: 'Pipeline',
      metadata: { name: 'example', namespace: 'default' },
      spec: { tasks: [{ name: 'clone', displayName: 'Clone source' }] },
    };
    const succeeded = { type: 'Succeeded', status: 'True', reason: 'Succeeded' };
    const pipelineRun: PipelineRunKind = {
      apiVersion: 'tekton.dev/v1',
      kind: 'PipelineRun',
      metadata: { name: 'example-run', namespace: 'default' },
      spec: { pipelineRef: { name: 'example' } },
      status: { conditions: [succeeded], pipelineSpec: pipeline.spec },
    };
    const taskRun: TaskRunKind = {
      apiVersion: 'tekton.dev/v1',
      kind: 'TaskRun',
      metadata: {
        name: 'example-run-clone',
        namespace: 'default',
        labels: { [TektonResourceLabel.pipelineTask]: 'clone' },
      },
      spec: {},
      status: { conditions: [succeeded] },
    };

    render(
      <MemoryRouter>
        <PipelineVisualization
          pipeline={pipeline}
          pipelineRun={pipelineRun}
          taskRuns={[taskRun]}
        />
      </MemoryRouter>,
    );

    const task = await screen.findByTestId('task clone');
    expect(task.querySelector('a')?.getAttribute('href')).toContain(
      '/logs?taskName=clone',
    );
  });

  it.each([
    [false, 'Clone source', 'Clone source'],
    [true, 'Clone source', 'Clone source'],
    [false, '   ', 'clone'],
    [true, '   ', 'clone'],
    [false, 'Clone $(params.url)', 'clone'],
    [true, 'Cleanup $(context.pipeline.name)', 'clone'],
  ] as const)(
    'renders the Builder label with isFinallyTask=%s and displayName="%s"',
    (isFinallyTask, displayName, expected) => {
      render(
        <svg>
          <SVGDefsProvider>
            <PipelineVisualizationTask
              task={{ name: 'clone', displayName }}
              namespace="default"
              disableTooltip
              width={120}
              height={32}
              isFinallyTask={isFinallyTask}
            />
          </SVGDefsProvider>
        </svg>,
      );

      expect(screen.getByText(expected)).toBeTruthy();
    },
  );

  it('Should render pipeline Visualization component if the pipeline has inline taskSpec ', () => {
    render(<PipelineVisualization pipeline={mockPipelinesJSON[2]} />);
    const PipelineTopologyGraphComponent = screen.getAllByTestId(
      'pipeline-visualization',
    );
    expect(PipelineTopologyGraphComponent).toHaveLength(1);
  });

  it('Should render a Alert message if the pipeline is null', () => {
    render(<PipelineVisualization pipeline={null} />);
    const alert = screen.getAllByText(
      'This Pipeline has no tasks to visualize.',
    );
    expect(alert).toHaveLength(1);
  });

  it('Should render a Alert message if the pipeline does not have tasks', () => {
    const mockPipeline = { ...mockPipelinesJSON[2], spec: { tasks: [] } };
    render(<PipelineVisualization pipeline={mockPipeline} />);
    const alert = screen.getAllByText(
      'This Pipeline has no tasks to visualize.',
    );
    expect(alert).toHaveLength(1);
  });

  it('Should render a pipeline Visualization component', () => {
    render(<PipelineVisualization pipeline={mockPipelinesJSON[1]} />);
    const PipelineTopologyGraphComponent = screen.getAllByTestId(
      'pipeline-visualization',
    );
    expect(PipelineTopologyGraphComponent).toHaveLength(1);
  });
});
