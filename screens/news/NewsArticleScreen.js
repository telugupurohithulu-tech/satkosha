import React from 'react'
import { Linking, ScrollView, StatusBar, StyleSheet, Text, TouchableOpacity, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'

export default function NewsArticleScreen({ route, navigation }) {
  const { article } = route.params
  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <StatusBar barStyle="dark-content" backgroundColor="#F7F1E8" />
      <ScrollView contentContainerStyle={styles.content}>
        <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()}><Ionicons name="arrow-back" size={22} color="#2E2E2E" /><Text style={styles.backText}>Job news</Text></TouchableOpacity>
        <Text style={styles.category}>{article.category || 'Opportunity'}</Text>
        <Text style={styles.title}>{article.title}</Text>
        {article.location ? <View style={styles.metaRow}><Ionicons name="location-outline" size={17} color="#8B6D50" /><Text style={styles.metaText}>{article.location}</Text></View> : null}
        {article.summary ? <Text style={styles.summary}>{article.summary}</Text> : null}
        {article.body ? <Text style={styles.body}>{article.body}</Text> : null}
        {article.source_url ? <TouchableOpacity style={styles.sourceButton} onPress={() => Linking.openURL(article.source_url)}><Text style={styles.sourceButtonText}>Open application details</Text><Ionicons name="open-outline" size={18} color="#FFF" /></TouchableOpacity> : null}
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F7F1E8' }, content: { padding: 20, paddingBottom: 36 }, backButton: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', marginBottom: 32 }, backText: { color: '#2E2E2E', fontSize: 15, fontWeight: '600', marginLeft: 8 }, category: { color: '#B85C2E', fontSize: 13, fontWeight: '700', textTransform: 'uppercase' }, title: { color: '#2E2E2E', fontSize: 27, fontWeight: '700', lineHeight: 36, marginTop: 10 }, metaRow: { flexDirection: 'row', alignItems: 'center', marginTop: 16 }, metaText: { color: '#8B6D50', fontSize: 14, marginLeft: 6 }, summary: { color: '#5E5145', fontSize: 17, lineHeight: 26, fontWeight: '600', marginTop: 26 }, body: { color: '#3F3832', fontSize: 16, lineHeight: 26, marginTop: 20 }, sourceButton: { alignItems: 'center', backgroundColor: '#B85C2E', borderRadius: 12, flexDirection: 'row', justifyContent: 'center', marginTop: 32, padding: 15 }, sourceButtonText: { color: '#FFF', fontSize: 15, fontWeight: '700', marginRight: 8 },
})
