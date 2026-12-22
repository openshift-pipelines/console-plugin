import { clusterQueueValidationSchema } from '../validation-utils';

const t = ((key: string, options?: Record<string, unknown>) =>
  options?.strategies ? `${key}:${options.strategies}` : key) as never;

const strategies = ['StrictFIFO', 'BestEffortFIFO'];
const schema = clusterQueueValidationSchema(t, strategies);

const validValues = {
  name: 'team-a',
  cohortName: '',
  queueingStrategy: 'StrictFIFO',
  resourceFlavor: 'default-flavor',
  resourceName: 'cpu',
  nominalQuota: '4',
};

const strategyError = async (queueingStrategy: unknown) => {
  try {
    await schema.validate(
      { ...validValues, queueingStrategy },
      { abortEarly: false, strict: true },
    );
    return undefined;
  } catch (error) {
    return error.inner.find((e) => e.path === 'queueingStrategy')?.message;
  }
};

describe('clusterQueueValidationSchema queueingStrategy', () => {
  it.each(strategies)('accepts %s', async (strategy) => {
    await expect(
      schema.validate(
        { ...validValues, queueingStrategy: strategy },
        { abortEarly: false, strict: true },
      ),
    ).resolves.toBeTruthy();
  });

  // The YAML view is held to the same set as the form's radio buttons.
  it('rejects a strategy the CRD does not accept', async () => {
    expect(await strategyError('Garbage')).toContain(
      'StrictFIFO, BestEffortFIFO',
    );
  });

  it('rejects a non-string strategy', async () => {
    expect(await strategyError(5)).toBeTruthy();
  });

  it('rejects a missing strategy', async () => {
    expect(await strategyError(undefined)).toBe('Required');
  });

  it('follows the strategies the installed CRD serves', async () => {
    const custom = clusterQueueValidationSchema(t, ['OnlyThisOne']);

    await expect(
      custom.validate(
        { ...validValues, queueingStrategy: 'OnlyThisOne' },
        { strict: true },
      ),
    ).resolves.toBeTruthy();
    await expect(
      custom.validate(
        { ...validValues, queueingStrategy: 'StrictFIFO' },
        { strict: true },
      ),
    ).rejects.toThrow();
  });
});
