//
//  BleSDK.h
//  BleSDK
//
//  Created by yang sai on 2022/4/27.
//

#import <Foundation/Foundation.h>
#import "BleSDK_Header_V8.h"
#import "DeviceData_V8.h"
@interface BleSDK_V8 : NSObject
/*!
 *  @method sharedManager:
 *
 *  @discussion Singleton pattern 单例模式
 *
 */
+ (BleSDK_V8 * _Nonnull)sharedManager;
/*!

 *  @method GetDeviceTime:

 *

 *  @discussion Get the current time of the device  获取设备当前时间

 *

 *  @return Device command data 设备指令数据

 *

 *  Callback:

 *

 *  deviceData.dataType = GetDeviceTime_V8

 *

 *  deviceData.dicData:

 *  @{

 *      @"deviceTime" : @"2026-05-07 14:30:25" // Device time 设备时间

 *  }

 *

 *  deviceData.dataEnd:

 *  YES : Data finished 数据接收完成

 *

 */
-(NSMutableData* _Nonnull)GetDeviceTime;
/*!
 *  @method SetDeviceTime:
 *  @param deviceTime   Time parameter 时间参数
 *  @discussion Set the current time of the device  设置设备当前时间
 *
 *  DeviceTime_V8:
 *  typedef struct DeviceTime_V8 {
 *      int year;      // Year 年
 *      int month;     // Month 月
 *      int day;       // Day 日
 *      int hour;      // Hour 时
 *      int minute;    // Minute 分
 *      int second;    // Second 秒
 *  } MyDeviceTime_V8;
 *
 *  Callback:
 *
 *  deviceData.dataType = SetDeviceTime_V8
 *
 *  deviceData.dicData:
 *  NULL
 *
 *  deviceData.dataEnd:
 *  YES : Set completed 设置完成
 *
 */
-(NSMutableData* _Nonnull)SetDeviceTime:(MyDeviceTime_V8)deviceTime;

/*!
 *  @method GetPersonalInfo:
 *
 *  @discussion Get personal information from device  获取设备个人信息
 *
 *  @return Device command data 设备指令数据
 *
 *  Callback:
 *
 *  deviceData.dataType = GetPersonalInfo_V8
 *
 *  deviceData.dicData:
 *  @{
 *      @"gender"  : @(1),              // Gender 性别
 *      @"age"     : @(25),             // Age 年龄
 *      @"height"  : @(175),            // Height(cm) 身高(厘米)
 *      @"weight"  : @(70),             // Weight(kg) 体重(公斤)
 *      @"deviceID": @"A1B2C3D4E5F6"    // Device ID 设备ID
 *  }
 *
 *  Gender definition 性别定义:
 *  0 : Female 女
 *  1 : Male   男
 *
 *  Note:
 *  The stride value can be ignored. The device will automatically calculate
 *  stride length based on gender, age and height.
 *  步长字段可忽略，设备会根据性别、年龄和身高自动计算步长。
 *
 *  deviceData.dataEnd:
 *  YES : Data finished 数据接收完成
 *
 */
-(NSMutableData* _Nonnull)GetPersonalInfo;

/*!
 *  @method SetPersonalInfo:
 *  @param personalInfo   Personal basic information parameters 个人基本信息参数
 *  @discussion Set personal information for the device  设置设备个人信息
 *
 *  PersonalInfo_V8:
 *  typedef struct PersonalInfo_V8 {
 *      int gender;    // Gender 性别
 *      int age;       // Age 年龄
 *      int height;    // Height(cm) 身高(厘米)
 *      int weight;    // Weight(kg) 体重(公斤)
 *      int stride;    // Stride(cm) 步长(厘米)
 *  } MyPersonalInfo_V8;
 *
 *  Gender definition 性别定义:
 *  0 : Female 女
 *  1 : Male   男
 *
 *  Note:
 *  The stride value can be ignored. The device will automatically calculate
 *  stride length based on gender, age and height.
 *  步长字段可忽略，设备会根据性别、年龄和身高自动计算步长。
 *
 *  Callback:
 *
 *  deviceData.dataType = SetPersonalInfo_V8
 *
 *  deviceData.dicData:
 *  NULL
 *
 *  deviceData.dataEnd:
 *  YES : Set completed 设置完成
 *
 */
-(NSMutableData* _Nonnull)SetPersonalInfo:(MyPersonalInfo_V8)personalInfo;


/*!
 *  @method GetStepGoal
 *
 *  @discussion Get step goal from device  获取设备步数目标
 *
 *  @return Device command data 设备指令数据
 *
 *  Callback:
 *
 *  deviceData.dataType = GetDeviceGoal_V8
 *
 *  deviceData.dicData:
 *  @{
 *      @"stepGoal" : @(10000)   // Step goal 步数目标
 *  }
 *
 *  deviceData.dataEnd:
 *  YES : Data finished 数据接收完成
 *
 */
-(NSMutableData* _Nonnull)GetStepGoal;

/*!
 *  @method SetStepGoal:
 *  @param stepGoal    Target step value 步数目标值
 *  @discussion Set step goal for device  设置设备步数目标
 *
 *  @return Device command data 设备指令数据
 *
 *  Callback:
 *
 *  deviceData.dataType = SetDeviceGoal_V8
 *
 *  deviceData.dicData:
 *  NULL
 *
 *  deviceData.dataEnd:
 *  YES : Set completed 设置完成
 *
 */
-(NSMutableData* _Nonnull)SetStepGoal:(int)stepGoal;


/*!
 *  @method GetDeviceBatteryLevel
 *
 *  @discussion Get device battery level  获取设备电量
 *
 *  @return Device command data 设备指令数据
 *
 *  Callback:
 *
 *  deviceData.dataType = GetDeviceBattery_V8
 *
 *  deviceData.dicData:
 *  @{
 *      @"batteryLevel" : @(80),   // Battery level (%) 电量百分比
 *      @"isCharging"   : @(0)     // Charging status 是否充电中
 *  }
 *
 *  isCharging definition 是否充电定义:
 *  0 : Not charging 未充电
 *  1 : Charging     充电中
 *
 *  deviceData.dataEnd:
 *  YES : Data finished 数据接收完成
 *
 */
-(NSMutableData * _Nonnull)GetDeviceBatteryLevel;


/*!
 *  @method GetDeviceMacAddress
 *
 *  @discussion Get device MAC address  获取设备MAC地址
 *
 *  @return Device command data 设备指令数据
 *
 *  Callback:
 *
 *  deviceData.dataType = GetDeviceMacAddress_V8
 *
 *  deviceData.dicData:
 *  @{
 *      @"macAddress" : @"AA:BB:CC:DD:EE:FF"   // MAC address MAC地址
 *  }
 *
 *  deviceData.dataEnd:
 *  YES : Data finished 数据接收完成
 *
 */
-(NSMutableData * _Nonnull)GetDeviceMacAddress;



/*!
 *  @method GetDeviceVersion
 *
 *  @discussion Get device version information  获取设备版本信息
 *
 *  @return Device command data 设备指令数据
 *
 *  Callback:
 *
 *  deviceData.dataType = GetDeviceVersion_V8
 *
 *  deviceData.dicData:
 *  @{
 *      @"deviceVersion" : @"1234"   // Device version 设备版本号
 *  }
 *
 *  deviceData.dataEnd:
 *  YES : Data finished 数据接收完成
 *
 */
-(NSMutableData * _Nonnull)GetDeviceVersion;



/*!
 *  @method Reset
 *
 *  @discussion Factory reset device (all device data will be erased)
 *              恢复设备出厂设置（设备所有数据将被清除）
 *
 *  @return Device command data 设备指令数据
 *
 *  Callback:
 *
 *  deviceData.dataType = FactoryReset_V8
 *
 *  deviceData.dicData:
 *  NULL
 *
 *  deviceData.dataEnd:
 *  YES : Reset completed 恢复出厂设置完成
 *
 */
-(NSMutableData * _Nonnull)Reset;

/*!
 *  @method MCUReset
 *
 *  @discussion MCU reset and restart device without deleting stored data
 *              MCU复位并重启设备，不会删除设备存储数据
 *
 *  @return Device command data 设备指令数据
 *
 *  Callback:
 *
 *  deviceData.dataType = MCUReset_V8
 *
 *  deviceData.dicData:
 *  NULL
 *
 *  deviceData.dataEnd:
 *  YES : Reset completed 重启完成
 *
 */
-(NSMutableData * _Nonnull)MCUReset;



/*!
 *  @method GetAutomaticMonitoringWithDataType:
 *  @param dataType
 *         1 : Heart Rate 心率
 *         2 : SpO2 血氧
 *         3 : Temperature 体温
 *         4 : HRV
 *
 *  @discussion Get automatic monitoring settings from device
 *              获取设备自动监测设置
 *
 *  @return Device command data 设备指令数据
 *
 *  Callback:
 *
 *  deviceData.dataType = GetAutomaticMonitoring_V8
 *
 *  deviceData.dicData:
 *  @{
 *      @"workMode"    : @(1),         // Enable status 开关状态
 *      @"startTime"   : @"08:00",     // Start time 开始时间
 *      @"endTime"     : @"23:00",     // End time 结束时间
 *      @"weeks"       : @(127),       // Repeat week 重复星期
 *      @"intervalTime": @(30),        // Interval(min) 监测间隔(分钟)
 *      @"dataType"    : @(1)          // Monitoring type 监测类型
 *  }
 *
 *  workMode definition 开关状态定义:
 *  0 : Disable 关闭
 *  1 : Enable  开启
 *
 *  dataType definition 监测类型定义:
 *  1 : Heart Rate 心率
 *  2 : SpO2 血氧
 *  3 : Temperature 体温
 *  4 : HRV
 *
 *  weeks:
 *  Bit mask for repeat days.
 *  星期重复位标记。
 *
 *  intervalTime:
 *  Automatic monitoring interval in minutes.
 *  自动监测时间间隔，单位：分钟。
 *
 *  deviceData.dataEnd:
 *  YES : Data finished 数据接收完成
 *
 */
-(NSMutableData * _Nonnull)GetAutomaticMonitoringWithDataType:(int)dataType;

/*!
 *  @method SetAutomaticHRMonitoring:
 *  @param automaticMonitoring   Automatic monitoring settings 自动监测设置信息
 *  @discussion Set automatic monitoring settings for device
 *              设置设备自动监测功能
 *
 *  AutomaticMonitoring_V8:
 *  typedef struct AutomaticMonitoring_V8 {
 *      int mode;                  // Enable status 开关状态
 *      int startTime_Hour;        // Start hour 开始小时
 *      int startTime_Minutes;     // Start minute 开始分钟
 *      int endTime_Hour;          // End hour 结束小时
 *      int endTime_Minutes;       // End minute 结束分钟
 *      MyWeeks_V8 weeks;          // Repeat week 重复星期
 *      int intervalTime;          // Interval(min) 监测间隔(分钟)
 *      int dataType;              // Monitoring type 监测类型
 *  } MyAutomaticMonitoring_V8;
 *
 *  mode definition 开关状态定义:
 *  0 : Disable 关闭
 *  1 : Enable  开启
 *
 *  dataType definition 监测类型定义:
 *  1 : Heart Rate 心率
 *  2 : SpO2 血氧
 *  3 : Temperature 体温
 *  4 : HRV
 *
 *  intervalTime:
 *  Automatic monitoring interval in minutes.
 *  自动监测时间间隔，单位：分钟。
 *
 *  Callback:
 *
 *  deviceData.dataType = SetAutomaticMonitoring_V8
 *
 *  deviceData.dicData:
 *  NULL
 *
 *  deviceData.dataEnd:
 *  YES : Set completed 设置完成
 *
 */
-(NSMutableData * _Nonnull)SetAutomaticHRMonitoring:(MyAutomaticMonitoring_V8)automaticMonitoring;




/*!
 *  @method GetAlarmClock
 *
 *  @discussion Get alarm clock information from device
 *              获取设备闹钟信息
 *
 *  @return Device command data 设备指令数据
 *
 *  Callback:
 *
 *  deviceData.dataType = GetAlarmClock_V8
 *
 *  deviceData.dicData:
 *  @{
 *      @"arrayAlarmClock" : @[
 *          @{
 *              @"openOrClose" : @(1),           // Alarm status 闹钟开关状态
 *              @"clockType"   : @(0),           // Alarm type 闹钟类型
 *              @"clockTime"   : @"08:30",       // Alarm time 闹钟时间
 *              @"week"        : @(127),         // Repeat week 重复星期
 *              @"text"        : @"Wake Up",     // Alarm display text 闹钟显示内容
 *              @"textLenght"  : @(7)            // Text length 显示内容长度
 *          }
 *      ]
 *  }
 *
 *  openOrClose definition 开关状态定义:
 *  0 : Disable 关闭
 *  1 : Enable  开启
 *
 *  text:
 *  Display content shown on screen devices when alarm is triggered.
 *  有屏设备闹钟提醒时显示的内容。
 *
 *  textLenght:
 *  Length of alarm display text.
 *  闹钟显示内容长度。
 *
 *  week:
 *  One byte (8 bits), from left to right:
 *  Sunday → Saturday, highest bit is invalid.
 *
 *  一个字节（8位），从左到右依次表示：
 *  周日 → 周六，最高位无效。
 *
 *  Example 示例:
 *  01111111 = Repeat every day 每天重复
 *  01000001 = Sunday + Saturday 周日和周六
 *
 *  deviceData.dataEnd:
 *  NO  : More data available 还有后续数据
 *  YES : Data finished 数据接收完成
 *
 */
-(NSMutableData * _Nonnull)GetAlarmClock;



/*!
 *  @method DeleteAllAlarmClock
 *
 *  @discussion Delete all alarm clocks  删除所有闹钟
 *
 *  @return Device command data 设备指令数据
 *
 *  Callback:
 *
 *  deviceData.dataType = DeleteAllAlarmClock_V8
 *
 *  deviceData.dicData:
 *  NULL
 *
 *  deviceData.dataEnd:
 *  YES : Delete completed 删除完成
 *
 */
-(NSMutableData * _Nonnull)DeleteAllAlarmClock;


/*!
 *  @method SetAlarmClockWithAllClock:
 *  @param arrayClockAlarm   Alarm clock list (max 10 items)
 *                           闹钟列表（最多10个）
 *
 *  Each alarm format:
 *  每个闹钟格式为 NSDictionary:
 *  @{
 *      @"openOrClose" : @(1),        // Alarm status 闹钟开关
 *      @"clockType"   : @(0),        // Alarm type 闹钟类型
 *      @"clockTime"   : @"08:30",    // Alarm time 闹钟时间
 *      @"week"        : @(127),      // Repeat week 重复星期
 *      @"textLenght"  : @(5),        // Text length 显示内容长度
 *      @"text"        : @"Wake"      // Alarm display text 闹钟显示内容
 *  }
 *
 *  @discussion Set all alarm clocks on device (full sync mode)
 *              设置设备闹钟（全量同步模式）
 *
 *  IMPORTANT:
 *  Alarms cannot be added or deleted individually.
 *  The device only supports full replacement of all alarms.
 *
 *  注意：
 *  闹钟不支持单个新增或删除，只能一次性全量设置覆盖。
 *
 *  Maximum 10 alarms supported.
 *  最多支持10个闹钟。
 *
 *  Callback:
 *
 *  deviceData.dataType = SetAlarmClock_V8
 *
 *  deviceData.dicData:
 *  NULL
 *
 *  deviceData.dataEnd:
 *  YES : Set completed 设置完成
 *
 */
-(NSMutableArray<NSMutableData *> * _Nonnull)SetAlarmClockWithAllClock:(nullable NSArray<NSDictionary *> *)arrayClockAlarm;








/*!
 *  @method ppgWithMode:ppgStatus:
 *
 *  @param ppgMode
 *         1 : Start PPG measurement 开启PPG测量
 *         2 : Send measurement result to device 向设备发送测量结果
 *         3 : Stop PPG measurement 停止PPG测量
 *         4 : Send measurement progress to device 发送测量进度
 *         5 : Quit PPG measurement 退出PPG测量
 *
 *  @param ppgStatus
 *         Valid only when ppgMode = 2 or 4
 *
 *         When ppgMode = 2 (result status):
 *         0 : Failed 测量失败
 *         1 : Low result 偏低
 *         2 : Normal result 正常
 *         3 : High result 偏高
 *
 *         When ppgMode = 4 (progress):
 *         0 ~ 100 : Measurement progress percentage 进度百分比
 *
 *  @discussion Control PPG measurement flow
 *              控制PPG测量流程（开启/停止/进度/结果）
 *
 *  IMPORTANT:
 *  This command only controls measurement state.
 *  PPG raw data is returned via a separate data channel.
 *
 *  注意：
 *  此指令仅用于控制PPG测量状态，
 *  PPG原始数据通过另外的数据通道返回。
 *
 *  Callback:
 *
 *  deviceData.dataType:
 *      ppgStartSucessed_V8
 *      ppgStartFailed_V8
 *      ppgResult_V8
 *      ppgStop_V8
 *      ppgMeasurementProgress_V8
 *      ppgQuit_V8
 *
 *  deviceData.dicData:
 *  NULL
 *
 *  deviceData.dataEnd:
 *  YES : State message finished 状态消息完成
 *
 *
 *  ================================
 *  PPG RAW DATA (separate stream)
 *  ================================
 *
 *  deviceData.dataType = realtimePPGData_V8
 *
 *  deviceData.dicData:
 *  @{
 *      @"arrayPPGData" : @[
 *          @(12345),
 *          @(12350),
 *          @(12355)
 *      ]
 *  }
 *
 *  data parsing:
 *  4 bytes per sample (Int32 big-endian)
 *  每个数据占4字节（32位整型）
 *
 *  deviceData.dataEnd:
 *  NO : Continuous streaming 数据持续上报
 *
 */
-(NSMutableData * _Nonnull)ppgWithMode:(int)ppgMode ppgStatus:(int)ppgStatus;



/*!
 *  @method RealTimeDataWithType:
 *  @param dataType
 *         0 : Disable real-time upload 关闭实时数据上传
 *         1 : Upload data when step count changes
 *             当步数变化时上传实时数据（不包含体温数据）
 *
 *  @discussion Enable or disable real-time data upload
 *              开启或关闭实时数据上传
 *
 *  @return Device command data 设备指令数据
 *
 *  Callback:
 *
 *  deviceData.dataType = RealTimeStep_V8
 *
 *  deviceData.dicData:
 *  @{
 *      @"step"                 : @(1024),   // Step count 步数
 *      @"calories"             : @(56.8),   // Calories(kcal) 卡路里(千卡)
 *      @"distance"             : @(1.25),   // Distance(km) 距离(公里)
 *      @"time"                 : @(3600),   // Exercise duration(s) 运动时长(秒)
 *      @"StrengthTrainingTime" : @(600),    // Strength training duration(s) 力量训练时长(秒)
 *      @"heartRate"            : @(72),     // Heart rate(bpm) 心率
 *      @"temperature"          : @(36.5),   // Temperature(°C) 体温
 *      @"spo2"                 : @(98)      // SpO2(%) 血氧
 *  }
 *
 *  Note:
 *  After enabling automatic monitoring via
 *  GetAutomaticMonitoringWithDataType,
 *  real-time heart rate and SpO2 data will also be returned
 *  through this callback.
 *
 *  通过 manualMeasurementWithDataType 开启自动监测后，
 *  实时心率与血氧数据同样会通过该回调返回。
 *
 *  deviceData.dataEnd:
 *  YES : Data finished 数据接收完成
 *
 */
-(NSMutableData * _Nonnull)RealTimeDataWithType:(int8_t)dataType;




/*!
 *  @method manualMeasurementWithDataType:measurementTime:open:
 *
 *  @param dataType
 *         heartRateData_V8 : Heart rate 心率
 *         spo2Data_V8      : SpO2 血氧
 *         hrvData_V8       : HRV（not supported on this device 此设备不支持）
 *
 *  @param measurementTime
 *         Measurement duration in seconds (minimum 30s)
 *         测量时长（单位：秒，最小30秒）
 *
 *  @param isOpen
 *         YES : Start measurement 开始测量
 *         NO  : Stop measurement 停止测量
 *
 *  @discussion Start or stop manual measurement
 *              开启或停止手动测量（心率 / 血氧）
 *
 *  @note
 *  HRV measurement is not supported on this device.
 *  HRV功能在此设备上不生效。
 *
 *  IMPORTANT:
 *  Real-time measurement data will NOT be returned in this callback.
 *  It is delivered through RealTimeDataWithType instead.
 *
 *  注意：
 *  实时测量结果不会通过本接口返回，
 *  而是通过 RealTimeDataWithType 实时上报。
 *
 *  Callback:
 *
 *  deviceData.dataType = DeviceMeasurement_V8
 *
 *  deviceData.dicData:
 *  NULL
 *
 *  deviceData.dataEnd:
 *  YES : Command response completed 指令响应完成
 *
 */
-(NSMutableData * _Nonnull)manualMeasurementWithDataType:(MeasurementDataType_V8)dataType
                                        measurementTime:(int)measurementTime
                                                  open:(BOOL)isOpen;




/*!
 *  @method setECGRealtimeDuringHRVEnabled:
 *
 *  @param enabled
 *         YES : Enable real-time ECG transmission 开启ECG实时数据
 *         NO  : Disable real-time ECG transmission 关闭ECG实时数据
 *
 *  @discussion Enable or disable real-time ECG data transmission during HRV mode
 *              开启/关闭HRV过程中的ECG实时数据传输
 *
 *  @return Device command data 设备指令数据
 *
 *  Callback:
 *
 *  deviceData.dataType = ECG_RawData_V8
 *
 *  deviceData.dicData:
 *  @{
 *      @"packetID"        : @(1),          // Packet ID 数据包ID
 *      @"arrayEcgRawData" : @[             // ECG raw data ECG原始数据
 *          @(12345),
 *          @(12350),
 *          @(12355)
 *      ]
 *  }
 *
 *  Data format:
 *  Each ECG sample is 3 bytes (little-endian)
 *  每个ECG数据占3字节（低位在前）
 *
 *  deviceData.dataEnd:
 *  NO : Continuous streaming 持续数据流
 *
 */
- (NSMutableData * _Nonnull)setECGRealtimeDuringHRVEnabled:(BOOL)enabled;


/*!
 *  @method GetTotalActivityDataWithMode:withStartDate:
 *
 *  @param mode
 *         0x00 : Read latest data (max 50 records)
 *               从最新位置读取（最多50条）
 *
 *         0x02 : Continue reading next batch
 *               继续读取下一批数据（用于超过50条的情况）
 *
 *         0x99 : Delete all activity data
 *               删除所有运动总数据
 *
 *  @param startDate
 *         Start date for reading data
 *         数据读取起始日期
 *
 *         Note:
 *         This date must exactly match a record stored in the device,
 *         otherwise it will be ignored.
 *         必须与设备中某条数据日期完全一致，否则参数无效。
 *
 *  @discussion Get total activity data from device
 *              获取运动总数据
 *
 *  @return Device command data 设备指令数据
 *
 *  Callback:
 *
 *  deviceData.dataType = TotalActivityData_V8
 *
 *  deviceData.dicData:
 *  @{
 *      @"arrayTotalActivityData" : @[
 *          @{
 *              @"date"            : @"2026.05.07", // Date 日期
 *              @"step"            : @(8000),       // Step count 步数
 *              @"exerciseMinutes" : @(60),         // Exercise time(min) 运动时长(分钟)
 *              @"distance"        : @(5.2),        // Distance(km) 距离(公里)
 *              @"calories"        : @(320),        // Calories(kcal) 卡路里
 *              @"goal"            : @"80%",        // Goal completion 目标完成率
 *              @"activeMinutes"   : @(45)          // Active minutes 活动分钟
 *          }
 *      ]
 *  }
 *
 *  dataEnd:
 *  NO  : More data available 还有后续数据
 *  YES : Data finished 数据接收完成
 *
 *  Delete mode (0x99):
 *  When mode = 0x99, deviceData.dicData = NULL
 *  删除模式下返回为空
 *
 */
-(NSMutableData * _Nonnull)GetTotalActivityDataWithMode:(int)mode
                                          withStartDate:(NSDate *)startDate;


/*!
 *  @method GetDetailActivityDataWithMode:withStartDate:
 *
 *  @param mode
 *         0x00 : Read latest data (max 50 records)
 *               从最新位置读取（最多50条）
 *
 *         0x02 : Continue reading next batch
 *               继续读取下一批数据（用于超过50条的情况）
 *
 *         0x99 : Delete all detailed activity data
 *               删除所有详细运动数据
 *
 *  @param startDate
 *         Start date for reading data
 *         数据读取起始日期
 *
 *         Note:
 *         Must exactly match a record date stored in device,
 *         otherwise this parameter is invalid.
 *         必须与设备中某条记录日期完全一致，否则无效。
 *
 *  @discussion Get detailed activity data from device
 *              获取详细运动数据
 *
 *  @return Device command data 设备指令数据
 *
 *  Callback:
 *
 *  deviceData.dataType = DetailActivityData_V8
 *
 *  deviceData.dicData:
 *  @{
 *      @"arrayDetailActivityData" : @[
 *          @{
 *              @"date"     : @"2026.05.07 08:30:00", // Record time 记录时间
 *              @"step"     : @(1200),                // Step count 步数
 *              @"calories" : @(80.5),                // Calories(kcal) 卡路里
 *              @"distance" : @(1.2),                 // Distance(km) 距离
 *              @"arraySteps": @[                     // Step data per interval 分段步数数据
 *                  @(10), @(12), @(8), @(15)
 *              ]
 *          }
 *      ]
 *  }
 *
 *  arraySteps:
 *  Step distribution data over time intervals
 *  时间区间内的步数分布数据
 *
 *  dataEnd:
 *  NO  : More data available 还有后续数据
 *  YES : Data finished 数据接收完成
 *
 *  Delete mode (0x99):
 *  When mode = 0x99, deviceData.dicData = NULL
 *  删除模式返回为空
 *
 */
-(NSMutableData * _Nonnull)GetDetailActivityDataWithMode:(int)mode
                                         withStartDate:(NSDate *)startDate;


/*!
 *  @method GetDetailSleepDataWithMode:withStartDate:
 *
 *  @param mode
 *         0x00 : Read latest sleep data (max 50 records)
 *               从最新位置读取（最多50条）
 *
 *         0x02 : Continue reading next batch
 *               继续读取下一批数据（用于超过50条的情况）
 *
 *         0x99 : Delete all sleep data
 *               删除所有睡眠数据
 *
 *  @param startDate
 *         Start date for reading sleep data
 *         睡眠数据读取起始日期
 *
 *         Note:
 *         Must exactly match a record date stored in device,
 *         otherwise this parameter is invalid.
 *         必须与设备中某条睡眠记录日期完全一致，否则无效。
 *
 *  @discussion Get detailed sleep data from device
 *              获取详细睡眠数据
 *
 *  @return Device command data 设备指令数据
 *
 *  Callback:
 *
 *  deviceData.dataType = DetailSleepData_V8
 *
 *  deviceData.dicData:
 *  @{
 *      @"arrayDetailSleepData" : @[
 *          @{
 *              @"startTime_SleepData" : @"2026.05.07 22:30:00", // Sleep start time 睡眠开始时间
 *              @"totalSleepTime"      : @(420),                 // Total sleep duration 总睡眠时长
 *              @"arraySleepQuality"   : @[@1,@2,@3,@0],         // Sleep stage array 睡眠阶段数组
 *              @"sleepUnitLength"     : @(5)                    // Time unit(min) 时间单位
 *          }
 *      ]
 *  }
 *
 *  arraySleepQuality definition 睡眠状态定义:
 *  1 : Deep Sleep 深睡
 *  2 : Light Sleep 浅睡
 *  3 : REM 睡眠
 *  Other values : Awake 清醒
 *
 *  dataEnd:
 *  NO  : More data available 还有后续数据
 *  YES : Data finished 数据接收完成
 *
 *  Delete mode (0x99):
 *  When mode = 0x99, deviceData.dicData = NULL
 *  删除模式返回为空
 *
 */
-(NSMutableData * _Nonnull)GetDetailSleepDataWithMode:(int)mode
                                       withStartDate:(NSDate *)startDate;



/*!
 *  @method getSleepDetailsAndActivityWithMode:withStartDate:
 *
 *  @param mode
 *         0x00 : Read latest data (max 50 records)
 *               从最新位置读取（最多50条）
 *
 *         0x02 : Continue reading next batch
 *               继续读取下一批数据
 *
 *         0x99 : Delete all sleep details and activity data
 *               删除所有睡眠详细数据 + 活动数据
 *
 *  @param startDate
 *         Start date for reading data
 *         数据读取起始日期
 *
 *         Note:
 *         Must exactly match a record stored in device,
 *         otherwise this parameter is invalid.
 *         必须与设备中某条数据日期完全一致，否则无效。
 *
 *  @discussion Get sleep details and activity data
 *              获取睡眠详细数据 + 活动量数据
 *
 *  @return Device command data 设备指令数据
 *
 *  Data format (BLE packet structure):
 *
 *  Sleep stage definition 睡眠状态定义:
 *  1 : Deep Sleep 深睡
 *  2 : Light Sleep 浅睡
 *  3 : REM 睡眠
 *  Others : Awake 清醒
 *
 *  Callback:
 *
 *  deviceData.dataType = SleepActivityDetail_V8
 *
 *  deviceData.dicData:
 *  @{
 *      @"startTime_SleepData" : @"2026.05.07 22:30:00", // Start time 开始时间
 *      @"totalSleepTime"      : @(240),                 // Sleep duration(min) 睡眠时长
 *      @"arraySleepQuality"   : @[@1,@2,@3,@0],         // Sleep stage array 睡眠阶段
 *      @"arrayActivityData"   : @[@10,@12,@8,@5],       // Activity data 活动量
 *      @"sleepUnitLength"     : @(1)                    // Unit(min) 单位
 *  }
 *
 *  arrayActivityData:
 *  Each value represents activity level for 2 minutes
 *  每个值代表2分钟的活动量
 *
 *  deviceData.dataEnd:
 *  NO  : More data available 还有后续数据
 *  YES : Data finished 数据接收完成
 *
 */
-(NSMutableData * _Nonnull)getSleepDetailsAndActivityWithMode:(int)mode
                                               withStartDate:(NSDate *)startDate;

/*!
 *  @method GetContinuousHRDataWithMode:withStartDate:
 *
 *  @param mode
 *         0x00 : Read latest data (max 50 records)
 *               从最新位置读取（最多50条）
 *
 *         0x02 : Continue reading next batch
 *               继续读取下一批数据
 *
 *         0x99 : Delete all continuous heart rate data
 *               删除所有连续心率数据
 *
 *  @param startDate
 *         Start date for reading data
 *         数据读取起始日期
 *
 *         Note:
 *         Must exactly match a record stored in device,
 *         otherwise this parameter is invalid.
 *         必须与设备中某条数据日期完全一致，否则无效。
 *
 *  @discussion Get continuous heart rate data during exercise
 *              获取运动过程中的连续心率数据
 *
 *  @return Device command data 设备指令数据
 *
 *  Data format:
 *  -----------
 *  Each record:
 *  每条数据包含：
 *  @"date"     : Timestamp 时间
 *  @"arrayHR"  : Continuous HR values 心率数组
 *
 *  arrayHR:
 *  Each value represents heart rate sampled every 5 seconds
 *  每个心率值代表5秒采样一次的连续心率数据
 *
 *  Callback:
 *
 *  deviceData.dataType = DynamicHR_V8
 *
 *  deviceData.dicData:
 *  @{
 *      @"arrayContinuousHR" : @[
 *          @{
 *              @"date"    : @"2026.05.07 18:30:00",
 *              @"arrayHR" : @[@78,@80,@82,@79,@81]
 *          }
 *      ]
 *  }
 *
 *  deviceData.dataEnd:
 *  NO  : More data available 还有后续数据
 *  YES : Data finished 数据接收完成
 *
 *  Delete mode (0x99):
 *  When mode = 0x99, deviceData.dicData = NULL
 *  删除模式返回为空
 *
 */
-(NSMutableData * _Nonnull)GetContinuousHRDataWithMode:(int)mode
                                       withStartDate:(NSDate *)startDate;

/*!
 *  @method GetSingleHRDataWithMode:withStartDate:
 *
 *  @param mode
 *         0x00 : Read latest data (max 50 records)
 *               从最新位置读取（最多50条）
 *
 *         0x02 : Continue reading next batch
 *               继续读取下一批数据
 *
 *         0x99 : Delete all single heart rate data
 *               删除所有单次心率数据
 *
 *  @param startDate
 *         Start date for reading data
 *         数据读取起始日期
 *
 *         Note:
 *         Must exactly match a record stored in device,
 *         otherwise this parameter is invalid.
 *         必须与设备中某条数据日期完全一致，否则无效。
 *
 *  @discussion Get single heart rate data (auto-measured HR records)
 *              获取单次心率数据（自动测量心率记录）
 *
 *  @return Device command data 设备指令数据
 *
 *  Data format:
 *  -----------
 *  Each record:
 *  每条数据：
 *  @"date"      : Timestamp 时间
 *  @"singleHR"  : Heart rate value 心率值
 *
 *  Note:
 *  This data is generated by automatic heart rate measurement.
 *  该数据主要来自自动测量心率功能。
 *
 *  Callback:
 *
 *  deviceData.dataType = StaticHR_V8
 *
 *  deviceData.dicData:
 *  @{
 *      @"arraySingleHR" : @[
 *          @{
 *              @"date"     : @"2026.05.07 12:00:00",
 *              @"singleHR" : @(72)
 *          }
 *      ]
 *  }
 *
 *  deviceData.dataEnd:
 *  NO  : More data available 还有后续数据
 *  YES : Data finished 数据接收完成
 *
 *  Delete mode (0x99):
 *  When mode = 0x99, deviceData.dicData = NULL
 *  删除模式返回为空
 *
 */
-(NSMutableData * _Nonnull)GetSingleHRDataWithMode:(int)mode
                                      withStartDate:(NSDate *)startDate;



/*!
 *  @method GetHRVDataWithMode:withStartDate:
 *
 *  @param mode
 *         0x00 : Read latest data (max 50 records)
 *               从最新位置读取（最多50条）
 *
 *         0x02 : Continue reading next batch
 *               继续读取下一批数据
 *
 *         0x99 : Delete all HRV data
 *               删除所有HRV数据
 *
 *  @param startDate
 *         Start date for reading data
 *         数据读取起始日期
 *
 *         Note:
 *         Must exactly match a record stored in device,
 *         otherwise this parameter is invalid.
 *         必须与设备中某条数据日期完全一致，否则无效。
 *
 *  @discussion Get HRV historical monitoring data
 *              获取HRV历史监测数据
 *
 *  @return Device command data 设备指令数据
 *
 *  Data format:
 *  -----------
 *  Each record:
 *  每条数据包含：
 *
 *  @"date"        : Timestamp 时间
 *  @"hrv"         : HRV value HRV值
 *  @"heartRate"   : Heart rate 心率
 *  @"stress"      : Stress index 压力值
 *  @"systolicBP"  : Systolic blood pressure 收缩压
 *  @"diastolicBP" : Diastolic blood pressure 舒张压
 *
 *  Note:
 *  All values are 1-byte unsigned integers.
 *  所有数值均为1字节无符号整数。
 *
 *  IMPORTANT:
 *  vascularAging is NOT supported on this device.
 *  vascularAging（血管年龄）该设备不支持。
 *
 *  Callback:
 *
 *  deviceData.dataType = HRVData_V8
 *
 *  deviceData.dicData:
 *  @{
 *      @"arrayHrvData" : @[
 *          @{
 *              @"date"        : @"2026.05.07 10:00:00",
 *              @"hrv"         : @(55),
 *              @"heartRate"   : @(72),
 *              @"stress"      : @(40),
 *              @"systolicBP"  : @(120),
 *              @"diastolicBP" : @(80)
 *          }
 *      ]
 *  }
 *
 *  deviceData.dataEnd:
 *  NO  : More data available 还有后续数据
 *  YES : Data finished 数据接收完成
 *
 *  Delete mode (0x99):
 *  When mode = 0x99, deviceData.dicData = NULL
 *  删除模式返回为空
 *
 */
-(NSMutableData * _Nonnull)GetHRVDataWithMode:(int)mode
                               withStartDate:(NSDate *)startDate;




/*!
 *  @method GetAutomaticSpo2DataWithMode:withStartDate:
 *
 *  @param mode
 *         0x00 : Read latest data (max 50 records)
 *               从最新位置读取（最多50条）
 *
 *         0x02 : Continue reading next batch
 *               继续读取下一批数据
 *
 *         0x99 : Delete all automatic SpO2 data
 *               删除所有自动血氧历史数据
 *
 *  @param startDate
 *         Start date for reading data
 *         数据读取起始日期
 *
 *         Note:
 *         Must exactly match a record stored in device,
 *         otherwise this parameter is invalid.
 *         必须与设备中某条数据日期完全一致，否则无效。
 *
 *  @discussion Get automatic SpO2 historical data
 *              获取自动血氧历史数据
 *
 *  @return Device command data 设备指令数据
 *
 *  Data format:
 *  -----------
 *  Each record:
 *  每条数据包含：
 *
 *  @"date"               : Timestamp 时间
 *  @"automaticSpo2Data"  : SpO2 value 血氧值
 *
 *  Additional field in packet:
 *  number (byte[1] + byte[2]*256)
 *  数据编号（内部索引值）
 *
 *  Callback:
 *
 *  deviceData.dataType = AutomaticSpo2Data_V8
 *
 *  deviceData.dicData:
 *  @{
 *      @"arrayAutomaticSpo2Data" : @[
 *          @{
 *              @"date"              : @"2026.05.07 10:00:00",
 *              @"automaticSpo2Data" : @(98)
 *          }
 *      ]
 *  }
 *
 *  deviceData.dataEnd:
 *  NO  : More data available 还有后续数据
 *  YES : Data finished 数据接收完成
 *
 *  Delete mode (0x99):
 *  When mode = 0x99, deviceData.dicData = NULL
 *  删除模式返回为空
 *
 */
-(NSMutableData * _Nonnull)GetAutomaticSpo2DataWithMode:(int)mode
                                        withStartDate:(NSDate *)startDate;






/*!
 *  @method GetTemperatureDataWithMode:withStartDate:
 *
 *  @param mode
 *         0x00 : Read latest data (max 50 records)
 *               从最新位置读取（最多50条）
 *
 *         0x02 : Continue reading next batch
 *               继续读取下一批数据
 *
 *         0x99 : Delete all temperature data
 *               删除所有体温历史数据
 *
 *  @param startDate
 *         Start date for reading data
 *         数据读取起始日期
 *
 *         Note:
 *         Must exactly match a record stored in device,
 *         otherwise this parameter is invalid.
 *         必须与设备中某条数据日期完全一致，否则无效。
 *
 *  @discussion Get historical body temperature data
 *              获取体温历史数据
 *
 *  @return Device command data 设备指令数据
 *
 *  Data format:
 *  -----------
 *  Each record:
 *  每条数据包含：
 *
 *  @"date"        : Timestamp 时间
 *  @"temperature" : Body temperature value 体温值（℃）
 *
 *  Note:
 *  Raw value is 0.1°C unit (value * 0.1)
 *  原始数据单位为0.1℃（需乘0.1转换）
 *
 *  Callback:
 *
 *  deviceData.dataType = TemperatureData_V8
 *
 *  deviceData.dicData:
 *  @{
 *      @"arrayTemperatureData" : @[
 *          @{
 *              @"date"        : @"2026.05.07 10:00:00",
 *              @"temperature" : @(36.5)
 *          }
 *      ]
 *  }
 *
 *  deviceData.dataEnd:
 *  NO  : More data available 还有后续数据
 *  YES : Data finished 数据接收完成
 *
 *  Delete mode (0x99):
 *  When mode = 0x99, deviceData.dicData = NULL
 *  删除模式返回为空
 *
 */
-(NSMutableData * _Nonnull)GetTemperatureDataWithMode:(int)mode
                                       withStartDate:(NSDate *)startDate;


/*!
 *  @method GetPPIDataWithMode:withStartDate:
 *
 *  @param mode
 *         0x00 : Read latest data (max 50 records)
 *               从最新位置读取（最多50条）
 *
 *         0x02 : Continue reading next batch
 *               继续读取下一批数据
 *
 *         0x99 : Delete all PPI data
 *               删除所有PPI历史数据
 *
 *  @param startDate
 *         Start date for reading data
 *         数据读取起始日期
 *
 *         Note:
 *         Must exactly match a record stored in device,
 *         otherwise this parameter is invalid.
 *         必须与设备中某条数据日期完全一致，否则无效。
 *
 *  @discussion Get PPI historical data
 *              获取PPI历史数据
 *
 *  @return Device command data 设备指令数据
 *
 *  Data format:
 *  -----------
 *  Each record:
 *  每条数据包含：
 *
 *  @"date"          : Timestamp 时间
 *  @"groupCount"    : Total groups 总组数
 *  @"currentIndex"  : Current index 当前组索引
 *  @"arrayPPIData"  : PPI value array PPI数据数组
 *
 *  arrayPPIData:
 *  Each value is a 2-byte signed integer (short)
 *  每个值为2字节有符号整数
 *
 *  Callback:
 *
 *  deviceData.dataType = ppiData_V8
 *
 *  deviceData.dicData:
 *  @{
 *      @"arrayPPIData" : @[
 *          @{
 *              @"date"          : @"2026.05.07 10:00:00",
 *              @"groupCount"    : @(5),
 *              @"currentIndex"  : @(1),
 *              @"arrayPPIData"  : @[@(120), @(118), @(121)]
 *          }
 *      ]
 *  }
 *
 *  deviceData.dataEnd:
 *  NO  : More data available 还有后续数据
 *  YES : Data finished 数据接收完成
 *
 *  Delete mode (0x99):
 *  When mode = 0x99, deviceData.dicData = NULL
 *  删除模式返回为空
 *
 */
-(NSMutableData * _Nonnull)GetPPIDataWithMode:(int)mode
                                withStartDate:(NSDate *)startDate;



/*!
 *  @method GetActivityModeDataWithMode:withStartDate:needMETS:
 *
 *  @param mode
 *         0x00 : Read latest data (max 50 records)
 *               从最新位置读取（最多50条）
 *
 *         0x02 : Continue reading next batch
 *               继续读取下一批数据
 *
 *         0x99 : Delete all activity mode data
 *               删除所有运动类型历史数据
 *
 *  @param startDate
 *         Start date for reading data
 *         数据读取起始日期
 *
 *         Note:
 *         Must exactly match a record stored in device,
 *         otherwise this parameter is invalid.
 *         必须与设备中某条数据日期完全一致，否则无效。
 *
 *  @param needMETS
 *         YES : Include METS data 包含METS数据
 *         NO  : Do not include METS 不包含METS数据
 *
 *  @discussion Get sports mode historical data
 *              获取运动类型历史数据
 *
 *  @return Device command data 设备指令数据
 *
 *  Data format:
 *  -----------
 *  Each record:
 *  每条数据包含：
 *
 *  @"date"          : Timestamp 时间
 *  @"activityMode"  : Sport mode type 运动模式类型
 *  @"heartRate"     : Heart rate 心率
 *  @"activeMinutes" : Active time(min) 活动时间(分钟)
 *  @"step"          : Steps 步数
 *  @"calories"      : Calories 卡路里
 *  @"distance"      : Distance 距离
 *  @"paceMinutes"   : Pace minute part 配速(分钟)
 *  @"paceSeconds"   : Pace second part 配速(秒)
 *  @"METS"          : METS value (optional) METS值（可选）
 *
 *  Notes:
 *  - When needMETS = NO, METS field is not included.
 *    当needMETS=NO时，不返回METS字段
 *
 *  - Some packets use 25 bytes, METS requires 26 bytes.
 *    数据包长度可能为25或26字节（取决于是否包含METS）
 *
 *  Callback:
 *
 *  deviceData.dataType = ActivityModeData_V8
 *
 *  deviceData.dicData:
 *  @{
 *      @"arrayActivityModeData" : @[
 *          @{
 *              @"date"         : @"2026.05.07 10:00:00",
 *              @"activityMode" : @(1),
 *              @"heartRate"    : @(120),
 *              @"activeMinutes": @(30),
 *              @"step"         : @(4000),
 *              @"calories"     : @(250.5),
 *              @"distance"     : @(3.2),
 *              @"paceMinutes"  : @(5),
 *              @"paceSeconds"  : @(30),
 *              @"METS"         : @(6.2)   // only if needMETS = YES
 *          }
 *      ]
 *  }
 *
 *  deviceData.dataEnd:
 *  NO  : More data available 还有后续数据
 *  YES : Data finished 数据接收完成
 *
 */
-(NSMutableData * _Nonnull)GetActivityModeDataWithMode:(int)mode
                                        withStartDate:(NSDate *)startDate
                                            needMETS:(BOOL)needMETS;


/*!
 *  @method startActivityMode:WorkMode:ActivityTime:BreathParameter:
 *
 *  @param activityMode
 *         Sport mode type 运动类型
 *
 *  @param workMode
 *         startActivity   : Start activity 开始运动
 *         pauseActivity   : Pause activity 暂停运动
 *         continueActivity: Continue activity 继续运动
 *         stopActivity    : Stop activity 结束运动
 *
 *  @param activityTime
 *         Exercise duration (minutes)
 *         运动时长（单位：分钟）
 *
 *  @param breathParameter
 *         Breath training parameters
 *         呼吸训练参数（仅当 activityMode = Breath 且 workMode = 6 时有效）
 *
 *  @discussion Control multi-sport mode (start / pause / resume / stop)
 *              控制多运动模式（开始 / 暂停 / 继续 / 结束）
 *
 *  @return Device command data 设备指令数据
 *
 *  Callback:
 *
 *  1) Start activity:
 *  deviceData.dataType = StartActivityMode_V8
 *  deviceData.dicData:
 *  @{
 *      @"enterActivityModeSuccess" : @(YES),  // Enter success 是否进入成功
 *      @"startTime"                : @"2026.05.07 10:00:00"
 *  }
 *
 *  2) Pause activity:
 *  deviceData.dataType = PauseActivityMode_V8
 *  deviceData.dicData = NULL
 *
 *  3) Continue activity:
 *  deviceData.dataType = ContinueActivityMode_V8
 *  deviceData.dicData = NULL
 *
 *  4) Stop activity:
 *  deviceData.dataType = StopActivityMode_V8
 *  deviceData.dicData = NULL
 *
 *  deviceData.dataEnd:
 *  YES : Command response completed 指令响应完成
 *
 */
-(NSMutableData * _Nonnull)startActivityMode:(ACTIVITYMODE_V8)activityMode
                                   WorkMode:(WORKMODE_V8)workMode
                               ActivityTime:(int)activityTime
                            BreathParameter:(MyBreathParameter_V8)breathParameter;



/*!
 *  @method getActivityMode
 *
 *  @discussion Get current activity mode of the device
 *              获取设备当前运动模式
 *
 *  @return Device command data 设备指令数据
 *
 *  Callback:
 *
 *  deviceData.dataType = GetActivityMode_V8
 *
 *  deviceData.dicData:
 *  @{
 *      @"activityMode" : @(value),  // Current sport mode 当前运动模式
 *      @"motionState"  : @(value)   // Motion state 运动状态
 *  }
 *
 *  motionState:
 *  Device current activity state (e.g. idle / running / paused / etc.)
 *  设备当前运动状态（如：静止 / 运动中 / 暂停等）
 *
 *  activityMode:
 *  Current selected sport mode
 *  当前运动模式类型
 *
 *  deviceData.dataEnd:
 *  YES : Response completed 指令完成
 *
 */
-(NSMutableData * _Nonnull)getActivityMode;






/*!
 *  @method ClearAllHistoryData
 *
 *  @discussion Clear all historical data on the device
 *              清除设备所有历史数据
 *
 *  @return Device command data 设备指令数据
 *
 *  Callback:
 *
 *  deviceData.dataType = clearAllHistoryData_V8
 *
 *  deviceData.dicData:
 *  NULL
 *
 *  deviceData.dataEnd:
 *  YES : Clear operation completed 清除完成
 *
 *  Note:
 *  This operation will remove all stored historical records
 *  including activity, sleep, HR, HRV, etc.
 *  此操作会清除设备所有历史记录（运动、睡眠、心率、HRV等数据）
 *
 */
-(NSMutableData * _Nonnull)ClearAllHistoryData;


/*!
 *  @method DataParsingWithData:
 *  @param bleData Data returned by the watch  手环返回的数据
 *  @discussion  data analysis 数据解析
 *
 */
-(DeviceData_V8* _Nonnull)DataParsingWithData:(NSData*_Nullable)bleData;
@end
