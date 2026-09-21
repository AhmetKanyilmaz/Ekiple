import { StatusBar } from "expo-status-bar";
import { StyleSheet, Text, View } from "react-native";

export default function App() {
  return (
    <View style={styles.container}>
      <Text style={styles.eyebrow}>ÇALIŞAN YÖNETİMİ</Text>
      <Text style={styles.title}>Mobil uygulama temeli hazır.</Text>
      <Text style={styles.description}>
        Vardiya ve attendance özellikleri doğrulanmış geliştirme adımlarıyla
        eklenecek.
      </Text>
      <StatusBar style="dark" />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#fff",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 24,
  },
  eyebrow: {
    color: "#64748b",
    fontSize: 12,
    fontWeight: "600",
    letterSpacing: 2,
  },
  title: {
    color: "#0f172a",
    fontSize: 28,
    fontWeight: "700",
    marginTop: 16,
    textAlign: "center",
  },
  description: {
    color: "#475569",
    fontSize: 16,
    lineHeight: 24,
    marginTop: 12,
    maxWidth: 420,
    textAlign: "center",
  },
});
