import React, { useEffect, useState } from 'react'
import {
  ActivityIndicator,
  Alert,
  Linking,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import { supabase } from '../../lib/supabase'

const formatDateLong = (timestamp) => {
  if (!timestamp) return 'Date TBD'
  const d = new Date(timestamp)
  return d.toLocaleDateString('en-US', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
}

const formatTime = (timestamp) => {
  if (!timestamp) return ''
  const d = new Date(timestamp)
  const h = d.getHours()
  const m = String(d.getMinutes()).padStart(2, '0')
  const ampm = h >= 12 ? 'PM' : 'AM'
  return `${h % 12 || 12}:${m} ${ampm}`
}

const formatTimeUntil = (timestamp) => {
  if (!timestamp) return ''
  const diffMin = Math.floor((new Date(timestamp) - new Date()) / 60000)
  if (diffMin < 0) return 'Started'
  if (diffMin < 60) return `Starts in ${diffMin}m`
  const days = Math.floor(diffMin / 1440)
  const hours = Math.floor((diffMin % 1440) / 60)
  const mins = diffMin % 60
  if (days > 0) return `Starts in ${days}d ${hours}h`
  return `Starts in ${hours}h ${mins}m`
}

export default function EventDetailScreen({ route, navigation }) {
  const { event } = route.params
  const [userId, setUserId] = useState(null)
  const [existingApp, setExistingApp] = useState(null)
  const [checkingApp, setCheckingApp] = useState(true)
  const [message, setMessage] = useState('')
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    const checkApplication = async () => {
      try {
        const { data: { user } } = await supabase.auth.getUser()
        if (!user) return
        setUserId(user.id)

        const { data } = await supabase
          .from('ritvik_applications')
          .select('id, status, message, applied_at')
          .eq('event_id', event.id)
          .eq('rutwik_id', user.id)
          .maybeSingle()

        if (data) setExistingApp(data)
      } catch (e) {
        console.log('Check application error:', e.message)
      } finally {
        setCheckingApp(false)
      }
    }
    checkApplication()
  }, [event.id])

  const openDirections = async () => {
    const hasCoords = event.latitude != null && event.longitude != null
    const query = hasCoords
      ? `${event.latitude},${event.longitude}`
      : (event.location_name || '').trim()

    if (!query) {
      Alert.alert('No location available', 'This event does not have a location set yet.')
      return
    }

    const url = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`
    try {
      await Linking.openURL(url)
    } catch (e) {
      Alert.alert('Could not open Maps', e?.message || 'Unable to open Google Maps.')
    }
  }

  const handleApply = async () => {
    if (!userId) {
      Alert.alert('Sign in required', 'Please sign in to apply for this event.')
      return
    }

    setSubmitting(true)
    try {
      // Ensure user has a profile row (required by foreign key on ritvik_applications)
      const { data: profile } = await supabase
        .from('profiles')
        .select('id')
        .eq('id', userId)
        .maybeSingle()

      if (!profile) {
        Alert.alert(
          'Complete your profile first',
          'Please create your Purohit profile on the Profile tab before applying to events.',
          [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Go to Profile', onPress: () => navigation.navigate('Main', { screen: 'Profile' }) },
          ]
        )
        return
      }

      const { data, error } = await supabase
        .from('ritvik_applications')
        .insert({
          event_id: event.id,
          rutwik_id: userId,
          message: message.trim() || null,
          status: 'pending',
        })
        .select('id, status, message, applied_at')
        .single()

      if (error) throw error
      setExistingApp(data)
      setMessage('')
      Alert.alert('Application sent!', 'Your application has been submitted to the Brahma.')
    } catch (e) {
      Alert.alert('Could not apply', e?.message || 'Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  const isOwner = userId && event.brahma_id === userId
  const hasLocation = (event.latitude != null && event.longitude != null) || Boolean(event.location_name)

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
        <Text style={styles.headerTitle}>Event Details</Text>
        <View style={{ width: 24 }} />
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.heroCard}>
          <View style={styles.badgeRow}>
            <View style={styles.typeBadge}>
              <Text style={styles.typeBadgeText}>{event.event_type || 'Ritual'}</Text>
            </View>
            {event.is_emergency ? (
              <View style={styles.emergencyBadge}>
                <Ionicons name="alert-circle" size={13} color="#C0392B" />
                <Text style={styles.emergencyBadgeText}>Emergency</Text>
              </View>
            ) : null}
          </View>

          <Text style={styles.title}>{event.title}</Text>
          {event.event_date ? (
            <Text style={styles.countdown}>{formatTimeUntil(event.event_date)}</Text>
          ) : null}
        </View>

        <View style={styles.infoCard}>
          <DetailRow icon="calendar-outline" label="Date" value={formatDateLong(event.event_date)} />
          <DetailRow icon="time-outline" label="Time" value={formatTime(event.event_date) || 'TBD'} />
          <DetailRow icon="book-outline" label="Shakha" value={event.shakha_required || 'Any'} />
          <DetailRow
            icon="people-outline"
            label="Ritviks Needed"
            value={String(event.ritviks_required || 1)}
          />
          <DetailRow
            icon="location-outline"
            label="Location"
            value={event.location_name || 'Location TBD'}
          />

          {hasLocation ? (
            <TouchableOpacity style={styles.directionsBtn} onPress={openDirections}>
              <Ionicons name="navigate-outline" size={18} color="#B85C2E" />
              <Text style={styles.directionsBtnText}>Get Directions in Google Maps</Text>
            </TouchableOpacity>
          ) : null}
        </View>

        {event.description ? (
          <View style={styles.infoCard}>
            <Text style={styles.sectionTitle}>Details & Notes</Text>
            <Text style={styles.description}>{event.description}</Text>
          </View>
        ) : null}

        <View style={styles.infoCard}>
          <Text style={styles.sectionTitle}>Application</Text>
          {checkingApp ? (
            <ActivityIndicator size="small" color="#B85C2E" style={{ marginVertical: 12 }} />
          ) : isOwner ? (
            <View style={styles.statusBox}>
              <Ionicons name="information-circle-outline" size={18} color="#7A4E2D" />
              <Text style={styles.statusText}>You posted this event.</Text>
            </View>
          ) : existingApp ? (
            <View style={[styles.statusBox, styles.appliedBox]}>
              <Ionicons name="checkmark-circle" size={18} color="#2E6B4F" />
              <View style={{ flex: 1 }}>
                <Text style={styles.appliedTitle}>
                  Applied ({existingApp.status || 'pending'})
                </Text>
                {existingApp.message ? (
                  <Text style={styles.appliedMessage}>{existingApp.message}</Text>
                ) : null}
              </View>
            </View>
          ) : event.status !== 'open' ? (
            <View style={styles.statusBox}>
              <Ionicons name="lock-closed-outline" size={18} color="#76685A" />
              <Text style={styles.statusText}>This event is no longer open for applications.</Text>
            </View>
          ) : (
            <>
              <TextInput
                placeholder="Optional message (experience, availability, etc.)"
                placeholderTextColor="#A89B89"
                style={styles.input}
                multiline
                value={message}
                onChangeText={setMessage}
              />
              <TouchableOpacity
                style={[styles.applyBtn, submitting && { opacity: 0.65 }]}
                onPress={handleApply}
                disabled={submitting}
              >
                {submitting ? (
                  <ActivityIndicator color="#FFF" />
                ) : (
                  <Text style={styles.applyBtnText}>Apply for this Event</Text>
                )}
              </TouchableOpacity>
            </>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  )
}

function DetailRow({ icon, label, value }) {
  return (
    <View style={styles.detailRow}>
      <Ionicons name={icon} size={18} color="#B85C2E" style={styles.detailIcon} />
      <View style={{ flex: 1 }}>
        <Text style={styles.detailLabel}>{label}</Text>
        <Text style={styles.detailValue}>{value}</Text>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#F7F1E8' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#E8D5BC',
  },
  headerTitle: { fontSize: 18, fontWeight: '700', color: '#2E2E2E' },
  scroll: { flex: 1 },
  scrollContent: { padding: 16, paddingBottom: 32 },
  heroCard: {
    backgroundColor: '#FFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E8D5BC',
    padding: 18,
    marginBottom: 14,
  },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 10 },
  typeBadge: {
    backgroundColor: '#F5E6D3',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  typeBadgeText: { fontSize: 12, fontWeight: '700', color: '#B85C2E' },
  emergencyBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FFE8E8',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  emergencyBadgeText: { fontSize: 12, fontWeight: '700', color: '#C0392B' },
  title: { fontSize: 22, fontWeight: '800', color: '#2E2E2E' },
  countdown: { fontSize: 13, fontWeight: '600', color: '#8B6D50', marginTop: 6 },
  infoCard: {
    backgroundColor: '#FFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E8D5BC',
    padding: 16,
    marginBottom: 14,
  },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: '#2E2E2E', marginBottom: 10 },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F5EAE0',
  },
  detailIcon: { marginRight: 12, marginTop: 2 },
  detailLabel: { fontSize: 12, color: '#8B7F74', fontWeight: '600' },
  detailValue: { fontSize: 14, color: '#2E2E2E', fontWeight: '500', marginTop: 2 },
  directionsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 14,
    paddingVertical: 12,
    borderRadius: 10,
    backgroundColor: '#F5E6D3',
    borderWidth: 1,
    borderColor: '#E8D5BC',
  },
  directionsBtnText: { fontSize: 14, fontWeight: '700', color: '#B85C2E' },
  description: { fontSize: 14, color: '#544B43', lineHeight: 22 },
  input: {
    backgroundColor: '#FDFAF6',
    borderWidth: 1,
    borderColor: '#E0D0BB',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
    color: '#2E2E2E',
    minHeight: 84,
    textAlignVertical: 'top',
    marginBottom: 12,
  },
  applyBtn: {
    backgroundColor: '#B85C2E',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  applyBtnText: { color: '#FFF', fontSize: 15, fontWeight: '700' },
  statusBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#F7F1E8',
    borderRadius: 10,
    padding: 12,
  },
  statusText: { flex: 1, fontSize: 14, color: '#5E5145' },
  appliedBox: {
    backgroundColor: '#EAF4EE',
    borderWidth: 1,
    borderColor: '#C5DFD0',
  },
  appliedTitle: { fontSize: 14, fontWeight: '700', color: '#2E6B4F', textTransform: 'capitalize' },
  appliedMessage: { fontSize: 13, color: '#466B58', marginTop: 4 },
})
