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
  Platform,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { ScreenStack, ScreenStackItem } from "react-native-screens";
import { useAppearance } from "../appearance/AppearanceProvider";

type Page = {
  id: string;
  content: React.ReactNode;
  onBack: () => void;
  busy: boolean;
  kind: "detail" | "form";
  leaving: boolean;
};
const nativeNavigation = Platform.OS === "ios";
const hiddenHeader = { hidden: true };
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
  busy = false,
  children,
}: {
  visible: boolean;
  onBack: () => void;
  busy?: boolean;
  kind?: Page["kind"];
  children: React.ReactNode;
}) {
  const id = useId();
  const stack = usePageStack();
  useLayoutEffect(() => {
    if (visible) stack.show({ id, content: children, onBack, busy, kind });
  }, [id, visible, stack, children, onBack, busy, kind]);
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
  const dockHeight = useContext(DockHeight);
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
      <View
        style={{
          flex: 1,
          marginBottom: page.kind === "detail" ? dockHeight : 0,
        }}
      >
        {page.content}
      </View>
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
  pages: Page[];
  reduceMotion: boolean;
  children: React.ReactNode;
};

const ViewportContext = createContext<{
  pages: Page[];
  reduceMotion: boolean;
  finish: (id: string) => void;
} | null>(null);

const DockHeight = createContext(0);

export function PageViewport({
  children,
  tabs,
}: {
  children: React.ReactNode;
  tabs: React.ReactNode;
}) {
  const state = useContext(ViewportContext);
  const [dockHeight, setDockHeight] = useState(0);
  if (!state) throw new Error("PageStack is required");
  const { pages, reduceMotion, finish } = state;
  const showTabs = pages.at(-1)?.kind !== "form";
  const root = (
    <View style={{ flex: 1, marginBottom: dockHeight }}>{children}</View>
  );
  return (
    <DockHeight.Provider value={dockHeight}>
      <View style={{ flex: 1 }}>
        {nativeNavigation ? (
          <IOSPages pages={pages} reduceMotion={reduceMotion}>
            {root}
          </IOSPages>
        ) : (
          <SlidingPages
            pages={pages}
            reduceMotion={reduceMotion}
            finish={finish}
          >
            {root}
          </SlidingPages>
        )}
        <View
          onLayout={({ nativeEvent }) =>
            setDockHeight(nativeEvent.layout.height)
          }
          style={{
            position: "absolute",
            bottom: 0,
            left: 0,
            right: 0,
            opacity: showTabs ? 1 : 0,
          }}
          pointerEvents={showTabs ? "box-none" : "none"}
          aria-hidden={!showTabs}
          importantForAccessibility={showTabs ? "auto" : "no-hide-descendants"}
          {...(Platform.OS === "web" ? { inert: !showTabs } : {})}
        >
          {tabs}
        </View>
      </View>
    </DockHeight.Provider>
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
  children,
}: {
  page?: Page;
  active: boolean;
  reduced: boolean;
  children: React.ReactNode;
}) {
  const { colors } = useAppearance();
  const [appeared, setAppeared] = useState(false);
  const dockHeight = useContext(DockHeight);
  return (
    <ScreenStackItem
      screenId={page?.id ?? "root"}
      style={StyleSheet.absoluteFill}
      headerConfig={hiddenHeader}
      contentStyle={{ backgroundColor: colors.paper }}
      activityState={2}
      stackAnimation={reduced ? "none" : "default"}
      freezeOnBlur={false}
      aria-hidden={!active}
      gestureEnabled={!!page && !page.busy}
      fullScreenSwipeEnabled={false}
      preventNativeDismiss={page?.busy}
      onDismissed={page?.onBack}
      onAppear={() => setAppeared(true)}
    >
      <PageAppeared.Provider value={appeared}>
        <ActivePage.Provider value={active && !!page}>
          <View
            style={{
              flex: 1,
              marginBottom: page?.kind === "detail" ? dockHeight : 0,
            }}
          >
            {children}
          </View>
        </ActivePage.Provider>
      </PageAppeared.Provider>
    </ScreenStackItem>
  );
}

function IOSPages({ pages, reduceMotion, children }: PageStackProps) {
  const { colors } = useAppearance();
  return (
    <ScreenStack
      style={{ flex: 1 }}
      nativeContainerStyle={{ backgroundColor: colors.paper }}
    >
      <IOSPage key="root" active={!pages.length} reduced={reduceMotion}>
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
  pages,
  reduceMotion,
  finish,
  children,
}: PageStackProps & { finish: (id: string) => void }) {
  const top = pages.at(-1);
  const activeId = top?.leaving ? undefined : top?.id;
  const frontIndex = pages.map((page) => !page.leaving).lastIndexOf(true);
  const rootSlide = useSlide(0, frontIndex >= 0 ? -0.22 : 0, reduceMotion);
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
