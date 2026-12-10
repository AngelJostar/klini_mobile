#import <Foundation/Foundation.h>

NS_ASSUME_NONNULL_BEGIN

/** Foundation-only bridge; the vendor SDK is private to the implementation. */
@interface KJVCodec : NSObject
+ (BOOL)available NS_SWIFT_NAME(isAvailable());
+ (nullable NSData *)readCommand:(NSString *)kind NS_SWIFT_NAME(readCommand(kind:));
+ (nullable NSDictionary<NSString *, id> *)parse:(NSData *)data NS_SWIFT_NAME(parse(data:));
/** Only the three documented V8 automatic-monitoring types are configurable. */
+ (nullable NSData *)monitoringReadCommand:(NSInteger)dataType NS_SWIFT_NAME(monitoringReadCommand(dataType:));
+ (nullable NSData *)monitoringSetCommand:(NSInteger)minutes dataType:(NSInteger)dataType NS_SWIFT_NAME(monitoringSetCommand(minutes:dataType:));
/** Bounds-checked control decoder; no vendor raw-pointer parser is used. */
+ (nullable NSDictionary<NSString *, id> *)parseMonitoring:(NSData *)data NS_SWIFT_NAME(parseMonitoring(data:));
@end

NS_ASSUME_NONNULL_END
