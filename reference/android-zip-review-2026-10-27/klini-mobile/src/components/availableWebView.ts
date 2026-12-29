import { Platform, UIManager } from 'react-native';
import type { WebView as WebViewType } from 'react-native-webview';

// Some older builds lack the native web view. Keep the rest of the app accessible.
export function availableWebView(): typeof WebViewType | null {
  if (Platform.OS === 'web') return null;
  try {
    if (!UIManager.getViewManagerConfig('RNCWebView')) return null;
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- Load only after verifying the native module.
    return (require('react-native-webview') as typeof import('react-native-webview')).WebView;
  } catch { return null; }
}
