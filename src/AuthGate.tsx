import { WizardProgress } from "./navigation/WizardProgress";
import BrandMark from "./BrandMark";
import { Button, Field, useUi } from "./offline/ui";
import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  AppState,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import type { Session } from "@supabase/supabase-js";
import { supabase, sessionStorage, SESSION_KEY } from "./auth";
import { requestEmailCode, verifyEmailCode } from "./auth-flow";
export default function AuthGate({
  children,
}: {
  children: (
    token: string,
    signOut: () => Promise<void>,
    identity: string,
    email: string,
  ) => React.ReactNode;
}) {
  const { s, c: colors } = useUi();
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const generation = useRef(0);
  const signingOut = useRef(false);
  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return;
    }
    let active = true;
    let authEventReceived = false;
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, next) => {
      authEventReceived = true;
      if (active && !signingOut.current) {
        setSession(next);
        if (_event === "SIGNED_OUT") {
          setCode("");
          setSent(false);
          setEmail("");
        }
        setLoading(false);
      }
    });
    void supabase.auth
      .getSession()
      .then(({ data, error }) => {
        if (active && !authEventReceived && !signingOut.current) {
          if (error) setError(error.message);
          setSession(data.session);
          setLoading(false);
        }
      })
      .catch((e) => {
        if (active) {
          setError(e.message);
          setLoading(false);
        }
      });
    const update = (state: string | null | undefined) => {
      if (state === "active" && !signingOut.current)
        supabase!.auth.startAutoRefresh();
      else supabase!.auth.stopAutoRefresh();
    };
    update(AppState.currentState);
    const listener = AppState.addEventListener("change", update);
    return () => {
      active = false;
      generation.current++;
      subscription.unsubscribe();
      listener.remove();
      supabase!.auth.stopAutoRefresh();
    };
  }, []);
  async function signOut() {
    generation.current++;
    setSession(null);
    setEmail("");
    setCode("");
    setSent(false);
    setError("");
    signingOut.current = true;
    supabase!.auth.stopAutoRefresh();
    setBusy(true);
    try {
      const { error } = await supabase!.auth.signOut({ scope: "local" });
      if (error) throw error;
    } catch (e) {
      setError(
        `You are signed out on this screen. Session cleanup reported: ${(e as Error).message}`,
      );
    } finally {
      try {
        await sessionStorage.removeItem(SESSION_KEY);
        await sessionStorage.removeItem(`${SESSION_KEY}-code-verifier`);
      } catch {
        setError(
          "Session storage could not be cleared. Clear app storage or browser site data before sharing this device.",
        );
      }
      setBusy(false);
    }
  }

  async function submit(verify: boolean) {
    setBusy(true);
    setError("");
    const current = generation.current;
    try {
      if (verify) {
        await verifyEmailCode(supabase!.auth, email, code);
        const { data, error } = await supabase!.auth.getSession();
        if (error) throw error;
        if (!data.session)
          throw new Error("Verification failed. Request another code.");
        if (current === generation.current) {
          signingOut.current = false;
          setSession(data.session);
          supabase!.auth.startAutoRefresh();
        }
      } else {
        await requestEmailCode(supabase!.auth, email);
        if (current === generation.current) {
          setCode("");
          setSent(true);
        }
      }
    } catch (e) {
      if (current === generation.current) setError((e as Error).message);
    } finally {
      if (current === generation.current) setBusy(false);
    }
  }
  if (!loading && session)
    return (
      <>
        {children(
          session.access_token,
          signOut,
          session.user.id,
          session.user.email ?? "",
        )}
      </>
    );
  return (
    <SafeAreaView style={s.safe}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
        >
          {loading ? (
            <ActivityIndicator
              accessibilityLabel="Loading account"
              color={colors.accent}
            />
          ) : (
            <View style={styles.card}>
              <View style={s.row}>
                <BrandMark size={42} />
                <Text style={s.brand}>BetweenUs</Text>
              </View>
              {supabase ? (
                <WizardProgress
                  steps={["Enter your email", "Check your email"]}
                  currentIndex={sent ? 1 : 0}
                />
              ) : (
                <Text accessibilityRole="header" style={s.title}>
                  Sign-in unavailable
                </Text>
              )}
              <Text style={s.body}>
                {!supabase
                  ? "This build needs an API address and email sign-in configuration."
                  : sent
                    ? "Enter the code we sent to " + email.trim() + "."
                    : "Enter your email to create an account or sign in."}
              </Text>
              {supabase && (
                <>
                  {!sent && (
                    <Field
                      label="Email address"
                      value={email}
                      editable={!busy}
                      autoComplete="email"
                      autoCorrect={false}
                      returnKeyType="send"
                      onSubmitEditing={() => {
                        if (!busy) void submit(false);
                      }}
                      onChangeText={(value) => {
                        setEmail(value);
                        setError("");
                      }}
                      autoCapitalize="none"
                      keyboardType="email-address"
                      placeholder="you@example.com"
                    />
                  )}
                  {sent && (
                    <Field
                      label="Email code"
                      autoFocus
                      editable={!busy}
                      value={code}
                      onChangeText={(value) => {
                        setCode(value);
                        setError("");
                      }}
                      keyboardType="number-pad"
                      autoComplete="one-time-code"
                      maxLength={10}
                    />
                  )}
                  <Button
                    large
                    title={
                      busy ? "Please wait…" : sent ? "Approve" : "Send code"
                    }
                    disabled={busy}
                    onPress={() => void submit(sent)}
                  />
                  {sent && (
                    <View style={{ gap: 8 }}>
                      <Button
                        secondary
                        title="Resend code"
                        disabled={busy}
                        onPress={() => void submit(false)}
                      />
                      <Button
                        secondary
                        title="Use another email"
                        disabled={busy}
                        onPress={() => {
                          generation.current++;
                          setSent(false);
                          setCode("");
                          setError("");
                        }}
                      />
                    </View>
                  )}
                </>
              )}
              {!!error && (
                <Text accessibilityRole="alert" style={s.error}>
                  {error}
                </Text>
              )}
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
const styles = StyleSheet.create({
  content: { flexGrow: 1, justifyContent: "center", padding: 24 },
  card: { width: "100%", maxWidth: 440, alignSelf: "center", gap: 18 },
});
