import React, { useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import InsuranceCardLayout, { DEFAULT_INSURANCE_CARD_METRICS, InsuranceCardBrand, insuranceCardStyles as card } from './InsuranceCardLayout';
import type { InsuranceCardMeasure, InsuranceCardMetrics } from './InsuranceCardLayout';
import { colors, Icon } from './ui';

type Props = { holder: string; institutionName?: string; testID?: string; layout?: InsuranceCardMetrics; onMeasure?: InsuranceCardMeasure };

/** Decorative local coverage card; its surrounding row owns navigation and accessibility. */
export default function PublicInsuranceCard({ holder, institutionName = 'IMSS Bienestar', testID = 'public-insurance-card',
  layout = DEFAULT_INSURANCE_CARD_METRICS, onMeasure }: Props) {
  const [logoFailed, setLogoFailed] = useState(false);
  const imssBienestar = institutionName.trim().toLocaleLowerCase('es-MX') === 'imss bienestar';
  return <InsuranceCardLayout variant="public" testID={testID} layout={layout} onMeasure={onMeasure} decorative
    top={<View style={card.top}>
      <InsuranceCardBrand testID={testID} color={colors.navy} />
      <Text style={s.caption}>Cobertura pública</Text>
    </View>}
    middle={<View style={s.institution}>
        {imssBienestar && !logoFailed ? <>
          <Image testID={`${testID}-institution-symbol`} accessible={false} source={require('../../assets/public-insurance/imss-bienestar-symbol.png')}
            resizeMode="contain" onError={() => setLogoFailed(true)} style={s.institutionSymbol} />
          <View style={s.institutionText}>
            <Image testID={`${testID}-institution-logo`} accessible={false} source={require('../../assets/public-insurance/imss-bienestar-wordmark.png')}
              resizeMode="contain" onError={() => setLogoFailed(true)} style={s.institutionWordmark} />
            <Text style={s.services}>Servicios públicos de salud</Text>
          </View>
        </> : <>
          <Icon name="shield-outline" size={34} color="#005C56" />
          <View style={s.institutionText}><Text testID={`${testID}-institution-name`} style={s.institutionName}>{institutionName}</Text>
            <Text style={s.services}>Servicios públicos de salud</Text></View>
        </>}
    </View>}
    bottom={<View style={card.bottom}>
      <View style={card.member}>
        <View style={{ minHeight: layout.holder }}><Text testID={`${testID}-holder`} style={[card.holder, s.holder]}
          onLayout={({ nativeEvent: { layout: measured } }) => onMeasure?.('holder', measured.height)}>{holder.toLocaleUpperCase('es-MX')}</Text></View>
        <Text style={[card.number, card.invisible]} accessible={false}>{'\u00A0'}</Text>
      </View>
      <View style={[card.divider, card.invisible]} />
      <View style={[card.expiry, card.invisible]} accessible={false}>
        <Text style={card.expiryLabel}>{'\u00A0'}</Text><Text style={card.expiryValue}>{'\u00A0'}</Text>
      </View>
      <View style={card.insurer}>
        <Text numberOfLines={1} style={[card.insurerCaption, card.invisible]} accessible={false}>{'\u00A0'}</Text>
        <View style={s.viewData}><Text style={s.viewDataText}>Ver datos</Text><Icon name="arrow-forward" size={20} color={colors.navy} /></View>
      </View>
    </View>} />;
}

const s = StyleSheet.create({
  caption: { color: colors.navy, fontSize: 10.5, lineHeight: 15, paddingTop: 2, flexShrink: 1, textAlign: 'right' },
  institution: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  institutionSymbol: { width: 38, height: 38, tintColor: '#005C56' },
  institutionText: { flex: 1, minWidth: 0, gap: 1 },
  institutionWordmark: { width: '100%', maxWidth: 25 * 220 / 26, height: 25, alignSelf: 'flex-start', tintColor: '#005C56' },
  institutionName: { color: '#005C56', fontSize: 19, lineHeight: 24, fontWeight: '700' },
  services: { color: '#00635D', fontSize: 11.5, lineHeight: 16 },
  holder: { color: colors.navy },
  viewData: { width: 76, minHeight: 43, alignSelf: 'flex-end', flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 4 },
  viewDataText: { color: colors.navy, fontSize: 11.5, lineHeight: 16, flexShrink: 1 },
});
