import React, { useEffect, useRef } from "react";
import { Keyboard, Platform, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { PageButton, useUi } from "../offline/ui";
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
  iosSheet?: boolean;
};

export function StackPage({ visible = true, ...props }: StackPageProps) {
  return (
    <PageSlot
      visible={visible}
      onBack={props.onBack}
      busy={props.busy}
      kind={props.kind}
      iosSheet={props.iosSheet}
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
  iosSheet = false,
}: StackPageProps) {
  const sheet = Platform.OS === "ios" && iosSheet;
  function back() {
    if (busy) return;
    Keyboard.dismiss();
    onBack();
  }
  usePageBack(back);
  const { s } = useUi();
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  useEffect(() => {
    if (scrollKey !== undefined)
      scrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [scrollKey]);
  return (
    <SafeAreaView
      edges={sheet ? ["left", "right"] : ["top", "left", "right"]}
      style={s.safe}
      testID={kind === "detail" ? "detail-page" : "form-page"}
    >
      <View
        style={[
          s.row,
          s.formHeader,
          sheet && { paddingTop: 24, flexDirection: "row-reverse" },
        ]}
      >
        <PageButton
          label={sheet ? "Close" : backLabel}
          close={sheet}
          disabled={busy}
          onPress={back}
        />
        <Text accessibilityRole="header" style={[s.section, s.formTitle]}>
          {title}
        </Text>
      </View>
      <View style={{ flex: 1 }}>
        {scrollable ? (
          <ScrollView
            ref={scrollRef}
            automaticallyAdjustKeyboardInsets={sheet}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={s.formBody}
          >
            {children}
            {sheet && footer}
          </ScrollView>
        ) : (
          <View style={s.listPageBody}>{children}</View>
        )}
        {footer && !(sheet && scrollable) && (
          <View style={s.formFooter}>{footer}</View>
        )}
      </View>
    </SafeAreaView>
  );
}
