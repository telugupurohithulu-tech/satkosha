import React, { useCallback, useEffect, useState } from 'react'
import {
  ActivityIndicator,
  Alert,
  Linking,
  ScrollView,
  Share,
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

const sanitizePhone = (phone) => String(phone || '').replace(/[^\d+]/g, '')

const openPhoneCall = async (phone) => {
  const cleaned = sanitizePhone(phone)
  if (!cleaned) return
  try {
    await Linking.openURL(`tel:${cleaned}`)
  } catch (e) {
    Alert.alert('Could not open dialer', e?.message || 'Unable to start call.')
  }
}

const openWhatsApp = async (phone, text) => {
  let digits = String(phone || '').replace(/\D/g, '')
  if (!digits) return
  if (digits.length === 10) digits = `91${digits}`
  const url = `https://wa.me/${digits}?text=${encodeURIComponent(text || '')}`
  try {
    await Linking.openURL(url)
  } catch (e) {
    Alert.alert('Could not open WhatsApp', e?.message || 'Unable to open WhatsApp.')
  }
}

export default function EventDetailScreen({ route, navigation }) {
  const initialEvent = route.params.event
  const [event, setEvent] = useState(initialEvent)
  const [userId, setUserId] = useState(null)
  const [existingApp, setExistingApp] = useState(null)
  const [applicants, setApplicants] = useState([])
  const [brahmaContact, setBrahmaContact] = useState(null)
  const [trustedIds, setTrustedIds] = useState([])
  const [checkingApp, setCheckingApp] = useState(true)
  const [message, setMessage] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [updatingId, setUpdatingId] = useState(null)
  const [updatingStatus, setUpdatingStatus] = useState(false)

  const isOwner = Boolean(userId && event.brahma_id === userId)

  const loadDetails = useCallback(async () => {
    setCheckingApp(true)
    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return
      setUserId(user.id)

      if (event.brahma_id === user.id) {
        const [{ data: apps }, { data: trusted }] = await Promise.all([
          supabase
            .from('ritvik_applications')
            .select('id, status, message, applied_at, rutwik_id, profiles:rutwik_id(id, full_name, phone, shakha, experience_years, gotra, is_verified)')
            .eq('event_id', event.id)
            .order('applied_at', { ascending: false }),
          supabase
            .from('trusted_circle')
            .select('rutwik_id')
            .eq('brahma_id', user.id),
        ])
        setApplicants(apps || [])
        setTrustedIds((trusted || []).map((t) => t.rutwik_id))
      } else {
        const { data: myApp } = await supabase
          .from('ritvik_applications')
          .select('id, status, message, applied_at')
          .eq('event_id', event.id)
          .eq('rutwik_id', user.id)
          .maybeSingle()
        setExistingApp(myApp || null)

        if (myApp?.status === 'accepted' && event.brahma_id) {
          const { data: brahmaProfile } = await supabase
            .from('profiles')
            .select('full_name, phone')
            .eq('id', event.brahma_id)
            .maybeSingle()
          setBrahmaContact(brahmaProfile || null)
        }
      }
    } catch (e) {
      console.log('EventDetail load error:', e.message)
    } finally {
      setCheckingApp(false)
    }
  }, [event.id, event.brahma_id])

  useEffect(() => {
    loadDetails()
  }, [loadDetails])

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

  const handleShare = async () => {
    const lines = [
      event.is_emergency ? `🚨 URGENT: ${event.title}` : `🪔 ${event.title}`,
      `📅 ${formatDateLong(event.event_date)} • ${formatTime(event.event_date)}`,
      `📍 ${event.location_name || 'Location TBD'}`,
      `📖 Shakha: ${event.shakha_required || 'Any'}`,
      `👥 Ritviks needed: ${event.ritviks_required || 1}`,
    ]
    if (event.latitude != null && event.longitude != null) {
      lines.push(`🗺️ Map: https://www.google.com/maps/search/?api=1&query=${event.latitude},${event.longitude}`)
    }
    lines.push('', 'Shared via Satkosha')
    try {
      await Share.share({ message: lines.join('\n') })
    } catch (e) {
      console.log('Share error:', e?.message)
    }
  }

  const handleApply = async () => {
    if (!userId) {
      Alert.alert('Sign in required', 'Please sign in to apply for this event.')
      return
    }

    setSubmitting(true)
    try {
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

  const handleWithdraw = () => {
    if (!existingApp) return
    Alert.alert('Withdraw application', 'Remove your pending application for this event?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Withdraw',
        style: 'destructive',
        onPress: async () => {
          const { error } = await supabase
            .from('ritvik_applications')
            .delete()
            .eq('id', existingApp.id)
          if (error) {
            Alert.alert('Could not withdraw', error.message)
            return
          }
          setExistingApp(null)
        },
      },
    ])
  }

  const handleApplicationDecision = async (app, nextStatus) => {
    setUpdatingId(app.id)
    try {
      const { error } = await supabase
        .from('ritvik_applications')
        .update({ status: nextStatus })
        .eq('id', app.id)
      if (error) throw error

      setApplicants((prev) =>
        prev.map((item) => (item.id === app.id ? { ...item, status: nextStatus } : item))
      )

      if (nextStatus === 'accepted') {
        await supabase
          .from('ritvik_events')
          .update({ selected_rutwik_id: app.rutwik_id })
          .eq('id', event.id)
        setEvent((prev) => ({ ...prev, selected_rutwik_id: app.rutwik_id }))
      }
    } catch (e) {
      Alert.alert('Could not update status', e.message)
    } finally {
      setUpdatingId(null)
    }
  }

  const toggleTrusted = async (rutwikId) => {
    const isTrusted = trustedIds.includes(rutwikId)
    try {
      if (isTrusted) {
        const { error } = await supabase
          .from('trusted_circle')
          .delete()
          .eq('brahma_id', userId)
          .eq('rutwik_id', rutwikId)
        if (error) throw error
        setTrustedIds((prev) => prev.filter((id) => id !== rutwikId))
      } else {
        const { error } = await supabase
          .from('trusted_circle')
          .insert({ brahma_id: userId, rutwik_id: rutwikId })
        if (error) throw error
        setTrustedIds((prev) => [...prev, rutwikId])
      }
    } catch (e) {
      Alert.alert('Could not update Trusted Circle', e.message)
    }
  }

  const handleEventStatus = async (nextStatus) => {
    setUpdatingStatus(true)
    try {
      const { error } = await supabase
        .from('ritvik_events')
        .update({ status: nextStatus })
        .eq('id', event.id)
      if (error) throw error
      setEvent((prev) => ({ ...prev, status: nextStatus }))
    } catch (e) {
      Alert.alert('Could not update event', e.message)
    } finally {
      setUpdatingStatus(false)
    }
  }

  const handleDeleteEvent = () => {
    Alert.alert('Delete event', 'This will permanently delete this event and its applications.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          setUpdatingStatus(true)
          const { error } = await supabase.from('ritvik_events').delete().eq('id', event.id)
          setUpdatingStatus(false)
          if (error) {
            Alert.alert('Could not delete', error.message)
            return
          }
          navigation.goBack()
        },
      },
    ])
  }

  const formatCircleCountdown = (expiresAt) => {
    if (!expiresAt) return 'Close Circle only'
    const diffMin = Math.ceil((new Date(expiresAt) - new Date()) / 60000)
    if (diffMin <= 0) return null
    if (diffMin < 60) return `Close Circle • opens nearby in ${diffMin}m`
    const h = Math.floor(diffMin / 60)
    const m = diffMin % 60
    return m > 0 ? `Close Circle • opens nearby in ${h}h ${m}m` : `Close Circle • opens nearby in ${h}h`
  }

  const circleLabel =
    event.visibility === 'circle_only' ? formatCircleCountdown(event.circle_expires_at) : null

  const handleOpenToPublic = async () => {
    setUpdatingStatus(true)
    try {
      const { error } = await supabase
        .from('ritvik_events')
        .update({ visibility: 'public', circle_expires_at: null })
        .eq('id', event.id)
      if (error) throw error
      setEvent((prev) => ({ ...prev, visibility: 'public', circle_expires_at: null }))
    } catch (e) {
      Alert.alert('Could not update visibility', e.message)
    } finally {
      setUpdatingStatus(false)
    }
  }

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
        <TouchableOpacity
          onPress={handleShare}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Ionicons name="share-social-outline" size={22} color="#B85C2E" />
        </TouchableOpacity>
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
            <View style={[styles.statusPill, event.status !== 'open' && styles.statusPillClosed]}>
              <Text style={[styles.statusPillText, event.status !== 'open' && styles.statusPillTextClosed]}>
                {(event.status || 'open').toUpperCase()}
              </Text>
            </View>
            {event.is_emergency ? (
              <View style={styles.emergencyBadge}>
                <Ionicons name="alert-circle" size={13} color="#C0392B" />
                <Text style={styles.emergencyBadgeText}>Emergency</Text>
              </View>
            ) : null}
            {circleLabel ? (
              <View style={styles.circleBadge}>
                <Ionicons name="star" size={12} color="#8B5A00" />
                <Text style={styles.circleBadgeText}>{circleLabel}</Text>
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

          <View style={styles.quickActionRow}>
            {hasLocation ? (
              <TouchableOpacity style={[styles.directionsBtn, { flex: 1 }]} onPress={openDirections}>
                <Ionicons name="navigate-outline" size={17} color="#B85C2E" />
                <Text style={styles.directionsBtnText}>Directions</Text>
              </TouchableOpacity>
            ) : null}
            <TouchableOpacity style={[styles.directionsBtn, { flex: 1 }]} onPress={handleShare}>
              <Ionicons name="share-social-outline" size={17} color="#B85C2E" />
              <Text style={styles.directionsBtnText}>Share</Text>
            </TouchableOpacity>
          </View>
        </View>

        {event.description ? (
          <View style={styles.infoCard}>
            <Text style={styles.sectionTitle}>Details & Notes</Text>
            <Text style={styles.description}>{event.description}</Text>
          </View>
        ) : null}

        {/* Owner management controls */}
        {isOwner ? (
          <>
            <View style={styles.infoCard}>
              <Text style={styles.sectionTitle}>Manage Event</Text>
              <View style={styles.manageRow}>
                {event.status === 'open' ? (
                  <TouchableOpacity
                    style={[styles.manageBtn, styles.manageBtnPrimary]}
                    onPress={() => handleEventStatus('filled')}
                    disabled={updatingStatus}
                  >
                    <Text style={styles.manageBtnPrimaryText}>Mark Filled</Text>
                  </TouchableOpacity>
                ) : (
                  <TouchableOpacity
                    style={[styles.manageBtn, styles.manageBtnPrimary]}
                    onPress={() => handleEventStatus('open')}
                    disabled={updatingStatus}
                  >
                    <Text style={styles.manageBtnPrimaryText}>Reopen</Text>
                  </TouchableOpacity>
                )}

                {event.status !== 'cancelled' ? (
                  <TouchableOpacity
                    style={styles.manageBtn}
                    onPress={() => handleEventStatus('cancelled')}
                    disabled={updatingStatus}
                  >
                    <Text style={styles.manageBtnText}>Cancel</Text>
                  </TouchableOpacity>
                ) : null}

                <TouchableOpacity
                  style={[styles.manageBtn, styles.manageBtnDanger]}
                  onPress={handleDeleteEvent}
                  disabled={updatingStatus}
                >
                  <Ionicons name="trash-outline" size={16} color="#C0392B" />
                </TouchableOpacity>
              </View>
              {circleLabel ? (
                <TouchableOpacity
                  style={styles.openPublicBtn}
                  onPress={handleOpenToPublic}
                  disabled={updatingStatus}
                >
                  <Ionicons name="earth-outline" size={17} color="#2E6B4F" />
                  <Text style={styles.openPublicBtnText}>Open to Everyone Nearby Now</Text>
                </TouchableOpacity>
              ) : null}
            </View>

            <View style={styles.infoCard}>
              <Text style={styles.sectionTitle}>
                Applications ({applicants.length})
              </Text>

              {checkingApp ? (
                <ActivityIndicator size="small" color="#B85C2E" style={{ marginVertical: 12 }} />
              ) : applicants.length === 0 ? (
                <Text style={styles.mutedText}>
                  No applications yet. Share this event to reach nearby Rutwiks faster.
                </Text>
              ) : (
                applicants.map((app) => {
                  const p = app.profiles || {}
                  const isTrusted = trustedIds.includes(app.rutwik_id)
                  const isBusy = updatingId === app.id
                  return (
                    <View key={app.id} style={styles.applicantCard}>
                      <View style={styles.applicantTop}>
                        <TouchableOpacity
                          style={{ flex: 1 }}
                          onPress={() => navigation.navigate('PublicProfile', { profileId: app.rutwik_id })}
                        >
                          <View style={styles.nameLine}>
                            <Text style={styles.applicantName}>{p.full_name || 'Rutwik'}</Text>
                            {p.is_verified ? (
                              <Ionicons name="checkmark-circle" size={16} color="#B85C2E" />
                            ) : null}
                          </View>
                          <Text style={styles.applicantMeta}>
                            {p.shakha || 'Shakha N/A'}
                            {p.experience_years ? ` · ${p.experience_years} yrs exp` : ''}
                          </Text>
                          {p.gotra ? (
                            <Text style={styles.applicantMeta}>Gotra: {p.gotra}</Text>
                          ) : null}
                        </TouchableOpacity>

                        <TouchableOpacity
                          onPress={() => toggleTrusted(app.rutwik_id)}
                          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                        >
                          <Ionicons
                            name={isTrusted ? 'star' : 'star-outline'}
                            size={22}
                            color={isTrusted ? '#B8893C' : '#B8A899'}
                          />
                        </TouchableOpacity>
                      </View>

                      {app.message ? (
                        <Text style={styles.applicantMessage}>"{app.message}"</Text>
                      ) : null}

                      <View style={styles.applicantStatusRow}>
                        <Text
                          style={[
                            styles.appStatusText,
                            app.status === 'accepted' && { color: '#2E6B4F' },
                            app.status === 'rejected' && { color: '#C0392B' },
                          ]}
                        >
                          Status: {(app.status || 'pending').toUpperCase()}
                        </Text>

                        {p.phone ? (
                          <View style={styles.contactRow}>
                            <TouchableOpacity
                              style={styles.iconPill}
                              onPress={() => openPhoneCall(p.phone)}
                            >
                              <Ionicons name="call-outline" size={15} color="#7A4E2D" />
                              <Text style={styles.iconPillText}>Call</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                              style={styles.iconPill}
                              onPress={() =>
                                openWhatsApp(p.phone, `Namaskaram ${p.full_name || ''}, regarding ${event.title} on Satkosha.`)
                              }
                            >
                              <Ionicons name="logo-whatsapp" size={15} color="#2E6B4F" />
                              <Text style={[styles.iconPillText, { color: '#2E6B4F' }]}>WhatsApp</Text>
                            </TouchableOpacity>
                          </View>
                        ) : null}
                      </View>

                      {app.status === 'pending' ? (
                        <View style={styles.decisionRow}>
                          <TouchableOpacity
                            style={[styles.decisionBtn, styles.rejectBtn]}
                            onPress={() => handleApplicationDecision(app, 'rejected')}
                            disabled={isBusy}
                          >
                            <Text style={styles.rejectText}>Reject</Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            style={[styles.decisionBtn, styles.acceptBtn]}
                            onPress={() => handleApplicationDecision(app, 'accepted')}
                            disabled={isBusy}
                          >
                            {isBusy ? (
                              <ActivityIndicator size="small" color="#FFF" />
                            ) : (
                              <Text style={styles.acceptText}>Accept</Text>
                            )}
                          </TouchableOpacity>
                        </View>
                      ) : null}
                    </View>
                  )
                })
              )}
            </View>
          </>
        ) : (
          <View style={styles.infoCard}>
            <Text style={styles.sectionTitle}>Application</Text>
            {checkingApp ? (
              <ActivityIndicator size="small" color="#B85C2E" style={{ marginVertical: 12 }} />
            ) : existingApp ? (
              <>
                <View
                  style={[
                    styles.statusBox,
                    existingApp.status === 'accepted' && styles.appliedBox,
                    existingApp.status === 'rejected' && styles.rejectedBox,
                  ]}
                >
                  <Ionicons
                    name={
                      existingApp.status === 'accepted'
                        ? 'checkmark-circle'
                        : existingApp.status === 'rejected'
                          ? 'close-circle'
                          : 'time-outline'
                    }
                    size={20}
                    color={
                      existingApp.status === 'accepted'
                        ? '#2E6B4F'
                        : existingApp.status === 'rejected'
                          ? '#C0392B'
                          : '#7A4E2D'
                    }
                  />
                  <View style={{ flex: 1 }}>
                    <Text
                      style={[
                        styles.appliedTitle,
                        existingApp.status === 'rejected' && { color: '#C0392B' },
                        existingApp.status === 'pending' && { color: '#7A4E2D' },
                      ]}
                    >
                      Application {existingApp.status || 'pending'}
                    </Text>
                    {existingApp.message ? (
                      <Text style={styles.appliedMessage}>{existingApp.message}</Text>
                    ) : null}
                  </View>
                </View>

                {existingApp.status === 'accepted' && brahmaContact?.phone ? (
                  <View style={[styles.contactRow, { marginTop: 12 }]}>
                    <TouchableOpacity
                      style={[styles.iconPill, { flex: 1, justifyContent: 'center' }]}
                      onPress={() => openPhoneCall(brahmaContact.phone)}
                    >
                      <Ionicons name="call-outline" size={16} color="#7A4E2D" />
                      <Text style={styles.iconPillText}>Call Brahma</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.iconPill, { flex: 1, justifyContent: 'center' }]}
                      onPress={() =>
                        openWhatsApp(brahmaContact.phone, `Namaskaram ${brahmaContact.full_name || ''}, I was accepted for ${event.title} on Satkosha.`)
                      }
                    >
                      <Ionicons name="logo-whatsapp" size={16} color="#2E6B4F" />
                      <Text style={[styles.iconPillText, { color: '#2E6B4F' }]}>WhatsApp</Text>
                    </TouchableOpacity>
                  </View>
                ) : null}

                {existingApp.status === 'pending' ? (
                  <TouchableOpacity style={styles.withdrawBtn} onPress={handleWithdraw}>
                    <Text style={styles.withdrawText}>Withdraw Application</Text>
                  </TouchableOpacity>
                ) : null}
              </>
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
        )}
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
  statusPill: {
    backgroundColor: '#EAF4EE',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  statusPillClosed: { backgroundColor: '#EFEAE4' },
  statusPillText: { fontSize: 11, fontWeight: '700', color: '#2E6B4F' },
  statusPillTextClosed: { color: '#76685A' },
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
  circleBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FFF3D6',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: '#EAD096',
  },
  circleBadgeText: { fontSize: 11, fontWeight: '700', color: '#8B5A00' },
  openPublicBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 10,
    paddingVertical: 11,
    borderRadius: 10,
    backgroundColor: '#EAF4EE',
    borderWidth: 1,
    borderColor: '#C5DFD0',
  },
  openPublicBtnText: { fontSize: 13, fontWeight: '700', color: '#2E6B4F' },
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
  mutedText: { fontSize: 13, color: '#8B7F74', lineHeight: 19 },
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
  quickActionRow: { flexDirection: 'row', gap: 10, marginTop: 14 },
  directionsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    borderRadius: 10,
    backgroundColor: '#F5E6D3',
    borderWidth: 1,
    borderColor: '#E8D5BC',
  },
  directionsBtnText: { fontSize: 14, fontWeight: '700', color: '#B85C2E' },
  description: { fontSize: 14, color: '#544B43', lineHeight: 22 },
  manageRow: { flexDirection: 'row', gap: 10 },
  manageBtn: {
    borderWidth: 1,
    borderColor: '#E8D5BC',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFDF9',
  },
  manageBtnPrimary: { flex: 1, backgroundColor: '#B85C2E', borderColor: '#B85C2E' },
  manageBtnPrimaryText: { color: '#FFF', fontSize: 13, fontWeight: '700' },
  manageBtnText: { color: '#5E5145', fontSize: 13, fontWeight: '700' },
  manageBtnDanger: { borderColor: '#EFCBBB', backgroundColor: '#FFF5F3' },
  applicantCard: {
    backgroundColor: '#FDFAF6',
    borderWidth: 1,
    borderColor: '#E8D5BC',
    borderRadius: 12,
    padding: 13,
    marginBottom: 10,
  },
  applicantTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  nameLine: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  applicantName: { fontSize: 15, fontWeight: '700', color: '#2E2E2E' },
  applicantMeta: { fontSize: 12, color: '#76685A', marginTop: 2 },
  applicantMessage: {
    fontSize: 13,
    color: '#544B43',
    fontStyle: 'italic',
    marginTop: 8,
    lineHeight: 19,
  },
  applicantStatusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 10,
  },
  appStatusText: { fontSize: 11, fontWeight: '700', color: '#7A4E2D' },
  contactRow: { flexDirection: 'row', gap: 8 },
  iconPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 8,
    backgroundColor: '#FFF',
    borderWidth: 1,
    borderColor: '#E8D5BC',
  },
  iconPillText: { fontSize: 12, fontWeight: '700', color: '#7A4E2D' },
  decisionRow: { flexDirection: 'row', gap: 10, marginTop: 12 },
  decisionBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rejectBtn: { backgroundColor: '#FFF', borderWidth: 1, borderColor: '#EFCBBB' },
  rejectText: { fontSize: 13, fontWeight: '700', color: '#C0392B' },
  acceptBtn: { backgroundColor: '#2E6B4F' },
  acceptText: { fontSize: 13, fontWeight: '700', color: '#FFF' },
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
  rejectedBox: {
    backgroundColor: '#FFF2F0',
    borderWidth: 1,
    borderColor: '#EFCBBB',
  },
  appliedTitle: { fontSize: 14, fontWeight: '700', color: '#2E6B4F', textTransform: 'capitalize' },
  appliedMessage: { fontSize: 13, color: '#466B58', marginTop: 4 },
  withdrawBtn: { alignItems: 'center', marginTop: 12, paddingVertical: 8 },
  withdrawText: { fontSize: 13, fontWeight: '700', color: '#C0392B' },
})
