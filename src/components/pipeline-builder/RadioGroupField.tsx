import type { ReactText, ReactNode, ReactElement, FC } from 'react';
import { Fragment } from 'react';
import {
  FormGroup,
  FormHelperText,
  HelperText,
  HelperTextItem,
} from '@patternfly/react-core';
import classNames from 'classnames';
import { useField } from 'formik';
import { getFieldId } from '../pipelines-details/multi-column-field/utils';
import { RedExclamationCircleIcon } from '@openshift-console/dynamic-plugin-sdk';
import RadioButtonField from './RadioButtonField';
import { FieldProps } from '../pipelines-details/multi-column-field/types';

import './RadioGroupField.scss';

interface RadioGroupOption {
  value: ReactText;
  label: ReactNode;
  isDisabled?: boolean;
  isChecked?: boolean;
  children?: ReactNode;
  activeChildren?: ReactElement;
}

interface RadioGroupFieldProps extends FieldProps {
  isInline?: boolean;
  labelIcon?: ReactElement;
  options: RadioGroupOption[];
  onChange?: (value: ReactText) => void;
}

const RadioGroupField: FC<RadioGroupFieldProps> = ({
  label,
  labelIcon,
  options,
  helpText,
  required,
  isInline,
  onChange,
  ...props
}) => {
  const [field, { touched, error }] = useField(props.name);
  const fieldId = getFieldId(props.name, 'radiogroup');
  const isValid = !(touched && error);
  const errorMessage = !isValid ? error : '';
  return (
    <FormGroup
      className={classNames('osp-radio-group-field', {
        'osp-radio-group-field--inline': isInline,
      })}
      fieldId={fieldId}
      isRequired={required}
      label={label}
      labelHelp={labelIcon}
      isInline={isInline}
    >
      {options.map((option) => {
        const activeChild =
          field.value === option.value && option.activeChildren;
        const staticChild = option.children;

        const description = (activeChild || staticChild) && (
          <div className="osp-radio-group-field__children">
            {staticChild}
            {activeChild}
          </div>
        );

        return (
          <Fragment key={option.value}>
            <RadioButtonField
              {...field}
              {...props}
              value={option.value}
              label={option.label}
              isDisabled={option.isDisabled}
              isChecked={option.isChecked}
              aria-describedby={helpText ? `${fieldId}-helper` : undefined}
              description={description}
              onChange={onChange}
            />
          </Fragment>
        );
      })}
      {/* Rendering this empty leaves a blank line below the group. */}
      {(!isValid || helpText) && (
        <FormHelperText>
          <HelperText>
            {!isValid ? (
              <HelperTextItem
                variant="error"
                icon={<RedExclamationCircleIcon />}
              >
                {errorMessage}
              </HelperTextItem>
            ) : (
              <HelperTextItem>{helpText}</HelperTextItem>
            )}
          </HelperText>
        </FormHelperText>
      )}
    </FormGroup>
  );
};

export default RadioGroupField;
