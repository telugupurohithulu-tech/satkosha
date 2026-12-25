import React, { useState, useEffect, useCallback } from 'react'
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  StatusBar, ActivityIndicator, RefreshControl,
  Linking, Alert,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import * as Location from 'expo-location'
import { supabase } from '../../lib/supabase'

const CATEGORY_COLORS = {
  'Ekadasa Rudram': '#8B6914',
  'Maha Rudram': '#7B3FA0',
  'Ati Rudram': '#1A6B8A',
  'Chandi Homam': '#B85C2E',
  'Ganapati Homam': '#2E6B4F',
  'Vivaham': '#C0392B',
  'Upanayanam': '#5C3D1E',
  'Gruhapravesam': '#1A5276',
  'Sraddha Karma': '#555',
  'Pratishtha': '#8B6914',
  'Kumbhabhishekam': '#7B3FA0',
  'Temple Seva': '#2E6B4F',
  'Ati Rudra Maha Yagnam': '#6D3B8E',
  'Sahasra Chandi Yagam': '#A9442A',
  'Koti Homam': '#8B5A2B',
  'Lakshmi Narayana Vratam': '#2E6B4F',
  'Brahmotsavam': '#9E6B1A',
  'Navaratri Homam Series': '#7B3FA0',
}

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC']
const TABS = ['Open', 'My Posted', 'Applied', 'Filled']

const formatTime = (timestamp) => {
  if (!timestamp) return ''
  const d = new Date(timestamp)
  const h = d.getHours()
  const m = String(d.getMinutes()).padStart(2, '0')
  const ampm = h >= 12 ? 'PM' : 'AM'
  return `${h % 12 || 12}:${m} ${ampm}`
}

const formatDate = (timestamp) => {
  if (!timestamp) return { day: '--', month: '---' }
  const d = new Date(timestamp)
  return { day: String(d.getDate()), month: MONTHS[d.getMonth()] }
}

const timeUntil = (timestamp) => {
  if (!timestamp) return ''
  const d = new Date(timestamp)
  const diff = Math.floor((d - new Date()) / 60000)
  if (diff < 0) return 'Started'
  if (diff < 60) return `in ${diff}m`
  if (diff < 1440) return `in ${Math.floor(diff / 60)}h ${diff % 60}m`
  const days = Math.floor(diff / 1440)
  const hours = Math.floor((diff % 1440) / 60)
  return hours > 0 ? `in ${days}d ${hours}h` : `in ${days}d`
}

// Haversine distance in kilometers between two valid lat/lng points
const getDistanceKm = (lat1, lon1, lat2, lon2) => {
  if (
    lat1 == null || lon1 == null || lat2 == null || lon2 == null ||
    Math.abs(lat2) > 90 || Math.abs(lon2) > 180
  ) {
    return null
  }
  const toRad = (deg) => (deg * Math.PI) / 180
  const R = 6371
  const dLat = toRad(lat2 - lat1)
  const dLon = toRad(lon2 - lon1)
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2)
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
  return R * c
}

const formatDistance = (km) => {
  if (km == null) return null
  if (km < 1) return `${Math.round(km * 1000)} m away`
  if (km < 10) return `${km.toFixed(1)} km away`
  return `${Math.round(km)} km away`
}

const openDirections = async (event) => {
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
    Alert.alert('Could not open Maps', e?.message || 'Unable to open the maps app on this device.')
  }
}

export default function EventsScreen({ navigation }) {
  const [events, setEvents] = useState([])
  const [myAppsByEvent, setMyAppsByEvent] = useState({})
  const [userId, setUserId] = useState(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [activeTab, setActiveTab] = useState('Open')
  const [userCoords, setUserCoords] = useState(null)
  const [sortByNearby, setSortByNearby] = useState(false)
  const [locating, setLocating] = useState(false)

  const fetchEvents = useCallback(async (isRefresh = false) => {
    try {
      if (!isRefresh) setLoading(true)
      const [{ data: { user } }, { data: eventsData, error }] = await Promise.all([
        supabase.auth.getUser(),
        supabase
          .from('ritvik_events')
          .select('*')
          .order('event_date', { ascending: true }),
      ])
      if (error) throw error
      setEvents(eventsData || [])

      if (user) {
        setUserId(user.id)
        const { data: appsData } = await supabase
          .from('ritvik_applications')
          .select('event_id, status')
          .eq('rutwik_id', user.id)
        const map = {}
        for (const row of appsData || []) {
          map[row.event_id] = row.status
        }
        setMyAppsByEvent(map)
      }
    } catch (e) {
      console.log('Fetch events error:', e.message)
    } finally {
      if (!isRefresh) setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchEvents(false)
  }, [fetchEvents])

  const onRefresh = async () => {
    setRefreshing(true)
    await fetchEvents(true)
    setRefreshing(false)
  }

  const toggleNearbySort = async () => {
    if (sortByNearby) {
      setSortByNearby(false)
      return
    }
    if (userCoords) {
      setSortByNearby(true)
      return
    }
    setLocating(true)
    try {
      const { status } = await Location.requestForegroundPermissionsAsync()
      if (status !== 'granted') {
        Alert.alert('Location permission needed', 'Allow location access to sort events by distance.')
        return
      }
      const position = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      })
      setUserCoords({
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
      })
      setSortByNearby(true)
    } catch (e) {
      Alert.alert('Could not get location', e?.message || 'Unable to fetch your location right now.')
    } finally {
      setLocating(false)
    }
  }

  const filtered = events
    .filter((e) => {
      if (activeTab === 'Open') return e.status === 'open'
      if (activeTab === 'My Posted') return userId && e.brahma_id === userId
      if (activeTab === 'Applied') return Boolean(myAppsByEvent[e.id])
      return e.status !== 'open'
    })
    .map((e) => ({
      ...e,
      distanceKm: userCoords
        ? getDistanceKm(userCoords.latitude, userCoords.longitude, e.latitude, e.longitude)
        : null,
    }))

  const displayed = sortByNearby
    ? [...filtered].sort((a, b) => {
        if (a.distanceKm == null && b.distanceKm == null) return 0
        if (a.distanceKm == null) return 1
        if (b.distanceKm == null) return -1
        return a.distanceKm - b.distanceKm
      })
    : filtered

  const getEmptyMessage = () => {
    if (activeTab === 'Open') return 'No open events right now.\nTap + to post one!'
    if (activeTab === 'My Posted') return 'You have not posted any events yet.\nTap + to post one!'
    if (activeTab === 'Applied') return 'You have not applied to any events yet.'
    return 'No filled or closed events yet.'
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <StatusBar barStyle="dark-content" backgroundColor="#F7F1E8" />

      <View style={styles.header}>
        <Text style={styles.headerTitle}>Events</Text>
        <View style={styles.headerActions}>
          <TouchableOpacity
            style={[styles.nearbyPill, sortByNearby && styles.nearbyPillActive]}
            onPress={toggleNearbySort}
            disabled={locating}
          >
            {locating ? (
              <ActivityIndicator size="small" color={sortByNearby ? '#FFF' : '#B85C2E'} />
            ) : (
              <Ionicons
                name="locate-outline"
                size={15}
                color={sortByNearby ? '#FFF' : '#B85C2E'}
              />
            )}
            <Text style={[styles.nearbyPillText, sortByNearby && styles.nearbyPillTextActive]}>
              Nearby
            </Text>
          </TouchableOpacity>

          <TouchableOpacity onPress={() => fetchEvents(false)}>
            <Ionicons name="refresh" size={22} color="#2E2E2E" />
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.toggleRow}>
        {TABS.map((tab) => (
          <TouchableOpacity
            key={tab}
            style={[styles.toggleTab, activeTab === tab && styles.toggleTabActive]}
            onPress={() => setActiveTab(tab)}
          >
            <Text style={[styles.toggleText, activeTab === tab && styles.toggleTextActive]}>
              {tab}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {loading ? (
        <View style={styles.loadingBox}>
          <ActivityIndicator size="large" color="#B85C2E" />
          <Text style={styles.loadingText}>Loading events...</Text>
        </View>
      ) : (
        <ScrollView
          showsVerticalScrollIndicator={false}
          style={styles.scroll}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={['#B85C2E']} />
          }
        >
          {displayed.length === 0 && (
            <View style={styles.emptyState}>
              <Ionicons name="calendar-outline" size={56} color="#DDD" />
              <Text style={styles.emptyTitle}>No events here</Text>
              <Text style={styles.emptyText}>{getEmptyMessage()}</Text>
            </View>
          )}

          {displayed.map((event) => {
            const { day, month } = formatDate(event.event_date)
            const color = CATEGORY_COLORS[event.event_type] || '#B85C2E'
            const ritviksNeeded = event.ritviks_required || 1
            const distanceLabel = formatDistance(event.distanceKm)
            const myAppStatus = myAppsByEvent[event.id]

            return (
              <TouchableOpacity
                key={event.id}
                style={styles.eventCard}
                onPress={() => navigation.navigate('EventDetail', { event })}
                activeOpacity={0.85}
              >
                <View style={[styles.cardBanner, { backgroundColor: color }]}>
                  <View style={styles.dateBadge}>
                    <Text style={styles.dateDay}>{day}</Text>
                    <Text style={styles.dateMonth}>{month}</Text>
                  </View>
                  <View style={styles.bannerCenter}>
                    <Text style={styles.eventTypeText}>{event.event_type || event.title}</Text>
                    <Text style={styles.countdownText}>
                      {timeUntil(event.event_date)}
                    </Text>
                  </View>
                  <View style={styles.spotsBox}>
                    <Text style={styles.spotsNum}>{ritviksNeeded}</Text>
                    <Text style={styles.spotsLabel}>ritviks{'\n'}needed</Text>
                  </View>
                </View>

                <View style={styles.cardBody}>
                  <Text style={styles.cardTitle}>{event.title}</Text>

                  <View style={styles.cardRow}>
                    <Ionicons name="time-outline" size={14} color="#888" />
                    <Text style={styles.cardRowText}>{formatTime(event.event_date)}</Text>
                    <View style={styles.dot} />
                    <Ionicons name="location-outline" size={14} color="#888" />
                    <Text style={[styles.cardRowText, styles.locationText]} numberOfLines={1}>
                      {event.location_name || 'Location TBD'}
                    </Text>
                  </View>

                  <View style={styles.badgeStrip}>
                    {event.shakha_required ? (
                      <View style={styles.shakhaBox}>
                        <Text style={styles.shakhaText}>Shakha: {event.shakha_required}</Text>
                      </View>
                    ) : null}

                    {distanceLabel ? (
                      <View style={styles.distanceBox}>
                        <Ionicons name="navigate-circle-outline" size={13} color="#2E6B4F" />
                        <Text style={styles.distanceText}>{distanceLabel}</Text>
                      </View>
                    ) : null}

                    {myAppStatus ? (
                      <View style={styles.appliedBadge}>
                        <Text style={styles.appliedBadgeText}>
                          Applied: {myAppStatus}
                        </Text>
                      </View>
                    ) : null}

                    {event.visibility === 'circle_only' &&
                    (!event.circle_expires_at || new Date(event.circle_expires_at) > new Date()) ? (
                      <View style={styles.circleBox}>
                        <Ionicons name="star" size={12} color="#8B5A00" />
                        <Text style={styles.circleText}>Close Circle</Text>
                      </View>
                    ) : null}

                    {event.is_emergency ? (
                      <View style={styles.emergencyBox}>
                        <Ionicons name="alert-circle" size={12} color="#C0392B" />
                        <Text style={styles.emergencyText}>Emergency</Text>
                      </View>
                    ) : null}
                  </View>

                  {event.description ? (
                    <Text style={styles.description} numberOfLines={2}>{event.description}</Text>
                  ) : null}

                  <View style={styles.cardActions}>
                    {(event.latitude != null && event.longitude != null) || event.location_name ? (
                      <TouchableOpacity
                        style={styles.directionsBtn}
                        onPress={() => openDirections(event)}
                      >
                        <Ionicons name="navigate-outline" size={15} color="#B85C2E" />
                        <Text style={styles.directionsBtnText}>Directions</Text>
                      </TouchableOpacity>
                    ) : null}

                    <TouchableOpacity
                      style={[styles.applyBtn, { flex: 1 }]}
                      onPress={() => navigation.navigate('EventDetail', { event })}
                    >
                      <Text style={styles.applyBtnText}>
                        {userId && event.brahma_id === userId ? 'Manage Event' : 'View & Apply'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </TouchableOpacity>
            )
          })}
          <View style={{ height: 100 }} />
        </ScrollView>
      )}

      <TouchableOpacity
        style={styles.fab}
        onPress={() => navigation.navigate('CreateEvent')}
      >
        <Ionicons name="add" size={30} color="#FFF" />
      </TouchableOpacity>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#F7F1E8' },
  header: {
    flexDirection: 'row', justifyContent: 'space-between',
    alignItems: 'center', paddingHorizontal: 20, paddingVertical: 14,
  },
  headerTitle: { fontSize: 22, fontWeight: '700', color: '#2E2E2E' },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  nearbyPill: {
    flexDirection: 'row', alignItems: 'center', gap: 5,
    paddingHorizontal: 11, paddingVertical: 6, borderRadius: 16,
    backgroundColor: '#FFF', borderWidth: 1, borderColor: '#E8D5BC',
  },
  nearbyPillActive: { backgroundColor: '#B85C2E', borderColor: '#B85C2E' },
  nearbyPillText: { fontSize: 12, fontWeight: '700', color: '#B85C2E' },
  nearbyPillTextActive: { color: '#FFF' },
  toggleRow: {
    flexDirection: 'row', marginHorizontal: 16, marginBottom: 14,
    backgroundColor: '#EDD9C0', borderRadius: 10, padding: 4,
  },
  toggleTab: { flex: 1, paddingVertical: 8, alignItems: 'center', borderRadius: 8 },
  toggleTabActive: {
    backgroundColor: '#FFF',
    shadowColor: '#000', shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08, shadowRadius: 2, elevation: 2,
  },
  toggleText: { fontSize: 12, color: '#777', fontWeight: '600' },
  toggleTextActive: { color: '#B85C2E', fontWeight: '700' },
  loadingBox: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  loadingText: { marginTop: 12, color: '#888' },
  scroll: { flex: 1, paddingHorizontal: 16 },
  emptyState: { alignItems: 'center', paddingTop: 80, paddingHorizontal: 40 },
  emptyTitle: { fontSize: 18, fontWeight: '700', color: '#C5B8A8', marginTop: 16 },
  emptyText: { fontSize: 14, color: '#A89B89', textAlign: 'center', marginTop: 8, lineHeight: 20 },
  eventCard: {
    backgroundColor: '#FFF', borderRadius: 16, marginBottom: 16,
    borderWidth: 1, borderColor: '#E8D5BC', overflow: 'hidden',
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.07, shadowRadius: 6, elevation: 3,
  },
  cardBanner: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 14, paddingVertical: 14,
  },
  dateBadge: { alignItems: 'center', marginRight: 14 },
  dateDay: { fontSize: 26, fontWeight: '900', color: '#FFF', lineHeight: 28 },
  dateMonth: { fontSize: 11, fontWeight: '700', color: 'rgba(255,255,255,0.85)', letterSpacing: 1 },
  bannerCenter: { flex: 1 },
  eventTypeText: { fontSize: 16, fontWeight: '800', color: '#FFF' },
  countdownText: { fontSize: 12, color: 'rgba(255,255,255,0.85)', marginTop: 2 },
  spotsBox: { alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.2)', borderRadius: 10, padding: 8 },
  spotsNum: { fontSize: 20, fontWeight: '900', color: '#FFF' },
  spotsLabel: { fontSize: 10, color: 'rgba(255,255,255,0.85)', textAlign: 'center' },
  cardBody: { padding: 14 },
  cardTitle: { fontSize: 16, fontWeight: '700', color: '#2E2E2E', marginBottom: 8 },
  cardRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 10 },
  cardRowText: { fontSize: 13, color: '#666', marginLeft: 4, marginRight: 8 },
  locationText: { flexShrink: 1, marginRight: 0 },
  dot: { width: 3, height: 3, borderRadius: 2, backgroundColor: '#CCC', marginRight: 8 },
  badgeStrip: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 8 },
  shakhaBox: { backgroundColor: '#F5E6D3', borderRadius: 6, paddingHorizontal: 8, paddingVertical: 4 },
  shakhaText: { fontSize: 12, color: '#B85C2E', fontWeight: '600' },
  distanceBox: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    backgroundColor: '#EAF4EE', borderRadius: 6, paddingHorizontal: 8, paddingVertical: 4,
  },
  distanceText: { fontSize: 11, color: '#2E6B4F', fontWeight: '700' },
  appliedBadge: { backgroundColor: '#EEF2FF', borderRadius: 6, paddingHorizontal: 8, paddingVertical: 4 },
  appliedBadgeText: { fontSize: 11, color: '#3F51B5', fontWeight: '700', textTransform: 'capitalize' },
  circleBox: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    backgroundColor: '#FFF3D6', borderRadius: 6, paddingHorizontal: 8, paddingVertical: 4,
    borderWidth: 1, borderColor: '#EAD096',
  },
  circleText: { fontSize: 11, color: '#8B5A00', fontWeight: '700' },
  emergencyBox: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    backgroundColor: '#FFE8E8', borderRadius: 6, paddingHorizontal: 8, paddingVertical: 4,
  },
  emergencyText: { fontSize: 11, color: '#C0392B', fontWeight: '700' },
  description: { fontSize: 13, color: '#666', marginBottom: 10, lineHeight: 18 },
  cardActions: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  directionsBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5,
    backgroundColor: '#F5E6D3', borderWidth: 1, borderColor: '#E8D5BC',
    paddingHorizontal: 14, paddingVertical: 10, borderRadius: 8,
  },
  directionsBtnText: { color: '#B85C2E', fontSize: 13, fontWeight: '700' },
  applyBtn: {
    backgroundColor: '#B85C2E', paddingHorizontal: 16, paddingVertical: 10, borderRadius: 8,
  },
  applyBtnText: { color: '#FFF', fontSize: 13, fontWeight: '700', textAlign: 'center' },
  fab: {
    position: 'absolute', bottom: 24, right: 24,
    width: 58, height: 58, borderRadius: 29,
    backgroundColor: '#B85C2E', justifyContent: 'center', alignItems: 'center',
    shadowColor: '#B85C2E', shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.45, shadowRadius: 10, elevation: 10,
  },
})
