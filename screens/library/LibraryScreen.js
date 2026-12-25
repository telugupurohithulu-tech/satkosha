import React, { useCallback, useEffect, useState } from 'react'
import {
  ActivityIndicator,
  Alert,
  Modal,
  RefreshControl,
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

const CATEGORIES = ['All', 'Vedas', 'Upanishads', 'Puranas', 'Stotras', 'Others']

export default function LibraryScreen() {
  const [activeCategory, setActiveCategory] = useState('All')
  const [search, setSearch] = useState('')
  const [texts, setTexts] = useState([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [selectedText, setSelectedText] = useState(null)
  const [showAddModal, setShowAddModal] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [form, setForm] = useState({
    title: '',
    category: 'Vedas',
    shakha: '',
    language: 'Sanskrit',
    sanskrit_text: '',
    transliteration: '',
    translation: '',
  })

  const fetchTexts = useCallback(async (isRefresh = false) => {
    try {
      if (!isRefresh) setLoading(true)
      const { data, error } = await supabase
        .from('granthalaya_texts')
        .select('*')
        .order('created_at', { ascending: false })
      if (error) throw error
      setTexts(data || [])
    } catch (e) {
      console.log('Fetch library error:', e.message)
    } finally {
      if (!isRefresh) setLoading(false)
    }
  }, [])

  useEffect(() => {
    fetchTexts(false)
  }, [fetchTexts])

  const onRefresh = async () => {
    setRefreshing(true)
    await fetchTexts(true)
    setRefreshing(false)
  }

  const updateForm = (key, value) => setForm((prev) => ({ ...prev, [key]: value }))

  const handleAddText = async () => {
    if (!form.title.trim()) {
      Alert.alert('Title required', 'Please enter the title of the text or mantra.')
      return
    }
    if (!form.sanskrit_text.trim() && !form.transliteration.trim() && !form.translation.trim()) {
      Alert.alert('Content required', 'Please add Sanskrit text, transliteration, or translation.')
      return
    }

    setSubmitting(true)
    try {
      const { data: { user } } = await supabase.auth.getUser()
      let uploadedBy = null
      if (user) {
        const { data: profile } = await supabase
          .from('profiles')
          .select('id')
          .eq('id', user.id)
          .maybeSingle()
        if (profile) uploadedBy = user.id
      }

      const { error } = await supabase.from('granthalaya_texts').insert({
        title: form.title.trim(),
        category: form.category,
        shakha: form.shakha.trim() || null,
        language: form.language.trim() || 'Sanskrit',
        sanskrit_text: form.sanskrit_text.trim() || null,
        transliteration: form.transliteration.trim() || null,
        translation: form.translation.trim() || null,
        uploaded_by: uploadedBy,
      })
      if (error) throw error

      setShowAddModal(false)
      setForm({
        title: '',
        category: 'Vedas',
        shakha: '',
        language: 'Sanskrit',
        sanskrit_text: '',
        transliteration: '',
        translation: '',
      })
      fetchTexts(true)
    } catch (e) {
      Alert.alert('Could not save text', e.message)
    } finally {
      setSubmitting(false)
    }
  }

  const filtered = texts.filter((item) => {
    const matchCat = activeCategory === 'All' || (item.category || 'Others') === activeCategory
    const q = search.trim().toLowerCase()
    const matchSearch =
      !q ||
      (item.title || '').toLowerCase().includes(q) ||
      (item.shakha || '').toLowerCase().includes(q) ||
      (item.language || '').toLowerCase().includes(q)
    return matchCat && matchSearch
  })

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <StatusBar barStyle="dark-content" backgroundColor="#F7F1E8" />

      <View style={styles.header}>
        <Text style={styles.headerTitle}>Sacred Library</Text>
        <TouchableOpacity
          style={styles.addBtn}
          onPress={() => setShowAddModal(true)}
        >
          <Ionicons name="add" size={18} color="#FFF" />
          <Text style={styles.addBtnText}>Add</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.searchBox}>
        <Ionicons name="search" size={16} color="#999" style={{ marginRight: 8 }} />
        <TextInput
          placeholder="Search texts, shakha, or language..."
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

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color="#B85C2E" />
        </View>
      ) : (
        <ScrollView
          showsVerticalScrollIndicator={false}
          style={styles.scroll}
          contentContainerStyle={{ paddingBottom: 30 }}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={['#B85C2E']} />
          }
        >
          {filtered.length === 0 ? (
            <View style={styles.emptyState}>
              <Ionicons name="book-outline" size={44} color="#C9AE8C" />
              <Text style={styles.emptyTitle}>No texts yet</Text>
              <Text style={styles.emptyText}>
                Tap "+ Add" to contribute a sloka, mantra, or Vedic text.
              </Text>
            </View>
          ) : (
            filtered.map((item) => (
              <TouchableOpacity
                key={item.id}
                style={styles.resourceRow}
                onPress={() => setSelectedText(item)}
                activeOpacity={0.8}
              >
                <View style={styles.resourceIcon}>
                  <Ionicons name="book" size={21} color="#B85C2E" />
                </View>
                <View style={styles.resourceInfo}>
                  <Text style={styles.resourceTitle}>{item.title}</Text>
                  <Text style={styles.resourceMeta}>
                    {[item.category || 'Text', item.language, item.shakha]
                      .filter(Boolean)
                      .join(' · ')}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color="#B8A899" />
              </TouchableOpacity>
            ))
          )}
        </ScrollView>
      )}

      {/* Reader Modal */}
      <Modal
        visible={Boolean(selectedText)}
        animationType="slide"
        onRequestClose={() => setSelectedText(null)}
      >
        <SafeAreaView style={styles.modalSafe} edges={['top', 'bottom']}>
          <View style={styles.modalHeader}>
            <TouchableOpacity onPress={() => setSelectedText(null)}>
              <Ionicons name="close" size={26} color="#2E2E2E" />
            </TouchableOpacity>
            <Text style={styles.modalHeaderTitle} numberOfLines={1}>
              {selectedText?.title}
            </Text>
            <View style={{ width: 26 }} />
          </View>

          <ScrollView contentContainerStyle={styles.readerContent}>
            <Text style={styles.readerMeta}>
              {[selectedText?.category, selectedText?.language, selectedText?.shakha]
                .filter(Boolean)
                .join(' · ')}
            </Text>

            {selectedText?.sanskrit_text ? (
              <View style={styles.readerCard}>
                <Text style={styles.readerLabel}>Sanskrit</Text>
                <Text style={styles.readerBody}>{selectedText.sanskrit_text}</Text>
              </View>
            ) : null}

            {selectedText?.transliteration ? (
              <View style={styles.readerCard}>
                <Text style={styles.readerLabel}>Transliteration</Text>
                <Text style={styles.readerBody}>{selectedText.transliteration}</Text>
              </View>
            ) : null}

            {selectedText?.translation ? (
              <View style={styles.readerCard}>
                <Text style={styles.readerLabel}>Meaning / Translation</Text>
                <Text style={styles.readerBody}>{selectedText.translation}</Text>
              </View>
            ) : null}
          </ScrollView>
        </SafeAreaView>
      </Modal>

      {/* Add Text Modal */}
      <Modal
        visible={showAddModal}
        animationType="slide"
        onRequestClose={() => setShowAddModal(false)}
      >
        <SafeAreaView style={styles.modalSafe} edges={['top', 'bottom']}>
          <View style={styles.modalHeader}>
            <TouchableOpacity onPress={() => setShowAddModal(false)}>
              <Ionicons name="close" size={26} color="#2E2E2E" />
            </TouchableOpacity>
            <Text style={styles.modalHeaderTitle}>Add Sacred Text</Text>
            <View style={{ width: 26 }} />
          </View>

          <ScrollView contentContainerStyle={styles.readerContent} keyboardShouldPersistTaps="handled">
            <Text style={styles.fieldLabel}>Title *</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g. Sri Rudram Namakam"
              placeholderTextColor="#A89B89"
              value={form.title}
              onChangeText={(v) => updateForm('title', v)}
            />

            <Text style={styles.fieldLabel}>Category</Text>
            <View style={styles.chipsWrap}>
              {CATEGORIES.filter((c) => c !== 'All').map((cat) => (
                <TouchableOpacity
                  key={cat}
                  style={[styles.chip, form.category === cat && styles.chipActive]}
                  onPress={() => updateForm('category', cat)}
                >
                  <Text style={[styles.chipText, form.category === cat && styles.chipTextActive]}>
                    {cat}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.fieldLabel}>Shakha (optional)</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g. Taittiriya"
              placeholderTextColor="#A89B89"
              value={form.shakha}
              onChangeText={(v) => updateForm('shakha', v)}
            />

            <Text style={styles.fieldLabel}>Language</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g. Sanskrit / Telugu"
              placeholderTextColor="#A89B89"
              value={form.language}
              onChangeText={(v) => updateForm('language', v)}
            />

            <Text style={styles.fieldLabel}>Sanskrit Text</Text>
            <TextInput
              style={[styles.input, styles.multiline]}
              placeholder="Paste original sloka / mantra..."
              placeholderTextColor="#A89B89"
              multiline
              textAlignVertical="top"
              value={form.sanskrit_text}
              onChangeText={(v) => updateForm('sanskrit_text', v)}
            />

            <Text style={styles.fieldLabel}>Transliteration</Text>
            <TextInput
              style={[styles.input, styles.multiline]}
              placeholder="IAST / English script pronunciation..."
              placeholderTextColor="#A89B89"
              multiline
              textAlignVertical="top"
              value={form.transliteration}
              onChangeText={(v) => updateForm('transliteration', v)}
            />

            <Text style={styles.fieldLabel}>Translation / Meaning</Text>
            <TextInput
              style={[styles.input, styles.multiline]}
              placeholder="Meaning in English, Telugu, Hindi, or Tamil..."
              placeholderTextColor="#A89B89"
              multiline
              textAlignVertical="top"
              value={form.translation}
              onChangeText={(v) => updateForm('translation', v)}
            />

            <TouchableOpacity
              style={[styles.saveBtn, submitting && { opacity: 0.65 }]}
              onPress={handleAddText}
              disabled={submitting}
            >
              {submitting ? (
                <ActivityIndicator color="#FFF" />
              ) : (
                <Text style={styles.saveBtnText}>Save to Library</Text>
              )}
            </TouchableOpacity>
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#F7F1E8' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header: {
    flexDirection: 'row', justifyContent: 'space-between',
    alignItems: 'center', paddingHorizontal: 20, paddingVertical: 14,
  },
  headerTitle: { fontSize: 22, fontWeight: '700', color: '#2E2E2E' },
  addBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    backgroundColor: '#B85C2E', paddingHorizontal: 12, paddingVertical: 7, borderRadius: 18,
  },
  addBtnText: { color: '#FFF', fontSize: 13, fontWeight: '700' },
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
  resourceTitle: { fontSize: 15, fontWeight: '700', color: '#2E2E2E', marginBottom: 3 },
  resourceMeta: { fontSize: 12, color: '#888' },
  emptyState: { alignItems: 'center', justifyContent: 'center', paddingVertical: 70, paddingHorizontal: 32 },
  emptyTitle: { fontSize: 17, fontWeight: '700', color: '#7A6E5D', marginTop: 12 },
  emptyText: { fontSize: 13, color: '#999', marginTop: 6, textAlign: 'center', lineHeight: 19 },
  modalSafe: { flex: 1, backgroundColor: '#F7F1E8' },
  modalHeader: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 20, paddingVertical: 14,
    borderBottomWidth: 1, borderBottomColor: '#E8D5BC',
  },
  modalHeaderTitle: { flex: 1, fontSize: 17, fontWeight: '700', color: '#2E2E2E', textAlign: 'center', marginHorizontal: 10 },
  readerContent: { padding: 20, paddingBottom: 40 },
  readerMeta: { fontSize: 13, fontWeight: '600', color: '#8B6D50', marginBottom: 14 },
  readerCard: {
    backgroundColor: '#FFF', borderRadius: 14, borderWidth: 1, borderColor: '#E8D5BC',
    padding: 16, marginBottom: 14,
  },
  readerLabel: { fontSize: 12, fontWeight: '700', color: '#B85C2E', textTransform: 'uppercase', marginBottom: 8 },
  readerBody: { fontSize: 16, color: '#2E2E2E', lineHeight: 26 },
  fieldLabel: { fontSize: 13, fontWeight: '700', color: '#463C34', marginBottom: 6 },
  input: {
    backgroundColor: '#FFF', borderWidth: 1, borderColor: '#E0CDB9', borderRadius: 11,
    paddingHorizontal: 13, paddingVertical: 11, fontSize: 15, color: '#2E2E2E', marginBottom: 14,
  },
  multiline: { minHeight: 92 },
  chipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 14 },
  chip: {
    backgroundColor: '#FFF', borderWidth: 1, borderColor: '#E0CDB9',
    borderRadius: 18, paddingHorizontal: 12, paddingVertical: 7,
  },
  chipActive: { backgroundColor: '#B85C2E', borderColor: '#B85C2E' },
  chipText: { fontSize: 13, color: '#66584C', fontWeight: '600' },
  chipTextActive: { color: '#FFF' },
  saveBtn: {
    backgroundColor: '#B85C2E', borderRadius: 12, paddingVertical: 15,
    alignItems: 'center', marginTop: 6,
  },
  saveBtnText: { color: '#FFF', fontSize: 15, fontWeight: '700' },
})
