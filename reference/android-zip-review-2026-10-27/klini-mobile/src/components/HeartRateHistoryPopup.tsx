import React from 'react';
import BodyParameterHistoryPopup, { type BodyParameterHistoryPopupProps } from './BodyParameterHistoryPopup';
import type { HeartRateSourceSelection } from '../domain/heartRateSource';

type Props = Omit<BodyParameterHistoryPopupProps, 'kind' | 'selection' | 'onSelectSource' | 'legacySavedChoices'> & {
  selection: HeartRateSourceSelection;
  onSelectSource: (selection: HeartRateSourceSelection) => Promise<void>;
};

/** Compatibility entry point; every parameter uses the same actual history layout. */
export default function HeartRateHistoryPopup(props: Props) {
  return <BodyParameterHistoryPopup {...props} kind="heart-rate" legacySavedChoices onSelectSource={selection => selection.provider === 'transtek' ? Promise.reject(new Error('Esta fuente solo admite Peso.')) : props.onSelectSource(selection.provider === 'saved' ? { provider: 'saved' } : selection)} />;
}
