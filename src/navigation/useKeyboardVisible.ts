import { useEffect, useState } from "react";
import { Keyboard, Platform } from "react-native";

export function useKeyboardVisible() {
  const [visible, setVisible] = useState(() => Keyboard.isVisible());

  useEffect(() => {
    if (Platform.OS === "web") {
      const viewport = window.visualViewport;
      if (!viewport) return;
      // A mobile browser's software keyboard shrinks the visual viewport.
      // Focus alone also occurs with a hardware keyboard.
      const update = () => {
        const editing = document.activeElement?.matches(
          "input, textarea, [contenteditable=true]",
        );
        setVisible(
          !!editing &&
            viewport.scale === 1 &&
            window.innerHeight - viewport.height > 100,
        );
      };
      update();
      viewport.addEventListener("resize", update);
      document.addEventListener("focusin", update);
      document.addEventListener("focusout", update);
      return () => {
        viewport.removeEventListener("resize", update);
        document.removeEventListener("focusin", update);
        document.removeEventListener("focusout", update);
      };
    }

    const show = Keyboard.addListener(
      Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow",
      () => setVisible(true),
    );
    const hide = Keyboard.addListener("keyboardDidHide", () =>
      setVisible(false),
    );
    setVisible(Keyboard.isVisible());
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  return visible;
}
