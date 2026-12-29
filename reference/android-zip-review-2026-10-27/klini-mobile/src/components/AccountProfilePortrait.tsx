import React, { useState } from 'react';
import { Image, type ImageSourcePropType, StyleSheet, Text, View } from 'react-native';
import { colors } from './ui';

type ProfilePhotoIdentity = { profileId?: string; ownerId?: string; professional?: boolean };

const photos: Record<string, ImageSourcePropType> = {
  'patient-sofia': require('../../assets/account-sofia.png'),
  'demo-mateo': require('../../assets/account-mateo.png'),
  'demo-valentina': require('../../assets/account-valentina.png'),
  'demo-max': require('../../assets/account-max.png'),
  'demo-luna': require('../../assets/account-luna.png'),
};

/** Fictional account photos are limited to the known design fixtures. */
export function getAccountDemoPhoto({ profileId, ownerId, professional }: ProfilePhotoIdentity): ImageSourcePropType | undefined {
  if (professional) return ownerId === 'patient-sofia' ? photos['patient-sofia'] : undefined;
  return profileId && Object.hasOwn(photos, profileId) ? photos[profileId] : undefined;
}

export default function AccountProfilePortrait({ profileId, ownerId, professional, initials, size = 36, testID }: ProfilePhotoIdentity & {
  initials: string;
  size?: number;
  testID?: string;
}) {
  const source = getAccountDemoPhoto({ profileId, ownerId, professional });
  const [failedSource, setFailedSource] = useState<ImageSourcePropType>();
  const dimensions = { width: size, height: size, borderRadius: size / 2 };
  return <View testID={testID} pointerEvents="none" accessible={false} accessibilityElementsHidden
    importantForAccessibility="no-hide-descendants" aria-hidden style={[s.avatar, dimensions]}>
    {source && failedSource !== source ? <Image testID={testID ? `${testID}-image` : undefined} accessible={false}
      source={source} resizeMode="cover" fadeDuration={0} onError={() => setFailedSource(source)} style={dimensions} />
      : <Text maxFontSizeMultiplier={1.5} style={[s.initials, { fontSize: size >= 42 ? 14 : 12 }]}>{initials}</Text>}
  </View>;
}

const s = StyleSheet.create({
  avatar: { flexShrink: 0, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: '#E2F7F4' },
  initials: { color: colors.tealDark, fontWeight: '600' },
});
