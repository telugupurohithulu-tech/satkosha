import React, { useCallback, useEffect, useState } from 'react'
import { ActivityIndicator, RefreshControl, ScrollView, StatusBar, StyleSheet, Text, TouchableOpacity, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import { supabase } from '../lib/supabase'

export default function HomeScreen({ navigation }) {
  const [news, setNews] = useState([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)

  const fetchNews = useCallback(async () => {
    try {
      const { data, error } = await supabase.from('news').select('*').order('published_at', { ascending: false }).limit(10)
      if (error) throw error
      setNews(data || [])
    } catch (error) {
      console.log('Error fetching news:', error.message)
      setNews([])
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  useEffect(() => { fetchNews() }, [fetchNews])
  const handleRefresh = () => { setRefreshing(true); fetchNews() }

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <StatusBar barStyle="dark-content" backgroundColor="#F7F1E8" />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} colors={['#B85C2E']} />}>
        <View style={styles.header}>
          <View>
            <Text style={styles.title}>Satkosha</Text>
            <Text style={styles.subtitle}>Opportunities for Vedic scholars</Text>
          </View>
          <View style={styles.headerIcon}><Ionicons name="newspaper-outline" size={22} color="#B85C2E" /></View>
        </View>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Job news</Text>
          <Text style={styles.sectionHint}>Swipe to explore</Text>
        </View>
        {loading ? <View style={styles.loadingBox}><ActivityIndicator size="large" color="#B85C2E" /></View> : news.length === 0 ? (
          <View style={styles.emptyState}>
            <Ionicons name="briefcase-outline" size={40} color="#B89B7A" />
            <Text style={styles.emptyTitle}>No job news yet</Text>
            <Text style={styles.emptyText}>New opportunities for Vedic pandits will appear here.</Text>
          </View>
        ) : (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.newsScroller}>
            {news.map((article) => <TouchableOpacity key={article.id} activeOpacity={0.8} style={styles.newsCard} onPress={() => navigation.navigate('NewsArticle', { article })}>
              <View style={styles.cardTopRow}><Text style={styles.category}>{article.category || 'Opportunity'}</Text><Ionicons name="arrow-forward" size={18} color="#B85C2E" /></View>
              <Text style={styles.articleTitle} numberOfLines={3}>{article.title}</Text>
              {article.summary ? <Text style={styles.articleSummary} numberOfLines={3}>{article.summary}</Text> : null}
              <View style={styles.cardFooter}><Ionicons name="location-outline" size={15} color="#8B6D50" /><Text style={styles.location} numberOfLines={1}>{article.location || 'View details'}</Text></View>
            </TouchableOpacity>)}
          </ScrollView>
        )}
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F7F1E8' }, content: { padding: 20, paddingBottom: 32 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 32 },
  title: { fontSize: 28, fontWeight: '700', color: '#2E2E2E' }, subtitle: { fontSize: 14, color: '#76685A', marginTop: 3 },
  headerIcon: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#F2E3D2', alignItems: 'center', justifyContent: 'center' },
  sectionHeader: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 14 }, sectionTitle: { fontSize: 19, fontWeight: '700', color: '#2E2E2E' }, sectionHint: { fontSize: 12, color: '#8B6D50' },
  loadingBox: { minHeight: 170, alignItems: 'center', justifyContent: 'center' },
  emptyState: { alignItems: 'center', paddingHorizontal: 28, paddingVertical: 40, backgroundColor: '#FFF', borderRadius: 16, borderWidth: 1, borderColor: '#E8D5BC' }, emptyTitle: { fontSize: 16, fontWeight: '700', color: '#2E2E2E', marginTop: 12 }, emptyText: { fontSize: 14, color: '#76685A', textAlign: 'center', lineHeight: 20, marginTop: 6 },
  newsScroller: { gap: 12, paddingRight: 20 }, newsCard: { width: 280, minHeight: 205, padding: 18, borderRadius: 16, backgroundColor: '#FFF', borderWidth: 1, borderColor: '#E8D5BC', justifyContent: 'space-between' }, cardTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, category: { fontSize: 12, fontWeight: '700', color: '#B85C2E', textTransform: 'uppercase' }, articleTitle: { fontSize: 18, fontWeight: '700', color: '#2E2E2E', lineHeight: 25, marginTop: 16 }, articleSummary: { fontSize: 13, color: '#76685A', lineHeight: 19, marginTop: 8 }, cardFooter: { flexDirection: 'row', alignItems: 'center', marginTop: 16 }, location: { flex: 1, fontSize: 13, color: '#8B6D50', marginLeft: 5 },
})
