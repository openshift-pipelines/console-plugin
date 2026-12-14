import type { FC } from 'react';
import { Button } from '@patternfly/react-core';
import { useTranslation } from 'react-i18next';
import { PipelineKind } from '../../types';
import {
  AccessReviewResourceAttributes,
  useAccessReview,
  useOverlay,
} from '@openshift-console/dynamic-plugin-sdk';
import { PipelineRunModel } from '../../models';
import { useErrorModal } from '../modals/error-modal';

const loadStartPipelineModals = () => import('../start-pipeline');

type StateProps = {
  impersonate?: {
    kind: string;
    name: string;
    subprotocols: string[];
  };
};

type PipelineStartButtonProps = {
  pipeline: PipelineKind;
  namespace: string;
};

const PipelineStartButton: FC<PipelineStartButtonProps & StateProps> = ({
  pipeline,
  namespace,
  impersonate,
}) => {
  const { t } = useTranslation('plugin__pipelines-console-plugin');
  const launchModal = useOverlay();
  const launchErrorModal = useErrorModal();

  const openPipelineModal = () => {
    loadStartPipelineModals()
      .then(({ startPipelineModal }) => {
        launchModal(startPipelineModal, {
          pipeline,
        });
      })
      .catch((err) => launchErrorModal({ error: err.message }));
  };
  const defaultAccessReview: AccessReviewResourceAttributes = {
    group: PipelineRunModel.apiGroup,
    resource: PipelineRunModel.plural,
    namespace,
    verb: 'create',
  };
  const isAllowed = useAccessReview(defaultAccessReview, impersonate);

  return (
    isAllowed && (
      <Button variant="secondary" onClick={openPipelineModal}>
        {t('Start')}
      </Button>
    )
  );
};

export default PipelineStartButton;
