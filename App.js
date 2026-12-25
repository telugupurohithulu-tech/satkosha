import React from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import AppNavigator from './navigation/appnavigator';

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error) {
    console.log('App runtime error:', error);
  }

  render() {
    if (this.state.error) {
      return (
        <View style={styles.container}>
          <Text style={styles.title}>Something went wrong</Text>
          <ScrollView style={styles.box}>
            <Text style={styles.message}>{String(this.state.error?.message || this.state.error)}</Text>
          </ScrollView>
          <TouchableOpacity style={styles.btn} onPress={() => this.setState({ error: null })}>
            <Text style={styles.btnText}>Try Again</Text>
          </TouchableOpacity>
        </View>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  return (
    <ErrorBoundary>
      <SafeAreaProvider>
        <AppNavigator />
      </SafeAreaProvider>
    </ErrorBoundary>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F7F1E8', justifyContent: 'center', padding: 24 },
  title: { fontSize: 20, fontWeight: '700', color: '#2E2E2E', marginBottom: 12 },
  box: { maxHeight: 220, backgroundColor: '#FFF', borderRadius: 12, borderWidth: 1, borderColor: '#EFCBBB', padding: 14, marginBottom: 16 },
  message: { fontSize: 13, color: '#C0392B' },
  btn: { backgroundColor: '#B85C2E', borderRadius: 10, paddingVertical: 14, alignItems: 'center' },
  btnText: { color: '#FFF', fontSize: 15, fontWeight: '700' },
});