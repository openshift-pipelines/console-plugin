import type { FC } from 'react';
import { ClusterQueueKind } from '../../types';
import ResourceYAMLEditorViewOnly from '../yaml-editor/ResourceYAMLEditorViewOnly';

type ClusterQueueYAMLTabProps = {
  obj: ClusterQueueKind;
};

const ClusterQueueYAMLTab: FC<ClusterQueueYAMLTabProps> = ({ obj }) => {
  return <ResourceYAMLEditorViewOnly obj={obj} />;
};

export default ClusterQueueYAMLTab;
