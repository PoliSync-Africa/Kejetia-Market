import { StatusBar } from "expo-status-bar";
import { SafeAreaView, StyleSheet, Text, View } from "react-native";

export default function App() {
  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar style="dark" />
      <View style={styles.container}>
        <View style={styles.logoMark}><Text style={styles.logoLetter}>K</Text></View>
        <Text style={styles.brand}>Kejetia Market</Text>
        <Text style={styles.tagline}>Online Shopping Mall</Text>
        <View style={styles.rule} />
        <Text style={styles.heading}>Your marketplace, on the move.</Text>
        <Text style={styles.description}>Discover products and shop with confidence. We are preparing the mobile shopping experience powered by the existing Kejetia Market platform.</Text>
        <View style={styles.notice}>
          <Text style={styles.noticeTitle}>Mobile app foundation</Text>
          <Text style={styles.noticeBody}>This development build is a starter screen. Sign-in, product browsing, cart, checkout and orders will be added after secure mobile API access is established and tested.</Text>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: "#FFF7ED" },
  container: { flex: 1, justifyContent: "center", paddingHorizontal: 28, paddingVertical: 36 },
  logoMark: { width: 64, height: 64, borderRadius: 18, backgroundColor: "#F97316", alignItems: "center", justifyContent: "center", marginBottom: 18 },
  logoLetter: { color: "#FFFFFF", fontSize: 36, fontWeight: "800" },
  brand: { color: "#171717", fontSize: 30, fontWeight: "800", letterSpacing: -0.8 },
  tagline: { color: "#9A3412", fontSize: 15, fontWeight: "600", marginTop: 4 },
  rule: { width: 56, height: 4, borderRadius: 2, backgroundColor: "#F97316", marginVertical: 28 },
  heading: { color: "#171717", fontSize: 26, lineHeight: 33, fontWeight: "800", maxWidth: 320 },
  description: { color: "#525252", fontSize: 16, lineHeight: 25, marginTop: 12 },
  notice: { backgroundColor: "#FFFFFF", borderColor: "#FED7AA", borderWidth: 1, borderRadius: 16, padding: 16, marginTop: 28 },
  noticeTitle: { color: "#9A3412", fontSize: 14, fontWeight: "800" },
  noticeBody: { color: "#525252", fontSize: 13, lineHeight: 20, marginTop: 7 },
});
