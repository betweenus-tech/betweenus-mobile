import React, { useEffect, useRef } from "react";
import {
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import GlassBackdrop from "../appearance/GlassBackdrop";
import { useUi } from "../offline/ui";
import { PageSlot, usePageBack } from "./PageStack";

type StackPageProps = {
  kind?: "detail" | "form";
  scrollable?: boolean;
  visible?: boolean;
  title: string;
  onBack: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
  scrollKey?: string | number;
  backLabel?: string;
  busy?: boolean;
};

export function StackPage({ visible = true, ...props }: StackPageProps) {
  return (
    <PageSlot
      visible={visible}
      onBack={props.onBack}
      busy={props.busy}
      kind={props.kind}
    >
      <StackPageContent {...props} />
    </PageSlot>
  );
}

function StackPageContent({
  title,
  kind,
  onBack,
  children,
  footer,
  scrollKey,
  scrollable = true,
  backLabel = "Back",
  busy = false,
}: StackPageProps) {
  function back() {
    if (busy) return;
    Keyboard.dismiss();
    onBack();
  }
  usePageBack(back);
  const { c, s } = useUi();
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  useEffect(() => {
    if (scrollKey !== undefined)
      scrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [scrollKey]);
  return (
    <SafeAreaView
      edges={kind === "detail" ? ["top", "left", "right"] : undefined}
      style={s.safe}
      testID={kind === "detail" ? "detail-page" : "form-page"}
    >
      <View style={[s.row, s.formHeader]}>
        <Pressable
          accessibilityLabel={backLabel}
          accessibilityRole="button"
          disabled={busy}
          onPress={back}
          style={({ pressed }) => [s.backButton, pressed && { opacity: 0.7 }]}
        >
          <GlassBackdrop radius={22} />
          <Ionicons
            name="chevron-back"
            size={24}
            color={c.ink}
            allowFontScaling={false}
          />
        </Pressable>
        <Text accessibilityRole="header" style={[s.section, s.formTitle]}>
          {title}
        </Text>
      </View>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        {scrollable ? (
          <ScrollView
            ref={scrollRef}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={s.formBody}
          >
            {children}
          </ScrollView>
        ) : (
          <View style={s.listPageBody}>{children}</View>
        )}
        {footer && <View style={s.formFooter}>{footer}</View>}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
