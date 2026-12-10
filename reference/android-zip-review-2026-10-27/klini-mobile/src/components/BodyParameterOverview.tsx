import React, { type ReactNode } from 'react';
import { Text, View } from 'react-native';
import BodyParameterListRow from './BodyParameterListRow';
import AppleHealthLiveReadings, { AppleHealthReadingsList } from './AppleHealthLiveReadings';
import { colors, Icon } from './ui';
import { BODY_PARAMETERS, filterBodyParameterReadings, formatBodyParameterValue, emptyBodyParameterFilters, type BodyParameterKind, type BodyParameterReading, type BodyParameterFilters } from '../domain/bodyParameters';
import { parameterHealthCategory, parameterJcKind, type ParameterSourceSelection } from '../domain/parameterSources';
import type { AppleHealthPreferences, HealthCategory } from '../domain/appleHealth';
import type { LinkedHealthDevice } from '../domain/linkedHealthDevices';
import type { JcVitalReadings } from '../domain/jcVital';
import type { TranstekWeightReading } from '../domain/transtek';

type Props = {
  selections: Record<BodyParameterKind, ParameterSourceSelection>; explicitKinds: BodyParameterKind[];
  healthPreferences: AppleHealthPreferences; healthActive: boolean;
  jcDevice: {id:string;name:string}|null; jcReadings:JcVitalReadings;
  transtekDevice?: {id:string;name:string}|null; transtekReading?:TranstekWeightReading;
  linkedDevices:LinkedHealthDevice[]; readings:BodyParameterReading[]; allReadings:BodyParameterReading[];
  tab:'all'|'favorites'; filters:BodyParameterFilters; onOpenHistory:(kind:BodyParameterKind)=>void;
};

/** The overview and every parameter history use the same effective source. */
export default function BodyParameterOverview({selections:parameterSelections,explicitKinds,healthPreferences,healthActive,jcDevice,jcReadings,transtekDevice,transtekReading,linkedDevices,readings,allReadings,tab,filters:listFilters,onOpenHistory:openHistory}:Props){
  const listFiltersActive = Object.keys(emptyBodyParameterFilters).some(key => listFilters[key as keyof BodyParameterFilters] !== emptyBodyParameterFilters[key as keyof BodyParameterFilters]);
  const healthOverrides: Partial<Record<HealthCategory, ReactNode>> = {};
  const healthSelected: HealthCategory[] = [];
  const healthSources = { ...healthPreferences.sources };
  const savedRows = new Map<BodyParameterKind, ReactNode>();
  let visibleRows = 0;
  for (const definition of BODY_PARAMETERS) {
    const { kind } = definition;
    const category = parameterHealthCategory(kind);
    const choice = parameterSelections[kind];
    const optional = kind === 'resting-heart-rate' || kind === 'activity';
    const visibleKind = (!optional || explicitKinds.includes(kind) || readings.some(reading => reading.kind === kind) || !!category && healthActive && healthPreferences.selected.includes(category))
      && (tab === 'all' || readings.some(reading => reading.kind === kind && reading.favorite));
    if (!visibleKind) { if (category) healthOverrides[category] = null; continue; }
    const eligibleApple = category && choice.provider === 'apple-health' && healthActive && healthPreferences.selected.includes(category) && healthPreferences.requested.includes(category) && !listFiltersActive;
    if (eligibleApple) {
      healthSelected.push(category);
      healthSources[category] = choice.source;
      visibleRows++;
      continue;
    }
    // Overview filters explicitly search saved records, independently of a live source.
    const candidates = listFiltersActive || choice.provider === 'saved' ? filterBodyParameterReadings(allReadings.filter(reading => reading.kind === kind && (listFiltersActive || choice.provider === 'saved' && (!choice.source || reading.source === choice.source))), listFilters) : [];
    const saved = candidates.find(reading => reading.origin !== 'demo') ?? candidates[0];
    const jcKind = parameterJcKind(kind);
    const deviceReading = !listFiltersActive && choice.provider === 'jc-vital-v8' && jcKind && !!jcDevice && jcDevice?.id === choice.deviceId && jcReadings[jcKind]?.deviceId === choice.deviceId ? jcReadings[jcKind] : undefined;
    const scaleReading = !listFiltersActive && kind === 'weight' && choice.provider === 'transtek' && transtekDevice?.id === choice.deviceId && transtekReading?.deviceId === choice.deviceId ? transtekReading : undefined;
    if (listFiltersActive && !saved) { if (category) healthOverrides[category] = null; continue; }
    const sourceName = saved?.source ?? (choice.provider === 'jc-vital-v8' ? linkedDevices.find(device => device.id === choice.deviceId)?.name ?? 'JC Vital V8' : choice.provider === 'transtek' ? linkedDevices.find(device => device.provider === 'transtek' && device.id === choice.deviceId)?.name ?? 'Transtek' : choice.provider === 'apple-health' ? choice.source?.name ?? 'Apple Salud' : choice.source ?? 'Manual');
    const value = scaleReading ? scaleReading.weightKg.toLocaleString('es-MX', { maximumFractionDigits: 2 }) : deviceReading ? deviceReading.value.toLocaleString('es-MX', { maximumFractionDigits: 1 }) : saved ? formatBodyParameterValue(saved) : '—';
    const id = category && kind !== 'heart-rate' ? `apple-health-row-${category}` : `body-row-${kind}`;
    const row = <BodyParameterListRow key={kind} testID={id} label={definition.label} icon={definition.icon} value={value} unit={saved || deviceReading || scaleReading ? definition.unit : undefined} source={saved || deviceReading || scaleReading ? sourceName : 'Sin lectura'} sourceIcon={choice.provider === 'transtek' ? 'scale-outline' : 'watch-outline'} accessibilityLabel={`${definition.label}, ${saved || deviceReading || scaleReading ? `${value} ${definition.unit}` : 'Sin lectura'}, fuente ${sourceName}${saved?.origin === 'demo' ? ', dato de ejemplo' : ''}`} onPress={() => openHistory(kind)} />;
    if (category) healthOverrides[category] = row; else savedRows.set(kind, row);
    visibleRows++;
  }

  return <>
    {healthSelected.length ? <AppleHealthLiveReadings key={healthSelected.join()+JSON.stringify(healthSources)} sources={healthSources} selected={healthSelected} onOpenHistory={category=>{const definition=BODY_PARAMETERS.find(item=>parameterHealthCategory(item.kind)===category);if(definition)openHistory(definition.kind);}} overrides={healthOverrides}/>
      : <AppleHealthReadingsList selected={[]} overrides={healthOverrides} readings={[]} loading={false} failed={false}/>}
    {BODY_PARAMETERS.filter(item=>!parameterHealthCategory(item.kind)).map(item=>savedRows.get(item.kind))}
    {!visibleRows&&<View style={{paddingVertical:32,alignItems:'center',gap:12}}><Icon name={listFiltersActive?'filter':tab==='favorites'?'heart':'activity'} size={28} color={colors.teal}/><Text style={{fontSize:16,fontWeight:'600',color:colors.navy}}>{listFiltersActive?'No hay registros':tab==='favorites'?'Aún no hay favoritos':'Aún no hay registros'}</Text><Text style={{color:'#748DA8',fontSize:12,lineHeight:18}}>{listFiltersActive?'Prueba con otros filtros o bórralos para ver los parámetros.':tab==='favorites'?'Abre un parámetro y márcalo como favorito.':'Agrega una medición corporal para comenzar.'}</Text></View>}
  </>;
}
