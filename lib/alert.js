import { Alert, Platform } from 'react-native'

/**
 * Cross-platform alert that works on iOS, Android, AND Expo Web.
 * (React Native's built-in Alert.alert is a no-op on Web.)
 */
export function showAlert(title, message, onOk) {
  if (Platform.OS === 'web') {
    const text = message ? `${title}\n\n${message}` : String(title || '')
    if (typeof window !== 'undefined' && typeof window.alert === 'function') {
      window.alert(text)
    }
    if (onOk) onOk()
    return
  }

  Alert.alert(title, message, onOk ? [{ text: 'OK', onPress: onOk }] : undefined)
}

export function showConfirm(title, message, onConfirm, confirmText = 'Confirm') {
  if (Platform.OS === 'web') {
    const text = message ? `${title}\n\n${message}` : String(title || '')
    if (typeof window !== 'undefined' && typeof window.confirm === 'function') {
      if (window.confirm(text)) onConfirm?.()
    }
    return
  }

  Alert.alert(title, message, [
    { text: 'Cancel', style: 'cancel' },
    { text: confirmText, style: 'destructive', onPress: onConfirm },
  ])
}
