const { withEntitlementsPlist } = require('@expo/config-plugins');

/**
 * Adds the App Group entitlement (`group.com.boundless.app`) to iOS builds
 * so Boundless and its SwiftUI WidgetKit extension can share state.
 */
module.exports = function withBoundlessWidgets(config) {
  return withEntitlementsPlist(config, (modConfig) => {
    const groups = modConfig.modResults['com.apple.security.application-groups'] || [];
    if (!groups.includes('group.com.boundless.app')) {
      groups.push('group.com.boundless.app');
    }
    modConfig.modResults['com.apple.security.application-groups'] = groups;
    return modConfig;
  });
};
