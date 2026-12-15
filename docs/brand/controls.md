# Controls and states

[Brandbook](README.md) · [Visual foundations](foundations.md) · [Liquid Glass and navigation](glass-and-navigation.md)

Start with [the shared UI components](../../src/offline/ui.tsx). A control should look like what it does. A filled button commits an action, a choice changes a value, and a row with a forward chevron opens a destination.

## Choose a button

| Intent                           | Component                      | Appearance and size                                                                                   | Example                         |
| -------------------------------- | ------------------------------ | ----------------------------------------------------------------------------------------------------- | ------------------------------- |
| Finish a form                    | `Button large`                 | Full available width in a vertical form, 56 minimum height, 18 semibold. Use `action` and `onAction`. | Save expense                    |
| Primary action in a smaller area | `Button`                       | 48 minimum, 14 semibold, same color pair.                                                             | Continue                        |
| Alternative or safe exit         | `Button secondary`             | Regular glass with `accent` text. Match the size of its companion.                                    | Cancel                          |
| Remove data                      | `Button destructive`           | `errorSurface` and `errorText`. Use `large` alongside a large Save button.                            | Delete permanently              |
| Action beside a section heading  | `ContextAction`                | Content width, 48 minimum, 13 semibold with optional 18 icon. Use `danger` for destructive actions.   | Create space                    |
| Set one value                    | `Choice`                       | 44 minimum. Selected uses primary fill and foreground. Unselected uses regular glass and accent text. | I lent money / I borrowed money |
| Add from a root tab              | `MobileShell` with `addAction` | Floating 60 circle with a 34 plus. Supply the accessible action name.                                 | Add personal expense            |
| Return or dismiss                | `StackPage`                    | Circular 44 glass target with a 24 chevron or close icon.                                             | Back to People / Close          |

Use `PageButton` for Back and Close in custom picker headers. Let `StackPage` render it for pages and sheets.

Use one dominant action per task. Stack full-width buttons when labels are long. Keep Delete separate from Save and confirm irreversible changes. Select one button treatment at a time. The `large` prop changes size independently.

```tsx
<View style={{ gap: 8 }}>
  <Button large title="Save" disabled={busy} onPress={save} />
  <Button
    large
    destructive
    title="Delete"
    disabled={busy}
    onPress={confirmDelete}
  />
</View>
```

Here `confirmDelete` opens a confirmation. Only show this action for an eligible record.

## Icons, rows and settings

- Use [Ionicons through the shared components](../../src/offline/ui.tsx). Prefer familiar outline symbols. Pair a calendar with an event, a receipt with an expense and a wallet with Personal. Mark decorative icons as hidden from assistive technology. Name icon-only buttons by their action.
- Place `NavigationRow` inside `s.list`. Put the name first, a short explanation below and the amount or value on the trailing edge. Use `s.line` between rows. `RowIcon` places a 20 icon on a 34 tinted tile. Compact rows use a smaller inline icon to leave room for text.
- Use `Disclosure` for optional details that can expand in place. Keep primary actions visible. Show a space’s currency with its details and expose the applicable archive, reactivate or permanent deletion actions directly.
- Settings is one scrolling page grouped under **Money** and **General**. Use [AppearanceSettings](../../src/appearance/AppearanceSettings.tsx) for System, Light and Dark. Each icon has a 44 square target, a spoken label and a selected state.

## Forms

| Value          | Pattern                                                                                                                                                                                                                                                                                                            |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Text or amount | Use `Field` with a persistent label, 8 gap, 16 text, 15 padding and 52 minimum height. Label optional inputs. Choose the appropriate keyboard. Include the currency in the amount label.                                                                                                                           |
| Person         | [ExpensePersonPicker](../../src/people/ExpensePersonPicker.tsx) combines search and manual entry. Highlight matching name text. Show the best three matches alphabetically. Use [shared name ordering](../../src/people/order.ts) for people lists.                                                                |
| Date           | Use [EventDateField](../../src/offline/EventDateField.tsx). Open the platform picker from the formatted date. Browsing a month keeps the picker open. Selecting a day commits and dismisses.                                                                                                                       |
| Currency       | Use the [shared searchable currency page](../../src/currency/SettingsCurrencyField.tsx) for expenses, spaces and main currency. Keep search above the scrolling list. The [rate editor](../../src/currency/CurrencySettings.tsx) can open a compact currency sheet. Keep the pair fixed when editing a saved rate. |
| On or off      | Use a labelled native switch. Use `switchTrack` when off, `action` when on and `switchThumb` for the thumb.                                                                                                                                                                                                        |

Use the same visible and spoken [participant labels](../../src/events/participantLabels.ts) from selection through payment. Reserve **You** for the owner. Distinguish same-name participants with a contact detail or a number when needed.

## Interaction and feedback

- **Press.** Shared buttons scale to 0.98. List rows use the `pale` background. Keep the touch area stable.
- **Selected.** Pair color with a filled icon, checkmark or explicit label and the accessible selected state. Keep keyboard focus visible.
- **Busy.** Disable repeated submission and expose the disabled state. Shared buttons use 50% opacity, choices 55%. Show progress or a short status during longer operations.
- **Empty.** Say what is missing and provide the next useful action. Hide empty Outstanding groups.
- **Failure.** Explain the problem near its source, announce errors and preserve entered values for retry. Only show success after the save completes.
