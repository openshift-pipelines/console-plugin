import { useState, useMemo, useEffect } from 'react';
import { RequestSizeInput } from '../../common/request-size-input';
import { useTranslation } from 'react-i18next';
import { FormikValues, useField, useFormikContext } from 'formik';
import {
  FormGroup,
  FormHelperText,
  HelperText,
  HelperTextItem,
  Spinner,
} from '@patternfly/react-core';
import { useK8sGet } from '../../hooks/use-k8sGet-hook';
import { TektonConfig } from '../../../types';
import { TektonConfigModel } from '../../../models';

const PipelineTimeoutSection = () => {
  const { t } = useTranslation('plugin__pipelines-console-plugin');
  const [, { touched, error }] = useField<string | string[]>(
    'timeouts.timeValue',
  );
  const [tektonConfig, tektonConfigLoaded] = useK8sGet<TektonConfig>(
    TektonConfigModel,
    'config',
  );
  const defaultPipelineTimeoutValue = tektonConfigLoaded
    ? Number(tektonConfig?.spec?.pipeline?.['default-timeout-minutes']) || 60
    : undefined;
  const [timeoutUnit, setTimeoutUnit] = useState('m');
  const [timeoutValue, setTimeoutValue] = useState(undefined);
  const { setFieldValue, setFieldTouched } = useFormikContext<FormikValues>();
  const isValid = !(touched && !!error);
  const errorMessage = !isValid ? error : '';
  const handleTimeOutChange = (timeoutValue) => {
    const { value, unit } = timeoutValue;
    setTimeoutValue(value);
    setTimeoutUnit(unit);
    setFieldValue('timeouts.timeValue', value);
    setFieldTouched('timeouts.timeValue', true);
    setFieldValue('timeouts.timeUnit', unit);
  };
  const dropdownUnits = useMemo(
    () => ({
      h: t('Hr'),
      m: t('Min'),
      s: t('Sec'),
    }),
    [t],
  );
  useEffect(() => {
    if (tektonConfigLoaded) {
      setTimeoutValue(defaultPipelineTimeoutValue);
    }
  }, [tektonConfigLoaded, defaultPipelineTimeoutValue]);

  return (
    <FormGroup label={t('Timeouts')}>
      {tektonConfigLoaded ? (
        <RequestSizeInput
          name="timeouts.time"
          onChange={handleTimeOutChange}
          defaultRequestSizeUnit={timeoutUnit}
          defaultRequestSizeValue={timeoutValue}
          dropdownUnits={dropdownUnits}
          describedBy="timeout-help"
          inputID="timeout-input"
          data-test-id="timeout-input"
          minValue={0}
          allowDecimalValue
        />
      ) : (
        <Spinner size="md" isInline />
      )}
      <FormHelperText>
        <HelperText>
          {!isValid ? (
            <HelperTextItem variant="error">{errorMessage}</HelperTextItem>
          ) : (
            <HelperTextItem>{t('Timeout for the pipeline')}</HelperTextItem>
          )}
        </HelperText>
      </FormHelperText>
    </FormGroup>
  );
};

export default PipelineTimeoutSection;
