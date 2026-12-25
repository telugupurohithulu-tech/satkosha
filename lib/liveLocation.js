import * as Location from 'expo-location'
import { Linking, Platform } from 'react-native'
import { supabase } from './supabase'

const MIN_SYNC_INTERVAL_MS = 5 * 60 * 1000 // 5 minutes
let lastSyncAt = 0

export async function getLiveLocationPermissionStatus() {
  try {
    const res = await Location.getForegroundPermissionsAsync()
    return {
      status: res.status, // 'granted' | 'denied' | 'undetermined'
      canAskAgain: res.canAskAgain !== false,
    }
  } catch (_e) {
    return { status: 'undetermined', canAskAgain: true }
  }
}

export async function openDeviceSettings() {
  if (Platform.OS === 'web') return
  try {
    await Linking.openSettings()
  } catch (_e) {
    // Ignore on platforms where settings cannot be opened
  }
}

/**
 * Updates profiles.latitude, profiles.longitude, and profiles.location_updated_at
 * with the user's ACTUAL current GPS location (separate from typed home address).
 * The database trigger trg_profiles_location keeps PostGIS location_point in sync.
 */
export async function syncLiveLocation(userId, { prompt = false, force = false } = {}) {
  if (!userId) return { status: 'no_user' }

  const now = Date.now()
  if (!force && now - lastSyncAt < MIN_SYNC_INTERVAL_MS) {
    return { status: 'throttled' }
  }

  try {
    let perm = await Location.getForegroundPermissionsAsync()
    if (perm.status !== 'granted') {
      if (!prompt) {
        return { status: perm.status, canAskAgain: perm.canAskAgain !== false }
      }
      perm = await Location.requestForegroundPermissionsAsync()
      if (perm.status !== 'granted') {
        return { status: 'denied', canAskAgain: perm.canAskAgain !== false }
      }
    }

    if (Platform.OS !== 'web') {
      const enabled = await Location.hasServicesEnabledAsync()
      if (!enabled) {
        return { status: 'services_off' }
      }
    }

    const position = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.Balanced,
    })

    const latitude = position?.coords?.latitude
    const longitude = position?.coords?.longitude
    if (typeof latitude !== 'number' || typeof longitude !== 'number') {
      return { status: 'error' }
    }

    const updatedAt = new Date().toISOString()
    const { error } = await supabase
      .from('profiles')
      .update({
        latitude,
        longitude,
        location_updated_at: updatedAt,
      })
      .eq('id', userId)

    if (error) {
      return { status: 'error', message: error.message }
    }

    lastSyncAt = now
    return { status: 'updated', latitude, longitude, updatedAt }
  } catch (e) {
    return { status: 'error', message: e?.message }
  }
}
