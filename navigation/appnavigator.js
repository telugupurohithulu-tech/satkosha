import React, { useState, useEffect } from 'react'
import { NavigationContainer } from '@react-navigation/native'
import { createNativeStackNavigator } from '@react-navigation/native-stack'
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs'
import { Ionicons } from '@expo/vector-icons'
import { Platform, View, ActivityIndicator } from 'react-native'

// Import Supabase
import { supabase } from '../lib/supabase' // Make sure this path is correct for your project!

// Import Screens
import LoginScreen from '../screens/auth/LoginScreen'
import HomeScreen from '../screens/HomeScreen'
import CommunityScreen from '../screens/community/CommunityScreen'
import PostDetailScreen from '../screens/community/PostDetailScreen'
import LibraryScreen from '../screens/library/LibraryScreen'
import EventsScreen from '../screens/events/EventsScreen'
import CreateEventScreen from '../screens/events/CreateEventScreen'
import EventDetailScreen from '../screens/events/EventDetailScreen'
import ProfileScreen from '../screens/profile/ProfileScreen'
import NewsArticleScreen from '../screens/news/NewsArticleScreen'

const Stack = createNativeStackNavigator()
const Tab = createBottomTabNavigator()

function MainTabs() {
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
      <Tab.Screen name="Home" component={HomeScreen} />
      <Tab.Screen name="Community" component={CommunityScreen} />
      <Tab.Screen name="Library" component={LibraryScreen} />
      <Tab.Screen name="Events" component={EventsScreen} />
      <Tab.Screen name="Profile" component={ProfileScreen} />
    </Tab.Navigator>
  )
}

export default function AppNavigator() {
  const [session, setSession] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    // 1. Check if user is already logged in when app opens
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session)
      setLoading(false)
    })

    // 2. Listen for login/logout/signup events
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session)
    })

    // Cleanup subscription
    return () => subscription.unsubscribe()
  }, [])

  // Show a loading spinner while checking the user session
  if (loading) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#F7F1E8' }}>
        <ActivityIndicator size="large" color="#B85C2E" />
      </View>
    )
  }

  return (
    <NavigationContainer>
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        {/* CONDITIONAL ROUTING: If no session, show Login. If session exists, show Main App! */}
        {!session ? (
          <Stack.Screen name="Login" component={LoginScreen} />
        ) : (
          <>
            <Stack.Screen name="Main" component={MainTabs} />
            {/* Community screens */}
            <Stack.Screen name="PostDetail" component={PostDetailScreen} />
            {/* Event screens */}
            <Stack.Screen name="CreateEvent" component={CreateEventScreen} />
            <Stack.Screen name="EventDetail" component={EventDetailScreen} />
            <Stack.Screen name="NewsArticle" component={NewsArticleScreen} />
          </>
        )}
      </Stack.Navigator>
    </NavigationContainer>
  )
}





























