import React, { useEffect, useRef, useState } from "react";
import { useLocalSearchParams } from "expo-router";
import {
  ActivityIndicator,
  Platform,
  ScrollView,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import AuthGate from "../../src/AuthGate";
import { supabase } from "../../src/auth";
import { Button, useUi } from "../../src/offline/ui";
import { expectedAuthorization, validCallback } from "../../src/oauth";

function redirect(raw: string) {
  if (!validCallback(raw)) throw new Error("Invalid redirect");
  window.location.replace(raw);
}

function Consent({
  id,
  subject,
  signOut,
}: {
  id: string;
  subject: string;
  signOut: () => Promise<void>;
}) {
  const { s, c } = useUi();
  const [request, setRequest] = useState<{ name: string; email: string }>();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const active = useRef(false);
  useEffect(() => {
    active.current = true;
    let cancelled = false;
    async function load() {
      const { data, error } =
        await supabase!.auth.oauth.getAuthorizationDetails(id);
      if (cancelled) return;
      if (error) throw error;
      if ("redirect_url" in data) return redirect(data.redirect_url);
      if (!expectedAuthorization(data, id, subject)) throw new Error();
      setRequest({ name: data.client.name, email: data.user.email });
    }
    void load().catch(() => {
      if (!cancelled) setFailed(true);
    });
    return () => {
      cancelled = true;
      active.current = false;
    };
  }, [id, subject]);
  async function decide(approve: boolean) {
    if (!request || busy) return;
    setBusy(true);
    try {
      const oauth = supabase!.auth.oauth;
      const { data, error } = await (approve
        ? oauth.approveAuthorization(id, { skipBrowserRedirect: true })
        : oauth.denyAuthorization(id, { skipBrowserRedirect: true }));
      if (error) throw error;
      if (active.current) redirect(data.redirect_url);
    } catch {
      if (active.current) setFailed(true);
    }
  }
  return (
    <SafeAreaView style={s.safe}>
      <ScrollView
        contentContainerStyle={[
          s.page,
          { maxWidth: 520, justifyContent: "center", flexGrow: 1 },
        ]}
      >
        {failed ? (
          <Text accessibilityRole="alert" style={s.error}>
            This connection request is invalid or expired. Start again in the
            requesting app.
          </Text>
        ) : !request ? (
          <ActivityIndicator
            accessibilityLabel="Loading connection request"
            color={c.accent}
          />
        ) : (
          <>
            <Text accessibilityRole="header" style={s.title}>
              Connect {request.name}?
            </Text>
            <Text style={s.body}>Signed in as {request.email}</Text>
            <View style={s.card}>
              <Text style={s.cardTitle}>Read balances</Text>
              <Text style={s.body}>
                This app will see your account ID, email and balance totals by
                currency for your ledger, confirmed requests and shared spaces.
                It cannot change your records or read individual expenses.
              </Text>
            </View>
            <Button
              large
              title="Allow access"
              disabled={busy}
              onPress={() => void decide(true)}
            />
            <Button
              large
              title="Deny"
              secondary
              disabled={busy}
              onPress={() => void decide(false)}
            />
            <Button
              large
              title="Use another account"
              secondary
              disabled={busy}
              onPress={() => void signOut()}
            />
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

export default function OAuthConsent() {
  const { authorization_id: id } = useLocalSearchParams<{
    authorization_id?: string;
  }>();
  const { s, c } = useUi();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted)
    return (
      <SafeAreaView style={[s.safe, { justifyContent: "center" }]}>
        <ActivityIndicator
          color={c.accent}
          accessibilityLabel="Loading connection request"
        />
      </SafeAreaView>
    );
  if (
    Platform.OS !== "web" ||
    typeof id !== "string" ||
    !/^[a-zA-Z0-9_-]{8,256}$/.test(id) ||
    (typeof window !== "undefined" && window.top !== window.self)
  )
    return (
      <SafeAreaView style={s.safe}>
        <View style={s.page}>
          <Text accessibilityRole="alert" style={s.error}>
            Open a valid connection request in your browser.
          </Text>
        </View>
      </SafeAreaView>
    );
  return (
    <AuthGate>
      {(_, signOut, subject) => (
        <Consent
          key={subject + id}
          subject={subject}
          id={id}
          signOut={signOut}
        />
      )}
    </AuthGate>
  );
}
