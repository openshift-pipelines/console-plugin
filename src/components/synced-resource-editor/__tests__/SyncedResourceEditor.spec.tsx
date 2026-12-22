import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useField } from 'formik';
import { dump, load } from 'js-yaml';
import type { ReactNode } from 'react';
import * as yup from 'yup';
import { typeChecks } from '../../utils/type-guards';
import { SyncedResourceEditor, SyncedResourceEditorAdapter } from '..';

// The sticky form footer observes its scroll container.
global.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
} as never;

jest.mock('@openshift-console/dynamic-plugin-sdk', () => {
  const React = jest.requireActual<typeof import('react')>('react');
  const { dump: dumpYAML } =
    jest.requireActual<typeof import('js-yaml')>('js-yaml');

  const ResourceYAMLEditor = ({
    initialResource,
    onChange,
  }: {
    initialResource: unknown;
    onChange: (yaml: string) => void;
  }) => {
    const [value, setValue] = React.useState(() => dumpYAML(initialResource));

    return (
      <textarea
        aria-label="YAML view"
        onChange={(event) => {
          const nextValue = event.currentTarget.value;
          setValue(nextValue);
          onChange(nextValue);
        }}
        value={value}
      />
    );
  };

  return {
    ResourceYAMLEditor,
    DocumentTitle: ({ children }: { children: ReactNode }) => <>{children}</>,
    RedExclamationCircleIcon: () => null,
  };
});

type ExampleFormData = {
  name: string;
  size: string;
};

type ExampleResource = {
  apiVersion: string;
  kind: string;
  metadata: { name: string };
  spec: { size: string; sizes?: string[]; yamlOnly?: string };
};

const initialResource: ExampleResource = {
  apiVersion: 'example.dev/v1',
  kind: 'Example',
  metadata: { name: 'initial-name' },
  spec: { size: 'small', sizes: ['small'], yamlOnly: 'keep-me' },
};

const isExampleResource = (value: unknown): value is ExampleResource =>
  typeChecks.isRecord(value) &&
  value.apiVersion === initialResource.apiVersion &&
  value.kind === initialResource.kind &&
  typeChecks.isRecord(value.metadata) &&
  typeChecks.isString(value.metadata.name) &&
  typeChecks.isRecord(value.spec) &&
  typeChecks.isString(value.spec.size);

const adapter: SyncedResourceEditorAdapter<ExampleFormData, ExampleResource> = {
  resourceToForm: (resource) => ({
    name: resource.metadata.name,
    size: resource.spec.size,
  }),
  formToResource: (formData, resource) => ({
    ...resource,
    metadata: { ...resource.metadata, name: formData.name },
    spec: { ...resource.spec, size: formData.size, sizes: [formData.size] },
  }),
  yamlToResource: (yaml) => {
    const resource = load(yaml);
    if (!isExampleResource(resource)) {
      throw new Error('YAML does not describe an Example resource.');
    }
    return resource;
  },
  resourceToYAML: (resource) => dump(resource, { noRefs: true }),
};

const validationSchema = yup.object({
  name: yup.string().required('Name is required'),
  size: yup
    .string()
    .oneOf(['small', 'large'], 'Size must be small or large')
    .required('Size is required'),
});

const TextField = ({ name, label }: { name: string; label: string }) => {
  const [field] = useField<string>(name);
  return (
    <>
      <label htmlFor={`example-${name}`}>{label}</label>
      <input id={`example-${name}`} {...field} />
    </>
  );
};

const ExampleFields = () => (
  <>
    <TextField label="Name" name="name" />
    <TextField label="Size" name="size" />
  </>
);

const renderEditor = (
  onSubmit = jest.fn(),
  resource = initialResource,
  title?: string,
) => {
  render(
    <SyncedResourceEditor
      adapter={adapter}
      initialResource={resource}
      onCancel={jest.fn()}
      onSubmit={onSubmit}
      title={title}
      validationSchema={validationSchema}
    >
      <ExampleFields />
    </SyncedResourceEditor>,
  );
  return onSubmit;
};

const openYAML = () =>
  fireEvent.click(screen.getByRole('radio', { name: 'YAML view' }));

const openForm = () =>
  fireEvent.click(screen.getByRole('radio', { name: 'Form view' }));

const yamlEditor = () =>
  screen.getByRole('textbox', { name: 'YAML view' }) as HTMLTextAreaElement;

const submitButton = () =>
  screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement;

const submit = () => fireEvent.click(submitButton());

describe('SyncedResourceEditor', () => {
  it('renders an optional page title', () => {
    renderEditor(jest.fn(), initialResource, 'Create Example');

    expect(
      screen.getByRole('heading', { name: 'Create Example' }),
    ).toBeTruthy();
  });

  it('initializes form values from the resource supplied by a page', () => {
    renderEditor(jest.fn(), {
      ...initialResource,
      metadata: { name: 'existing-resource' },
      spec: { size: 'large', yamlOnly: 'already-present' },
    });

    expect((screen.getByLabelText('Name') as HTMLInputElement).value).toBe(
      'existing-resource',
    );
    expect((screen.getByLabelText('Size') as HTMLInputElement).value).toBe(
      'large',
    );
    expect(screen.queryByRole('textbox', { name: 'YAML view' })).toBeNull();
  });

  it('submits the complete resource built from the form values', async () => {
    const onSubmit = renderEditor();

    fireEvent.change(screen.getByLabelText('Name'), {
      target: { value: 'changed-in-form' },
    });
    submit();

    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith({
        ...initialResource,
        metadata: { name: 'changed-in-form' },
      }),
    );
  });

  it('generates YAML from the current form values', () => {
    renderEditor();

    fireEvent.change(screen.getByLabelText('Name'), {
      target: { value: 'changed-in-form' },
    });
    openYAML();

    expect(yamlEditor().value).toContain('name: changed-in-form');
  });

  it('updates form values from valid YAML', async () => {
    renderEditor();
    openYAML();
    fireEvent.change(yamlEditor(), {
      target: {
        value: dump({
          ...initialResource,
          metadata: { name: 'changed-in-yaml' },
          spec: { size: 'large', yamlOnly: 'set-in-yaml' },
        }),
      },
    });
    openForm();

    expect(
      ((await screen.findByLabelText('Name')) as HTMLInputElement).value,
    ).toBe('changed-in-yaml');
    expect((screen.getByLabelText('Size') as HTMLInputElement).value).toBe(
      'large',
    );
  });

  it('retains YAML-only settings after form changes', async () => {
    renderEditor();
    openYAML();
    fireEvent.change(yamlEditor(), {
      target: {
        value: dump({
          ...initialResource,
          spec: { size: 'small', yamlOnly: 'set-in-yaml' },
        }),
      },
    });
    openForm();
    fireEvent.change(await screen.findByLabelText('Name'), {
      target: { value: 'form-name' },
    });
    openYAML();

    expect(load(yamlEditor().value)).toEqual({
      ...initialResource,
      metadata: { name: 'form-name' },
      spec: { size: 'small', sizes: ['small'], yamlOnly: 'set-in-yaml' },
    });
  });

  describe('switching to the Form view with invalid YAML', () => {
    // Valid name and yamlOnly, invalid size.
    const partlyInvalidYAML = dump({
      ...initialResource,
      metadata: { name: 'name-from-yaml' },
      spec: { size: 'enormous', yamlOnly: 'set-in-yaml' },
    });

    const enterYAMLAndSwitch = (yaml: string) => {
      renderEditor();
      openYAML();
      fireEvent.change(yamlEditor(), { target: { value: yaml } });
      openForm();
    };

    it('asks to confirm instead of switching silently', async () => {
      enterYAMLAndSwitch(partlyInvalidYAML);

      expect(
        await screen.findByText(
          'Switching to form view will delete any invalid YAML.',
        ),
      ).toBeTruthy();
      // Still in the YAML view until the user decides.
      expect(screen.queryByLabelText('Name')).toBeNull();
    });

    it('switches silently when the YAML is valid', async () => {
      enterYAMLAndSwitch(
        dump({
          ...initialResource,
          metadata: { name: 'name-from-yaml' },
          spec: { size: 'large', yamlOnly: 'set-in-yaml' },
        }),
      );

      expect(await screen.findByLabelText('Name')).toBeTruthy();
      expect(
        screen.queryByText(
          'Switching to form view will delete any invalid YAML.',
        ),
      ).toBeNull();
    });

    it('deletes only the invalid field and keeps the rest of the YAML', async () => {
      enterYAMLAndSwitch(partlyInvalidYAML);
      fireEvent.click(
        await screen.findByRole('button', { name: 'Switch and delete' }),
      );

      // The invalid value is gone, replaced by the field's default rather
      // than left absent.
      expect((await screen.findByLabelText('Size')).getAttribute('value')).toBe(
        'small',
      );
      // ...while everything else the YAML set survives.
      expect((screen.getByLabelText('Name') as HTMLInputElement).value).toBe(
        'name-from-yaml',
      );
      // No key is left `undefined`: js-yaml throws on `undefined` inside a
      // list, which is what removing the key used to produce.
      openYAML();
      expect(load(yamlEditor().value)).toMatchObject({
        metadata: { name: 'name-from-yaml' },
        spec: { size: 'small', sizes: ['small'], yamlOnly: 'set-in-yaml' },
      });
    });

    it('restores the default of a deleted field rather than leaving it unset', async () => {
      // The reported case: the only field the YAML got wrong is deleted, and
      // its default must come back instead of vanishing from the resource.
      enterYAMLAndSwitch(
        dump({
          ...initialResource,
          metadata: { name: 'name-from-yaml' },
          spec: { size: 'enormous' },
        }),
      );
      fireEvent.click(
        await screen.findByRole('button', { name: 'Switch and delete' }),
      );
      await screen.findByLabelText('Size');
      openYAML();

      expect(load(yamlEditor().value)).toMatchObject({
        spec: { size: 'small' },
      });
      expect(yamlEditor().value).not.toContain('enormous');
    });

    it('stays in the YAML view, untouched, when the prompt is cancelled', async () => {
      enterYAMLAndSwitch(partlyInvalidYAML);

      fireEvent.click(await screen.findByRole('button', { name: 'Cancel' }));

      expect(screen.queryByLabelText('Name')).toBeNull();
      expect(load(yamlEditor().value)).toMatchObject({
        spec: { size: 'enormous' },
      });
    });

    it('does not prompt about fields that are merely empty', async () => {
      enterYAMLAndSwitch(dump({ ...initialResource, metadata: { name: '' } }));

      expect(await screen.findByLabelText('Name')).toBeTruthy();
      expect(
        screen.queryByText(
          'Switching to form view will delete any invalid YAML.',
        ),
      ).toBeNull();
    });
  });

  describe('switching to the Form view with YAML the form cannot read', () => {
    const lastValidYAML = dump({
      ...initialResource,
      metadata: { name: 'last-valid-name' },
    });

    const enterInvalidYAMLAndSwitch = () => {
      renderEditor();
      openYAML();
      fireEvent.change(yamlEditor(), { target: { value: lastValidYAML } });
      fireEvent.change(yamlEditor(), { target: { value: 'apiVersion: [' } });
      openForm();
    };

    it('asks to confirm instead of switching silently', () => {
      enterInvalidYAMLAndSwitch();

      expect(screen.getByText('Invalid YAML cannot be persisted')).toBeTruthy();
      expect(
        screen.getByText(
          'Switching to form view will delete any invalid YAML.',
        ),
      ).toBeTruthy();
      // Still in the YAML view until the user decides.
      expect(screen.queryByLabelText('Name')).toBeNull();
    });

    it('stays in the YAML view when the prompt is cancelled', () => {
      enterInvalidYAMLAndSwitch();

      fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

      expect(screen.queryByLabelText('Name')).toBeNull();
      expect(yamlEditor().value).toBe('apiVersion: [');
      expect(
        screen.queryByText(
          'Switching to form view will delete any invalid YAML.',
        ),
      ).toBeNull();
    });

    it('discards the invalid YAML and reopens the last valid form state', () => {
      enterInvalidYAMLAndSwitch();

      fireEvent.click(
        screen.getByRole('button', { name: 'Switch and delete' }),
      );

      expect((screen.getByLabelText('Name') as HTMLInputElement).value).toBe(
        'last-valid-name',
      );
      expect(screen.queryByText('Invalid YAML cannot be persisted')).toBeNull();
    });

    it('drops the prompt once the YAML is corrected', async () => {
      enterInvalidYAMLAndSwitch();

      fireEvent.change(yamlEditor(), { target: { value: lastValidYAML } });
      openForm();

      expect(
        ((await screen.findByLabelText('Name')) as HTMLInputElement).value,
      ).toBe('last-valid-name');
    });
  });

  it('blocks submission while the validation schema fails', async () => {
    const onSubmit = renderEditor();

    fireEvent.change(screen.getByLabelText('Name'), { target: { value: '' } });

    await waitFor(() => expect(submitButton().disabled).toBe(true));
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('shows an error returned by the page', async () => {
    renderEditor(jest.fn().mockRejectedValue(new Error('Conflict')));

    submit();

    expect(await screen.findByText('Conflict')).toBeTruthy();
  });
});
