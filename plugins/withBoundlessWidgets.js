const {
  withEntitlementsPlist,
  withAndroidManifest,
} = require('@expo/config-plugins');

/**
 * Configures iOS App Group (`group.com.boundless.app`) for WidgetKit state sharing
 * and hardens Android manifest backup behavior without touching notification metadata.
 */
module.exports = function withBoundlessWidgets(config) {
  let nextConfig = withEntitlementsPlist(config, (modConfig) => {
    const groups = modConfig.modResults['com.apple.security.application-groups'] || [];
    if (!groups.includes('group.com.boundless.app')) {
      groups.push('group.com.boundless.app');
    }
    modConfig.modResults['com.apple.security.application-groups'] = groups;
    return modConfig;
  });

  nextConfig = withAndroidManifest(nextConfig, (modConfig) => {
    const manifest = modConfig.modResults;
    const applications = manifest?.manifest?.application;
    if (Array.isArray(applications) && applications.length > 0) {
      applications[0].$ = applications[0].$ || {};
      applications[0].$['android:allowBackup'] = 'false';
    }
    return modConfig;
  });

  return nextConfig;
};
