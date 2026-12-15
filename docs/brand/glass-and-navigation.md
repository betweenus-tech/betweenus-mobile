# Liquid Glass and navigation

[Brandbook](README.md) · [Visual foundations](foundations.md) · [Controls](controls.md) · [Mobile navigation skill](../../.agents/skills/mobile-navigation/SKILL.md)

## Which surfaces use glass?

| Layer                                                        | Material                                                                                                                  |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------- |
| Page, lists, cards, inputs, balances and text                | Stable fills using `paper`, `surface` or `balance`. Keep each amount readable throughout a transition.                    |
| Tab bar, Back, Close, secondary actions and inactive choices | Regular [GlassBackdrop](../../src/appearance/GlassBackdrop.tsx). The parent sets the shape and owns interaction.          |
| Primary, selected and destructive controls                   | Tint the same backdrop with the appropriate named color. Use the matching foreground. The floating plus has a solid fill. |
| Tab interaction                                              | The temporary moving lens uses clear glass. Reserve this effect for the tab bar.                                          |

Use the shared backdrop once inside the control, behind its content. Match its radius to the parent. It fills the bounds, ignores touches and stays out of the accessibility tree. Regular glass without an action color uses a 70% `nav` tint to keep labels readable when the theme changes over a dimmed sheet. Keep the moving lens clear. Avoid stacked blur, decorative reflections and full-screen glass behind text.

On supported iOS devices the wrapper checks for the native module, API and Liquid Glass availability. Other platforms, unavailable APIs, disabled controls and **Reduce Transparency** use the fallback. Regular glass becomes the tint or `nav` with a one-unit edge. The lens becomes an accent outline. Check both materials against the actual content beneath them.

## Tab bar and motion

[MobileShell](../../src/navigation/MobileShell.tsx) owns the four labelled tabs and their motion. Keep the active icon filled and its label emphasized. Use outline icons and muted labels for inactive tabs. The bar radius is 32, the selected indicator radius is 28 and each tab is at least 48 high.

- On press or drag, the lens lifts over the selection. The leading edge travels in 145 ms and the trailing edge in 205 ms. The 100 ms lift gives immediate feedback. Keep the animation in the shell so rapid changes settle on the latest tab.
- With **Reduce Motion**, place the indicator immediately and skip the lift and lens. Check this independently of Reduce Transparency.
- Keep the floating plus in its page so it moves away and returns with the page. Home adds a Personal expense. Spaces creates a space. Reserve enough bottom scroll space to reach the last row.
- Keep the tab bar visible on pushed pages. Hide it for the software keyboard and restore it on dismissal. Switching tabs discards an unsaved form. Pass the busy state while a write makes leaving unsafe.

## Pick the presentation

| Task                                                                                                         | Presentation                                                                                                                                                            | Exit                                         |
| ------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------- |
| Browse a person, space or event                                                                              | [StackPage](../../src/navigation/StackPage.tsx) with `kind="detail"`                                                                                                    | Glass Back in the upper left                 |
| Create, edit, or choose from a full-page list                                                                | Default `StackPage` push                                                                                                                                                | Back one level, returning to the caller      |
| Quick expense entry from Home, Personal or a debt space, a shared expense, or a new request from Shared Home | `StackPage` with `iosSheet` at the supported entry points. iOS uses the native near-full-height form sheet, grabber and top-right Close. Android and web use the stack. | Dismiss to the same origin                   |
| Confirm a consequential action or choose a compact field value                                               | Transient confirmation or picker. Keep consequences and both actions visible.                                                                                           | Cancel leaves the underlying draft untouched |

[PageStack](../../src/navigation/PageStack.tsx) owns transitions and safe dismissal. Keep the caller mounted with a stable identity, including its scroll position, open sections, selections and draft. A person created from an expense returns to that expense. Test Back, Android hardware Back, iOS edge swipe and a cancelled swipe. Use the stack’s keyboard and safe-area handling. Avoid a separate animation or a second tab bar inside a sheet.

Mount confirmation dialogs inside the visible page. On iOS a covered parent screen can fail to present its dialog while the tabs remain disabled. Verify that cancelling restores navigation and preserves the draft.

## Multi-step forms

Use [WizardProgress](../../src/navigation/WizardProgress.tsx) below the title. Pass the ordered step names and zero-based `currentIndex`. Each segment is 4 high with radius 2 and a gap of 6. Fill through the current step in `accent`, with `line` for future steps. Display the current step name. Keep “Step 2 of 3” available to screen readers only. Check that Back restores previous answers and that the displayed step matches the form.
