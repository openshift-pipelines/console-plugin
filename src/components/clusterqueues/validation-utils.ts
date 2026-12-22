import { TFunction } from 'i18next';
import * as yup from 'yup';
import { nameValidationSchema } from '../pipeline-builder/validation-utils';

/**
 * `queueingStrategies` are the values the installed CRD accepts, so the YAML
 * view is held to the same set as the form's radio buttons.
 */
export const clusterQueueValidationSchema = (
  t: TFunction,
  queueingStrategies: string[],
) =>
  yup.object({
    name: nameValidationSchema(t),
    queueingStrategy: yup
      .string()
      .required(t('Required'))
      .oneOf(
        queueingStrategies,
        t('Queueing strategy must be one of: {{strategies}}', {
          strategies: queueingStrategies.join(', '),
        }),
      ),
    resourceFlavor: yup.string().required(t('Required')),
    resourceName: yup.string().required(t('Required')),
    nominalQuota: yup
      .string()
      .required(t('Required'))
      .test(
        'is-number',
        t('Enter a number, for example 4'),
        (value) => value?.trim() !== '' && Number.isFinite(Number(value)),
      ),
  });
