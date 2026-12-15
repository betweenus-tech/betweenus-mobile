---
name: mobile-navigation
description: Add or change BetweenUs mobile pages, drill-down links and Back behavior while preserving the opening screen in offline and account modes.
---

# BetweenUs mobile navigation

Use `StackPage` from `src/navigation/StackPage.tsx` for a destination opened from another screen. The component provides the glass Back control, safe area, keyboard handling and scrolling. Its `PageSlot` registers with the shared stack in `src/navigation/PageStack.tsx`. MobileShell hosts the viewport and tab bar.

Render the destination **alongside its still-mounted origin**. For example, keep the vault list rendered while a selected vault opens its page. Keep that page mounted while an event or Manage members opens above it. Use a stable record ID as the key when the identity of the record can change. Updating the record should refresh its content without replacing its screen.

```tsx
<VaultList onSelect={setSelectedVaultId} />
{vault && (
  <StackPage
    key={vault.id}
    kind="detail"
    title={vault.title}
    backLabel="Back to Vaults"
    onBack={() => setSelectedVaultId(null)}
  >
    <VaultDetails vault={vault} />
  </StackPage>
)}
```

- For each page in a multi-step form, render `WizardProgress` from `src/navigation/WizardProgress.tsx` below the page title. Pass the ordered step names and that page’s zero-based `currentIndex`. The component fills the segments through the current step, displays its name, and exposes the step count to screen readers. Check Next and Back against the page shown.
- Use `kind="detail"` for browsing and the default for focused forms and full-page selectors. The tab bar stays visible on both and hides while the software keyboard is open. Dismissing the keyboard restores the tabs and retains the draft. Switching tabs discards unsaved forms and opens the selected tab. Back within a flow restores the presenting draft. Let PageViewport size the page above the keyboard and tab bar. A confirmation or a compact field picker can remain a transient sheet.
- Clear only the top selection on Back. Keep the caller’s scroll view, filters, disclosures and draft mounted. A shortcut opened from Home should return to Home. Keep form inputs local to their owner and pass `busy` when leaving during a write is unsafe.
- The stack handles the iOS interactive edge swipe, the header button, Android hardware Back and Escape on web. Let a cancelled iOS swipe leave the route and draft intact. Declare a nested destination under the same stack and let the top page handle Back.
- Primary tabs, the mode chooser and session boundaries have their own root behavior. Keep offline and signed-in navigation state scoped to the current mode and identity.

Verify the actual calling paths. Start with a scrolled list, an expanded disclosure or a partial draft, open two levels, then return one level at a time. On iOS try both cancelling and completing an edge swipe. In browser tests, scope text and field queries to the active page because covered pages remain mounted.
