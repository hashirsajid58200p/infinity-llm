const { withAndroidManifest, withMainActivity } = require('expo/config-plugins');

const SHARE_HELPER_KOTLIN = `
  private fun rewriteShareIntent(incoming: android.content.Intent?) {
    if (incoming == null) return
    val action = incoming.action ?: return
    if (action == android.content.Intent.ACTION_SEND && incoming.type == "text/plain") {
      val shared = incoming.getStringExtra(android.content.Intent.EXTRA_TEXT)
      if (!shared.isNullOrBlank()) {
        val scheme = "localllmapp"
        incoming.action = android.content.Intent.ACTION_VIEW
        incoming.data = android.net.Uri.Builder()
          .scheme(scheme)
          .authority("share")
          .appendQueryParameter("mode", "send")
          .appendQueryParameter("text", shared)
          .build()
      }
    } else if (
      android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.M &&
      action == android.content.Intent.ACTION_PROCESS_TEXT &&
      incoming.type == "text/plain"
    ) {
      val selected = incoming.getCharSequenceExtra(android.content.Intent.EXTRA_PROCESS_TEXT)?.toString()
      if (!selected.isNullOrBlank()) {
        val scheme = "localllmapp"
        incoming.action = android.content.Intent.ACTION_VIEW
        incoming.data = android.net.Uri.Builder()
          .scheme(scheme)
          .authority("share")
          .appendQueryParameter("mode", "process_text")
          .appendQueryParameter("text", selected)
          .build()
      }
    }
  }
`;

/**
 * Adds Android Share Target (ACTION_SEND text/plain) and Context-Menu AI Action
 * (ACTION_PROCESS_TEXT text/plain) intent filters and forwards shared payloads to
 * Expo Linking (`<scheme>://share?text=...`).
 */
module.exports = function withAndroidShareTarget(config) {
  const scheme = typeof config.scheme === 'string' && config.scheme ? config.scheme : 'localllmapp';

  config = withAndroidManifest(config, (modConfig) => {
    const application = modConfig.modResults.manifest.application?.[0];
    const mainActivity = application?.activity?.find(
      (act) => act.$['android:name'] === '.MainActivity'
    );
    if (!mainActivity) {
      return modConfig;
    }

    mainActivity['intent-filter'] = mainActivity['intent-filter'] || [];

    const hasAction = (actionName) =>
      mainActivity['intent-filter'].some((filter) =>
        filter.action?.some((a) => a.$['android:name'] === actionName)
      );

    if (!hasAction('android.intent.action.SEND')) {
      mainActivity['intent-filter'].push({
        action: [{ $: { 'android:name': 'android.intent.action.SEND' } }],
        category: [{ $: { 'android:name': 'android.intent.category.DEFAULT' } }],
        data: [{ $: { 'android:mimeType': 'text/plain' } }],
      });
    }

    if (!hasAction('android.intent.action.PROCESS_TEXT')) {
      mainActivity['intent-filter'].push({
        action: [{ $: { 'android:name': 'android.intent.action.PROCESS_TEXT' } }],
        category: [{ $: { 'android:name': 'android.intent.category.DEFAULT' } }],
        data: [{ $: { 'android:mimeType': 'text/plain' } }],
      });
    }

    return modConfig;
  });

  config = withMainActivity(config, (modConfig) => {
    let contents = modConfig.modResults.contents;
    if (contents.includes('rewriteShareIntent')) {
      return modConfig;
    }

    const helperBlock = SHARE_HELPER_KOTLIN.replace(/localllmapp/g, scheme);
    contents = contents.replace(
      'override fun onCreate(savedInstanceState: Bundle?) {',
      `${helperBlock}\n  override fun onNewIntent(intent: android.content.Intent) {\n    rewriteShareIntent(intent)\n    super.onNewIntent(intent)\n    setIntent(intent)\n  }\n\n  override fun onCreate(savedInstanceState: Bundle?) {\n    rewriteShareIntent(intent)`
    );

    modConfig.modResults.contents = contents;
    return modConfig;
  });

  return config;
};
