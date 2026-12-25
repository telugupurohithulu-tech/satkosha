import React, { useCallback, useEffect, useState } from 'react'
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StatusBar,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import { supabase } from '../../lib/supabase'
import { getEventTypeLabel, getStrings } from '../../lib/i18n'

const EVENT_TYPES = [
  'Chandi Homam',
  'Japam',
  'Vivaham',
  'Upanayanam',
  'Gruhapravesam',
  'Sraddha Karma',
  'Pratishtha',
  'Temple Seva',
  'Navagraha Shanthulu',
  'Narayanam',
  'Adhishravanam',
  'Devata Prathisthalu',
  'Yaagalu',
]

export default function NotificationPreferencesScreen({ navigation, language }) {
  const t = getStrings(language)
  const [userId, setUserId] = useState(null)
  const [prefsMap, setPrefsMap] = useState({}) // event_type -> { id, is_enabled }
  const [loading, setLoading] = useState(true)
  const [savingType, setSavingType] = useState(null)

  const loadPrefs = useCallback(async () => {
    setLoading(true)
    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return
      setUserId(user.id)

      const { data, error } = await supabase
        .from('notification_preferences')
        .select('id, event_type, is_enabled')
        .eq('rutwik_id', user.id)
      if (error) throw error

      const map = {}
      for (const row of data || []) {
        map[row.event_type] = { id: row.id, is_enabled: Boolean(row.is_enabled) }
      }
      setPrefsMap(map)
    } catch (e) {
      console.log('Load prefs error:', e.message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadPrefs()
  }, [loadPrefs])

  const togglePref = async (eventType, nextValue) => {
    if (!userId) return
    setSavingType(eventType)

    // Optimistic UI update
    const prev = prefsMap[eventType]
    setPrefsMap((curr) => ({
      ...curr,
      [eventType]: { id: prev?.id || null, is_enabled: nextValue },
    }))

    try {
      // Ensure profile row exists (FK requirement)
      const { data: profile } = await supabase
        .from('profiles')
        .select('id')
        .eq('id', userId)
        .maybeSingle()

      if (!profile) {
        setPrefsMap((curr) => ({ ...curr, [eventType]: prev }))
        Alert.alert('Create profile first', 'Save your Purohit profile before setting alert preferences.')
        return
      }

      if (prev?.id) {
        const { error } = await supabase
          .from('notification_preferences')
          .update({ is_enabled: nextValue })
          .eq('id', prev.id)
        if (error) throw error
      } else {
        const { data, error } = await supabase
          .from('notification_preferences')
          .insert({
            rutwik_id: userId,
            event_type: eventType,
            is_enabled: nextValue,
          })
          .select('id, is_enabled')
          .single()
        if (error) throw error
        setPrefsMap((curr) => ({
          ...curr,
          [eventType]: { id: data.id, is_enabled: data.is_enabled },
        }))
      }
    } catch (e) {
      setPrefsMap((curr) => ({ ...curr, [eventType]: prev }))
      Alert.alert('Could not save preference', e.message)
    } finally {
      setSavingType(null)
    }
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <StatusBar barStyle="dark-content" backgroundColor="#F7F1E8" />

      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Ionicons name="arrow-back" size={24} color="#2E2E2E" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{t.eventAlerts}</Text>
        <View style={{ width: 24 }} />
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color="#B85C2E" />
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.content}>
          <Text style={styles.intro}>{t.eventAlertsIntro}</Text>

          {EVENT_TYPES.map((eventType) => {
            const enabled = Boolean(prefsMap[eventType]?.is_enabled)
            return (
              <View key={eventType} style={styles.row}>
                <Text style={styles.rowLabel}>{getEventTypeLabel(eventType, language)}</Text>
                <Switch
                  value={enabled}
                  disabled={savingType === eventType}
                  onValueChange={(val) => togglePref(eventType, val)}
                  trackColor={{ false: '#E8DED1', true: '#D9B679' }}
                  thumbColor={enabled ? '#B85C2E' : '#FFFDF9'}
                />
              </View>
            )
          })}
        </ScrollView>
      )}
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#F7F1E8' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 20, paddingVertical: 14,
    borderBottomWidth: 1, borderBottomColor: '#E8D5BC',
  },
  headerTitle: { fontSize: 18, fontWeight: '700', color: '#2E2E2E' },
  content: { padding: 16, paddingBottom: 36 },
  intro: { fontSize: 13, color: '#76685A', lineHeight: 20, marginBottom: 16 },
  row: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    backgroundColor: '#FFF', borderWidth: 1, borderColor: '#E8D5BC',
    borderRadius: 12, paddingHorizontal: 16, paddingVertical: 12, marginBottom: 9,
  },
  rowLabel: { flex: 1, fontSize: 14, fontWeight: '600', color: '#2E2E2E', marginRight: 10 },
})
