import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  AccessibilityInfo,
  Animated,
  BackHandler,
  Easing,
  I18nManager,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { useKeyboardVisible } from "./useKeyboardVisible";
import {
  ScreenStack,
  ScreenStackItem,
  useTransitionProgress,
} from "react-native-screens";
import { useAppearance } from "../appearance/AppearanceProvider";

type Page = {
  id: string;
  content: React.ReactNode;
  onBack: () => void;
  busy: boolean;
  kind: "detail" | "form";
  iosSheet: boolean;
  leaving: boolean;
};
const nativeNavigation = Platform.OS === "ios";
const hiddenHeader = { hidden: true };
// Detents use the available sheet height after UIKit reserves space above the presenting screen.
const formSheetDetents = [0.98];
type Stack = {
  show: (page: Omit<Page, "leaving">) => void;
  pop: (id: string) => void;
  hasPage: () => boolean;
};
const StackContext = createContext<Stack | null>(null);

export function usePageStack() {
  const stack = useContext(StackContext);
  if (!stack) throw new Error("PageStack is required");
  return stack;
}

// Owners retain their screen state while the viewport presents each child as a sibling.
export function PageSlot({
  visible,
  onBack,
  kind = "form",
  iosSheet = false,
  busy = false,
  children,
}: {
  visible: boolean;
  onBack: () => void;
  busy?: boolean;
  kind?: Page["kind"];
  iosSheet?: boolean;
  children: React.ReactNode;
}) {
  const id = useId();
  const stack = usePageStack();
  useLayoutEffect(() => {
    if (visible)
      stack.show({ id, content: children, onBack, busy, kind, iosSheet });
  }, [id, visible, stack, children, onBack, busy, kind, iosSheet]);
  useLayoutEffect(() => {
    if (visible) return () => stack.pop(id);
  }, [id, visible, stack]);
  return null;
}

function useSlide(
  initial: number,
  destination: number,
  reduced: boolean,
  onFinish?: () => void,
) {
  const { width } = useWindowDimensions();
  const [position] = useState(() => new Animated.Value(initial));
  useLayoutEffect(() => {
    const animation = Animated.timing(position, {
      toValue: destination,
      duration: reduced ? 0 : 245,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: Platform.OS !== "web",
      isInteraction: false,
    });
    animation.start(({ finished }) => {
      if (finished) onFinish?.();
    });
    return () => animation.stop();
  }, [destination, reduced, position, onFinish]);
  return useMemo(
    () => ({
      transform: [
        {
          translateX: position.interpolate({
            inputRange: [0, 1],
            outputRange: [0, width],
          }),
        },
      ],
    }),
    [position, width],
  );
}

function SlidingPage({
  page,
  active,
  covered,
  behind,
  reduceMotion,
  finish,
}: {
  page: Page;
  active: boolean;
  covered: boolean;
  behind: boolean;
  reduceMotion: boolean;
  finish: (id: string) => void;
}) {
  const { colors } = useAppearance();
  const { id, leaving } = page;
  const finishPop = useCallback(() => finish(id), [id, finish]);
  const slide = useSlide(
    1,
    leaving ? 1 : behind ? -0.22 : 0,
    reduceMotion,
    leaving ? finishPop : undefined,
  );
  return (
    <Animated.View
      {...(Platform.OS === "web" ? { inert: !active } : {})}
      pointerEvents={active ? "auto" : "none"}
      aria-hidden={!active}
      importantForAccessibility={active ? "auto" : "no-hide-descendants"}
      style={[
        StyleSheet.absoluteFill,
        {
          backgroundColor: colors.paper,
          display: covered ? "none" : "flex",
        },
        slide,
      ]}
    >
      {page.content}
    </Animated.View>
  );
}

export function PageStack({ children }: { children: React.ReactNode }) {
  const [pages, setPages] = useState<Page[]>([]);
  const [reduceMotion, setReduceMotion] = useState(true);
  const openIds = useRef(new Set<string>());
  const stack = useMemo<Stack>(
    () => ({
      show(page) {
        const { id } = page;
        openIds.current.add(id);
        setPages((previous) => {
          const next = { ...page, leaving: false };
          return previous.some((page) => page.id === id)
            ? previous.map((page) => (page.id === id ? next : page))
            : [...previous, next];
        });
      },
      pop(id) {
        openIds.current.delete(id);
        setPages((previous) =>
          nativeNavigation
            ? previous.filter((page) => page.id !== id)
            : previous.map((page) =>
                page.id === id ? { ...page, leaving: true } : page,
              ),
        );
      },
      hasPage: () => openIds.current.size > 0,
    }),
    [],
  );
  const finish = useCallback((id: string) => {
    setPages((previous) =>
      previous.filter((page) => page.id !== id || !page.leaving),
    );
  }, []);
  useEffect(() => {
    let current = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((value) => {
      if (current) setReduceMotion(value);
    });
    const sub = AccessibilityInfo.addEventListener(
      "reduceMotionChanged",
      (value) => {
        current = false;
        setReduceMotion(value);
      },
    );
    return () => {
      current = false;
      sub.remove();
    };
  }, []);
  return (
    <StackContext.Provider value={stack}>
      <ViewportContext.Provider value={{ pages, reduceMotion, finish }}>
        {children}
      </ViewportContext.Provider>
    </StackContext.Provider>
  );
}

type PageStackProps = {
  slideRoot: boolean;
  pages: Page[];
  reduceMotion: boolean;
  children: React.ReactNode;
};

const ViewportContext = createContext<{
  pages: Page[];
  reduceMotion: boolean;
  finish: (id: string) => void;
} | null>(null);

export function useTabBarState() {
  const state = useContext(ViewportContext);
  if (!state) throw new Error("PageStack is required");
  return {
    reduceMotion: state.reduceMotion,
    saving: state.pages.some((page) => !page.leaving && page.busy),
    editing: state.pages.some((page) => !page.leaving && page.kind === "form"),
  };
}

export function PageViewport({
  slideRoot,
  children,
  tabs,
  insideSheet = false,
}: {
  children: React.ReactNode;
  tabs: React.ReactNode;
  insideSheet?: boolean;
  slideRoot: boolean;
}) {
  const keyboardVisible = useKeyboardVisible();

  const state = useContext(ViewportContext);
  if (!state) throw new Error("PageStack is required");
  const { pages, reduceMotion, finish } = state;
  const sheetPresented =
    nativeNavigation && pages.some((page) => page.iosSheet);
  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      // A sheet's root scroll view uses UIKit's keyboard insets.
      enabled={!sheetPresented && (!insideSheet || pages.length > 0)}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      {nativeNavigation ? (
        <IOSPages
          slideRoot={slideRoot && !sheetPresented}
          pages={pages}
          reduceMotion={reduceMotion}
        >
          {children}
        </IOSPages>
      ) : (
        <SlidingPages
          slideRoot={slideRoot}
          pages={pages}
          reduceMotion={reduceMotion}
          finish={finish}
        >
          {children}
        </SlidingPages>
      )}
      {(!keyboardVisible || sheetPresented) && tabs}
    </KeyboardAvoidingView>
  );
}

// Let virtualized lists fill their offscreen buffer after UIKit finishes the push.
const PageAppeared = createContext(true);
export function usePageAppeared() {
  return useContext(PageAppeared);
}

function IOSPage({
  page,
  active,
  reduced,
  slideRoot = false,
  children,
}: {
  page?: Page;
  active: boolean;
  reduced: boolean;
  slideRoot?: boolean;
  children: React.ReactNode;
}) {
  const { colors } = useAppearance();
  const [appeared, setAppeared] = useState(false);
  // A fresh root can report zero progress at rest. Only apply its offset
  // between an actual departure and the next completed appearance.
  const [rootLeaving, setRootLeaving] = useState(false);
  return (
    <ScreenStackItem
      screenId={page?.id ?? "root"}
      style={StyleSheet.absoluteFill}
      headerConfig={hiddenHeader}
      contentStyle={{ backgroundColor: colors.paper }}
      activityState={2}
      stackPresentation={page?.iosSheet ? "formSheet" : "push"}
      sheetAllowedDetents={page?.iosSheet ? formSheetDetents : undefined}
      sheetGrabberVisible={page?.iosSheet}
      stackAnimation={reduced ? "none" : "default"}
      freezeOnBlur={false}
      aria-hidden={!active}
      gestureEnabled={!!page && !page.busy}
      fullScreenSwipeEnabled={false}
      preventNativeDismiss={page?.busy}
      onDismissed={page?.onBack}
      onWillDisappear={
        !page && !active ? () => setRootLeaving(true) : undefined
      }
      onAppear={() => {
        setAppeared(true);
        if (!page) setRootLeaving(false);
      }}
    >
      <PageAppeared.Provider value={appeared}>
        <ActivePage.Provider value={active && !!page}>
          {page?.iosSheet ? (
            // A picker opened from the sheet must push inside its presented controller.
            <PageStack>
              <PageViewport slideRoot={false} tabs={null} insideSheet>
                {children}
              </PageViewport>
            </PageStack>
          ) : page ? (
            children
          ) : (
            <IOSRootContent slide={slideRoot && rootLeaving && !reduced}>
              {children}
            </IOSRootContent>
          )}
        </ActivePage.Provider>
      </PageAppeared.Provider>
    </ScreenStackItem>
  );
}

// UIKit already moves the covered screen by about a third of its width.
// Move its content the remaining distance using the same native gesture progress.
function IOSRootContent({
  slide,
  children,
}: {
  slide: boolean;
  children: React.ReactNode;
}) {
  const { progress, closing } = useTransitionProgress();
  const { width } = useWindowDimensions();
  const translateX = useMemo(() => {
    const offset = (I18nManager.isRTL ? 1 : -1) * width * 0.7;
    // Progress runs 0 → 1 on both appearance and disappearance.
    return Animated.add(progress, closing).interpolate({
      inputRange: [0, 1, 2],
      outputRange: [offset, 0, offset],
      extrapolate: "clamp",
    });
  }, [progress, closing, width]);
  return (
    <Animated.View
      style={[{ flex: 1 }, slide && { transform: [{ translateX }] }]}
    >
      {children}
    </Animated.View>
  );
}

function IOSPages({
  pages,
  reduceMotion,
  slideRoot,
  children,
}: PageStackProps) {
  const { colors } = useAppearance();
  return (
    <ScreenStack
      style={{ flex: 1 }}
      nativeContainerStyle={{ backgroundColor: colors.paper }}
    >
      <IOSPage
        key="root"
        active={!pages.length}
        reduced={reduceMotion}
        slideRoot={slideRoot}
      >
        {children}
      </IOSPage>
      {pages.map((page, index) => (
        <IOSPage
          key={page.id}
          page={page}
          active={index === pages.length - 1}
          reduced={reduceMotion}
        >
          {page.content}
        </IOSPage>
      ))}
    </ScreenStack>
  );
}

function SlidingPages({
  slideRoot,
  pages,
  reduceMotion,
  finish,
  children,
}: PageStackProps & { finish: (id: string) => void }) {
  const top = pages.at(-1);
  const activeId = top?.leaving ? undefined : top?.id;
  const frontIndex = pages.map((page) => !page.leaving).lastIndexOf(true);
  const rootSlide = useSlide(
    0,
    frontIndex < 0 ? 0 : slideRoot ? -1 : -0.22,
    reduceMotion,
  );
  return (
    <View style={{ flex: 1, overflow: "hidden" }}>
      <Animated.View
        style={[{ flex: 1 }, rootSlide]}
        {...(Platform.OS === "web" ? { inert: !!top } : {})}
        aria-hidden={!!top}
        pointerEvents={top ? "none" : "auto"}
        importantForAccessibility={top ? "no-hide-descendants" : "auto"}
      >
        {children}
      </Animated.View>
      {pages.map((page, index) => (
        <ActivePage.Provider key={page.id} value={page.id === activeId}>
          <SlidingPage
            page={page}
            active={page.id === activeId}
            behind={index < frontIndex}
            covered={index < pages.length - 2}
            reduceMotion={reduceMotion}
            finish={finish}
          />
        </ActivePage.Provider>
      ))}
    </View>
  );
}

const ActivePage = createContext(false);
export function usePageBack(onBack: () => void) {
  const active = useContext(ActivePage);
  const callback = useRef(onBack);
  useLayoutEffect(() => {
    callback.current = onBack;
  }, [onBack]);
  useEffect(() => {
    if (!active) return;
    function back() {
      callback.current();
      return true;
    }
    if (Platform.OS === "web") {
      const onKey = (event: KeyboardEvent) => {
        if (
          event.key === "Escape" &&
          !event.defaultPrevented &&
          !document.querySelector('[role="dialog"]')
        ) {
          event.preventDefault();
          back();
        }
      };
      document.addEventListener("keyup", onKey);
      return () => document.removeEventListener("keyup", onKey);
    }
    const sub = BackHandler.addEventListener("hardwareBackPress", back);
    return () => sub.remove();
  }, [active]);
}
