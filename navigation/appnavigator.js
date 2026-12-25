import React, { useState, useEffect } from 'react'
import { NavigationContainer } from '@react-navigation/native'
import { createNativeStackNavigator } from '@react-navigation/native-stack'
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs'
import { Ionicons } from '@expo/vector-icons'
import { AppState, Platform, View, ActivityIndicator } from 'react-native'
import AsyncStorage from '@react-native-async-storage/async-storage'

// Import Supabase
import { supabase } from '../lib/supabase'
import { LANGUAGE_STORAGE_KEY, getStrings } from '../lib/i18n'
import { syncLiveLocation } from '../lib/liveLocation'

// Import Screens
import LanguageScreen from '../screens/auth/LanguageScreen'
import SignUpScreen from '../screens/auth/SignUpScreen'
import LoginScreen from '../screens/auth/LoginScreen'
import ResetPasswordScreen from '../screens/auth/ResetPasswordScreen'
import HomeScreen from '../screens/HomeScreen'
import CommunityScreen from '../screens/community/CommunityScreen'
import PostDetailScreen from '../screens/community/PostDetailScreen'
import LibraryScreen from '../screens/library/LibraryScreen'
import EventsScreen from '../screens/events/EventsScreen'
import CreateEventScreen from '../screens/events/CreateEventScreen'
import EventDetailScreen from '../screens/events/EventDetailScreen'
import ProfileScreen from '../screens/profile/ProfileScreen'
import PublicProfileScreen from '../screens/profile/PublicProfileScreen'
import TrustedCircleScreen from '../screens/profile/TrustedCircleScreen'
import NotificationPreferencesScreen from '../screens/profile/NotificationPreferencesScreen'
import NewsArticleScreen from '../screens/news/NewsArticleScreen'

const Stack = createNativeStackNavigator()
const Tab = createBottomTabNavigator()

function MainTabs({ language }) {
  const t = getStrings(language)
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarActiveTintColor: '#B85C2E',
        tabBarInactiveTintColor: '#999',
        tabBarStyle: {
          backgroundColor: '#F7F1E8',
          borderTopColor: '#E8D5BC',
          borderTopWidth: 1,
          height: Platform.OS === 'android' ? 90 : 80,
          paddingBottom: Platform.OS === 'android' ? 30 : 20,
          paddingTop: 8,
        },
        tabBarLabelStyle: { fontSize: 11, fontWeight: '500' },
        tabBarIcon: ({ color, size }) => {
          const icons = {
            Home: 'home', Community: 'people', Library: 'book',
            Events: 'calendar', Profile: 'person',
          }
          return <Ionicons name={icons[route.name]} size={size} color={color} />
        },
      })}
    >
      <Tab.Screen name="Home" component={HomeScreen} options={{ tabBarLabel: t.tabHome }} />
      <Tab.Screen name="Community" component={CommunityScreen} options={{ tabBarLabel: t.tabCommunity }} />
      <Tab.Screen name="Library" component={LibraryScreen} options={{ tabBarLabel: t.tabLibrary }} />
      <Tab.Screen name="Events" component={EventsScreen} options={{ tabBarLabel: t.tabEvents }} />
      <Tab.Screen name="Profile" options={{ tabBarLabel: t.tabProfile }}>
        {(props) => <ProfileScreen {...props} language={language} />}
      </Tab.Screen>
    </Tab.Navigator>
  )
}

async function syncProfileFromMetadata(user) {
  if (!user?.id) return
  const meta = user.user_metadata || {}
  if (!meta.surname && !meta.first_name && !meta.full_name) return

  const { data: existing } = await supabase
    .from('profiles')
    .select('id')
    .eq('id', user.id)
    .maybeSingle()

  if (existing) return

  await supabase.from('profiles').upsert(
    {
      id: user.id,
      role: 'rutwik',
      full_name: meta.full_name || [meta.surname, meta.first_name, meta.title].filter(Boolean).join(' ') || user.email?.split('@')[0] || 'Scholar',
      surname: meta.surname || null,
      first_name: meta.first_name || null,
      title: meta.title || null,
      designation: meta.designation || null,
      gotra: meta.gotra || null,
      phone: meta.phone || null,
      address: meta.address || null,
      preferred_language: meta.preferred_language || 'en',
    },
    { onConflict: 'id' }
  )
}

export default function AppNavigator() {
  const [session, setSession] = useState(null)
  const [language, setLanguage] = useState(null) // null = not picked yet (first install)
  const [isRecoveringPassword, setIsRecoveringPassword] = useState(() => {
    try {
      if (Platform.OS === 'web' && typeof window !== 'undefined' && window.location) {
        const hash = window.location.hash || ''
        const search = window.location.search || ''
        return hash.includes('type=recovery') || search.includes('type=recovery')
      }
    } catch (_e) {
      // Ignore URL read issues
    }
    return false
  })
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let mounted = true

    Promise.all([
      supabase.auth.getSession(),
      AsyncStorage.getItem(LANGUAGE_STORAGE_KEY),
    ])
      .then(([sessionResult, savedLang]) => {
        if (!mounted) return
        const currentSession = sessionResult?.data?.session || null
        setSession(currentSession)
        setLanguage(savedLang || null)
        setLoading(false)
        if (currentSession?.user) {
          syncProfileFromMetadata(currentSession.user)
          syncLiveLocation(currentSession.user.id, { prompt: true })
        }
      })
      .catch((err) => {
        console.log('Init session error:', err?.message)
        if (mounted) setLoading(false)
      })

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, nextSession) => {
      setSession(nextSession)
      if (event === 'PASSWORD_RECOVERY') {
        setIsRecoveringPassword(true)
      }
      if (event === 'SIGNED_IN' && nextSession?.user) {
        syncProfileFromMetadata(nextSession.user)
        syncLiveLocation(nextSession.user.id, { prompt: true, force: true })
      }
    })

    // Refresh live location whenever the user brings the app back to the foreground
    const appStateSub = AppState.addEventListener('change', async (nextState) => {
      if (nextState === 'active') {
        const { data: { user } } = await supabase.auth.getUser()
        if (user?.id) {
          syncLiveLocation(user.id, { prompt: false })
        }
      }
    })

    return () => {
      mounted = false
      subscription.unsubscribe()
      appStateSub.remove()
    }
  }, [])

  const handleSelectLanguage = async (langCode) => {
    setLanguage(langCode)
    await AsyncStorage.setItem(LANGUAGE_STORAGE_KEY, langCode)
    if (session?.user?.id) {
      await supabase
        .from('profiles')
        .update({ preferred_language: langCode })
        .eq('id', session.user.id)
    }
  }

  // Show a loading spinner while checking session and saved language
  if (loading) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#F7F1E8' }}>
        <ActivityIndicator size="large" color="#B85C2E" />
      </View>
    )
  }

  if (isRecoveringPassword && session) {
    return (
      <ResetPasswordScreen onComplete={() => setIsRecoveringPassword(false)} />
    )
  }

  return (
    <NavigationContainer>
      <Stack.Navigator
        key={session ? 'app-stack' : 'auth-stack'}
        screenOptions={{ headerShown: false }}
        initialRouteName={session ? 'Main' : !language ? 'Language' : 'Login'}
      >
        {!session ? (
          <>
            <Stack.Screen name="Language">
              {(props) => (
                <LanguageScreen
                  {...props}
                  currentLanguage={language}
                  onSelectLanguage={handleSelectLanguage}
                />
              )}
            </Stack.Screen>
            <Stack.Screen name="SignUp">
              {(props) => <SignUpScreen {...props} language={language || 'en'} />}
            </Stack.Screen>
            <Stack.Screen name="Login">
              {(props) => <LoginScreen {...props} language={language || 'en'} />}
            </Stack.Screen>
          </>
        ) : (
          <>
            <Stack.Screen name="Main">
              {(props) => <MainTabs {...props} language={language || 'en'} />}
            </Stack.Screen>
            {/* Community screens */}
            <Stack.Screen name="PostDetail" component={PostDetailScreen} />
            {/* Event screens */}
            <Stack.Screen name="CreateEvent" component={CreateEventScreen} />
            <Stack.Screen name="EventDetail" component={EventDetailScreen} />
            {/* Profile screens */}
            <Stack.Screen name="PublicProfile" component={PublicProfileScreen} />
            <Stack.Screen name="TrustedCircle" component={TrustedCircleScreen} />
            <Stack.Screen name="NotificationPreferences">
              {(props) => <NotificationPreferencesScreen {...props} language={language || 'en'} />}
            </Stack.Screen>
            <Stack.Screen name="Language">
              {(props) => (
                <LanguageScreen
                  {...props}
                  currentLanguage={language || 'en'}
                  onSelectLanguage={handleSelectLanguage}
                />
              )}
            </Stack.Screen>
            <Stack.Screen name="NewsArticle" component={NewsArticleScreen} />
          </>
        )}
      </Stack.Navigator>
    </NavigationContainer>
  )
}





























