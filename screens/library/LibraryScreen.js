import React, { useState } from 'react'
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  SafeAreaView, StatusBar, TextInput,
} from 'react-native'
import { Ionicons } from '@expo/vector-icons'

const CATEGORIES = ['All', 'Vedas', 'Upanishads', 'Puranas', 'Others']

const RESOURCES = []

export default function LibraryScreen() {
  const [activeCategory, setActiveCategory] = useState('All')
  const [search, setSearch] = useState('')

  const filtered = RESOURCES.filter((r) => {
    const matchCat = activeCategory === 'All' || r.category === activeCategory
    const matchSearch = r.title.toLowerCase().includes(search.toLowerCase())
    return matchCat && matchSearch
  })

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar barStyle="dark-content" backgroundColor="#F7F1E8" />

      <View style={styles.header}>
        <Text style={styles.headerTitle}>Sacred Library</Text>
        <TouchableOpacity>
          <Ionicons name="search" size={22} color="#2E2E2E" />
        </TouchableOpacity>
      </View>

      <View style={styles.searchBox}>
        <Ionicons name="search" size={16} color="#999" style={{ marginRight: 8 }} />
        <TextInput
          placeholder="Search resources..."
          placeholderTextColor="#999"
          style={styles.searchInput}
          value={search}
          onChangeText={setSearch}
        />
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.tabsScroll}
        contentContainerStyle={styles.tabsContainer}
      >
        {CATEGORIES.map((cat) => (
          <TouchableOpacity
            key={cat}
            style={[styles.tab, activeCategory === cat && styles.tabActive]}
            onPress={() => setActiveCategory(cat)}
          >
            <Text style={[styles.tabText, activeCategory === cat && styles.tabTextActive]}>
              {cat}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      <ScrollView showsVerticalScrollIndicator={false} style={styles.scroll}>
        {filtered.length === 0 ? (
          <View style={styles.emptyState}>
            <Ionicons name="book-outline" size={40} color="#C9AE8C" />
            <Text style={styles.emptyText}>No resources yet</Text>
          </View>
        ) : (
          filtered.map((item) => (
            <View key={item.id} style={styles.resourceRow}>
              <View style={styles.resourceIcon}>
                <Ionicons
                  name={item.icon}
                  size={22}
                  color={item.type === 'Audio' ? '#B85C2E' : '#8B4513'}
                />
              </View>
              <View style={styles.resourceInfo}>
                <Text style={styles.resourceTitle}>{item.title}</Text>
                <Text style={styles.resourceMeta}>
                  {item.language} • {item.type} • {item.size}
                </Text>
              </View>
            </View>
          ))
        )}
        <View style={{ height: 20 }} />
      </ScrollView>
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
  searchBox: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFF',
    borderRadius: 10, paddingHorizontal: 14, paddingVertical: 10,
    borderWidth: 1, borderColor: '#E8D5BC', marginHorizontal: 20, marginBottom: 12,
  },
  searchInput: { flex: 1, fontSize: 14, color: '#2E2E2E' },
  tabsScroll: { maxHeight: 48 },
  tabsContainer: { paddingHorizontal: 16, paddingVertical: 8 },
  tab: {
    paddingHorizontal: 16, paddingVertical: 6, borderRadius: 20,
    backgroundColor: '#EDD9C0', marginRight: 8,
  },
  tabActive: { backgroundColor: '#B85C2E' },
  tabText: { fontSize: 13, color: '#666', fontWeight: '500' },
  tabTextActive: { color: '#FFF', fontWeight: '600' },
  scroll: { flex: 1, paddingHorizontal: 20, marginTop: 8 },
  resourceRow: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFF',
    borderRadius: 12, padding: 14, marginBottom: 10,
    borderWidth: 1, borderColor: '#E8D5BC',
    shadowColor: '#000', shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.03, shadowRadius: 2, elevation: 1,
  },
  resourceIcon: {
    width: 44, height: 44, borderRadius: 10, backgroundColor: '#F5E6D3',
    justifyContent: 'center', alignItems: 'center', marginRight: 12,
  },
  resourceInfo: { flex: 1 },
  resourceTitle: { fontSize: 15, fontWeight: '600', color: '#2E2E2E', marginBottom: 3 },
  resourceMeta: { fontSize: 12, color: '#888' },
  emptyState: {
    alignItems: 'center', justifyContent: 'center', paddingVertical: 60,
  },
  emptyText: { fontSize: 14, color: '#999', marginTop: 10 },
})