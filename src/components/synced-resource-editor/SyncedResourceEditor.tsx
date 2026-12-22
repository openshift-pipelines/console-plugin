import type { MutableRefObject } from 'react';
import { Suspense, useCallback, useRef, useState } from 'react';
import { Alert, Button, PageSection, Title } from '@patternfly/react-core';
import {
  DocumentTitle,
  K8sResourceKind,
  ResourceYAMLEditor,
} from '@openshift-console/dynamic-plugin-sdk';
import { Formik, FormikHelpers, FormikValues, useFormikContext } from 'formik';
import * as _ from 'lodash';
import { useTranslation } from 'react-i18next';
import type { ValidationError } from 'yup';
import { FormBody } from '../pipeline-builder/form-utils';
import {
  EditorToggle,
  EditorType,
} from '../pipeline-builder/synced-editor/editor-toggle';
import FormFooter from '../pipelines-details/multi-column-field/FormFooter';
import { LoadingBox } from '../status/status-box';
import {
  EditorMode,
  SyncedResourceEditorAdapter,
  SyncedResourceEditorProps,
} from './types';
import './SyncedResourceEditor.scss';

type EditorBodyProps<FormData, Resource> = Pick<
  SyncedResourceEditorProps<FormData, Resource>,
  | 'adapter'
  | 'children'
  | 'initialMode'
  | 'isCreate'
  | 'onCancel'
  | 'onSubmit'
  | 'submitLabel'
  | 'title'
  | 'validationSchema'
> & {
  resourceRef: MutableRefObject<Resource>;

  defaultValues: FormData;
};

const sanitizeFormValues = <FormData,>(
  values: FormData,
  error: ValidationError,
  defaults: FormData,
): FormData | undefined => {
  const invalidPaths = (error.inner?.length ? error.inner : [error])
    .map((innerError) => innerError.path)
    .filter((path) => path && !_.isEmpty(_.toString(_.get(values, path))));

  if (!invalidPaths.length) return undefined;

  const sanitized = _.cloneDeep(values);
  invalidPaths.forEach((path) => _.unset(sanitized, path));
  return _.merge({}, defaults, sanitized);
};

const SyncedResourceEditorBody = <FormData extends FormikValues, Resource>({
  adapter,
  children,
  initialMode,
  isCreate,
  onCancel,
  onSubmit,
  defaultValues,
  resourceRef,
  submitLabel,
  title,
  validationSchema,
}: EditorBodyProps<FormData, Resource>) => {
  const { t } = useTranslation('plugin__pipelines-console-plugin');
  const {
    isSubmitting,
    isValid,
    setStatus,
    setValues,
    status,
    submitForm,
    values,
  } = useFormikContext<FormData>();
  const [editorMode, setEditorMode] = useState<EditorMode>(initialMode);
  const [yamlError, setYAMLError] = useState<string>();
  const [sanitizedValues, setSanitizedValues] = useState<FormData>();

  const resource = adapter.formToResource(values, resourceRef.current);

  const onYAMLChange = useCallback(
    (nextYAML: string): Resource | undefined => {
      try {
        const nextResource = adapter.yamlToResource(nextYAML);
        resourceRef.current = nextResource;
        setValues(adapter.resourceToForm(nextResource));
        setYAMLError(undefined);
        setSanitizedValues(undefined);
        return nextResource;
      } catch (error) {
        setYAMLError(error instanceof Error ? error.message : String(error));
        return undefined;
      }
    },
    [adapter, resourceRef, setValues],
  );

  const onYAMLSave = useCallback(
    (nextYAML: string) => {
      const nextResource = onYAMLChange(nextYAML);
      if (nextResource) {
        Promise.resolve(onSubmit(nextResource)).catch((error) =>
          setStatus({ submitError: error?.message ?? String(error) }),
        );
      }
    },
    [onSubmit, onYAMLChange, setStatus],
  );

  const switchToFormView = async () => {
    if (yamlError) {
      setSanitizedValues(adapter.resourceToForm(resourceRef.current));
      return;
    }

    if (!validationSchema) {
      setEditorMode(EditorMode.Form);
      return;
    }

    try {
      await validationSchema.validate(values, {
        abortEarly: false,
        strict: true,
      });
      setEditorMode(EditorMode.Form);
    } catch (error) {
      const sanitized = sanitizeFormValues(
        values,
        error as ValidationError,
        defaultValues,
      );
      if (!sanitized) {
        setEditorMode(EditorMode.Form);
        return;
      }
      setSanitizedValues(sanitized);
    }
  };

  const onEditorModeChange = (nextMode: EditorMode) => {
    if (nextMode === EditorMode.Form) switchToFormView();
    else setEditorMode(nextMode);
  };

  /** Delete the invalid YAML, keep the rest, and open the Form view. */
  const onDeleteInvalidYAML = () => {
    setValues(sanitizedValues);
    setYAMLError(undefined);
    setSanitizedValues(undefined);
    setEditorMode(EditorMode.Form);
  };

  const toggle = (
    <EditorToggle
      value={editorMode as EditorType}
      onChange={(next) => onEditorModeChange(next as EditorMode)}
    />
  );

  return (
    <div className="pf-v6-u-display-flex pf-v6-u-flex-direction-column pf-v6-u-h-100">
      {title && (
        <>
          <DocumentTitle>{title}</DocumentTitle>
          <PageSection hasBodyWrapper={false}>
            <Title headingLevel="h2">{title}</Title>
          </PageSection>
        </>
      )}
      <PageSection
        hasBodyWrapper={false}
        isFilled
        padding={{ default: 'noPadding' }}
      >
        <FormBody disablePaneBody flexLayout>
          {toggle}
          {editorMode === EditorMode.Form ? (
            <PageSection hasBodyWrapper={false}>{children}</PageSection>
          ) : (
            <PageSection
              hasBodyWrapper={false}
              isFilled
              padding={{ default: 'noPadding' }}
              className="pf-v6-u-display-flex pf-v6-u-flex-direction-column pf-v6-u-flex-1"
            >
              {(sanitizedValues || yamlError || status?.submitError) && (
                <Alert
                  className="pf-v6-u-mb-md pf-v6-u-mx-lg pf-v6-u-mt-lg"
                  isInline
                  title={
                    sanitizedValues || yamlError
                      ? t('Invalid YAML cannot be persisted')
                      : t('Unable to save')
                  }
                  variant="danger"
                >
                  {yamlError || (!sanitizedValues && status.submitError)}
                  {sanitizedValues && (
                    <>
                      <p>
                        {t(
                          'Switching to form view will delete any invalid YAML.',
                        )}
                      </p>
                      <Button onClick={onDeleteInvalidYAML} variant="danger">
                        {t('Switch and delete')}
                      </Button>
                      &nbsp;
                      <Button
                        onClick={() => setSanitizedValues(undefined)}
                        variant="secondary"
                      >
                        {t('Cancel')}
                      </Button>
                    </>
                  )}
                </Alert>
              )}
              <div className="pipelines-console-plugin-synced-resource-editor__yaml pf-v6-u-display-flex pf-v6-u-flex-direction-column pf-v6-u-flex-1">
                <Suspense fallback={<LoadingBox />}>
                  <ResourceYAMLEditor
                    create={isCreate}
                    hideHeader={isCreate}
                    initialResource={resource as K8sResourceKind}
                    onChange={onYAMLChange}
                    onSave={onYAMLSave}
                  />
                </Suspense>
              </div>
            </PageSection>
          )}
        </FormBody>
      </PageSection>
      {editorMode === EditorMode.Form && (
        <FormFooter
          cancelLabel={t('Cancel')}
          disableSubmit={isSubmitting || !isValid}
          errorMessage={status?.submitError}
          handleCancel={onCancel}
          handleSubmit={submitForm}
          isSubmitting={isSubmitting}
          submitLabel={submitLabel ?? t('Save')}
          sticky
        />
      )}
    </div>
  );
};

/**
 * A two-view resource editor: Formik-backed form fields supplied by a page,
 * and the Console YAML editor, kept in sync through a resource-specific
 * {@link SyncedResourceEditorAdapter}.
 */
export const SyncedResourceEditor = <FormData extends FormikValues, Resource>({
  adapter,
  children,
  initialResource,
  initialMode = EditorMode.Form,
  isCreate = false,
  onCancel,
  onSubmit,
  submitLabel,
  title,
  validationSchema,
}: SyncedResourceEditorProps<FormData, Resource>) => {
  const resourceRef = useRef(initialResource);
  const initialValues = adapter.resourceToForm(initialResource);

  const handleSubmit = (
    formData: FormData,
    actions: FormikHelpers<FormData>,
  ) => {
    const resource = adapter.formToResource(formData, resourceRef.current);
    return Promise.resolve(onSubmit(resource))
      .then(() => actions.setStatus({ submitError: '' }))
      .catch((error) =>
        actions.setStatus({ submitError: error?.message ?? String(error) }),
      );
  };

  return (
    <Formik
      initialValues={initialValues}
      onSubmit={handleSubmit}
      validateOnMount
      validationSchema={validationSchema}
    >
      <SyncedResourceEditorBody
        adapter={adapter}
        initialMode={initialMode}
        isCreate={isCreate}
        onCancel={onCancel}
        onSubmit={onSubmit}
        defaultValues={initialValues}
        resourceRef={resourceRef}
        submitLabel={submitLabel}
        title={title}
        validationSchema={validationSchema}
      >
        {children}
      </SyncedResourceEditorBody>
    </Formik>
  );
};

export type { SyncedResourceEditorAdapter };
