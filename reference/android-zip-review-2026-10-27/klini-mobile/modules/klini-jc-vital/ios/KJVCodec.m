#import "KJVCodec.h"
#import <TargetConditionals.h>
#if !TARGET_OS_SIMULATOR
#import "vendor/BleSDK_V8.h"

// Checked against the supplied library's opcode dispatch and record loops.
// The vendor parser reads raw pointers; Objective-C exceptions cannot catch
// an out-of-bounds native read, so validate its framing before calling it.
static BOOL KJVIsSupportedReadFrame(NSData *data) {
  const NSUInteger length = data.length;
  if (length < 2 || length > 512) return NO;
  const uint8_t *bytes = data.bytes;
  NSUInteger stride;
  switch (bytes[0]) {
    case 0x13: // Battery parser accesses both battery and charging bytes.
      return length >= 3;
    case 0x51: stride = 27; break; // Total daily activity.
    case 0x55: // Static HR and automatic SpO2 have ten-byte records.
    case 0x66: stride = 10; break;
    case 0x62: stride = 11; break; // Temperature.
    case 0x53:
      // The library selects its long sleep format only for these lengths.
      stride = length == 130 || length == 132 ? 130 : 34;
      break;
    default:
      return NO;
  }
  // Historical responses may be an empty two-byte end marker or contain
  // complete records followed by the same two-byte termination suffix.
  const NSUInteger remainder = length % stride;
  if (remainder != 0 && remainder != 2) return NO;
  if (bytes[0] == 0x53) {
    for (NSUInteger offset = 0; offset + stride <= length; offset += stride) {
      // Sleep's byte9 declares how many quality bytes the parser reads from
      // byte10. Both the short and long formats must stay in their record.
      if (bytes[offset + 9] > stride - 10) return NO;
    }
  }
  return YES;
}
#endif

@implementation KJVCodec
+ (BOOL)available {
#if TARGET_OS_SIMULATOR
  return NO;
#else
  return YES;
#endif
}

+ (NSData *)readCommand:(NSString *)kind {
#if TARGET_OS_SIMULATOR
  return nil;
#else
  BleSDK_V8 *sdk = [BleSDK_V8 sharedManager];
  // Fixed read modes only. No arbitrary command bytes, setters, mode0x99 or DFU.
  if ([kind isEqualToString:@"battery"]) return [sdk GetDeviceBatteryLevel];
  if ([kind isEqualToString:@"heart-rate"]) return [sdk GetSingleHRDataWithMode:0 withStartDate:nil];
  if ([kind isEqualToString:@"steps"]) return [sdk GetTotalActivityDataWithMode:0 withStartDate:nil];
  if ([kind isEqualToString:@"sleep"]) return [sdk GetDetailSleepDataWithMode:0 withStartDate:nil];
  if ([kind isEqualToString:@"oxygen"]) return [sdk GetAutomaticSpo2DataWithMode:0 withStartDate:nil];
  if ([kind isEqualToString:@"temperature"]) return [sdk GetTemperatureDataWithMode:0 withStartDate:nil];
  return nil;
#endif
}

+ (NSData *)monitoringReadCommand:(NSInteger)dataType {
#if TARGET_OS_SIMULATOR
  return nil;
#else
  if (dataType < 1 || dataType > 3) return nil;
  return [[BleSDK_V8 sharedManager] GetAutomaticMonitoringWithDataType:(int)dataType];
#endif
}

+ (NSData *)monitoringSetCommand:(NSInteger)minutes dataType:(NSInteger)dataType {
#if TARGET_OS_SIMULATOR
  return nil;
#else
  if (dataType < 1 || dataType > 3 || !(minutes == 5 || minutes == 15 || minutes == 30 || minutes == 60)) return nil;
  MyAutomaticMonitoring_V8 settings = {0};
  // The vendor demo/struct defines 2 as interval monitoring. Mode 1 is continuous.
  settings.mode = 2;
  settings.startTime_Hour = 0;
  settings.startTime_Minutes = 0;
  settings.endTime_Hour = 23;
  settings.endTime_Minutes = 59;
  settings.weeks.sunday = YES;
  settings.weeks.monday = YES;
  settings.weeks.Tuesday = YES;
  settings.weeks.Wednesday = YES;
  settings.weeks.Thursday = YES;
  settings.weeks.Friday = YES;
  settings.weeks.Saturday = YES;
  settings.intervalTime = (int)minutes;
  settings.dataType = (int)dataType;
  return [[BleSDK_V8 sharedManager] SetAutomaticHRMonitoring:settings];
#endif
}

+ (NSDictionary<NSString *, id> *)parseMonitoring:(NSData *)data {
  // 0x2A ACK contains no parameter identity or success value. A subsequent
  // identity-matched 0x2B readback is mandatory before confirming a setting.
  if (data.length < 1 || data.length > 512) return nil;
  const uint8_t *bytes = data.bytes;
  if (bytes[0] == 0x2A) return @{ @"operation": @"set" };
  if (bytes[0] != 0x2B || data.length < 10) return nil;
  const NSInteger dataType = bytes[9];
  const NSInteger mode = bytes[1];
  if (dataType < 1 || dataType > 3 || mode > 2 || (bytes[6] & 0x80) != 0) return nil;
  NSInteger times[4];
  for (NSUInteger index = 0; index < 4; index++) {
    const uint8_t byte = bytes[index + 2];
    if ((byte & 0x0F) > 9 || (byte >> 4) > 9) return nil;
    times[index] = (byte >> 4) * 10 + (byte & 0x0F);
    if (times[index] > (index % 2 == 0 ? 23 : 59)) return nil;
  }
  return @{
    @"operation": @"get", @"dataType": @(dataType),
    @"settings": @{
      @"mode": @(mode), @"intervalMinutes": @(bytes[7] | ((NSUInteger)bytes[8] << 8)),
      @"startTime": [NSString stringWithFormat:@"%02ld:%02ld", (long)times[0], (long)times[1]],
      @"endTime": [NSString stringWithFormat:@"%02ld:%02ld", (long)times[2], (long)times[3]],
      @"weekMask": @(bytes[6])
    }
  };
}

+ (NSDictionary<NSString *, id> *)parse:(NSData *)data {
#if TARGET_OS_SIMULATOR
  return nil;
#else
  if (!KJVIsSupportedReadFrame(data)) return nil;
  @try {
    DeviceData_V8 *decoded = [[BleSDK_V8 sharedManager] DataParsingWithData:data];
    switch (decoded.dataType) {
      case GetDeviceBattery_V8:
      case StaticHR_V8:
      case TotalActivityData_V8:
      case DetailSleepData_V8:
      case AutomaticSpo2Data_V8:
      case TemperatureData_V8:
        break;
      default:
        return nil;
    }
    NSDictionary *payload = decoded.dicData ?: @{};
    if (![payload isKindOfClass:NSDictionary.class] || ![NSJSONSerialization isValidJSONObject:payload]) return nil;
    NSError *error = nil;
    NSData *json = [NSJSONSerialization dataWithJSONObject:payload options:0 error:&error];
    if (error || !json || json.length > 65536) return nil;
    // Roundtrip strips native proxies and rejects non-JSON values before JS sees them.
    NSDictionary *safe = [NSJSONSerialization JSONObjectWithData:json options:0 error:&error];
    if (error || ![safe isKindOfClass:NSDictionary.class]) return nil;
    return @{ @"dataType": @((NSInteger)decoded.dataType), @"dataEnd": @(decoded.dataEnd), @"payload": safe };
  } @catch (NSException *exception) {
    // Never log a vendor exception or raw BLE packet (may contain measurements).
    return nil;
  }
#endif
}
@end
