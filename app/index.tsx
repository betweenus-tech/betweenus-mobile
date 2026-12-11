import React, { lazy, Suspense, useEffect, useState } from "react";
import { ActivityIndicator, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { DEMO } from "../src/api";
import { PageStack } from "../src/navigation/PageStack";
import OfflineHome from "../src/offline/OfflineHome";
import BrandMark from "../src/BrandMark";
import { NavigationRow, useUi } from "../src/offline/ui";
// Account code (and Supabase session restoration) is loaded only by explicit choice.
const SharedHome = lazy(() => import("../src/SharedHome"));
const MODE_KEY = "betweenus.mode.v1";
export default function Home() {
  const { c, s } = useUi();
  const [mode, setMode] = useState<"offline" | "account" | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(MODE_KEY)
      .then((value) => {
        if (active && (value === "offline" || value === "account"))
          setMode(value);
        else if (active && DEMO) setMode("account");
      })
      .catch(() => {
        if (active)
          setError(
            "The last mode could not be restored. You can still choose a mode below.",
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);
  async function choose(next: "offline" | "account" | null) {
    setError("");
    try {
      if (next) await AsyncStorage.setItem(MODE_KEY, next);
      else await AsyncStorage.removeItem(MODE_KEY);
    } catch {
      setError(
        "Mode preference could not be saved. Your choice works for this visit.",
      );
    }
    setMode(next);
  }
  if (loading)
    return (
      <SafeAreaView style={[s.safe, { justifyContent: "center" }]}>
        <ActivityIndicator color={c.accent} />
      </SafeAreaView>
    );
  if (mode === "account")
    return (
      <Suspense
        fallback={
          <SafeAreaView style={[s.safe, { justifyContent: "center" }]}>
            <ActivityIndicator color={c.accent} />
          </SafeAreaView>
        }
      >
        <PageStack>
          <SharedHome onExit={() => void choose(null)} />
        </PageStack>
      </Suspense>
    );
  if (mode === "offline")
    return (
      <PageStack>
        <OfflineHome onExit={() => void choose(null)} />
      </PageStack>
    );
  return (
    <SafeAreaView style={s.safe}>
      <ScrollView
        contentContainerStyle={[s.page, { maxWidth: 600, paddingTop: 44 }]}
      >
        <View style={s.row}>
          <BrandMark size={45} />
          <Text style={s.brand}>BetweenUs</Text>
        </View>
        <View style={{ gap: 6 }}>
          <Text accessibilityRole="header" style={s.title}>
            Choose how to use BetweenUs
          </Text>
          <Text style={s.body}>
            Offline and account records are kept separately.
          </Text>
        </View>
        <View style={s.list}>
          <NavigationRow
            icon="phone-portrait-outline"
            title="Use offline — free"
            accessibilityLabel="Use offline — free"
            accessibilityHint="Records stay on this device. No account or internet needed."
            subtitle="Records stay on this device. No account or internet needed."
            onPress={() => void choose("offline")}
          />
          <View style={s.line} />
          <NavigationRow
            icon="people-outline"
            title="Use account mode"
            accessibilityLabel="Use account mode"
            accessibilityHint="Share debt requests for confirmation. Requires email sign-in and internet."
            subtitle="Share debt requests for confirmation. Requires email sign-in and internet."
            onPress={() => void choose("account")}
          />
        </View>
        {!!error && (
          <Text accessibilityRole="alert" style={s.error}>
            {error}
          </Text>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
