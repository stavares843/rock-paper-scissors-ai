import React, { useState } from 'react';
import { ActivityIndicator, Platform, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
// react-native's SafeAreaView only pads on iOS; this one also handles Android's edge-to-edge bars
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useKeepAwake } from 'expo-keep-awake';
import { WebView } from 'react-native-webview';

// The game runs as a web page (docs/ in this repo, published on GitHub Pages):
// hand tracking with MediaPipe and the AI opponent run inside the WebView, so
// the phone app and the browser version are the same game.
const GAME_URL = 'https://stavares843.github.io/rock-paper-scissors-ai/';

export default function App() {
  return (
    <SafeAreaProvider>
      <Game />
    </SafeAreaProvider>
  );
}

function Game() {
  useKeepAwake();
  const [failed, setFailed] = useState(false);
  const [key, setKey] = useState(0);

  if (failed) {
    return (
      <SafeAreaView style={styles.center}>
        <Text style={styles.title}>Can't load the game</Text>
        <Text style={styles.text}>Check your internet connection and try again.</Text>
        <TouchableOpacity
          style={styles.button}
          onPress={() => {
            setFailed(false);
            setKey((k) => k + 1);
          }}
        >
          <Text style={styles.buttonText}>Try again</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar style="dark" />
      <WebView
        key={key}
        source={{ uri: GAME_URL }}
        style={styles.container}
        // Camera inside the page
        allowsInlineMediaPlayback
        mediaPlaybackRequiresUserAction={false}
        mediaCapturePermissionGrantType={Platform.OS === 'ios' ? 'prompt' : undefined}
        // Only the game's own site
        originWhitelist={['https://stavares843.github.io']}
        startInLoadingState
        renderLoading={() => (
          <View style={styles.center}>
            <ActivityIndicator />
          </View>
        )}
        onError={() => setFailed(true)}
        onHttpError={() => setFailed(true)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f6f1e7' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: '#f6f1e7' },
  title: { fontSize: 20, fontWeight: '700', color: '#1d1a16', marginBottom: 6 },
  text: { fontSize: 15, color: '#6d655a', textAlign: 'center', marginBottom: 16 },
  button: { backgroundColor: '#1d1a16', borderRadius: 12, paddingHorizontal: 20, paddingVertical: 12 },
  buttonText: { color: '#fff', fontWeight: '600', fontSize: 16 },
});
