#import <React/RCTBridgeModule.h>

@interface RCT_EXTERN_MODULE(BoundlessWidget, NSObject)

RCT_EXTERN_METHOD(updateWidgetData:(NSString *)jsonPayload)
RCT_EXTERN_METHOD(refreshWidgets)
RCT_EXTERN_METHOD(syncWidgetsFromServer)
RCT_EXTERN_METHOD(clearWidgetData)

@end
