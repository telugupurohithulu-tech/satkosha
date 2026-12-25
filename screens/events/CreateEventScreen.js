import React, { useState, useEffect, useRef } from 'react'
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  StatusBar, TextInput, Switch, Alert, ActivityIndicator,
  Platform
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import DateTimePicker from '@react-native-community/datetimepicker'
import * as Location from 'expo-location'
import { supabase } from '../../lib/supabase'

// =========================================================================
// STATIC DATA
// (Same ritual lists as before. "Multi-Day Yagam" types are the long
// Vedic ceremonies that run over several days.)
// =========================================================================
const ONE_DAY_TYPES = {
  'Vedic': ['Ekadasa Rudram', 'Maha Rudram', 'Ati Rudram', 'Chandi Homam', 'Ganapati Homam'],
  'Smartha': ['Vivaham', 'Upanayanam', 'Gruhapravesam', 'Sraddha Karma'],
  'Temple': ['Pratishtha', 'Kumbhabhishekam', 'Temple Seva'],
}

const MULTI_DAY_TYPES = {
  'Yagam / Yagnam': ['Ati Rudra Maha Yagnam', 'Sahasra Chandi Yagam', 'Koti Homam', 'Lakshmi Narayana Vratam'],
  'Festivals': ['Brahmotsavam', 'Navaratri Homam Series'],
}

const SHAKHAS = ['Taittiriya', 'Rigveda', 'Yajurveda', 'Samaveda', 'Atharvaveda', 'Baudhayana', 'Any']

// One-Day events can ONLY be booked somewhere between right now and
// this many hours from now. Nothing further in the future is allowed.
// (This does NOT apply to Multi-Day Yagam — those are planned well in
// advance and use a normal calendar date picker.)
const MAX_LEAD_HOURS = 30  // latest: 30 hours from now

// Given a chosen TIME OF DAY (hours + minutes), this works out which
// actual calendar date lands inside the [now, now+MAX_LEAD_HOURS]
// window, and returns that full date. It checks "today", "tomorrow",
// and "day after tomorrow" — enough candidate days to safely cover
// any window up to 48 hours. (If MAX_LEAD_HOURS is ever pushed past
// 48, add one more candidate day below.)
//
// Returns { date, reachable } where:
//   - date: the resolved Date object (always set, even if not reachable —
//     in that case it's the closest candidate, just for display)
//   - reachable: true if that time-of-day is actually bookable right now
function resolveBookableDateTime(hours, minutes) {
  const now = new Date()
  const windowEnd = new Date(now.getTime() + MAX_LEAD_HOURS * 60 * 60 * 1000)
  const isInWindow = (d) => d.getTime() >= now.getTime() && d.getTime() <= windowEnd.getTime()

  // Build candidate dates: today + however many extra days the window
  // could possibly reach (rounded up), so this scales automatically
  // if MAX_LEAD_HOURS changes later.
  const extraDays = Math.ceil(MAX_LEAD_HOURS / 24)
  for (let dayOffset = 0; dayOffset <= extraDays; dayOffset++) {
    const candidate = new Date(now)
    candidate.setDate(candidate.getDate() + dayOffset)
    candidate.setHours(hours, minutes, 0, 0)
    if (isInWindow(candidate)) {
      return { date: candidate, reachable: true }
    }
  }

  // Nothing in the window matches this time-of-day — default to
  // "today" just so something renders, but flag it as not reachable.
  const fallback = new Date(now)
  fallback.setHours(hours, minutes, 0, 0)
  return { date: fallback, reachable: false }
}

// Each step in the wizard has a unique key. We move forward by changing
// `step` to the next key in the relevant FLOW array below.
const ONE_DAY_FLOW = [
  'pathChoice', 'ritual', 'time', 'location',
  'shakha', 'ritviks', 'notes', 'emergency', 'review',
]

const MULTI_DAY_FLOW = [
  'pathChoice', 'ritual', 'startDate', 'duration', 'location',
  'amenities', 'dakshina', 'shakha', 'ritviks', 'notes', 'review',
]

// =========================================================================
// SMALL DATE/TIME HELPERS (unchanged behaviour from the original screen)
// =========================================================================
const formatDate = (date) => {
  const d = new Date(date)
  const day = String(d.getDate()).padStart(2, '0')
  const month = String(d.getMonth() + 1).padStart(2, '0')
  const year = d.getFullYear()
  return `${day}/${month}/${year}`
}

const formatDateLong = (date) => {
  const d = new Date(date)
  const weekday = d.toLocaleDateString('en-US', { weekday: 'long' })
  const day = d.getDate()
  const month = d.toLocaleDateString('en-US', { month: 'long' })
  return `${weekday}, ${day} ${month}`
}

const formatTime = (date) => {
  const d = new Date(date)
  const h = String(d.getHours()).padStart(2, '0')
  const m = String(d.getMinutes()).padStart(2, '0')
  return `${h}:${m}`
}

export default function CreateEventScreen({ navigation }) {
  // -----------------------------------------------------------------------
  // WIZARD NAVIGATION STATE
  // -----------------------------------------------------------------------
  // `path` is null until the user picks One-Day or Multi-Day.
  // `step` is the key of the question currently on screen.
  const [path, setPath] = useState(null) // 'oneDay' | 'multiDay'
  const [step, setStep] = useState('pathChoice')

  // -----------------------------------------------------------------------
  // FORM STATE — shared fields (used by both flows)
  // -----------------------------------------------------------------------
  const [selectedCategory, setSelectedCategory] = useState('') // ritual category tab
  const [eventType, setEventType] = useState('')               // the chosen ritual name
  const [locationName, setLocationName] = useState('')
  const [coords, setCoords] = useState(null)                   // { latitude, longitude }
  const [locating, setLocating] = useState(false)
  const [placeSuggestions, setPlaceSuggestions] = useState([])
  const [searchingPlaces, setSearchingPlaces] = useState(false)
  const searchTimerRef = useRef(null)
  const searchAbortRef = useRef(null)
  const [shakha, setShakha] = useState('Taittiriya')

  useEffect(() => {
    return () => {
      if (searchTimerRef.current) clearTimeout(searchTimerRef.current)
      if (searchAbortRef.current) searchAbortRef.current.abort()
    }
  }, [])
  const [showShakhaModal, setShowShakhaModal] = useState(false)
  const [ritviks, setRitviks] = useState('2')
  const [notes, setNotes] = useState('')
  const [submitting, setSubmitting] = useState(false)

  // -----------------------------------------------------------------------
  // FORM STATE — One-Day only
  // -----------------------------------------------------------------------
  // eventDate starts as null because the actual calendar date (today or
  // tomorrow) is only decided once the priest picks a TIME — see
  // resolveBookableDateTime() above. There is no separate date picker
  // for One-Day events; the 30-hour booking window makes one unnecessary.
  const [eventDate, setEventDate] = useState(null)
  const [showTimePicker, setShowTimePicker] = useState(false)
  const [isEmergency, setIsEmergency] = useState(false)
  const [circleCount, setCircleCount] = useState(0)
  const [circleFirst, setCircleFirst] = useState(false)
  const [circleMinutes, setCircleMinutes] = useState(60)

  useEffect(() => {
    const loadCircleCount = async () => {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return
      const { count } = await supabase
        .from('trusted_circle')
        .select('*', { count: 'exact', head: true })
        .eq('brahma_id', user.id)
      const n = count || 0
      setCircleCount(n)
      if (n > 0) setCircleFirst(true)
    }
    loadCircleCount()
  }, [])

  // -----------------------------------------------------------------------
  // FORM STATE — Multi-Day only
  // -----------------------------------------------------------------------
  const [startDate, setStartDate] = useState(new Date())
  const [showStartDatePicker, setShowStartDatePicker] = useState(false)
  const [durationDays, setDurationDays] = useState('3')
  const [accommodation, setAccommodation] = useState(false)
  const [food, setFood] = useState(false)
  const [travel, setTravel] = useState(false)
  const [dailyDakshina, setDailyDakshina] = useState('')

  // -----------------------------------------------------------------------
  // NAVIGATION HELPERS
  // -----------------------------------------------------------------------
  // Moves to the next step in whichever flow we are on.
  const goNext = () => {
    const flow = path === 'multiDay' ? MULTI_DAY_FLOW : ONE_DAY_FLOW
    const currentIndex = flow.indexOf(step)
    if (currentIndex < flow.length - 1) {
      setStep(flow[currentIndex + 1])
    }
  }

  // Moves back one step. From the very first real question, this goes
  // back to the path choice card.
  const goBack = () => {
    const flow = path === 'multiDay' ? MULTI_DAY_FLOW : ONE_DAY_FLOW
    const currentIndex = flow.indexOf(step)
    if (currentIndex > 0) {
      setStep(flow[currentIndex - 1])
    } else {
      navigation.goBack()
    }
  }

  // User taps a path card on the very first screen.
  const choosePath = (chosenPath) => {
    setPath(chosenPath)
    setSelectedCategory(chosenPath === 'multiDay' ? Object.keys(MULTI_DAY_TYPES)[0] : Object.keys(ONE_DAY_TYPES)[0])
    setStep('ritual')
  }

  // -----------------------------------------------------------------------
  // DATE / TIME PICKER HANDLERS
  // -----------------------------------------------------------------------
  // For One-Day events there's only a TIME picker. Whatever time-of-day
  // is picked, we resolve it to today or tomorrow automatically using
  // resolveBookableDateTime() — whichever of the two falls inside the
  // [now, now+30h] booking window.
  const handleTimeChange = (event, selectedTime) => {
    if (Platform.OS === 'android') setShowTimePicker(false)
    if (selectedTime) {
      const { date } = resolveBookableDateTime(selectedTime.getHours(), selectedTime.getMinutes())
      setEventDate(date)
    }
  }

  const handleStartDateChange = (event, selectedDate) => {
    if (Platform.OS === 'android') setShowStartDatePicker(false)
    if (selectedDate) setStartDate(selectedDate)
  }

  // -----------------------------------------------------------------------
  // SUBMIT — talks to the SAME Supabase table with the SAME columns as
  // the original screen. Nothing about the database changes.
  //
  // For Multi-Day events, the extra details (duration, accommodation,
  // food, travel, daily dakshina) don't have their own columns yet, so
  // we fold them into the `description` text as a clean readable block.
  // This keeps the database completely untouched. If you add real
  // columns later, just move this block into proper insert fields.
  // -----------------------------------------------------------------------
  const buildDescription = () => {
    if (path !== 'multiDay') {
      return notes.trim() || null
    }

    const lines = [
      `Duration: ${durationDays} day(s)`,
      `Accommodation: ${accommodation ? 'Available' : 'Not available'}`,
      `Food: ${food ? 'Available' : 'Not available'}`,
      `Travel Assistance: ${travel ? 'Available' : 'Not available'}`,
      `Daily Dakshina: ${dailyDakshina.trim() ? dailyDakshina.trim() : 'Not specified'}`,
    ]
    if (notes.trim()) {
      lines.push('', notes.trim())
    }
    return lines.join('\n')
  }

  // -----------------------------------------------------------------------
  // PLACE AUTOCOMPLETE — free OpenStreetMap Photon search (no API key).
  // Clears any previous GPS pin whenever the user manually types a new
  // place, so Directions never silently points to an old location.
  // -----------------------------------------------------------------------
  const cancelPendingPlaceSearch = () => {
    if (searchTimerRef.current) {
      clearTimeout(searchTimerRef.current)
      searchTimerRef.current = null
    }
    if (searchAbortRef.current) {
      searchAbortRef.current.abort()
      searchAbortRef.current = null
    }
  }

  const formatPhotonFeature = (feature) => {
    const props = feature?.properties || {}
    const geometryCoords = feature?.geometry?.coordinates || []
    const longitude = geometryCoords[0]
    const latitude = geometryCoords[1]
    if (typeof latitude !== 'number' || typeof longitude !== 'number') return null

    const rawParts = [
      props.name,
      props.street,
      props.district,
      props.city,
      props.county,
      props.state,
      props.country,
    ].filter(Boolean)

    // Remove case-insensitive duplicates while preserving order
    const uniqueParts = []
    for (const part of rawParts) {
      const lower = String(part).toLowerCase()
      if (!uniqueParts.some((u) => String(u).toLowerCase() === lower)) {
        uniqueParts.push(part)
      }
    }
    if (uniqueParts.length === 0) return null

    const title = String(uniqueParts[0])
    const subtitle = uniqueParts.slice(1).join(', ')
    const fullLabel = uniqueParts.join(', ')
    return {
      key: `${props.osm_type || 'x'}-${props.osm_id || `${latitude}-${longitude}`}`,
      title,
      subtitle,
      fullLabel,
      latitude,
      longitude,
    }
  }

  const handleLocationTextChange = (text) => {
    setLocationName(text)
    // Clear any previously attached GPS/search pin when user edits text
    if (coords) setCoords(null)

    cancelPendingPlaceSearch()
    const query = text.trim()
    if (query.length < 3) {
      setPlaceSuggestions([])
      setSearchingPlaces(false)
      return
    }

    setSearchingPlaces(true)
    searchTimerRef.current = setTimeout(async () => {
      const controller = new AbortController()
      searchAbortRef.current = controller
      try {
        const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(query)}&limit=5&lang=en`
        const response = await fetch(url, {
          signal: controller.signal,
          headers: { Accept: 'application/json' },
        })
        if (!response.ok) throw new Error(`HTTP ${response.status}`)
        const json = await response.json()
        const formatted = (json?.features || [])
          .map(formatPhotonFeature)
          .filter(Boolean)
        setPlaceSuggestions(formatted)
      } catch (e) {
        if (e?.name !== 'AbortError') {
          setPlaceSuggestions([])
        }
      } finally {
        if (searchAbortRef.current === controller) {
          searchAbortRef.current = null
          setSearchingPlaces(false)
        }
      }
    }, 400)
  }

  const handleSelectSuggestion = (item) => {
    cancelPendingPlaceSearch()
    setLocationName(item.fullLabel)
    setCoords({ latitude: item.latitude, longitude: item.longitude })
    setPlaceSuggestions([])
    setSearchingPlaces(false)
  }

  // -----------------------------------------------------------------------
  // LOCATION — fetches current GPS coordinates and converts them into a
  // readable address using expo-location's reverse geocoder.
  // -----------------------------------------------------------------------
  const handleUseCurrentLocation = async () => {
    if (locating) return
    cancelPendingPlaceSearch()
    setPlaceSuggestions([])
    setSearchingPlaces(false)
    setLocating(true)
    try {
      const { status } = await Location.requestForegroundPermissionsAsync()
      if (status !== 'granted') {
        Alert.alert(
          'Location permission needed',
          'Please allow location access in your phone settings so Satkosha can fill in the event address.'
        )
        return
      }

      const servicesEnabled = await Location.hasServicesEnabledAsync()
      if (!servicesEnabled) {
        Alert.alert(
          'Location is turned off',
          'Please turn on GPS / Location Services on your phone and try again.'
        )
        return
      }

      const position = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      })
      const { latitude, longitude } = position.coords
      setCoords({ latitude, longitude })

      const places = await Location.reverseGeocodeAsync({ latitude, longitude })
      const place = places?.[0]
      if (place) {
        const parts = [
          place.name,
          place.street,
          place.district || place.subregion,
          place.city,
          place.region,
        ].filter(Boolean)
        // Remove duplicate parts (Android sometimes repeats city/name)
        const uniqueParts = parts.filter((part, i) => parts.indexOf(part) === i)
        if (uniqueParts.length > 0) {
          setLocationName(uniqueParts.join(', '))
          return
        }
      }

      // Fallback if reverse geocoding returns no address
      setLocationName(`${latitude.toFixed(5)}, ${longitude.toFixed(5)}`)
    } catch (e) {
      Alert.alert(
        'Could not get location',
        e?.message || 'Please check your GPS signal or type the location manually.'
      )
    } finally {
      setLocating(false)
    }
  }

  const handleSubmit = async () => {
    // Validation kept exactly as strict as the original screen.
    if (!eventType) { Alert.alert('Please select an event type'); return }
    if (!locationName.trim()) { Alert.alert('Please enter location'); return }
    if (!ritviks || parseInt(ritviks) < 1) { Alert.alert('Please enter Rutviks needed'); return }
    if (path === 'multiDay' && (!durationDays || parseInt(durationDays) < 1)) {
      Alert.alert('Please enter how many days the Yagam will run')
      return
    }
    // One-Day events can only be booked between right now and
    // MAX_LEAD_HOURS from now. (Multi-Day Yagam is exempt.)
    if (path !== 'multiDay') {
      if (!eventDate) { Alert.alert('Please pick a time'); return }
      const msUntil = eventDate.getTime() - Date.now()
      const withinWindow = msUntil >= 0 && msUntil <= MAX_LEAD_HOURS * 60 * 60 * 1000
      if (!withinWindow) {
        Alert.alert(
          'Time no longer available',
          `One-Day events can only be booked between now and ${MAX_LEAD_HOURS} hours from now. Please go back and pick a different time.`
        )
        return
      }
    }

    const ritvikCount = parseInt(ritviks)
    const applicationsTarget = ritvikCount * 3

    // The event's date: One-Day uses the picked date/time directly.
    // Multi-Day uses the start date (time defaults to start of day since
    // multi-day events don't ask for a specific hour).
    const finalEventDate = path === 'multiDay' ? startDate : eventDate

    setSubmitting(true)
    try {
      const { data: { user }, error: userError } = await supabase.auth.getUser()
      if (userError || !user) throw new Error('User session not found. Please log in again.')

      const payload = {
        brahma_id: user.id,
        // Title is no longer typed by the user — the chosen ritual name
        // becomes the title automatically, removing a manual step.
        title: eventType,
        description: buildDescription(),
        event_type: eventType,
        event_date: finalEventDate.toISOString(),
        location_name: locationName.trim(),
        shakha_required: shakha,
        ritviks_required: ritvikCount,
        applications_target: applicationsTarget,
        // Multi-day events are never marked emergency; that toggle only
        // makes sense for the urgent, single-day case.
        is_emergency: path === 'multiDay' ? false : isEmergency,
        status: 'open',
        visibility: circleFirst && circleCount > 0 ? 'circle_only' : 'public',
        circle_expires_at:
          circleFirst && circleCount > 0
            ? new Date(Date.now() + circleMinutes * 60 * 1000).toISOString()
            : null,
      }

      // Save GPS coordinates when available. If the database table does
      // not have latitude/longitude columns yet, retry without them so
      // event posting still works instead of failing.
      let usedFallbackWithoutCoords = false
      if (coords) {
        const { error: coordsError } = await supabase
          .from('ritvik_events')
          .insert({
            ...payload,
            latitude: coords.latitude,
            longitude: coords.longitude,
          })

        if (coordsError) {
          const msg = (coordsError.message || '').toLowerCase()
          const missingGeoColumn =
            msg.includes('latitude') || msg.includes('longitude')
          if (!missingGeoColumn) throw coordsError

          const { error: fallbackError } = await supabase
            .from('ritvik_events')
            .insert(payload)
          if (fallbackError) throw fallbackError
          usedFallbackWithoutCoords = true
        }
      } else {
        const { error } = await supabase.from('ritvik_events').insert(payload)
        if (error) throw error
      }

      Alert.alert(
        '✅ Event Posted!',
        usedFallbackWithoutCoords
          ? `${eventType} scheduled for ${formatDate(finalEventDate)}.\n\nTip: Add latitude & longitude columns in Supabase to save the exact GPS pin.`
          : `${eventType} scheduled for ${formatDate(finalEventDate)}`,
        [{ text: 'OK', onPress: () => navigation.goBack() }]
      )
    } catch (e) {
      Alert.alert('Error', e.message)
    } finally {
      setSubmitting(false)
    }
  }

  // -----------------------------------------------------------------------
  // SHARED PROGRESS LABEL — tells the user where they are in the flow,
  // without showing a busy progress bar. Keeps the "calm" feeling.
  // -----------------------------------------------------------------------
  const flow = path === 'multiDay' ? MULTI_DAY_FLOW : ONE_DAY_FLOW
  const stepIndex = flow.indexOf(step)
  const totalSteps = flow.length - 1 // exclude pathChoice from the count

  // A reusable header shown above every question (except the very first
  // path-choice screen, which has its own centered header).
  const QuestionHeader = ({ title, subtitle }) => (
    <View style={styles.questionHeader}>
      {step !== 'pathChoice' && (
        <Text style={styles.stepCounter}>Step {stepIndex} of {totalSteps}</Text>
      )}
      <Text style={styles.questionTitle}>{title}</Text>
      {subtitle ? <Text style={styles.questionSubtitle}>{subtitle}</Text> : null}
    </View>
  )

  // A reusable "Continue" button used at the bottom of most steps.
  const ContinueButton = ({ onPress, disabled, label = 'Continue' }) => (
    <TouchableOpacity
      style={[styles.continueBtn, disabled && styles.continueBtnDisabled]}
      onPress={onPress}
      disabled={disabled}
    >
      <Text style={styles.continueBtnText}>{label}</Text>
      <Ionicons name="arrow-forward" size={18} color="#FFFDF9" />
    </TouchableOpacity>
  )

  // =========================================================================
  // STEP RENDERERS
  // Each function returns the JSX for one step. render() below picks
  // which one to show based on the current `step` value.
  // =========================================================================

  // --- Step: choose One-Day vs Multi-Day -----------------------------------
  const renderPathChoice = () => (
    <View style={styles.pathContainer}>
      <Text style={styles.pathHeading}>What are you posting?</Text>
      <Text style={styles.pathSubheading}>Choose the kind of requirement</Text>

      <TouchableOpacity style={styles.pathCard} onPress={() => choosePath('oneDay')}>
        <Text style={styles.pathCardEmoji}>🪔</Text>
        <Text style={styles.pathCardTitle}>One-Day Requirement</Text>
        <Text style={styles.pathCardDesc}>A single ritual on one date</Text>
      </TouchableOpacity>

      <TouchableOpacity style={styles.pathCard} onPress={() => choosePath('multiDay')}>
        <Text style={styles.pathCardEmoji}>🔥</Text>
        <Text style={styles.pathCardTitle}>Multi-Day Yagam</Text>
        <Text style={styles.pathCardDesc}>A longer ceremony spanning several days</Text>
      </TouchableOpacity>
    </View>
  )

  // --- Step: choose the ritual (shared by both flows, different lists) ---
  const renderRitual = () => {
    const TYPES = path === 'multiDay' ? MULTI_DAY_TYPES : ONE_DAY_TYPES
    return (
      <View>
        <QuestionHeader
          title={path === 'multiDay' ? 'Which Yagam is this?' : 'Choose the ritual'}
        />
        <View style={styles.categoryRow}>
          {Object.keys(TYPES).map((cat) => (
            <TouchableOpacity
              key={cat}
              style={[styles.categoryTab, selectedCategory === cat && styles.categoryTabActive]}
              onPress={() => { setSelectedCategory(cat); setEventType('') }}
            >
              <Text style={[styles.categoryTabText, selectedCategory === cat && styles.categoryTabTextActive]}>
                {cat}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
        <View style={styles.chipsWrap}>
          {TYPES[selectedCategory].map((type) => (
            <TouchableOpacity
              key={type}
              style={[styles.typeChip, eventType === type && styles.typeChipActive]}
              onPress={() => setEventType(type)}
            >
              <Text style={[styles.typeChipText, eventType === type && styles.typeChipTextActive]}>
                {type}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
        <ContinueButton onPress={goNext} disabled={!eventType} />
      </View>
    )
  }

  // --- Step: One-Day time (date is resolved automatically) -----------------
  // There is no calendar here on purpose. The booking window is only
  // [now, now + 30 hours], so the priest only ever needs to pick a TIME —
  // we work out whether that lands today or tomorrow ourselves.
  const renderTime = () => {
    // Before any time is picked, default the picker to "now" so it opens
    // in a sensible place. eventDate stays null until they actually pick.
    const pickerValue = eventDate || new Date()
    const tooSoon = eventDate !== null && (() => {
      const msUntil = eventDate.getTime() - Date.now()
      return !(msUntil >= 0 && msUntil <= MAX_LEAD_HOURS * 60 * 60 * 1000)
    })()

    const handleTimeContinue = () => {
      if (!eventDate) {
        Alert.alert('Please pick a time')
        return
      }
      if (tooSoon) {
        Alert.alert(
          'Time no longer available',
          `One-Day events can only be booked between now and ${MAX_LEAD_HOURS} hours from now. Please pick a different time.`
        )
        return
      }
      goNext()
    }

    // "Today" / "Tomorrow" / a short date label, worked out from the
    // resolved date by comparing whole calendar days (not just hours),
    // so this stays correct even if the window stretches past 24h.
    const dayLabel = (() => {
      if (!eventDate) return ''
      const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate())
      const daysApart = Math.round((startOfDay(eventDate) - startOfDay(new Date())) / (1000 * 60 * 60 * 24))
      if (daysApart === 0) return 'Today'
      if (daysApart === 1) return 'Tomorrow'
      return formatDateLong(eventDate) // e.g. "Sunday, 28 June" for anything further out
    })()

    return (
      <View>
        <QuestionHeader
          title="What time should Rutviks arrive?"
          subtitle={`Bookable only between now and ${MAX_LEAD_HOURS} hours from now`}
        />

        <TouchableOpacity style={styles.bigPickerBtn} onPress={() => setShowTimePicker(true)}>
          <Ionicons name="time" size={20} color="#7A4E2D" />
          <Text style={styles.bigPickerBtnText}>
            {eventDate ? `${dayLabel}, ${formatTime(eventDate)}` : 'Choose a time'}
          </Text>
        </TouchableOpacity>

        {showTimePicker && (
          <DateTimePicker
            value={pickerValue}
            mode="time"
            display={Platform.OS === 'ios' ? 'spinner' : 'default'}
            onChange={handleTimeChange}
          />
        )}

        {/* Inline warning — only shows once a time has been picked that
            falls outside the bookable window */}
        {tooSoon && (
          <Text style={styles.leadTimeWarning}>
            ⏱ That time isn't bookable right now. Please choose a time between now and {MAX_LEAD_HOURS} hours from now.
          </Text>
        )}

        <ContinueButton onPress={handleTimeContinue} />
      </View>
    )
  }

  // --- Step: Multi-Day start date ------------------------------------------
  const renderStartDate = () => (
    <View>
      <QuestionHeader title="When does the Yagam begin?" />
      <TouchableOpacity style={styles.bigPickerBtn} onPress={() => setShowStartDatePicker(true)}>
        <Ionicons name="calendar" size={20} color="#7A4E2D" />
        <Text style={styles.bigPickerBtnText}>{formatDateLong(startDate)}</Text>
      </TouchableOpacity>
      {showStartDatePicker && (
        <DateTimePicker
          value={startDate}
          mode="date"
          display={Platform.OS === 'ios' ? 'spinner' : 'default'}
          onChange={handleStartDateChange}
        />
      )}
      <ContinueButton onPress={goNext} />
    </View>
  )

  // --- Step: Multi-Day duration --------------------------------------------
  const renderDuration = () => (
    <View>
      <QuestionHeader title="How many days will it run?" />
      <View style={styles.counterRow}>
        <TouchableOpacity
          style={styles.counterBtn}
          onPress={() => setDurationDays((v) => String(Math.max(1, parseInt(v || 1) - 1)))}
        >
          <Ionicons name="remove" size={20} color="#7A4E2D" />
        </TouchableOpacity>
        <Text style={styles.counterValue}>{durationDays}</Text>
        <TouchableOpacity
          style={styles.counterBtn}
          onPress={() => setDurationDays((v) => String(Math.min(60, parseInt(v || 1) + 1)))}
        >
          <Ionicons name="add" size={20} color="#7A4E2D" />
        </TouchableOpacity>
      </View>
      <Text style={styles.counterCaption}>days</Text>
      <ContinueButton onPress={goNext} />
    </View>
  )

  // --- Step: Location (shared) ---------------------------------------------
  // Users can type an address manually OR tap "Use My Current Location"
  // to auto-fill the address and attach exact GPS coordinates.
  const renderLocation = () => (
    <View>
      <QuestionHeader
        title="Where is the event?"
        subtitle="Search & pick a place, or use your phone's current GPS location"
      />

      <TextInput
        placeholder="Search your city or place"
        placeholderTextColor="#A89B89"
        style={[styles.input, { marginBottom: searchingPlaces || placeSuggestions.length > 0 ? 8 : 16 }]}
        value={locationName}
        onChangeText={handleLocationTextChange}
        autoCorrect={false}
      />

      {searchingPlaces && (
        <View style={styles.searchingRow}>
          <ActivityIndicator size="small" color="#B8893C" />
          <Text style={styles.searchingText}>Searching places...</Text>
        </View>
      )}

      {placeSuggestions.length > 0 && (
        <View style={styles.suggestionsBox}>
          {placeSuggestions.map((item, idx) => (
            <TouchableOpacity
              key={item.key}
              style={[
                styles.suggestionRow,
                idx === placeSuggestions.length - 1 && { borderBottomWidth: 0 },
              ]}
              onPress={() => handleSelectSuggestion(item)}
            >
              <Ionicons name="location-outline" size={18} color="#7A4E2D" style={{ marginTop: 2 }} />
              <View style={{ flex: 1 }}>
                <Text style={styles.suggestionTitle}>{item.title}</Text>
                {item.subtitle ? (
                  <Text style={styles.suggestionSubtitle} numberOfLines={1}>
                    {item.subtitle}
                  </Text>
                ) : null}
              </View>
            </TouchableOpacity>
          ))}
        </View>
      )}

      <TouchableOpacity
        style={[styles.locationBtn, locating && { opacity: 0.7 }]}
        onPress={handleUseCurrentLocation}
        disabled={locating}
      >
        {locating ? (
          <ActivityIndicator size="small" color="#7A4E2D" />
        ) : (
          <Ionicons name="locate" size={18} color="#7A4E2D" />
        )}
        <Text style={styles.locationBtnText}>
          {locating ? 'Finding your location...' : 'Use My Current Location'}
        </Text>
      </TouchableOpacity>

      <ContinueButton onPress={goNext} disabled={!locationName.trim()} />
    </View>
  )

  // --- Step: Multi-Day amenities (accommodation / food / travel) ----------
  const renderAmenities = () => (
    <View>
      <QuestionHeader title="What support is provided for visiting Rutviks?" />

      <View style={styles.switchRow}>
        <View style={styles.switchLabelGroup}>
          <Ionicons name="home" size={18} color="#7A4E2D" />
          <Text style={styles.switchLabel}>Accommodation</Text>
        </View>
        <Switch
          value={accommodation}
          onValueChange={setAccommodation}
          trackColor={{ false: '#E8DED1', true: '#D9B679' }}
          thumbColor={accommodation ? '#B8893C' : '#FFFDF9'}
        />
      </View>

      <View style={styles.switchRow}>
        <View style={styles.switchLabelGroup}>
          <Ionicons name="restaurant" size={18} color="#7A4E2D" />
          <Text style={styles.switchLabel}>Food</Text>
        </View>
        <Switch
          value={food}
          onValueChange={setFood}
          trackColor={{ false: '#E8DED1', true: '#D9B679' }}
          thumbColor={food ? '#B8893C' : '#FFFDF9'}
        />
      </View>

      <View style={styles.switchRow}>
        <View style={styles.switchLabelGroup}>
          <Ionicons name="car" size={18} color="#7A4E2D" />
          <Text style={styles.switchLabel}>Travel Assistance</Text>
        </View>
        <Switch
          value={travel}
          onValueChange={setTravel}
          trackColor={{ false: '#E8DED1', true: '#D9B679' }}
          thumbColor={travel ? '#B8893C' : '#FFFDF9'}
        />
      </View>

      <ContinueButton onPress={goNext} />
    </View>
  )

  // --- Step: Multi-Day daily dakshina --------------------------------------
  const renderDakshina = () => (
    <View>
      <QuestionHeader title="Daily Dakshina" subtitle="Optional — leave blank if not decided yet" />
      <TextInput
        placeholder="e.g. ₹1100 per day"
        placeholderTextColor="#A89B89"
        style={styles.input}
        value={dailyDakshina}
        onChangeText={setDailyDakshina}
        keyboardType="default"
      />
      <ContinueButton onPress={goNext} />
    </View>
  )

  // --- Step: Shakha (shared) ------------------------------------------------
  const renderShakha = () => (
    <View>
      <QuestionHeader title="Which Shakha is required?" />
      <TouchableOpacity style={styles.shakhaSelector} onPress={() => setShowShakhaModal(true)}>
        <Text style={styles.shakhaSelectorText}>{shakha}</Text>
        <Ionicons name="chevron-forward" size={18} color="#B8A88E" />
      </TouchableOpacity>
      <ContinueButton onPress={goNext} />
    </View>
  )

  // --- Step: Rutviks required (shared) --------------------------------------
  const renderRitviks = () => (
    <View>
      <QuestionHeader title="How many Rutviks are required?" />
      <View style={styles.counterRow}>
        <TouchableOpacity
          style={styles.counterBtn}
          onPress={() => setRitviks((v) => String(Math.max(1, parseInt(v || 1) - 1)))}
        >
          <Ionicons name="remove" size={20} color="#7A4E2D" />
        </TouchableOpacity>
        <Text style={styles.counterValue}>{ritviks}</Text>
        <TouchableOpacity
          style={styles.counterBtn}
          onPress={() => setRitviks((v) => String(Math.min(20, parseInt(v || 1) + 1)))}
        >
          <Ionicons name="add" size={20} color="#7A4E2D" />
        </TouchableOpacity>
      </View>
      <ContinueButton onPress={goNext} />
    </View>
  )

  // --- Step: Notes (shared, optional) ---------------------------------------
  const renderNotes = () => (
    <View>
      <QuestionHeader title="Any additional notes?" subtitle="Optional" />
      <TextInput
        placeholder="Details Rutviks should know..."
        placeholderTextColor="#A89B89"
        style={[styles.input, styles.notesInput]}
        multiline
        value={notes}
        onChangeText={setNotes}
      />
      <ContinueButton onPress={goNext} label="Continue" />
    </View>
  )

  // --- Step: Emergency toggle (One-Day only) --------------------------------
  const renderEmergency = () => (
    <View>
      <QuestionHeader title="Is this an emergency requirement?" subtitle="Urgent posts are highlighted to nearby Rutviks" />
      <View style={styles.switchRow}>
        <View style={styles.switchLabelGroup}>
          <Ionicons name="alert-circle" size={18} color="#7A4E2D" />
          <Text style={styles.switchLabel}>Emergency Event</Text>
        </View>
        <Switch
          value={isEmergency}
          onValueChange={setIsEmergency}
          trackColor={{ false: '#E8DED1', true: '#D9B679' }}
          thumbColor={isEmergency ? '#B8893C' : '#FFFDF9'}
        />
      </View>
      <ContinueButton onPress={goNext} label="Review" />
    </View>
  )

  // --- Step: Review (shared, final step before publish) --------------------
  const renderReview = () => (
    <View>
      <QuestionHeader title="Review before publishing" />

      <View style={styles.reviewCard}>
        <Text style={styles.reviewRitualEmoji}>{path === 'multiDay' ? '🔥' : '🪔'}</Text>
        <Text style={styles.reviewRitualName}>{eventType.toUpperCase()}</Text>

        <View style={styles.reviewDivider} />

        <ReviewRow icon="calendar" text={formatDateLong(path === 'multiDay' ? startDate : eventDate)} />
        {path !== 'multiDay' && (
          <ReviewRow icon="time" text={formatTime(eventDate)} />
        )}
        {path === 'multiDay' && (
          <ReviewRow icon="hourglass" text={`${durationDays} day(s)`} />
        )}
        <ReviewRow icon="location" text={locationName} />
        <ReviewRow icon="book" text={shakha} />
        <ReviewRow icon="people" text={`${ritviks} Ritviks`} />

        {path === 'multiDay' && (
          <>
            {accommodation && <ReviewRow icon="home" text="Accommodation provided" />}
            {food && <ReviewRow icon="restaurant" text="Food provided" />}
            {travel && <ReviewRow icon="car" text="Travel assistance provided" />}
            {dailyDakshina.trim() ? <ReviewRow icon="cash" text={dailyDakshina.trim()} /> : null}
          </>
        )}

        {path !== 'multiDay' && isEmergency && (
          <ReviewRow icon="alert-circle" text="Emergency requirement" />
        )}

        {notes.trim() ? (
          <>
            <View style={styles.reviewDivider} />
            <Text style={styles.reviewNotesLabel}>Notes</Text>
            <Text style={styles.reviewNotesText}>{notes.trim()}</Text>
          </>
        ) : null}
      </View>

      <View style={styles.circleCard}>
        <View style={styles.circleTopRow}>
          <View style={styles.switchLabelGroup}>
            <Ionicons name="star" size={18} color="#B8893C" />
            <Text style={styles.circleTitle}>Close Circle First</Text>
          </View>
          <Switch
            value={circleFirst && circleCount > 0}
            disabled={circleCount === 0}
            onValueChange={setCircleFirst}
            trackColor={{ false: '#E8DED1', true: '#D9B679' }}
            thumbColor={circleFirst && circleCount > 0 ? '#B8893C' : '#FFFDF9'}
          />
        </View>
        {circleCount === 0 ? (
          <Text style={styles.circleHint}>
            Add trusted Rutwiks under Profile → Close Circle to notify them first before opening nearby.
          </Text>
        ) : circleFirst ? (
          <>
            <Text style={styles.circleHint}>
              Shown to your {circleCount} Close Circle Rutwik(s) first (any distance), then opens publicly nearby after:
            </Text>
            <View style={styles.durationChipRow}>
              {[
                { label: '30m', value: 30 },
                { label: '1h', value: 60 },
                { label: '2h', value: 120 },
                { label: '6h', value: 360 },
              ].map((opt) => (
                <TouchableOpacity
                  key={opt.value}
                  style={[styles.durationChip, circleMinutes === opt.value && styles.durationChipActive]}
                  onPress={() => setCircleMinutes(opt.value)}
                >
                  <Text
                    style={[
                      styles.durationChipText,
                      circleMinutes === opt.value && styles.durationChipTextActive,
                    ]}
                  >
                    {opt.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </>
        ) : (
          <Text style={styles.circleHint}>
            This event will be visible to all nearby Rutwiks immediately.
          </Text>
        )}
      </View>

      <View style={styles.reviewActionsRow}>
        <TouchableOpacity style={styles.editBtn} onPress={goBack}>
          <Ionicons name="create-outline" size={16} color="#7A4E2D" />
          <Text style={styles.editBtnText}>Edit</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.publishBtn, submitting && { opacity: 0.6 }]}
          onPress={handleSubmit}
          disabled={submitting}
        >
          {submitting
            ? <ActivityIndicator color="#FFFDF9" />
            : <Text style={styles.publishBtnText}>Publish</Text>
          }
        </TouchableOpacity>
      </View>
    </View>
  )

  // Small helper component used only inside the review card above.
  const ReviewRow = ({ icon, text }) => (
    <View style={styles.reviewRow}>
      <Ionicons name={icon} size={16} color="#B8893C" style={styles.reviewRowIcon} />
      <Text style={styles.reviewRowText}>{text}</Text>
    </View>
  )

  // =========================================================================
  // MAIN RENDER — picks which step's JSX to show
  // =========================================================================
  const renderStep = () => {
    switch (step) {
      case 'pathChoice': return renderPathChoice()
      case 'ritual': return renderRitual()
      case 'time': return renderTime()
      case 'startDate': return renderStartDate()
      case 'duration': return renderDuration()
      case 'location': return renderLocation()
      case 'amenities': return renderAmenities()
      case 'dakshina': return renderDakshina()
      case 'shakha': return renderShakha()
      case 'ritviks': return renderRitviks()
      case 'notes': return renderNotes()
      case 'emergency': return renderEmergency()
      case 'review': return renderReview()
      default: return null
    }
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <StatusBar barStyle="dark-content" backgroundColor="#F8F4EC" />

      {/* Header with back arrow. On the very first screen this just exits. */}
      <View style={styles.header}>
        <TouchableOpacity onPress={goBack} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
          <Ionicons name="arrow-back" size={24} color="#2C2C2C" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Post an Event</Text>
        <View style={{ width: 24 }} />
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
      >
        {renderStep()}
      </ScrollView>

      {/* Shakha Modal Sheet — same behaviour as the original screen */}
      {showShakhaModal && (
        <View style={styles.shakhaOverlay}>
          <View style={styles.shakhaModalBox}>
            <View style={styles.shakhaModalHeader}>
              <Text style={styles.shakhaModalTitle}>Select Shakha</Text>
              <TouchableOpacity onPress={() => setShowShakhaModal(false)} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                <Ionicons name="close" size={24} color="#2C2C2C" />
              </TouchableOpacity>
            </View>
            <ScrollView style={{ maxHeight: 300 }} keyboardShouldPersistTaps="handled">
              {SHAKHAS.map((s) => (
                <TouchableOpacity
                  key={s}
                  style={[styles.shakhaOption, shakha === s && styles.shakhaOptionActive]}
                  onPress={() => { setShakha(s); setShowShakhaModal(false) }}
                >
                  <Text style={[styles.shakhaOptionText, shakha === s && { color: '#7A4E2D', fontWeight: '700' }]}>
                    {s}
                  </Text>
                  {shakha === s && <Ionicons name="checkmark" size={18} color="#7A4E2D" />}
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        </View>
      )}
    </SafeAreaView>
  )
}

// =========================================================================
// STYLES
// Palette: background #F8F4EC, cards #FFFDF9, primary #7A4E2D,
// accent #B8893C, borders #E8DED1, text #2C2C2C.
// =========================================================================
const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#F8F4EC' },

  header: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: 20, paddingVertical: 14,
    borderBottomWidth: 1, borderBottomColor: '#E8DED1',
  },
  headerTitle: { fontSize: 18, fontWeight: '700', color: '#2C2C2C' },

  scroll: { flex: 1 },
  scrollContent: { flexGrow: 1, paddingHorizontal: 24, paddingTop: 28, paddingBottom: 60 },

  // ---- Path choice screen ----
  pathContainer: { paddingTop: 12 },
  pathHeading: { fontSize: 24, fontWeight: '700', color: '#2C2C2C', textAlign: 'center' },
  pathSubheading: { fontSize: 14, color: '#7A6E5D', textAlign: 'center', marginTop: 6, marginBottom: 32 },
  pathCard: {
    backgroundColor: '#FFFDF9', borderRadius: 18, borderWidth: 1, borderColor: '#E8DED1',
    paddingVertical: 28, paddingHorizontal: 20, alignItems: 'center', marginBottom: 18,
    shadowColor: '#7A4E2D', shadowOpacity: 0.08, shadowRadius: 10, shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  pathCardEmoji: { fontSize: 36, marginBottom: 10 },
  pathCardTitle: { fontSize: 17, fontWeight: '700', color: '#2C2C2C' },
  pathCardDesc: { fontSize: 13, color: '#7A6E5D', marginTop: 4, textAlign: 'center' },

  // ---- Shared question header ----
  questionHeader: { marginBottom: 24 },
  stepCounter: { fontSize: 12, color: '#B8893C', fontWeight: '600', marginBottom: 8, letterSpacing: 0.5 },
  questionTitle: { fontSize: 21, fontWeight: '700', color: '#2C2C2C', lineHeight: 28 },
  questionSubtitle: { fontSize: 13, color: '#7A6E5D', marginTop: 6 },

  // ---- Ritual category / chips ----
  categoryRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 },
  categoryTab: {
    paddingHorizontal: 14, paddingVertical: 7, borderRadius: 16,
    backgroundColor: '#FFFDF9', borderWidth: 1, borderColor: '#E8DED1',
  },
  categoryTabActive: { backgroundColor: '#7A4E2D', borderColor: '#7A4E2D' },
  categoryTabText: { fontSize: 12, color: '#7A6E5D', fontWeight: '500' },
  categoryTabTextActive: { color: '#FFFDF9' },
  chipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 28 },
  typeChip: {
    paddingHorizontal: 14, paddingVertical: 10, borderRadius: 12,
    backgroundColor: '#FFFDF9', borderWidth: 1, borderColor: '#E8DED1',
  },
  typeChipActive: { backgroundColor: '#B8893C', borderColor: '#B8893C' },
  typeChipText: { fontSize: 14, color: '#2C2C2C', fontWeight: '500' },
  typeChipTextActive: { color: '#FFFDF9', fontWeight: '700' },

  // ---- Generic text input ----
  input: {
    borderWidth: 1, borderColor: '#E8DED1', borderRadius: 14,
    paddingHorizontal: 16, paddingVertical: 14, fontSize: 15, color: '#2C2C2C',
    backgroundColor: '#FFFDF9', marginBottom: 16,
  },
  notesInput: { height: 110, textAlignVertical: 'top' },

  // ---- Big date/time picker button ----
  bigPickerBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    borderWidth: 1, borderColor: '#E8DED1', borderRadius: 14,
    paddingHorizontal: 18, paddingVertical: 18, backgroundColor: '#FFFDF9', marginBottom: 28,
  },
  bigPickerBtnText: { fontSize: 16, color: '#2C2C2C', fontWeight: '700' },

  // ---- Lead-time warning (20-hour rule) ----
  leadTimeWarning: {
    fontSize: 13, color: '#B5532E', backgroundColor: '#FBEDE7',
    borderWidth: 1, borderColor: '#EFCBBB', borderRadius: 12,
    paddingHorizontal: 14, paddingVertical: 12, marginTop: -16, marginBottom: 24, lineHeight: 18,
  },

  // ---- Location GPS button, autocomplete & badge ----
  searchingRow: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    paddingHorizontal: 4, marginBottom: 10,
  },
  searchingText: { fontSize: 12, color: '#7A6E5D' },
  suggestionsBox: {
    backgroundColor: '#FFFDF9', borderWidth: 1, borderColor: '#E8DED1',
    borderRadius: 12, marginBottom: 14, overflow: 'hidden',
    shadowColor: '#7A4E2D', shadowOpacity: 0.08, shadowRadius: 8, shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  suggestionRow: {
    flexDirection: 'row', alignItems: 'flex-start', gap: 10,
    paddingHorizontal: 14, paddingVertical: 12,
    borderBottomWidth: 1, borderBottomColor: '#F2E9DD',
  },
  suggestionTitle: { fontSize: 14, color: '#2C2C2C', fontWeight: '600' },
  suggestionSubtitle: { fontSize: 12, color: '#7A6E5D', marginTop: 2 },
  locationBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    backgroundColor: '#F5E8D5', borderWidth: 1, borderColor: '#D9B679',
    borderRadius: 12, paddingHorizontal: 14, paddingVertical: 14, marginBottom: 24,
  },
  locationBtnText: { fontSize: 14, color: '#7A4E2D', fontWeight: '700' },

  // ---- Shakha selector ----
  shakhaSelector: {
    flexDirection: 'row', alignItems: 'center',
    borderWidth: 1, borderColor: '#E8DED1', borderRadius: 14,
    paddingHorizontal: 16, paddingVertical: 16, backgroundColor: '#FFFDF9', marginBottom: 28,
  },
  shakhaSelectorText: { flex: 1, fontSize: 16, color: '#2C2C2C', fontWeight: '700' },

  // ---- Counter (Rutviks / Duration) ----
  counterRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 28, marginBottom: 4 },
  counterBtn: {
    width: 46, height: 46, borderRadius: 12, borderWidth: 1.5, borderColor: '#7A4E2D',
    justifyContent: 'center', alignItems: 'center', backgroundColor: '#FFFDF9',
  },
  counterValue: { fontSize: 30, fontWeight: '800', color: '#2C2C2C', textAlign: 'center', minWidth: 50 },
  counterCaption: { textAlign: 'center', color: '#7A6E5D', fontSize: 13, marginTop: 8, marginBottom: 24 },

  // ---- Switch rows (amenities / emergency) ----
  switchRow: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingVertical: 14, paddingHorizontal: 16, backgroundColor: '#FFFDF9',
    borderWidth: 1, borderColor: '#E8DED1', borderRadius: 14, marginBottom: 12,
  },
  switchLabelGroup: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  switchLabel: { fontSize: 15, color: '#2C2C2C', fontWeight: '500' },

  // ---- Continue button ----
  continueBtn: {
    flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8,
    backgroundColor: '#7A4E2D', paddingVertical: 17, borderRadius: 14, marginTop: 12,
    shadowColor: '#7A4E2D', shadowOpacity: 0.18, shadowRadius: 8, shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  continueBtnDisabled: { opacity: 0.4 },
  continueBtnText: { color: '#FFFDF9', fontSize: 16, fontWeight: '700' },

  // ---- Review card ----
  reviewCard: {
    backgroundColor: '#FFFDF9', borderRadius: 20, borderWidth: 1, borderColor: '#E8DED1',
    padding: 24, alignItems: 'center',
    shadowColor: '#7A4E2D', shadowOpacity: 0.1, shadowRadius: 12, shadowOffset: { width: 0, height: 5 },
    elevation: 3,
  },
  reviewRitualEmoji: { fontSize: 30, marginBottom: 6 },
  reviewRitualName: { fontSize: 18, fontWeight: '800', color: '#2C2C2C', letterSpacing: 0.5, textAlign: 'center' },
  reviewDivider: { height: 1, backgroundColor: '#E8DED1', width: '100%', marginVertical: 16 },
  reviewRow: { flexDirection: 'row', alignItems: 'center', gap: 10, width: '100%', paddingVertical: 6 },
  reviewRowIcon: { width: 20 },
  reviewRowText: { fontSize: 14, color: '#2C2C2C', fontWeight: '500' },
  reviewNotesLabel: { fontSize: 12, color: '#B8893C', fontWeight: '700', alignSelf: 'flex-start', marginBottom: 4 },
  reviewNotesText: { fontSize: 14, color: '#2C2C2C', alignSelf: 'flex-start', lineHeight: 20 },

  // ---- Close Circle First card on Review step ----
  circleCard: {
    backgroundColor: '#FFFDF9', borderRadius: 16, borderWidth: 1, borderColor: '#E8DED1',
    padding: 16, marginTop: 18,
  },
  circleTopRow: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
  },
  circleTitle: { fontSize: 15, fontWeight: '700', color: '#2C2C2C' },
  circleHint: { fontSize: 12, color: '#7A6E5D', lineHeight: 18, marginTop: 8 },
  durationChipRow: { flexDirection: 'row', gap: 8, marginTop: 10 },
  durationChip: {
    flex: 1, paddingVertical: 8, borderRadius: 10, alignItems: 'center',
    backgroundColor: '#F8F4EC', borderWidth: 1, borderColor: '#E8DED1',
  },
  durationChipActive: { backgroundColor: '#7A4E2D', borderColor: '#7A4E2D' },
  durationChipText: { fontSize: 13, fontWeight: '600', color: '#7A4E2D' },
  durationChipTextActive: { color: '#FFFDF9' },

  // ---- Review action buttons ----
  reviewActionsRow: { flexDirection: 'row', gap: 12, marginTop: 24 },
  editBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    flex: 1, paddingVertical: 16, borderRadius: 14,
    borderWidth: 1.5, borderColor: '#7A4E2D', backgroundColor: 'transparent',
  },
  editBtnText: { color: '#7A4E2D', fontSize: 15, fontWeight: '700' },
  publishBtn: {
    flex: 2, paddingVertical: 16, borderRadius: 14, alignItems: 'center', justifyContent: 'center',
    backgroundColor: '#B8893C',
    shadowColor: '#B8893C', shadowOpacity: 0.25, shadowRadius: 8, shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  publishBtnText: { color: '#FFFDF9', fontSize: 16, fontWeight: '700' },

  // ---- Shakha modal sheet ----
  shakhaOverlay: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
    backgroundColor: 'rgba(44,44,44,0.4)', justifyContent: 'flex-end',
  },
  shakhaModalBox: { backgroundColor: '#FFFDF9', borderTopLeftRadius: 24, borderTopRightRadius: 24, maxHeight: '80%' },
  shakhaModalHeader: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: 20, paddingVertical: 16, borderBottomWidth: 1, borderBottomColor: '#F0E8DC',
  },
  shakhaModalTitle: { fontSize: 18, fontWeight: '700', color: '#2C2C2C' },
  shakhaOption: {
    paddingHorizontal: 20, paddingVertical: 16, flexDirection: 'row',
    justifyContent: 'space-between', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: '#F5EAE0',
  },
  shakhaOptionActive: { backgroundColor: '#FBF3E7' },
  shakhaOptionText: { fontSize: 15, color: '#2C2C2C' },
})