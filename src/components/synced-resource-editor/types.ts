import type { ReactNode } from 'react';
import type { ObjectSchema } from 'yup';

/** The two views supported by a synced resource editor. */
export const EditorMode = {
  Form: 'form',
  YAML: 'yaml',
} as const;

export type EditorMode = (typeof EditorMode)[keyof typeof EditorMode];

/**
 * Resource-specific conversion rules used by {@link SyncedResourceEditor}.
 *
 * `formToResource` receives the last complete resource, rather than a blank
 * object. Implementations should apply only fields represented by the form to
 * that resource. This preserves settings that are available only in YAML.
 */
export type SyncedResourceEditorAdapter<FormData, Resource> = {
  resourceToForm: (resource: Resource) => FormData;
  formToResource: (formData: FormData, resource: Resource) => Resource;
  yamlToResource: (yaml: string) => Resource;
  resourceToYAML: (resource: Resource) => string;
};

export type SyncedResourceEditorProps<FormData, Resource> = {
  adapter: SyncedResourceEditorAdapter<FormData, Resource>;
  children: ReactNode;

  initialResource: Resource;
  validationSchema?: ObjectSchema<any>;
  onSubmit: (resource: Resource) => Promise<unknown> | void;
  onCancel: () => void;
  title?: string;
  submitLabel?: string;
  isCreate?: boolean;
  initialMode?: EditorMode;
};
