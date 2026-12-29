import { StyleSheet } from 'react-native';

// Keep the overview's established size even when a menu has only a few rows.
export function walletSheetLayout(viewportHeight: number, safeTop: number, fontScale = 1) {
  const maxHeight = Math.max(0, viewportHeight - safeTop - 26);
  return { maxHeight, height: Math.min(maxHeight, 768 * Math.max(1, fontScale)) };
}

export const walletSheetStyles = StyleSheet.create({
  root: { flex: 1 },
  position: { flex: 1, justifyContent: 'flex-end' },
  sheet: { width: '100%', maxWidth: 560, alignSelf: 'center', backgroundColor: 'white', borderTopLeftRadius: 28,
    borderTopRightRadius: 28, overflow: 'hidden', flexShrink: 1 },
});
